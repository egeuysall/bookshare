'use client';

import { useQuery } from 'convex/react';
import Link from 'next/link';
import { api } from '../../../convex/_generated/api';
import { Stars } from '@/components/composed/rating';
import { ReviewList } from '@/components/composed/review-list';
import { Empty, Loading, Page } from '@/components/composed/states';
import { StatusBadge } from '@/components/composed/status';
import { Button } from '@/components/ui/button';
import { date } from '@/lib/format';

export function ReviewsView() {
  const data = useQuery(api.reviews.mine);
  return (
    <Page title="Reviews">
      {!data ? <Loading /> : !data.due.length && !data.written.length && !data.received.length ? (
        <Empty title="No reviews yet" text="After a delivery or pickup, both sides can leave a review." href={{ to: '/orders', label: 'Your orders' }} />
      ) : (
        <div className="flex flex-col gap-8">
          {data.due.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-xl">Waiting for your review</h2>
              {data.due.map((d) => (
                <div key={d.shipmentId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-4">
                  <span><span className="font-mono">{d.orderNumber}</span>, closes {date(d.closesAt)}</span>
                  <Button asChild variant="outline"><Link href={d.href}>Write review</Link></Button>
                </div>
              ))}
            </section>
          )}
          {data.written.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-xl">Written by you</h2>
              <ul className="divide-y rounded-lg border">
                {data.written.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-2 p-4">
                    <Stars value={r.stars} /><StatusBadge status={r.status === 'pending_blind' ? 'pending' : r.status} />
                    <span className="text-muted-foreground">{r.text}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="flex flex-col gap-3"><h2 className="text-xl">About you</h2><ReviewList reviews={data.received} /></section>
        </div>
      )}
    </Page>
  );
}
