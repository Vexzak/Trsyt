const PETALS = [
  [6, 0, 11, 1], [18, 4, 14, 0.7], [31, 1.5, 12, 0.9], [44, 6, 15, 0.6],
  [57, 2.5, 13, 1], [69, 5, 11, 0.8], [81, 0.8, 16, 0.65], [92, 3.5, 12, 0.9]
];

/** Decorative falling petals. Hidden when reduced motion is on. */
export function Petals() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {PETALS.map(([left, delay, duration, scale]) => (
        <span
          key={left}
          className="petal"
          style={{ left: `${left}%`, animationDelay: `${delay}s`, animationDuration: `${duration}s`, scale: String(scale) }}
        />
      ))}
    </div>
  );
}
