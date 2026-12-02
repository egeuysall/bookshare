import type { Metadata } from 'next';
import { ListingStepper } from '@/components/composed/listing-stepper';
import { Page as Shell, RequireUser } from '@/components/composed/states';

export const metadata: Metadata = { title: 'List a book' };

export default function Page() {
  return <Shell title="List a book" narrow><RequireUser><ListingStepper /></RequireUser></Shell>;
}
