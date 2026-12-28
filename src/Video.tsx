import React from "react";
import { AbsoluteFill, Audio, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { DISPLAY, SERIF } from "./fonts";
import { cameraAt, CamState, geoToScreen, H, project, toScreen, useGeo, W } from "./geo";
import { MapLabels, MapLayer } from "./MapLayer";
import type { Beat, Highlight, LonLat, Story } from "./types";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const easeIO = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const qPoint = (a: number[], c: number[], b: number[], t: number): [number, number] => [(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]];
const qTangent = (a: number[], c: number[], b: number[], t: number) => Math.atan2(2 * (1 - t) * (c[1] - a[1]) + 2 * t * (b[1] - c[1]), 2 * (1 - t) * (c[0] - a[0]) + 2 * t * (b[0] - c[0]));
const autoControl = (a: number[], b: number[], bend = 0.18): [number, number] => [(a[0] + b[0]) / 2 - (b[1] - a[1]) * bend, (a[1] + b[1]) / 2 + (b[0] - a[0]) * bend];
const beatAt = (beats: Beat[], t: number) => { let i = beats.findIndex((b) => t >= b.start && t < b.end); return i < 0 ? (t < (beats[0]?.start ?? 0) ? 0 : beats.length - 1) : i; };
const activeHighlights = (beats: Beat[], idx: number, t: number) => {
  const map = new Map<string, { h: Highlight; t0: number }>();
  for (let i = 0; i <= idx; i++) {
    const b = beats[i];
    if (b.clearHighlights === true) map.clear();
    if (Array.isArray(b.clearHighlights)) b.clearHighlights.forEach((k) => map.delete(k));
    for (const h of b.highlights ?? []) {
      const key = h.match.join("|"), prev = map.get(key), t0 = b.start + (h.t ?? 0);
      map.set(key, { h, t0: prev && prev.h.fill === h.fill ? prev.t0 : t0 });
    }
  }
  return [...map.values()].map(({ h, t0 }) => ({ h, t: t - t0 })).filter((x) => x.t >= 0);
};
const prevMapCamera = (beats: Beat[], idx: number) => { for (let i = idx - 1; i >= 0; i--) if ((beats[i].mode ?? "map") === "map" && beats[i].camera) return beats[i].camera; return undefined; };
const RoundelBadge: React.FC<{ x: number; y: number; flag?: string; color: string; r: number; id: string }> = ({ x, y, flag, color, r, id }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle cx={2} cy={4} r={r + 2} fill="rgba(0,0,0,0.42)" />
    <circle cx={0} cy={0} r={r + 2} fill="#F8F5EC" />
    <clipPath id={`clip-${id}`}><circle cx={0} cy={0} r={r} /></clipPath>
    <circle cx={0} cy={0} r={r} fill={color} />
    {flag && <image href={staticFile(`flags/${flag}.png`)} x={-r} y={-r} width={r * 2} height={r * 2} preserveAspectRatio="xMidYMid slice" clipPath={`url(#clip-${id})`} />}
    <circle cx={0} cy={0} r={r + 1.8} fill="none" stroke="#141414" strokeWidth={1.5} />
  </g>
);
const RouteView: React.FC<{ r: NonNullable<Beat["routes"]>[number]; tIn: number; cam: CamState; idx: number }> = ({ r, tIn, cam, idx }) => {
  const a = geoToScreen(cam, r.from), b = geoToScreen(cam, r.to), c = toScreen(cam, r.via ? project(r.via) : autoControl(project(r.from), project(r.to), 0.16));
  const p = easeIO(interpolate(tIn, [r.t0 ?? 0.2, r.t1 ?? 1.8], [0, 1], clamp));
  if (p <= 0) return null;
  const color = r.color ?? "#EF4444", pts = Array.from({ length: 41 }).map((_, i) => qPoint(a, c, b, (i / 40) * p));
  const d = "M " + pts.map((q) => q.join(" ")).join(" L "), [hx, hy] = qPoint(a, c, b, p), ang = qTangent(a, c, b, Math.min(0.999, p));
  const n = r.roundelCount ?? r.count ?? (r.kind === "march" || r.kind === "attack" ? 5 : 3), rad = (r.roundelSize ?? 34) / 2;
  return (
    <g>
      <path d={d} fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth={10} strokeLinecap="round" transform="translate(2 4)" />
      <path d={d} fill="none" stroke={color} strokeWidth={6} strokeDasharray={r.kind === "line" ? undefined : "16 14"} strokeLinecap="round" />
      <polygon points="0,0 -20,-11 -15,0 -20,11" fill={color} stroke="#141414" strokeWidth={2} transform={`translate(${hx} ${hy}) rotate(${(ang * 180) / Math.PI})`} />
      {r.kind === "ship" || r.kind === "trade"
        ? Array.from({ length: n }).map((_, k) => {
            const pk = Math.max(0, p - k * 0.045), [sx, sy] = qPoint(a, c, b, pk), sang = qTangent(a, c, b, Math.min(0.999, pk));
            return (
              <g key={k} transform={`translate(${sx} ${sy}) rotate(${(sang * 180) / Math.PI}) scale(0.65)`}>
                <polygon points="34,0 12,-14 -28,-12 -34,0 -28,12 12,14" fill="#7C4A21" stroke="#141414" strokeWidth={2.5} />
                {r.sailFlag && <RoundelBadge x={-2} y={0} flag={r.sailFlag} color={color} r={12} id={`ship-${idx}-${k}`} />}
              </g>
            );
          })
        : Array.from({ length: n }).map((_, k) => {
            const row = Math.floor(k / 2), side = k === 0 ? 0 : k % 2 === 1 ? -1 : 1, pk = Math.max(0, p - row * 0.055);
            const [ux, uy] = qPoint(a, c, b, pk), uang = qTangent(a, c, b, Math.min(0.999, pk));
            return <RoundelBadge key={k} x={ux - Math.sin(uang) * side * 22} y={uy + Math.cos(uang) * side * 22} flag={r.roundelFlag} color={color} r={rad} id={`unit-${idx}-${k}`} />;
          })}
    </g>
  );
};
const Captions: React.FC<{ story: Story; t: number }> = ({ story, t }) => {
  const words = story.words ?? [];
  if (!words.length || story.showCaptions === false) return null;
  const chunks: { ws: typeof words; start: number; end: number }[] = [];
  let cur: typeof words = [];
  words.forEach((w, i) => {
    cur.push(w);
    const next = words[i + 1], pause = next ? next.start - w.end > 0.25 : true;
    if (cur.length >= 3 || pause || /[.,!?;:]$/.test(w.w)) { chunks.push({ ws: cur, start: cur[0].start, end: next ? Math.min(next.start, w.end + 0.4) : w.end + 0.5 }); cur = []; }
  });
  const ch = chunks.find((c) => t >= c.start && t < c.end);
  if (!ch) return null;
  const pop = interpolate(t - ch.start, [0, 0.08, 0.16], [0.88, 1.05, 1], clamp);
  return (
    <div style={{ position: "absolute", left: 60, right: 60, top: H * 0.77, textAlign: "center", transform: `scale(${pop})` }}>
      {ch.ws.map((w, i) => (
        <span key={i} style={{ fontFamily: DISPLAY, fontSize: 86, textTransform: "uppercase", color: w === [...ch.ws].reverse().find((q) => t >= q.start) ? "#FACC15" : "#FFFFFF", WebkitTextStroke: "12px #0F172A", paintOrder: "stroke", marginRight: 20, letterSpacing: 1 }}>
          {w.w.replace(/[.,!?;:"]/g, "")}
        </span>
      ))}
    </div>
  );
};
export const MapVideo: React.FC<{ story: Story }> = ({ story }) => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig(), t = frame / fps, geo = useGeo(story.basemap), beats = story.beats, idx = beatAt(beats, t), beat = beats[idx], tIn = t - beat.start, len = beat.end - beat.start;
  let cam: CamState | undefined;
  if ((beat.mode ?? "map") === "map" && geo) cam = cameraAt(prevMapCamera(beats, idx), beat.camera ?? prevMapCamera(beats, idx) ?? { center: [110, -5] as LonLat, zoom: 5 }, tIn, len, frame);
  return (
    <AbsoluteFill style={{ backgroundColor: "#0D253F", overflow: "hidden" }}>
      {geo && cam && <MapLayer geo={geo} cam={cam} highlights={activeHighlights(beats, idx, t)} />}
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        {cam && (beat.routes ?? []).map((r, i) => <RouteView key={i} r={r} tIn={tIn} cam={cam!} idx={idx * 10 + i} />)}
        {cam && (beat.pins ?? []).map((p, i) => {
          if (tIn < (p.t ?? 0)) return null;
          const [x, y] = geoToScreen(cam!, p.at), s = spring({ frame: (tIn - (p.t ?? 0)) * fps, fps, config: { damping: 10, stiffness: 180 } }) * (p.size ?? 1);
          return <g key={i} transform={`translate(${x} ${y}) scale(${s})`}><circle r={9} fill="#FACC15" stroke="#0F172A" strokeWidth={4} />{p.label && <text x={18} y={8} fontFamily={SERIF} fontWeight={800} fontSize={36} fill="#FFFFFF" stroke="#0F172A" strokeWidth={7} paintOrder="stroke">{p.label}</text>}</g>;
        })}
      </svg>
      {geo && cam && <MapLabels geo={geo} cam={cam} highlights={activeHighlights(beats, idx, t)} />}
      {(beat.year || beat.title) && (
        <div style={{ position: "absolute", top: 90, left: "50%", transform: "translateX(-50%)", background: "rgba(15, 20, 30, 0.82)", borderBottom: "4px solid #D4AF37", borderRadius: 10, padding: "16px 36px", textAlign: "center", boxShadow: "0 12px 30px rgba(0,0,0,0.45)" }}>
          {beat.year && <div style={{ fontFamily: SERIF, fontWeight: 900, fontSize: 54, color: "#FACC15", letterSpacing: 2 }}>{beat.year}</div>}
          {beat.title && <div style={{ fontFamily: DISPLAY, fontSize: 40, color: "#FFFFFF", letterSpacing: 1.5 }}>{beat.title}</div>}
        </div>
      )}
      <Captions story={story} t={t} />
      {story.voice && <Audio src={staticFile(story.voice)} volume={story.voiceGain ?? 1} />}
      {story.music && <Audio src={staticFile(story.music)} volume={story.musicGain ?? 0.12} loop />}
      {(story.sfx ?? []).map((s, i) => <Sequence key={i} from={Math.round(s.t * fps)} layout="none"><Audio src={staticFile(`sfx/${s.file}`)} volume={s.gain ?? 0.7} /></Sequence>)}
    </AbsoluteFill>
  );
};