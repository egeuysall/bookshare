'use client';

import { useMutation } from 'convex/react';
import { useState } from 'react';
import { api } from '../../../convex/_generated/api';
import { TextField } from '@/components/composed/text-field';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { useRun } from '@/lib/use-run';

export function ReportForm() {
  const report = useMutation(api.community.report);
  const [run, pending] = useRun();
  const [about, setAbout] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  return (
    <form className="flex flex-col gap-4" onSubmit={async (e) => {
      e.preventDefault();
      if (reason.trim().length < 5) return setError('Tell us what is wrong.');
      setError('');
      if (await run(() => report({ targetType: 'other', targetId: about, reason }), 'Report sent.')) { setAbout(''); setReason(''); }
    }}>
      <TextField id="about" label="What is this about (optional)" help="A link or order number helps." value={about} onChange={(e) => setAbout(e.target.value)} />
      <Field>
        <FieldLabel htmlFor="reason">What is wrong</FieldLabel>
        <Textarea id="reason" maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        {error && <FieldError>{error}</FieldError>}
      </Field>
      <Button type="submit" className="self-start" disabled={pending}>Send report</Button>
    </form>
  );
}
