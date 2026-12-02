'use client';

import { useMutation } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { useState } from 'react';
import { api } from '../../../convex/_generated/api';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { parseCsv, type CsvRow } from '@/lib/csv';
import { useRun } from '@/lib/use-run';

export function CsvImport() {
  const importRows = useMutation(api.bulk.importRows);
  const [run, pending] = useRun();
  const [rows, setRows] = useState<CsvRow[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [preview, setPreview] = useState<FunctionReturnType<typeof api.bulk.importRows> | null>(null);
  const usable = preview?.filter((p) => p.action !== 'reject') ?? [];
  return (
    <section className="flex flex-col gap-4 rounded-xl border p-4">
      <h2 className="text-xl">Bulk listing from CSV</h2>
      <Field>
        <FieldLabel htmlFor="csv">CSV file</FieldLabel>
        <Input id="csv" type="file" accept=".csv,text/csv" onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const parsed = parseCsv(await file.text());
          setRows(parsed.rows); setErrors(parsed.errors); setPreview(null);
        }} />
        <FieldDescription>Columns: isbn, quantity, condition, language. Up to 200 rows. Nothing is saved until you confirm. New rows ship by default.</FieldDescription>
      </Field>
      {errors.map((e) => <p key={e} role="alert" className="text-sm text-destructive">{e}</p>)}
      <Button variant="outline" className="self-start" disabled={!rows.length || pending} onClick={() => run(async () => setPreview(await importRows({ rows, commit: false })))}>
        Preview {rows.length} rows
      </Button>
      {preview && (
        <>
          <ul className="divide-y rounded-lg border text-sm">
            {preview.map((p) => <li key={p.line} className="p-3"><span className="font-medium">Line {p.line}, {p.action}:</span> {p.detail}</li>)}
          </ul>
          <Button className="self-start" disabled={!usable.length || pending}
            onClick={() => run(async () => { await importRows({ rows, commit: true }); setPreview(null); setRows([]); }, 'Import finished.')}>
            Import {usable.length} rows
          </Button>
        </>
      )}
    </section>
  );
}
