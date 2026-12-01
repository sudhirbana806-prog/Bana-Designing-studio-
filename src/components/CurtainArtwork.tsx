import React, { useState } from 'react';
import { CurtainStyle } from '../types';

interface CurtainArtworkProps {
  name: string;
  imageUrl?: string;
  colorHex: string;
  style: CurtainStyle;
  pattern?: 'solid' | 'woven' | 'jacquard' | 'sheer' | 'striped';
  className?: string;
}

export const CurtainArtwork: React.FC<CurtainArtworkProps> = ({
  name,
  imageUrl,
  colorHex,
  style,
  pattern = 'woven',
  className = 'w-full h-full',
}) => {
  const [imgError, setImgError] = useState(false);

  if (imageUrl && !imgError) {
    return (
      <img
        src={imageUrl}
        alt={name}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`object-cover ${className}`}
      />
    );
  }

  const isRoman = style.includes('रोमन');
  const isZebra = style.includes('ज़ेब्रा');
  const isRoller = style.includes('रोलर');
  const isEyelet = style.includes('आईलेट');
  const isSheer = pattern === 'sheer' || style.includes('शीयर');
  const patternId = `tex-${name.replace(/[^a-zA-Z0-9]/g, '')}-${colorHex.replace('#', '')}`;

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden bg-[#F1EFEA] ${className}`}
      aria-label={name}
    >
      <svg
        viewBox="0 0 400 300"
        className="w-full h-full"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label={name}
      >
        <defs>
          <linearGradient id={`${patternId}-wall`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F5F3EE" />
            <stop offset="100%" stopColor="#E9E5DC" />
          </linearGradient>
          <linearGradient id={`${patternId}-sky`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E6EDF2" />
            <stop offset="100%" stopColor="#F9F7F1" />
          </linearGradient>
          <linearGradient id={`${patternId}-fold`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#000000" stopOpacity="0.16" />
            <stop offset="35%" stopColor="#FFFFFF" stopOpacity="0.1" />
            <stop offset="70%" stopColor="#000000" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.2" />
          </linearGradient>
          {pattern === 'woven' && (
            <pattern id={patternId} width="8" height="8" patternUnits="userSpaceOnUse">
              <path d="M 8 0 L 0 0 0 8" fill="none" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="0.7" />
              <path d="M 4 0 L 4 8" fill="none" stroke="#000000" strokeOpacity="0.07" strokeWidth="0.6" />
            </pattern>
          )}
          {pattern === 'jacquard' && (
            <pattern id={patternId} width="16" height="16" patternUnits="userSpaceOnUse">
              <path d="M8 0 L16 8 L8 16 L0 8 Z" fill="none" stroke="#FFFFFF" strokeOpacity="0.2" strokeWidth="0.8" />
              <circle cx="8" cy="8" r="1.4" fill="#FFFFFF" fillOpacity="0.18" />
            </pattern>
          )}
          {pattern === 'striped' && (
            <pattern id={patternId} width="14" height="14" patternUnits="userSpaceOnUse">
              <rect x="0" y="0" width="4" height="14" fill="#FFFFFF" fillOpacity="0.12" />
              <rect x="9" y="0" width="1.5" height="14" fill="#000000" fillOpacity="0.1" />
            </pattern>
          )}
          {pattern === 'sheer' && (
            <pattern id={patternId} width="6" height="6" patternUnits="userSpaceOnUse">
              <path d="M0 3 H6 M3 0 V6" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="0.5" />
            </pattern>
          )}
        </defs>

        {/* Architectural wall & baseboard */}
        <rect width="400" height="300" fill={`url(#${patternId}-wall)`} />
        <rect x="0" y="274" width="400" height="26" fill="#DED9CE" />
        <line x1="0" y1="274" x2="400" y2="274" stroke="#C8C2B4" strokeWidth="1" />

        {/* Window frame */}
        <rect x="88" y="42" width="224" height="218" fill={`url(#${patternId}-sky)`} stroke="#C7C1B5" strokeWidth="2" />
        <line x1="200" y1="42" x2="200" y2="260" stroke="#D8D3C8" strokeWidth="2" />
        <line x1="88" y1="145" x2="312" y2="145" stroke="#D8D3C8" strokeWidth="1.5" />
        {/* Soft sunbeam */}
        <polygon points="120,260 280,260 325,300 100,300" fill="#FFFFFF" fillOpacity="0.32" />

        {/* Curtain Rod or Blind Cassette */}
        {!(isZebra || isRoller || isRoman) && (
          <g>
            <rect x="52" y="29" width="296" height="4" rx="2" fill="#3A3732" />
            <circle cx="52" cy="31" r="4.5" fill="#B09462" />
            <circle cx="348" cy="31" r="4.5" fill="#B09462" />
          </g>
        )}

        {isRoman ? (
          /* Roman Blind Silhouette */
          <g>
            <rect x="84" y="34" width="232" height="7" rx="2" fill="#3A3732" />
            <rect
              x="86"
              y="40"
              width="228"
              height="156"
              rx="2"
              fill={colorHex}
              fillOpacity={isSheer ? 0.72 : 0.96}
            />
            {(pattern === 'woven' || pattern === 'jacquard' || pattern === 'striped' || pattern === 'sheer') && (
              <rect x="86" y="40" width="228" height="156" fill={`url(#${patternId})`} />
            )}
            {[74, 110, 146, 180].map((y) => (
              <g key={y}>
                <line x1="86" y1={y} x2="314" y2={y} stroke="#000000" strokeOpacity="0.18" strokeWidth="1.5" />
                <line x1="86" y1={y + 2} x2="314" y2={y + 2} stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1" />
              </g>
            ))}
          </g>
        ) : isZebra ? (
          /* Zebra Dual-Layer Blind Silhouette */
          <g>
            <rect x="83" y="34" width="234" height="10" rx="2" fill="#C4BFB5" stroke="#8C877E" strokeWidth="1" />
            <line x1="322" y1="42" x2="322" y2="210" stroke="#71717A" strokeWidth="1.2" strokeDasharray="2 2" />
            {[0, 1, 2, 3, 4, 5, 6].map((band) => {
              const bandY = 44 + band * 24;
              return (
                <g key={band}>
                  <rect x="86" y={bandY} width="228" height="14" fill={colorHex} fillOpacity="0.94" />
                  <rect x="86" y={bandY + 14} width="228" height="10" fill="#FFFFFF" fillOpacity="0.48" />
                </g>
              );
            })}
            <rect x="86" y="212" width="228" height="5" rx="1.5" fill="#9CA3AF" />
          </g>
        ) : isRoller ? (
          /* Roller Blind Cassette Silhouette */
          <g>
            <rect x="82" y="33" width="236" height="13" rx="3" fill="#B8B3A8" stroke="#78746D" strokeWidth="1" />
            <line x1="324" y1="44" x2="324" y2="220" stroke="#52525B" strokeWidth="1.3" strokeDasharray="2 2" />
            <rect
              x="86"
              y="46"
              width="228"
              height="142"
              fill={colorHex}
              fillOpacity="0.96"
            />
            <rect x="86" y="186" width="228" height="5" rx="1.5" fill="#D4D4D8" />
          </g>
        ) : (
          /* Left & Right Curtain Panels */
          <g>
            {[
              { x: 64, w: 94 },
              { x: 242, w: 94 },
            ].map((panel, idx) => (
              <g key={idx}>
                <rect
                  x={panel.x}
                  y="33"
                  width={panel.w}
                  height="241"
                  fill={colorHex}
                  fillOpacity={isSheer ? 0.62 : 0.96}
                />
                {(pattern === 'woven' || pattern === 'jacquard' || pattern === 'striped' || pattern === 'sheer') && (
                  <rect x={panel.x} y="33" width={panel.w} height="241" fill={`url(#${patternId})`} />
                )}
                {/* Vertical drape folds */}
                {[0, 1, 2, 3].map((f) => (
                  <rect
                    key={f}
                    x={panel.x + f * (panel.w / 4)}
                    y="33"
                    width={panel.w / 4}
                    height="241"
                    fill={`url(#${patternId}-fold)`}
                  />
                ))}
                {/* Header rings / pleats */}
                {isEyelet
                  ? [0, 1, 2, 3].map((r) => (
                      <circle
                        key={r}
                        cx={panel.x + 12 + r * 23}
                        cy="38"
                        r="3.2"
                        fill="#F5F3EE"
                        stroke="#8D8679"
                        strokeWidth="1.3"
                      />
                    ))
                  : [0, 1, 2, 3].map((p) => (
                      <path
                        key={p}
                        d={`M ${panel.x + 8 + p * 23} 33 L ${panel.x + 14 + p * 23} 48 L ${panel.x + 20 + p * 23} 33`}
                        fill="none"
                        stroke="#000000"
                        strokeOpacity="0.22"
                        strokeWidth="1.2"
                      />
                    ))}
              </g>
            ))}
          </g>
        )}

        {/* Color swatch indicator in bottom corner */}
        <rect x="20" y="252" width="16" height="16" rx="3" fill={colorHex} stroke="#FFFFFF" strokeWidth="1.5" />
      </svg>
    </div>
  );
};
