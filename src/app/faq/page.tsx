import type { Metadata } from 'next';
import FAQs from '@/components/landing/faqs-2';
import { content, sections } from '@/lib/content';

export const metadata: Metadata = { title: 'FAQ' };

export default async function Page() {
  const doc = sections(await content('faq'));
  return <><FAQs items={doc.items} heading={doc.title} level="h1" /></>;
}
