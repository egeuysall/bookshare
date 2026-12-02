import type { Metadata } from 'next';
import { Audit } from './view';

export const metadata: Metadata = { title: 'Admin: audit log' };

export default function Page() {
  return <Audit />;
}
