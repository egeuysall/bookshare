'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LIMITS } from '@/config';
import { useRun } from '@/lib/use-run';
import { Cover } from './book-card';

export type Photo = { id: string; url: string | null };

export function checkImage(file: File): string | null {
  if (!(LIMITS.photoTypes as readonly string[]).includes(file.type)) return `${file.name}: use a JPEG, PNG or WebP image.`;
  if (file.size > LIMITS.maxPhotoBytes) return `${file.name}: the file is larger than 8 MB.`;
  return null;
}

/** Returns the photo reference to save on a record. */
export function useUpload() {
  return async (file: File): Promise<string> => {
    const res = await fetch('/api/photos', { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
    if (!res.ok) throw new Error('upload failed');
    return ((await res.json()) as { ref: string }).ref;
  };
}

export function PhotoUpload({ photos, onChange }: { photos: Photo[]; onChange: (p: Photo[]) => void }) {
  const upload = useUpload();
  const [run, pending] = useRun();
  const [over, setOver] = useState(false);
  const add = (files: FileList | File[]) => run(async () => {
    let next = photos;
    for (const file of [...files]) {
      if (next.length >= LIMITS.maxPhotos) { toast.error(`Up to ${LIMITS.maxPhotos} photos.`); break; }
      const problem = checkImage(file);
      if (problem) { toast.error(problem); continue; }
      next = [...next, { id: await upload(file), url: URL.createObjectURL(file) }];
      onChange(next);
    }
  });
  const move = (i: number, by: number) => {
    const next = [...photos];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    onChange(next);
  };
  return (
    <div className="flex flex-col gap-4">
      <label
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void add(e.dataTransfer.files); }}
        className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed p-8 text-center ${over ? 'bg-muted' : ''}`}
      >
        <span className="font-medium">{pending ? 'Uploading' : 'Drop photos here or choose files'}</span>
        <span className="text-sm text-muted-foreground">Up to {LIMITS.maxPhotos} JPEG, PNG or WebP images, 8 MB each. The first is the cover.</span>
        <Input type="file" multiple accept={LIMITS.photoTypes.join(',')} className="max-w-xs" disabled={pending}
          onChange={(e) => { if (e.target.files) void add([...e.target.files]); e.target.value = ''; }} />
      </label>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {photos.map((p, i) => (
          <li key={p.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/photo', String(i))} onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              const from = e.dataTransfer.getData('text/photo');
              if (from === '') return;
              e.preventDefault();
              const next = [...photos];
              const [moved] = next.splice(Number(from), 1);
              next.splice(i, 0, moved!);
              onChange(next);
            }}
            className="flex flex-col gap-2">
            <Cover src={p.url} title={`photo ${i + 1}`} />
            {i === 0 && <Badge variant="secondary">Cover</Badge>}
            <div className="flex flex-wrap gap-1">
              <Button type="button" variant="outline" size="sm" aria-label={`Move photo ${i + 1} earlier`} disabled={i === 0} onClick={() => move(i, -1)}>Earlier</Button>
              <Button type="button" variant="outline" size="sm" aria-label={`Move photo ${i + 1} later`} disabled={i === photos.length - 1} onClick={() => move(i, 1)}>Later</Button>
              <Button type="button" variant="ghost" size="sm" aria-label={`Remove photo ${i + 1}`} onClick={() => onChange(photos.filter((x) => x.id !== p.id))}>Remove</Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
