import { z } from "zod";
import { router, publicProcedure } from "../trpc";
import { searchProductsSchema, suggestSchema } from "@blackdog/validators";

export interface AmazonProduct {
  id: string;
  asin: string;
  name: string;
  price: number;
  thumbnail: string;
  category: string;
  url: string;
  modelUrl: string | null;
  dimensions: { width: number; height: number; depth: number } | null;
  rating: number;
  vendor: string;
}

// Free GLB models from KhronosGroup glTF sample assets and other CC0 sources
const GLB = {
  chair: "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/SheenChair/glTF-Binary/SheenChair.glb",
  lantern: "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Lantern/glTF-Binary/Lantern.glb",
  box: "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Box/glTF-Binary/Box.glb",
  duck: "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Duck/glTF-Binary/Duck.glb",
  avocado: "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Avocado/glTF-Binary/Avocado.glb",
  waterBottle: "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/WaterBottle/glTF-Binary/WaterBottle.glb",
  antiqueCamera: "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/AntiqueCamera/glTF-Binary/AntiqueCamera.glb",
  damagedHelmet: "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/DamagedHelmet/glTF-Binary/DamagedHelmet.glb",
};

// Furniture catalog with Amazon product info + free 3D models where available
const FURNITURE_CATALOG: AmazonProduct[] = [
  // Sofas
  { id: "B0CZRKVGJN", asin: "B0CZRKVGJN", name: "Modway Engage Mid-Century Modern Sofa", price: 899.99, thumbnail: "https://m.media-amazon.com/images/I/71kHe5kd-EL._AC_SL1500_.jpg", category: "sofa", url: "https://www.amazon.com/dp/B0CZRKVGJN", modelUrl: null, dimensions: { width: 1.78, height: 0.84, depth: 0.84 }, rating: 4.3, vendor: "amazon" },
  { id: "B086RKPN2V", asin: "B086RKPN2V", name: "Zinus Ricardo Sofa Couch - Dark Grey", price: 349.99, thumbnail: "https://m.media-amazon.com/images/I/81jOldrFO5L._AC_SL1500_.jpg", category: "sofa", url: "https://www.amazon.com/dp/B086RKPN2V", modelUrl: null, dimensions: { width: 1.98, height: 0.81, depth: 0.79 }, rating: 4.4, vendor: "amazon" },
  { id: "B0B7GTV2KP", asin: "B0B7GTV2KP", name: "HONBAY Reversible Sectional Sofa L-Shape", price: 569.99, thumbnail: "https://m.media-amazon.com/images/I/71jDKOcuJqL._AC_SL1500_.jpg", category: "sofa", url: "https://www.amazon.com/dp/B0B7GTV2KP", modelUrl: null, dimensions: { width: 2.56, height: 0.86, depth: 1.52 }, rating: 4.2, vendor: "amazon" },
  { id: "B0D3JN22Q6", asin: "B0D3JN22Q6", name: "Vonanda Velvet Sofa Couch - Emerald Green", price: 379.99, thumbnail: "https://m.media-amazon.com/images/I/71N0LdH7P2L._AC_SL1500_.jpg", category: "sofa", url: "https://www.amazon.com/dp/B0D3JN22Q6", modelUrl: null, dimensions: { width: 1.80, height: 0.78, depth: 0.80 }, rating: 4.5, vendor: "amazon" },

  // Chairs
  { id: "B0BQ1MBX5C", asin: "B0BQ1MBX5C", name: "Hbada Ergonomic Office Chair with Lumbar Support", price: 199.99, thumbnail: "https://m.media-amazon.com/images/I/71Gi1DflclL._AC_SL1500_.jpg", category: "chair", url: "https://www.amazon.com/dp/B0BQ1MBX5C", modelUrl: GLB.chair, dimensions: { width: 0.66, height: 1.14, depth: 0.64 }, rating: 4.4, vendor: "amazon" },
  { id: "B09HYFL8KG", asin: "B09HYFL8KG", name: "SMUG Velvet Accent Chair - Modern Barrel Chair", price: 119.99, thumbnail: "https://m.media-amazon.com/images/I/71qYdIDbJ0L._AC_SL1500_.jpg", category: "chair", url: "https://www.amazon.com/dp/B09HYFL8KG", modelUrl: null, dimensions: { width: 0.72, height: 0.76, depth: 0.68 }, rating: 4.3, vendor: "amazon" },
  { id: "B0BVMTJFQ4", asin: "B0BVMTJFQ4", name: "CangLong Mid-Century Modern Dining Chairs Set of 2", price: 89.99, thumbnail: "https://m.media-amazon.com/images/I/61Bw2TnmOiL._AC_SL1500_.jpg", category: "chair", url: "https://www.amazon.com/dp/B0BVMTJFQ4", modelUrl: null, dimensions: { width: 0.46, height: 0.82, depth: 0.52 }, rating: 4.2, vendor: "amazon" },

  // Tables
  { id: "B09V3DY2VZ", asin: "B09V3DY2VZ", name: "Walker Edison Mid-Century Coffee Table - White Marble", price: 129.99, thumbnail: "https://m.media-amazon.com/images/I/81nN79Q7PnL._AC_SL1500_.jpg", category: "table", url: "https://www.amazon.com/dp/B09V3DY2VZ", modelUrl: GLB.box, dimensions: { width: 1.07, height: 0.46, depth: 0.51 }, rating: 4.5, vendor: "amazon" },
  { id: "B07WGN5D8P", asin: "B07WGN5D8P", name: "Zinus Jen Wood Dining Table - Espresso", price: 199.99, thumbnail: "https://m.media-amazon.com/images/I/81cxJrNQxzL._AC_SL1500_.jpg", category: "table", url: "https://www.amazon.com/dp/B07WGN5D8P", modelUrl: null, dimensions: { width: 1.50, height: 0.74, depth: 0.90 }, rating: 4.5, vendor: "amazon" },
  { id: "B08P56MPBW", asin: "B08P56MPBW", name: "Nathan James Piper Round Side Table - White/Oak", price: 49.99, thumbnail: "https://m.media-amazon.com/images/I/81vZIH3t87L._AC_SL1500_.jpg", category: "table", url: "https://www.amazon.com/dp/B08P56MPBW", modelUrl: null, dimensions: { width: 0.46, height: 0.52, depth: 0.46 }, rating: 4.6, vendor: "amazon" },

  // Desks
  { id: "B08TC99LYJ", asin: "B08TC99LYJ", name: "FEZIBO Standing Desk with Drawer - Rustic Brown", price: 189.99, thumbnail: "https://m.media-amazon.com/images/I/71oCvQbLOeL._AC_SL1500_.jpg", category: "desk", url: "https://www.amazon.com/dp/B08TC99LYJ", modelUrl: GLB.box, dimensions: { width: 1.20, height: 0.75, depth: 0.60 }, rating: 4.5, vendor: "amazon" },
  { id: "B09T5VFLG7", asin: "B09T5VFLG7", name: "CubiCubi Computer Desk with Storage Shelves - 47 inch", price: 69.99, thumbnail: "https://m.media-amazon.com/images/I/71oAc+XPDeL._AC_SL1500_.jpg", category: "desk", url: "https://www.amazon.com/dp/B09T5VFLG7", modelUrl: null, dimensions: { width: 1.19, height: 0.76, depth: 0.50 }, rating: 4.6, vendor: "amazon" },

  // Beds
  { id: "B07K2MLX4Q", asin: "B07K2MLX4Q", name: "Zinus Shalini Upholstered Platform Bed Frame - Queen", price: 229.99, thumbnail: "https://m.media-amazon.com/images/I/91krrZjJVPL._AC_SL1500_.jpg", category: "bed", url: "https://www.amazon.com/dp/B07K2MLX4Q", modelUrl: null, dimensions: { width: 1.57, height: 0.96, depth: 2.14 }, rating: 4.6, vendor: "amazon" },
  { id: "B0BXBWG12V", asin: "B0BXBWG12V", name: "SHA CERLIN Queen Bed Frame with Headboard - Modern", price: 159.99, thumbnail: "https://m.media-amazon.com/images/I/81MjUewVKXL._AC_SL1500_.jpg", category: "bed", url: "https://www.amazon.com/dp/B0BXBWG12V", modelUrl: null, dimensions: { width: 1.60, height: 1.00, depth: 2.10 }, rating: 4.5, vendor: "amazon" },

  // Storage & Shelves
  { id: "B07FDQRXSN", asin: "B07FDQRXSN", name: "VASAGLE Bookshelf 5-Tier Industrial - Rustic Brown", price: 59.99, thumbnail: "https://m.media-amazon.com/images/I/91dpLEiDCHL._AC_SL1500_.jpg", category: "storage", url: "https://www.amazon.com/dp/B07FDQRXSN", modelUrl: GLB.box, dimensions: { width: 0.66, height: 1.50, depth: 0.30 }, rating: 4.6, vendor: "amazon" },
  { id: "B07GKQWYXR", asin: "B07GKQWYXR", name: "SONGMICS 6-Cube Organizer Shelf - White", price: 39.99, thumbnail: "https://m.media-amazon.com/images/I/71H2XC2PLOL._AC_SL1200_.jpg", category: "storage", url: "https://www.amazon.com/dp/B07GKQWYXR", modelUrl: null, dimensions: { width: 1.05, height: 0.72, depth: 0.30 }, rating: 4.5, vendor: "amazon" },
  { id: "B08GKSC7JB", asin: "B08GKSC7JB", name: "WLIVE Dresser for Bedroom with 5 Drawers - Charcoal", price: 59.99, thumbnail: "https://m.media-amazon.com/images/I/81vp6W7dPpL._AC_SL1500_.jpg", category: "storage", url: "https://www.amazon.com/dp/B08GKSC7JB", modelUrl: null, dimensions: { width: 0.84, height: 0.73, depth: 0.30 }, rating: 4.5, vendor: "amazon" },

  // Lighting
  { id: "B07PZF3WVM", asin: "B07PZF3WVM", name: "Brightech Sky LED Torchiere Floor Lamp - Black", price: 39.99, thumbnail: "https://m.media-amazon.com/images/I/61JhDjhW3RL._AC_SL1500_.jpg", category: "lighting", url: "https://www.amazon.com/dp/B07PZF3WVM", modelUrl: GLB.lantern, dimensions: { width: 0.25, height: 1.78, depth: 0.25 }, rating: 4.6, vendor: "amazon" },
  { id: "B08TC99LYJ2", asin: "B073TY18RV", name: "Brightech Maxwell LED Shelf Floor Lamp - Walnut", price: 69.99, thumbnail: "https://m.media-amazon.com/images/I/717TuX-qS+L._AC_SL1500_.jpg", category: "lighting", url: "https://www.amazon.com/dp/B073TY18RV", modelUrl: null, dimensions: { width: 0.26, height: 1.60, depth: 0.26 }, rating: 4.5, vendor: "amazon" },
  { id: "B08HLM3W1W", asin: "B08HLM3W1W", name: "HAITRAL Bedside Table Lamp Set of 2 - Gold", price: 29.99, thumbnail: "https://m.media-amazon.com/images/I/71W9hQlwlWL._AC_SL1500_.jpg", category: "lighting", url: "https://www.amazon.com/dp/B08HLM3W1W", modelUrl: null, dimensions: { width: 0.18, height: 0.41, depth: 0.18 }, rating: 4.4, vendor: "amazon" },

  // Rugs
  { id: "B076J6QMRY", asin: "B076J6QMRY", name: "nuLOOM Moroccan Blythe Area Rug 5x8 - Grey", price: 69.99, thumbnail: "https://m.media-amazon.com/images/I/91BKxYn2xKL._AC_SL1500_.jpg", category: "rug", url: "https://www.amazon.com/dp/B076J6QMRY", modelUrl: null, dimensions: { width: 2.44, height: 0.01, depth: 1.52 }, rating: 4.5, vendor: "amazon" },
  { id: "B0816HKFHF", asin: "B0816HKFHF", name: "Lahome Boho Tribal Area Rug 3x5 - Multi", price: 34.99, thumbnail: "https://m.media-amazon.com/images/I/91e0+vTWqRL._AC_SL1500_.jpg", category: "rug", url: "https://www.amazon.com/dp/B0816HKFHF", modelUrl: null, dimensions: { width: 1.52, height: 0.01, depth: 0.91 }, rating: 4.4, vendor: "amazon" },

  // Decor
  { id: "B07DFGBC9D", asin: "B07DFGBC9D", name: "Nearly Natural Fiddle Leaf Fig Tree 5ft - Green", price: 89.99, thumbnail: "https://m.media-amazon.com/images/I/61mLEr0VZlL._AC_SL1200_.jpg", category: "decor", url: "https://www.amazon.com/dp/B07DFGBC9D", modelUrl: null, dimensions: { width: 0.50, height: 1.52, depth: 0.50 }, rating: 4.3, vendor: "amazon" },
  { id: "B074MHKJZ5", asin: "B074MHKJZ5", name: "Mkono Wall Mirror Round 24 inch - Gold", price: 42.99, thumbnail: "https://m.media-amazon.com/images/I/71OQwUHQ8ML._AC_SL1500_.jpg", category: "decor", url: "https://www.amazon.com/dp/B074MHKJZ5", modelUrl: null, dimensions: { width: 0.61, height: 0.61, depth: 0.03 }, rating: 4.6, vendor: "amazon" },

  // Nightstands
  { id: "B08JH4HKK6", asin: "B08JH4HKK6", name: "WLIVE Nightstand with 2 Drawers - White", price: 44.99, thumbnail: "https://m.media-amazon.com/images/I/81mxfF0T32L._AC_SL1500_.jpg", category: "storage", url: "https://www.amazon.com/dp/B08JH4HKK6", modelUrl: null, dimensions: { width: 0.45, height: 0.50, depth: 0.30 }, rating: 4.5, vendor: "amazon" },

  // TV Stands
  { id: "B0B8Z9Q3PK", asin: "B0B8Z9Q3PK", name: "Walker Edison Modern TV Stand 58 inch - White Oak", price: 199.99, thumbnail: "https://m.media-amazon.com/images/I/81d0CVPqWwL._AC_SL1500_.jpg", category: "storage", url: "https://www.amazon.com/dp/B0B8Z9Q3PK", modelUrl: null, dimensions: { width: 1.47, height: 0.58, depth: 0.41 }, rating: 4.4, vendor: "amazon" },

  // Ottoman
  { id: "B0BNL3TLRY", asin: "B0BNL3TLRY", name: "SONGMICS Storage Ottoman Bench - Dark Grey", price: 64.99, thumbnail: "https://m.media-amazon.com/images/I/71U75Jcj2mL._AC_SL1500_.jpg", category: "sofa", url: "https://www.amazon.com/dp/B0BNL3TLRY", modelUrl: null, dimensions: { width: 0.76, height: 0.43, depth: 0.38 }, rating: 4.5, vendor: "amazon" },
];

