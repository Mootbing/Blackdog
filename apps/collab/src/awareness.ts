import type { AwarenessState } from "@blackdog/types";
import type { Point3D } from "@blackdog/types";

// 12 distinct colors for assigning cursor colors to participants.
// Chosen for high contrast against typical 3D scene backgrounds and
// distinguishability from each other (including for common color-vision
// deficiencies).
const PARTICIPANT_COLORS = [
  "#E06C75", // soft red
  "#61AFEF", // blue
  "#98C379", // green
  "#E5C07B", // gold
  "#C678DD", // purple
  "#56B6C2", // cyan
  "#D19A66", // orange
  "#BE5046", // dark red
  "#7EC8E3", // sky blue
  "#A3BE8C", // sage
  "#EBCB8B", // sand
  "#B48EAD", // mauve
] as const;

/**
 * Returns a color from the palette for a given participant index.
 * Wraps around if there are more participants than colors.
 */
export function getParticipantColor(index: number): string {
  return PARTICIPANT_COLORS[index % PARTICIPANT_COLORS.length]!;
}

/**
 * Builds a properly shaped AwarenessState object suitable for broadcasting
 * via the Yjs awareness protocol.
 */
export function formatAwarenessState(
  userId: string,
  displayName: string,
  color: string,
  cursorPosition: Point3D | null = null,
  selectedObjectId: string | null = null,
  isEditing: boolean = false,
): AwarenessState {
  return {
    userId,
    displayName,
    color,
    cursorPosition,
    selectedObjectId,
    isEditing,
  };
}
