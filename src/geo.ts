import { geoArea, geoCentroid, geoMercator, geoPath } from "d3-geo";
import { useEffect, useState } from "react";
import { cancelRender, continueRender, delayRender, staticFile } from "remotion";
import type { Camera, LonLat } from "./types";
export const W = 1080, H = 1920;
export const projection = geoMercator().scale(W / (2 * Math.PI)).translate([0, 0]).precision(0.2);
const pathGen = geoPath(projection);
export const project = (p: LonLat): [number, number] => { const r = projection(p); return r ? [r[0], r[1]] : [0, 0]; };
const fixWinding = (geom: any) => {
  if (!geom) return geom;
  const fixPoly = (rings: number[][][]) => geoArea({ type: "Polygon", coordinates: rings } as any) > 2 * Math.PI ? rings.map((r) => [...r].reverse()) : rings;
  if (geom.type === "Polygon") return { ...geom, coordinates: fixPoly(geom.coordinates) };
  if (geom.type === "MultiPolygon") return { ...geom, coordinates: geom.coordinates.map(fixPoly) };
  return geom;
};
export type Region = { name: string; subj: string; partof: string; d: string; centroid: [number, number] };
export type Geo = { landD: string; regions: Region[] };
const cache: Record<string, Promise<Geo>> = {};
const load = (basemap: string): Promise<Geo> => cache[basemap] ??= (async () => {
  const [land, borders] = await Promise.all([fetch(staticFile("basemap/land.geojson")).then((r) => r.json()), fetch(staticFile(basemap)).then((r) => r.json())]);
  const landD = (land.features ?? [land]).map((f: any) => pathGen({ ...f, geometry: fixWinding(f.geometry) }) ?? "").join(" ");
  const regions: Region[] = (borders.features ?? []).filter((f: any) => f.geometry).map((f: any) => {
    const fixed = { ...f, geometry: fixWinding(f.geometry) };
    return { name: f.properties?.NAME ?? "", subj: f.properties?.SUBJECTO ?? "", partof: f.properties?.PARTOF ?? "", d: pathGen(fixed) ?? "", centroid: project(geoCentroid(fixed) as LonLat) };
  });
  return { landD, regions };
})();
export const useGeo = (basemap: string): Geo | null => {
  const [geo, setGeo] = useState<Geo | null>(null);
  const [handle] = useState(() => delayRender("Loading map"));
  useEffect(() => { load(basemap).then((g) => { setGeo(g); continueRender(handle); }).catch((e) => cancelRender(e)); }, [basemap, handle]);
  return geo;
};
export type CamState = { cx: number; cy: number; z: number };
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const camFor = (c: Camera): CamState => { const [x, y] = project(c.center); return { cx: x, cy: y, z: c.zoom }; };
export const cameraAt = (prev: Camera | undefined, cur: Camera, tIn: number, len: number, frame: number): CamState => {
  const to = camFor(cur), move = cur.move ?? 1.1, drift = cur.drift ?? 0.04;
  let s: CamState = { ...to };
  if (prev && tIn < move) {
    const from = camFor(prev), p = easeInOut(Math.max(0, Math.min(1, tIn / move)));
    const arc = Math.min(0.55, (Math.hypot(to.cx - from.cx, to.cy - from.cy) * Math.max(from.z, to.z)) / 2600);
    s = { cx: from.cx + (to.cx - from.cx) * p, cy: from.cy + (to.cy - from.cy) * p, z: Math.exp(Math.log(from.z) + (Math.log(to.z) - Math.log(from.z)) * p - arc * Math.sin(Math.PI * p)) };
  }
  s.z *= 1 + drift * Math.max(0, Math.min(1, (tIn - (prev ? move : 0)) / Math.max(0.001, len - (prev ? move : 0))));
  if (cur.shake && tIn < 0.6) { const a = cur.shake * (1 - tIn / 0.6) * 6; s.cx += (Math.sin(frame * 2.3) * a) / s.z; s.cy += (Math.cos(frame * 3.1) * a) / s.z; }
  return s;
};
export const toScreen = (cam: CamState, p: [number, number]): [number, number] => [W / 2 + (p[0] - cam.cx) * cam.z, H * 0.46 + (p[1] - cam.cy) * cam.z];
export const geoToScreen = (cam: CamState, ll: LonLat) => toScreen(cam, project(ll));
export const camTransform = (cam: CamState) => `translate(${W / 2} ${H * 0.46}) scale(${cam.z}) translate(${-cam.cx} ${-cam.cy})`;