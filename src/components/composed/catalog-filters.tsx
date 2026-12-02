'use client';

import { ArrowDown01Icon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { AGE_LEVELS, CONDITIONS, label, LANGUAGES } from '@/schema/enums';
import { Stars } from './rating';

export type FacetKey = 'delivery' | 'condition' | 'age' | 'language' | 'rating';
export type Facets = Record<FacetKey | 'category', Record<string, number>>;

type Option = { value: string; label: string };
const options = (values: readonly string[]): Option[] => values.map((v) => ({ value: v, label: label(v) }));

export const FACETS: Array<{ key: FacetKey; title: string; options: Option[] }> = [
  { key: 'delivery', title: 'Delivery', options: [{ value: 'pickup', label: 'Pickup near me' }, { value: 'ship', label: 'Shipping' }] },
  { key: 'condition', title: 'Condition', options: options(CONDITIONS) },
  { key: 'age', title: 'Age', options: options(AGE_LEVELS) },
  { key: 'language', title: 'Language', options: LANGUAGES.map((v) => ({ value: v, label: v })) },
  { key: 'rating', title: 'Rating', options: [{ value: '4', label: '4 stars and up' }, { value: '3', label: '3 stars and up' }] },
];

export function chipText(key: string, value: string): string {
  const found = FACETS.find((f) => f.key === key)?.options.find((o) => o.value === value);
  if (key === 'rating') return `Giver rated ${value} and up`;
  return found?.label ?? label(value);
}

type ListProps = {
  facet: (typeof FACETS)[number]; idPrefix: string; selected: string[]; counts?: Record<string, number>;
  onChange: (key: FacetKey, values: string[]) => void;
};

/** The options of one filter, each with how many books it would show. Empty options are disabled. */
export function FacetOptions({ facet, idPrefix, selected, counts, onChange }: ListProps) {
  // Languages nobody has listed are left out; the other lists are short enough to show whole.
  const shown = facet.key === 'language' ? facet.options.filter((o) => counts?.[o.value] || selected.includes(o.value)) : facet.options;
  const row = (o: Option, control: React.ReactNode) => {
    const n = counts?.[o.value] ?? 0;
    const off = n === 0 && !selected.includes(o.value);
    return (
      <Label key={o.value} htmlFor={`${idPrefix}-${facet.key}-${o.value}`} className={`flex min-h-11 items-center gap-3 font-normal md:min-h-9 ${off ? 'text-muted-foreground' : ''}`}>
        {control}
        {facet.key === 'rating' && <Stars value={Number(o.value)} />}
        <span className="flex-1">{facet.key === 'rating' ? 'and up' : o.label}</span>
        <span className="text-muted-foreground tabular-nums">{n}</span>
      </Label>
    );
  };
  const disabled = (v: string) => !counts?.[v] && !selected.includes(v);
  if (facet.key === 'rating') {
    return (
      <div className="flex flex-col">
        <RadioGroup value={selected[0] ?? ''} onValueChange={(v) => onChange('rating', [v])} aria-label="Minimum giver rating" className="gap-0">
          {shown.map((o) => row(o, <RadioGroupItem id={`${idPrefix}-rating-${o.value}`} value={o.value} disabled={disabled(o.value)} aria-label={o.label} />))}
        </RadioGroup>
        <p className="pt-2 text-sm text-muted-foreground">Givers get a rating after 3 published reviews.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col">
      {shown.length === 0 && <p className="text-sm text-muted-foreground">Nothing to choose yet.</p>}
      {shown.map((o) => row(o, (
        <Checkbox id={`${idPrefix}-${facet.key}-${o.value}`} checked={selected.includes(o.value)} disabled={disabled(o.value)}
          onCheckedChange={(on) => onChange(facet.key, on === true ? [...selected, o.value] : selected.filter((v) => v !== o.value))} />
      )))}
    </div>
  );
}

/** One dropdown button per filter, for pointer screens. */
export function FacetMenu(props: ListProps) {
  const n = props.selected.length;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant={n ? 'default' : 'outline'}>
          {props.facet.title}{n > 0 && ` (${n})`}<Icon icon={ArrowDown01Icon} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72">
        <FacetOptions {...props} />
        {n > 0 && <Button variant="ghost" size="sm" onClick={() => props.onChange(props.facet.key, [])}>Clear {props.facet.title.toLowerCase()}</Button>}
      </PopoverContent>
    </Popover>
  );
}
