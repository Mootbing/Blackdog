import type { Point3D } from './room';

export type CollabRole = 'owner' | 'editor' | 'viewer';

export interface AwarenessState {
  userId: string;
  displayName: string;
  color: string;
  cursorPosition: Point3D | null;
  selectedObjectId: string | null;
  isEditing: boolean;
}

export interface CollabSessionInfo {
  id: string;
  projectId: string;
  participants: CollabParticipantInfo[];
  status: 'active' | 'ended';
}

export interface CollabParticipantInfo {
  id: string;
  displayName: string;
  role: CollabRole;
  isOnline: boolean;
}
