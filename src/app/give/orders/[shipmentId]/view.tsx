'use client';

import { useMutation, useQuery } from 'convex/react';
import Link from 'next/link';
import { api } from '../../../../../convex/_generated/api';
import { CodeForm, ShipDialog, SlotsForm } from '@/components/composed/giver-dialogs';
import { Stars } from '@/components/composed/rating';
import { ReasonDialog } from '@/components/composed/reason-dialog';
import { ReviewForm } from '@/components/composed/review-form';
import { Empty, Loading, Page } from '@/components/composed/states';
import { StatusBadge } from '@/components/composed/status';
import { EventList, Tracker } from '@/components/composed/tracker';
import { Button } from '@/components/ui/button';
import { date, dateTime } from '@/lib/format';
import { useRun } from '@/lib/use-run';
import { dollars } from '@/schema/fund';
import { canTransition } from '@/schema/shipment';

export function ShipmentView({ id }: { id: string }) {
  const s = useQuery(api.shipments.giverDetail, { id });
  const accept = useMutation(api.shipments.accept);
  const decline = useMutation(api.shipments.decline);
  const [run, pending] = useRun();
  if (s === undefined) return <Page title="Order"><Loading /></Page>;
  if (s === null) return <Page title="Order"><Empty title="Order not found" text="This order is not for your books." href={{ to: '/give/orders', label: 'Your queue' }} /></Page>;
  const delivered = s.status === 'delivered' || s.status === 'picked_up';
  return (
    <Page title={<>Order <span data-keep-case>{s.orderNumber}</span></>} description={`From ${s.receiverName}, placed ${date(s.createdAt)}`} actions={<StatusBadge status={s.status} />}>
      <div className="flex flex-col gap-6">
        <Tracker status={s.status} method={s.method} events={s.events} />
        <ul className="divide-y rounded-lg border">
          {s.items.map((i) => <li key={i.bookId} className="p-3">{i.title} x {i.quantity}</li>)}
        </ul>
        {s.status === 'placed' && (
          <div className="flex flex-wrap gap-2">
            <Button disabled={pending} onClick={() => run(() => accept({ id: s.id }), 'Order accepted.')}>Accept</Button>
            <ReasonDialog trigger={<Button variant="ghost">Decline</Button>} title="Decline this order?" description="The receiver sees your reason."
              fieldLabel="Reason" confirm="Decline order" success="Order declined." onConfirm={(reason) => decline({ id: s.id, reason })} />
          </div>
        )}
        {s.method === 'ship' && (
          <section className="flex flex-col gap-2 rounded-xl border p-4">
            <h2 className="text-xl">Ship to</h2>
            {s.address ? (
              <address className="not-italic">{s.address.name}<br />{s.address.line1}{s.address.line2 ? `, ${s.address.line2}` : ''}<br />{s.address.city}, {s.address.state} {s.address.zip}</address>
            ) : <p className="text-muted-foreground">{s.status === 'placed' ? 'The address appears after you accept.' : 'The address is no longer available.'}</p>}
            <p className="text-sm text-muted-foreground">{s.giverPaysPostage ? 'You pay postage for this one.' : `Estimated postage ${dollars(s.estimatedPostageCents)}. Pay it at the counter and the fund reimburses you.`}</p>
            {s.address && <Button asChild variant="outline" className="self-start"><Link href={`/give/orders/${s.id}/packing-slip`}>Print packing slip</Link></Button>}
          </section>
        )}
        {s.status === 'awaiting_funding' && <p className="text-warning">Do not ship yet. This waits for the shipping fund and moves on by itself.</p>}
        {s.status === 'packing' && <div><ShipDialog id={s.id} /></div>}
        {s.tracking && <p>{s.carrier} tracking <span className="font-mono">{s.tracking}</span></p>}
        {s.method === 'pickup' && s.status === 'accepted' && (
          <>
            {s.pickupSlots.length > 0 && <p>Sent: {s.pickupSlots.map((x) => `${dateTime(x.at)} at ${x.place}`).join('; ')}. Waiting for the receiver. You can send new times.</p>}
            <SlotsForm id={s.id} places={s.items[0]?.meetingPlaces ?? ''} />
          </>
        )}
        {s.status === 'pickup_scheduled' && s.chosenSlot && (
          <><p>Meet {dateTime(s.chosenSlot.at)} at {s.chosenSlot.place}.</p><CodeForm id={s.id} /></>
        )}
        {s.status !== 'placed' && s.status !== 'problem' && canTransition(s.status, 'cancelled', 'giver', s.method) && (
          <div>
            <ReasonDialog trigger={<Button variant="ghost">Cancel this order</Button>} title="Cancel this order?" description="The receiver sees your reason."
              fieldLabel="Reason" confirm="Cancel order" success="Order cancelled." onConfirm={(reason) => decline({ id: s.id, reason })} />
          </div>
        )}
        {s.myReview && <p className="flex items-center gap-2">Your review <Stars value={s.myReview.stars} /></p>}
        {delivered && !s.myReview && <ReviewForm shipmentId={s.id} role="giver" />}
        <section className="flex flex-col gap-2"><h2 className="text-xl">History</h2><EventList events={s.events} /></section>
      </div>
    </Page>
  );
}
