import { z } from "zod";
import { router, publicProcedure } from "../trpc.js";
import type { PaintPreset, FloorPreset, TextureSet } from "@milkdog/types";

/** Built-in paint preset data. */
const PAINT_PRESETS: PaintPreset[] = [
  // Neutrals
  { id: "paint-white", name: "Classic White", hex: "#FFFFFF", palette: "neutrals" },
  { id: "paint-ivory", name: "Ivory", hex: "#FFFFF0", palette: "neutrals" },
  { id: "paint-linen", name: "Linen", hex: "#FAF0E6", palette: "neutrals" },
  { id: "paint-eggshell", name: "Eggshell", hex: "#F0EAD6", palette: "neutrals" },
  { id: "paint-greige", name: "Greige", hex: "#C5BAA8", palette: "neutrals" },
  { id: "paint-charcoal", name: "Charcoal", hex: "#36454F", palette: "neutrals" },
  // Warm
  { id: "paint-cream", name: "Cream", hex: "#FFFDD0", palette: "warm" },
  { id: "paint-peach", name: "Peach Blush", hex: "#FFDAB9", palette: "warm" },
  { id: "paint-terracotta", name: "Terracotta", hex: "#E2725B", palette: "warm" },
  { id: "paint-mustard", name: "Mustard Gold", hex: "#FFDB58", palette: "warm" },
  { id: "paint-rust", name: "Rust", hex: "#B7410E", palette: "warm" },
  // Cool
  { id: "paint-sky", name: "Sky Blue", hex: "#87CEEB", palette: "cool" },
  { id: "paint-sage", name: "Sage Green", hex: "#BCB88A", palette: "cool" },
  { id: "paint-seafoam", name: "Seafoam", hex: "#93E9BE", palette: "cool" },
  { id: "paint-slate", name: "Slate Blue", hex: "#6A5ACD", palette: "cool" },
  { id: "paint-dusty-blue", name: "Dusty Blue", hex: "#B0C4DE", palette: "cool" },
  // Bold
  { id: "paint-navy", name: "Navy", hex: "#000080", palette: "bold" },
  { id: "paint-forest", name: "Forest Green", hex: "#228B22", palette: "bold" },
  { id: "paint-burgundy", name: "Burgundy", hex: "#800020", palette: "bold" },
  { id: "paint-teal", name: "Teal", hex: "#008080", palette: "bold" },
  { id: "paint-coral", name: "Coral", hex: "#FF7F50", palette: "bold" },
];

