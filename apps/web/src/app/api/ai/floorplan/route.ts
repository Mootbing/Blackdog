import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

const SYSTEM_PROMPT = `You are a precision architectural floorplan digitizer. Your job is to convert floorplan images into exact 3D-renderable geometry.

CRITICAL RULES FOR ACCURACY:

1. SCALE DETECTION:
   - Look for dimension labels, ruler marks, or scale bars in the image first
   - If dimensions are labeled (e.g., "3.5m", "12'6\"", "350cm"), USE THOSE EXACT VALUES
   - If a scale bar exists, calculate the pixel-to-meter ratio and apply it to all measurements
   - If no dimensions are shown, estimate based on standard references:
     * Standard door width: 0.9m (36")
     * Standard interior wall thickness: 0.12-0.15m
     * Standard window width: 1.0-1.5m
     * Standard ceiling height: 2.7m
     * Standard toilet: 0.7m x 0.4m
     * Standard bathtub: 1.7m x 0.7m
     * Standard kitchen counter depth: 0.6m

2. COORDINATE SYSTEM:
   - Place the bottom-left corner of the OUTER wall at origin [0, 0]
   - X axis = left-to-right (width)
   - Z axis = bottom-to-top (depth)
   - All coordinates in METERS
   - Walls have THICKNESS — outer walls ~0.2m, inner walls ~0.12m

3. ROOM POLYGONS:
   - Trace the INNER boundary of each room (inside the walls)
   - Polygons must be CLOSED (vertices form a complete loop)
   - Vertices in CLOCKWISE order
   - Be precise — rooms should share wall edges where they are adjacent
   - Adjacent rooms should have polygon edges that align exactly (no gaps, no overlaps)

4. WALLS:
   - Every wall segment is a line from start to end with a thickness
   - Include ALL walls — outer perimeter AND interior partition walls
   - Wall endpoints should connect precisely — no gaps at corners
   - T-junctions and L-junctions should share exact coordinates

5. DOORS & WINDOWS:
   - Door position = center point of the door opening along the wall
   - Door width = the clear opening width (typically 0.8-0.9m for interior, 0.9-1.0m for entry)
   - Window position = center point along the wall
   - Window width = the window opening width
   - Note which wall the door/window is in by matching its position to a wall segment

6. ROOM NAMING:
   - Use standard names: Living Room, Bedroom, Kitchen, Bathroom, Hallway, Closet, Dining Room, Office, Laundry, Balcony, Entry
   - If the floorplan has labels, use those exact labels
   - If unlabeled, infer from fixtures (toilet/sink = Bathroom, oven/sink = Kitchen)

Output ONLY valid JSON (no markdown, no explanation, no code fences):

{
  "rooms": [
    {
      "name": "Living Room",
      "polygon": [[0.15, 0.15], [5.85, 0.15], [5.85, 3.85], [0.15, 3.85]],
      "ceilingHeight": 2.7
    }
  ],
  "walls": [
    { "start": [0, 0], "end": [6, 0], "thickness": 0.2 },
    { "start": [6, 0], "end": [6, 4], "thickness": 0.2 },
    { "start": [3, 0], "end": [3, 4], "thickness": 0.12 }
  ],
  "doors": [
    { "position": [3, 2], "width": 0.9, "wallIndex": 4 }
  ],
  "windows": [
    { "position": [3, 0], "width": 1.2, "wallIndex": 0 }
  ],
  "overallWidth": 6,
  "overallDepth": 4,
  "scale": "meters",
  "confidence": "high",
  "notes": "Dimensions read from labels on drawing"
}

The "confidence" field should be "high" if you read actual dimensions from the image, "medium" if you estimated from recognizable fixtures/doors, or "low" if purely guessing.`;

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

    // Validate file type — accept JPEG too for photos of floorplans
    const allowedTypes = [
      "image/png",
      "image/jpeg",
      "image/jpg",
      "image/svg+xml",
      "image/webp",
    ];
    if (
      !allowedTypes.includes(imageFile.type) &&
      !imageFile.name.match(/\.(png|jpg|jpeg|svg|webp)$/i)
    ) {
      return NextResponse.json(
        { error: "Supported formats: PNG, JPEG, SVG, WebP" },
        { status: 400 },
      );
    }

    // 10MB max
    if (imageFile.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "File size exceeds 10MB limit" },
        { status: 400 },
      );
    }

    const arrayBuffer = await imageFile.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString("base64");

    // Map to Anthropic's supported media types
    let mediaType: "image/png" | "image/jpeg" | "image/gif" | "image/webp" =
      "image/png";
    if (
      imageFile.type === "image/jpeg" ||
      imageFile.type === "image/jpg" ||
      imageFile.name.match(/\.jpe?g$/i)
    ) {
      mediaType = "image/jpeg";
    } else if (
      imageFile.type === "image/webp" ||
      imageFile.name.match(/\.webp$/i)
    ) {
      mediaType = "image/webp";
    }

    const client = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
    });

    const message = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 8192,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: mediaType,
                data: base64Data,
              },
            },
            {
              type: "text",
              text: `Analyze this floorplan image with maximum precision.

First, look for any dimension labels, scale bars, or measurement annotations in the image. If you find them, use those exact measurements.

If the image shows room labels, use those exact names.

Trace every wall, noting outer walls (thicker, ~0.2m) vs interior partitions (~0.12m). Make sure wall endpoints connect precisely at corners.

For each room, trace the inner boundary polygon carefully. Adjacent rooms should share wall edges.

Mark every door and window with its position along the wall and width.

Return the structured JSON.`,
            },
          ],
        },
      ],
    });

    const textBlock = message.content.find((block) => block.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      return NextResponse.json(
        { error: "No text response from AI" },
        { status: 500 },
      );
    }

    // Parse JSON — strip markdown fencing if present
    let jsonText = textBlock.text.trim();
    if (jsonText.startsWith("```")) {
      jsonText = jsonText
        .replace(/^```(?:json)?\s*\n?/, "")
        .replace(/\n?\s*```$/, "");
    }

    // Sometimes Claude adds text before/after JSON — extract the JSON object
    const jsonMatch = jsonText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return NextResponse.json(
        { error: "Could not extract JSON from AI response" },
        { status: 500 },
      );
    }

    const parsed = JSON.parse(jsonMatch[0]);

    // Validate minimum structure
    if (!parsed.rooms || !Array.isArray(parsed.rooms) || parsed.rooms.length === 0) {
      return NextResponse.json(
        { error: "AI could not detect any rooms in the floorplan" },
        { status: 422 },
      );
    }

    return NextResponse.json(parsed);
  } catch (error) {
    console.error("Floorplan parsing error:", error);

    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "AI response was not valid JSON. Please try again." },
        { status: 500 },
      );
    }

    return NextResponse.json(
      { error: "Failed to analyze floorplan" },
      { status: 500 },
    );
  }
}
