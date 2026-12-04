import { LABEL_COUNT, type Field, type MassField } from "./types";

export function createMass(n: number): MassField {
  return { total: new Float32Array(n), tracer: new Float32Array(n * LABEL_COUNT) };
}

export function cloneMass(field: MassField): MassField {
  return { total: new Float32Array(field.total), tracer: new Float32Array(field.tracer) };
}

export function massTotal(field: MassField): number {
  let sum = 0;
  for (let i = 0; i < field.total.length; i++) sum += field.total[i];
  return sum;
}

/** 按给定物源标签向格内添加质量，台账同步登记。 */
export function addMass(field: MassField, i: number, amount: number, label: number) {
  if (amount <= 0) return;
  field.total[i] += amount;
  field.tracer[i * LABEL_COUNT + label] += amount;
}

/**
 * 按格内现有物源构成，从格 i 取出 amount 质量（不超过存量）。
 * 返回实际取出量；各物源台账按比例同步扣减，保证标签比例不失真。
 * 取到接近耗尽时整体清零，避免留下无总量对应的“幽灵标签”。
 */
export function withdrawMass(field: MassField, i: number, amount: number): number {
  const have = field.total[i];
  if (have <= 0 || amount <= 0) return 0;
  const take = Math.min(have, amount);
  const base = i * LABEL_COUNT;
  if (take >= have - 1e-8) {
    field.total[i] = 0;
    field.tracer.fill(0, base, base + LABEL_COUNT);
    return have;
  }
  const ratio = take / have;
  field.total[i] = have - take;
  for (let k = 0; k < LABEL_COUNT; k++) {
    field.tracer[base + k] *= 1 - ratio;
  }
  return take;
}

/**
 * 整格质量转移（用于跃移：把空中格 i 的全部质量按台账搬到目标）。
 * 若目标出界，调用方负责把它计入外流；这里只处理界内目标。
 */
export function transferWhole(from: MassField, i: number, to: MassField, j: number): number {
  const amount = from.total[i];
  if (amount <= 0) return 0;
  const baseFrom = i * LABEL_COUNT;
  const baseTo = j * LABEL_COUNT;
  to.total[j] += amount;
  for (let k = 0; k < LABEL_COUNT; k++) {
    const part = from.tracer[baseFrom + k];
    to.tracer[baseTo + k] += part;
    from.tracer[baseFrom + k] = 0;
  }
  from.total[i] = 0;
  return amount;
}

/** 按台账把指定量从一个质量场搬到另一个场（用于沉积、滑塌的部分搬运）。 */
export function transferPart(
  from: MassField,
  i: number,
  to: MassField,
  j: number,
  amount: number,
): number {
  if (amount <= 0 || from.total[i] <= 0) return 0;
  const baseFrom = i * LABEL_COUNT;
  const before = new Float32Array(LABEL_COUNT);
  for (let k = 0; k < LABEL_COUNT; k++) before[k] = from.tracer[baseFrom + k];
  const moved = withdrawMass(from, i, amount);
  if (moved <= 0) return 0;
  const baseTo = j * LABEL_COUNT;
  to.total[j] += moved;
  for (let k = 0; k < LABEL_COUNT; k++) {
    to.tracer[baseTo + k] += before[k] - from.tracer[baseFrom + k];
  }
  return moved;
}

export function sumField(field: Field): number {
  let sum = 0;
  for (let i = 0; i < field.length; i++) sum += field[i];
  return sum;
}

export function cloneField(field: Field): Field {
  return new Float32Array(field);
}

/** 复制状态（含类型化数组），回放帧与“保留对照”都依赖深拷贝。 */
export function cloneState<T>(value: T): T {
  return structuredClone(value);
}