/** Built-in floor material preset data. */
const FLOOR_PRESETS: FloorPreset[] = [
  // Hardwood
  { id: "floor-oak-natural", name: "Natural Oak", type: "hardwood", subtype: "oak", thumbnail: "/textures/floors/oak-natural-thumb.jpg", textureSetId: "ts-oak-natural", realWorldScale: 1.2 },
  { id: "floor-oak-dark", name: "Dark Oak", type: "hardwood", subtype: "oak", thumbnail: "/textures/floors/oak-dark-thumb.jpg", textureSetId: "ts-oak-dark", realWorldScale: 1.2 },
  { id: "floor-walnut", name: "American Walnut", type: "hardwood", subtype: "walnut", thumbnail: "/textures/floors/walnut-thumb.jpg", textureSetId: "ts-walnut", realWorldScale: 1.0 },
  { id: "floor-maple", name: "Maple", type: "hardwood", subtype: "maple", thumbnail: "/textures/floors/maple-thumb.jpg", textureSetId: "ts-maple", realWorldScale: 1.2 },
  { id: "floor-herringbone", name: "Herringbone Oak", type: "hardwood", subtype: "herringbone", thumbnail: "/textures/floors/herringbone-thumb.jpg", textureSetId: "ts-herringbone", realWorldScale: 0.6 },
  // Tile
  { id: "floor-marble-white", name: "White Marble", type: "tile", subtype: "marble", thumbnail: "/textures/floors/marble-white-thumb.jpg", textureSetId: "ts-marble-white", realWorldScale: 0.6 },
  { id: "floor-marble-black", name: "Black Marble", type: "tile", subtype: "marble", thumbnail: "/textures/floors/marble-black-thumb.jpg", textureSetId: "ts-marble-black", realWorldScale: 0.6 },
  { id: "floor-subway", name: "Subway Tile", type: "tile", subtype: "ceramic", thumbnail: "/textures/floors/subway-thumb.jpg", textureSetId: "ts-subway", realWorldScale: 0.3 },
  { id: "floor-terracotta-tile", name: "Terracotta Tile", type: "tile", subtype: "terracotta", thumbnail: "/textures/floors/terracotta-tile-thumb.jpg", textureSetId: "ts-terracotta-tile", realWorldScale: 0.3 },
  // Carpet
  { id: "floor-carpet-beige", name: "Beige Carpet", type: "carpet", subtype: "plush", thumbnail: "/textures/floors/carpet-beige-thumb.jpg", textureSetId: "ts-carpet-beige", realWorldScale: 2.0 },
  { id: "floor-carpet-grey", name: "Grey Carpet", type: "carpet", subtype: "berber", thumbnail: "/textures/floors/carpet-grey-thumb.jpg", textureSetId: "ts-carpet-grey", realWorldScale: 2.0 },
  // Concrete
  { id: "floor-concrete-polished", name: "Polished Concrete", type: "concrete", subtype: "polished", thumbnail: "/textures/floors/concrete-polished-thumb.jpg", textureSetId: "ts-concrete-polished", realWorldScale: 2.0 },
  { id: "floor-concrete-raw", name: "Raw Concrete", type: "concrete", subtype: "raw", thumbnail: "/textures/floors/concrete-raw-thumb.jpg", textureSetId: "ts-concrete-raw", realWorldScale: 2.0 },
  // Laminate
  { id: "floor-laminate-grey", name: "Grey Laminate", type: "laminate", subtype: "grey-oak", thumbnail: "/textures/floors/laminate-grey-thumb.jpg", textureSetId: "ts-laminate-grey", realWorldScale: 1.2 },
];

const S3_TEXTURE_BASE = process.env.S3_TEXTURE_BASE_URL ?? "https://milkdog-assets.s3.us-east-1.amazonaws.com/textures";

export const materialsRouter = router({
  /**
   * List all available wall paint presets.
   */
  listWallPaints: publicProcedure
    .input(
      z
        .object({
          palette: z
            .enum(["neutrals", "warm", "cool", "bold"])
            .optional(),
        })
        .optional(),
    )
    .query(({ input }) => {
      if (input?.palette) {
        return PAINT_PRESETS.filter((p) => p.palette === input.palette);
      }
      return PAINT_PRESETS;
    }),

  /**
   * List all available floor material presets.
   */
  listFloorMaterials: publicProcedure
    .input(
      z
        .object({
          type: z
            .enum(["hardwood", "tile", "carpet", "concrete", "laminate"])
            .optional(),
        })
        .optional(),
    )
    .query(({ input }) => {
      if (input?.type) {
        return FLOOR_PRESETS.filter((p) => p.type === input.type);
      }
      return FLOOR_PRESETS;
    }),

  /**
   * Get S3 URLs for a texture set (albedo, normal, roughness, AO).
   */
  getTextureSetUrl: publicProcedure
    .input(z.object({ textureSetId: z.string() }))
    .query(({ input }): TextureSet => {
      const baseUrl = `${S3_TEXTURE_BASE}/${input.textureSetId}`;
      return {
        id: input.textureSetId,
        albedoUrl: `${baseUrl}/albedo.jpg`,
        normalUrl: `${baseUrl}/normal.jpg`,
        roughnessUrl: `${baseUrl}/roughness.jpg`,
        aoUrl: `${baseUrl}/ao.jpg`,
      };
    }),
});
