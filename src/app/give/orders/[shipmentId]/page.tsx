import type { Metadata } from 'next';
import { RequireUser } from '@/components/composed/states';
import { ShipmentView } from './view';

export const metadata: Metadata = { title: 'Fulfill order' };

export default async function Page({ params }: { params: Promise<{ shipmentId: string }> }) {
  const { shipmentId } = await params;
  return <RequireUser><ShipmentView id={shipmentId} /></RequireUser>;
}
