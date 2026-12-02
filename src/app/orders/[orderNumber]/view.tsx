'use client';

import { useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '../../../../convex/_generated/api';
import { Cover } from '@/components/composed/book-card';
import { Stars } from '@/components/composed/rating';
import { ReasonDialog } from '@/components/composed/reason-dialog';
import { ReviewForm } from '@/components/composed/review-form';
import { Empty, Loading, Page } from '@/components/composed/states';
import { StatusBadge } from '@/components/composed/status';
import { EventList, Tracker } from '@/components/composed/tracker';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Separator } from '@/components/ui/separator';
import { date, dateTime, dayRange } from '@/lib/format';
import { useRun } from '@/lib/use-run';
import { trackingUrl } from '@/schema/enums';
import { canTransition } from '@/schema/shipment';

type Shipment = NonNullable<FunctionReturnType<typeof api.orders.detail>>['shipments'][number];

function Pickup({ s }: { s: Shipment }) {
  const choose = useMutation(api.shipments.chooseSlot);
  const code = useQuery(api.shipments.myPickupCode, s.hasPickupCode ? { id: s.id } : 'skip');
  const [index, setIndex] = useState('');
  const [run, pending] = useRun();
  if (s.status === 'accepted') {
    if (s.pickupSlots.length === 0) return <p className="text-muted-foreground">Waiting for the giver to propose pickup times.</p>;
    return (
      <div className="flex flex-col gap-3">
        <h3 className="font-medium">Choose a pickup time</h3>
        <RadioGroup value={index} onValueChange={setIndex}>
          {s.pickupSlots.map((slot, i) => (
            <Label key={i} className="flex min-h-11 items-center gap-3 rounded-lg border p-3 font-normal">
              <RadioGroupItem value={String(i)} />{dateTime(slot.at)} at {slot.place}
            </Label>
          ))}
        </RadioGroup>
        <p className="text-sm text-muted-foreground">Meet only in the public place listed. <Link className="underline underline-offset-4" href="/safety">Safety tips</Link></p>
        <Button className="self-start" disabled={!index || pending} onClick={() => run(() => choose({ id: s.id, index: Number(index) }), 'Pickup scheduled.')}>Confirm time</Button>
      </div>
    );
  }
  if (s.status === 'pickup_scheduled' && s.chosenSlot) {
    return (
      <div className="flex flex-col gap-2 rounded-lg border p-4">
        <p>{dateTime(s.chosenSlot.at)} at {s.chosenSlot.place}</p>
        <p className="text-sm text-muted-foreground">Your pickup code. Give it to the giver only when you have the books.</p>
        <p className="font-mono text-3xl" aria-label={`Pickup code ${code?.split('').join(' ') ?? 'loading'}`}>{code ?? '......'}</p>
      </div>
    );
  }
  return null;
}

