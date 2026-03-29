import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

const SYSTEM_PROMPT = `You are an expert architectural floorplan analyzer. When given an image of a floorplan (PNG or SVG), analyze it and extract the room geometry, walls, doors, and windows.

Output ONLY valid JSON (no markdown, no code fences) in this exact structure:

{
  "rooms": [
    {
      "name": "Living Room",
      "polygon": [[0,0], [5,0], [5,4], [0,4]],
      "ceilingHeight": 2.8
    }
  ],
  "walls": [
    { "start": [0,0], "end": [5,0], "thickness": 0.15 }
  ],
  "doors": [
    { "position": [2.5, 0], "width": 0.9 }
  ],
  "windows": [
    { "wallStart": [5,0], "wallEnd": [5,4], "position": [5, 2], "width": 1.2 }
  ],
  "overallWidth": 5,
  "overallDepth": 4,
  "scale": "meters"
}

Rules:
- All coordinates are in meters.
- Polygons should be closed (first point connects to last point implicitly).
- Polygon points are [x, z] pairs representing the 2D floor outline of each room.
- Wall segments connect start [x, z] to end [x, z] with a given thickness.
- Doors have a center position [x, z] and width in meters.
- Windows reference wall endpoints and have a position along the wall plus a width.
- If you cannot determine exact dimensions, make reasonable estimates based on typical room sizes.
- Estimate ceiling height at 2.8 meters if not specified.
- Wall thickness defaults to 0.15 meters if not determinable.
- Place the bottom-left corner of the floorplan at the origin [0, 0].
- overallWidth and overallDepth should encompass the entire floorplan.
- Output ONLY the JSON object, nothing else.`;

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const imageFile = formData.get("image") as File | null;

    if (!imageFile) {
      return NextResponse.json(
        { error: "No image file provided" },
        { status: 400 },
      );
    }

    // Validate file type
    const allowedTypes = ["image/png", "image/svg+xml"];
    if (!allowedTypes.includes(imageFile.type)) {
      return NextResponse.json(
        { error: "Only PNG and SVG files are supported" },
        { status: 400 },
      );
    }

    // Validate file size (10MB max)
    const maxSize = 10 * 1024 * 1024;
    if (imageFile.size > maxSize) {
      return NextResponse.json(
        { error: "File size exceeds 10MB limit" },
        { status: 400 },
      );
    }

    // Convert to base64
    const arrayBuffer = await imageFile.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString("base64");

    // Determine media type for the API
    const mediaType = imageFile.type === "image/svg+xml" ? "image/png" : imageFile.type;

    const client = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
    });

    const message = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: mediaType as "image/png" | "image/jpeg" | "image/gif" | "image/webp",
                data: base64Data,
              },
            },
            {
              type: "text",
              text: "Analyze this floorplan image and extract the room geometry, walls, doors, and windows. Return the structured JSON.",
            },
          ],
        },
      ],
    });

    // Extract text content from the response
    const textBlock = message.content.find((block) => block.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      return NextResponse.json(
        { error: "No text response from AI" },
        { status: 500 },
      );
    }

    // Parse the JSON response -- strip any markdown fencing if present
    let jsonText = textBlock.text.trim();
    if (jsonText.startsWith("```")) {
      jsonText = jsonText.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "");
    }

    const parsed = JSON.parse(jsonText);

    return NextResponse.json(parsed);
  } catch (error) {
    console.error("Floorplan parsing error:", error);

    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "AI response was not valid JSON" },
        { status: 500 },
      );
    }

    return NextResponse.json(
      { error: "Failed to analyze floorplan" },
      { status: 500 },
    );
  }
}
