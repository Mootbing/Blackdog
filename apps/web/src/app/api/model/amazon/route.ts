import { NextRequest, NextResponse } from "next/server";

/**
 * Amazon 3D Model Proxy
 *
 * Given an ASIN, scrapes the Amazon product page to find the 3D model physicalId,
 * downloads the ZIP containing the GLB, extracts it, and returns the GLB binary.
 *
 * Usage: GET /api/model/amazon?asin=B07MCJ28GC
 *
 * How it works:
 * 1. Fetch Amazon product page for the ASIN
 * 2. Search for "view-3d" link or physicalId in the 3D model data
 * 3. Download ZIP from https://m.media-amazon.com/images/I/{physicalId}.zip
 * 4. Extract the GLB file from the ZIP
 * 5. Return the GLB binary with proper content-type
 *
 * Note: Only works for products that have Amazon's "View in your room" AR feature.
 * Most products don't have 3D models. Returns 404 if no model is found.
 */
export async function GET(req: NextRequest) {
  const asin = req.nextUrl.searchParams.get("asin");

  if (!asin || !/^[A-Z0-9]{10}$/.test(asin)) {
    return NextResponse.json({ error: "Invalid ASIN" }, { status: 400 });
  }

  try {
    // Step 1: Fetch the product page
    const pageResp = await fetch(`https://www.amazon.com/dp/${asin}`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html",
        "Accept-Encoding": "identity",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });

    if (!pageResp.ok) {
      return NextResponse.json({ error: "Failed to fetch product page" }, { status: 502 });
    }

    const html = await pageResp.text();

    // Step 2: Look for 3D model physicalId
    // Amazon stores 3D model data in a specific format in the page
    // Pattern: view-3d?asin=XXX&physicalId=YYY
    let physicalId: string | null = null;

    // Try to find view-3d link with physicalId
    const view3dMatch = html.match(/view-3d[^"]*physicalId=([A-Za-z0-9+/=]+L)/);
    if (view3dMatch) {
      physicalId = view3dMatch[1]!;
    }

    // Try JSON data format: "physicalId":"XXX" near 3D/AR/model context
    if (!physicalId) {
      // Look for 3D model specific markers
      const modelSection = html.match(/(?:3[dD]|[aA][rR]|model|WOODSHOP)[^}]{0,500}physicalId["\s:=]+([A-Za-z0-9+/=]+L)/);
      if (modelSection) {
        physicalId = modelSection[1]!;
      }
    }

    if (!physicalId) {
      return NextResponse.json(
        { error: "No 3D model found for this product", asin },
        { status: 404 },
      );
    }

    // Step 3: Download the ZIP
    const zipUrl = `https://m.media-amazon.com/images/I/${encodeURIComponent(physicalId)}.zip`;
    const zipResp = await fetch(zipUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
      },
    });

    if (!zipResp.ok) {
      return NextResponse.json(
        { error: "3D model ZIP not found", physicalId, zipUrl },
        { status: 404 },
      );
    }

    const zipBuffer = await zipResp.arrayBuffer();

    // Step 4: Extract GLB from ZIP
    // ZIP files have a simple structure — find the .glb file entry
    const glbData = extractGlbFromZip(new Uint8Array(zipBuffer));

    if (!glbData) {
      // If no GLB found, return the whole ZIP and let the client handle it
      return new NextResponse(zipBuffer, {
        headers: {
          "Content-Type": "application/zip",
          "Cache-Control": "public, max-age=86400, immutable",
          "Content-Disposition": `attachment; filename="${asin}.zip"`,
        },
      });
    }

    return new NextResponse(glbData, {
      headers: {
        "Content-Type": "model/gltf-binary",
        "Cache-Control": "public, max-age=86400, immutable",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err) {
    console.error("Amazon model proxy error:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

/**
 * Simple ZIP parser that extracts the first .glb file found.
 * ZIP format: local file headers start with PK\x03\x04
 */
function extractGlbFromZip(data: Uint8Array): Uint8Array | null {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let offset = 0;

  while (offset < data.length - 30) {
    // Check for local file header signature PK\x03\x04
    if (view.getUint32(offset, true) !== 0x04034b50) {
      offset++;
      continue;
    }

    const compressedSize = view.getUint32(offset + 18, true);
    const uncompressedSize = view.getUint32(offset + 22, true);
    const fileNameLength = view.getUint16(offset + 26, true);
    const extraFieldLength = view.getUint16(offset + 28, true);
    const compressionMethod = view.getUint16(offset + 8, true);

    const fileNameBytes = data.slice(offset + 30, offset + 30 + fileNameLength);
    const fileName = new TextDecoder().decode(fileNameBytes);

    const dataStart = offset + 30 + fileNameLength + extraFieldLength;

    if (fileName.toLowerCase().endsWith(".glb") && compressionMethod === 0) {
      // Stored (not compressed) — can extract directly
      return data.slice(dataStart, dataStart + uncompressedSize);
    }

    // Move to next file entry
    offset = dataStart + (compressedSize > 0 ? compressedSize : uncompressedSize);
  }

  return null;
}