function ShipmentSection({ s, index, total }: { s: Shipment; index: number; total: number }) {
  const cancel = useMutation(api.shipments.cancelByReceiver);
  const confirm = useMutation(api.shipments.confirmDelivered);
  const problem = useMutation(api.shipments.reportProblem);
  const [run, pending] = useRun();
  const canCancel = canTransition(s.status, 'cancelled', 'receiver', s.method) && s.status !== 'problem';
  const canConfirm = canTransition(s.status, 'delivered', 'receiver', s.method);
  const canReport = canTransition(s.status, 'problem', 'receiver', s.method);
  const delivered = s.status === 'delivered' || s.status === 'picked_up';
  return (
    <section aria-labelledby={`shipment-${s.id}`} className="flex flex-col gap-4 rounded-xl border p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`shipment-${s.id}`} className="text-xl">Shipment {index + 1} of {total}, from <Link href={`/u/${s.giver.id}`} className="hover:underline">{s.giver.name}</Link></h2>
        <StatusBadge status={s.status} />
      </div>
      <p className="text-sm text-muted-foreground">{s.giver.rating === null ? 'New giver' : `Rated ${s.giver.rating} of 5 from ${s.giver.reviewCount} reviews`}</p>
      <ul className="flex flex-col gap-3">
        {s.items.map((b) => (
          <li key={b.bookId} className="flex gap-3">
            <Cover src={b.cover} title={b.title} className="w-12 shrink-0 self-start" />
            <div><Link href={`/books/${b.bookId}`} className="font-medium hover:underline">{b.title}</Link><p className="text-sm text-muted-foreground">{b.author}, quantity {b.quantity}</p></div>
          </li>
        ))}
      </ul>
      <Separator />
      <Tracker status={s.status} method={s.method} events={s.events} />
      {s.assumedDelivered && <p className="text-sm text-warning">Delivery was assumed after 10 days. Report a problem if the books did not arrive.</p>}
      {s.cancelReason && s.status === 'cancelled' && <p>Reason: {s.cancelReason}</p>}
      {s.tracking && s.carrier && (
        <div className="flex flex-col gap-1">
          <p>{s.carrier} tracking <span className="font-mono">{s.tracking}</span></p>
          <a className="inline-flex min-h-11 items-center gap-1 self-start underline underline-offset-4 hover:text-muted-foreground" href={trackingUrl(s.carrier, s.tracking)} target="_blank" rel="noreferrer">
            Track on {s.carrier}
          </a>
          {s.status === 'shipped' && s.shippedAt && <p className="text-sm text-muted-foreground">Estimated delivery {dayRange(s.shippedAt, 2, 8)}</p>}
        </div>
      )}
      {s.method === 'pickup' && <Pickup s={s} />}
      <div className="flex flex-wrap gap-2">
        {canConfirm && <Button disabled={pending} onClick={() => run(() => confirm({ id: s.id }), 'Delivery confirmed.')}>Confirm delivered</Button>}
        {canCancel && (
          <ReasonDialog trigger={<Button variant="ghost">Cancel shipment</Button>} title="Cancel this shipment?" description="The books go back to the catalog. This cannot be undone."
            fieldLabel="Reason" required={false} confirm="Cancel shipment" success="Shipment cancelled." onConfirm={(reason) => cancel({ id: s.id, reason })} />
        )}
        {canReport && (
          <ReasonDialog trigger={<Button variant="ghost">Report a problem</Button>} title="Report a problem" description="An admin reviews it and updates this shipment."
            fieldLabel="What went wrong" confirm="Send report" success="Problem reported." onConfirm={(description) => problem({ id: s.id, description })} />
        )}
      </div>
      {s.myReview && (
        <div className="flex flex-col gap-1">
          <p className="flex items-center gap-2">Your review <Stars value={s.myReview.stars} /></p>
          {s.myReview.status === 'pending_blind' && <p className="text-sm text-muted-foreground">It appears when both reviews are in or the window closes.</p>}
          {s.myReview.status === 'held' && <p className="text-sm text-warning">Held for an admin to check because it may include contact details.</p>}
        </div>
      )}
      {s.theirReview && <p className="flex flex-wrap items-center gap-2">The giver reviewed you <Stars value={s.theirReview.stars} /> {s.theirReview.text}</p>}
      {delivered && !s.myReview && s.reviewClosesAt && (
        <>
          <p className="text-sm text-muted-foreground">Review window closes {date(s.reviewClosesAt)}.</p>
          <ReviewForm shipmentId={s.id} role="receiver" />
        </>
      )}
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">History</summary>
        <EventList events={s.events} />
      </details>
    </section>
  );
}

export function OrderView({ number }: { number: string }) {
  const order = useQuery(api.orders.detail, { number });
  if (order === undefined) return <Page title="Order" narrow><Loading /></Page>;
  if (!order) return <Page title="Order" narrow><Empty title="Order not found" text="We could not find that order on your account." href={{ to: '/orders', label: 'Your orders' }} /></Page>;
  return (
    <Page title={<>Order <span data-keep-case>{order.number}</span></>} description={`Placed ${date(order.createdAt)}. Ship to: ${order.shipToSummary}.`} actions={<StatusBadge status={order.status} />}>
      <div className="flex flex-col gap-6">
        {order.shipments.map((s, i) => <ShipmentSection key={s.id} s={s} index={i} total={order.shipments.length} />)}
      </div>
    </Page>
  );
}
