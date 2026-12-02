'use client';

import { useMutation, useQuery } from 'convex/react';
import Link from 'next/link';
import { api } from '../../../../convex/_generated/api';
import { ReasonDialog } from '@/components/composed/reason-dialog';
import { Empty, Loading, Page } from '@/components/composed/states';
import { StatusBadge } from '@/components/composed/status';
import { Button } from '@/components/ui/button';
import { date } from '@/lib/format';
import { useRun } from '@/lib/use-run';

const DONE = ['completed', 'cancelled'];

export function QueueView() {
  const rows = useQuery(api.shipments.giverQueue);
  const accept = useMutation(api.shipments.accept);
  const decline = useMutation(api.shipments.decline);
  const [run, pending] = useRun();
  const open = rows?.filter((r) => !DONE.includes(r.status)) ?? [];
  const closed = rows?.filter((r) => DONE.includes(r.status)) ?? [];
  const list = (items: typeof open) => (
    <ul className="grid items-start gap-4 lg:grid-cols-2">
      {items.map((r) => (
        <li key={r.id} className="flex flex-col gap-3 rounded-xl border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p><span className="font-mono font-medium">{r.orderNumber}</span> <span className="text-sm text-muted-foreground">{date(r.createdAt)}, {r.method === 'ship' ? 'ship' : 'pickup'}</span></p>
            <StatusBadge status={r.status} />
          </div>
          <p>{r.items.map((i) => `${i.title} x ${i.quantity}`).join(', ')}</p>
          <div className="flex flex-wrap gap-2">
            {r.status === 'placed' && (
              <>
                <Button disabled={pending} onClick={() => run(() => accept({ id: r.id }), 'Order accepted.')}>Accept</Button>
                <ReasonDialog trigger={<Button variant="ghost">Decline</Button>} title="Decline this order?" description="The receiver sees your reason."
                  fieldLabel="Reason" confirm="Decline order" success="Order declined." onConfirm={(reason) => decline({ id: r.id, reason })} />
              </>
            )}
            <Button asChild variant="ghost"><Link href={`/give/orders/${r.id}`}>Open</Link></Button>
          </div>
        </li>
      ))}
    </ul>
  );
  return (
    <Page title="Orders to fulfill" description="Oldest first.">
      {rows === undefined ? <Loading /> : rows.length === 0 ? (
        <Empty title="No orders yet" text="Orders for your books appear here." href={{ to: '/give', label: 'Your listings' }} />
      ) : (
        <div className="flex flex-col gap-8">
          {open.length ? list(open) : <p className="text-muted-foreground">Nothing is waiting on you.</p>}
          {closed.length > 0 && <section className="flex flex-col gap-3"><h2 className="text-xl">Finished</h2>{list(closed)}</section>}
        </div>
      )}
    </Page>
  );
}
