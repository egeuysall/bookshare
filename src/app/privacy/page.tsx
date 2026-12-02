import type { Metadata } from 'next';
import { Prose } from '@/components/composed/prose';
import { content } from '@/lib/content';

export const metadata: Metadata = { title: 'Privacy policy' };

export default async function Page() {
  return <article className="mx-auto w-full max-w-3xl px-4 py-12"><Prose>{await content('privacy')}</Prose></article>;
}
