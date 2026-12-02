import type { Metadata } from 'next';
import { RequireUser } from '@/components/composed/states';
import { OrdersView } from './view';

export const metadata: Metadata = { title: 'Orders' };

export default function Page() {
  return <RequireUser><OrdersView /></RequireUser>;
}
