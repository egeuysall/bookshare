'use client';

import Link from 'next/link';
import type { BookCardView } from '../../../convex/lib/views';
import { label } from '@/schema/enums';
import { cn } from '@/lib/utils';
import { AddToCart } from './add-to-cart';
import { RatingLine } from './rating';

/** Every cover is the same 2:3 tile. The image fills it; the zoom view shows the whole photo. */
export function Cover({ src, title, className }: { src: string | null; title: string; className?: string }) {
  return (
    <div className={cn('book-shadow aspect-2/3 min-w-0 overflow-hidden rounded-sm bg-muted', className)}>
      {src
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={src} alt={`Cover of ${title}`} className="size-full object-cover" loading="lazy" />
        : <span className="flex size-full items-center justify-center p-2 text-center text-sm text-muted-foreground"><span aria-hidden className="line-clamp-4 break-words">{title}</span><span className="sr-only">No photo for {title}</span></span>}
    </div>
  );
}

export function giverLine(giver: BookCardView['giver']): string {
  return giver.rating === null ? `${giver.name}, New` : `${giver.name}, ${giver.rating} of 5 (${giver.reviewCount})`;
}

export function BookCard({ book }: { book: BookCardView }) {
  const claimed = book.quantityAvailable === 0;
  const facts = [label(book.condition), book.language];
  return (
    <article className="flex min-w-0 flex-col gap-3">
      <Link href={`/books/${book.id}`} tabIndex={-1} aria-hidden><Cover src={book.cover} title={book.title} /></Link>
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="line-clamp-2 font-medium">
          <Link href={`/books/${book.id}`} className="hover:underline">{book.title}</Link>
        </h3>
        <p className="truncate text-sm text-muted-foreground">{book.author}</p>
        <p className="text-sm text-muted-foreground">{facts.join(' · ')}</p>
        <p className="text-sm text-muted-foreground">{book.canShip && book.canPickup ? 'Ships or local pickup' : book.canShip ? 'Ships' : 'Local pickup'}</p>
        {!claimed && book.quantityAvailable <= 3 && <p className="text-sm text-warning">Only {book.quantityAvailable} left</p>}
        <Link href={`/u/${book.giver.id}`} className="truncate text-sm text-muted-foreground hover:underline">{book.giver.name}</Link>
        <RatingLine rating={book.giver.rating} count={book.giver.reviewCount} />
      </div>
      <AddToCart bookId={book.id} claimed={claimed} className="mt-auto w-full" />
    </article>
  );
}

export function BookGrid({ books }: { books: BookCardView[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-12 sm:grid-cols-3 md:gap-x-6 lg:grid-cols-4 xl:grid-cols-5">
      {books.map((b) => <li key={b.id} className="flex min-w-0 flex-col [&>article]:flex-1"><BookCard book={b} /></li>)}
    </ul>
  );
}
