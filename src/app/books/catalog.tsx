'use client';

import { useQuery } from 'convex/react';
import { Cancel01Icon } from '@hugeicons/core-free-icons';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { api } from '../../../convex/_generated/api';
import { BookGrid } from '@/components/composed/book-card';
import { chipText, FacetMenu, FacetOptions, FACETS, type FacetKey } from '@/components/composed/catalog-filters';
import { Empty, Loading, Page } from '@/components/composed/states';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { CATEGORIES, label } from '@/schema/enums';

const PAGE = 24;
const KEYS = ['category', 'language', 'age', 'condition', 'delivery', 'rating'] as const;

export function Catalog() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();

  // All filter, sort and paging state lives in the URL.
  const update = (change: (p: URLSearchParams) => void, keepCount = false) => {
    const next = new URLSearchParams(params.toString());
    change(next);
    if (!keepCount) next.delete('show');
    router.replace(next.size ? `${path}?${next}` : path, { scroll: false });
  };
  const q = params.get('q') ?? undefined;
  const sort = (params.get('sort') ?? 'newest') as 'newest' | 'closest' | 'rating';
  const show = Number(params.get('show') ?? PAGE) || PAGE;
  const result = useQuery(api.books.catalog, {
    q, sort, limit: show,
    categories: params.getAll('category'), languages: params.getAll('language'), ages: params.getAll('age'),
    conditions: params.getAll('condition'), delivery: params.getAll('delivery'),
    minRating: Number(params.get('rating')) || undefined,
  });
  // Keep the last results on screen while a new filter loads, so the page does not jump.
  const [last, setLast] = useState(result);
  if (result && result !== last) setLast(result);
  const data = result ?? last;

  const setFacet = (key: FacetKey, values: string[]) => update((p) => {
    p.delete(key);
    for (const v of values) p.append(key, v);
  });
  const chosen = params.getAll('category');
  const parent = Object.entries(CATEGORIES).find(([name, subs]) => chosen.includes(name) || subs.some((x) => chosen.includes(x)));
  const setCategories = (values: string[]) => update((p) => {
    p.delete('category');
    for (const v of values) p.append('category', v);
  });
  const active = [
    ...(q ? [{ key: 'q', value: q }] : []),
    ...KEYS.flatMap((key) => params.getAll(key).map((value) => ({ key, value }))),
  ];
  const remove = (key: string, value: string) => update((p) => {
    const rest = p.getAll(key).filter((v) => v !== value);
    p.delete(key);
    for (const v of rest) p.append(key, v);
  });
  const clearAll = () => router.replace(path, { scroll: false });
  const facetProps = (facet: (typeof FACETS)[number], idPrefix: string) => ({
    facet, idPrefix, selected: params.getAll(facet.key), counts: data?.facets[facet.key], onChange: setFacet,
  });
  const pill = (on: boolean, text: string, count: number | undefined, onClick: () => void) => (
    <Button key={text} size="sm" className="shrink-0" variant={on ? 'default' : 'secondary'} aria-pressed={on} onClick={onClick}>
      {text}{count !== undefined && <span className={on ? '' : 'text-muted-foreground'}>{count}</span>}
    </Button>
  );
  const sheetCount = active.filter((a) => a.key !== 'q' && a.key !== 'category').length;

  return (
    <Page title="Explore" description="Every book is free.">
      <div className="flex flex-col gap-4">
        <div role="group" aria-label="Categories" className="flex gap-2 overflow-x-auto pb-1">
          {pill(chosen.length === 0, 'All', undefined, () => setCategories([]))}
          {Object.keys(CATEGORIES).map((c) => pill(parent?.[0] === c, label(c), data?.facets.category[c] ?? 0, () => setCategories(parent?.[0] === c ? [] : [c])))}
        </div>
        {parent && (
          <div role="group" aria-label={`${label(parent[0])} subcategories`} className="flex gap-2 overflow-x-auto pb-1">
            {parent[1].map((sub) => {
              const on = chosen.includes(sub);
              return pill(on, label(sub), data?.facets.category[sub] ?? 0, () => {
                const subs = chosen.filter((x) => x !== parent[0] && x !== sub);
                const next = on ? subs : [...subs, sub];
                setCategories(next.length ? next : [parent[0]]);
              });
            })}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 border-y py-3">
          <div className="hidden flex-wrap gap-2 md:flex">
            {FACETS.map((f) => <FacetMenu key={f.key} {...facetProps(f, 'menu')} />)}
          </div>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant={sheetCount ? 'default' : 'outline'} className="md:hidden">Filters{sheetCount > 0 && ` (${sheetCount})`}</Button>
            </SheetTrigger>
            <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Filters</SheetTitle>
                <SheetDescription>{data ? `${data.total} books match.` : 'Results update as you choose.'}</SheetDescription>
              </SheetHeader>
              <div className="flex flex-col gap-6 px-4 pb-8">
                {FACETS.map((f) => (
                  <fieldset key={f.key} className="flex flex-col border-b pb-4">
                    <legend className="mb-2 font-medium">{f.title}</legend>
                    <FacetOptions {...facetProps(f, 'sheet')} />
                  </fieldset>
                ))}
              </div>
            </SheetContent>
          </Sheet>
          <div className="ml-auto">
            <Select value={sort} onValueChange={(v) => update((p) => p.set('sort', v))}>
              <SelectTrigger aria-label="Sort"><SelectValue /></SelectTrigger>
              <SelectContent position="popper" align="end">
                <SelectItem value="newest">Newest</SelectItem>
                <SelectItem value="closest">Closest</SelectItem>
                <SelectItem value="rating">Best rated giver</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p role="status" className="mr-2 text-sm text-muted-foreground">
            {result ? `${result.total} ${result.total === 1 ? 'result' : 'results'}` : 'Searching'}
          </p>
          {active.map((a) => (
            <Button key={`${a.key}-${a.value}`} variant="secondary" size="sm" onClick={() => remove(a.key, a.value)}
              aria-label={`Remove filter ${a.key === 'q' ? a.value : chipText(a.key, a.value)}`}>
              {a.key === 'q' ? `Search: ${a.value}` : chipText(a.key, a.value)}<Icon icon={Cancel01Icon} />
            </Button>
          ))}
          {active.length > 0 && <Button variant="ghost" size="sm" onClick={clearAll}>Clear all</Button>}
        </div>
        {sort === 'closest' && data && !data.hasArea && (
          <p className="text-sm text-muted-foreground">Add your city and state in your account to sort by distance.</p>
        )}
        {data === undefined ? <Loading /> : data.books.length === 0 && active.length === 0 ? (
          <Empty title="No books listed yet" text="Books appear here as soon as people list them." href={{ to: '/give/new', label: 'List a book' }} />
        ) : data.books.length === 0 ? (
          <Empty
            title="No books found"
            text="No books match this search and these filters."
            action={<Button variant="outline" onClick={clearAll}>Clear search and filters</Button>}
          />
        ) : (
          <div className="flex flex-col gap-8" aria-busy={!result}>
            <BookGrid books={data.books} />
            {data.hasMore && (
              <Button variant="outline" className="self-center" onClick={() => update((p) => p.set('show', String(show + PAGE)), true)}>
                Load more
              </Button>
            )}
          </div>
        )}
      </div>
    </Page>
  );
}
