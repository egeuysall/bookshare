import type { ReactNode } from 'react';
import { AdminGate } from './gate';

export default function Layout({ children }: { children: ReactNode }) {
  return <AdminGate>{children}</AdminGate>;
}
