/** Tiny trend line for rep cards. Fixed 2–5 scale (same for every rep) so reps are comparable at a glance. */
export function Sparkline({
  values,
  width = 120,
  height = 40,
  color = "#257de0",
}: {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
}) {
  if (values.length < 2) return <div style={{ width, height }} />;
  const pad = 4;
  const x = (i: number) => pad + (i / (values.length - 1)) * (width - pad * 2);
  const y = (v: number) => pad + ((5 - Math.max(v, 2)) / 3) * (height - pad * 2);
  const points = values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const last = values[values.length - 1];

  return (
    <svg width={width} height={height} role="img" aria-label={`Score trend: ${values.join(", ")}`}>
      <title>{`Overall score by visit: ${values.map((v) => v.toFixed(1)).join(" → ")}`}</title>
      {/* "Meets expectations" (3.0) reference */}
      <line x1={pad} x2={width - pad} y1={y(3)} y2={y(3)} stroke="#e2e8f0" strokeDasharray="2 3" />
      <polyline points={points} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(values.length - 1)} cy={y(last)} r={3.5} fill={color} stroke="#fff" strokeWidth={2} />
    </svg>
  );
}
