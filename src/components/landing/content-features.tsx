import { content, sections, type ContentPage } from '@/lib/content';
import Features from './features-3';

/** Feeds a markdown page into the features list. */
export async function ContentFeatures({ page }: { page: ContentPage }) {
  const doc = sections(await content(page));
  return (
    <>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 px-4 pt-12 md:px-6">
        <h1 className="text-3xl font-semibold">{doc.title}</h1>
        {doc.intro && <p className="text-muted-foreground">{doc.intro}</p>}
      </div>
      <Features items={doc.items.map((s) => ({ title: s.heading, text: s.body }))} />
    </>
  );
}
