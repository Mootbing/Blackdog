import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY ?? "",
});

interface ObjectInfo {
  name: string;
  position: [number, number, number];
  dimensions: { width: number; height: number; depth: number };
}

interface CameraInfo {
  position: [number, number, number];
  rotation: [number, number, number];
  fov: number;
}

interface RequestBody {
  screenshot: string; // base64 data URI
  camera: CameraInfo;
  objects: ObjectInfo[];
  roomDimensions: { width: number; depth: number };
}

function buildPrompt(body: RequestBody): string {
  const objectList =
    body.objects.length > 0
      ? body.objects
          .map(
            (o) =>
              `  - "${o.name}" at position (${o.position[0].toFixed(1)}, ${o.position[1].toFixed(1)}, ${o.position[2].toFixed(1)}), size: ${o.dimensions.width}m x ${o.dimensions.height}m x ${o.dimensions.depth}m`,
          )
          .join("\n")
      : "  (empty room)";

  return `You are looking at a screenshot from a 3D room design tool (BlackDog). The room is ${body.roomDimensions.width}m wide x ${body.roomDimensions.depth}m deep.

Camera: position (${body.camera.position.map((v) => v.toFixed(1)).join(", ")}), FOV ${body.camera.fov}deg.

Objects in the scene:
${objectList}

Based on this viewport screenshot, generate a detailed image-generation prompt that would produce a photorealistic render of this room. The prompt should be ready to paste directly into Midjourney, DALL-E, or Stable Diffusion.

Include specific details about:
- Lighting (natural light direction, warm/cool tones, time of day feel)
- Materials and textures for walls, floors, and each piece of furniture
- Furniture style, upholstery, wood grain, metal finishes
- Atmosphere and mood (cozy, modern, minimalist, etc.)
- Camera angle and perspective matching the current view
- Any decorative elements that would make the space feel lived-in

Format your response as JSON with two fields:
1. "description": A vivid, detailed image-generation prompt (2-4 sentences, comma-separated descriptors, optimized for AI image generators)
2. "style": A short style tag like "modern minimalist", "scandinavian cozy", "industrial loft", etc.

Respond ONLY with the JSON object, no markdown code fences.`;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as RequestBody;

    if (!body.screenshot || typeof body.screenshot !== "string") {
      return NextResponse.json(
        { error: "screenshot is required" },
        { status: 400 },
      );
    }

    if (!process.env.ANTHROPIC_API_KEY) {
      return NextResponse.json(
        { error: "ANTHROPIC_API_KEY not configured" },
        { status: 500 },
      );
    }

    // Strip the data URI prefix to get raw base64
    const base64Data = body.screenshot.replace(
      /^data:image\/\w+;base64,/,
      "",
    );

    const prompt = buildPrompt(body);

    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: "image/png",
                data: base64Data,
              },
            },
            {
              type: "text",
              text: prompt,
            },
          ],
        },
      ],
    });

    // Extract text response
    const textContent = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("\n");

    // Parse JSON from response
    let description = textContent;
    let style = "interior design";

    try {
      // Try to parse as direct JSON
      const parsed = JSON.parse(textContent);
      if (parsed.description) description = parsed.description;
      if (parsed.style) style = parsed.style;
    } catch {
      // Try to extract JSON from the response text
      const jsonMatch = textContent.match(/\{[\s\S]*"description"[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]);
          if (parsed.description) description = parsed.description;
          if (parsed.style) style = parsed.style;
        } catch {
          // Use raw text as description
        }
      }
    }

    return NextResponse.json({ description, style });
  } catch (error) {
    console.error("AI render error:", error);
    const errMsg =
      error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: errMsg }, { status: 500 });
  }
}
