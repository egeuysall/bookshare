import type { Metadata } from 'next';
import { ReviewModeration } from './view';

export const metadata: Metadata = { title: 'Admin: reviews' };

export default function Page() {
  return <ReviewModeration />;
}
