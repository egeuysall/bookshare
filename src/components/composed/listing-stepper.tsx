'use client';

import { useAction, useMutation, useQuery } from 'convex/react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useRun } from '@/lib/use-run';
import { AGE_LEVELS, CATEGORIES, CONDITION_HELP, CONDITIONS, label, LANGUAGES, SIZES, US_STATES, type SizeKey } from '@/schema/enums';
import { listingSchema, type ListingInput } from '@/schema/forms';
import { Cover } from './book-card';
import { PhotoUpload, type Photo } from './photo-upload';
import { Empty, Loading } from './states';
import { SelectField, TextField } from './text-field';

const STEPS = ['ISBN', 'Details', 'Photos', 'Delivery', 'Quantity', 'Preview'];
const FIELDS: Array<Array<keyof ListingInput>> = [
  ['isbn'], ['title', 'author', 'language', 'categories', 'ageLevel', 'condition', 'description', 'size', 'weightOz'], [],
  ['canShip', 'canPickup', 'meetingPlaces', 'pickupCity', 'giverPaysPostage'], ['quantity'], [],
];
const BLANK: ListingInput = {
  isbn: '', title: '', author: '', language: 'English', categories: [], ageLevel: 'adult', condition: 'good', description: '',
  size: 'paperback', weightOz: SIZES.paperback, canShip: true, canPickup: false, meetingPlaces: '', pickupCity: '', pickupState: '',
  giverPaysPostage: false, quantity: 1,
};

type Props = { edit?: { id: Id<'books'>; listing: ListingInput; photos: Photo[] } };

