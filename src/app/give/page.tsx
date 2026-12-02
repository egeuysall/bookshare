import type { Metadata } from 'next';
import { RequireUser } from '@/components/composed/states';
import { ListingsView } from './view';

export const metadata: Metadata = { title: 'Your listings' };

export default function Page() {
  return <RequireUser><ListingsView /></RequireUser>;
}
