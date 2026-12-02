import { fetchQuery } from 'convex/nextjs';
import type { Metadata } from 'next';
import { api } from '../../../../convex/_generated/api';
import { BookView } from './view';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const book = await fetchQuery(api.books.get, { id });
  return { title: book ? `${book.title} by ${book.author}` : 'Book' };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <BookView id={(await params).id} />;
}
