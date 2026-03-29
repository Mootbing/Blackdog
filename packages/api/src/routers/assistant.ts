import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { Prisma } from "@milkdog/db";
import { router, protectedProcedure } from "../trpc.js";
import { chatSchema, getHistorySchema, clearHistorySchema } from "@milkdog/validators";
import { sendMessage } from "../lib/ai/aiClient.js";
import { assistantTools } from "../lib/ai/tools.js";
import { buildSystemPrompt } from "../lib/ai/systemPrompt.js";
import type { RoomContext, SceneState, PlacedItemContext } from "@milkdog/types";
import type { MessageParam, ContentBlock, ToolUseBlock, TextBlock } from "@anthropic-ai/sdk/resources/messages";

export const assistantRouter = router({
  /**
   * Send a chat message to the AI assistant.
   * Constructs the system prompt from the room context, sends the message
   * along with conversation history, handles tool use, and stores messages.
   */
  chat: protectedProcedure
    .input(chatSchema)
    .mutation(async ({ ctx, input }) => {
      // Verify project ownership
      const project = await ctx.db.project.findUnique({
        where: { id: input.projectId },
        include: {
          scenes: {
            where: { isActive: true },
            orderBy: { version: "desc" },
            take: 1,
          },
        },
      });

      if (!project) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }
      if (project.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
      }

      // Build room context from the active scene
      const scene = project.scenes[0];
      const state = scene?.state as unknown as SceneState | undefined;

      // Build a minimal room context from available data
      const roomContext: RoomContext = {
        roomId: project.id,
        roomName: project.name,
        roomType: project.roomType ?? "living_room",
        dimensions: {
          width: state?.rooms[0]
            ? Math.max(
                ...state.rooms[0].boundaryPolygon.map((p) => p.x),
              ) -
              Math.min(
                ...state.rooms[0].boundaryPolygon.map((p) => p.x),
              )
            : 0,
          depth: state?.rooms[0]
            ? Math.max(
                ...state.rooms[0].boundaryPolygon.map((p) => p.z),
              ) -
              Math.min(
                ...state.rooms[0].boundaryPolygon.map((p) => p.z),
              )
            : 0,
          ceilingHeight: state?.rooms[0]?.ceilingHeight ?? 2.7,
        },
        area: 0,
        placedItems: [],
        budget: project.budget ? Number(project.budget) : null,
        remainingBudget: null,
        totalSpent: 0,
        floorMaterial: state?.rooms[0]?.floorMaterial ?? { type: "hardwood" },
        wallColors: state?.rooms[0]?.wallMaterials ?? {},
        doorways: (state?.doorways ?? []).map((d) => ({
          id: d.id,
          width: d.width,
          height: d.height,
        })),
        windows: (state?.windows ?? []).map((w) => ({
          id: w.id,
          width: w.width,
          height: w.height,
          facing: 0,
        })),
      };

      // Calculate area
      roomContext.area =
        roomContext.dimensions.width * roomContext.dimensions.depth;

      // Resolve placed items from scene objects with product info
      if (state?.objects) {
        const variantIds = state.objects
          .filter((o) => o.productVariantId)
          .map((o) => o.productVariantId!);

        if (variantIds.length > 0) {
          const variants = await ctx.db.productVariant.findMany({
            where: { id: { in: variantIds } },
            include: {
              product: {
                select: {
                  name: true,
                  category: true,
                  dimWidth: true,
                  dimHeight: true,
                  dimDepth: true,
                },
              },
            },
          });

          const variantMap = new Map(variants.map((v) => [v.id, v]));

          roomContext.placedItems = state.objects
            .filter((o) => o.productVariantId && variantMap.has(o.productVariantId))
            .map((o) => {
              const v = variantMap.get(o.productVariantId!)!;
              return {
                objectId: o.id,
                productName: `${v.product.name} - ${v.name}`,
                productVariantId: v.id,
                price: Number(v.price),
                dimensions: {
                  width: v.product.dimWidth ?? 0,
                  height: v.product.dimHeight ?? 0,
                  depth: v.product.dimDepth ?? 0,
                },
                position: o.position,
                category: v.product.category,
              } satisfies PlacedItemContext;
            });

          roomContext.totalSpent = roomContext.placedItems.reduce(
            (sum, item) => sum + item.price,
            0,
          );

          if (roomContext.budget != null) {
            roomContext.remainingBudget =
              roomContext.budget - roomContext.totalSpent;
          }
        }
      }

      // Get conversation history
      const history = await ctx.db.aIChatMessage.findMany({
        where: {
          projectId: input.projectId,
          userId: ctx.session.user.id,
        },
        orderBy: { createdAt: "asc" },
        take: 50,
      });

      // Build messages array from history
      const messages: MessageParam[] = history.map((msg) => ({
        role: msg.role === "USER" ? ("user" as const) : ("assistant" as const),
        content: msg.content,
      }));

      // Add the new user message
      messages.push({
        role: "user",
        content: input.message,
      });

      // Store the user message
      await ctx.db.aIChatMessage.create({
        data: {
          projectId: input.projectId,
          userId: ctx.session.user.id,
          role: "USER",
          content: input.message,
        },
      });

      // Build system prompt
      const systemPrompt = buildSystemPrompt(roomContext);

      // Send to Anthropic
      const response = await sendMessage({
        messages,
        tools: assistantTools,
        system: systemPrompt,
      });

      // Extract text content and tool calls
      const textBlocks = response.content.filter(
        (block): block is TextBlock => block.type === "text",
      );
      const toolUseBlocks = response.content.filter(
        (block): block is ToolUseBlock => block.type === "tool_use",
      );

      const responseText =
        textBlocks.map((b) => b.text).join("\n") || "";

      const toolCalls = toolUseBlocks.map((block) => ({
        id: block.id,
        name: block.name,
        input: block.input as Record<string, unknown>,
      }));

      // Store the assistant message
      await ctx.db.aIChatMessage.create({
        data: {
          projectId: input.projectId,
          userId: ctx.session.user.id,
          role: "ASSISTANT",
          content: responseText,
          toolCalls: toolCalls.length > 0 ? (toolCalls as unknown as Prisma.InputJsonValue) : undefined,
        },
      });

      return {
        content: responseText,
        toolCalls,
        usage: response.usage,
        stopReason: response.stopReason,
      };
    }),

  /**
   * Get chat history for a project (paginated, newest first).
   */
  getHistory: protectedProcedure
    .input(getHistorySchema)
    .query(async ({ ctx, input }) => {
      const { cursor, limit } = input;

      const messages = await ctx.db.aIChatMessage.findMany({
        where: {
          projectId: input.projectId,
          userId: ctx.session.user.id,
        },
        take: limit + 1,
        ...(cursor && { cursor: { id: cursor }, skip: 1 }),
        orderBy: { createdAt: "desc" },
      });

      let nextCursor: string | undefined;
      if (messages.length > limit) {
        const next = messages.pop();
        nextCursor = next?.id;
      }

      return { items: messages.reverse(), nextCursor };
    }),

  /**
   * Clear all chat history for a project.
   */
  clearHistory: protectedProcedure
    .input(clearHistorySchema)
    .mutation(async ({ ctx, input }) => {
      const project = await ctx.db.project.findUnique({
        where: { id: input.projectId },
        select: { userId: true },
      });

      if (!project) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }
      if (project.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
      }

      await ctx.db.aIChatMessage.deleteMany({
        where: {
          projectId: input.projectId,
          userId: ctx.session.user.id,
        },
      });

      return { success: true };
    }),
});
