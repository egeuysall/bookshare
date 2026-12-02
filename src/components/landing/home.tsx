'use client';

import { useQuery } from 'convex/react';
import Link from 'next/link';
import { api } from '../../../convex/_generated/api';
import { Button } from '@/components/ui/button';
import { CATEGORIES, label } from '@/schema/enums';
import CallToAction from './call-to-action-1';
import LogoCloud from './logo-cloud-2';
import { Shelf } from './shelf';
import StatsSection from './stats-1';
import TestimonialSection from './testimonials-2';

const TONES: Record<string, string> = { fiction: 'shelf-ocean', nonfiction: 'shelf-forest', children: 'shelf-ember', education: 'shelf-ink' };

/** Landing sections filled only with live data. Shelves always show; stats, quotes and logos appear once real. */
export function Home() {
  const data = useQuery(api.community.landing);
  const sponsors = useQuery(api.community.sponsors);
  return (
    <>
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 md:px-6 md:py-12">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold">Free books near you</h1>
          <p className="max-w-xl text-muted-foreground">Order from neighbors, libraries and schools, then track each shipment until it arrives. You never pay.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild><Link href="/books">Browse books</Link></Button>
          <Button asChild variant="outline"><Link href="/give">Give books</Link></Button>
          <Button asChild variant="ghost"><Link href="/how-it-works">How it works</Link></Button>
        </div>
        <nav aria-label="Categories" className="flex gap-2 overflow-x-auto pb-1">
          {Object.keys(CATEGORIES).map((c) => <Button key={c} asChild size="sm" variant="secondary"><Link href={`/books?category=${c}`}>{label(c)}</Link></Button>)}
        </nav>
        <Shelf title="New additions" tone="shelf-plum" />
        {Object.keys(CATEGORIES).map((c) => <Shelf key={c} title={label(c)} tone={TONES[c]!} category={c} />)}
      </div>
      {!!sponsors?.length && <LogoCloud logos={sponsors} />}
      {!!data?.booksDelivered && <StatsSection stats={[{ value: String(data.booksDelivered), label: 'Books delivered' }, { value: String(data.copiesAvailable), label: 'Copies available now' }]} />}
      {!!data?.quotes.length && <TestimonialSection testimonials={data.quotes} />}
      <CallToAction title="Have books you will not read again?" primary={{ href: '/give/new', label: 'List a book' }} secondary={{ href: '/support', label: 'Support shipping' }} />
    </>
  );
}
