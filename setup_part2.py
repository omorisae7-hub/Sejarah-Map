import os

files = {}

files["src/geo.ts"] = '''import { geoArea, geoCentroid, geoMercator, geoPath } from "d3-geo";
import { useEffect, useState } from "react";
import { cancelRender, continueRender, delayRender, staticFile } from "remotion";
import type { Camera, LonLat } from "./types";

export const W = 1080;
export const H = 1920;
export const projection = geoMercator().scale(W / (2 * Math.PI)).translate([0, 0]).precision(0.2);
const pathGen = geoPath(projection);

export const project = (p: LonLat): [number, number] => {
  const r = projection(p);
  return r ? [r[0], r[1]] :;
};

const fixWinding = (geom: any) => {
  if (!geom) return geom;
  const fixPoly = (rings: number[][][]) => {
    const area = geoArea({ type: "Polygon", coordinates: rings } as any);
    if (area > 2 * Math.PI) return rings.map((r) => [...r].reverse());
    return rings;
  };
  if (geom.type === "Polygon") return { ...geom, coordinates: fixPoly(geom.coordinates) };
  if (geom.type === "MultiPolygon") return { ...geom, coordinates: geom.coordinates.map(fixPoly) };
  return geom;
};

export type Region = { name: string; subj: string; partof: string; d: string; centroid: [number, number] };
export type Geo = { landD: string; regions: Region[] };

const cache: Record<string, Promise<Geo>> = {};
const load = (basemap: string): Promise<Geo> => {
  if (!cache[basemap]) {
    cache[basemap] = (async () => {
      const [land, borders] = await Promise.all([
        fetch(staticFile("basemap/land.geojson")).then((r) => r.json()),
        fetch(staticFile(basemap)).then((r) => r.json()),
      ]);
      const landFeatures = (land.features ?? [land]).map((f: any) => ({ ...f, geometry: fixWinding(f.geometry) }));
      const landD = landFeatures.map((f: any) => pathGen(f) ?? "").join(" ");
      const regions: Region[] = (borders.features ?? [])
        .filter((f: any) => f.geometry)
        .map((f: any) => {
          const fixed = { ...f, geometry: fixWinding(f.geometry) };
          const c = geoCentroid(fixed);
          return {
            name: f.properties?.NAME ?? "",
            subj: f.properties?.SUBJECTO ?? "",
            partof: f.properties?.PARTOF ?? "",
            d: pathGen(fixed) ?? "",
            centroid: project(c as LonLat),
          };
        });
      return { landD, regions };
    })();
  }
  return cache[basemap];
};

export const useGeo = (basemap: string): Geo | null => {
  const [geo, setGeo] = useState<Geo | null>(null);
  const [handle] = useState(() => delayRender("Loading map data"));
  useEffect(() => {
    load(basemap)
      .then((g) => {
        setGeo(g);
        continueRender(handle);
      })
      .catch((e) => cancelRender(e));
  }, [basemap, handle]);
  return geo;
};

export type CamState = { cx: number; cy: number; z: number };
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export const camFor = (c: Camera): CamState => {
  const [x, y] = project(c.center);
  return { cx: x, cy: y, z: c.zoom };
};

export const cameraAt = (prev: Camera | undefined, cur: Camera, tInBeat: number, beatLen: number, frame: number): CamState => {
  const to = camFor(cur);
  const move = cur.move ?? 1.1;
  const driftAmt = cur.drift ?? 0.04;
  let s: CamState;
  if (!prev || tInBeat >= move) {
    s = { ...to };
  } else {
    const from = camFor(prev);
    const p = easeInOut(Math.min(1, Math.max(0, tInBeat / move)));
    const dist = Math.hypot(to.cx - from.cx, to.cy - from.cy) * Math.max(from.z, to.z);
    const arc = Math.min(0.55, dist / 2600);
    const lz = Math.log(from.z) + (Math.log(to.z) - Math.log(from.z)) * p - arc * Math.sin(Math.PI * p);
    s = { cx: from.cx + (to.cx - from.cx) * p, cy: from.cy + (to.cy - from.cy) * p, z: Math.exp(lz) };
  }
  const settle = prev ? move : 0;
  const rest = Math.max(0.001, beatLen - settle);
  const dp = Math.min(1, Math.max(0, (tInBeat - settle) / rest));
  s.z *= 1 + driftAmt * dp;
  if (cur.shake && tInBeat < 0.6) {
    const a = cur.shake * (1 - tInBeat / 0.6) * 6;
    s.cx += (Math.sin(frame * 2.3) * a) / s.z;
    s.cy += (Math.cos(frame * 3.1) * a) / s.z;
  }
  return s;
};

export const toScreen = (cam: CamState, p: [number, number]): [number, number] => [W / 2 + (p[0] - cam.cx) * cam.z, H * 0.46 + (p[1] - cam.cy) * cam.z];
export const geoToScreen = (cam: CamState, ll: LonLat) => toScreen(cam, project(ll));
export const camTransform = (cam: CamState) => `translate(${W / 2} ${H * 0.46}) scale(${cam.z}) translate(${-cam.cx} ${-cam.cy})`;'''

