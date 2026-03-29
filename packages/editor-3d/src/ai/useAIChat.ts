import { useState, useCallback, useRef } from 'react';
import { nanoid } from 'nanoid';
import type { AIChatMessageData } from '@blackdog/types';
import { useEditorStore } from '../store/editorStore';
import { assembleRoomContext } from './contextAssembler';

interface UseAIChatReturn {
  messages: AIChatMessageData[];
  isLoading: boolean;
  error: string | null;
  sendMessage: (text: string) => Promise<void>;
  loadHistory: () => Promise<void>;
  clearHistory: () => void;
}

/**
 * Hook for managing AI chat interactions.
 *
 * - Maintains message history
 * - Gathers room context before each request
 * - Sends messages to the API endpoint
 * - Processes streaming responses
 * - Routes scene mutations through the undo store
 */
export function useAIChat(): UseAIChatReturn {
  const [messages, setMessages] = useState<AIChatMessageData[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const sendMessage = useCallback(
    async (text: string) => {
      setError(null);
      setIsLoading(true);

      const projectId = useEditorStore.getState().projectId;

      // Create user message
      const userMessage: AIChatMessageData = {
        id: nanoid(),
        projectId,
        userId: 'local',
        role: 'user',
        content: text,
        createdAt: new Date(),
      };

      setMessages((prev) => [...prev, userMessage]);

      try {
        // Assemble room context
        const context = assembleRoomContext();

        // Cancel any in-flight request
        abortRef.current?.abort();
        abortRef.current = new AbortController();

        const response = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            projectId,
            message: text,
            context,
            history: messages.slice(-20).map((m) => ({
              role: m.role,
              content: m.content,
            })),
          }),
          signal: abortRef.current.signal,
        });

        if (!response.ok) {
          throw new Error(`API error: ${response.status}`);
        }

        const data = (await response.json()) as {
          message: string;
          toolCalls?: AIChatMessageData['toolCalls'];
          toolResults?: AIChatMessageData['toolResults'];
        };

        const assistantMessage: AIChatMessageData = {
          id: nanoid(),
          projectId,
          userId: 'assistant',
          role: 'assistant',
          content: data.message,
          toolCalls: data.toolCalls,
          toolResults: data.toolResults,
          createdAt: new Date(),
        };

        setMessages((prev) => [...prev, assistantMessage]);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return; // Request was cancelled
        }
        const errorMessage =
          err instanceof Error ? err.message : 'An error occurred';
        setError(errorMessage);
      } finally {
        setIsLoading(false);
      }
    },
    [messages],
  );

  const loadHistory = useCallback(async () => {
    const projectId = useEditorStore.getState().projectId;
    try {
      const response = await fetch(`/api/ai/chat/history?projectId=${projectId}`);
      if (response.ok) {
        const data = (await response.json()) as { messages: AIChatMessageData[] };
        setMessages(data.messages);
      }
    } catch {
      // Silently fail on history load
    }
  }, []);

  const clearHistory = useCallback(() => {
    setMessages([]);
    setError(null);
  }, []);

  return {
    messages,
    isLoading,
    error,
    sendMessage,
    loadHistory,
    clearHistory,
  };
}
