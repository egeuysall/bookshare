'use client';

import { useQuery } from 'convex/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api } from '../../../convex/_generated/api';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { label } from '@/schema/enums';

export function SearchBox() {
  const router = useRouter();
  const params = useSearchParams();
  const query = params.get('q') ?? '';
  const [value, setValue] = useState(query);
  // Removing the search chip or going back changes the URL; the box follows it.
  const [seen, setSeen] = useState(query);
  if (seen !== query) {
    setSeen(query);
    setValue(query);
  }
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const id = setTimeout(() => setTerm(value.trim()), 200);
    return () => clearTimeout(id);
  }, [value]);
  const found = useQuery(api.books.suggest, term.length >= 2 ? { q: term } : 'skip');
  const go = (href: string) => {
    setOpen(false);
    root.current?.querySelector('input')?.blur();
    router.push(href);
  };
  const show = open && value.trim().length >= 2;

  return (
    <div
      ref={root}
      className="relative w-full"
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
    >
      <Command shouldFilter={false} loop label="Search books" className="overflow-visible rounded-lg! border p-0">
        <div className="flex items-center [&_[data-slot=command-input-wrapper]]:w-full [&_[data-slot=command-input-wrapper]]:p-0">
          <CommandInput
            value={value}
            placeholder="Search titles, authors, categories"
            onFocus={() => setOpen(true)}
            onValueChange={(v) => { setValue(v); setOpen(true); }}
            aria-expanded={show}
          />
        </div>
        {/* Always mounted so the input's aria-controls points at a real element. */}
        <CommandList hidden={!show} className="absolute inset-x-0 top-full z-50 mt-1 max-h-96 rounded-lg border bg-popover p-1 shadow-md">
          {show && (<>
            <CommandGroup>
              {/* First item, so Enter runs the search unless the arrows moved. */}
              <CommandItem value="run-search" onSelect={() => go(`/books?q=${encodeURIComponent(value.trim())}`)}>
                Search for &quot;{value.trim()}&quot;
              </CommandItem>
            </CommandGroup>
            {found === undefined && <p role="status" className="p-2 text-sm text-muted-foreground">Searching</p>}
            {found && !found.titles.length && !found.authors.length && !found.categories.length && (
              <CommandEmpty>No suggestions.</CommandEmpty>
            )}
            {found && found.titles.length > 0 && (
              <CommandGroup heading="Titles">
                {found.titles.map((t) => (
                  <CommandItem key={t.id} value={`book-${t.id}`} onSelect={() => go(`/books/${t.id}`)}>
                    <span className="truncate">{t.title}</span>
                    <span className="truncate text-muted-foreground">{t.author}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {found && found.authors.length > 0 && (
              <CommandGroup heading="Authors">
                {found.authors.map((a) => (
                  <CommandItem key={a} value={`author-${a}`} onSelect={() => go(`/books?q=${encodeURIComponent(a)}`)}>{a}</CommandItem>
                ))}
              </CommandGroup>
            )}
            {found && found.categories.length > 0 && (
              <CommandGroup heading="Categories">
                {found.categories.map((c) => (
                  <CommandItem key={c} value={`cat-${c}`} onSelect={() => go(`/books?category=${c}`)}>{label(c)}</CommandItem>
                ))}
              </CommandGroup>
            )}
          </>)}
        </CommandList>
      </Command>
    </div>
  );
}
