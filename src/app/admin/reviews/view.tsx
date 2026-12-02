'use client';

import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import { Stars } from '@/components/composed/rating';
import { ReasonDialog } from '@/components/composed/reason-dialog';
import { Empty, Loading, Page } from '@/components/composed/states';
import { StatusBadge } from '@/components/composed/status';
import { Button } from '@/components/ui/button';
import { useRun } from '@/lib/use-run';

export function ReviewModeration() {
  const rows = useQuery(api.admin.reviewQueue);
  const release = useMutation(api.admin.releaseReview);
  const hide = useMutation(api.admin.hideReview);
  const [run, pending] = useRun();
  return (
    <Page title="Review moderation" description="Held reviews first, then recently published.">
      {!rows ? <Loading /> : rows.length === 0 ? <Empty title="Nothing to moderate" text="No held or published reviews." href={{ to: '/admin', label: 'Dashboard' }} /> : (
        <ul className="grid items-start gap-4 lg:grid-cols-2">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 rounded-xl border p-4">
              <div className="flex flex-wrap items-center gap-2"><Stars value={r.stars} /><StatusBadge status={r.status} /></div>
              <p>{r.text || 'No comment'}</p>
              <p className="text-sm text-muted-foreground">{r.author} about {r.subject}</p>
              <div className="flex gap-2">
                {r.status === 'held' && <Button disabled={pending} onClick={() => run(() => release({ id: r.id }), 'Released.')}>Release</Button>}
                <ReasonDialog trigger={<Button variant="ghost">Hide</Button>} title="Hide review" description="It stops showing and counting." fieldLabel="Reason" confirm="Hide review" success="Review hidden." onConfirm={(reason) => hide({ id: r.id, reason })} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
