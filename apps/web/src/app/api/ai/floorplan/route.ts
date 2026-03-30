import { NextRequest, NextResponse } from "next/server";
import { parseFloorplanImage } from "@/lib/floorplan/cvParser";
import sharp from "sharp";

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
    let imageBuffer: Buffer<ArrayBuffer> = Buffer.from(arrayBuffer);

    // If SVG, rasterise to PNG first so the CV pipeline can process it
    const isSvg =
      imageFile.type === "image/svg+xml" ||
      imageFile.name.match(/\.svg$/i);
    if (isSvg) {
      imageBuffer = await sharp(imageBuffer).png().toBuffer() as Buffer<ArrayBuffer>;
    }

    const parsed = await parseFloorplanImage(imageBuffer);

    if (
      !parsed.rooms ||
      !Array.isArray(parsed.rooms) ||
      parsed.rooms.length === 0
    ) {
      return NextResponse.json(
        { error: "Could not detect any rooms in the floorplan" },
        { status: 422 },
      );
    }

    return NextResponse.json(parsed);
  } catch (error) {
    console.error("Floorplan parsing error:", error);

    const message =
      error instanceof Error ? error.message : "Failed to analyze floorplan";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
