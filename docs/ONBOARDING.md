# Retailer Partner Onboarding Checklist

This document outlines the step-by-step process for onboarding a new retail partner onto the BlackDog platform. Each step includes technical requirements and expected deliverables.

---

## Overview

BlackDog integrates with furniture retailers to display their products in 3D room designs. Partners provide product catalog data, 3D models, and affiliate tracking information. In return, partners receive a new sales channel with high-intent buyers who have already designed their room.

---

## Onboarding Checklist

### Step 1: Sign Partnership Agreement

- [ ] NDA executed (if required for catalog data sharing)
- [ ] Partnership agreement signed covering:
  - Scope of product catalog to be listed
  - Pricing and availability data refresh frequency
  - 3D model licensing terms
  - Affiliate commission structure and tracking
  - Data usage rights and restrictions
  - Term and termination clauses
  - Trademark usage authorization

**Deliverable:** Signed partnership agreement (PDF)

**Contact:** partners@blackdog.app

---

### Step 2: Provide Product Catalog Feed

- [ ] Choose feed format:
  - **CSV** -- Simplest option. Template provided below.
  - **JSON** -- Structured format for complex catalogs. Schema provided below.
  - **API** -- Direct API access to partner's product catalog (preferred for large catalogs with frequent updates).
- [ ] Include required fields for each product:
  - Product name
  - SKU / unique identifier
  - Category and subcategory
  - Description
  - Price (or price range for multi-variant products)
  - Product dimensions (width, height, depth) in centimeters
  - Product images (at least one; high-resolution preferred)
  - Availability / in-stock status
  - Product page URL
- [ ] Include optional fields (recommended):
  - Variant information (color, size, material) with per-variant SKUs
  - Tags / style attributes (e.g., "modern", "scandinavian", "velvet")
  - Shipping box dimensions (for fit check -- width, height, depth of the shipping carton)
  - Weight
  - Delivery estimate (min/max days or regional estimates)
- [ ] Confirm feed refresh frequency:
  - **Real-time API:** preferred for price/stock accuracy
  - **Daily feed:** acceptable for most partners
  - **Weekly feed:** minimum acceptable frequency

**Technical Requirements:**

CSV template:
```csv
sku,name,category,subcategory,description,price,currency,width_cm,height_cm,depth_cm,image_url,product_url,in_stock,color,material,tags
PROD-001,"Modern Sofa",seating,sofa,"3-seater modern sofa with...",899.00,USD,220,85,95,https://...,https://...,true,gray,fabric,"modern;3-seater;fabric"
```

JSON schema:
```json
{
  "products": [{
    "sku": "string (required)",
    "name": "string (required)",
    "category": "string (required)",
    "subcategory": "string",
    "description": "string",
    "price": "number (required)",
    "currency": "string (default: USD)",
    "dimensions": {
      "width_cm": "number (required)",
      "height_cm": "number (required)",
      "depth_cm": "number (required)"
    },
    "images": ["string (URL)"],
    "product_url": "string (required)",
    "in_stock": "boolean (required)",
    "variants": [{
      "sku": "string",
      "name": "string",
      "color": "string",
      "color_hex": "string (#RRGGBB)",
      "size": "string",
      "material": "string",
      "price": "number",
      "in_stock": "boolean"
    }],
    "tags": ["string"],
    "shipping_box": {
      "width_cm": "number",
      "height_cm": "number",
      "depth_cm": "number"
    },
    "delivery_min_days": "number",
    "delivery_max_days": "number",
    "delivery_note": "string"
  }]
}
```

**Deliverable:** Initial catalog feed (CSV, JSON, or API endpoint with credentials)

---

### Step 3: Provide 3D Model Files

- [ ] Choose model delivery method:
  - **Self-provided:** Partner provides GLB/glTF files for each product
  - **Model creation service:** BlackDog creates models from product photos and dimensions (additional cost)
  - **Existing 3D assets:** Partner has models in other formats (FBX, OBJ, USDZ) -- BlackDog converts
- [ ] Model technical requirements:
  - **Preferred format:** GLB (glTF 2.0 Binary)
  - **Accepted formats:** GLB, glTF, FBX, OBJ, USDZ
  - **Polygon budget:** 10,000-50,000 triangles per model (BlackDog generates LODs automatically)
  - **Textures:** PBR materials (baseColor, metallicRoughness, normal). Max texture size: 2048x2048px
  - **Scale:** Real-world scale in meters (a 2.2m wide sofa should be 2.2 units wide)
  - **Pivot point:** Bottom center of the object (floor level, Y=0)
  - **Orientation:** Front-facing along negative Z axis
- [ ] Provide at least one model per product (or per variant if geometry differs by variant)
- [ ] Models must be licensed for use in the BlackDog platform (see partnership agreement)

**Model Quality -- What the Pipeline Checks (QA):**
- Scale matches product dimensions within 5% tolerance
- Textures are 2048px or smaller
- Pivot point is at floor level (Y=0)
- Geometry is manifold (watertight)
- Collision mesh is present or can be generated from bounding box

**Deliverable:** 3D model files uploaded to the BlackDog vendor portal (or delivered via secure file transfer)

---

### Step 4: Set Up Affiliate Tracking

