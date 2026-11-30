export function completionPercent(ratios: number[]) {
  return ratios.length ? Math.round(100 * ratios.reduce((total, ratio) => total + Math.min(1, ratio), 0) / ratios.length) : 0
}
