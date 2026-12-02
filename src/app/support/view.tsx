'use client';

import { PricingTable } from '@clerk/nextjs';
import { useQuery } from 'convex/react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { api } from '../../../convex/_generated/api';
import { Loading } from '@/components/composed/states';
import StatsSection from '@/components/landing/stats-1';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { dollars } from '@/schema/fund';

export function SupportView({ billingEnabled, children }: { billingEnabled: boolean; children: ReactNode }) {
  const fund = useQuery(api.community.fund);
  const supporters = useQuery(api.community.supporters);
  return (
    <>
      <div className="mx-auto w-full max-w-3xl px-4 py-12">{children}</div>
      {!fund ? <div className="mx-auto max-w-3xl px-4"><Loading rows={1} /></div> : (
        <StatsSection stats={[{ value: dollars(fund.availableCents), label: 'Available in the shipping fund now' }]} />
      )}
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-12 px-4 py-12">
        <section className="flex flex-col gap-4">
          <h2 className="text-2xl">Monthly plans</h2>
          {billingEnabled ? <PricingTable /> : (
            <Alert>
              <AlertTitle>Support plans are not open yet</AlertTitle>
              <AlertDescription>No monthly plan has been published yet, so no payment can be taken.</AlertDescription>
            </Alert>
          )}
          <p className="text-sm text-muted-foreground">Cancel or change your card in <Link href="/account/billing" className="underline underline-offset-4">billing settings</Link>. See the <Link href="/support-terms" className="underline underline-offset-4">support terms</Link>.</p>
        </section>
        <section className="flex flex-col gap-4">
          <h2 className="text-2xl">Money in and out by month</h2>
          {!fund ? <Loading rows={1} /> : fund.months.length === 0 ? <p className="text-muted-foreground">No money has moved yet.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Month</TableHead><TableHead>In</TableHead><TableHead>Out</TableHead></TableRow></TableHeader>
              <TableBody>{fund.months.map((m) => <TableRow key={m.month}><TableCell>{m.month}</TableCell><TableCell>{dollars(m.inCents)}</TableCell><TableCell>{dollars(m.outCents)}</TableCell></TableRow>)}</TableBody>
            </Table>
          )}
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="text-2xl">Supporters</h2>
          {!supporters ? <Loading rows={1} /> : supporters.length === 0 ? <p className="text-muted-foreground">Supporters who choose to be named appear here.</p> : <ul>{supporters.map((n, i) => <li key={i}>{n}</li>)}</ul>}
        </section>
      </div>
    </>
  );
}
