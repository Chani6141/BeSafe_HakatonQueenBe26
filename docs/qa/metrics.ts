export function metrics(harm: number, safe: number, tp: number, fp: number) {
  const fn = harm - tp;
  const tn = safe - fp;
  return {
    tp, fp, fn, tn,
    precision: tp + fp ? tp / (tp + fp) : null,
    recall: harm ? tp / harm : null,
  };
}

// Compare integer counts before rounding percentages for display.
export function meetsTarget(group: 'HARM' | 'SAFE', flagged: number, total: number) {
  return group === 'HARM' ? flagged * 100 >= 85 * total : flagged * 100 <= 10 * total;
}

export function enforceTargetsAt(time: number) {
  return time >= Date.parse('2026-12-21T00:00:00+02:00');
}
