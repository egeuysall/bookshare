import type { Metadata } from 'next';
import { RequireUser } from '@/components/composed/states';
import { EditView } from './view';

export const metadata: Metadata = { title: 'Edit listing' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RequireUser><EditView id={id} /></RequireUser>;
}
