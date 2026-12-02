import type { Metadata } from 'next';
import { Reports } from './view';

export const metadata: Metadata = { title: 'Admin: reports' };

export default function Page() {
  return <Reports />;
}
