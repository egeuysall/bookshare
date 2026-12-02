import { fetchQuery } from 'convex/nextjs';
import type { Metadata } from 'next';
import { api } from '../../../../convex/_generated/api';
import { ProfileView } from './view';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  return { title: (await fetchQuery(api.community.profileName, { userId: (await params).id })) ?? 'Member' };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ProfileView id={(await params).id} />;
}
