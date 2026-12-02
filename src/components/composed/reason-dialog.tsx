'use client';

import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { useRun } from '@/lib/use-run';

type Props = {
  trigger: ReactNode; title: string; description: string; fieldLabel: string; confirm: string; success: string;
  onConfirm: (text: string) => Promise<unknown>; required?: boolean;
};

/** A confirmation that collects a reason or note before running an action. */
export function ReasonDialog({ trigger, title, description, fieldLabel, confirm, success, onConfirm, required = true }: Props) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [run, pending] = useRun();
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(''); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (required && !text.trim()) return setError(`Enter ${fieldLabel.toLowerCase()}.`);
            if (await run(() => onConfirm(text), success)) {
              setOpen(false);
              setText('');
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="reason-text">{fieldLabel}{required ? '' : ' (optional)'}</FieldLabel>
            <Textarea id="reason-text" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} />
            {error && <FieldError>{error}</FieldError>}
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Close</Button>
            <Button type="submit" disabled={pending}>{confirm}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
