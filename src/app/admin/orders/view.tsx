'use client';

import { useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { api } from '../../../../convex/_generated/api';
import { ReasonDialog } from '@/components/composed/reason-dialog';
import { Empty, Loading, Page } from '@/components/composed/states';
import { StatusBadge } from '@/components/composed/status';
import { SelectField, TextField } from '@/components/composed/text-field';
import { EventList } from '@/components/composed/tracker';
import { Button } from '@/components/ui/button';
import { date } from '@/lib/format';
import { canTransition, STAGE_LABEL } from '@/schema/shipment';

type Shipment = NonNullable<FunctionReturnType<typeof api.admin.order>>['shipments'][number];
const FORCE = ['accepted', 'delivered', 'completed', 'cancelled'] as const;

function Controls({ s }: { s: Shipment }) {
  const force = useMutation(api.admin.forceTransition);
  const handoff = useMutation(api.admin.manualHandoff);
  const resolve = useMutation(api.admin.resolveProblem);
  const [to, setTo] = useState<(typeof FORCE)[number] | ''>('');
  return (
    <div className="flex flex-col gap-3">
      {s.status === 'problem' && (
        <div className="flex flex-wrap gap-2">
          {(['delivered', 'cancelled'] as const).map((outcome) => (
            <ReasonDialog key={outcome} trigger={<Button variant="outline">Resolve as {outcome}</Button>} title={`Resolve as ${outcome}`} description="Both sides see your note." fieldLabel="Note" confirm="Resolve" success="Resolved." onConfirm={(note) => resolve({ id: s.id, outcome, note })} />
          ))}
        </div>
      )}
      {s.status !== 'problem' && canTransition(s.status, 'delivered', 'admin', s.method) && (
        <div><ReasonDialog trigger={<Button variant="outline">Record manual handoff</Button>} title="Record manual handoff" description="Marks a hand-carried or van delivery as delivered and releases reserved funds." fieldLabel="Who delivered it and when" confirm="Record delivery" success="Delivery recorded." onConfirm={(note) => handoff({ id: s.id, note })} /></div>
      )}
      {s.status !== 'cancelled' && (
        <div className="flex max-w-md flex-wrap items-end gap-2">
          <SelectField id={`force-${s.id}`} label="Force stage" value={to} onChange={(v) => setTo(v as typeof to)} options={FORCE.filter((f) => f !== s.status && (f !== 'accepted' || s.status === 'placed')).map((f) => ({ value: f, label: STAGE_LABEL[f] }))} />
          {to && <ReasonDialog trigger={<Button variant="ghost">Apply</Button>} title={`Force to ${STAGE_LABEL[to]}`} description="This skips the normal rules and is written to the audit log." fieldLabel="Reason" confirm="Force transition" success="Stage changed." onConfirm={async (reason) => { await force({ id: s.id, to, reason }); setTo(''); }} />}
        </div>
      )}
    </div>
  );
}

export function Orders() {
  const params = useSearchParams();
  const router = useRouter();
  const number = params.get('number') ?? '';
  const [input, setInput] = useState(number);
  const order = useQuery(api.admin.order, number ? { number } : 'skip');
  const recent = useQuery(api.admin.recentOrders);
  return (
    <Page title="Orders">
      <div className="flex flex-col gap-6">
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); router.replace(`/admin/orders?number=${encodeURIComponent(input.trim())}`); }}>
          <TextField id="order-number" label="Order number" className="font-mono" value={input} onChange={(e) => setInput(e.target.value)} />
          <Button type="submit">Find</Button>
        </form>
        {number && order === undefined && <Loading />}
        {number && order === null && <Empty title="No such order" text="Check the number and try again." action={<Button variant="outline" onClick={() => { setInput(''); router.replace('/admin/orders'); }}>Clear</Button>} />}
        {order && (
          <>
            <p><span className="font-mono">{order.number}</span>, {order.receiver}, {date(order.createdAt)}</p>
            {order.shipments.map((s) => (
              <section key={s.id} className="flex flex-col gap-3 rounded-xl border p-4">
                <div className="flex flex-wrap justify-between gap-2"><h2 className="text-xl">From {s.giver}</h2><StatusBadge status={s.status} /></div>
                <p>{s.items.map((i) => `${i.title} x ${i.quantity}`).join(', ')}{s.tracking ? `. ${s.carrier} ${s.tracking}` : ''}</p>
                <Controls s={s} />
                <EventList events={s.events} />
              </section>
            ))}
          </>
        )}
        {!number && (!recent ? <Loading /> : recent.length === 0 ? <p className="text-muted-foreground">No orders yet.</p> : (
          <ul className="divide-y rounded-lg border">
            {recent.map((o) => <li key={o.number}><Link onClick={() => setInput(o.number)} className="flex min-h-11 items-center justify-between gap-2 px-3 hover:bg-muted" href={`/admin/orders?number=${o.number}`}><span className="font-mono">{o.number}</span><StatusBadge status={o.status} /></Link></li>)}
          </ul>
        ))}
      </div>
    </Page>
  );
}
