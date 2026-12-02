import type { Metadata } from 'next';
import { RequireUser, Page as Shell } from '@/components/composed/states';
import { BillingView } from './view';
import { donations } from '@/lib/donations';

export const metadata: Metadata = { title: 'Billing' };

export default async function Page() {
  return (
    <Shell title="Billing" description="Manage your support plan and card. Cancel any time.">
      <RequireUser><BillingView enabled={await donations.isOpen('user')} /></RequireUser>
    </Shell>
  );
}
