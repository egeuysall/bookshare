'use client';

import { useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { MinusSignIcon, PlusSignIcon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/icon';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '../../../convex/_generated/api';
import { Cover, giverLine } from '@/components/composed/book-card';
import { Empty, Loading, Page } from '@/components/composed/states';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { LIMITS } from '@/config';
import { dayRange } from '@/lib/format';
import { useNow } from '@/lib/use-now';
import { useRun } from '@/lib/use-run';
import { label } from '@/schema/enums';

type Cart = NonNullable<FunctionReturnType<typeof api.cart.get>>;
type Line = Cart['lines'][number];

/** Why a line cannot be checked out, or null. */
export function lineProblem(line: Line, now: number): string | null {
  if (!line.listed) return 'This book is no longer listed. Remove it to continue.';
  if (line.holdExpiresAt === null || line.holdExpiresAt <= now) return 'The hold expired and the copy went back to the catalog.';
  return null;
}

function CartLine({ line, now }: { line: Line; now: number }) {
  const setQuantity = useMutation(api.cart.setQuantity);
  const setMethod = useMutation(api.cart.setMethod);
  const remove = useMutation(api.cart.remove);
  const saveForLater = useMutation(api.cart.saveForLater);
  const moveToCart = useMutation(api.cart.moveToCart);
  const [run, pending] = useRun();
  const { book } = line;
  const problem = line.savedForLater ? null : lineProblem(line, now);
  const left = line.holdExpiresAt ? Math.max(0, Math.ceil((line.holdExpiresAt - now) / 60_000)) : 0;

  return (
    <li className="flex gap-4 py-4">
      <Link href={`/books/${book.id}`} className="w-20 shrink-0 self-start"><Cover src={book.cover} title={book.title} /></Link>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <Link href={`/books/${book.id}`} className="font-medium hover:underline">{book.title}</Link>
          <p className="text-sm text-muted-foreground">{book.author}</p>
        </div>
        <Badge variant="outline">{label(book.condition)}</Badge>
        {!line.savedForLater && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <ToggleGroup
                type="single" variant="outline" value={line.method} aria-label={`Delivery for ${book.title}`}
                onValueChange={(v) => v && void run(() => setMethod({ id: line.id, method: v as 'ship' | 'pickup' }))}
              >
                {book.canPickup && <ToggleGroupItem value="pickup" className="h-11 px-4 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground md:h-9">Pickup</ToggleGroupItem>}
                {book.canShip && <ToggleGroupItem value="ship" className="h-11 px-4 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground md:h-9">Ship</ToggleGroupItem>}
              </ToggleGroup>
              {!problem && (
                <div className="flex items-center gap-1" role="group" aria-label={`Quantity of ${book.title}`}>
                  <Button variant="outline" size="icon-sm" aria-label="Decrease quantity" disabled={pending || line.quantity <= 1} onClick={() => run(() => setQuantity({ id: line.id, quantity: line.quantity - 1 }))}><Icon icon={MinusSignIcon} /></Button>
                  <span className="w-8 text-center" aria-live="polite">{line.quantity}</span>
                  <Button variant="outline" size="icon-sm" aria-label="Increase quantity" disabled={pending || line.quantity >= line.maxQuantity} onClick={() => run(() => setQuantity({ id: line.id, quantity: line.quantity + 1 }))}><Icon icon={PlusSignIcon} /></Button>
                </div>
              )}
            </div>
            {problem ? (
              <Alert variant="destructive"><AlertDescription>{problem}</AlertDescription></Alert>
            ) : (
              <p className={left <= LIMITS.holdWarnMinutes ? 'text-sm text-warning' : 'text-sm text-muted-foreground'} role={left <= LIMITS.holdWarnMinutes ? 'alert' : undefined}>
                {left <= LIMITS.holdWarnMinutes ? `Hold ends soon: ${left} min left` : `Held for ${left} min`}
              </p>
            )}
          </>
        )}
        <div className="flex flex-wrap gap-2">
          {(line.savedForLater || problem) && line.listed && (
            <Button variant="outline" size="sm" disabled={pending || line.maxQuantity === 0} onClick={() => run(() => moveToCart({ id: line.id }), 'Held for 30 minutes.')}>
              {line.maxQuantity === 0 ? 'Claimed' : line.savedForLater ? 'Move to cart' : 'Hold again'}
            </Button>
          )}
          {!line.savedForLater && <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => saveForLater({ id: line.id }), 'Saved for later.')}>Save for later</Button>}
          <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => remove({ id: line.id }), 'Removed.')}>Remove</Button>
        </div>
      </div>
    </li>
  );
}

