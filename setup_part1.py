import os

files = {}

files["tsconfig.json"] = '''{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "noEmit": true
  },
  "include": ["src"]
}'''

files["src/index.ts"] = '''import { registerRoot } from "remotion";
import { Root } from "./Root";
registerRoot(Root);'''

files["src/Root.tsx"] = '''import React from "react";
import { Composition, staticFile } from "remotion";
import { loadFonts } from "./fonts";
import { MapVideo } from "./Video";
import type { Story } from "./types";

loadFonts();

export const Root: React.FC = () => (
  <Composition
    id="MapShort"
    component={MapVideo as any}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={300}
    defaultProps={{ story: null as unknown as Story }}
    calculateMetadata={async ({ props }) => {
      const story: Story = (props as any).story ?? (await fetch(staticFile("story.json")).then((r) => r.json()));
      return {
        props: { story },
        fps: story.fps ?? 30,
        durationInFrames: Math.ceil(story.durationSec * (story.fps ?? 30)),
      };
    }}
  />
);'''

files["src/fonts.ts"] = '''import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";
export const SERIF = "MapSerif, Gelasio, Georgia, serif";
export const DISPLAY = "MapDisplay, Anton, Impact, sans-serif";
export const loadFonts = () =>
  Promise.all([
    loadFont({ family: "MapSerif", url: staticFile("fonts/Gelasio.ttf"), weight: "100 900" }),
    loadFont({ family: "MapDisplay", url: staticFile("fonts/Anton.ttf") }),
  ]);'''

files["src/types.ts"] = '''export type LonLat = [number, number];
export type Highlight = {
  match: string[];
  by?: "NAME" | "SUBJECTO" | "PARTOF";
  fill: string;
  label?: string;
  labelAt?: LonLat;
  labelSize?: number;
  flag?: string;
  t?: number;
  pulse?: boolean;
};
export type Route = {
  from: LonLat;
  to: LonLat;
  via?: LonLat;
  kind: "attack" | "ship" | "trade" | "march" | "line";
  color?: string;
  t0?: number;
  t1?: number;
  label?: string;
  sailFlag?: string;
  count?: number;
  roundelFlag?: string;
  roundelSize?: number;
  roundelCount?: number;
};
export type Pin = {
  at: LonLat;
  label?: string;
  t?: number;
  size?: number;
  labelSide?: "left" | "right" | "top" | "bottom";
};
export type Camera = { center: LonLat; zoom: number; move?: number; drift?: number; shake?: number };
export type Beat = {
  start: number;
  end: number;
  mode?: "map" | "card";
  camera?: Camera;
  highlights?: Highlight[];
  routes?: Route[];
  pins?: Pin[];
  year?: string;
  title?: string;
  subtitle?: string;
  callout?: { text: string; at?: LonLat; x?: number; y?: number; t?: number };
  clearHighlights?: boolean | string[];
  note?: string;
};
export type Word = { w: string; start: number; end: number };
export type Sfx = { t: number; file: string; gain?: number };
export type Story = {
  title: string;
  fps: number;
  durationSec: number;
  voice?: string;
  voiceGain?: number;
  music?: string;
  musicGain?: number;
  basemap: string;
  reliefImage?: string;
  beats: Beat[];
  words?: Word[];
  sfx?: Sfx[];
  showCaptions?: boolean;
};'''

for path, content in files.items():
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w") as f:
        f.write(content)
print("Part 1 selesai:", len(files), "file dibuat.")
