import { PrismaClient, Role, ProductStatus, ModelStatus } from "@prisma/client";

const prisma = new PrismaClient();

interface SeedProduct {
  name: string;
  slug: string;
  category: string;
  subcategory?: string;
  tags: string[];
  priceMin: number;
  priceMax: number;
  dimWidth: number;
  dimHeight: number;
  dimDepth: number;
  variants: {
    sku: string;
    name: string;
    color?: string;
    colorHex?: string;
    material?: string;
    price: number;
  }[];
}

const PRODUCTS: SeedProduct[] = [
  {
    name: "Norra Sofa",
    slug: "norra-sofa",
    category: "seating",
    subcategory: "sofas",
    tags: ["sofa", "living-room", "modern"],
    priceMin: 1299,
    priceMax: 1599,
    dimWidth: 2.1,
    dimHeight: 0.85,
    dimDepth: 0.95,
    variants: [
      { sku: "NORRA-GRY", name: "Norra Sofa — Grey", color: "Grey", colorHex: "#8B8B8B", material: "Linen", price: 1299 },
      { sku: "NORRA-NVY", name: "Norra Sofa — Navy", color: "Navy", colorHex: "#1B2A4A", material: "Linen", price: 1299 },
    ],
  },
  {
    name: "Rivo Coffee Table",
    slug: "rivo-coffee-table",
    category: "tables",
    subcategory: "coffee-tables",
    tags: ["coffee-table", "living-room", "walnut"],
    priceMin: 449,
    priceMax: 449,
    dimWidth: 1.2,
    dimHeight: 0.45,
    dimDepth: 0.6,
    variants: [
      { sku: "RIVO-WNT", name: "Rivo Coffee Table — Walnut", color: "Walnut", colorHex: "#5C4033", material: "Solid Walnut", price: 449 },
    ],
  },
  {
    name: "Helix Standing Desk",
    slug: "helix-standing-desk",
    category: "tables",
    subcategory: "desks",
    tags: ["desk", "office", "standing-desk", "adjustable"],
    priceMin: 699,
    priceMax: 799,
    dimWidth: 1.5,
    dimHeight: 0.75,
    dimDepth: 0.7,
    variants: [
      { sku: "HELIX-WHT", name: "Helix Desk — White Oak", color: "White Oak", colorHex: "#D4C5A9", material: "White Oak Veneer", price: 699 },
      { sku: "HELIX-BLK", name: "Helix Desk — Black", color: "Black", colorHex: "#1A1A1A", material: "Matte Laminate", price: 799 },
    ],
  },
  {
    name: "Arc Dining Chair",
    slug: "arc-dining-chair",
    category: "seating",
    subcategory: "dining-chairs",
    tags: ["chair", "dining", "scandinavian"],
    priceMin: 249,
    priceMax: 289,
    dimWidth: 0.52,
    dimHeight: 0.82,
    dimDepth: 0.55,
    variants: [
      { sku: "ARC-NAT", name: "Arc Chair — Natural", color: "Natural", colorHex: "#C8B078", material: "Beech", price: 249 },
      { sku: "ARC-BLK", name: "Arc Chair — Black", color: "Black", colorHex: "#222222", material: "Beech (stained)", price: 289 },
    ],
  },
  {
    name: "Kolumn Bookshelf",
    slug: "kolumn-bookshelf",
    category: "storage",
    subcategory: "bookshelves",
    tags: ["bookshelf", "storage", "living-room", "office"],
    priceMin: 599,
    priceMax: 599,
    dimWidth: 0.8,
    dimHeight: 1.85,
    dimDepth: 0.35,
    variants: [
      { sku: "KOLUMN-OAK", name: "Kolumn Bookshelf — Oak", color: "Oak", colorHex: "#B8944F", material: "Solid Oak", price: 599 },
    ],
  },
  {
    name: "Spire Floor Lamp",
    slug: "spire-floor-lamp",
    category: "lighting",
    subcategory: "floor-lamps",
    tags: ["lamp", "floor-lamp", "modern", "lighting"],
    priceMin: 189,
    priceMax: 219,
    dimWidth: 0.35,
    dimHeight: 1.6,
    dimDepth: 0.35,
    variants: [
      { sku: "SPIRE-BRS", name: "Spire Floor Lamp — Brass", color: "Brass", colorHex: "#B5A642", material: "Brushed Brass", price: 219 },
      { sku: "SPIRE-MBK", name: "Spire Floor Lamp — Matte Black", color: "Matte Black", colorHex: "#2C2C2C", material: "Powder-coated Steel", price: 189 },
    ],
  },
  {
    name: "Havn Dining Table",
    slug: "havn-dining-table",
    category: "tables",
    subcategory: "dining-tables",
    tags: ["dining-table", "dining-room", "solid-wood"],
    priceMin: 1499,
    priceMax: 1499,
    dimWidth: 2.0,
    dimHeight: 0.76,
    dimDepth: 0.95,
    variants: [
      { sku: "HAVN-WNT", name: "Havn Dining Table — Walnut", color: "Walnut", colorHex: "#5C4033", material: "Solid Walnut", price: 1499 },
    ],
  },
  {
    name: "Drift Bed Frame",
    slug: "drift-bed-frame",
    category: "bedroom",
    subcategory: "bed-frames",
    tags: ["bed", "bedroom", "queen", "platform"],
    priceMin: 899,
    priceMax: 1099,
    dimWidth: 1.65,
    dimHeight: 0.35,
    dimDepth: 2.15,
    variants: [
      { sku: "DRIFT-Q-NAT", name: "Drift Bed Frame — Queen Natural", color: "Natural", colorHex: "#C4A35A", material: "Ash", price: 899 },
      { sku: "DRIFT-K-NAT", name: "Drift Bed Frame — King Natural", color: "Natural", colorHex: "#C4A35A", material: "Ash", price: 1099 },
    ],
  },
  {
    name: "Kuro Nightstand",
    slug: "kuro-nightstand",
    category: "bedroom",
    subcategory: "nightstands",
    tags: ["nightstand", "bedroom", "minimalist"],
    priceMin: 329,
    priceMax: 329,
    dimWidth: 0.45,
    dimHeight: 0.55,
    dimDepth: 0.4,
    variants: [
      { sku: "KURO-WNT", name: "Kuro Nightstand — Walnut", color: "Walnut", colorHex: "#5C4033", material: "Walnut Veneer", price: 329 },
    ],
  },
  {
    name: "Linje TV Stand",
    slug: "linje-tv-stand",
    category: "storage",
    subcategory: "tv-stands",
    tags: ["tv-stand", "living-room", "media-console"],
    priceMin: 549,
    priceMax: 649,
    dimWidth: 1.6,
    dimHeight: 0.5,
    dimDepth: 0.4,
    variants: [
      { sku: "LINJE-OAK", name: "Linje TV Stand — Oak", color: "Oak", colorHex: "#B8944F", material: "Oak Veneer", price: 549 },
      { sku: "LINJE-WNT", name: "Linje TV Stand — Walnut", color: "Walnut", colorHex: "#5C4033", material: "Walnut Veneer", price: 649 },
    ],
  },
];