export function CartView() {
  // Fixed at mount so the query arguments stay stable.
  const [since] = useState(() => Date.now() - 30 * 86_400_000);
  const cart = useQuery(api.cart.get, { since });
  const now = useNow(15_000);
  if (cart === undefined) return <Page title="Cart"><Loading /></Page>;
  const active = cart?.lines.filter((l) => !l.savedForLater) ?? [];
  const saved = cart?.lines.filter((l) => l.savedForLater) ?? [];
  const groups = new Map<string, Line[]>();
  for (const l of active) groups.set(l.book.giver.id, [...(groups.get(l.book.giver.id) ?? []), l]);
  const count = active.reduce((n, l) => n + l.quantity, 0);
  const ship = active.filter((l) => l.method === 'ship').reduce((n, l) => n + l.quantity, 0);
  const blocked = cart?.limitError ?? (active.some((l) => lineProblem(l, now)) ? 'Fix or remove the lines marked above.' : null);

  return (
    <Page title="Cart">
      <div className={active.length > 0 ? 'grid items-start gap-8 lg:grid-cols-[1fr_360px]' : 'flex flex-col gap-8'}>
        <div className="flex flex-col gap-8">
          {active.length === 0 ? (
            <Empty title="Your cart is empty" text="Books you add are held for 30 minutes." href={{ to: '/books', label: 'Browse books' }} />
          ) : (
            [...groups.values()].map((lines) => (
              <section key={lines[0]!.book.giver.id} className="rounded-xl border px-4">
                <h2 className="border-b py-3 font-medium">From <Link href={`/u/${lines[0]!.book.giver.id}`} className="hover:underline">{giverLine(lines[0]!.book.giver)}</Link></h2>
                <ul className="divide-y">{lines.map((l) => <CartLine key={l.id} line={l} now={now} />)}</ul>
              </section>
            ))
          )}
          {saved.length > 0 && (
            <section>
              <h2 className="text-2xl">Saved for later</h2>
              <ul className="divide-y">{saved.map((l) => <CartLine key={l.id} line={l} now={now} />)}</ul>
            </section>
          )}
        </div>
        {active.length > 0 && cart && (
          <Card className="lg:sticky lg:top-24">
            <CardHeader><CardTitle>Summary</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-3">
              <p>{count} {count === 1 ? 'book' : 'books'}: {ship} to ship, {count - ship} for pickup</p>
              {ship > 0 && <p className="text-sm text-muted-foreground">Shipped books arrive about {dayRange(now, 5, 12)}.</p>}
              {ship < count && <p className="text-sm text-muted-foreground">Pickups are usually arranged within a week.</p>}
              <Separator />
              <div className="flex justify-between"><span>Shipping cost</span><span>{cart.fundCovers ? 'Free' : 'Waiting for shipping funds'}</span></div>
              <p className="text-sm text-muted-foreground">
                {cart.fundCovers ? 'The shipping fund covers it, unless the giver pays.' : 'The shipping fund cannot cover this right now. You can still order. It ships when the fund is credited.'}
              </p>
              <p className="text-sm text-muted-foreground">{cart.claimed30d} of {cart.monthLimit} books used in the last 30 days. Up to {cart.cartLimit} per cart.</p>
              {blocked ? (
                <>
                  <p role="alert" id="blocked" className="text-sm text-destructive">{blocked}</p>
                  <Button disabled aria-describedby="blocked">Proceed to checkout</Button>
                </>
              ) : (
                <Button asChild><Link href="/checkout">Proceed to checkout</Link></Button>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </Page>
  );
}
