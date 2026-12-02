import type { Metadata } from 'next';
import { Prose } from '@/components/composed/prose';
import { content } from '@/lib/content';
import { SponsorsView } from './view';
import { donations } from '@/lib/donations';

export const metadata: Metadata = { title: 'Sponsors' };

export default async function Page() {
  return (
    <>
      <div className="mx-auto w-full max-w-3xl px-4 py-12"><Prose>{await content('sponsors')}</Prose></div>
      <SponsorsView billingEnabled={await donations.isOpen('org')} />
    </>
  );
}
