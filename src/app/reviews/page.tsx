import type { Metadata } from 'next';
import { RequireUser } from '@/components/composed/states';
import { ReviewsView } from './view';

export const metadata: Metadata = { title: 'Reviews' };

export default function Page() {
  return <RequireUser><ReviewsView /></RequireUser>;
}
