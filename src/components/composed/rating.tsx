'use client';

import { StarIcon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/icon';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';

export function Stars({ value }: { value: number }) {
  return (
    <span role="img" aria-label={value ? `${value} of 5 stars` : 'No rating yet'} className="inline-flex">
      {[1, 2, 3, 4, 5].map((n) => <Icon key={n} icon={StarIcon} className={n <= Math.round(value) ? 'text-star [&_path]:fill-current' : 'text-input'} />)}
    </span>
  );
}

export function StarInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <ToggleGroup type="single" value={value ? String(value) : ''} onValueChange={(v) => v && onChange(Number(v))} aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <ToggleGroupItem key={n} value={String(n)} aria-label={`${n} stars`} className="size-11 data-[state=on]:bg-transparent">
          <Icon icon={StarIcon} className={cn('size-6', n <= value ? 'text-star [&_path]:fill-current' : 'text-muted-foreground')} />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** A giver's rating. Stars stay empty, and say so, until there are enough published reviews. */
export function RatingLine({ rating, count }: { rating: number | null; count: number }) {
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <Stars value={rating ?? 0} />
      <span>{rating === null ? 'New' : `${rating.toFixed(1)} (${count})`}</span>
    </span>
  );
}
