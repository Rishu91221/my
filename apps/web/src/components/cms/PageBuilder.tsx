'use client';

import { useEffect, useState, type DragEvent } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Copy, GripVertical, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PageRenderer } from '@/components/cms/PageRenderer';
import { SectionEditor } from '@/components/cms/CmsEditors';
import { newSection, SECTION_LABELS, type Block, type PageDocument, type Section } from '@/lib/cms-document';
import { adminApi, errorMessage } from '@/lib/admin-api';

type Kind = Section['kind'];
type ReusableRow = { id: number; name: string; description: string | null; blocks: unknown[] };
type Device = 'desktop' | 'tablet' | 'mobile';

const KINDS = Object.keys(SECTION_LABELS) as Kind[];
const DEVICE_WIDTH: Record<Device, string> = { desktop: 'max-w-full', tablet: 'max-w-[768px]', mobile: 'max-w-[390px]' };
const DEVICE_LABEL: Record<Device, string> = { desktop: 'Desktop', tablet: 'Tablet', mobile: 'Mobile' };
const iconButton = 'rounded-lg p-2 text-muted hover:bg-surface hover:text-primary disabled:opacity-40';
const selectClass =
  'h-11 w-full rounded-xl border border-subtle bg-surface px-3 text-primary focus:outline-none focus:ring-2 focus:ring-brand/40';

/** A section id that no other section on the page uses, such as "hero-2". */
function freshId(kind: string, taken: string[]): string {
  let n = 1;
  while (taken.includes(`${kind}-${n}`)) n++;
  return `${kind}-${n}`;
}

/**
 * The visual page builder (blueprint section 13: page builder, visual content editor, reusable content blocks,
 * landing page builder). Sections are reordered by dragging or with the arrow buttons, duplicated, deleted, and added
 * from the section library or from the reusable blocks library. A responsive preview shows the page at three widths.
 * Every change goes through onChange, so the existing save, revision and publish flow applies unchanged.
 */
