/** Placeholder shaped like a short list while a screen loads. */
export function PageSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-3">
      <div className="skeleton h-44" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="skeleton h-[72px]" />
      ))}
    </div>
  );
}
