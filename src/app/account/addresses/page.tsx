import type { Metadata } from 'next';
import { RequireUser } from '@/components/composed/states';
import { AddressesView } from './view';

export const metadata: Metadata = { title: 'Addresses' };

export default function Page() {
  return <RequireUser><AddressesView /></RequireUser>;
}
