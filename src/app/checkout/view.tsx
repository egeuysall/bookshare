'use client';

import { useMutation, useQuery } from 'convex/react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { AddressForm } from '@/components/composed/address-form';
import { Cover, giverLine } from '@/components/composed/book-card';
import { Empty, Loading, Page } from '@/components/composed/states';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { dayRange } from '@/lib/format';
import { useNow } from '@/lib/use-now';
import { useRun } from '@/lib/use-run';
import { lineProblem } from '../cart/view';

type Method = 'ship' | 'pickup';

export function CheckoutView() {
  const [since] = useState(() => Date.now() - 30 * 86_400_000);
  const cart = useQuery(api.cart.get, { since });
  const addresses = useQuery(api.users.addresses);
  const place = useMutation(api.orders.place);
  const router = useRouter();
  const now = useNow(15_000);
  const [run, pending] = useRun();
  const [step, setStep] = useState('address');
  const [picked, setPicked] = useState<Id<'addresses'> | null>(null);
  const [adding, setAdding] = useState(false);
  const [chosen, setChosen] = useState<Record<string, Method>>({});
  // One key per checkout visit, so a double submit returns the same order.
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [placed, setPlaced] = useState(false);

  if (cart === undefined || addresses === undefined || placed) return <Page title="Checkout"><Loading /></Page>;
  const lines = cart?.lines.filter((l) => !l.savedForLater) ?? [];
  if (!cart || lines.length === 0) {
    return <Page title="Checkout"><Empty title="Nothing to check out" text="Your cart is empty." href={{ to: '/books', label: 'Browse books' }} /></Page>;
  }
  const methodOf = (l: (typeof lines)[number]): Method => chosen[l.book.giver.id] ?? l.method;
  const needsAddress = lines.some((l) => methodOf(l) === 'ship');
  const addressId = picked ?? addresses.find((a) => a.isDefault)?.id ?? addresses[0]?.id;
  const address = addresses.find((a) => a.id === addressId);
  const groups = new Map<string, typeof lines>();
  for (const l of lines) groups.set(l.book.giver.id, [...(groups.get(l.book.giver.id) ?? []), l]);
  const blocked = cart.limitError
    ?? (lines.some((l) => lineProblem(l, now)) ? 'A line in your cart needs attention. Go back to your cart.' : null)
    ?? (needsAddress && !address ? 'Add a shipping address in step 1.' : null);

  return (
    <Page title="Checkout">
      <Accordion type="single" value={step} onValueChange={setStep} className="rounded-xl border px-4">
        <AccordionItem value="address">
          <AccordionTrigger className="min-h-14 text-lg">1. Address</AccordionTrigger>
          <AccordionContent className="flex flex-col gap-4">
            {!needsAddress && <p className="text-muted-foreground">Pickup only orders do not need an address.</p>}
            {addresses.length > 0 && (
              <RadioGroup value={addressId ?? ''} onValueChange={(v) => setPicked(v as Id<'addresses'>)} aria-label="Saved addresses">
                {addresses.map((a) => (
                  <Label key={a.id} className="flex items-start gap-3 rounded-lg border p-3 font-normal">
                    <RadioGroupItem value={a.id} />
                    <span><span className="font-medium">{a.label}{a.isDefault ? ' (default)' : ''}</span><span className="block">{a.name}, {a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} {a.zip}</span></span>
                  </Label>
                ))}
              </RadioGroup>
            )}
            {adding || addresses.length === 0 ? (
              <AddressForm onSaved={(id) => { setPicked(id); setAdding(false); }} onCancel={addresses.length ? () => setAdding(false) : undefined} />
            ) : (
              <Button variant="ghost" className="self-start" onClick={() => setAdding(true)}>Add address</Button>
            )}
            <Button className="self-start" disabled={needsAddress && !address} onClick={() => setStep('delivery')}>Continue to delivery</Button>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="delivery">
          <AccordionTrigger className="min-h-14 text-lg">2. Delivery</AccordionTrigger>
          <AccordionContent className="flex flex-col gap-6">
            {[...groups].map(([giverId, group]) => {
              const canShip = group.every((l) => l.book.canShip);
              const canPickup = group.every((l) => l.book.canPickup);
              const mixed = !chosen[giverId] && new Set(group.map((l) => l.method)).size > 1;
              return (
                <fieldset key={giverId} className="flex flex-col gap-2">
                  <legend className="mb-2 font-medium">{giverLine(group[0]!.book.giver)}</legend>
                  {canShip && canPickup ? (
                    <RadioGroup value={mixed ? '' : methodOf(group[0]!)} onValueChange={(v) => setChosen({ ...chosen, [giverId]: v as Method })}>
                      <Label className="flex min-h-11 items-center gap-3 font-normal"><RadioGroupItem value="pickup" />Pickup</Label>
                      <Label className="flex min-h-11 items-center gap-3 font-normal"><RadioGroupItem value="ship" />Ship to my address</Label>
                    </RadioGroup>
                  ) : null}
                  {mixed && <p className="text-sm text-muted-foreground">You chose different methods per book. They stay separate unless you pick one here.</p>}
                  <ul className="text-sm text-muted-foreground">
                    {group.map((l) => <li key={l.id}>{l.book.title}: {methodOf(l) === 'ship' ? 'ships to you' : `pickup, meet at ${l.meetingPlaces}`}</li>)}
                  </ul>
                </fieldset>
              );
            })}
            <Button className="self-start" onClick={() => setStep('review')}>Continue to review</Button>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="review">
          <AccordionTrigger className="min-h-14 text-lg">3. Review and place order</AccordionTrigger>
          <AccordionContent className="flex flex-col gap-4">
            <ul className="divide-y">
              {lines.map((l) => (
                <li key={l.id} className="flex gap-3 py-3">
                  <Cover src={l.book.cover} title={l.book.title} className="w-12 shrink-0 self-start" />
                  <div>
                    <p className="font-medium">{l.book.title} x {l.quantity}</p>
                    <p className="text-sm text-muted-foreground">
                      {methodOf(l) === 'ship' ? `Ships, about ${dayRange(now, 5, 12)}` : 'Pickup, usually within a week'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            {needsAddress && address && <p>Ship to: {address.name}, {address.line1}, {address.city}, {address.state} {address.zip}</p>}
            <p>Total: free.{needsAddress && !cart.fundCovers ? ' Shipments wait for shipping funds before packing.' : ''}</p>
            <p className="text-sm text-muted-foreground">A giver sees your address only after accepting a shipment.</p>
            {blocked && <p role="alert" className="text-sm text-destructive">{blocked}</p>}
            <Button
              className="self-start"
              disabled={pending || !!blocked}
              onClick={() => run(async () => {
                setPlaced(true);
                try {
                  const result = await place({
                    idempotencyKey, addressId: needsAddress ? addressId : undefined,
                    methods: lines.map((l) => ({ cartItemId: l.id, method: methodOf(l) })),
                  });
                  router.replace(`/checkout/confirmation/${result.orderNumber}`);
                } catch (error) {
                  setPlaced(false);
                  throw error;
                }
              })}
            >
              {pending ? 'Placing order' : 'Place order'}
            </Button>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </Page>
  );
}
