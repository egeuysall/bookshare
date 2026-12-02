import { CONTENT } from './content.generated';

/** The same markdown file renders the page and serves its .md twin, so they cannot drift. */
export const CONTENT_PAGES = ['about', 'how-it-works', 'faq', 'support', 'sponsors', 'safety', 'privacy', 'terms', 'cookies', 'support-terms', 'report'] as const;
export type ContentPage = (typeof CONTENT_PAGES)[number];

export async function content(page: ContentPage): Promise<string> {
  return CONTENT[page]!;
}

export function sections(markdown: string): { title: string; intro: string; items: Array<{ heading: string; body: string }> } {
  const [head = '', ...rest] = markdown.split(/^## /m);
  const [first = '', ...intro] = head.trim().split('\n');
  return {
    title: first.replace(/^# /, ''),
    intro: intro.join('\n').trim(),
    items: rest.map((chunk) => {
      const [heading = '', ...body] = chunk.split('\n');
      return { heading: heading.trim(), body: body.join('\n').trim() };
    }),
  };
}
