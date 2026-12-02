'use client';

import { useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { useState } from 'react';
import { api } from '../../../../convex/_generated/api';
import { checkImage, useUpload } from '@/components/composed/photo-upload';
import { Loading, Page } from '@/components/composed/states';
import { TextField } from '@/components/composed/text-field';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { useRun } from '@/lib/use-run';

type Sponsor = FunctionReturnType<typeof api.admin.sponsorList>[number];

function SponsorForm({ s }: { s?: Sponsor }) {
  const save = useMutation(api.admin.saveSponsor);
  const upload = useUpload();
  const [run, pending] = useRun();
  const [v, setV] = useState({ name: s?.name ?? '', clerkOrgId: s?.clerkOrgId ?? '', url: s?.url ?? '', order: String(s?.displayOrder ?? 100), approved: s?.approved ?? false });
  const [logo, setLogo] = useState<File | null>(null);
  const id = s?.id ?? 'new';
  return (
    <form className="flex flex-col gap-3 rounded-xl border p-4" onSubmit={(e) => {
      e.preventDefault();
      const bad = logo && checkImage(logo);
      if (bad) return void toast.error(bad);
      void run(async () => save({ id: s?.id, name: v.name, clerkOrgId: v.clerkOrgId, url: v.url, displayOrder: Number(v.order), approved: v.approved, logoId: logo ? await upload(logo) : undefined }), 'Sponsor saved.');
    }}>
      <h2 className="text-xl">{s ? s.name : 'Link a Clerk organization'}</h2>
      {s && <p className="text-sm text-muted-foreground">Plan {s.status}. The logo shows only while the plan is active and approved.</p>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {s?.logo && <img src={s.logo} alt={`${s.name} logo`} className="h-12 self-start object-contain" />}
      <TextField id={`${id}-name`} label="Name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
      <TextField id={`${id}-org`} label="Clerk organization id" className="font-mono" value={v.clerkOrgId} onChange={(e) => setV({ ...v, clerkOrgId: e.target.value })} />
      <TextField id={`${id}-url`} label="Website (https)" value={v.url} onChange={(e) => setV({ ...v, url: e.target.value })} />
      <TextField id={`${id}-order`} label="Display order" type="number" value={v.order} onChange={(e) => setV({ ...v, order: e.target.value })} />
      <Field><FieldLabel htmlFor={`${id}-logo`}>Logo image</FieldLabel><Input id={`${id}-logo`} type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setLogo(e.target.files?.[0] ?? null)} /></Field>
      <Label className="flex min-h-11 items-center gap-3 font-normal"><Switch checked={v.approved} onCheckedChange={(approved) => setV({ ...v, approved })} />Logo approved</Label>
      <Button type="submit" className="self-start" disabled={pending}>Save sponsor</Button>
    </form>
  );
}

export function Sponsors() {
  const rows = useQuery(api.admin.sponsorList);
  return (
    <Page title="Sponsors">
      {!rows ? <Loading /> : (
        <div className="flex flex-col gap-4">
          {rows.length === 0 && <p className="text-muted-foreground">No sponsors yet. They appear when an organization subscribes, or link one below.</p>}
          {rows.map((s) => <SponsorForm key={s.id} s={s} />)}
          <SponsorForm key={`new-${rows.length}`} />
        </div>
      )}
    </Page>
  );
}