- [ ] Provide affiliate program details:
  - Affiliate network (e.g., Amazon Associates, CJ Affiliate, ShareASale, direct)
  - Affiliate ID / associate tag
  - Link format template (e.g., `https://partner.com/product/{sku}?tag={affiliateId}`)
  - Commission structure (percentage or flat rate per category)
  - Cookie duration (how long after click the commission is attributed)
- [ ] Confirm tracking mechanism:
  - **URL parameter:** Affiliate ID appended to product links (most common)
  - **Sub-ID tracking:** BlackDog passes a sub-ID for per-user attribution (if supported)
  - **Pixel/postback:** Conversion tracking via pixel or server-to-server postback
- [ ] Test affiliate link generation with sample products
- [ ] Confirm commission reporting dashboard access for BlackDog

**Deliverable:** Affiliate credentials and link format template

---

### Step 5: Configure Delivery Estimate Data Source

- [ ] Choose delivery data method:
  - **API endpoint:** Partner provides an API to query delivery estimates by SKU and zip code
  - **Static estimates:** Partner provides regional delivery ranges (e.g., "3-5 business days domestic, 2-4 weeks international")
  - **Feed field:** Delivery estimates included in the product catalog feed (Step 2)
- [ ] Provide delivery data fields:
  - Minimum delivery days
  - Maximum delivery days
  - Delivery note (e.g., "Prime 2-day shipping", "Ships from warehouse in 2-3 weeks")
  - Regional variations (if applicable)
- [ ] Confirm delivery estimate refresh frequency (should match catalog feed refresh)

**Deliverable:** Delivery estimate data source configuration

---

### Step 6: Review and Approve Product Listings

- [ ] BlackDog imports the catalog feed and processes 3D models through the asset pipeline
- [ ] Partner reviews product listings on the BlackDog staging environment:
  - Product names, descriptions, and categories are correct
  - Prices match the partner's current pricing
  - 3D models accurately represent the products
  - Affiliate links redirect correctly to the partner's product pages
  - Delivery estimates are reasonable
- [ ] Partner approves listings for production (or provides corrections)
- [ ] BlackDog indexes approved products in Typesense search

**Deliverable:** Written approval of product listings (email confirmation is sufficient)

---

### Step 7: Test Checkout Flow End-to-End

- [ ] Perform a test purchase through the full flow:
  1. Search for a partner product in the catalog
  2. Place it in a 3D room design
  3. Add to cart
  4. Proceed to checkout
  5. Verify Stripe redirect works (test mode)
  6. Verify affiliate link redirect to partner's product page
  7. Confirm affiliate tracking captures the test conversion
- [ ] Test the "Buy the whole room" flow with multiple partner products
- [ ] Test fit check warnings (using a product with known large dimensions)
- [ ] Test delivery estimate display in the cart
- [ ] Verify partner product appears correctly in shared room links

**Deliverable:** Test completion sign-off

---

### Step 8: Go-Live Checklist

- [ ] All product listings approved (Step 6)
- [ ] Checkout flow tested and confirmed (Step 7)
- [ ] Affiliate tracking verified with a real (small) test purchase
- [ ] Delivery estimates live and refreshing at agreed frequency
- [ ] Stock checker job configured for partner (6-hour refresh cycle)
- [ ] Legal disclaimers in place:
  - Trademark attribution on product listings
  - Affiliate link disclosure visible to users
  - Data usage compliant with partnership agreement
- [ ] Partner's contact added to BlackDog's operations team for:
  - Catalog update notifications
  - Stock/availability escalations
  - Model quality issues
  - Billing and commission reconciliation
- [ ] Products switched from staging to production
- [ ] Search index updated with live products

**Deliverable:** Go-live confirmation email to partner

---

## Technical Integration Summary

| Component | Partner Provides | BlackDog Handles |
|-----------|-----------------|-----------------|
| Product data | Catalog feed (CSV/JSON/API) | Import, normalize, index in Typesense |
| 3D models | GLB files (or other formats) | Asset pipeline: normalize, Draco compress, LOD, USDZ, thumbnail, QA |
| Pricing | Prices in feed + API for updates | Cache, refresh every 6 hours, display with "as of" timestamp |
| Affiliate links | Affiliate ID + link template | Generate links, display with FTC disclosure, track clicks |
| Delivery estimates | Delivery data (API/static/feed) | Aggregate across vendors, show timeline, highlight bottlenecks |
| Stock status | Availability in feed + API | Check every 6 hours, show out-of-stock badges, suggest alternatives |

---

## Contact Information Template

Please provide the following contacts for ongoing partnership management:

```
Partner Name: ___________________________
Primary Contact: ________________________
  Email: ________________________________
  Phone: ________________________________

Technical Contact (catalog/API integration):
  Name: _________________________________
  Email: ________________________________

Affiliate Program Contact:
  Name: _________________________________
  Email: ________________________________

3D Model Contact (if different):
  Name: _________________________________
  Email: ________________________________

Escalation Contact:
  Name: _________________________________
  Email: ________________________________
  Phone: ________________________________
```

---

## Questions?

Reach out to the BlackDog partnerships team at **partners@blackdog.app** for any questions about the onboarding process.
