'use client';

import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { api } from '../../../../convex/_generated/api';
import type { Id } from '../../../../convex/_generated/dataModel';
import { AddressForm } from '@/components/composed/address-form';
import { Empty, Loading, Page } from '@/components/composed/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { useRun } from '@/lib/use-run';

export function AddressesView() {
  const addresses = useQuery(api.users.addresses);
  const remove = useMutation(api.users.deleteAddress);
  const save = useMutation(api.users.saveAddress);
  const [editing, setEditing] = useState<Id<'addresses'> | 'new' | null>(null);
  const [run, pending] = useRun();
  const current = addresses?.find((a) => a.id === editing);
  return (
    <Page title="Addresses" description="Stored encrypted. A giver sees one only after accepting your shipment." narrow
      actions={editing === null && !!addresses?.length && <Button onClick={() => setEditing('new')}>Add address</Button>}>
      {addresses === undefined ? <Loading /> : editing !== null ? (
        <AddressForm key={editing} initial={current} onSaved={() => setEditing(null)} onCancel={() => setEditing(null)} />
      ) : addresses.length === 0 ? (
        <Empty title="No saved addresses" text="Add one to order shipped books." action={<Button variant="outline" onClick={() => setEditing('new')}>Add address</Button>} />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {addresses.map((a) => (
            <li key={a.id} className="flex flex-col gap-2 rounded-xl border p-4">
              <p className="flex items-center gap-2 font-medium">{a.label}{a.isDefault && <Badge variant="secondary">Default</Badge>}</p>
              <p>{a.name}, {a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} {a.zip}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => setEditing(a.id)}>Edit</Button>
                {!a.isDefault && (
                  <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => save({ id: a.id, makeDefault: true, address: { label: a.label, name: a.name, line1: a.line1, line2: a.line2, city: a.city, state: a.state, zip: a.zip } }), 'Default updated.')}>Set default</Button>
                )}
                <AlertDialog>
                  <AlertDialogTrigger asChild><Button variant="ghost" size="sm">Delete</Button></AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader><AlertDialogTitle>Delete this address?</AlertDialogTitle><AlertDialogDescription>Orders already placed keep their own copy.</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter><AlertDialogCancel>Keep</AlertDialogCancel><AlertDialogAction onClick={() => run(() => remove({ id: a.id }), 'Address deleted.')}>Delete</AlertDialogAction></AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
