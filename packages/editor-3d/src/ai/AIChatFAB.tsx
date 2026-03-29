import React, { useCallback } from 'react';
import { useEditorStore } from '../store/editorStore';

/**
 * Floating Action Button to toggle the AI chat panel.
 * Positioned in the bottom-right corner.
 */
export const AIChatFAB: React.FC = React.memo(function AIChatFAB() {
  const isChatOpen = useEditorStore((s) => s.isChatOpen);
  const setChatOpen = useEditorStore((s) => s.setChatOpen);

  const handleClick = useCallback(() => {
    setChatOpen(!isChatOpen);
  }, [isChatOpen, setChatOpen]);

  return (
    <button
      onClick={handleClick}
      style={{
        position: 'absolute',
        bottom: 76,
        right: isChatOpen ? 396 : 16,
        width: 48,
        height: 48,
        borderRadius: '50%',
        background: isChatOpen ? '#1976d2' : '#2196f3',
        color: '#fff',
        border: 'none',
        cursor: 'pointer',
        boxShadow: '0 4px 16px rgba(33,150,243,0.4)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 22,
        transition: 'all 0.3s ease',
        zIndex: 55,
      }}
      title={isChatOpen ? 'Close AI Assistant' : 'Open AI Assistant'}
    >
      {isChatOpen ? 'x' : '\u2728'}
    </button>
  );
});
