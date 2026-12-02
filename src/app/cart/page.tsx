import type { Metadata } from 'next';
import { RequireUser } from '@/components/composed/states';
import { CartView } from './view';

export const metadata: Metadata = { title: 'Cart' };

export default function Page() {
  return <RequireUser><CartView /></RequireUser>;
}
