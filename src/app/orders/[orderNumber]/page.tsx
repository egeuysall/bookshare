import type { Metadata } from 'next';
import { RequireUser } from '@/components/composed/states';
import { OrderView } from './view';

export const metadata: Metadata = { title: 'Order tracking' };

export default async function Page({ params }: { params: Promise<{ orderNumber: string }> }) {
  const { orderNumber } = await params;
  return <RequireUser><OrderView number={orderNumber} /></RequireUser>;
}
