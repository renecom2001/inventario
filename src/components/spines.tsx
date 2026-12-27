import type { Run } from "@/lib/issues";

/** La tirada vista de canto: cada lomo es un número y cada hueco, uno que falta. */
export function Spines({ cells }: { cells: Run["cells"] }) {
  const path = cells.map(({ owned }, i) => (owned ? `M${i + 0.08} 0h.84v1h-.84z` : "")).join("");
  return (
    <span className="spines" aria-hidden="true" style={{ width: `${Math.min(1, cells.length / 16) * 100}%` }}>
      <svg viewBox={`0 0 ${Math.max(cells.length, 1)} 1`} preserveAspectRatio="none"><path d={path} /></svg>
    </span>
  );
}
