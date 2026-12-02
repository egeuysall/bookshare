'use client';

import { useMutation } from 'convex/react';
import { useState } from 'react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useRun } from '@/lib/use-run';
import { reviewSchema } from '@/schema/forms';
import { StarInput } from './rating';

const TAGS = {
  receiver: ['Matched the description', 'Good communication', 'Well packaged', 'On time'],
  giver: ['Responsive', 'Showed up', 'Confirmed delivery', 'Friendly'],
};

export function ReviewForm({ shipmentId, role }: { shipmentId: Id<'shipments'>; role: 'receiver' | 'giver' }) {
  const submit = useMutation(api.reviews.submit);
  const [run, pending] = useRun();
  const [stars, setStars] = useState(0);
  const [text, setText] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [error, setError] = useState('');
  return (
    <form
      className="flex max-w-xl flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = reviewSchema.safeParse({ stars, text, tags });
        if (!parsed.success) return setError(parsed.error.issues[0]!.message);
        setError('');
        void run(() => submit({ shipmentId, ...parsed.data }), 'Review sent. It appears when both reviews are in.');
      }}
    >
      <h3 className="font-medium">Review the {role === 'receiver' ? 'giver' : 'receiver'}</h3>
      <Field>
        <FieldLabel>Rating</FieldLabel>
        <StarInput value={stars} onChange={setStars} />
        {error && <FieldError>{error}</FieldError>}
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">What went well</legend>
        {TAGS[role].map((tag) => (
          <Label key={tag} className="flex min-h-11 items-center gap-3 md:min-h-8">
            <Checkbox checked={tags.includes(tag)} onCheckedChange={(on) => setTags(on ? [...tags, tag] : tags.filter((t) => t !== tag))} />
            {tag}
          </Label>
        ))}
      </fieldset>
      <Field>
        <FieldLabel htmlFor={`review-${shipmentId}`}>Comment (optional)</FieldLabel>
        <Textarea id={`review-${shipmentId}`} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} />
        <FieldDescription>{text.length}/500. Leave out emails, phone numbers and addresses.</FieldDescription>
      </Field>
      <Button type="submit" className="self-start" disabled={pending}>Send review</Button>
    </form>
  );
}
