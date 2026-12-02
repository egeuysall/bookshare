'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from 'convex/react';
import { Controller, useForm } from 'react-hook-form';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useRun } from '@/lib/use-run';
import { US_STATES } from '@/schema/enums';
import { addressSchema, type AddressInput } from '@/schema/forms';
import { SelectField, TextField } from './text-field';

type Props = {
  initial?: AddressInput & { id: Id<'addresses'>; isDefault: boolean };
  onSaved: (id: Id<'addresses'>) => void; onCancel?: () => void;
};

export function AddressForm({ initial, onSaved, onCancel }: Props) {
  const save = useMutation(api.users.saveAddress);
  const [run, pending] = useRun();
  const form = useForm<AddressInput & { makeDefault: boolean }>({
    // zod ignores the extra makeDefault key.
    resolver: zodResolver(addressSchema) as never,
    mode: 'onTouched',
    defaultValues: initial
      ? { label: initial.label, name: initial.name, line1: initial.line1, line2: initial.line2, city: initial.city, state: initial.state, zip: initial.zip, makeDefault: initial.isDefault }
      : { label: 'Home', name: '', line1: '', line2: '', city: '', state: '' as AddressInput['state'], zip: '', makeDefault: false },
  });
  const errors = form.formState.errors;
  const field = (name: 'label' | 'name' | 'line1' | 'line2' | 'city' | 'zip', text: string, autoComplete: string) => (
    <TextField id={`address-${name}`} label={text} autoComplete={autoComplete} error={errors[name]?.message} {...form.register(name)} />
  );
  return (
    <form
      noValidate
      className="flex w-full max-w-2xl flex-col gap-4"
      onSubmit={(e) => {
        // The checkbox is read separately because it is not part of the address schema.
        const makeDefault = form.getValues('makeDefault');
        void form.handleSubmit(async () => {
          const address = addressSchema.parse(form.getValues());
          await run(async () => onSaved(await save({ id: initial?.id, address, makeDefault })), 'Address saved.');
        })(e);
      }}
    >
      {field('label', 'Label', 'off')}
      {field('name', 'Recipient name', 'name')}
      {field('line1', 'Street address', 'address-line1')}
      {field('line2', 'Apartment or unit (optional)', 'address-line2')}
      {field('city', 'City', 'address-level2')}
      <Controller control={form.control} name="state" render={({ field: f }) => (
        <SelectField id="address-state" label="State" value={f.value} onChange={f.onChange} options={US_STATES} error={errors.state?.message} />
      )} />
      {field('zip', 'ZIP code', 'postal-code')}
      <Controller control={form.control} name="makeDefault" render={({ field: f }) => (
        <Label className="flex min-h-11 items-center gap-3 font-normal">
          <Checkbox checked={f.value} onCheckedChange={(v) => f.onChange(v === true)} />Use as my default address
        </Label>
      )} />
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>Save address</Button>
        {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Close</Button>}
      </div>
    </form>
  );
}
