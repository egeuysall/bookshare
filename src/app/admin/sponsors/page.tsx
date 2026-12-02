import type { Metadata } from 'next';
import { Sponsors } from './view';

export const metadata: Metadata = { title: 'Admin: sponsors' };

export default function Page() {
  return <Sponsors />;
}
