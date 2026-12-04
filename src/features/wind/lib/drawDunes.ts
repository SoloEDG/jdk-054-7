import { LABEL_COUNT, type DuneState, type RidgeRegion, type ViewLayer } from "../../../shared/types";

const LAYER_COLORS: [number, number, number][] = [
  [214, 160, 92], // 上游物源：浅金
  [196, 113, 58], // 中场物源：橙褐
  [150, 84, 45], // 下游物源：深棕
  [72, 138, 196], // 界外流入：蓝
];

function mix(a: [number, number, number], b: [number, number, number], t: number) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export type DrawOptions = {
  layer: ViewLayer;
  region?: RidgeRegion;
  crest?: { x: number; y: number; h: number }[];
  showHops: boolean;
};

/**
 * 沙盘主渲染。cell 取偶数像素保证格线整齐；所有颜色均由真实状态量驱动，
 * 物源视图直接画 tracer 台账，看到的每堆沙都能对应到来料标签。
 */
export function drawDunes(
  canvas: HTMLCanvasElement,
  state: DuneState,
  options: DrawOptions,
): void {
  const { size } = state;
  const cell = Math.max(5, Math.floor(560 / size));
  canvas.width = size * cell;
  canvas.height = size * cell;
  const ctx = canvas.getContext("2d")!;
  const { bed, sand, air, windSpeed, shelter, hops } = state;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const h = bed[i] + sand.total[i];
      const east = (x < size - 1 ? bed[i + 1] + sand.total[i + 1] : h);
      const south = (y < size - 1 ? bed[i + size] + sand.total[i + size] : h);
      const shade = Math.max(0.55, Math.min(1.35, 1 + (h - east) * 0.55 + (h - south) * 0.4));
      let rgb: number[];

      if (options.layer === "source") {
        // 按物源台账加权混色，颜色权重即真实来料构成。
        let r = 232;
        let g = 219;
        let b = 189;
        let weight = 0;
        const base = i * LABEL_COUNT;
        for (let k = 0; k < LABEL_COUNT; k++) {
          const w = sand.tracer[base + k] + air.tracer[base + k];
          if (w <= 0) continue;
          r += (LAYER_COLORS[k][0] - r) * Math.min(1, w / 1.2);
          g += (LAYER_COLORS[k][1] - g) * Math.min(1, w / 1.2);
          b += (LAYER_COLORS[k][2] - b) * Math.min(1, w / 1.2);
          weight += w;
        }
        rgb = mix([r, g, b], [90, 74, 58], Math.min(0.55, weight * 0.08));
      } else if (options.layer === "sand") {
        const t = Math.min(1, sand.total[i] / 2.2);
        rgb = mix([226, 214, 184], [202, 138, 74], t);
      } else if (options.layer === "air") {
        const t = Math.min(1, air.total[i] / 0.6);
        rgb = mix([232, 226, 205], [64, 128, 196], t);
      } else if (options.layer === "wind") {
        const t = Math.min(1, windSpeed[i] / 1.6);
        const calm = [40, 64, 96];
        const windy = [240, 244, 230];
        rgb = mix(calm as [number, number, number], windy as [number, number, number], t);
        if (shelter[i] < 0.75) rgb = mix(rgb as [number, number, number], [120, 70, 140], (0.75 - shelter[i]) * 1.4);
      } else {
        const t = Math.min(1, h / 4.5);
        rgb = mix([214, 202, 168], [176, 128, 78], t);
        if (sand.total[i] > 0.02) rgb = mix(rgb as [number, number, number], [224, 176, 108], Math.min(0.5, sand.total[i]));
      }

      ctx.fillStyle = `rgb(${rgb.map((v) => Math.round(v * shade)).join(",")})`;
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }

  // 风场视图叠加风向箭头。
  if (options.layer === "wind") {
    ctx.strokeStyle = "rgba(20,30,45,.55)";
    ctx.lineWidth = 1;
    for (let y = 2; y < size; y += 4) {
      for (let x = 2; x < size; x += 4) {
        const i = y * size + x;
        const dir = state.windDir[i] || 1;
        const cx = x * cell + cell / 2;
        const cy = y * cell + cell / 2;
        const len = cell * 1.4;
        ctx.beginPath();
        ctx.moveTo(cx - (dir * len) / 2, cy);
        ctx.lineTo(cx + (dir * len) / 2, cy);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx + (dir * len) / 2, cy);
        ctx.lineTo(cx + (dir * len) / 2 - dir * 3, cy - 2.5);
        ctx.moveTo(cx + (dir * len) / 2, cy);
        ctx.lineTo(cx + (dir * len) / 2 - dir * 3, cy + 2.5);
        ctx.stroke();
      }
    }
  }

  // 跃移颗粒：沿起跳到落点的抛物线绘制，progress 由外层动画推进。
  if (options.showHops && hops.length > 0) {
    for (const hop of hops) {
      const px = (hop.x0 + (hop.x1 - hop.x0) * hop.progress) * cell + cell / 2;
      const pyLine = (hop.y0 + (hop.y1 - hop.y0) * hop.progress) * cell + cell / 2;
      const arc = -cell * 2.2 * Math.sin(Math.PI * Math.min(1, hop.progress));
      const radius = Math.max(1.2, Math.min(3.4, 1 + hop.load * 6));
      ctx.fillStyle = "rgba(60,42,22,.72)";
      ctx.beginPath();
      ctx.arc(px, pyLine + arc, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 圈定的脊线跟踪区域与当前脊线。
  if (options.region) {
    const r = options.region;
    ctx.strokeStyle = "rgba(220,72,58,.95)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(r.x0 * cell, r.y0 * cell, (r.x1 - r.x0 + 1) * cell, (r.y1 - r.y0 + 1) * cell);
    ctx.setLineDash([]);
    if (options.crest && options.crest.length > 1) {
      ctx.strokeStyle = "rgba(220,72,58,.95)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      options.crest.forEach((p, k) => {
        const px = p.x * cell + cell / 2;
        const py = p.y * cell + cell / 2;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }
  }
}
