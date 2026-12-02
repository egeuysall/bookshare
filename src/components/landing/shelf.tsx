'use client';

import { useQuery } from 'convex/react';
import Link from 'next/link';
import { api } from '../../../convex/_generated/api';
import { Cover } from '@/components/composed/book-card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

type Props = { title: string; tone: string; category?: string };

/** One colored shelf of real listings. An empty shelf stays, and says so, instead of showing made-up books. */
export function Shelf({ title, tone, category }: Props) {
  const result = useQuery(api.books.catalog, { categories: category ? [category] : [], limit: 6 });
  if (!result) return <Skeleton className="h-80 w-full rounded-2xl" />;
  const books = result.books;
  const href = category ? `/books?category=${category}` : '/books';
  return (
    <section aria-label={title} className={cn('flex flex-col gap-6 rounded-2xl p-4 text-background md:p-8', tone)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold">{title}</h2>
        {books.length > 0 && <Button asChild variant="secondary"><Link href={href}>See all {result.total}</Link></Button>}
      </div>
      {books.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-md">Nothing here yet. The first book listed in this section shows up right here.</p>
          <Button asChild variant="secondary"><Link href="/give/new">List a book</Link></Button>
        </div>
      ) : (
      <ul className="grid grid-cols-3 gap-4 md:grid-cols-6 md:gap-6">
        {books.map((b) => (
          <li key={b.id} className="min-w-0">
            <Link href={`/books/${b.id}`} className="block rounded-sm" aria-label={`${b.title} by ${b.author}`}>
              <Cover src={b.cover} title={b.title} />
            </Link>
          </li>
        ))}
      </ul>
      )}
    </section>
  );
}
