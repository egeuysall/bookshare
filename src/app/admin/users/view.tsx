'use client';

import { useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { useState } from 'react';
import { api } from '../../../../convex/_generated/api';
import { Empty, Loading, Page } from '@/components/composed/states';
import { TextField } from '@/components/composed/text-field';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useRun } from '@/lib/use-run';

type Found = NonNullable<FunctionReturnType<typeof api.admin.findUser>>;

function Editor({ u }: { u: Found }) {
  const update = useMutation(api.admin.updateUser);
  const [run, pending] = useRun();
  const [v, setV] = useState({ banned: u.banned, autoApproveRevoked: u.autoApproveRevoked, cartBooks: String(u.cartBooks), month: String(u.rolling30DayBooks) });
  return (
    <form className="flex flex-col gap-4 rounded-xl border p-4" onSubmit={(e) => { e.preventDefault(); void run(() => update({ id: u.id, banned: v.banned, autoApproveRevoked: v.autoApproveRevoked, cartBooks: Number(v.cartBooks), rolling30DayBooks: Number(v.month) }), 'User updated.'); }}>
      <p className="font-medium">{u.name}, {u.email}</p>
      <p className="text-sm text-muted-foreground">{u.approvedListings} approved listings. {u.cancelledShipments} of {u.totalShipments} received shipments cancelled.</p>
      <Label className="flex min-h-11 items-center gap-3 font-normal"><Switch checked={v.banned} onCheckedChange={(banned) => setV({ ...v, banned })} />Suspended</Label>
      <Label className="flex min-h-11 items-center gap-3 font-normal"><Switch checked={v.autoApproveRevoked} onCheckedChange={(autoApproveRevoked) => setV({ ...v, autoApproveRevoked })} />Require approval for every listing</Label>
      <TextField id="cart-limit" label="Books per cart" type="number" min={0} value={v.cartBooks} onChange={(e) => setV({ ...v, cartBooks: e.target.value })} />
      <TextField id="month-limit" label="Books per 30 days" type="number" min={0} value={v.month} onChange={(e) => setV({ ...v, month: e.target.value })} />
      <Button type="submit" className="self-start" disabled={pending}>Save user</Button>
    </form>
  );
}

export function Users() {
  const [input, setInput] = useState('');
  const [email, setEmail] = useState('');
  const user = useQuery(api.admin.findUser, email ? { email } : 'skip');
  return (
    <Page title="Users">
      <div className="flex flex-col gap-6">
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); setEmail(input.trim()); }}>
          <TextField id="user-email" label="Email address" type="email" value={input} onChange={(e) => setInput(e.target.value)} />
          <Button type="submit">Look up</Button>
        </form>
        {email && user === undefined && <Loading rows={1} />}
        {user === null && <Empty title="No user found" text="No account uses that email." action={<Button variant="outline" onClick={() => { setEmail(''); setInput(''); }}>Clear</Button>} />}
        {user && <Editor key={user.id} u={user} />}
      </div>
    </Page>
  );
}
