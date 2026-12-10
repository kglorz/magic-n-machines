import React, { useId, useLayoutEffect, useRef, useState } from 'react';

interface MainMenuMastheadProps {
  className?: string;
  measureActive?: boolean;
}

export const MainMenuMasthead: React.FC<MainMenuMastheadProps> = ({
  className = 'block w-[min(84vw,360px)] h-auto overflow-visible',
  measureActive = true,
}) => {
  const uid = useId().replace(/:/g, '');
  const magicGradId = `mm-magic-campfire-${uid}`;
  const ampGradId = `mm-amp-parchment-${uid}`;
  const machinesGradId = `mm-machines-steel-${uid}`;
  const topBevelMaskId = `mm-machines-top-bevel-${uid}`;
  const gClipId = `mm-g-descender-zone-${uid}`;
  const gCutoutMaskId = `mm-machines-g-cutout-${uid}`;
  const fillMaskId = `mm-masthead-fill-mask-${uid}`;

  const magicTextRef = useRef<SVGTextElement | null>(null);
  const [ampX, setAmpX] = useState(227);

  useLayoutEffect(() => {
    if (!measureActive) return;
    let cancelled = false;
    const measureInkBounds = (
      text: string,
      font: string,
      letterSpacingPx: number,
      originX: number,
      originY: number
    ) => {
      const scale = 2;
      const w = 360;
      const h = 130;
      const canvas = document.createElement('canvas');
      canvas.width = w * scale;
      canvas.height = h * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.scale(scale, scale);
      ctx.font = font;
      ctx.textBaseline = 'alphabetic';
      if ('letterSpacing' in ctx) {
        (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${letterSpacingPx}px`;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, originX, originY);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const pw = canvas.width;
      const ph = canvas.height;
      let minX = pw;
      let maxX = -1;
      let minY = ph;
      let maxY = -1;
      for (let py = 0; py < ph; py++) {
        const row = py * pw;
        for (let px = 0; px < pw; px++) {
          if (data[(row + px) * 4 + 3] > 24) {
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
          }
        }
      }
      if (maxX < minX || maxY < minY) return null;
      return {
        minX: minX / scale,
        maxX: (maxX + 1) / scale,
        minY: minY / scale,
        maxY: (maxY + 1) / scale,
      };
    };

    const syncAmpPosition = () => {
      if (cancelled || !magicTextRef.current) return;
      const magicBounds = measureInkBounds(
        'MAGIC',
        "58px 'Lindiscule', 'Meadow Uncial', 'Jacquard 24', serif",
        -1,
        4,
        56
      );
      const ampBounds = measureInkBounds('&', "48px 'Press Start 2P', monospace", 0, 10, 67);
      const machinesBounds = measureInkBounds(
        'MACHINES',
        "43px 'Bitrune', 'Mecha', monospace",
        -3,
        4,
        95
      );
      if (magicBounds && ampBounds && machinesBounds) {
        const verticalGap = Math.max(1, machinesBounds.minY - ampBounds.maxY);
        const ampLeftOffset = ampBounds.minX - 10;
        const targetAmpX = magicBounds.maxX + verticalGap - ampLeftOffset;
        setAmpX(Math.round(targetAmpX));
        return;
      }
      const magicWidth = magicTextRef.current.getComputedTextLength();
      if (magicWidth > 40) {
        setAmpX(Math.round(4 + magicWidth - 1));
      }
    };

    syncAmpPosition();
    document.fonts?.ready.then(syncAmpPosition).catch(() => {});
    document.fonts?.addEventListener?.('loadingdone', syncAmpPosition);
    return () => {
      cancelled = true;
      document.fonts?.removeEventListener?.('loadingdone', syncAmpPosition);
    };
  }, [measureActive]);

  return (
    <svg
      viewBox="0 0 304 110"
      aria-hidden="true"
      className={`title-masthead-svg ${className}`.trim()}
    >
      <defs>
        {/* 16-bit crisp stepped vertical gradient for MAGIC: moonlight cream -> UI gold -> campfire ember */}
        <linearGradient
          id={magicGradId}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="20"
          x2="0"
          y2="57"
        >
          <stop offset="0%" stopColor="#FFF2B2" />
          <stop offset="32%" stopColor="#FFF2B2" />
          <stop offset="32%" stopColor="#E2B76B" />
          <stop offset="67%" stopColor="#E2B76B" />
          <stop offset="67%" stopColor="#C85A17" />
          <stop offset="100%" stopColor="#C85A17" />
        </linearGradient>

        {/* Neutral warm parchment & stepped bottom shading for & */}
        <linearGradient
          id={ampGradId}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="21"
          x2="0"
          y2="67"
        >
          <stop offset="0%" stopColor="#E6DEC8" />
          <stop offset="70%" stopColor="#E6DEC8" />
          <stop offset="70%" stopColor="#B8B09C" />
          <stop offset="100%" stopColor="#B8B09C" />
        </linearGradient>

        {/* 16-bit crisp stepped metallic gradient for MACHINES: silver steel -> mountain slate -> charcoal */}
        <linearGradient
          id={machinesGradId}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="64"
          x2="0"
          y2="95"
        >
          <stop offset="0%" stopColor="#D0DAE5" />
          <stop offset="34%" stopColor="#D0DAE5" />
          <stop offset="34%" stopColor="#7A899E" />
          <stop offset="70%" stopColor="#7A899E" />
          <stop offset="70%" stopColor="#3B4452" />
          <stop offset="100%" stopColor="#3B4452" />
        </linearGradient>

        {/* Subtle 1-pixel inner top bevel highlight mask for MACHINES */}
        <mask id={topBevelMaskId} maskUnits="userSpaceOnUse">
          <rect x="-20" y="40" width="360" height="80" fill="black" />
          <text
            x="4"
            y="95"
            fill="white"
            fontFamily="'Bitrune', 'Mecha', monospace"
            fontSize="43"
            letterSpacing="-3"
          >
            MACHINES
          </text>
          <text
            x="4"
            y="96.15"
            fill="black"
            fontFamily="'Bitrune', 'Mecha', monospace"
            fontSize="43"
            letterSpacing="-3"
          >
            MACHINES
          </text>
        </mask>

        <clipPath id={gClipId}>
          <rect x="122" y="50" width="48" height="32" />
        </clipPath>
        <mask id={gCutoutMaskId} maskUnits="userSpaceOnUse">
          <rect x="-20" y="-20" width="360" height="160" fill="white" />
          <g clipPath={`url(#${gClipId})`}>
            <path
              d="M 124 60 Q 127 74.2 144.5 74.5 Q 161 74.2 165.5 60 L 165.5 50 L 124 50 Z"
              fill="black"
            />
            <text
              x="4"
              y="56"
              fill="black"
              stroke="black"
              strokeWidth="7.5"
              strokeLinejoin="round"
              fontFamily="'Lindiscule', 'Meadow Uncial', 'Jacquard 24', serif"
              fontSize="58"
              letterSpacing="-1"
            >
              MAGIC
            </text>
          </g>
        </mask>

        {/* Strict text-fill-only mask (excludes 1px outlines and 2px shadows) for the diagonal glare */}
        <mask id={fillMaskId} maskUnits="userSpaceOnUse">
          <rect x="-20" y="-20" width="360" height="160" fill="black" />
          <text
            x="4"
            y="56"
            fill="white"
            fontFamily="'Lindiscule', 'Meadow Uncial', 'Jacquard 24', serif"
            fontSize="58"
            letterSpacing="-1"
          >
            MAGIC
          </text>
          <text
            x={ampX}
            y="67"
            fill="white"
            fontFamily="'Press Start 2P', monospace"
            fontSize="48"
          >
            &amp;
          </text>
          <g mask={`url(#${gCutoutMaskId})`}>
            <text
              x="4"
              y="95"
              fill="white"
              fontFamily="'Bitrune', 'Mecha', monospace"
              fontSize="43"
              letterSpacing="-3"
            >
              MACHINES
            </text>
          </g>
        </mask>
      </defs>

      {/* Line 1: MAGIC in Lindiscule */}
      <text
        x="6"
        y="58"
        fill="#0A0912"
        stroke="#0A0912"
        strokeWidth="2"
        strokeLinejoin="round"
        paintOrder="stroke fill"
        opacity="0.84"
        fontFamily="'Lindiscule', 'Meadow Uncial', 'Jacquard 24', serif"
        fontSize="58"
        letterSpacing="-1"
      >
        MAGIC
      </text>
      <text
        ref={magicTextRef}
        x="4"
        y="56"
        fill={`url(#${magicGradId})`}
        stroke="#14121D"
        strokeWidth="2"
        strokeLinejoin="round"
        paintOrder="stroke fill"
        fontFamily="'Lindiscule', 'Meadow Uncial', 'Jacquard 24', serif"
        fontSize="58"
        letterSpacing="-1"
      >
        MAGIC
      </text>

      {/* Enlarged Press Start 2P ampersand equally close to MAGIC and MACHINES */}
      <text
        x={ampX + 2}
        y="69"
        fill="#0A0912"
        stroke="#0A0912"
        strokeWidth="2"
        strokeLinejoin="round"
        paintOrder="stroke fill"
        opacity="0.84"
        fontFamily="'Press Start 2P', monospace"
        fontSize="48"
      >
        &amp;
      </text>
      <text
        x={ampX}
        y="67"
        fill={`url(#${ampGradId})`}
        stroke="#14121D"
        strokeWidth="2"
        strokeLinejoin="round"
        paintOrder="stroke fill"
        fontFamily="'Press Start 2P', monospace"
        fontSize="48"
      >
        &amp;
      </text>

      {/* Line 2: MACHINES in Bitrune tucked close under MAGIC with G-arc cutout on H and I */}
      <g mask={`url(#${gCutoutMaskId})`}>
        <text
          x="6"
          y="97"
          fill="#0A0912"
          stroke="#0A0912"
          strokeWidth="2"
          strokeLinejoin="round"
          paintOrder="stroke fill"
          opacity="0.84"
          fontFamily="'Bitrune', 'Mecha', monospace"
          fontSize="43"
          letterSpacing="-3"
        >
          MACHINES
        </text>
        <text
          x="4"
          y="95"
          fill={`url(#${machinesGradId})`}
          stroke="#14121D"
          strokeWidth="2"
          strokeLinejoin="round"
          paintOrder="stroke fill"
          fontFamily="'Bitrune', 'Mecha', monospace"
          fontSize="43"
          letterSpacing="-3"
        >
          MACHINES
        </text>
        <rect
          x="0"
          y="60"
          width="310"
          height="42"
          fill="#EDF3FA"
          fillOpacity="0.78"
          mask={`url(#${topBevelMaskId})`}
        />
      </g>

      {/* Pixel-snapped hard-edged diagonal glare sweep masked strictly to letter fills */}
      <g mask={`url(#${fillMaskId})`} pointerEvents="none">
        <polygon
          className="title-masthead-glare-band"
          points="18,10 42,10 14,105 -10,105"
          fill="#FFF9DB"
          fillOpacity="0.35"
          shapeRendering="crispEdges"
        />
      </g>
    </svg>
  );
};
