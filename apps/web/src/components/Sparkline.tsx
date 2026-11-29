export function Sparkline({ values, max, label }: { values: number[]; max?: number; label: string }) {
  const width = 200;
  const height = 36;
  const top = Math.max(max ?? 0, ...values, 1e-9);
  const points = values
    .map((v, i) => `${values.length < 2 ? 0 : (i / (values.length - 1)) * width},${height - (v / top) * (height - 2) - 1}`)
    .join(" ");
  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} preserveAspectRatio="none">
      {values.length > 1 && <polyline points={points} fill="none" />}
    </svg>
  );
}
