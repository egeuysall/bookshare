import type { Metadata } from 'next';
import { RequireUser } from '@/components/composed/states';
import { Confirmation } from './view';

export const metadata: Metadata = { title: 'Order placed' };

export default async function Page({ params }: { params: Promise<{ orderNumber: string }> }) {
  const { orderNumber } = await params;
  return <RequireUser><Confirmation number={orderNumber} /></RequireUser>;
}
