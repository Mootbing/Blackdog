"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { getColorTemperature, getSunPosition, getSunIntensity } from "./sunCalc";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Format a fractional hour (0-24) as "2:30 PM". */
function formatTime(hours: number): string {
  const clamped = ((hours % 24) + 24) % 24;
  const h = Math.floor(clamped);
  const m = Math.round((clamped - h) * 60);
  const period = h >= 12 ? "PM" : "AM";
  const display = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${display}:${m.toString().padStart(2, "0")} ${period}`;
}

/**
 * Return the current fractional hour in the user's local timezone.
 * e.g. 14.5 for 2:30 PM.
 */
function currentHour(): number {
  const now = new Date();
  return now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
}

// Default location (New York City) -- good enough for a demo default.
const DEFAULT_LAT = 40.7128;
const DEFAULT_LNG = -74.006;

// ---------------------------------------------------------------------------
// Sun icon SVG -- colour is applied dynamically via `fill`
// ---------------------------------------------------------------------------

function SunIcon({ color }: { color: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Rays */}
      <g stroke={color} strokeWidth="2" strokeLinecap="round">
        <line x1="12" y1="1" x2="12" y2="3" />
        <line x1="12" y1="21" x2="12" y2="23" />
        <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
        <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
        <line x1="1" y1="12" x2="3" y2="12" />
        <line x1="21" y1="12" x2="23" y2="12" />
        <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
        <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
      </g>
      {/* Sun body */}
      <circle cx="12" cy="12" r="5" fill={color} />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export interface SunScrubberProps {
  /** Called whenever the hour value changes (0-24, fractional). */
  onChange: (hour: number) => void;
  /** Optional initial hour (defaults to 12). */
  initialHour?: number;
  /** Latitude for sun position calc (defaults to NYC). */
  latitude?: number;
  /** Longitude for sun position calc (defaults to NYC). */
  longitude?: number;
}

export const SunScrubber: React.FC<SunScrubberProps> = React.memo(
  function SunScrubber({
    onChange,
    initialHour = 12,
    latitude = DEFAULT_LAT,
    longitude = DEFAULT_LNG,
  }) {
    const [hour, setHour] = useState(initialHour);
    const [live, setLive] = useState(false);
    const liveIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Notify parent whenever `hour` changes.
    const prevHourRef = useRef(hour);
    useEffect(() => {
      if (prevHourRef.current !== hour) {
        prevHourRef.current = hour;
        onChange(hour);
      }
    }, [hour, onChange]);

    // ---------- live-time sync ----------

    useEffect(() => {
      if (live) {
        // Immediately set to current time.
        setHour(currentHour());

        liveIntervalRef.current = setInterval(() => {
          setHour(currentHour());
        }, 10_000); // update every 10 seconds

        return () => {
          if (liveIntervalRef.current) clearInterval(liveIntervalRef.current);
        };
      } else {
        if (liveIntervalRef.current) {
          clearInterval(liveIntervalRef.current);
          liveIntervalRef.current = null;
        }
      }
    }, [live]);

    // ---------- slider interaction ----------

    const handleSliderChange = useCallback(
      (e: React.ChangeEvent<HTMLInputElement>) => {
        if (live) setLive(false);
        setHour(Number(e.target.value));
      },
      [live],
    );

    const toggleLive = useCallback(() => {
      setLive((prev) => !prev);
    }, []);

    // ---------- derived visual state ----------

    const sunPos = getSunPosition(latitude, longitude, new Date(), hour);
    const iconColor = getColorTemperature(sunPos.altitude);
    const intensity = getSunIntensity(sunPos.altitude);

    // Use intensity to subtly tint the track background.
    const trackBg =
      intensity > 0
        ? `linear-gradient(90deg, #1a1a2e 0%, #ff6b35 15%, #ffa500 40%, #fffacd 60%, #ffa500 85%, #ff6b35 95%, #1a1a2e 100%)`
        : "#1a1a2e";

    return (
      <div
        style={{
          position: "absolute",
          top: 12,
          right: 12,
          zIndex: 50,
          display: "flex",
          alignItems: "center",
          gap: 10,
          background: "rgba(17, 17, 24, 0.80)",
          backdropFilter: "blur(8px)",
          borderRadius: 10,
          padding: "6px 14px",
          boxShadow: "0 2px 12px rgba(0,0,0,0.35)",
          userSelect: "none",
        }}
      >
        {/* Sun icon */}
        <SunIcon color={iconColor} />

        {/* Slider */}
        <div style={{ position: "relative", width: 160, height: 20, display: "flex", alignItems: "center" }}>
          {/* Gradient track (behind the native input) */}
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              height: 4,
              borderRadius: 2,
              background: trackBg,
              pointerEvents: "none",
            }}
          />
          <input
            type="range"
            min={0}
            max={24}
            step={0.1}
            value={hour}
            onChange={handleSliderChange}
            aria-label="Time of day"
            style={{
              width: "100%",
              height: 20,
              appearance: "none",
              WebkitAppearance: "none",
              background: "transparent",
              cursor: "pointer",
              position: "relative",
              zIndex: 1,
              margin: 0,
            }}
          />
        </div>

        {/* Time display */}
        <span
          style={{
            fontFamily:
              'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
            fontSize: 13,
            fontWeight: 600,
            color: "#ffffff",
            minWidth: 72,
            textAlign: "center",
            letterSpacing: "0.02em",
          }}
        >
          {formatTime(hour)}
        </span>

        {/* Live toggle */}
        <button
          onClick={toggleLive}
          aria-pressed={live}
          style={{
            background: live ? "#22c55e" : "rgba(255,255,255,0.10)",
            color: live ? "#fff" : "rgba(255,255,255,0.6)",
            border: live ? "1px solid #22c55e" : "1px solid rgba(255,255,255,0.18)",
            borderRadius: 6,
            padding: "3px 10px",
            fontSize: 11,
            fontWeight: live ? 700 : 500,
            cursor: "pointer",
            transition: "all 0.15s ease",
            letterSpacing: "0.04em",
            textTransform: "uppercase" as const,
            lineHeight: "18px",
          }}
          title="Sync slider to current real time"
        >
          Live
        </button>
      </div>
    );
  },
);

