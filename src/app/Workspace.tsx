import { useState } from "react";
import type { Brush, ViewLayer } from "../shared/types";
import { useDuneExperiment } from "../features/wind/model/useDuneExperiment";
import { DuneCanvas } from "../features/wind/ui/DuneCanvas";
import { WindPanel } from "../features/wind/ui/WindPanel";
import { BudgetPanel } from "../features/wind/ui/BudgetPanel";
import { ReplayPanel } from "../features/wind/ui/ReplayPanel";
import { ToolPanel, type Tool } from "../features/wind/ui/ToolPanel";
import { massTotal } from "../shared/mass";
import { crestLine } from "../features/wind/model/engine";

export function Workspace() {
  const experiment = useDuneExperiment(64);
  const [tool, setTool] = useState<Tool>("raise");
  const [radius, setRadius] = useState(5);
  const [layer, setLayer] = useState<ViewLayer>("terrain");
  const [showHops, setShowHops] = useState(true);
  const { state, compareState } = experiment;
  const sculptTool: Brush = tool === "ridge" ? "raise" : tool;
  const compareCrest = compareState && experiment.region ? crestLine(compareState, experiment.region) : [];

  return (
    <div className="dune-app">
      <header>
        <div>
          <span className="eyebrow">AEOLIAN LAB</span>
          <h1>
            干沙风成沙丘 <span>跃移 · 滑塌 · 收支实验沙盘</span>
          </h1>
        </div>
        <div className="header-stat">
          <div>
            <span>步 / 时刻</span>
            <strong>
              {state.step} · {state.time.toFixed(1)} h
            </strong>
          </div>
          <div>
            <span>当前风向</span>
            <strong>{state.windDir.some((d) => d < 0) ? "← 向西" : "向东 →"}</strong>
          </div>
          <div>
            <span>台账误差</span>
            <strong className={experiment.labelError < 1e-3 ? "ok" : "warn"}>
              {experiment.labelError.toExponential(1)}
            </strong>
          </div>
        </div>
      </header>

      <main className="dune-layout">
        <aside className="left">
          <ToolPanel
            tool={tool}
            setTool={setTool}
            radius={radius}
            setRadius={setRadius}
            layer={layer}
            setLayer={setLayer}
            showHops={showHops}
            setShowHops={setShowHops}
            onGapPreset={experiment.loadGap}
            onFlatPreset={experiment.loadFlat}
            running={experiment.running}
            stepIndex={experiment.cursor}
          />
          <WindPanel
            config={state.config}
            disabled={experiment.running || experiment.cursor !== experiment.frames.length - 1}
            onChange={(next) => experiment.updateConfig(next)}
          />
        </aside>

        <div className="stage-column">
          <div className={compareState ? "canvas-pair compare" : "canvas-pair"}>
            <figure>
              <DuneCanvas
                state={state}
                layer={layer}
                tool={tool}
                brushRadius={radius}
                region={experiment.region}
                crest={experiment.crest}
                showHops={showHops}
                onSculpt={(x, y) => experiment.paint(x, y, radius, sculptTool)}
                onRegion={experiment.chooseRegion}
              />
              <figcaption>
                主实验 · {state.config.mode === "steady" ? "始终同向" : "轮流反向"} · 初始沙量{" "}
                {experiment.initialSand.toFixed(2)}
              </figcaption>
            </figure>
            {compareState && (
              <figure>
                <DuneCanvas
                  state={compareState}
                  layer={layer}
                  tool="ridge"
                  brushRadius={radius}
                  region={experiment.region}
                  crest={compareCrest}
                  showHops={showHops}
                  onSculpt={() => undefined}
                  onRegion={() => undefined}
                />
                <figcaption>
                  对照实验 · {compareState.config.mode === "steady" ? "始终同向" : "轮流反向"} ·
                  初始沙量 {massTotal(experiment.saved!.initial.sand).toFixed(2)}
                </figcaption>
              </figure>
            )}
          </div>
          <ReplayPanel
            cursor={experiment.cursor}
            frameCount={experiment.frames.length}
            running={experiment.running}
            budgets={experiment.budgets}
            onSeek={experiment.seek}
            onToggle={experiment.toggle}
            onStep={experiment.step}
            onReset={experiment.reset}
            onSave={experiment.saveSnapshot}
            onCompare={experiment.toggleCompare}
            hasSaved={!!experiment.saved}
          />
        </div>

        <aside className="right">
          <BudgetPanel
            state={state}
            latest={experiment.latest}
            initialSand={experiment.initialSand}
            residual={experiment.residual}
            region={experiment.region}
            crest={experiment.crest}
            regionStartSand={experiment.regionStartSand}
          />
          <section className="panel legend">
            <h2>图例与机理</h2>
            <ul>
              <li><i className="swatch s-sand" />可耗表层沙（吹净即停供）</li>
              <li><i className="swatch s-air" />空中跃移沙（可越脊、可出界）</li>
              <li><i className="swatch s-wake" />背风弱风区（庇护系数低）</li>
              <li><i className="swatch s-gap" />窄缺口穿堂加速带</li>
              <li><i className="swatch s-ridge" />圈定的脊线跟踪区域</li>
            </ul>
            <p className="hint">
              休止角 34°：相邻坡差超限时仅表层沙向下坡滑塌，基岩不动；
              滑塌、跃移、外流全程逐格守恒，物源视图中的颜色即真实来料台账。
            </p>
          </section>
        </aside>
      </main>
    </div>
  );
}
