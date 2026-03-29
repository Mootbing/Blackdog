import React, { useCallback, useRef, useEffect } from 'react';
import { Slider } from '@blackdog/ui';
import { useEditorStore } from '../store/editorStore';

function formatTime(hours: number): string {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  const period = h >= 12 ? 'PM' : 'AM';
  const displayH = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${displayH}:${m.toString().padStart(2, '0')} ${period}`;
}

export const TimeOfDayScrubber: React.FC = React.memo(
  function TimeOfDayScrubber() {
    const timeOfDay = useEditorStore((s) => s.timeOfDay);
    const liveTime = useEditorStore((s) => s.liveTime);
    const setTimeOfDay = useEditorStore((s) => s.setTimeOfDay);
    const setLiveTime = useEditorStore((s) => s.setLiveTime);
    const setDate = useEditorStore((s) => s.setDate);
    const date = useEditorStore((s) => s.date);

    const animationRef = useRef<number | null>(null);
    const [isPlaying, setIsPlaying] = React.useState(false);

    const handleSliderChange = useCallback(
      (e: React.ChangeEvent<HTMLInputElement>) => {
        if (liveTime) setLiveTime(false);
        setTimeOfDay(Number(e.target.value));
      },
      [setTimeOfDay, liveTime, setLiveTime],
    );

    const toggleLive = useCallback(() => {
      const newLive = !liveTime;
      setLiveTime(newLive);
      if (newLive) {
        setIsPlaying(false);
        if (animationRef.current) {
          cancelAnimationFrame(animationRef.current);
          animationRef.current = null;
        }
      }
    }, [liveTime, setLiveTime]);

    const togglePlay = useCallback(() => {
      if (liveTime) setLiveTime(false);
      setIsPlaying((prev) => !prev);
    }, [liveTime, setLiveTime]);

    // Animated day cycle
    useEffect(() => {
      if (!isPlaying) {
        if (animationRef.current) {
          cancelAnimationFrame(animationRef.current);
          animationRef.current = null;
        }
        return;
      }

      let lastTime = performance.now();

      const tick = (now: number) => {
        const delta = (now - lastTime) / 1000; // seconds
        lastTime = now;

        // 1 hour per second of real time
        const prev = useEditorStore.getState().timeOfDay;
        const next = prev + delta;
        setTimeOfDay(next >= 24 ? next - 24 : next);

        animationRef.current = requestAnimationFrame(tick);
      };

      animationRef.current = requestAnimationFrame(tick);

      return () => {
        if (animationRef.current) {
          cancelAnimationFrame(animationRef.current);
        }
      };
    }, [isPlaying, setTimeOfDay]);

    const handleDateChange = useCallback(
      (e: React.ChangeEvent<HTMLInputElement>) => {
        const newDate = new Date(e.target.value);
        if (!isNaN(newDate.getTime())) {
          setDate(newDate);
        }
      },
      [setDate],
    );

    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 12,
        }}
      >
        <button
          onClick={togglePlay}
          style={{
            background: isPlaying ? '#2196f3' : 'transparent',
            color: isPlaying ? '#fff' : '#333',
            border: '1px solid #ddd',
            borderRadius: 4,
            width: 28,
            height: 28,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 14,
          }}
          title={isPlaying ? 'Pause' : 'Play day cycle'}
        >
          {isPlaying ? '||' : '\u25B6'}
        </button>

        <div style={{ width: 120 }}>
          <Slider
            min={0}
            max={24}
            step={0.1}
            value={timeOfDay}
            onChange={handleSliderChange}
          />
        </div>

        <span
          style={{
            fontFamily: 'monospace',
            fontWeight: 600,
            minWidth: 70,
            textAlign: 'center',
          }}
        >
          {formatTime(timeOfDay)}
        </span>

        <input
          type="date"
          value={date.toISOString().slice(0, 10)}
          onChange={handleDateChange}
          style={{
            border: '1px solid #ddd',
            borderRadius: 4,
            padding: '2px 6px',
            fontSize: 11,
            width: 110,
          }}
        />

        <button
          onClick={toggleLive}
          style={{
            background: liveTime ? '#4caf50' : 'transparent',
            color: liveTime ? '#fff' : '#333',
            border: '1px solid #ddd',
            borderRadius: 4,
            padding: '2px 8px',
            cursor: 'pointer',
            fontSize: 11,
            fontWeight: liveTime ? 600 : 400,
          }}
          title="Sync to real time"
        >
          LIVE
        </button>
      </div>
    );
  },
);
