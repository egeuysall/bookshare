import { APP_NAME } from '@/config';
import { CONTENT_PAGES } from '@/lib/content';

export function GET() {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  const lines = ['index', 'books', ...CONTENT_PAGES].map((p) => `- ${base}/${p}.md`);
  return new Response(
    `# ${APP_NAME}\n\n> Give and receive books for free in the United States.\n\nEvery public page has a markdown version at the same path plus ".md". Book pages are at /books/{id}.md and profiles at /u/{id}.md.\n\n## Pages\n\n${lines.join('\n')}\n`,
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
  );
}
