'use client';

import { ReportDialog } from './report-dialog';
import { Stars } from './rating';
import { date } from '@/lib/format';

type Review = { id: string; stars: number; text: string | null; tags: string[]; at: number; author: string };

export function ReviewList({ reviews }: { reviews: Review[] }) {
  if (reviews.length === 0) return <p className="text-muted-foreground">No published reviews yet.</p>;
  return (
    <ul className="divide-y rounded-lg border">
      {reviews.map((r) => (
        <li key={r.id} className="flex flex-col gap-1 p-4">
          <div className="flex flex-wrap items-center gap-2"><Stars value={r.stars} /><span className="text-sm text-muted-foreground">{r.author}, {date(r.at)}</span></div>
          {r.text && <p>{r.text}</p>}
          {r.tags.length > 0 && <p className="text-sm text-muted-foreground">{r.tags.join(', ')}</p>}
          <div className="self-start"><ReportDialog targetType="review" targetId={r.id} /></div>
        </li>
      ))}
    </ul>
  );
}
