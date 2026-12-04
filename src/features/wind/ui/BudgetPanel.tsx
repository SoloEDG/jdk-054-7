import type { DuneState, RidgeRegion, StepBudget } from "../../../shared/types";
import { crestSummary, regionMask, regionSand } from "../model/engine";
import type { CrestPoint } from "../../../shared/types";

type Props = {
  state: DuneState;
  latest: StepBudget;
  initialSand: number;
  residual: number;
  region?: RidgeRegion;
  crest: CrestPoint[];
  regionStartSand: number;
};

function Row({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="budget-row">
      <dt>{label}</dt>
      <dd className={tone ?? ""}>{value}</dd>
    </div>
  );
}

export function BudgetPanel({
  state,
  latest,
  initialSand,
  residual,
  region,
  crest,
  regionStartSand,
}: Props) {
  const surface = state.sand.total.reduce((s, v) => s + v, 0);
  const airborne = state.air.total.reduce((s, v) => s + v, 0);
  const summary = crestSummary(crest);
  const regionNow = region ? regionSand(state, regionMask(state.size, region)) : 0;

  return (
    <section className="panel">
      <h2>
        收支台账 <span>第 {state.step} 步</span>
      </h2>
      <dl className="budget">
        <Row label="本步跃移起飞" value={latest.entrained.toFixed(3)} />
        <Row label="本步跃移落沙" value={latest.deposited.toFixed(3)} />
        <Row label="本步背风滑塌" value={latest.avalanched.toFixed(3)} />
        <Row label="本步上风来沙" value={latest.inflow.toFixed(3)} tone="in" />
        <Row label="本步外流沙量" value={latest.outflow.toFixed(3)} tone="out" />
        {region && (
          <Row
            label="区域净输入"
            value={(latest.regionNet ?? 0).toFixed(3)}
            tone={(latest.regionNet ?? 0) >= 0 ? "in" : "out"}
          />
        )}
      </dl>
      <dl className="budget cumulative">
        <Row label="场内表层沙" value={surface.toFixed(2)} />
        <Row label="空中尚未落地" value={airborne.toFixed(3)} />
        <Row label="累计入流" value={state.inTotal.toFixed(2)} tone="in" />
        <Row label="累计外流" value={state.outTotal.toFixed(2)} tone="out" />
        <Row
          label="守恒残差"
          value={residual.toExponential(1)}
          tone={Math.abs(residual) < 1e-3 ? "ok" : "warn"}
        />
        <Row label="初始沙量" value={initialSand.toFixed(2)} />
      </dl>
      {region && (
        <div className="region-stat">
          <h3>圈定脊线</h3>
          <dl className="budget">
            <Row label="脊线平均 x" value={Number.isNaN(summary.x) ? "—" : summary.x.toFixed(2)} />
            <Row label="脊线平均高程" value={Number.isNaN(summary.h) ? "—" : summary.h.toFixed(2)} />
            <Row label="区域现存沙" value={regionNow.toFixed(2)} />
            <Row
              label="较圈定时增减"
              value={(regionNow - regionStartSand).toFixed(2)}
              tone={regionNow - regionStartSand >= 0 ? "in" : "out"}
            />
          </dl>
        </div>
      )}
    </section>
  );
}
