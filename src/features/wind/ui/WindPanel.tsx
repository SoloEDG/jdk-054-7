import type { WindConfig } from "../../../shared/types";

type Props = {
  config: WindConfig;
  disabled: boolean;
  onChange: (next: WindConfig) => void;
};

function NumberRow({
  label,
  value,
  min,
  max,
  step,
  suffix,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  onChange: (v: number) => void;
  disabled: boolean;
}) {
  return (
    <label className="control-row">
      <span>
        {label}
        {suffix ? <em>{suffix}</em> : null}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(+e.target.value)}
      />
      <strong>{value.toFixed(2)}</strong>
    </label>
  );
}

export function WindPanel({ config, disabled, onChange }: Props) {
  const set = (patch: Partial<WindConfig>) => onChange({ ...config, ...patch });
  return (
    <section className="panel">
      <h2>风况</h2>
      <div className="segmented">
        <button
          className={config.mode === "steady" ? "active" : ""}
          onClick={() => set({ mode: "steady" })}
        >
          始终同向
        </button>
        <button
          className={config.mode === "alternate" ? "active" : ""}
          onClick={() => set({ mode: "alternate" })}
        >
          轮流反向
        </button>
      </div>
      <NumberRow
        label="基准风速"
        value={config.strength}
        min={0.4}
        max={1.8}
        step={0.05}
        disabled={disabled}
        onChange={(v) => set({ strength: v })}
      />
      <NumberRow
        label="起沙阈值"
        value={config.threshold}
        min={0.2}
        max={1.2}
        step={0.02}
        disabled={disabled}
        onChange={(v) => set({ threshold: v })}
      />
      <NumberRow
        label="上风来沙"
        value={config.inflow}
        min={0}
        max={0.08}
        step={0.002}
        suffix="每格每步"
        disabled={disabled}
        onChange={(v) => set({ inflow: v })}
      />
      {config.mode === "alternate" && (
        <NumberRow
          label="换向周期"
          value={config.period}
          min={4}
          max={40}
          step={2}
          suffix="步"
          disabled={disabled}
          onChange={(v) => set({ period: v })}
        />
      )}
      <div className="control-row">
        <span>主风向</span>
        <div className="segmented">
          <button
            className={config.direction === 1 ? "active" : ""}
            onClick={() => set({ direction: 1 })}
          >
            向东 →
          </button>
          <button
            className={config.direction === -1 ? "active" : ""}
            onClick={() => set({ direction: -1 })}
          >
            ← 向西
          </button>
        </div>
      </div>
      <p className="hint">
        轮流反向时，每个半周期反转一次风向；两个方向风量相同，可与“始终同向”对照脊线终位。
      </p>
    </section>
  );
}
