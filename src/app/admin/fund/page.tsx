import type { Metadata } from 'next';
import { Fund } from './view';

export const metadata: Metadata = { title: 'Admin: shipping fund' };

export default function Page() {
  return <Fund />;
}