// Convert scraped Amazon products to our AmazonProduct format
function scrapedToProduct(s: import("../lib/amazonScraper").AmazonScrapedProduct): AmazonProduct {
  return {
    id: s.asin,
    asin: s.asin,
    name: s.name,
    price: s.price,
    thumbnail: s.thumbnail,
    category: "furniture",
    url: s.url,
    modelUrl: null,
    dimensions: null, // Dimensions not available from search results
    rating: s.rating ?? 0,
    vendor: "amazon",
  };
}

export const searchRouter = router({
  products: publicProcedure
    .input(searchProductsSchema)
    .query(async ({ input }) => {
      const { query, category, page, perPage } = input;

      // Estimate dimensions from product type name
      function estimateDims(typeName: string): { width: number; height: number; depth: number } {
        const t = typeName.toLowerCase();
        if (t.includes('sofa') || t.includes('couch') || t.includes('sectional')) return { width: 2.0, height: 0.85, depth: 0.9 };
        if (t.includes('loveseat')) return { width: 1.5, height: 0.85, depth: 0.9 };
        if (t.includes('armchair') || t.includes('accent chair') || t.includes('recliner')) return { width: 0.75, height: 0.85, depth: 0.8 };
        if (t.includes('office chair') || t.includes('desk chair') || t.includes('gaming')) return { width: 0.65, height: 1.1, depth: 0.65 };
        if (t.includes('dining chair') || t.includes('chair')) return { width: 0.45, height: 0.85, depth: 0.5 };
        if (t.includes('coffee table')) return { width: 1.1, height: 0.45, depth: 0.6 };
        if (t.includes('dining table') || t.includes('table')) return { width: 1.4, height: 0.75, depth: 0.85 };
        if (t.includes('desk')) return { width: 1.2, height: 0.75, depth: 0.6 };
        if (t.includes('bed')) return { width: 1.6, height: 0.4, depth: 2.1 };
        if (t.includes('nightstand') || t.includes('bedside')) return { width: 0.4, height: 0.5, depth: 0.35 };
        if (t.includes('dresser')) return { width: 1.2, height: 0.8, depth: 0.5 };
        if (t.includes('bookcase') || t.includes('shelf') || t.includes('shelving')) return { width: 0.8, height: 1.8, depth: 0.3 };
        if (t.includes('wardrobe') || t.includes('closet')) return { width: 1.0, height: 2.0, depth: 0.6 };
        if (t.includes('tv') || t.includes('media') || t.includes('console')) return { width: 1.5, height: 0.55, depth: 0.4 };
        if (t.includes('floor lamp')) return { width: 0.3, height: 1.5, depth: 0.3 };
        if (t.includes('lamp')) return { width: 0.2, height: 0.45, depth: 0.2 };
        if (t.includes('rug') || t.includes('carpet')) return { width: 2.0, height: 0.01, depth: 1.5 };
        if (t.includes('mirror')) return { width: 0.6, height: 0.8, depth: 0.03 };
        if (t.includes('ottoman') || t.includes('pouf') || t.includes('footstool')) return { width: 0.6, height: 0.4, depth: 0.6 };
        if (t.includes('stool') || t.includes('bar')) return { width: 0.4, height: 0.65, depth: 0.4 };
        if (t.includes('cabinet') || t.includes('sideboard')) return { width: 1.2, height: 0.85, depth: 0.4 };
        return { width: 0.8, height: 0.8, depth: 0.5 };
      }

      // Search all providers in parallel
      const searchTerm = category
        ? `${category} ${query}`.trim()
        : `${query} furniture`.trim();

      if (searchTerm.length >= 2) {
        try {
          const [{ searchIkea }, { searchWalmart }, { searchTarget }, { searchWayfair }] = await Promise.all([
            import("../lib/ikeaScraper"),
            import("../lib/walmartScraper"),
            import("../lib/targetScraper"),
            import("../lib/wayfairScraper"),
          ]);

          const [ikeaResults, walmartResults, targetResults, wayfairResults] = await Promise.all([
            searchIkea(searchTerm, 10, { fetch3DModels: true }).catch(() => []),
            searchWalmart(searchTerm).catch(() => []),
            searchTarget(searchTerm).catch(() => []),
            searchWayfair(searchTerm).catch(() => []),
          ]);

          let allProducts: AmazonProduct[] = [];

          // Map IKEA (with 3D model URLs when available)
          for (const p of ikeaResults) {
            allProducts.push({
              id: `ikea-${p.id}`,
              asin: p.id,
              name: p.name,
              price: p.price,
              thumbnail: p.thumbnail,
              category: p.typeName.toLowerCase() || "furniture",
              url: p.url,
              modelUrl: p.modelUrl ?? null,
              dimensions: estimateDims(p.typeName || p.name),
              rating: p.rating ?? 0,
              vendor: "ikea",
            });
          }

          // Map Walmart
          for (const p of walmartResults) {
            allProducts.push({
              id: `walmart-${p.id}`,
              asin: p.id,
              name: p.name,
              price: p.price,
              thumbnail: p.thumbnail,
              category: "furniture",
              url: p.url,
              modelUrl: null,
              dimensions: p.dimensions ?? estimateDims(p.name),
              rating: p.rating ?? 0,
              vendor: "walmart",
            });
          }

          // Map Target
          for (const p of targetResults) {
            allProducts.push({
              id: `target-${p.id}`,
              asin: p.id,
              name: p.name,
              price: p.price,
              thumbnail: p.thumbnail,
              category: "furniture",
              url: p.url,
              modelUrl: null,
              dimensions: p.dimensions ?? estimateDims(p.name),
              rating: p.rating ?? 0,
              vendor: "target",
            });
          }

          // Map Wayfair (with 3D model URLs when available)
          for (const p of wayfairResults) {
            allProducts.push({
              id: `wayfair-${p.id}`,
              asin: p.id,
              name: p.name,
              price: p.price,
              thumbnail: p.thumbnail,
              category: "furniture",
              url: p.url,
              modelUrl: p.modelUrl ?? null,
              dimensions: p.dimensions ?? estimateDims(p.name),
              rating: p.rating ?? 0,
              vendor: "wayfair",
            });
          }

          // Filter zero-price
          allProducts = allProducts.filter((p) => p.price > 0);

          // Filter by vendor
          if (input.vendors && input.vendors.length > 0) {
            allProducts = allProducts.filter((p) => input.vendors!.includes(p.vendor));
          }

          // Apply price filters
          if (input.minPrice !== undefined) allProducts = allProducts.filter((p) => p.price >= input.minPrice!);
          if (input.maxPrice !== undefined) allProducts = allProducts.filter((p) => p.price <= input.maxPrice!);

          // Sort
          if (input.sortBy === "price_asc") allProducts.sort((a, b) => a.price - b.price);
          else if (input.sortBy === "price_desc") allProducts.sort((a, b) => b.price - a.price);
          else {
            // Interleave results from different providers for variety
            const interleaved: AmazonProduct[] = [];
            const byVendor: Record<string, AmazonProduct[]> = {};
            for (const p of allProducts) {
              (byVendor[p.vendor] ??= []).push(p);
            }
            const vendors = Object.keys(byVendor);
            let i = 0;
            while (interleaved.length < allProducts.length) {
              for (const v of vendors) {
                if (byVendor[v]![i]) interleaved.push(byVendor[v]![i]!);
              }
              i++;
            }
            allProducts = interleaved;
          }

          if (allProducts.length > 0) {
            return {
              products: allProducts.slice(0, perPage),
              total: allProducts.length,
              page,
              source: "multi" as const,
            };
          }
        } catch (err) {
          // Silent fallback to catalog
        }
      }

      // Fallback: use hardcoded catalog
      let filtered = [...FURNITURE_CATALOG];

      if (query && query.length > 0) {
        const q = query.toLowerCase();
        filtered = filtered.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q),
        );
      }

      if (category) {
        const cat = category.toLowerCase();
        filtered = filtered.filter((p) => p.category === cat);
      }

      if (input.minPrice !== undefined) {
        filtered = filtered.filter((p) => p.price >= input.minPrice!);
      }
      if (input.maxPrice !== undefined) {
        filtered = filtered.filter((p) => p.price <= input.maxPrice!);
      }

      if (input.minWidth !== undefined) {
        filtered = filtered.filter(
          (p) => p.dimensions && p.dimensions.width >= input.minWidth! / 100,
        );
      }
      if (input.maxWidth !== undefined) {
        filtered = filtered.filter(
          (p) => p.dimensions && p.dimensions.width <= input.maxWidth! / 100,
        );
      }

      switch (input.sortBy) {
        case "price_asc":
          filtered.sort((a, b) => a.price - b.price);
          break;
        case "price_desc":
          filtered.sort((a, b) => b.price - a.price);
          break;
        case "relevance":
        default:
          break;
      }

      const start = (page - 1) * perPage;
      const paged = filtered.slice(start, start + perPage);

      return {
        products: paged,
        total: filtered.length,
        page,
        source: "catalog" as const,
      };
    }),

  suggest: publicProcedure
    .input(suggestSchema)
    .query(async ({ input }) => {
      const q = input.query.toLowerCase();
      return FURNITURE_CATALOG.filter((p) =>
        p.name.toLowerCase().includes(q),
      )
        .map((p) => p.name)
        .slice(0, 5);
    }),

  syncAll: publicProcedure.mutation(async () => ({ synced: 0 })),
  syncDirty: publicProcedure.mutation(async () => ({ synced: 0 })),
});
