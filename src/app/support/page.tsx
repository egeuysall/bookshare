import type { Metadata } from 'next';
import { Prose } from '@/components/composed/prose';
import { content } from '@/lib/content';
import { SupportView } from './view';
import { donations } from '@/lib/donations';

export const metadata: Metadata = { title: 'Support shipping' };

export default async function Page() {
  return (
    <>
      <SupportView billingEnabled={await donations.isOpen('user')}>
        <Prose>{await content('support')}</Prose>
      </SupportView>
    </>
  );
}
