'use client';

import type { ComponentProps, ReactNode } from 'react';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type TextProps = ComponentProps<typeof Input> & { id: string; label: string; help?: ReactNode; error?: string };

export function TextField({ id, label, help, error, ...props }: TextProps) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} aria-invalid={!!error} {...props} />
      {help && <FieldDescription>{help}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}

type SelectProps = {
  id: string; label: string; value: string; onChange: (v: string) => void; error?: string; help?: ReactNode;
  placeholder?: string; options: ReadonlyArray<string | { value: string; label: string }>;
};

export function SelectField({ id, label, value, onChange, error, help, placeholder = 'Choose', options }: SelectProps) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full" aria-invalid={!!error}><SelectValue placeholder={placeholder} /></SelectTrigger>
        <SelectContent position="popper" className="max-h-72">
          {options.map((o) => {
            const item = typeof o === 'string' ? { value: o, label: o } : o;
            return <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>;
          })}
        </SelectContent>
      </Select>
      {help && <FieldDescription>{help}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}
