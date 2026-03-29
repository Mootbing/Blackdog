import React from 'react';
import type { AIChatMessageData } from '@blackdog/types';

interface MessageBubbleProps {
  message: AIChatMessageData;
}

/**
 * Renders a single chat message bubble.
 *
 * - User messages: right-aligned, blue background
 * - Assistant messages: left-aligned, gray background
 * - Supports plain text content (markdown rendering would be added later)
 */
export const MessageBubble: React.FC<MessageBubbleProps> = React.memo(
  function MessageBubble({ message }) {
    const isUser = message.role === 'user';

    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: isUser ? 'flex-end' : 'flex-start',
        }}
      >
        <div
          style={{
            maxWidth: '85%',
            padding: '8px 12px',
            borderRadius: isUser ? '12px 12px 2px 12px' : '12px 12px 12px 2px',
            background: isUser ? '#2196f3' : '#f0f0f0',
            color: isUser ? '#fff' : '#333',
            fontSize: 13,
            lineHeight: 1.5,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {message.content}
        </div>

        {/* Tool call results would be rendered here */}
        {message.toolResults &&
          message.toolResults.length > 0 && (
            <div
              style={{
                marginTop: 4,
                padding: '4px 8px',
                background: '#f9fafb',
                borderRadius: 6,
                border: '1px solid #e5e7eb',
                fontSize: 11,
                color: '#666',
                maxWidth: '85%',
              }}
            >
              {message.toolResults.map((result) => (
                <div key={result.toolCallId}>
                  {result.isError ? 'Error: ' : ''}
                  {result.name}
                </div>
              ))}
            </div>
          )}

        <span
          style={{
            fontSize: 10,
            color: '#999',
            marginTop: 2,
          }}
        >
          {new Date(message.createdAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
      </div>
    );
  },
);
