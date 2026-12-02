import Markdown from 'react-markdown';

export function Prose({ children }: { children: string }) {
  return (
    <Markdown
      components={{
        h1: (p) => <h1 className="mb-4 text-3xl">{p.children}</h1>,
        h2: (p) => <h2 className="mt-8 mb-2 text-xl font-medium">{p.children}</h2>,
        p: (p) => <p className="mb-4">{p.children}</p>,
        blockquote: (p) => <blockquote className="mb-4 rounded-lg border px-4 pt-4 text-warning">{p.children}</blockquote>,
      }}
    >
      {children}
    </Markdown>
  );
}
