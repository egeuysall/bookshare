import type { Metadata } from 'next';
import { RequireUser } from '@/components/composed/states';
import { PreferencesView } from './view';

export const metadata: Metadata = { title: 'Notification settings' };

export default function Page() {
  return <RequireUser><PreferencesView /></RequireUser>;
}
