'use client';

import { useQuery } from 'convex/react';
import { api } from '../../../../../convex/_generated/api';
import type { Id } from '../../../../../convex/_generated/dataModel';
import { ListingStepper } from '@/components/composed/listing-stepper';
import { Empty, Loading, Page } from '@/components/composed/states';

export function EditView({ id }: { id: string }) {
  const data = useQuery(api.books.forEdit, { id });
  return (
    <Page title="Edit listing" narrow>
      {data === undefined ? <Loading /> : data === null ? (
        <Empty title="Listing not found" text="You can only edit your own listings." href={{ to: '/give', label: 'Your listings' }} />
      ) : (
        <ListingStepper edit={{ id: id as Id<'books'>, listing: data.listing, photos: data.photos }} />
      )}
    </Page>
  );
}
