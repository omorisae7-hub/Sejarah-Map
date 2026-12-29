import React from "react";
import { interpolate } from "remotion";
import type { PropIcon } from "./types";

const INK = "#161616";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// Pedang tegak, titik putar (0,0) di tengah gagang.
const Sword: React.FC = () => (
  <g stroke={INK} strokeWidth={5} strokeLinejoin="round">
    <path d="M -10 -16 L -10 -100 L 0 -122 L 0 -16 Z" fill="#eef2f6" />
    <path d="M 0 -16 L 0 -122 L 10 -100 L 10 -16 Z" fill="#9aa7b5" />
    <rect x={-6} y={-12} width={12} height={32} rx={3} fill="#7a4a24" />
    <rect x={-26} y={-20} width={52} height={11} rx={5} fill="#5c3517" />
    <circle cy={25} r={8} fill="#7a4a24" />
  </g>
);

// frame = frame lokal sejak ikon muncul (30 fps). Total 40 frame.
const BattleSwords: React.FC<{ frame: number }> = ({ frame }) => {
  if (frame >= 40) return null;
  // Sudut pedang kiri; pedang kanan adalah cerminnya.
  const angle = interpolate(frame, [8, 14, 17, 23], [-22, 48, 48, -12], clamp);
  // Gagang merenggang saat beradu supaya bentuk X terlihat jelas.
  const gap = interpolate(frame, [8, 14, 17, 23], [13, 42, 42, 13], clamp);
  const pop = interpolate(frame, [0, 5, 7], [0, 1.18, 1], clamp);
  const opacity = interpolate(frame, [32, 39], [1, 0], clamp);
  const spark = interpolate(frame, [13, 14, 16, 20], [0, 1.2, 1, 0], clamp);
  return (
    <g transform={`scale(${pop})`} opacity={opacity}>
      <g transform={`translate(${-gap} -24) rotate(${angle})`}><Sword /></g>
      <g transform={`translate(${gap} -24) rotate(${-angle})`}><Sword /></g>
      {spark > 0 && (
        <g transform={`translate(0 -62) scale(${spark})`}>
          <path d="M 0 -40 L 8 -12 L 34 -24 L 16 0 L 40 14 L 10 12 L 6 36 L -4 12 L -30 24 L -14 2 L -40 -12 L -10 -12 Z" fill="#FACC15" stroke={INK} strokeWidth={4} strokeLinejoin="round" />
          <circle r={11} fill="#FFF7C2" />
        </g>
      )}
    </g>
  );
};

export const Icon: React.FC<{ icon: PropIcon; frame: number }> = ({ icon, frame }) => {
  switch (icon) {
    case "battle":
      return <BattleSwords frame={frame} />;
    default:
      return null;
  }
};