async function main() {
  console.log("Seeding BlackDog database...\n");

  await prisma.$transaction(async (tx) => {
    // -----------------------------------------------------------------------
    // 1. Admin user
    // -----------------------------------------------------------------------
    const admin = await tx.user.upsert({
      where: { email: "admin@blackdog.app" },
      update: {},
      create: {
        email: "admin@blackdog.app",
        name: "BlackDog Admin",
        role: Role.ADMIN,
        emailVerified: new Date(),
      },
    });
    console.log(`  Created admin user: ${admin.email} (${admin.id})`);

    // -----------------------------------------------------------------------
    // 2. Products + variants
    // -----------------------------------------------------------------------
    const createdProducts: { productId: string; firstVariantId: string }[] = [];

    for (const p of PRODUCTS) {
      const product = await tx.product.upsert({
        where: { slug: p.slug },
        update: {},
        create: {
          name: p.name,
          slug: p.slug,
          category: p.category,
          subcategory: p.subcategory,
          tags: p.tags,
          priceMin: p.priceMin,
          priceMax: p.priceMax,
          dimWidth: p.dimWidth,
          dimHeight: p.dimHeight,
          dimDepth: p.dimDepth,
          status: ProductStatus.ACTIVE,
          variants: {
            create: p.variants.map((v) => ({
              sku: v.sku,
              name: v.name,
              color: v.color,
              colorHex: v.colorHex,
              material: v.material,
              price: v.price,
            })),
          },
        },
        include: { variants: true },
      });

      createdProducts.push({
        productId: product.id,
        firstVariantId: product.variants[0]!.id,
      });

      console.log(
        `  Created product: ${product.name} (${product.variants.length} variant${product.variants.length > 1 ? "s" : ""})`,
      );
    }

    // -----------------------------------------------------------------------
    // 3. Sample Model3D records for the first 3 products
    // -----------------------------------------------------------------------
    const modelsToCreate = createdProducts.slice(0, 3);

    for (let i = 0; i < modelsToCreate.length; i++) {
      const { firstVariantId } = modelsToCreate[i]!;
      const slug = PRODUCTS[i]!.slug;

      const model = await tx.model3D.create({
        data: {
          productVariantId: firstVariantId,
          fileUrl: `https://cdn.blackdog.app/models/${slug}.glb`,
          format: "glb",
          fileSize: 1_500_000 + i * 500_000,
          vertexCount: 12_000 + i * 4_000,
          faceCount: 8_000 + i * 2_500,
          dracoCompressed: false,
          status: ModelStatus.READY,
        },
      });

      console.log(`  Created Model3D: ${slug} (${model.id})`);
    }

    console.log("\nSeed complete.");
  });
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