// ---------------------------------------------------------------------------
// Scoped styles for the range input thumb.
//
// We inject a tiny <style> tag so we can style the thumb pseudo-element
// without requiring a CSS module or Tailwind plugin.
// ---------------------------------------------------------------------------

const SCRUBBER_STYLES = `
  /* Chrome / Safari / Edge */
  .sun-scrubber-root input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: #ffffff;
    border: 2px solid rgba(255,255,255,0.5);
    box-shadow: 0 0 4px rgba(0,0,0,0.3);
    cursor: pointer;
  }

  /* Firefox */
  .sun-scrubber-root input[type="range"]::-moz-range-thumb {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: #ffffff;
    border: 2px solid rgba(255,255,255,0.5);
    box-shadow: 0 0 4px rgba(0,0,0,0.3);
    cursor: pointer;
  }

  /* Firefox track -- make transparent so our gradient shows */
  .sun-scrubber-root input[type="range"]::-moz-range-track {
    background: transparent;
    height: 4px;
  }

  /* Webkit track */
  .sun-scrubber-root input[type="range"]::-webkit-slider-runnable-track {
    background: transparent;
    height: 4px;
  }
`;

/**
 * Wrapper that injects the scoped styles exactly once.
 * Use this if you need the styled thumb.  You can also use
 * `<SunScrubber>` directly -- it will work, but the slider
 * thumb will use browser defaults.
 */
export function SunScrubberWithStyles(props: SunScrubberProps) {
  return (
    <div className="sun-scrubber-root">
      <style dangerouslySetInnerHTML={{ __html: SCRUBBER_STYLES }} />
      <SunScrubber {...props} />
    </div>
  );
}
