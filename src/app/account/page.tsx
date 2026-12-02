import type { Metadata } from 'next';
import { RequireUser } from '@/components/composed/states';
import { AccountView } from './view';

export const metadata: Metadata = { title: 'Account' };

export default function Page() {
  return <RequireUser><AccountView /></RequireUser>;
}
