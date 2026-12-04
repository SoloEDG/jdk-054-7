import type { StepBudget } from "../../../shared/types";

type Props = {
  cursor: number;
  frameCount: number;
  running: boolean;
  budgets: StepBudget[];
  onSeek: (i: number) => void;
  onToggle: () => void;
  onStep: () => void;
  onReset: () => void;
  onSave: () => void;
  onCompare: () => void;
  hasSaved: boolean;
};

function download(name: string, text: string) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReplayPanel({
  cursor,
  frameCount,
  running,
  budgets,
  onSeek,
  onToggle,
  onStep,
  onReset,
  onSave,
  onCompare,
  hasSaved,
}: Props) {
  return (
    <section className="panel replay">
      <h2>
        过程回放 <span>{frameCount} 个时刻</span>
      </h2>
      <input
        aria-label="回放时刻"
        type="range"
        min={0}
        max={frameCount - 1}
        value={cursor}
        onChange={(e) => onSeek(+e.target.value)}
      />
      <div className="button-row">
        <button onClick={onStep} disabled={running || cursor !== frameCount - 1}>
          推进一步
        </button>
        <button className="primary" onClick={onToggle} disabled={cursor !== frameCount - 1}>
          {running ? "暂停" : "开始吹风"}
        </button>
        <button onClick={onReset}>同初始重来</button>
      </div>
      <div className="button-row">
        <button onClick={onSave}>保留为对照</button>
        <button disabled={!hasSaved} onClick={onCompare}>
          双盘对照
        </button>
        <button
          disabled={budgets.length === 0}
          onClick={() =>
            download(
              "dune-budget.csv",
              [
                "step,entrained,deposited,avalanched,inflow,outflow,regionNet",
                ...budgets.map((b) =>
                  [b.step, b.entrained, b.deposited, b.avalanched, b.inflow, b.outflow, b.regionNet ?? 0].join(","),
                ),
              ].join("\n"),
            )
          }
        >
          导出收支 CSV
        </button>
      </div>
    </section>
  );
}