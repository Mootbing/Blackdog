import type { Tool } from "@anthropic-ai/sdk/resources/messages";

/**
 * Tool definitions for the AI design assistant.
 * Each tool has a name, description, and input_schema (JSON Schema).
 *
 * Tools are layer-conscious and coordinate-conscious — they require
 * exact positions and validate against collisions.
 */
export const assistantTools: Tool[] = [
  {
    name: "searchProducts",
    description:
      "Search the product catalog for furniture and decor items. Use maxWidth/maxDepth to ensure items fit the available space. Always check dimensions against the room before recommending.",
    input_schema: {
      type: "object" as const,
      properties: {
        query: {
          type: "string",
          description: "Search query for products",
        },
        category: {
          type: "string",
          description: "Optional category filter (e.g. 'sofa', 'table', 'lamp', 'rug', 'shelf')",
        },
        maxPrice: {
          type: "number",
          description: "Maximum price filter",
        },
        maxWidth: {
          type: "number",
          description: "Maximum width in meters — use to ensure item fits the wall/space",
        },
        maxDepth: {
          type: "number",
          description: "Maximum depth in meters",
        },
        maxHeight: {
          type: "number",
          description: "Maximum height in meters — use for items near windows or low ceilings",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "placeItem",
    description:
      "Place a product into the room at a PRECISE position with rotation. You MUST compute exact coordinates that avoid all collisions. Y should always be 0 (floor level) unless the item is wall-mounted.",
    input_schema: {
      type: "object" as const,
      properties: {
        productVariantId: {
          type: "string",
          description: "The variant ID of the product to place",
        },
        position: {
          type: "object",
          description: "Exact position in room coordinates. X/Z on floor plane, Y=0 for floor items.",
          properties: {
            x: { type: "number", description: "X coordinate (left-right on floor)" },
            y: { type: "number", description: "Y coordinate (height, usually 0)" },
            z: { type: "number", description: "Z coordinate (front-back on floor)" },
          },
          required: ["x", "y", "z"],
        },
        rotation: {
          type: "number",
          description: "Y-axis rotation in degrees. 0=faces +Z, 90=faces +X, 180=faces -Z, 270=faces -X. Items against a wall should face INTO the room.",
        },
        designReason: {
          type: "string",
          description: "Brief explanation of why this position and rotation were chosen (design principle applied).",
        },
      },
      required: ["productVariantId", "position", "rotation"],
    },
  },
  {
    name: "moveItem",
    description:
      "Move an existing item to a new position and/or rotation. Use this to fix collisions or improve the layout.",
    input_schema: {
      type: "object" as const,
      properties: {
        objectId: {
          type: "string",
          description: "The scene object ID to move",
        },
        position: {
          type: "object",
          properties: {
            x: { type: "number" },
            y: { type: "number" },
            z: { type: "number" },
          },
          required: ["x", "y", "z"],
        },
        rotation: {
          type: "number",
          description: "New Y-axis rotation in degrees",
        },
      },
      required: ["objectId", "position"],
    },
  },
  {
    name: "removeItem",
    description:
      "Remove an item from the room. Use when the user asks to delete furniture or to resolve an unresolvable collision.",
    input_schema: {
      type: "object" as const,
      properties: {
        objectId: {
          type: "string",
          description: "The scene object ID to remove",
        },
      },
      required: ["objectId"],
    },
  },
  {
    name: "swapItem",
    description:
      "Replace an existing item with a different product, keeping the same position. Useful when a product is too big and causes a collision — swap it for a smaller alternative.",
    input_schema: {
      type: "object" as const,
      properties: {
        objectId: {
          type: "string",
          description: "The scene object ID to replace",
        },
        newProductVariantId: {
          type: "string",
          description: "The variant ID of the replacement product",
        },
      },
      required: ["objectId", "newProductVariantId"],
    },
  },
  {
    name: "checkPlacement",
    description:
      "Validate a proposed position BEFORE placing an item. Returns whether the position is collision-free, what it would collide with, and suggests a better position if needed. ALWAYS call this before placeItem for large furniture.",
    input_schema: {
      type: "object" as const,
      properties: {
        width: {
          type: "number",
          description: "Item width in meters",
        },
        height: {
          type: "number",
          description: "Item height in meters",
        },
        depth: {
          type: "number",
          description: "Item depth in meters",
        },
        position: {
          type: "object",
          properties: {
            x: { type: "number" },
            y: { type: "number" },
            z: { type: "number" },
          },
          required: ["x", "y", "z"],
        },
        rotation: {
          type: "number",
          description: "Y-axis rotation in degrees",
        },
      },
      required: ["width", "height", "depth", "position"],
    },
  },
  {
    name: "getAvailablePositions",
    description:
      "Get a list of collision-free positions where an item of given dimensions could be placed. Returns wall-aligned positions and center positions with recommended rotations.",
    input_schema: {
      type: "object" as const,
      properties: {
        width: {
          type: "number",
          description: "Item width in meters",
        },
        depth: {
          type: "number",
          description: "Item depth in meters",
        },
        preferWall: {
          type: "boolean",
          description: "If true, prioritize wall-aligned positions (sofas, shelves). If false, prefer center positions (tables).",
        },
      },
      required: ["width", "depth"],
    },
  },
  {
    name: "setWallColor",
    description: "Change the wall color of the room or a specific wall.",
    input_schema: {
      type: "object" as const,
      properties: {
        color: {
          type: "string",
          description: "Hex color code (e.g. '#F5F5DC')",
        },
        wallId: {
          type: "string",
          description: "Optional specific wall ID. If omitted, applies to all walls.",
        },
        finish: {
          type: "string",
          enum: ["matte", "satin", "gloss"],
          description: "Paint finish type",
        },
      },
      required: ["color"],
    },
  },
  {
    name: "setFloorMaterial",
    description: "Change the floor material of the room.",
    input_schema: {
      type: "object" as const,
      properties: {
        type: {
          type: "string",
          description: "Floor type (e.g. 'hardwood', 'tile', 'carpet')",
        },
        textureSetId: {
          type: "string",
          description: "Optional texture set ID for the material",
        },
      },
      required: ["type"],
    },
  },
  {
    name: "setTimeOfDay",
    description:
      "Change the simulated time of day to see how natural light affects the room.",
    input_schema: {
      type: "object" as const,
      properties: {
        hour: {
          type: "number",
          description: "Hour of day (0-23)",
        },
        minute: {
          type: "number",
          description: "Minute (0-59)",
        },
      },
      required: ["hour"],
    },
  },
  {
    name: "checkFit",
    description:
      "Check if a product can physically fit through all doorways to reach the target room.",
    input_schema: {
      type: "object" as const,
      properties: {
        productVariantId: {
          type: "string",
          description: "The variant ID of the product to check",
        },
      },
      required: ["productVariantId"],
    },
  },
  {
    name: "getAlternatives",
    description:
      "Find cheaper or smaller alternatives for a product. Use when the original is too expensive, too large, or causes collisions.",
    input_schema: {
      type: "object" as const,
      properties: {
        objectId: {
          type: "string",
          description: "The scene object ID to find alternatives for",
        },
        cheaper: {
          type: "boolean",
          description: "If true, prioritize cheaper alternatives",
        },
        smaller: {
          type: "boolean",
          description: "If true, prioritize alternatives with smaller dimensions",
        },
      },
      required: ["objectId"],
    },
  },
];
