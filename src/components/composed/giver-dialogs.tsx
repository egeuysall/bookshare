'use client';

import { useMutation } from 'convex/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { errorMessage } from '@/lib/format';
import { useRun } from '@/lib/use-run';
import { CARRIERS, type Carrier } from '@/schema/enums';
import { shipSchema } from '@/schema/forms';
import { checkImage, useUpload } from './photo-upload';
import { SelectField, TextField } from './text-field';

export function ShipDialog({ id }: { id: Id<'shipments'> }) {
  const ship = useMutation(api.shipments.markShipped);
  const upload = useUpload();
  const [run, pending] = useRun();
  const [open, setOpen] = useState(false);
  const [carrier, setCarrier] = useState('');
  const [tracking, setTracking] = useState('');
  const [postage, setPostage] = useState('');
  const [receipt, setReceipt] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button>Mark shipped</Button></DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Mark shipped</DialogTitle><DialogDescription>Enter what is on your postage receipt.</DialogDescription></DialogHeader>
        <form noValidate className="flex flex-col gap-4" onSubmit={async (e) => {
          e.preventDefault();
          const parsed = shipSchema.safeParse({ carrier, tracking, postage });
          const found: Record<string, string> = {};
          if (!parsed.success) for (const i of parsed.error.issues) found[String(i.path[0])] ??= i.message;
          const bad = receipt && checkImage(receipt);
          if (bad) found.receipt = bad;
          setErrors(found);
          if (!parsed.success || bad) return;
          if (await run(async () => ship({ id, ...parsed.data, receiptId: receipt ? await upload(receipt) : undefined }), 'Marked as shipped.')) setOpen(false);
        }}>
          <SelectField id="carrier" label="Carrier" value={carrier} onChange={(v) => setCarrier(v as Carrier)} options={CARRIERS} error={errors.carrier} />
          <TextField id="tracking" label="Tracking number" className="font-mono" value={tracking} onChange={(e) => setTracking(e.target.value)} error={errors.tracking} />
          <TextField id="postage" label="Actual postage in dollars" inputMode="decimal" value={postage} onChange={(e) => setPostage(e.target.value)} error={errors.postage} />
          <Field>
            <FieldLabel htmlFor="receipt">Receipt photo (optional)</FieldLabel>
            <Input id="receipt" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setReceipt(e.target.files?.[0] ?? null)} />
            {errors.receipt && <FieldError>{errors.receipt}</FieldError>}
          </Field>
          <Button type="submit" disabled={pending}>Save shipment</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type Slot = { day: Date | undefined; time: string; place: string };

export function SlotsForm({ id, places }: { id: Id<'shipments'>; places: string }) {
  const propose = useMutation(api.shipments.proposeSlots);
  const [run, pending] = useRun();
  const [slots, setSlots] = useState<Slot[]>([{ day: undefined, time: '12:00', place: places }]);
  const [error, setError] = useState('');
  const set = (i: number, patch: Partial<Slot>) => setSlots(slots.map((s, n) => (n === i ? { ...s, ...patch } : s)));
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => {
      e.preventDefault();
      const out = slots.map((s) => {
        if (!s.day || !s.time || !s.place.trim()) return null;
        const at = new Date(s.day);
        const [h, m] = s.time.split(':').map(Number);
        at.setHours(h!, m!, 0, 0);
        return at.getTime() > Date.now() ? { at: at.getTime(), place: s.place } : null;
      });
      if (out.some((x) => !x)) return setError('Each time needs a future date, a time and a public meeting place.');
      setError('');
      void run(() => propose({ id, slots: out as Array<{ at: number; place: string }> }), 'Times sent to the receiver.');
    }}>
      <h3 className="font-medium">Propose 1 to 3 pickup times</h3>
      {slots.map((s, i) => (
        <fieldset key={i} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[auto_auto_1fr]">
          <legend className="px-1 text-sm font-medium">Time {i + 1}</legend>
          <Popover>
            <PopoverTrigger asChild><Button type="button" variant="outline">{s.day ? s.day.toLocaleDateString('en-US') : 'Pick a date'}</Button></PopoverTrigger>
            <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={s.day} onSelect={(day) => set(i, { day })} disabled={{ before: new Date() }} /></PopoverContent>
          </Popover>
          <Input type="time" aria-label={`Time ${i + 1} hour`} value={s.time} onChange={(e) => set(i, { time: e.target.value })} />
          <Input aria-label={`Time ${i + 1} meeting place`} placeholder="Public meeting place" value={s.place} onChange={(e) => set(i, { place: e.target.value })} />
        </fieldset>
      ))}
      {error && <FieldError>{error}</FieldError>}
      <div className="flex flex-wrap gap-2">
        {slots.length < 3 && <Button type="button" variant="ghost" onClick={() => setSlots([...slots, { day: undefined, time: '12:00', place: places }])}>Add another time</Button>}
        {slots.length > 1 && <Button type="button" variant="ghost" onClick={() => setSlots(slots.slice(0, -1))}>Remove last</Button>}
        <Button type="submit" disabled={pending}>Send times</Button>
      </div>
    </form>
  );
}

export function CodeForm({ id }: { id: Id<'shipments'> }) {
  const enter = useMutation(api.shipments.enterPickupCode);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  return (
    <form className="flex flex-col gap-3" onSubmit={async (e) => {
      e.preventDefault();
      setPending(true);
      try {
        const result = await enter({ id, code });
        if (result.ok) toast.success(result.message);
        else { setMessage(result.message); setCode(''); }
      } catch (error) {
        toast.error(errorMessage(error));
      } finally {
        setPending(false);
      }
    }}>
      <FieldLabel htmlFor="pickup-code">Enter pickup code</FieldLabel>
      <InputOTP id="pickup-code" maxLength={6} value={code} onChange={setCode} inputMode="numeric">
        <InputOTPGroup>{[0, 1, 2, 3, 4, 5].map((i) => <InputOTPSlot key={i} index={i} className="size-11 font-mono" />)}</InputOTPGroup>
      </InputOTP>
      <p className="text-sm text-muted-foreground">Ask the receiver for it when you hand over the books.</p>
      {message && <FieldError>{message}</FieldError>}
      <Button type="submit" className="self-start" disabled={code.length !== 6 || pending}>Confirm pickup</Button>
    </form>
  );
}
