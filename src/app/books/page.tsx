import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Loading } from '@/components/composed/states';
import { Catalog } from './catalog';

export const metadata: Metadata = { title: 'Browse free books' };

export default function Page() {
  return <Suspense fallback={<div className="p-6"><Loading /></div>}><Catalog /></Suspense>;
}
