'use client';

import { useMutation, useQuery } from 'convex/react';
import Link from 'next/link';
import { api } from '../../../convex/_generated/api';
import { Cover } from '@/components/composed/book-card';
import { CsvImport } from '@/components/composed/csv-import';
import { Empty, Loading, Page } from '@/components/composed/states';
import { StatusBadge } from '@/components/composed/status';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useRun } from '@/lib/use-run';

type Row = { id: Parameters<ReturnType<typeof useMutation<typeof api.books.setWithdrawn>>>[0]['id']; title: string; author: string; status: string; quantity: number; rejectReason: string | null; cover: string | null };

function Actions({ row }: { row: Row }) {
  const setWithdrawn = useMutation(api.books.setWithdrawn);
  const [run, pending] = useRun();
  return (
    <div className="flex gap-2">
      <Button asChild variant="outline" size="sm"><Link href={`/give/${row.id}/edit`}>Edit</Link></Button>
      {row.status !== 'rejected' && (
        <Button variant="ghost" size="sm" disabled={pending}
          onClick={() => run(() => setWithdrawn({ id: row.id, withdrawn: row.status !== 'withdrawn' }), row.status === 'withdrawn' ? 'Listing restored.' : 'Listing withdrawn.')}>
          {row.status === 'withdrawn' ? 'Restore' : 'Withdraw'}
        </Button>
      )}
    </div>
  );
}

export function ListingsView() {
  const rows = useQuery(api.books.mine) as Row[] | undefined;
  const me = useQuery(api.users.me);
  return (
    <Page title="Your listings" actions={
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline"><Link href="/give/orders">Orders to fulfill</Link></Button>
        <Button asChild><Link href="/give/new">List a book</Link></Button>
      </div>
    }>
      <div className="flex flex-col gap-8">
        {rows === undefined ? <Loading /> : rows.length === 0 ? (
          <Empty title="No listings yet" text="List a book and someone can order it for free." href={{ to: '/give/new', label: 'Start a listing' }} />
        ) : (
          <>
            <div className="hidden rounded-xl border md:block">
              <Table>
                <TableHeader><TableRow><TableHead>Book</TableHead><TableHead>Status</TableHead><TableHead>Available</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell><div className="flex items-center gap-3"><Cover src={r.cover} title={r.title} className="w-8" /><div><Link href={`/books/${r.id}`} className="font-medium hover:underline">{r.title}</Link><p className="text-muted-foreground">{r.author}</p></div></div></TableCell>
                      <TableCell><StatusBadge status={r.status} />{r.rejectReason && <p className="text-muted-foreground">{r.rejectReason}</p>}</TableCell>
                      <TableCell>{r.quantity}</TableCell>
                      <TableCell><Actions row={r} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="flex flex-col gap-3 md:hidden">
              {rows.map((r) => (
                <li key={r.id} className="flex flex-col gap-2 rounded-xl border p-4">
                  <Link href={`/books/${r.id}`} className="font-medium">{r.title}</Link>
                  <p className="text-sm text-muted-foreground">{r.author}, {r.quantity} available</p>
                  <StatusBadge status={r.status} />
                  {r.rejectReason && <p className="text-sm">{r.rejectReason}</p>}
                  <Actions row={r} />
                </li>
              ))}
            </ul>
          </>
        )}
        {me?.organization && <CsvImport />}
      </div>
    </Page>
  );
}
