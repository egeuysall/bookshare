'use client';

import { useQuery } from 'convex/react';
import Link from 'next/link';
import { api } from '../../../../../convex/_generated/api';
import { Empty, Loading, Page } from '@/components/composed/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export function Confirmation({ number }: { number: string }) {
  const order = useQuery(api.orders.detail, { number });
  if (order === undefined) return <Page title="Order" narrow><Loading /></Page>;
  if (!order) return <Page title="Order" narrow><Empty title="Order not found" text="We could not find that order on your account." href={{ to: '/orders', label: 'Your orders' }} /></Page>;
  return (
    <Page title="Order placed" description={<>Your order number is <span className="font-mono text-foreground">{order.number}</span></>} narrow>
      <div className="flex flex-col gap-4">
        {order.shipments.map((s, i) => (
          <Card key={s.id}>
            <CardHeader><CardTitle>Shipment {i + 1} of {order.shipments.length}, from {s.giver.name}</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-1">
              <p>{s.items.map((b) => `${b.title} x ${b.quantity}`).join(', ')}</p>
              <p className="text-sm text-muted-foreground">{s.method === 'ship' ? `Ships to ${order.shipToSummary}` : 'Local pickup'}</p>
            </CardContent>
          </Card>
        ))}
        <h2 className="mt-4 text-xl">What happens next</h2>
        <ol className="list-decimal pl-6">
          <li>Each giver has 3 days to accept. If one does not, that shipment is cancelled and you are told.</li>
          <li>Shipped books are packed and sent with tracking. For pickups, you choose one of the times the giver proposes.</li>
          <li>You get a notification and an email each time a shipment moves.</li>
        </ol>
        <Button asChild className="self-start"><Link href={`/orders/${order.number}`}>Track your order</Link></Button>
      </div>
    </Page>
  );
}
