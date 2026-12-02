import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Loading } from '@/components/composed/states';
import { Orders } from './view';

export const metadata: Metadata = { title: 'Admin: orders' };

export default function Page() {
  return <Suspense fallback={<Loading />}><Orders /></Suspense>;
}
