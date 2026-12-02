'use client';

import { useClerk } from '@clerk/nextjs';
import { useMutation, useQuery } from 'convex/react';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '../../../../convex/_generated/api';
import type { FunctionReturnType } from 'convex/server';
import { AddToCart } from '@/components/composed/add-to-cart';
import { BookGrid, Cover } from '@/components/composed/book-card';
import { RatingLine } from '@/components/composed/rating';
import { ReportDialog } from '@/components/composed/report-dialog';
import { ReviewList } from '@/components/composed/review-list';
import { Empty, Loading } from '@/components/composed/states';
import { useSession } from '@/components/providers';
import { Badge } from '@/components/ui/badge';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious, type CarouselApi } from '@/components/ui/carousel';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { LIMITS } from '@/config';
import { useRun } from '@/lib/use-run';
import { CONDITION_HELP, label } from '@/schema/enums';

type Book = NonNullable<FunctionReturnType<typeof api.books.get>>;

function Gallery({ book }: { book: Book }) {
  const [carousel, setCarousel] = useState<CarouselApi>();
  if (book.photos.length === 0) return <Cover src={null} title={book.title} className="mx-auto w-full max-w-sm" />;
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-3">
      <Carousel setApi={setCarousel}>
        <CarouselContent>
          {book.photos.map((src, i) => (
            <CarouselItem key={src}>
              <Dialog>
                <DialogTrigger className="block w-full cursor-zoom-in rounded-lg" aria-label={`Zoom photo ${i + 1}`}>
                  <Cover src={src} title={book.title} />
                </DialogTrigger>
                <DialogContent className="sm:max-w-2xl">
                  <DialogTitle>{book.title}</DialogTitle>
                  <DialogDescription>Photo {i + 1} of {book.photos.length}</DialogDescription>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={`Photo ${i + 1} of ${book.title}`} className="max-h-[70vh] w-full object-contain" />
                </DialogContent>
              </Dialog>
            </CarouselItem>
          ))}
        </CarouselContent>
        {book.photos.length > 1 && <><CarouselPrevious className="left-2" /><CarouselNext className="right-2" /></>}
      </Carousel>
      {book.photos.length > 1 && (
        <div className="flex gap-2 overflow-x-auto">
          {book.photos.map((src, i) => (
            <Button key={src} variant="ghost" className="h-auto w-16 shrink-0 p-0" onClick={() => carousel?.scrollTo(i)} aria-label={`Show photo ${i + 1}`}>
              <Cover src={src} title={book.title} className="w-full" />
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

function BuyBox({ book }: { book: Book }) {
  const [method, setMethod] = useState<'ship' | 'pickup'>(book.canShip ? 'ship' : 'pickup');
  const [picked, setQuantity] = useState(1);
  const session = useSession();
  const clerk = useClerk();
  const save = useMutation(api.cart.saveBook);
  const [run, pending] = useRun();
  const max = Math.min(book.quantityAvailable, LIMITS.cartBooks);
  // Someone else may claim copies while this page is open.
  const quantity = Math.max(1, Math.min(picked, max));
  const claimed = book.quantityAvailable === 0;
  return (
    <Card className="lg:sticky lg:top-24">
      <CardContent className="flex flex-col gap-4">
        <p className="text-2xl">Free</p>
        <p className={claimed ? 'text-muted-foreground' : 'text-success'}>
          {claimed ? 'All copies are claimed.' : `${book.quantityAvailable} available`}
        </p>
        <RadioGroup value={method} onValueChange={(v) => setMethod(v as 'ship' | 'pickup')} aria-label="Delivery">
          {book.canPickup && (
            <Label className="flex min-h-11 items-start gap-3 font-normal">
              <RadioGroupItem value="pickup" />
              <span>Pickup in {book.pickupArea?.city}, {book.pickupArea?.state}<span className="block text-sm text-muted-foreground">Usually within a week of acceptance</span></span>
            </Label>
          )}
          {book.canShip && (
            <Label className="flex min-h-11 items-start gap-3 font-normal">
              <RadioGroupItem value="ship" />
              <span>Ship to my address<span className="block text-sm text-muted-foreground">Estimated 5 to 12 days. You never pay postage.</span></span>
            </Label>
          )}
        </RadioGroup>
        {max > 1 && (
          <Field>
            <FieldLabel htmlFor="quantity">Quantity</FieldLabel>
            <Select value={String(quantity)} onValueChange={(v) => setQuantity(Number(v))}>
              <SelectTrigger id="quantity" className="w-24"><SelectValue /></SelectTrigger>
              <SelectContent position="popper">
                {Array.from({ length: max }, (_, i) => <SelectItem key={i} value={String(i + 1)}>{i + 1}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        )}
        {book.isOwner ? (
          <Button asChild variant="outline"><Link href={`/give/${book.id}/edit`}>Edit your listing</Link></Button>
        ) : (
          <>
            <AddToCart bookId={book.id} claimed={claimed} quantity={quantity} method={method} />
            <Button
              variant="outline" disabled={pending}
              onClick={() => session.ready ? void run(() => save({ bookId: book.id }), 'Saved for later.') : clerk.openSignIn()}
            >
              Save for later
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function BookView({ id }: { id: string }) {
  const book = useQuery(api.books.get, { id });
  const giver = useQuery(api.reviews.forUser, book ? { userId: book.giver.id } : 'skip');
  if (book === undefined) return <div className="mx-auto max-w-6xl px-4 py-8"><Loading /></div>;
  if (book === null) {
    return <div className="mx-auto max-w-3xl px-4 py-12"><Empty title="Book not found" text="This listing is no longer available." href={{ to: '/books', label: 'Browse books' }} /></div>;
  }
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-4 py-8 md:px-6">
      <div className="flex flex-col gap-6">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem><BreadcrumbLink asChild><Link href="/books">Books</Link></BreadcrumbLink></BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem><BreadcrumbPage className="line-clamp-1">{book.title}</BreadcrumbPage></BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        {book.status !== 'available' && <Badge variant="outline">{label(book.status)}: only you can see this listing</Badge>}
        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-[1fr_1.2fr_320px]">
          <Gallery book={book} />
          <div className="flex flex-col gap-4">
            <h1 className="text-3xl">{book.title}</h1>
            <p className="text-lg text-muted-foreground">{book.author}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Tooltip>
                <TooltipTrigger asChild><Button variant="secondary" size="sm" aria-label={`${label(book.condition)}: what this condition means`}>{label(book.condition)}</Button></TooltipTrigger>
                <TooltipContent>{CONDITION_HELP[book.condition]}</TooltipContent>
              </Tooltip>
              <Badge variant="outline">{book.language}</Badge>
              <Badge variant="outline">{label(book.ageLevel)}</Badge>
              {book.categories.map((c) => <Badge key={c} asChild variant="secondary"><Link href={`/books?category=${c}`}>{label(c)}</Link></Badge>)}
            </div>
            <p className="text-sm text-muted-foreground">{CONDITION_HELP[book.condition]}</p>
            {book.isbn && <p className="text-sm">ISBN <span className="font-mono">{book.isbn}</span></p>}
            {book.description && <p className="whitespace-pre-line">{book.description}</p>}
            <p>Ships from {book.shipsFrom.city}, {book.shipsFrom.state}</p>
            <div className="flex flex-col gap-1">
              <p>Given by <Link className="underline underline-offset-4 hover:text-muted-foreground" href={`/u/${book.giver.id}`}>{book.giver.name}</Link></p>
              <RatingLine rating={book.giver.rating} count={book.giver.reviewCount} />
            </div>
            <div className="self-start"><ReportDialog targetType="book" targetId={book.id} text="Report listing" /></div>
          </div>
          <div className="md:col-span-2 lg:col-span-1"><BuyBox book={book} /></div>
        </div>
      </div>
      {book.moreFromGiver.length > 0 && <section className="flex flex-col gap-4"><h2 className="text-2xl">More from this giver</h2><BookGrid books={book.moreFromGiver} /></section>}
      {book.similar.length > 0 && <section className="flex flex-col gap-4"><h2 className="text-2xl">Similar books</h2><BookGrid books={book.similar} /></section>}
      <section className="flex flex-col gap-4">
        <h2 className="text-2xl">Reviews of this giver</h2>
        {giver ? <ReviewList reviews={giver.reviews.slice(0, 5)} /> : <Loading rows={1} />}
      </section>
    </div>
  );
}
