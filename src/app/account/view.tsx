'use client';

import { useMutation, useQuery } from 'convex/react';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '../../../convex/_generated/api';
import { Loading, Page } from '@/components/composed/states';
import { SelectField, TextField } from '@/components/composed/text-field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useRun } from '@/lib/use-run';
import { label, US_STATES } from '@/schema/enums';
import { areaSchema } from '@/schema/forms';

type Me = NonNullable<ReturnType<typeof useQuery<typeof api.users.me>>>;

function Profile({ me }: { me: Me }) {
  const update = useMutation(api.users.updateProfile);
  const [run, pending] = useRun();
  const [name, setName] = useState(me.displayName);
  const [city, setCity] = useState(me.area?.city ?? '');
  const [state, setState] = useState<string>(me.area?.state ?? '');
  const [supporterPublic, setSupporterPublic] = useState(me.supporterPublic);
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <form
      noValidate className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const next: Record<string, string> = {};
        if (!name.trim()) next.name = 'Enter your name';
        const area = city || state ? areaSchema.safeParse({ city, state }) : null;
        if (area && !area.success) for (const i of area.error.issues) next[String(i.path[0])] = i.message;
        setErrors(next);
        if (Object.keys(next).length) return;
        void run(() => update({ displayName: name, area: area?.success ? area.data : undefined, supporterPublic }), 'Profile saved.');
      }}
    >
      <h2 className="text-xl">Profile</h2>
      <TextField id="name" label="Name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} help="Reviews show your first name and last initial only." />
      <TextField id="city" label="City" value={city} onChange={(e) => setCity(e.target.value)} error={errors.city} help="Public pages show city and state only." />
      <SelectField id="state" label="State" value={state} onChange={setState} options={US_STATES} error={errors.state} />
      <Label className="flex min-h-11 items-center gap-3 font-normal">
        <Checkbox checked={supporterPublic} onCheckedChange={(v) => setSupporterPublic(v === true)} />Show my name on the supporters page if I support
      </Label>
      <Button type="submit" className="self-start" disabled={pending}>Save profile</Button>
    </form>
  );
}

function Organization({ me }: { me: Me }) {
  const save = useMutation(api.users.saveOrganization);
  const [run, pending] = useRun();
  const [name, setName] = useState(me.organization?.name ?? '');
  const [type, setType] = useState(me.organization?.type ?? '');
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void run(() => save({ name, type }), 'Organization saved.'); }}>
      <h2 className="text-xl">Giving as an organization (optional)</h2>
      <p className="text-muted-foreground">Libraries, schools, churches, publishers and stores can list under their own name and upload a CSV.</p>
      <TextField id="org-name" label="Organization name" value={name} onChange={(e) => setName(e.target.value)} />
      <SelectField id="org-type" label="Type" value={type} onChange={setType} options={['library', 'school', 'church', 'publisher', 'store'].map((v) => ({ value: v, label: label(v) }))} />
      <Button type="submit" className="self-start" disabled={pending || !name.trim() || !type}>Save organization</Button>
    </form>
  );
}

export function AccountView() {
  const me = useQuery(api.users.me);
  if (!me) return <Page title="Account"><Loading /></Page>;
  return (
    <Page title="Account">
      <nav aria-label="Account" className="mb-8 flex flex-wrap gap-2">
        {[['/account/addresses', 'Addresses'], ['/account/notifications', 'Notifications'], ['/account/billing', 'Billing']].map(([href, text]) => (
          <Button key={href} asChild variant="outline"><Link href={href!}>{text}</Link></Button>
        ))}
      </nav>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="rounded-xl border p-6"><Profile me={me} /></div>
        <div className="rounded-xl border p-6"><Organization me={me} /></div>
      </div>
    </Page>
  );
}
