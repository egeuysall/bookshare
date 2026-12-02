import { fetchQuery } from 'convex/nextjs';
import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { api } from '../../convex/_generated/api';
import { CONTENT_PAGES } from '@/lib/content';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  const books = await fetchQuery(api.books.sitemap);
  return ['', '/books', ...CONTENT_PAGES.map((p) => `/${p}`), ...books.map((b) => `/books/${b.id}`)].map((path) => ({ url: `${base}${path}` }));
}
