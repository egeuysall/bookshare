import type { Metadata } from 'next';
import CallToAction from '@/components/landing/call-to-action-1';
import { ContentFeatures } from '@/components/landing/content-features';

export const metadata: Metadata = { title: 'About' };

export default function Page() {
  return (
    <>
      <ContentFeatures page="about" />
      <CallToAction title="Start with the catalog" primary={{ href: '/books', label: 'Browse books' }} secondary={{ href: '/give', label: 'Give books' }} />
    </>
  );
}
