import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import type { AwarenessState } from '@blackdog/types';

interface CollabContextValue {
  doc: Y.Doc;
  provider: WebsocketProvider | null;
  awareness: WebsocketProvider['awareness'] | null;
  isConnected: boolean;
}

const CollabContext = createContext<CollabContextValue | null>(null);

interface CollabProviderProps {
  children: ReactNode;
  projectId: string;
  serverUrl: string;
  authToken: string;
  userId: string;
  displayName: string;
  color: string;
}

/**
 * Provides a Yjs document and WebSocket connection for real-time collaboration.
 *
 * Creates a Y.Doc, connects via WebSocket, and provides awareness
 * for cursor presence and selection locking.
 */
export const CollabProvider: React.FC<CollabProviderProps> = function CollabProvider({
  children,
  projectId,
  serverUrl,
  authToken,
  userId,
  displayName,
  color,
}) {
  const docRef = useRef<Y.Doc | null>(null);
  const providerRef = useRef<WebsocketProvider | null>(null);
  const [isConnected, setIsConnected] = React.useState(false);

  // Initialize Yjs doc and provider
  useEffect(() => {
    const doc = new Y.Doc();
    docRef.current = doc;

    const provider = new WebsocketProvider(
      serverUrl,
      `blackdog-${projectId}`,
      doc,
      {
        params: { auth: authToken },
      },
    );
    providerRef.current = provider;

    // Set local awareness state
    const awarenessState: AwarenessState = {
      userId,
      displayName,
      color,
      cursorPosition: null,
      selectedObjectId: null,
      isEditing: false,
    };
    provider.awareness.setLocalState(awarenessState);

    provider.on('status', (event: { status: string }) => {
      setIsConnected(event.status === 'connected');
    });

    return () => {
      provider.disconnect();
      provider.destroy();
      doc.destroy();
      docRef.current = null;
      providerRef.current = null;
    };
  }, [projectId, serverUrl, authToken, userId, displayName, color]);

  const value = useMemo<CollabContextValue>(
    () => ({
      doc: docRef.current ?? new Y.Doc(),
      provider: providerRef.current,
      awareness: providerRef.current?.awareness ?? null,
      isConnected,
    }),
    [isConnected],
  );

  return (
    <CollabContext.Provider value={value}>
      {children}
    </CollabContext.Provider>
  );
};

/**
 * Access the collaboration context.
 */
export function useCollab(): CollabContextValue {
  const ctx = useContext(CollabContext);
  if (!ctx) {
    throw new Error('useCollab must be used within a CollabProvider');
  }
  return ctx;
}
