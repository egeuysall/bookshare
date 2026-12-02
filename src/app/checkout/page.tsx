import type { Metadata } from 'next';
import { RequireUser } from '@/components/composed/states';
import { CheckoutView } from './view';

export const metadata: Metadata = { title: 'Checkout' };

export default function Page() {
  return <RequireUser><CheckoutView /></RequireUser>;
}
