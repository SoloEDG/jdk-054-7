import type { Brush, ViewLayer } from "../../../shared/types";

export type Tool = Brush | "ridge";

const TOOLS: { id: Tool; label: string; hint: string }[] = [
  { id: "raise", label: "抬高基底", hint: "改不可蚀基岩，背风区立即重算" },
  { id: "lower", label: "削低基底", hint: "挖出低洼与缺口" },
  { id: "addSand", label: "铺沙", hint: "增加可耗表层沙，带物源标签" },
  { id: "removeSand", label: "抽沙", hint: "移除可蚀表层沙" },
  { id: "ridge", label: "圈脊线", hint: "拖动圈选区域跟踪迁移与收支" },
];

const LAYERS: { id: ViewLayer; label: string }[] = [
  { id: "terrain", label: "地形" },
  { id: "sand", label: "表层沙" },
  { id: "air", label: "空中沙" },
  { id: "wind", label: "风场/背风" },
  { id: "source", label: "物源溯源" },
];

type Props = {
  tool: Tool;
  setTool: (t: Tool) => void;
  radius: number;
  setRadius: (r: number) => void;
  layer: ViewLayer;
  setLayer: (l: ViewLayer) => void;
  showHops: boolean;
  setShowHops: (v: boolean) => void;
  onGapPreset: () => void;
  onFlatPreset: () => void;
  running: boolean;
  stepIndex: number;
};

export function ToolPanel({
  tool,
  setTool,
  radius,
  setRadius,
  layer,
  setLayer,
  showHops,
  setShowHops,
  onGapPreset,
  onFlatPreset,
  running,
  stepIndex,
}: Props) {
  return (
    <section className="panel">
      <h2>沙盘工具</h2>
      <div className="tool-grid">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            className={tool === t.id ? "active" : ""}
            title={t.hint}
            onClick={() => setTool(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tool !== "ridge" && (
        <label className="control-row">
          <span>笔刷半径</span>
          <input
            type="range"
            min={1}
            max={12}
            step={1}
            value={radius}
            onChange={(e) => setRadius(+e.target.value)}
          />
          <strong>{radius}</strong>
        </label>
      )}
      <p className="hint">{TOOLS.find((t) => t.id === tool)?.hint}</p>
      {running || stepIndex > 0 ? (
        <p className="hint warn-text">塑形请先回到第 0 步并暂停，保证回放初始沙量一致。</p>
      ) : null}
      <h2>视图图层</h2>
      <div className="tool-grid">
        {LAYERS.map((l) => (
          <button
            key={l.id}
            className={layer === l.id ? "active" : ""}
            onClick={() => setLayer(l.id)}
          >
            {l.label}
          </button>
        ))}
      </div>
      <label className="check-row">
        <input type="checkbox" checked={showHops} onChange={(e) => setShowHops(e.target.checked)} />
        显示跃移颗粒
      </label>
      <h2>初始地形</h2>
      <div className="segmented">
        <button onClick={onGapPreset}>窄缺口沙脊</button>
        <button onClick={onFlatPreset}>平坦干沙床</button>
      </div>
    </section>
  );
}
