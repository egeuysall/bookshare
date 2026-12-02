/** A red count pill on the corner of an icon button, ringed so it never merges with the icon. */
export function CountBadge({ count }: { count: number }) {
  if (count < 1) return null;
  return (
    <span
      aria-hidden
      data-allow-small
      className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-badge px-1 text-xs leading-none font-semibold text-background tabular-nums ring-2 ring-background"
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}
