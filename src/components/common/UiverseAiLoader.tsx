/**
 * From Uiverse.io by andrew-manzyk - https://uiverse.io/andrew-manzyk/young-walrus-64
 * MIT License, Copyright (c) andrew-manzyk (Andrew Manzyk)
 *
 * Adapted cleanly into React with unique scoped SVG mask IDs via useId() so multiple loaders
 * never collide with global styles or other SVG masks in Solvance.
 */

import { useId, type CSSProperties } from 'react';

export function UiverseAiLoader({
  size = 1,
  className = '',
  label = 'Loading',
}: {
  readonly size?: number;
  readonly className?: string;
  readonly label?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const maskId = `uiverse-ai-clip-${uid}`;

  const loaderStyle = {
    '--uiverse-size': String(size),
  } as CSSProperties;

  const boxStyle: CSSProperties = {
    mask: `url(#${maskId})`,
    WebkitMask: `url(#${maskId})`,
  };

  return (
    <div
      className={`inline-flex items-center justify-center flex-shrink-0 ${className}`}
      style={{ width: `${Math.round(100 * size)}px`, height: `${Math.round(100 * size)}px` }}
      role="status"
      aria-label={label}
    >
      <div className="uiverse-ai-loader" style={loaderStyle}>
        <svg width="100" height="100" viewBox="0 0 100 100" className="uiverse-ai-svg" aria-hidden="true">
          <defs>
            <mask id={maskId} className="uiverse-ai-clip">
              <polygon points="0,0 100,0 100,100 0,100" fill="black" />
              <polygon points="25,25 75,25 50,75" fill="white" />
              <polygon points="50,25 75,75 25,75" fill="white" />
              <polygon points="35,35 65,35 50,65" fill="white" />
              <polygon points="35,35 65,35 50,65" fill="white" />
              <polygon points="35,35 65,35 50,65" fill="white" />
              <polygon points="35,35 65,35 50,65" fill="white" />
            </mask>
          </defs>
        </svg>
        <div className="uiverse-ai-box" style={boxStyle} />
      </div>
    </div>
  );
}