export function PageBuilder({ doc, onChange }: { doc: PageDocument; onChange: (d: PageDocument) => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [device, setDevice] = useState<Device>('desktop');
  const [reusable, setReusable] = useState<ReusableRow[]>([]);
  const [pickedReusable, setPickedReusable] = useState('');
  const [libraryError, setLibraryError] = useState('');

  useEffect(() => {
    adminApi<ReusableRow[]>('/admin/reusable-blocks')
      .then(setReusable)
      .catch((e) => setLibraryError(errorMessage(e)));
  }, []);

  const sections = doc.sections;
  const taken = sections.map((s) => s.id);
  const commit = (next: Section[]) => onChange({ ...doc, sections: next });

  const move = (from: number, to: number) => {
    if (to < 0 || to >= sections.length || from === to) return;
    const next = [...sections];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    commit(next);
  };

  const duplicate = (i: number) => {
    const s = sections[i];
    const copy = { ...JSON.parse(JSON.stringify(s)), id: freshId(s.kind, taken) } as Section;
    commit([...sections.slice(0, i + 1), copy, ...sections.slice(i + 1)]);
    setOpenId(copy.id);
  };

  const remove = (i: number) => {
    commit(sections.filter((_, j) => j !== i));
    setPendingDelete(null);
    setOpenId(null);
  };

  const update = (i: number, next: Section) => commit(sections.map((s, j) => (j === i ? next : s)));

  const addKind = (kind: Kind) => {
    const s = newSection(kind, taken);
    commit([...sections, s]);
    setOpenId(s.id);
  };

  const insertReusable = () => {
    const row = reusable.find((r) => String(r.id) === pickedReusable);
    if (!row) return;
    const section = { ...newSection('blocks', taken), blocks: JSON.parse(JSON.stringify(row.blocks)) as Block[] } as Section;
    commit([...sections, section]);
    setOpenId(section.id);
    setPickedReusable('');
  };

  const onDragStart = (i: number) => (e: DragEvent) => {
    setDragIndex(i);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(i));
  };
  const onDrop = (i: number) => (e: DragEvent) => {
    e.preventDefault();
    if (dragIndex !== null) move(dragIndex, i);
    setDragIndex(null);
    setOverIndex(null);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted">Add a section:</span>
          {KINDS.map((k) => (
            <Button key={k} size="sm" variant="outline" onClick={() => addKind(k)}>
              <Plus className="mr-1 h-3 w-3" aria-hidden /> {SECTION_LABELS[k]}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="reusable-pick">Reusable block to insert</label>
          <select id="reusable-pick" className={`${selectClass} max-w-xs`} value={pickedReusable} onChange={(e) => setPickedReusable(e.target.value)}>
            <option value="">Insert a reusable block…</option>
            {reusable.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <Button size="sm" variant="outline" disabled={!pickedReusable} onClick={insertReusable}>Insert</Button>
          {libraryError && <span role="alert" className="text-sm text-brand-danger">{libraryError}</span>}
        </div>
      </div>

      {sections.length === 0 ? (
        <p className="text-secondary">This page has no sections yet. Add one above.</p>
      ) : (
        <ol aria-label="Page sections" className="space-y-3">
          {sections.map((s, i) => {
            const open = openId === s.id;
            const isOver = overIndex === i && dragIndex !== null && dragIndex !== i;
            return (
              <li
                key={s.id}
                draggable
                onDragStart={onDragStart(i)}
                onDragOver={(e) => { e.preventDefault(); setOverIndex(i); }}
                onDragLeave={() => setOverIndex(null)}
                onDrop={onDrop(i)}
                onDragEnd={() => { setDragIndex(null); setOverIndex(null); }}
                className={`rounded-2xl border bg-base/40 p-4 ${isOver ? 'border-brand' : 'border-subtle'}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <GripVertical className="h-4 w-4 cursor-grab text-muted" aria-hidden />
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={`section-${s.id}`}
                    onClick={() => setOpenId(open ? null : s.id)}
                    className="flex flex-1 items-center gap-2 text-left font-semibold text-primary"
                  >
                    {open ? <ChevronDown className="h-4 w-4" aria-hidden /> : <ChevronRight className="h-4 w-4" aria-hidden />}
                    {SECTION_LABELS[s.kind]}
                    <span className="text-xs font-normal text-muted">id: {s.id}</span>
                  </button>
                  <button type="button" aria-label="Move section up" disabled={i === 0} onClick={() => move(i, i - 1)} className={iconButton}>
                    <ArrowUp className="h-4 w-4" aria-hidden />
                  </button>
                  <button type="button" aria-label="Move section down" disabled={i === sections.length - 1} onClick={() => move(i, i + 1)} className={iconButton}>
                    <ArrowDown className="h-4 w-4" aria-hidden />
                  </button>
                  <button type="button" aria-label="Duplicate section" onClick={() => duplicate(i)} className={iconButton}>
                    <Copy className="h-4 w-4" aria-hidden />
                  </button>
                  {pendingDelete === s.id ? (
                    <>
                      <Button size="sm" variant="danger" onClick={() => remove(i)}>Confirm delete</Button>
                      <Button size="sm" variant="secondary" onClick={() => setPendingDelete(null)}>Cancel</Button>
                    </>
                  ) : (
                    <button type="button" aria-label="Delete section" onClick={() => setPendingDelete(s.id)} className={iconButton}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  )}
                </div>
                {open && (
                  <div id={`section-${s.id}`} className="mt-4">
                    <SectionEditor section={s} onChange={(next) => update(i, next)} />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      <section aria-label="Responsive preview" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-primary">Preview of unsaved edits</h3>
          <div role="group" aria-label="Preview width" className="flex gap-2">
            {(Object.keys(DEVICE_WIDTH) as Device[]).map((d) => (
              <Button key={d} size="sm" variant={device === d ? 'primary' : 'outline'} aria-pressed={device === d} onClick={() => setDevice(d)}>
                {DEVICE_LABEL[d]}
              </Button>
            ))}
          </div>
        </div>
        <div className="overflow-hidden rounded-2xl border border-subtle bg-base p-2">
          <div className={`mx-auto w-full ${DEVICE_WIDTH[device]} transition-[max-width] duration-300`}>
            <PageRenderer document={doc} />
          </div>
        </div>
      </section>
    </div>
  );
}
