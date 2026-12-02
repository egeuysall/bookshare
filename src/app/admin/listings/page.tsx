import type { Metadata } from 'next';
import { ListingQueue } from './view';

export const metadata: Metadata = { title: 'Admin: listings' };

export default function Page() {
  return <ListingQueue />;
}
