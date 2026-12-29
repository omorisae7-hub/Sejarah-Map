import React from "react";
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
        ...(story.aspect === "16:9" ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 }),
        fps: story.fps ?? 30,
        durationInFrames: Math.ceil(story.durationSec * (story.fps ?? 30)),
      };
    }}
  />
);