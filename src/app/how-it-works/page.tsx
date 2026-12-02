import type { Metadata } from 'next';
import CallToAction from '@/components/landing/call-to-action-1';
import { ContentFeatures } from '@/components/landing/content-features';

export const metadata: Metadata = { title: 'How it works' };

export default function Page() {
  return (
    <>
      <ContentFeatures page="how-it-works" />
      <CallToAction title="Find your next book" primary={{ href: '/books', label: 'Browse books' }} secondary={{ href: '/faq', label: 'Read the FAQ' }} />
    </>
  );
}
