import type { Tool } from "@anthropic-ai/sdk/resources/messages";

/**
 * Tool definitions for the AI design assistant.
 * Each tool has a name, description, and input_schema (JSON Schema).
 */
export const assistantTools: Tool[] = [
  {
    name: "searchProducts",
    description:
      "Search the product catalog for furniture and decor items. Use this when the user asks to find, browse, or recommend products.",
    input_schema: {
      type: "object" as const,
      properties: {
        query: {
          type: "string",
          description: "Search query for products",
        },
        category: {
          type: "string",
          description: "Optional category filter (e.g. 'sofa', 'table', 'lamp')",
        },
        maxPrice: {
          type: "number",
          description: "Maximum price filter",
        },
        maxWidth: {
          type: "number",
          description: "Maximum width in meters",
        },
        maxDepth: {
          type: "number",
          description: "Maximum depth in meters",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "placeItem",
    description:
      "Place a product into the room at a specified position. Use after the user selects or approves a product.",
    input_schema: {
      type: "object" as const,
      properties: {
        productVariantId: {
          type: "string",
          description: "The variant ID of the product to place",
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
      required: ["productVariantId", "position"],
    },
  },
  {
    name: "removeItem",
    description:
      "Remove an item from the room. Use when the user asks to delete or remove furniture.",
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
      "Replace an existing item with a different product, keeping the same position.",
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
      "Find cheaper or similar alternatives for a product currently in the room.",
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
      },
      required: ["objectId"],
    },
  },
];
