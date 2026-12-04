import { useEffect, useRef, useState } from "react";
import type { Brush, DuneState, RidgeRegion, ViewLayer } from "../../../shared/types";
import { drawDunes } from "../lib/drawDunes";
import type { CrestPoint } from "../../../shared/types";

type Props = {
  state: DuneState;
  layer: ViewLayer;
  tool: Brush | "ridge";
  brushRadius: number;
  region?: RidgeRegion;
  crest?: CrestPoint[];
  showHops: boolean;
  onSculpt: (gx: number, gy: number) => void;
  onRegion: (region: RidgeRegion) => void;
};

export function DuneCanvas({
  state,
  layer,
  tool,
  brushRadius,
  region,
  crest,
  showHops,
  onSculpt,
  onRegion,
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x0: number; y0: number } | null>(null);
  const [, force] = useState(0);
  const animRef = useRef<number>(0);

  // 跃移颗粒的抛物线动画：只改渲染进度，不碰物理状态。
  useEffect(() => {
    let mounted = true;
    const tick = () => {
      if (!mounted) return;
      for (const hop of state.hops) hop.progress = Math.min(1, hop.progress + 0.12);
      force((n) => n + 1);
      animRef.current = requestAnimationFrame(tick);
    };
    animRef.current = requestAnimationFrame(tick);
    return () => {
      mounted = false;
      cancelAnimationFrame(animRef.current);
    };
  }, [state]);

  useEffect(() => {
    drawDunes(ref.current!, state, { layer, region, crest, showHops });
  }, [state, layer, region, crest, showHops]);

  function toGrid(event: React.PointerEvent<HTMLCanvasElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * state.size,
      y: ((event.clientY - box.top) / box.height) * state.size,
    };
  }

  return (
    <canvas
      ref={ref}
      className={tool === "ridge" ? "selecting" : "paintable"}
      aria-label="风成沙丘沙盘"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        const p = toGrid(event);
        if (tool === "ridge") {
          drag.current = { x0: p.x, y0: p.y };
        } else {
          onSculpt(p.x, p.y);
        }
      }}
      onPointerMove={(event) => {
        if (!event.buttons) return;
        const p = toGrid(event);
        if (tool === "ridge" && drag.current) {
          const d = drag.current;
          onRegion({
            x0: Math.max(0, Math.min(state.size - 1, Math.floor(Math.min(d.x0, p.x)))),
            y0: Math.max(0, Math.min(state.size - 1, Math.floor(Math.min(d.y0, p.y)))),
            x1: Math.max(0, Math.min(state.size - 1, Math.floor(Math.max(d.x0, p.x)))),
            y1: Math.max(0, Math.min(state.size - 1, Math.floor(Math.max(d.y0, p.y)))),
          });
        } else if (tool !== "ridge") {
          onSculpt(p.x, p.y);
        }
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      title={tool === "ridge" ? "拖动画出要跟踪的脊线区域" : `塑形半径 ${brushRadius} 格`}
    />
  );
}
