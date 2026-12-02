import type { Metadata } from 'next';
import { Users } from './view';

export const metadata: Metadata = { title: 'Admin: users' };

export default function Page() {
  return <Users />;
}
