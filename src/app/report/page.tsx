import type { Metadata } from 'next';
import { Prose } from '@/components/composed/prose';
import { RequireUser } from '@/components/composed/states';
import { content } from '@/lib/content';
import { ReportForm } from './form';

export const metadata: Metadata = { title: 'Report a problem' };

export default async function Page() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-12">
      <Prose>{await content('report')}</Prose>
      <div className="mt-8"><RequireUser><ReportForm /></RequireUser></div>
    </div>
  );
}