files["src/MapLayer.tsx"] = '''import React from "react";
import { interpolate } from "remotion";
import { camTransform, CamState, Geo, H, project, toScreen, W } from "./geo";
import type { Highlight } from "./types";
import { SERIF } from "./fonts";

const OCEAN = "#1E4E79";
const OCEAN_DEEP = "#0D253F";
const SHALLOW = "#38BDF8";
const LAND = "#C5B38A";
const BORDER = "#5A4A32";

type Props = { geo: Geo; cam: CamState; highlights: { h: Highlight; t: number }[] };

const regionMatches = (r: Geo["regions"][number], h: Highlight) => {
  const key = h.by ?? "NAME";
  const v = key === "SUBJECTO" ? r.subj : key === "PARTOF" ? r.partof : r.name;
  return h.match.some((m) => m.toLowerCase() === v.toLowerCase());
};

export const MapLayer: React.FC<Props> = ({ geo, cam, highlights }) => {
  const vx = cam.cx - W / 2 / cam.z;
  const vy = cam.cy - (H * 0.46) / cam.z;
  const vw = W / cam.z;
  const vh = H / cam.z;

  const lit = highlights.map(({ h, t }) => {
    const regs = geo.regions.filter((r) => regionMatches(r, h));
    const appear = interpolate(t, [0, 0.45], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    return { h, regs, appear };
  });

  return (
    <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <radialGradient id="ocean" cx="50%" cy="42%" r="75%">
          <stop offset="0%" stopColor="#266194" />
          <stop offset="65%" stopColor={OCEAN} />
          <stop offset="100%" stopColor={OCEAN_DEEP} />
        </radialGradient>
        <clipPath id="landClip" clipPathUnits="userSpaceOnUse">
          <path d={geo.landD} />
        </clipPath>
        <filter id="relief" filterUnits="userSpaceOnUse" x={vx} y={vy} width={vw} height={vh} colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency={0.18} numOctaves={5} seed={7} result="n" />
          <feDiffuseLighting in="n" surfaceScale={2.6 / Math.sqrt(cam.z)} lightingColor="#fff" diffuseConstant={1.1} result="light0">
            <feDistantLight azimuth={225} elevation={45} />
          </feDiffuseLighting>
          <feComponentTransfer in="light0" result="light">
            <feFuncR type="linear" slope={0.52} intercept={0.64} />
            <feFuncG type="linear" slope={0.52} intercept={0.64} />
            <feFuncB type="linear" slope={0.52} intercept={0.64} />
          </feComponentTransfer>
          <feComposite in="light" in2="SourceGraphic" operator="in" result="lightIn" />
          <feBlend in="SourceGraphic" in2="lightIn" mode="multiply" />
        </filter>
        <filter id="coast" x="-8%" y="-8%" width="116%" height="116%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceAlpha" stdDeviation={5} result="d" />
          <feGaussianBlur in="d" stdDeviation={14} result="db" />
          <feFlood floodColor={SHALLOW} floodOpacity={0.55} />
          <feComposite in2="db" operator="in" result="halo" />
          <feGaussianBlur in="SourceAlpha" stdDeviation={6} result="sb" />
          <feOffset in="sb" dx={5} dy={8} result="so" />
          <feFlood floodColor="#06121E" floodOpacity={0.65} />
          <feComposite in2="so" operator="in" result="shadow" />
          <feMerge>
            <feMergeNode in="halo" />
            <feMergeNode in="shadow" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <radialGradient id="vignette" cx="50%" cy="45%" r="72%">
          <stop offset="58%" stopColor="#091A2C" stopOpacity={0} />
          <stop offset="100%" stopColor="#091A2C" stopOpacity={0.48} />
        </radialGradient>
      </defs>

      <rect width={W} height={H} fill="url(#ocean)" />
      <g stroke="#7DD3FC" strokeOpacity={0.12} strokeWidth={1}>
        {[180, 360, 540, 720, 900].map((gx) => <line key={gx} x1={gx} y1={0} x2={gx} y2={H} />)}
        {[320, 640, 960, 1280, 1600].map((gy) => <line key={gy} x1={0} y1={gy} x2={W} y2={gy} />)}
      </g>

      <g filter="url(#coast)">
        <g transform={camTransform(cam)}>
          <path d={geo.landD} fill={LAND} filter="url(#relief)" />
        </g>
      </g>

      <g transform={camTransform(cam)}>
        <g clipPath="url(#landClip)">
          {lit.map(({ h, regs, appear }, i) => (
            <g key={i} opacity={appear} filter="url(#relief)">
              {regs.map((r, j) => <path key={j} d={r.d} fill={h.fill} />)}
            </g>
          ))}
        </g>
        <g fill="none" stroke={BORDER} strokeOpacity={0.5} strokeWidth={1.3} vectorEffect="non-scaling-stroke" clipPath="url(#landClip)">
          {geo.regions.map((r, i) => <path key={i} d={r.d} vectorEffect="non-scaling-stroke" />)}
        </g>
        <path d={geo.landD} fill="none" stroke="#2D2418" strokeWidth={2.2} vectorEffect="non-scaling-stroke" />
        {lit.map(({ h, regs, appear }, i) => (
          <g key={i} clipPath="url(#landClip)" opacity={appear}>
            {regs.map((r, j) => <path key={j} d={r.d} fill="none" stroke="#141414" strokeWidth={3.4} vectorEffect="non-scaling-stroke" />)}
          </g>
        ))}
      </g>

      <rect width={W} height={H} fill="url(#vignette)" pointerEvents="none" />
    </svg>
  );
};

export const MapLabels: React.FC<Props> = ({ geo, cam, highlights }) => {
  const lit = highlights.map(({ h, t }) => {
    const regs = geo.regions.filter((r) => regionMatches(r, h));

