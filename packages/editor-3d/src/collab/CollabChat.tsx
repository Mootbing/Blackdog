import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Button, Input } from '@blackdog/ui';
import { useCollab } from './CollabProvider';

interface ChatMessage {
  userId: string;
  displayName: string;
  color: string;
  text: string;
  timestamp: number;
}

/**
 * Simple in-session chat panel for collaborators.
 * Messages are sent via Yjs awareness as a lightweight channel.
 */
export const CollabChat: React.FC = React.memo(function CollabChat() {
  const { awareness } = useCollab();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Listen for chat messages from awareness
  useEffect(() => {
    if (!awareness) return;

    const handleChange = () => {
      const allMessages: ChatMessage[] = [];
      awareness.getStates().forEach((state) => {
        const s = state as Record<string, unknown> | undefined;
        if (s?.chatMessages && Array.isArray(s.chatMessages)) {
          allMessages.push(...(s.chatMessages as ChatMessage[]));
        }
      });

      // Sort by timestamp and deduplicate
      allMessages.sort((a, b) => a.timestamp - b.timestamp);
      setMessages(allMessages);
    };

    awareness.on('change', handleChange);
    return () => awareness.off('change', handleChange);
  }, [awareness]);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = useCallback(() => {
    if (!input.trim() || !awareness) return;

    const localState = awareness.getLocalState() as Record<string, unknown> | null;
    const currentMessages = ((localState?.chatMessages as ChatMessage[]) ?? []);

    const newMessage: ChatMessage = {
      userId: (localState?.userId as string) ?? 'unknown',
      displayName: (localState?.displayName as string) ?? 'Unknown',
      color: (localState?.color as string) ?? '#999',
      text: input.trim(),
      timestamp: Date.now(),
    };

    awareness.setLocalStateField('chatMessages', [
      ...currentMessages.slice(-50), // Keep last 50 messages
      newMessage,
    ]);

    setInput('');
  }, [input, awareness]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend],
  );

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 68,
        right: 16,
        zIndex: 45,
      }}
    >
      {/* Toggle button */}
      <button
        onClick={() => setIsOpen((prev) => !prev)}
        style={{
          background: isOpen ? '#2196f3' : 'rgba(255,255,255,0.95)',
          color: isOpen ? '#fff' : '#333',
          border: '1px solid #e5e7eb',
          borderRadius: 20,
          padding: '6px 14px',
          cursor: 'pointer',
          fontSize: 12,
          fontWeight: 500,
          backdropFilter: 'blur(8px)',
        }}
      >
        Chat
      </button>

      {/* Chat panel */}
      {isOpen && (
        <div
          style={{
            position: 'absolute',
            bottom: 40,
            right: 0,
            width: 280,
            height: 320,
            background: '#fff',
            borderRadius: 12,
            border: '1px solid #e5e7eb',
            boxShadow: '0 4px 24px rgba(0,0,0,0.15)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: '8px 12px',
              borderBottom: '1px solid #f0f0f0',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            Session Chat
          </div>

          {/* Messages */}
          <div
            style={{
              flex: 1,
              overflow: 'auto',
              padding: 8,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            {messages.length === 0 && (
              <div
                style={{
                  color: '#999',
                  fontSize: 12,
                  textAlign: 'center',
                  padding: 20,
                }}
              >
                No messages yet
              </div>
            )}

            {messages.map((msg, idx) => (
              <div
                key={`${msg.userId}-${msg.timestamp}-${idx}`}
                style={{
                  display: 'flex',
                  gap: 6,
                  fontSize: 12,
                }}
              >
                <div
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    background: msg.color,
                    flexShrink: 0,
                    marginTop: 5,
                  }}
                />
                <div>
                  <span style={{ fontWeight: 600, color: msg.color }}>
                    {msg.displayName}:
                  </span>{' '}
                  <span style={{ color: '#333' }}>{msg.text}</span>
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div
            style={{
              padding: 8,
              borderTop: '1px solid #f0f0f0',
              display: 'flex',
              gap: 4,
            }}
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type a message..."
              style={{ flex: 1, fontSize: 12 }}
            />
            <Button variant="default" size="sm" onClick={handleSend}>
              Send
            </Button>
          </div>
        </div>
      )}
    </div>
  );
});
