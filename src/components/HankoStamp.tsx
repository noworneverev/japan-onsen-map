import React, { useId } from 'react';
import type { StampShape } from '../types/onsen';
import { useI18n } from '../i18n/I18nContext';

interface HankoStampProps {
  nameJa: string;
  prefecture: string;
  visitedAt: string; // YYYY-MM-DD
  springLabel?: string;
  shape?: StampShape;
  seed?: number;
  size?: number;
}

/**
 * Handcrafted traditional Japanese Vermilion 入湯印 (Hanko Stamp)
 * Renders crisp editorial serif typography with slight natural rotation & stamp ink texture.
 */
export const HankoStamp: React.FC<HankoStampProps> = ({
  nameJa,
  prefecture,
  visitedAt,
  springLabel,
  shape = 'circle',
  seed = 1,
  size = 118,
}) => {
  const { t } = useI18n();
  const uid = useId().replace(/:/g, '');
  const rotation = ((seed % 9) - 4) * 1.4; // Subtle natural -5.6° to +5.6° hand-stamp tilt
  const shortPref = prefecture.replace(/[都府県]$/, '');
  // Extract the distinctive bathhouse name cleanly when "Region BathName" has a space
  const parts = nameJa.trim().split(/\s+/);
  const displayTitle = (parts.length > 1 ? parts[parts.length - 1] : nameJa).slice(0, 6);
  const formattedDate = visitedAt.replace(/-/g, '.');
  const filterId = `ink-grain-${uid}`;

  const color = '#C43A24';

  const renderFrame = () => {
    switch (shape) {
      case 'square':
        return (
          <>
            <rect
              x="12"
              y="12"
              width="116"
              height="116"
              rx="8"
              fill="none"
              stroke={color}
              strokeWidth="4"
            />
            <rect
              x="18"
              y="18"
              width="104"
              height="104"
              rx="4"
              fill="none"
              stroke={color}
              strokeWidth="1.4"
            />
          </>
        );
      case 'octagon':
        return (
          <>
            <polygon
              points="44,10 96,10 130,44 130,96 96,130 44,130 10,96 10,44"
              fill="none"
              stroke={color}
              strokeWidth="4"
            />
            <polygon
              points="47,16 93,16 124,47 124,93 93,124 47,124 16,93 16,47"
              fill="none"
              stroke={color}
              strokeWidth="1.4"
            />
          </>
        );
      case 'oval':
        return (
          <>
            <ellipse
              cx="70"
              cy="70"
              rx="58"
              ry="48"
              fill="none"
              stroke={color}
              strokeWidth="4"
            />
            <ellipse
              cx="70"
              cy="70"
              rx="52"
              ry="42"
              fill="none"
              stroke={color}
              strokeWidth="1.4"
            />
          </>
        );
      case 'gourd':
        return (
          <>
            <path
              d="M70 8 C98 8 113 22 111 40 C109 51 102 56 102 61 C102 66 122 76 122 97 C122 119 101 132 70 132 C39 132 18 119 18 97 C18 76 38 66 38 61 C38 56 31 51 29 40 C27 22 42 8 70 8 Z"
              fill="none"
              stroke={color}
              strokeWidth="4"
            />
            <path
              d="M70 14 C93 14 106 25 104 40 C102 49 96 54 96 61 C96 68 115 78 115 97 C115 115 97 126 70 126 C43 126 25 115 25 97 C25 78 44 68 44 61 C44 54 38 49 36 40 C34 25 47 14 70 14 Z"
              fill="none"
              stroke={color}
              strokeWidth="1.3"
            />
          </>
        );
      case 'circle':
      default:
        return (
          <>
            <circle cx="70" cy="70" r="59" fill="none" stroke={color} strokeWidth="4" />
            <circle cx="70" cy="70" r="53" fill="none" stroke={color} strokeWidth="1.4" />
          </>
        );
    }
  };

  const titleFontSize =
    shape === 'gourd'
      ? displayTitle.length >= 5
        ? 12.5
        : 15
      : displayTitle.length >= 5
        ? 13.5
        : 16.5;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 140 140"
      style={{
        transform: `rotate(${rotation}deg)`,
        opacity: 0.9,
        display: 'block',
        flexShrink: 0,
      }}
      aria-label={t.stampAriaLabel(nameJa)}
    >
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.65"
            numOctaves="2"
            seed={seed % 100}
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="1.15"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>

      <g filter={`url(#${filterId})`}>
        {renderFrame()}

        {/* Prefecture top line */}
        <text
          x="70"
          y={shape === 'gourd' ? '32' : '37'}
          textAnchor="middle"
          fill={color}
          fontFamily="'Shippori Mincho', 'Noto Serif TC', serif"
          fontSize={shape === 'gourd' ? '9.5' : '10.5'}
          fontWeight="700"
          letterSpacing={shape === 'gourd' ? '1' : '1.8'}
        >
          {shortPref}・入湯印
        </text>

        {/* Minimal handcrafted onsen steam mark */}
        <g
          transform={shape === 'gourd' ? 'translate(57, 36) scale(0.39)' : 'translate(55, 41) scale(0.45)'}
          stroke={color}
          strokeWidth="5.2"
          fill="none"
          strokeLinecap="round"
        >
          <path d="M18 28c0-6 4-9 4-14s-4-8-4-12" />
          <path d="M33 26c0-7 4-9 4-15s-4-8-4-12" />
          <path d="M48 28c0-6 4-9 4-14s-4-8-4-12" />
          <path d="M8 38c0 8 11 13 25 13s25-5 25-13" />
        </g>

        {/* Divider hairline */}
        <line
          x1={shape === 'gourd' ? '44' : '34'}
          y1={shape === 'gourd' ? '63' : '67'}
          x2={shape === 'gourd' ? '96' : '106'}
          y2={shape === 'gourd' ? '63' : '67'}
          stroke={color}
          strokeWidth="1"
          strokeOpacity="0.65"
        />

        {/* Main Onsen Name */}
        <text
          x="70"
          y={shape === 'gourd' ? '86' : '87'}
          textAnchor="middle"
          fill={color}
          fontFamily="'Shippori Mincho', 'Noto Serif TC', serif"
          fontSize={titleFontSize}
          fontWeight="700"
          letterSpacing="0.8"
        >
          {displayTitle}
        </text>

        {/* Optional Spring Quality subtitle */}
        {springLabel && (
          <text
            x="70"
            y={shape === 'gourd' ? '101' : '102'}
            textAnchor="middle"
            fill={color}
            fontFamily="'Noto Sans TC', sans-serif"
            fontSize="8.5"
            fontWeight="600"
            opacity="0.88"
          >
            {springLabel}
          </text>
        )}

        {/* Visit Date */}
        <text
          x="70"
          y={shape === 'oval' ? '109' : shape === 'gourd' ? '115' : '116'}
          textAnchor="middle"
          fill={color}
          fontFamily="'Noto Sans TC', monospace"
          fontSize="9"
          fontWeight="700"
          letterSpacing="0.4"
        >
          {formattedDate}
        </text>
      </g>
    </svg>
  );
};
