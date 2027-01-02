import React, { useMemo } from 'react';

interface SnowfallOverlayProps {
  active: boolean;
}

const GLYPHS = ['❄️', '❅', '❆', '•', '✦'];

export const SnowfallOverlay: React.FC<SnowfallOverlayProps> = ({ active }) => {
  const flakes = useMemo(
    () =>
      Array.from({ length: 24 }, (_, idx) => {
        const seed = (idx * 37) % 100;
        return {
          id: idx,
          left: `${(idx * 4.3 + (seed % 5)) % 98}%`,
          fontSize: `${10 + (idx % 4) * 4}px`,
          duration: `${10 + (idx % 6) * 2.4}s`,
          delay: `-${(idx * 1.3) % 14}s`,
          drift: `${(idx % 2 === 0 ? 1 : -1) * (18 + (idx % 5) * 12)}px`,
          glyph: GLYPHS[idx % GLYPHS.length],
        };
      }),
    []
  );

  if (!active) return null;

  return (
    <div className="namo-snow-layer" aria-hidden="true">
      {flakes.map((f) => (
        <span
          key={f.id}
          className="namo-snowflake"
          style={
            {
              left: f.left,
              fontSize: f.fontSize,
              animationDuration: f.duration,
              animationDelay: f.delay,
              ['--snow-drift' as string]: f.drift,
            } as React.CSSProperties
          }
        >
          {f.glyph}
        </span>
      ))}
    </div>
  );
};
