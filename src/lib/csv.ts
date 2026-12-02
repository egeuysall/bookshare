import { CONDITIONS, LANGUAGES } from '@/schema/enums';

export type CsvRow = { line: number; isbn: string; quantity: number; condition: (typeof CONDITIONS)[number]; language: (typeof LANGUAGES)[number] };

/** Header: isbn,quantity,condition,language. Returns parsed rows and line errors. */
export function parseCsv(text: string): { rows: CsvRow[]; errors: string[] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const head = lines[0]?.toLowerCase().split(',').map((c) => c.trim()) ?? [];
  const at = (name: string) => head.indexOf(name);
  if (['isbn', 'quantity', 'condition', 'language'].some((h) => at(h) < 0)) {
    return { rows: [], errors: ['The first line must be: isbn,quantity,condition,language'] };
  }
  const rows: CsvRow[] = [];
  const errors: string[] = [];
  lines.slice(1).forEach((raw, i) => {
    const cells = raw.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const line = i + 2;
    const condition = CONDITIONS.find((c) => c === cells[at('condition')]?.toLowerCase().replace(/ /g, '-'));
    const language = LANGUAGES.find((l) => l.toLowerCase() === cells[at('language')]?.toLowerCase());
    if (!condition) errors.push(`Line ${line}: condition must be one of ${CONDITIONS.join(', ')}.`);
    else if (!language) errors.push(`Line ${line}: unknown language. Use ${LANGUAGES.join(', ')}.`);
    else rows.push({ line, isbn: cells[at('isbn')] ?? '', quantity: Number(cells[at('quantity')]), condition, language });
  });
  return { rows, errors };
}
