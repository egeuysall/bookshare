'use client';

import { useQuery } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import { BookGrid } from '@/components/composed/book-card';
import { ReportDialog } from '@/components/composed/report-dialog';
import { ReviewList } from '@/components/composed/review-list';
import { Empty, Loading, Page } from '@/components/composed/states';

const rating = (r: number | null, count: number) => (r === null ? 'New' : `${r} of 5 from ${count} reviews`);

export function ProfileView({ id }: { id: string }) {
  const data = useQuery(api.reviews.forUser, { userId: id });
  if (data === undefined) return <Page title="Member"><Loading /></Page>;
  if (!data) return <Page title="Member"><Empty title="Member not found" text="This profile is not available." href={{ to: '/books', label: 'Browse books' }} /></Page>;
  return (
    <Page
      title={data.profile.name}
      description={`${data.area ? `${data.area.city}, ${data.area.state}. ` : ''}As a giver: ${rating(data.profile.rating, data.profile.reviewCount)}. As a receiver: ${rating(data.asReceiver.rating, data.asReceiver.count)}.`}
      actions={<ReportDialog targetType="user" targetId={id} />}
    >
      <div className="flex flex-col gap-12">
        <section className="flex flex-col gap-4">
          <h2 className="text-2xl">Books they are giving</h2>
          {data.books.length ? <BookGrid books={data.books} /> : <p className="text-muted-foreground">No books listed right now.</p>}
        </section>
        <section className="flex flex-col gap-4"><h2 className="text-2xl">Reviews</h2><ReviewList reviews={data.reviews} /></section>
      </div>
    </Page>
  );
}
