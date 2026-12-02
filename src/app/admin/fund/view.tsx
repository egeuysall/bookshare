'use client';

import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { api } from '../../../../convex/_generated/api';
import { ReasonDialog } from '@/components/composed/reason-dialog';
import { Loading, Page } from '@/components/composed/states';
import { TextField } from '@/components/composed/text-field';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { date, dateTime } from '@/lib/format';
import { useRun } from '@/lib/use-run';
import { dollars } from '@/schema/fund';
import { label } from '@/schema/enums';

const toCents = (s: string) => Math.round(Number(s) * 100);

/** Table on desktop, card list on small screens. */
function Records({ head, rows, empty }: { head: string[]; rows: Array<{ key: string; cells: React.ReactNode[] }>; empty: string }) {
  if (!rows.length) return <p className="text-muted-foreground">{empty}</p>;
  return (
    <>
      <div className="hidden max-h-96 overflow-auto rounded-lg border md:block" tabIndex={0} role="region" aria-label="Ledger entries">
        <Table>
          <TableHeader><TableRow>{head.map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{rows.map((r) => <TableRow key={r.key}>{r.cells.map((c, i) => <TableCell key={i} className="whitespace-normal">{c}</TableCell>)}</TableRow>)}</TableBody>
        </Table>
      </div>
      <ul className="max-h-96 divide-y overflow-auto rounded-lg border md:hidden" tabIndex={0} aria-label="Ledger entries">
        {rows.map((r) => <li key={r.key} className="p-3">{r.cells.map((c, i) => <div key={i}><span className="text-sm text-muted-foreground">{head[i]}: </span>{c}</div>)}</li>)}
      </ul>
    </>
  );
}

export function Fund() {
  const data = useQuery(api.admin.fundDetail);
  const credit = useMutation(api.admin.manualCredit);
  const fee = useMutation(api.admin.recordFee);
  const reimbursed = useMutation(api.admin.markReimbursed);
  const saveRate = useMutation(api.admin.saveRate);
  const [run, pending] = useRun();
  const [amount, setAmount] = useState('');
  const [rate, setRate] = useState({ pounds: '', dollars: '' });
  const [paidOn, setPaidOn] = useState(() => new Date().toISOString().slice(0, 10));
  if (!data) return <Page title="Shipping fund"><Loading /></Page>;
  const { check } = data;
  const ok = check.matches && check.billingCredits === check.creditedWebhooks && check.billingCredits === check.uniquePayments;
  return (
    <Page title="Shipping fund" description={`Available: ${dollars(data.balanceCents)}`}>
      <div className="flex flex-col gap-8">
        <Alert variant={ok ? 'default' : 'destructive'}>
          <AlertTitle>{ok ? 'Ledger check passed' : 'Ledger check failed'}</AlertTitle>
          <AlertDescription>Ledger sum {dollars(check.ledgerSumCents)}. {check.billingCredits} billing credits, {check.creditedWebhooks} credited webhooks, {check.uniquePayments} unique payment ids.</AlertDescription>
        </Alert>
        <section className="flex flex-col gap-3">
          <h2 className="text-xl">Manual credit</h2>
          <div className="flex flex-wrap items-end gap-2">
            <TextField id="credit" label="Amount in dollars" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <ReasonDialog trigger={<Button disabled={!(toCents(amount) > 0)}>Add credit</Button>} title={`Credit ${dollars(toCents(amount) || 0)}`} description="Use for money received outside Clerk Billing." fieldLabel="Where it came from" confirm="Add credit" success="Fund credited." onConfirm={async (note) => { await credit({ cents: toCents(amount), note }); setAmount(''); }} />
            <ReasonDialog trigger={<Button variant="outline" disabled={!(toCents(amount) > 0)}>Record extra fee</Button>} title={`Record fee ${dollars(toCents(amount) || 0)}`} description="Use when the payment processor took more than the estimate." fieldLabel="Which statement it is from" confirm="Record fee" success="Fee recorded." onConfirm={async (note) => { await fee({ cents: toCents(amount), note }); setAmount(''); }} />
          </div>
        </section>
        <section className="flex flex-col gap-3">
          <h2 className="text-xl">Reimbursements to pay</h2>
          <TextField id="paid-on" label="Paid on (for the next one you mark)" type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className="max-w-xs" />
          <Records empty="Nothing is owed." head={['Giver', 'Amount', 'Since', 'Action']} rows={data.reimbursements.map((r) => ({ key: r.id, cells: [r.giver, dollars(r.cents), date(r.at),
            <ReasonDialog key="a" trigger={<Button variant="outline" size="sm">Mark paid</Button>} title="Mark reimbursement paid" description="Payment happens outside the app." fieldLabel="How it was paid" confirm="Mark paid" success="Marked paid." onConfirm={(note) => reimbursed({ id: r.id, paidAt: new Date(`${paidOn}T12:00:00`).getTime(), note })} />] }))} />
        </section>
        <section className="flex flex-col gap-3"><h2 className="text-xl">Ledger</h2>
          <Records empty="No entries yet." head={['When', 'Kind', 'Amount', 'Note']} rows={data.ledger.map((l) => ({ key: l.id, cells: [dateTime(l.at), label(l.kind), dollars(l.cents), l.note] }))} />
        </section>
        <section className="flex flex-col gap-3"><h2 className="text-xl">Webhook log</h2>
          <Records empty="No webhooks received." head={['When', 'Type', 'Result']} rows={data.webhooks.map((w) => ({ key: w.id, cells: [dateTime(w.at), w.type, label(w.result)] }))} />
        </section>
        <section className="flex flex-col gap-3"><h2 className="text-xl">Postage rates</h2>
          <p className="text-sm text-muted-foreground">Source: {data.rates[0]?.source ?? 'none'}</p>
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => {
            e.preventDefault();
            const maxOz = Number(rate.pounds) * 16;
            const existing = data.rates.find((r) => r.maxOz === maxOz);
            void run(() => saveRate({ id: existing?.id, maxOz, cents: toCents(rate.dollars), source: 'Edited by admin' }), 'Rate saved.');
          }}>
            <TextField id="rate-lb" label="Up to pounds" type="number" min={1} value={rate.pounds} onChange={(e) => setRate({ ...rate, pounds: e.target.value })} />
            <TextField id="rate-usd" label="Price in dollars" inputMode="decimal" value={rate.dollars} onChange={(e) => setRate({ ...rate, dollars: e.target.value })} />
            <Button type="submit" disabled={pending || !rate.pounds || !rate.dollars}>Save rate</Button>
          </form>
          <Records empty="No rates. Run rates:install." head={['Up to', 'Price', 'Effective']} rows={data.rates.map((r) => ({ key: r.id, cells: [`${r.maxOz / 16} lb`, dollars(r.cents), r.effectiveFrom] }))} />
        </section>
      </div>
    </Page>
  );
}
