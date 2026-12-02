'use client';

import { useQuery } from 'convex/react';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '../../../convex/_generated/api';
import { Loading, Page } from '@/components/composed/states';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { date } from '@/lib/format';
import { dollars } from '@/schema/fund';

export function Dashboard() {
  const [now] = useState(() => Date.now());
  const d = useQuery(api.admin.dashboard, { now });
  if (!d) return <Page title="Admin"><Loading /></Page>;
  const counts = [
    ['Listings to review', d.pendingListings, '/admin/listings'], ['Open reports', d.openReports, '/admin/reports'],
    ['Held reviews', d.heldReviews, '/admin/reviews'], ['Shipping fund', dollars(d.balanceCents), '/admin/fund'],
  ] as const;
  const stuck = [
    ['Problems to resolve', d.problems], ['Accepted over 3 days without packing', d.stuckAccepted],
    ['Shipped over 10 days', d.stuckShipped], ['Waiting for funds over 14 days', d.stuckFunds],
  ] as const;
  return (
    <Page title="Admin">
      <div className="flex flex-col gap-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {counts.map(([title, value, href]) => (
            <Link key={title} href={href} className="rounded-xl">
              <Card><CardHeader><CardTitle>{title}</CardTitle></CardHeader><CardContent><p className="text-2xl">{value}</p></CardContent></Card>
            </Link>
          ))}
        </div>
        {stuck.map(([title, rows]) => (
          <section key={title} className="flex flex-col gap-2">
            <h2 className="text-xl">{title} ({rows.length})</h2>
            {rows.length === 0 ? <p className="text-muted-foreground">None.</p> : (
              <ul className="divide-y rounded-lg border">
                {rows.map((r) => <li key={r.id}><Link className="flex min-h-11 items-center gap-3 px-3 hover:bg-muted" href={`/admin/orders?number=${r.orderNumber}`}><span className="font-mono">{r.orderNumber}</span><span className="text-muted-foreground">since {date(r.since)}</span></Link></li>)}
              </ul>
            )}
          </section>
        ))}
      </div>
    </Page>
  );
}
