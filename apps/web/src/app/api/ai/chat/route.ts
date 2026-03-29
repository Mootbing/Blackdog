import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY ?? "",
});

interface PlacedObjectContext {
  id: string;
  name: string;
  position: [number, number, number];
  dimensions: { width: number; height: number; depth: number };
  color: string;
}

interface HistoryMessage {
  role: "user" | "assistant";
  content: string;
}

interface RequestBody {
  message: string;
  context: {
    placedObjects?: PlacedObjectContext[];
    roomWidth?: number;
    roomDepth?: number;
    roomNames?: string[];
    totalSpent?: number;
  };
  history?: HistoryMessage[];
}

function buildSystemPrompt(context: RequestBody["context"]): string {
  const objects = context.placedObjects ?? [];
  const placedList =
    objects.length > 0
      ? objects
          .map(
            (o) =>
              `  - "${o.name}" at (${o.position[0]}, ${o.position[1]}, ${o.position[2]}), size: ${o.dimensions.width}m x ${o.dimensions.height}m x ${o.dimensions.depth}m`
          )
          .join("\n")
      : "  (empty room)";

  return `You are BlackDog's AI interior design assistant built into the 3D room editor. You help users furnish and decorate rooms by recommending products, suggesting layouts, and answering design questions.

## Current Floorplan

${context.roomNames && context.roomNames.length > 0 ? `Rooms: ${context.roomNames.join(', ')}` : 'Single room (no floorplan imported)'}
Overall dimensions: ${context.roomWidth ?? 10}m wide x ${context.roomDepth ?? 10}m deep
Floor area: ~${Math.round((context.roomWidth ?? 10) * (context.roomDepth ?? 10) * 100) / 100} sq m

IMPORTANT: Use these ACTUAL room dimensions when recommending furniture. Do NOT default to 10x10. The room is ${context.roomWidth ?? 10}m x ${context.roomDepth ?? 10}m.
${context.roomNames && context.roomNames.length > 0 ? `This is a real floorplan with ${context.roomNames.length} detected room(s). Consider the layout when suggesting furniture placement.` : ''}

### Currently Placed Items (${objects.length})
${placedList}
${context.totalSpent ? `\nTotal spent so far: $${context.totalSpent.toFixed(2)}` : ''}

## Sample Furniture Catalog

You may recommend any of the following items. When recommending, include the item in the "suggestions" field of your response.

| ID | Name | Category | Dims (W x H x D m) | Price | Color |
|----|------|----------|---------------------|-------|-------|
| sofa-modern-gray | Modern Gray Sofa | Sofa | 2.1 x 0.85 x 0.9 | $799 | #808080 |
| sofa-sectional-beige | L-Shaped Sectional | Sofa | 2.8 x 0.85 x 1.8 | $1,249 | #d2b48c |
| sofa-loveseat-blue | Blue Loveseat | Sofa | 1.5 x 0.82 x 0.85 | $499 | #4682b4 |
| armchair-accent-green | Green Accent Chair | Chair | 0.75 x 0.85 x 0.8 | $349 | #6b8e23 |
| armchair-leather-brown | Brown Leather Recliner | Chair | 0.85 x 1.0 x 0.9 | $599 | #8b4513 |
| table-coffee-walnut | Walnut Coffee Table | Table | 1.2 x 0.45 x 0.6 | $299 | #5c4033 |
| table-dining-oak | Oak Dining Table | Table | 1.8 x 0.76 x 0.9 | $649 | #c19a6b |
| table-side-white | White Side Table | Table | 0.45 x 0.55 x 0.45 | $89 | #f5f5f5 |
| table-console-black | Black Console Table | Table | 1.2 x 0.76 x 0.35 | $249 | #2c2c2c |
| shelf-bookcase-natural | Natural Bookcase | Storage | 0.8 x 1.8 x 0.35 | $229 | #deb887 |
| shelf-tv-stand | TV Stand | Storage | 1.5 x 0.55 x 0.4 | $199 | #3c3c3c |
| lamp-floor-arc | Arc Floor Lamp | Lighting | 0.4 x 1.8 x 0.4 | $159 | #ffd700 |
| lamp-table-ceramic | Ceramic Table Lamp | Lighting | 0.3 x 0.55 x 0.3 | $79 | #fffaf0 |
| rug-area-persian | Persian Area Rug | Rug | 2.4 x 0.02 x 1.7 | $399 | #8b0000 |
| rug-shag-white | White Shag Rug | Rug | 2.0 x 0.03 x 1.5 | $199 | #fffafa |
| plant-fiddle-leaf | Fiddle Leaf Fig | Plant | 0.5 x 1.5 x 0.5 | $45 | #228b22 |
| plant-snake | Snake Plant | Plant | 0.3 x 1.0 x 0.3 | $29 | #2e8b57 |
| desk-writing-white | White Writing Desk | Desk | 1.2 x 0.76 x 0.6 | $329 | #f0f0f0 |
| bed-queen-upholstered | Upholstered Queen Bed | Bed | 1.6 x 1.2 x 2.1 | $899 | #d3d3d3 |
| dresser-6drawer-espresso | 6-Drawer Dresser | Storage | 1.4 x 0.85 x 0.5 | $449 | #3c1414 |

## Response Format

Always respond in a helpful, conversational way. When you recommend products, you MUST also include them in a structured "suggestions" array so the UI can show "Place" buttons. Each suggestion must have:
- "name": the product name
- "id": the catalog ID from the table above
- "reason": a brief reason for the recommendation
- "dimensions": { "width", "height", "depth" } in meters
- "color": hex color string
- "price": price as a number

## Guidelines

1. Consider the room dimensions when recommending furniture — don't overcrowd the space.
2. Leave walking paths (at least 0.75m clearance).
3. Be specific about WHERE to place items (suggest positions).
4. If the room already has items, consider what complements them.
5. Keep responses concise (2-4 sentences) unless the user asks for detailed advice.
6. When asked "What's missing?", analyze the room and suggest what typical rooms of this type need.`;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as RequestBody;
    const { message, context, history } = body;

    if (!message || typeof message !== "string") {
      return NextResponse.json(
        { error: "message is required" },
        { status: 400 }
      );
    }

    if (!process.env.ANTHROPIC_API_KEY) {
      return NextResponse.json(
        { error: "ANTHROPIC_API_KEY not configured" },
        { status: 500 }
      );
    }

    // Build messages from history
    const messages: Anthropic.MessageParam[] = [];

    if (history && Array.isArray(history)) {
      for (const msg of history) {
        messages.push({
          role: msg.role,
          content: msg.content,
        });
      }
    }

    // Add the new user message
    messages.push({ role: "user", content: message });

    const systemPrompt = buildSystemPrompt(context ?? {});

    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      system: systemPrompt,
      messages,
    });

    // Extract text
    const textContent = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("\n");

    // Try to parse suggestions from the response text
    // The AI might include JSON in its response — we try to extract it
    let suggestions: Array<{
      name: string;
      id: string;
      reason: string;
      dimensions?: { width: number; height: number; depth: number };
      color?: string;
      price?: number;
    }> = [];

    // Look for a JSON block in the response
    const jsonMatch = textContent.match(/```json\s*([\s\S]*?)```/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[1]!);
        if (Array.isArray(parsed)) {
          suggestions = parsed;
        } else if (parsed.suggestions && Array.isArray(parsed.suggestions)) {
          suggestions = parsed.suggestions;
        }
      } catch {
        // Ignore JSON parse errors — the text response is still valid
      }
    }

    // Also try to find JSON array without code blocks (AI might output inline JSON)
    if (suggestions.length === 0) {
      // Match a standalone JSON array that looks like suggestions
      // Pattern: [...] containing objects with "name" and "id" fields
      const arrayMatch = textContent.match(/\[\s*\{[\s\S]*?"name"[\s\S]*?"id"[\s\S]*?\}\s*\]/);
      if (arrayMatch) {
        try {
          const parsed = JSON.parse(arrayMatch[0]);
          if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].name && parsed[0].id) {
            suggestions = parsed;
          }
        } catch {
          // Ignore
        }
      }
    }

    // Clean the reply text — remove JSON blocks for cleaner display
    let reply = textContent.replace(/```json[\s\S]*?```/g, "").trim();
    // Remove inline JSON arrays that were extracted as suggestions
    if (suggestions.length > 0) {
      reply = reply.replace(/\*?\*?suggestions\*?\*?\s*:?\s*\[\s*\{[\s\S]*?\}\s*\]/i, "").trim();
    }
    // Also remove trailing JSON objects that might have been part of structured output
    reply = reply.replace(/\{[\s\S]*"suggestions"[\s\S]*\}\s*$/, "").trim();
    // Clean up trailing whitespace and empty lines
    reply = reply.replace(/\n{3,}/g, "\n\n").trim();

    return NextResponse.json({
      reply: reply || "I can help you with room design! What would you like to do?",
      suggestions,
    });
  } catch (error) {
    console.error("AI chat error:", error);
    const errMsg =
      error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: errMsg }, { status: 500 });
  }
}
