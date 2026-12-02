import type { Metadata } from 'next';
import { RequireUser } from '@/components/composed/states';
import { Slip } from './view';

export const metadata: Metadata = { title: 'Packing slip' };

export default async function Page({ params }: { params: Promise<{ shipmentId: string }> }) {
  const { shipmentId } = await params;
  return <RequireUser><Slip id={shipmentId} /></RequireUser>;
}