export function ListingStepper({ edit }: Props) {
  const me = useQuery(api.users.me);
  const create = useMutation(api.books.create);
  const update = useMutation(api.books.update);
  const lookup = useAction(api.isbn.lookup);
  const router = useRouter();
  const [run, pending] = useRun();
  const [looking, setLooking] = useState(false);
  // The quantity as the form opened. `edit` is live, so reading it at save time would hide claims.
  const [quantityWas] = useState(edit?.listing.quantity ?? 0);
  const [submitted, setSubmitted] = useState(false);
  const [step, setStep] = useState(0);
  const [value, setValue] = useState<ListingInput>(edit?.listing ?? BLANK);
  const [photos, setPhotos] = useState<Photo[]>(edit?.photos ?? []);
  const [errors, setErrors] = useState<Partial<Record<keyof ListingInput, string>>>({});

  if (me === undefined) return <Loading />;
  if (me && !me.area) {
    return <Empty title="Add your city and state first" text="Listings show where books ship from. Only city and state are public." href={{ to: '/account', label: 'Open account' }} />;
  }
  const set = <K extends keyof ListingInput>(k: K, v: ListingInput[K]) => setValue((s) => ({ ...s, [k]: v }));

  /** Validates only the fields on the current step, or one field on blur. */
  const check = (fields: Array<keyof ListingInput>): boolean => {
    const result = listingSchema.safeParse(value);
    const found: Partial<Record<keyof ListingInput, string>> = {};
    if (!result.success) for (const issue of result.error.issues) {
      const key = issue.path[0] as keyof ListingInput;
      if (fields.includes(key)) found[key] ??= issue.message;
    }
    setErrors((e) => ({ ...Object.fromEntries(Object.entries(e).filter(([k]) => !fields.includes(k as keyof ListingInput))), ...found }));
    return Object.keys(found).length === 0;
  };
  const text = (k: 'title' | 'author' | 'meetingPlaces' | 'pickupCity', title: string, help?: string) => (
    <TextField id={k} label={title} help={help} value={value[k]} error={errors[k]} onChange={(e) => set(k, e.target.value)} onBlur={() => check([k])} />
  );

  async function findIsbn() {
    if (!check(['isbn']) || !value.isbn) return;
    setLooking(true);
    await run(async () => {
      const found = await lookup({ isbn: value.isbn });
      if (found) {
        setValue((s) => ({ ...s, title: found.title, author: found.author }));
        const cover = found.cover;
        // The cover is only a starting point: it never replaces photos the giver added.
        if (cover) setPhotos((current) => (current.length ? current : [cover]));
        toast.success(`Found on ${found.source}${cover ? ', with a cover' : ''}. You can edit everything.`);
        setStep(1);
      } else toast.info('No match. Enter the details yourself.');
    });
    setLooking(false);
  }

  const submit = () => run(async () => {
    const listing = listingSchema.parse(value);
    const photoIds = photos.map((p) => p.id);
    if (edit) {
      await update({ id: edit.id, listing, photoIds, quantityWas });
      toast.success('Listing updated.');
    } else {
      const result = await create({ listing, photoIds });
      toast.success(result.status === 'available' ? 'Your listing is live.' : 'Sent for review. New givers are checked first.');
    }
    setSubmitted(true);
    router.push('/give');
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p aria-live="polite" className="text-sm text-muted-foreground">Step {step + 1} of {STEPS.length}: {STEPS[step]}</p>
        <Progress value={((step + 1) / STEPS.length) * 100} aria-label="Listing progress" />
      </div>
      {step === 0 && (
        <div className="flex flex-col gap-4">
          <TextField id="isbn" label="ISBN (optional)" inputMode="numeric" className="font-mono" value={value.isbn} error={errors.isbn}
            help="Found near the barcode. Skip it to type the details yourself." onChange={(e) => set('isbn', e.target.value)} />
          <Button type="button" variant="outline" className="self-start" disabled={!value.isbn || looking} onClick={findIsbn}>{looking ? 'Looking up' : 'Look up ISBN'}</Button>
        </div>
      )}
      {step === 1 && (
        <div className="flex flex-col gap-4">
          {text('title', 'Title')}
          {text('author', 'Author')}
          <SelectField id="language" label="Language" value={value.language} onChange={(v) => set('language', v as ListingInput['language'])} options={LANGUAGES} />
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Categories (up to 4)</legend>
            <div className="grid gap-x-4 sm:grid-cols-2">
              {Object.entries(CATEGORIES).flatMap(([parent, subs]) => [parent, ...subs]).map((c) => (
                <Label key={c} className="flex min-h-11 items-center gap-3 font-normal md:min-h-8">
                  <Checkbox checked={value.categories.includes(c)} onCheckedChange={(on) => set('categories', on ? [...value.categories, c] : value.categories.filter((x) => x !== c))} />
                  {label(c)}
                </Label>
              ))}
            </div>
            {errors.categories && <FieldError>{errors.categories}</FieldError>}
          </fieldset>
          <SelectField id="age" label="Age level" value={value.ageLevel} onChange={(v) => set('ageLevel', v as ListingInput['ageLevel'])} options={AGE_LEVELS.map((a) => ({ value: a, label: label(a) }))} />
          <SelectField id="condition" label="Condition" value={value.condition} help={CONDITION_HELP[value.condition]} onChange={(v) => set('condition', v as ListingInput['condition'])} options={CONDITIONS.map((a) => ({ value: a, label: label(a) }))} />
          <Field>
            <FieldLabel htmlFor="description">Description (optional)</FieldLabel>
            <Textarea id="description" maxLength={2000} value={value.description} onChange={(e) => set('description', e.target.value)} />
            <FieldDescription>Describe wear, edition or notes. Do not include contact details.</FieldDescription>
          </Field>
          <SelectField id="size" label="Size" value={value.size} onChange={(v) => setValue((s) => ({ ...s, size: v as SizeKey, weightOz: SIZES[v as SizeKey] }))} options={Object.keys(SIZES).map((s) => ({ value: s, label: label(s) }))} />
          <TextField id="weight" label="Weight in ounces" type="number" min={1} value={Number.isNaN(value.weightOz) ? '' : value.weightOz} error={errors.weightOz}
            help="Filled from the size. Enter the exact weight if you know it." onChange={(e) => set('weightOz', e.target.valueAsNumber)} onBlur={() => check(['weightOz'])} />
        </div>
      )}
      {step === 2 && (
        <div className="flex flex-col gap-4">
          <p className="text-muted-foreground">A cover found by ISBN shows the edition, not your copy. Add your own photos so people can see its condition.</p>
          <PhotoUpload photos={photos} onChange={setPhotos} />
        </div>
      )}
      {step === 3 && (
        <div className="flex flex-col gap-4">
          <Label className="flex min-h-11 items-center gap-3 font-normal"><Checkbox checked={value.canShip} onCheckedChange={(v) => set('canShip', v === true)} />I can ship it</Label>
          <Label className="flex min-h-11 items-center gap-3 font-normal"><Checkbox checked={value.canPickup} onCheckedChange={(v) => setValue((s) => ({ ...s, canPickup: v === true, pickupCity: s.pickupCity || me?.area?.city || '', pickupState: s.pickupState || me?.area?.state || '' }))} />Local pickup</Label>
          {errors.canShip && <FieldError>{errors.canShip}</FieldError>}
          {value.canPickup && (
            <>
              {text('pickupCity', 'Pickup city')}
              <SelectField id="pickupState" label="Pickup state" value={value.pickupState} onChange={(v) => set('pickupState', v)} options={US_STATES} />
              {text('meetingPlaces', 'Allowed public meeting places', 'For example: library front desk, police station lobby. Never a home address.')}
            </>
          )}
          {value.canShip && (
            <Label className="flex min-h-11 items-center gap-3 font-normal">
              <Switch checked={value.giverPaysPostage} onCheckedChange={(v) => set('giverPaysPostage', v)} />I will pay postage myself
            </Label>
          )}
        </div>
      )}
      {step === 4 && (
        <TextField id="quantity" label="How many copies" type="number" min={1} value={Number.isNaN(value.quantity) ? '' : value.quantity} error={errors.quantity}
          onChange={(e) => set('quantity', e.target.valueAsNumber)} onBlur={() => check(['quantity'])} />
      )}
      {step === 5 && (
        <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
          <Cover src={photos[0]?.url ?? null} title={value.title} className="w-40" />
          <dl className="flex flex-col gap-2">
            {[
              ['Title', value.title], ['Author', value.author], ['ISBN', value.isbn || 'None'], ['Language', value.language],
              ['Categories', value.categories.map(label).join(', ')], ['Condition', label(value.condition)],
              ['Weight', `${value.weightOz} oz`], ['Photos', String(photos.length)], ['Quantity', String(value.quantity)],
              ['Delivery', [value.canShip && (value.giverPaysPostage ? 'Ship, you pay postage' : 'Ship, shipping fund pays'), value.canPickup && `Pickup in ${value.pickupCity}`].filter(Boolean).join('; ')],
            ].map(([k, v]) => <div key={k}><dt className="text-sm text-muted-foreground">{k}</dt><dd>{v}</dd></div>)}
          </dl>
        </div>
      )}
      <div className="flex gap-2">
        {step > 0 && <Button type="button" variant="ghost" onClick={() => setStep(step - 1)}>Back</Button>}
        {step < STEPS.length - 1 ? (
          <Button type="button" onClick={() => { if (check(FIELDS[step]!)) setStep(step + 1); }}>Continue</Button>
        ) : (
          <Button type="button" disabled={pending || submitted} onClick={submit}>{edit ? 'Save changes' : 'Submit listing'}</Button>
        )}
      </div>
    </div>
  );
}
