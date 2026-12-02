'use client';

import { useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { useState } from 'react';
import { api } from '../../../../convex/_generated/api';
import { Cover } from '@/components/composed/book-card';
import { ReasonDialog } from '@/components/composed/reason-dialog';
import { Empty, Loading, Page } from '@/components/composed/states';
import { TextField } from '@/components/composed/text-field';
import { Button } from '@/components/ui/button';
import { useRun } from '@/lib/use-run';
import { label } from '@/schema/enums';

type Item = FunctionReturnType<typeof api.admin.listingQueue>[number];

function Row({ b }: { b: Item }) {
  const moderate = useMutation(api.admin.moderateListing);
  const edit = useMutation(api.admin.editListing);
  const [run, pending] = useRun();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ title: b.title, author: b.author, description: b.description, isbn: b.isbn ?? '' });
  return (
    <li className="flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex gap-3">
        {(b.photos.length ? b.photos : [null]).map((src, i) => <Cover key={i} src={src} title={b.title} className="w-20 self-start" />)}
      </div>
      <p className="font-medium">{b.title}, {b.author}</p>
      <p className="text-sm text-muted-foreground">By {b.giver}. {label(b.condition)}, {b.quantity} copies. {b.meetingPlaces}</p>
      {b.description && <p>{b.description}</p>}
      {editing && (
        <form className="flex max-w-md flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void run(async () => { await edit({ id: b.id, ...draft }); setEditing(false); }, 'Listing saved.'); }}>
          {(['title', 'author', 'description', 'isbn'] as const).map((k) => <TextField key={k} id={`${b.id}-${k}`} label={label(k)} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />)}
          <Button type="submit" className="self-start" disabled={pending}>Save edit</Button>
        </form>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={() => run(() => moderate({ id: b.id, approve: true }), 'Approved.')}>Approve</Button>
        <ReasonDialog trigger={<Button variant="ghost">Reject</Button>} title="Reject listing" description="The giver sees your reason." fieldLabel="Reason" confirm="Reject" success="Rejected." onConfirm={(reason) => moderate({ id: b.id, approve: false, reason })} />
        <Button variant="ghost" onClick={() => setEditing(!editing)}>{editing ? 'Close editor' : 'Edit'}</Button>
      </div>
    </li>
  );
}

export function ListingQueue() {
  const rows = useQuery(api.admin.listingQueue);
  return (
    <Page title="Listing review">
      {!rows ? <Loading /> : rows.length === 0 ? <Empty title="Queue is clear" text="No listings are waiting for review." href={{ to: '/admin', label: 'Dashboard' }} /> : <ul className="grid items-start gap-4 lg:grid-cols-2">{rows.map((b) => <Row key={b.id} b={b} />)}</ul>}
    </Page>
  );
}
