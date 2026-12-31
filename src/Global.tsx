// Lapisan menerus (tidak diulang per adegan): kamera, armada, kartu tokoh, garis serangan, pedang.
import React from "react";
import { staticFile } from "remotion";
import { CamState, geoToScreen, project, toScreen } from "./geo";
import { Sword } from "./Duel";
import type { LonLat, Story } from "./types";

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);

// Hermite monoton: mulus, tanpa melampaui titik, kecepatan menerus.
const mono = (ts: number[], vs: number[], t: number): number => {
  const n = ts.length;
  if (t <= ts[0]) return vs[0];
  if (t >= ts[n - 1]) return vs[n - 1];
  const d = ts.slice(1).map((x, i) => (vs[i + 1] - vs[i]) / (x - ts[i]));
  const m = vs.map((_, i) => (i === 0 || i === n - 1 || d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  let i = 0;
  while (t > ts[i + 1]) i++;
  const h = ts[i + 1] - ts[i], u = (t - ts[i]) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * vs[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * vs[i + 1] + (u3 - u2) * h * m[i + 1];
};

export const keyCamera = (keys: NonNullable<Story["camKeys"]>, t: number, size: { w: number; h: number }): CamState => {
  const ts = keys.map((k) => k.t), P = keys.map((k) => project(k.center)), L = keys.map((k) => Math.log(k.zoom));
  let i = 0;
  while (i < keys.length - 2 && t > ts[i + 1]) i++;
  if (Math.abs(L[i + 1] - L[i]) > 0.7) {
    // lompatan zoom besar: geser mengikuti lebar pandang supaya tidak "terlempar"
    const u = ease(clamp((t - ts[i]) / (ts[i + 1] - ts[i]))), z = Math.exp(L[i] + (L[i + 1] - L[i]) * u);
    const p = (1 / z - Math.exp(-L[i])) / (Math.exp(-L[i + 1]) - Math.exp(-L[i]));
    return { ...size, z, cx: P[i][0] + (P[i + 1][0] - P[i][0]) * p, cy: P[i][1] + (P[i + 1][1] - P[i][1]) * p };
  }
  return { ...size, z: Math.exp(mono(ts, L, t)), cx: mono(ts, P.map((p) => p[0]), t), cy: mono(ts, P.map((p) => p[1]), t) };
};

// Spline Catmull-Rom di ruang peta + tabel panjang busur.
const cache: Record<string, { q: [number, number][]; len: number[]; knot: number[] }> = {};
const track = (pts: [number, number, number][]) => cache[JSON.stringify(pts)] ??= (() => {
  const P = pts.map((p) => project([p[0], p[1]])), q: [number, number][] = [P[0]], len = [0], knot = [0];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
    for (let k = 1; k <= 40; k++) {
      const u = k / 40, f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u);
      const p: [number, number] = [f(0), f(1)], last = q[q.length - 1];
      len.push(len[len.length - 1] + Math.hypot(p[0] - last[0], p[1] - last[1])); q.push(p);
    }
    knot.push(len[len.length - 1]);
  }
  return { q, len, knot };
})();
const along = (pts: [number, number, number][], t: number): [number, number] => {
  const tr = track(pts), s = mono(pts.map((p) => p[2]), tr.knot, t);
  let i = 1;
  while (i < tr.len.length - 1 && tr.len[i] < s) i++;
  const u = clamp((s - tr.len[i - 1]) / (tr.len[i] - tr.len[i - 1] || 1));
  return [tr.q[i - 1][0] + (tr.q[i][0] - tr.q[i - 1][0]) * u, tr.q[i - 1][1] + (tr.q[i][1] - tr.q[i - 1][1]) * u];
};

// Gambar jung dilihat dari atas; haluannya menghadap -39,6 derajat.
const heading = (pts: [number, number, number][], at: number): number => {
  const tr = track(pts), x = mono(pts.map((p) => p[2]), tr.knot, at), total = tr.len[tr.len.length - 1];
  const pick = (v: number) => { let i = 0; while (i < tr.len.length - 1 && tr.len[i] < v) i++; return tr.q[i]; };
  const a = pick(clamp(x - 6, 0, total - 12)), b = pick(clamp(x + 6, 12, total));
  return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
};
const Ship: React.FC<{ moving: boolean; t: number; angle: number }> = ({ moving, t, angle }) => (
  <g transform={`rotate(${angle})`}>
    {moving && [-1, 1].map((k) => [0, 1].map((i) => <path key={`${k}${i}`} d={`M ${-52 - i * 24 - ((t * 24) % 18)} ${k * (14 + i * 6)} l -22 ${k * 5}`} stroke="#E8FBFF" strokeWidth={4 - i} strokeLinecap="round" opacity={0.7 - i * 0.3} />))}
    <image href={staticFile("ships/jung.png")} x={-72} y={-72} width={144} height={144} transform="rotate(39.6)" />
  </g>
);

// Posisi di antara titik-titik kunci {t, at}, diseret halus.
const keyed = (cam: CamState, keys: { t: number; at: LonLat }[], t: number): [number, number] => {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const k0 = keys[i], k1 = keys[Math.min(i + 1, keys.length - 1)], u = ease(clamp((t - k0.t) / (k1.t - k0.t || 1)));
  const a = geoToScreen(cam, k0.at), b = geoToScreen(cam, k1.at);
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
};

export const GlobalLayer: React.FC<{ story: Story; t: number; cam: CamState }> = ({ story, t, cam }) => {
  const on = (o: { from?: number; to?: number }) => t >= (o.from ?? 0) && t < (o.to ?? 1e9);
  const fade = (o: { from?: number; to?: number }) => clamp((t - (o.from ?? 0)) / 0.5) * clamp(((o.to ?? 1e9) - t) / 0.6);
  const ships = (story.fleets ?? []).flatMap((f, fi) => f.ships.map((s, si) => ({ ...s, key: `${fi}-${si}`, from: s.from ?? f.from, to: s.to ?? f.to }))).filter(on);
  const sc = clamp(cam.z / 60, 0.55, 0.85);
  const posShip = (s: { pts: [number, number, number][] }, at: number) => toScreen(cam, along(s.pts, at));
  return (
    <>
      {(story.marches ?? []).filter(on).map((m, i) => {
        const a = geoToScreen(cam, m.a), c = geoToScreen(cam, m.via), b = geoToScreen(cam, m.b), p = ease(clamp((t - m.t0) / (m.t1 - m.t0)));
        const at = (u: number) => [0, 1].map((j) => (1 - u) * (1 - u) * a[j] + 2 * u * (1 - u) * c[j] + u * u * b[j]);
        const d = Array.from({ length: 31 }, (_, k) => `${k ? "L" : "M"} ${at((k / 30) * p).join(" ")}`).join(" ");
        const h = at(p), g = at(Math.max(0, p - 0.03)), ang = (Math.atan2(h[1] - g[1], h[0] - g[0]) * 180) / Math.PI;
        return p <= 0 ? null : <g key={i} opacity={fade(m)}><path d={d} fill="none" stroke="#fff" strokeWidth={13} strokeLinecap="round" opacity={0.7} /><path d={d} fill="none" stroke={m.color} strokeWidth={8} strokeDasharray="18 12" strokeDashoffset={-t * 40} /><path d="M 14 0 L -14 -14 L -7 0 L -14 14 Z" fill={m.color} stroke="#fff" strokeWidth={3} transform={`translate(${h[0]} ${h[1]}) rotate(${ang})`} /></g>;
      })}
      {(story.glows ?? []).filter(on).map((g, i) => {
        const o = fade(g) * (0.75 + 0.25 * Math.sin(t * 6));
        const [x, y] = geoToScreen(cam, g.labelAt);
        return (
          <g key={i} opacity={o}>
            {g.ring && <path d={"M " + g.ring.map((q) => geoToScreen(cam, q).join(" ")).join(" L ") + " Z"} fill="rgba(255,214,74,0.45)" stroke="#FFE27A" strokeWidth={7} strokeLinejoin="round" style={{ filter: "drop-shadow(0 0 18px #FFD54A)" }} />}
            {g.radius && <g><radialGradient id={`glow${i}`}><stop offset="0%" stopColor="#7EF0FF" stopOpacity={0.6} /><stop offset="100%" stopColor="#7EF0FF" stopOpacity={0} /></radialGradient><ellipse cx={x} cy={y} rx={g.radius[0] * 3 * cam.z} ry={g.radius[1] * 3 * cam.z} fill={`url(#glow${i})`} /></g>}
            {g.label.split("\n").map((line, k) => <text key={k} x={x} y={y + k * 52} textAnchor="middle" fontFamily="sans-serif" fontWeight={800} fontSize={42} letterSpacing={8} fill="#fff" stroke="#0F172A" strokeWidth={8} paintOrder="stroke" style={{ filter: "drop-shadow(0 0 14px #7EF0FF)" }}>{line}</text>)}
          </g>
        );
      })}
      {ships.map((s) => ({ s, p: posShip(s, t) })).sort((a, b) => a.p[1] - b.p[1]).map(({ s, p }) => {
        const moving = Math.hypot(posShip(s, t + 0.2)[0] - p[0], posShip(s, t + 0.2)[1] - p[1]) > 1;
        return <g key={s.key} opacity={fade(s)} transform={`translate(${p[0]} ${p[1] + Math.sin(t * 2.2 + Number(s.key.slice(-1)) * 2) * 2}) scale(${sc})`}><Ship moving={moving} t={t} angle={heading(s.pts, t)} /></g>;
      })}
      {(story.actors ?? []).filter(on).map((a) => {
        const [x, y] = keyed(cam, a.keys, t);
        const sz = (a.size ?? 0.6) * (a.fit ? clamp(cam.z / a.fit, 0.3, 1) : 1), w = 300, h = 400;
        const gone = a.smoke === undefined ? 0 : clamp((t - a.smoke - 0.35) / 0.7);
        const cut = a.slash === undefined ? 0 : clamp((t - a.slash) / 0.22);
        const shake = a.slash !== undefined && t > a.slash && t < a.slash + 0.4 ? Math.sin((t - a.slash) * 60) * 7 : 0;
        return (
          <g key={a.id} transform={`translate(${x + shake} ${y}) scale(${sz})`} opacity={fade(a)}>
            <image href={staticFile(`portraits/${a.id}.png`)} x={-w / 2} y={-h * 0.9818} width={w} height={h} opacity={1 - gone} />
            {cut > 0 && (
              <g>
                <path d={`M -48 -205 L ${-48 + 100 * cut} ${-205 + 105 * cut}`} stroke="#B00012" strokeWidth={13} strokeLinecap="round" />
                <path d={`M -48 -205 L ${-48 + 100 * cut} ${-205 + 105 * cut}`} stroke="#FF5A5A" strokeWidth={4} strokeLinecap="round" />
                {t < a.slash! + 0.35 && <path d="M -90 -250 L 96 -55" stroke="#fff" strokeWidth={16 * (1 - (t - a.slash!) / 0.35)} strokeLinecap="round" />}
              </g>
            )}
            {a.smoke !== undefined && t > a.smoke && t < a.smoke + 2.2 && Array.from({ length: 16 }, (_, k) => {
              const u = clamp((t - a.smoke! - (k % 5) * 0.08) / 1.8), ang = k * 2.4;
              return <circle key={k} cx={Math.cos(ang) * (35 + 75 * u)} cy={-180 + Math.sin(ang) * (55 + 45 * u) - 130 * u} r={30 + 55 * u} fill={k % 3 ? "#1b1b1d" : "#3a3a40"} opacity={Math.sin(Math.PI * u) * 0.9} />;
            })}
          </g>
        );
      })}
      {(story.banners ?? []).filter(on).map((b, i) => {
        const [x, y] = keyed(cam, b.keys, t), drop = clamp((t - (b.from ?? 0)) / 0.7), white = b.white === undefined ? 0 : clamp((t - b.white) / 1.2);
        const up = ease(clamp((t - (b.from ?? 0)) / 1.3));
        const h = 270 * (b.size ?? 0.6) * (b.fit ? clamp(cam.z / b.fit, 0.35, 1) : 1), w = h * 275 / 600;
        const img = (n: string, o: number) => <svg x={-w / 2} y={-h} width={w} height={h} overflow="hidden"><image href={staticFile(`panji/${n}.png`)} y={b.rise ? h * (1 - up) : 0} width={w} height={h} opacity={o} /></svg>;
        return (
          <g key={i} transform={`translate(${x} ${y - (b.rise ? 0 : (1 - ease(drop)) * 90)})`} opacity={(b.rise ? 1 : clamp(drop * 2)) * clamp(((b.to ?? 1e9) - t) / 0.6)}>
            {b.rise && up < 1 && <ellipse rx={w * 0.45} ry={9} fill="#6b4a2a" opacity={1 - up} />}
            {img(b.kind, 1 - (white === 1 ? 1 : 0))}
            {white > 0 && img("putih", white)}
          </g>
        );
      })}
      {(story.handshakes ?? []).filter(on).map((h, i) => {
        const [x, y] = geoToScreen(cam, h.at), u = t - (h.from ?? 0), k = ease(clamp(u / 0.8)), bob = Math.sin(u * 9) * 8 * clamp(2.2 - u);
        const w = 175, hh = w * 442 / 922;
        return <g key={i} transform={`translate(${x} ${y + bob}) scale(${0.6 + 0.4 * k})`} opacity={fade(h) * k}><image href={staticFile("panji/jabat.png")} x={-w / 2} y={-hh / 2} width={w} height={hh} /></g>;
      })}
      {(story.clashes ?? []).map((c, i) => {
        const u = t - c.t;
        if (u < 0 || u >= c.dur) return null;
        const [x, y] = geoToScreen(cam, c.at), lerp = (k: number[], v: number[]) => mono(k, v, u);
        const k = [0, 0.3, 0.55, 0.75, 0.92, 1.1], angle = lerp(k, [75, 45, 10, 10, 52, 46]), gap = lerp(k, [20, 20, 62, 62, 16, 20]), grow = clamp(u / 0.3) * clamp((c.dur - u) / 0.3);
        return <g key={i} transform={`translate(${x} ${y}) scale(${0.55 * grow})`}><g transform={`translate(${-gap} 0) rotate(${angle} 0 20)`}><Sword /></g><g transform={`translate(${gap} 0) rotate(${-angle} 0 20)`}><Sword /></g></g>;
      })}
      {(story.mapPins ?? []).filter(on).map((p, i) => {
        const [x, y] = geoToScreen(cam, p.at), side = p.side ?? "bottom";
        if (p.big) return ( // tulisan seperti terukir di peta: bayangan gelap di atas-kiri, kilap di bawah-kanan
          <g key={i} opacity={fade(p)} fontWeight={800} fontFamily="serif" fontSize={38} letterSpacing={8} textAnchor="middle">
            <text x={x + 2} y={y + 2.5} fill="rgba(255,236,200,0.75)">{p.label}</text>
            <text x={x - 1.5} y={y - 2} fill="rgba(35,8,0,0.85)">{p.label}</text>
            <text x={x} y={y} fill="rgba(112,44,26,0.92)">{p.label}</text>
          </g>
        );
        return <g key={i} transform={`translate(${x} ${y})`} opacity={fade(p)}><circle r={9} fill="#FACC15" stroke="#0F172A" strokeWidth={4} /><text x={side === "left" ? -18 : side === "right" ? 18 : 0} y={side === "bottom" ? 42 : 10} textAnchor={side === "left" ? "end" : side === "right" ? "start" : "middle"} fontWeight={800} fontFamily="serif" fontSize={36} fill="#fff" stroke="#0F172A" strokeWidth={7} paintOrder="stroke">{p.label}</text></g>;
      })}
      {(story.blackouts ?? []).map((b, i) => <rect key={i} x={-600} y={-600} width={2300} height={3200} fill="#000" opacity={clamp(1 - Math.abs(t - b.t) / b.half) ** 0.6} />)}
    </>
  );
};
