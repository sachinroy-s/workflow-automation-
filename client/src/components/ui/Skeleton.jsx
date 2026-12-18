export function Skeleton({ className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-lg bg-elevated/80 border border-border/50 ${className}`}
    />
  );
}
