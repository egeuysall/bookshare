import { fetchQuery } from 'convex/nextjs';
import { api } from '../../../../convex/_generated/api';
import { APP_NAME } from '@/config';
import { content, CONTENT_PAGES, type ContentPage } from '@/lib/content';
import { label } from '@/schema/enums';

const md = (body: string) => new Response(body.endsWith('\n') ? body : `${body}\n`, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
const missing = () => new Response('Not found\n', { status: 404 });

/** Markdown twin of every public route. Served at the page path plus ".md". */
export async function GET(_req: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  const [first = 'index', second] = (await params).path ?? [];
  if (!second && (CONTENT_PAGES as readonly string[]).includes(first)) {
    let body = await content(first as ContentPage);
    if (first === 'support') {
      const fund = await fetchQuery(api.community.fund);
      body += `\n## Current balance\n\n$${(fund.availableCents / 100).toFixed(2)} available.\n`;
    }
    return md(body);
  }
  if (!second && first === 'index') {
    return md(`# ${APP_NAME}\n\nGive and receive books for free in the United States.\n\n- [Browse books](/books.md)\n- [How it works](/how-it-works.md)\n- [FAQ](/faq.md)\n- [Support shipping](/support.md)\n`);
  }
  if (!second && first === 'books') {
    const result = await fetchQuery(api.books.catalog, { limit: 240 });
    return md(`# Explore\n\n${result.total} listings. Every book is free.\n\n${result.books.map((b) => `- [${b.title}](/books/${b.id}.md) by ${b.author}, ${label(b.condition)}, ${b.quantityAvailable} available`).join('\n')}\n`);
  }
  if (first === 'books' && second) {
    const b = await fetchQuery(api.books.get, { id: second });
    if (!b) return missing();
    return md(`# ${b.title}\n\nBy ${b.author}. Free.\n\n- Condition: ${label(b.condition)}\n- Language: ${b.language}\n- Available: ${b.quantityAvailable}\n- Ships from: ${b.shipsFrom.city}, ${b.shipsFrom.state}\n- Delivery: ${[b.canShip && 'shipping', b.canPickup && 'local pickup'].filter(Boolean).join(', ')}\n- Giver: ${b.giver.name}\n\n${b.description ?? ''}\n`);
  }
  if (first === 'u' && second) {
    const data = await fetchQuery(api.reviews.forUser, { userId: second });
    if (!data) return missing();
    return md(`# ${data.profile.name}\n\n${data.profile.rating === null ? 'New giver' : `Rated ${data.profile.rating} of 5 from ${data.profile.reviewCount} reviews`}.\n\n${data.reviews.map((r) => `- ${r.stars} of 5, ${r.author}${r.text ? `: ${r.text}` : ''}`).join('\n')}\n`);
  }
  return missing();
}
