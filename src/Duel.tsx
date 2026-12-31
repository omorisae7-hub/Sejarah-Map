import React from "react";
import { AbsoluteFill, Easing, interpolate, staticFile } from "remotion";

const C = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const INK = "#161616";

export const Sword = () => (
  <g stroke={INK} strokeWidth={5} strokeLinejoin="round">
    <path d="M 0 -150 L 22 -112 L 17 46 L -17 46 L -22 -112 Z" fill="#AEB4BA" />
    <path d="M 0 -143 L 0 44 L -15 44 L -19 -111 Z" fill="#E3E7EA" stroke="none" />
    <rect x={-40} y={46} width={80} height={18} rx={8} fill="#7D848B" />
    <rect x={-11} y={64} width={22} height={50} rx={5} fill="#6B3F2A" />
    <circle cx={0} cy={126} r={15} fill="#7D848B" />
  </g>
);

// u = detik sejak duel dimulai, dur = lama total.
export const Duel: React.FC<{ u: number; dur: number; left: string; right: string }> = ({ u, dur, left, right }) => {
  if (u < 0 || u >= dur) return null;
  const out = interpolate(u, [dur - 0.3, dur], [0, 1], { ...C, easing: Easing.in(Easing.quad) });
  const grow = interpolate(u, [0, 0.45], [0.04, 1], { ...C, easing: Easing.out(Easing.back(1.4)) });
  // pedang: muncul gepeng -> silang -> terbuka hampir sejajar -> beradu -> diam
  const keys = [0.35, 0.65, 0.9, 1.1, 1.27, 1.4];
  const angle = interpolate(u, keys, [75, 45, 10, 10, 52, 46], C);
  const gap = interpolate(u, keys, [20, 20, 62, 62, 16, 20], C);
  const flip = interpolate(u, [0.35, 0.65], [0.04, 1], C);
  const size = interpolate(u, [0.35, 0.65], [0.3, 1], C) * (1 - out);
  const emblem = (flag: string, x: number, key: string) => {
    const cx = x + (540 - x) * out * 0.6, r = 185 * grow * (1 - out * 0.4);
    return (
      <g key={key} opacity={1 - out}>
        <clipPath id={`duel-${key}`}><circle cx={cx} cy={820} r={r} /></clipPath>
        <image href={staticFile(`flags/${flag}.png`)} x={cx - r * 1.23} y={820 - r * 1.23} width={r * 2.46} height={r * 2.46} clipPath={`url(#duel-${key})`} />
      </g>
    );
  };
  return (
    <AbsoluteFill>
      <svg width="100%" height="100%" viewBox="0 0 1080 1920">
        <rect width={1080} height={1920} fill="#03141c" opacity={interpolate(u, [0, 0.4], [0, 0.7], C) * (1 - out)} />
        {emblem(left, 215, "l")}
        {emblem(right, 865, "r")}
        {u >= 0.35 && (
          <g transform={`translate(540 820) scale(${size} ${size * flip})`}>
            <g transform={`translate(${-gap} 0) rotate(${angle} 0 20)`}><Sword /></g>
            <g transform={`translate(${gap} 0) rotate(${-angle} 0 20)`}><Sword /></g>
          </g>
        )}
      </svg>
    </AbsoluteFill>
  );
};
