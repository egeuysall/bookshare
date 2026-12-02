'use client';

import { useQuery } from 'convex/react';
import { api } from '../../../../../../convex/_generated/api';
import { Empty, Loading, Page } from '@/components/composed/states';
import { Button } from '@/components/ui/button';
import { APP_NAME } from '@/config';

export function Slip({ id }: { id: string }) {
  const s = useQuery(api.shipments.giverDetail, { id });
  if (s === undefined) return <Page title="Packing slip" narrow><Loading /></Page>;
  if (!s?.address) return <Page title="Packing slip" narrow><Empty title="No packing slip" text="A slip is available after you accept a shipped order." href={{ to: '/give/orders', label: 'Your queue' }} /></Page>;
  return (
    <Page title="Packing slip" narrow actions={<span data-print-hidden><Button onClick={() => window.print()}>Print</Button></span>}>
      <div className="flex flex-col gap-6">
        <p>{APP_NAME} order <span className="font-mono font-medium">{s.orderNumber}</span></p>
        <div><h2 className="text-xl">Ship to</h2><address className="not-italic">{s.address.name}<br />{s.address.line1}<br />{s.address.line2 && <>{s.address.line2}<br /></>}{s.address.city}, {s.address.state} {s.address.zip}</address></div>
        <div><h2 className="text-xl">Items</h2><ul>{s.items.map((i) => <li key={i.bookId}>{i.quantity} x {i.title}, {i.author}</li>)}</ul></div>
        <p>These books are free. Nothing is owed.</p>
      </div>
    </Page>
  );
}
