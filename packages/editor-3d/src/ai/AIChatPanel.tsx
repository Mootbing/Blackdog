import React, { useState, useCallback, useRef, useEffect } from 'react';
import { Button, Input } from '@blackdog/ui';
import type { AIChatMessageData } from '@blackdog/types';
import { useEditorStore } from '../store/editorStore';
import { useAIChat } from './useAIChat';
import { MessageBubble } from './MessageBubble';

const SUGGESTED_PROMPTS = [
  'Suggest a sofa for this room',
  'What color should I paint the walls?',
  'Help me arrange the furniture',
  'Find a coffee table under $300',
  'What flooring would look best?',
];

export const AIChatPanel: React.FC = React.memo(function AIChatPanel() {
  const isChatOpen = useEditorStore((s) => s.isChatOpen);
  const setChatOpen = useEditorStore((s) => s.setChatOpen);
  const { messages, isLoading, error, sendMessage } = useAIChat();

  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = useCallback(() => {
    if (!input.trim() || isLoading) return;
    void sendMessage(input.trim());
    setInput('');
  }, [input, isLoading, sendMessage]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend],
  );

  const handlePromptChip = useCallback(
    (prompt: string) => {
      if (isLoading) return;
      void sendMessage(prompt);
    },
    [isLoading, sendMessage],
  );

  if (!isChatOpen) return null;

  return (
    <div
      style={{
        position: 'absolute',
        top: 48,
        right: 0,
        bottom: 0,
        width: 380,
        background: '#fff',
        borderLeft: '1px solid #e5e7eb',
        zIndex: 50,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '12px 16px',
          borderBottom: '1px solid #e5e7eb',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>
          AI Assistant
        </h3>
        <button
          onClick={() => setChatOpen(false)}
          style={{
            background: 'none',
            border: 'none',
            fontSize: 18,
            cursor: 'pointer',
            color: '#999',
          }}
        >
          x
        </button>
      </div>

      {/* Messages */}
      <div
        style={{
          flex: 1,
          overflow: 'auto',
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {messages.length === 0 && (
          <div
            style={{
              textAlign: 'center',
              color: '#999',
              padding: '40px 20px',
              fontSize: 13,
            }}
          >
            <p style={{ marginBottom: 16 }}>
              Ask me anything about your room design. I can suggest furniture,
              colors, layouts, and more.
            </p>
          </div>
        )}

        {messages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} />
        ))}

        {isLoading && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 12px',
              color: '#999',
              fontSize: 13,
            }}
          >
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: '#999',
                animation: 'pulse 1s infinite',
              }}
            />
            Thinking...
          </div>
        )}

        {error && (
          <div
            style={{
              background: '#fef2f2',
              color: '#dc2626',
              padding: '8px 12px',
              borderRadius: 8,
              fontSize: 12,
            }}
          >
            {error}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Suggested prompts */}
      {messages.length === 0 && (
        <div
          style={{
            padding: '0 16px 8px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 6,
          }}
        >
          {SUGGESTED_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              onClick={() => handlePromptChip(prompt)}
              style={{
                background: '#f0f0f0',
                border: '1px solid #e5e7eb',
                borderRadius: 16,
                padding: '4px 12px',
                cursor: 'pointer',
                fontSize: 11,
                color: '#333',
              }}
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      {/* Input bar */}
      <div
        style={{
          padding: '8px 12px',
          borderTop: '1px solid #e5e7eb',
          display: 'flex',
          gap: 8,
        }}
      >
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask about your room..."
          disabled={isLoading}
          style={{ flex: 1 }}
        />
        <Button
          variant="default"
          size="sm"
          onClick={handleSend}
          disabled={!input.trim() || isLoading}
        >
          Send
        </Button>
      </div>
    </div>
  );
});
