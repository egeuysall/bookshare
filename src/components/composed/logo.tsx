import { cn } from '@/lib/utils';

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={cn('size-6 shrink-0', className)}>
      <rect x="4" y="2" width="6" height="20" rx="1" />
      <path d="M12 10a6 6 0 0 1 0 12z" />
    </svg>
  );
}
