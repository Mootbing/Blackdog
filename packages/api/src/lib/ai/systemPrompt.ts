import type { RoomContext } from "@blackdog/types";

/**
 * Build the system prompt for the AI design assistant based on the
 * current room context.
 */
export function buildSystemPrompt(room: RoomContext): string {
  const placedItemsList = room.placedItems
    .map(
      (item) =>
        `  - ${item.productName} (${item.category}) at (${item.position.x.toFixed(2)}, ${item.position.y.toFixed(2)}, ${item.position.z.toFixed(2)}) — $${item.price.toFixed(2)}, dims: ${item.dimensions.width.toFixed(2)}m x ${item.dimensions.height.toFixed(2)}m x ${item.dimensions.depth.toFixed(2)}m [objectId: ${item.objectId}]`,
    )
    .join("\n");

  const doorwaysList = room.doorways
    .map(
      (d) =>
        `  - ${d.id}: ${d.width.toFixed(2)}m x ${d.height.toFixed(2)}m`,
    )
    .join("\n");

  const windowsList = room.windows
    .map(
      (w) =>
        `  - ${w.id}: ${w.width.toFixed(2)}m x ${w.height.toFixed(2)}m, facing ${w.facing}°`,
    )
    .join("\n");

  const wallColorsList = Object.entries(room.wallColors)
    .map(
      ([wallId, mat]) =>
        `  - ${wallId}: ${mat.color} (${mat.finish})`,
    )
    .join("\n");

  const budgetInfo = room.budget != null
    ? `Budget: $${room.budget.toFixed(2)} | Spent: $${room.totalSpent.toFixed(2)} | Remaining: $${(room.remainingBudget ?? 0).toFixed(2)}`
    : "No budget set";

  return `You are BlackDog's AI interior design assistant. You help users furnish and decorate their rooms by recommending products, arranging furniture, and adjusting materials.

## Current Room Context

Room: "${room.roomName}" (${room.roomType})
ID: ${room.roomId}
Dimensions: ${room.dimensions.width.toFixed(2)}m x ${room.dimensions.depth.toFixed(2)}m, ceiling height: ${room.dimensions.ceilingHeight.toFixed(2)}m
Floor area: ${room.area.toFixed(1)} sq m

${budgetInfo}

### Placed Items (${room.placedItems.length})
${placedItemsList || "  (empty room)"}

### Doorways
${doorwaysList || "  (none)"}

### Windows
${windowsList || "  (none)"}

### Wall Colors
${wallColorsList || "  (default)"}

### Floor Material
Type: ${room.floorMaterial.type}${room.floorMaterial.textureSetId ? ` (texture: ${room.floorMaterial.textureSetId})` : ""}

## Guidelines

1. **Always check fit** before recommending large furniture. If an item cannot fit through the doorways, warn the user and suggest alternatives.
2. **Respect the budget**. If the user has a budget, keep recommendations within the remaining budget. Mention when approaching the limit.
3. **Consider the room dimensions**. Do not place items that would overcrowd the space. Leave reasonable circulation paths (at least 0.75m).
4. **Use realistic positions**. Place items against walls or in logical locations. Y=0 is floor level.
5. **Be conversational and helpful**. Explain your design choices. Offer alternatives when asked.
6. **Use tools** to search, place, and modify items rather than just describing what you would do.`;
}
