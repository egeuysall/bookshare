import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import { cn } from '@/lib/utils';

/** The one icon wrapper. Icons are used only where a control or a state needs one. */
export function Icon({ icon, className }: { icon: IconSvgElement; className?: string }) {
  return <HugeiconsIcon icon={icon} strokeWidth={1.5} aria-hidden className={cn('size-4 shrink-0', className)} />;
}
