import type { Metadata } from 'next';
import { RequireUser } from '@/components/composed/states';
import { QueueView } from './view';

export const metadata: Metadata = { title: 'Orders to fulfill' };

export default function Page() {
  return <RequireUser><QueueView /></RequireUser>;
}
