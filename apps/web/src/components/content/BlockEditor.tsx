'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';

/**
 * The block editor, shared by blog articles and reusable content blocks (blueprint section 13). The form model uses text
 * fields for every value; toEditor and fromEditor convert to and from the API's block shape.
 */
export type EditorBlock =
  | { kind: 'heading'; level: 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; ordered: boolean; itemsText: string }
  | { kind: 'quote'; text: string; cite: string }
  | { kind: 'image'; src: string; alt: string; caption: string }
  | { kind: 'divider' };

const selectClass =
  'h-11 w-full rounded-xl border border-subtle bg-surface px-3 text-primary focus:outline-none focus:ring-2 focus:ring-brand/40';
const labelClass = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-muted';

const KINDS: { value: EditorBlock['kind']; label: string }[] = [
  { value: 'heading', label: 'Heading' },
  { value: 'paragraph', label: 'Paragraph' },
  { value: 'list', label: 'List' },
  { value: 'quote', label: 'Quote' },
  { value: 'image', label: 'Image' },
  { value: 'divider', label: 'Divider' },
];

export function blankBlock(kind: EditorBlock['kind']): EditorBlock {
  switch (kind) {
    case 'heading':
      return { kind, level: 2, text: '' };
    case 'paragraph':
      return { kind, text: '' };
    case 'list':
      return { kind, ordered: false, itemsText: '' };
    case 'quote':
      return { kind, text: '', cite: '' };
    case 'image':
      return { kind, src: '', alt: '', caption: '' };
    case 'divider':
      return { kind };
  }
}

export function toEditor(raw: unknown): EditorBlock {
  const b = (raw ?? {}) as Record<string, unknown>;
  switch (b.kind) {
    case 'heading':
      return { kind: 'heading', level: b.level === 3 ? 3 : 2, text: String(b.text ?? '') };
    case 'paragraph':
      return { kind: 'paragraph', text: String(b.text ?? '') };
    case 'list':
      return {
        kind: 'list',
        ordered: b.ordered === true,
        itemsText: Array.isArray(b.items) ? b.items.map(String).join('\n') : '',
      };
    case 'quote':
      return { kind: 'quote', text: String(b.text ?? ''), cite: String(b.cite ?? '') };
    case 'image':
      return { kind: 'image', src: String(b.src ?? ''), alt: String(b.alt ?? ''), caption: String(b.caption ?? '') };
    default:
      return { kind: 'divider' };
  }
}

export function fromEditor(b: EditorBlock): Record<string, unknown> {
  switch (b.kind) {
    case 'heading':
      return { kind: 'heading', level: b.level, text: b.text };
    case 'paragraph':
      return { kind: 'paragraph', text: b.text };
    case 'list':
      return {
        kind: 'list',
        ordered: b.ordered,
        items: b.itemsText.split('\n').map((s) => s.trim()).filter((s) => s.length > 0),
      };
    case 'quote':
      return { kind: 'quote', text: b.text, cite: b.cite.trim() || null };
    case 'image':
      return { kind: 'image', src: b.src.trim(), alt: b.alt, caption: b.caption.trim() || null };
    case 'divider':
      return { kind: 'divider' };
  }
}

export function BlockList({ blocks, onChange }: { blocks: EditorBlock[]; onChange: (b: EditorBlock[]) => void }) {
  const [adding, setAdding] = useState<EditorBlock['kind']>('paragraph');
  const replace = (i: number, next: EditorBlock) => onChange(blocks.map((b, j) => (j === i ? next : b)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const remove = (i: number) => onChange(blocks.filter((_, j) => j !== i));
  const iconButton = 'rounded-lg p-2 text-muted hover:bg-surface hover:text-primary disabled:opacity-40';

  return (
    <div className="space-y-4">
      {blocks.length === 0 && <p className="text-secondary">No content yet. Add a block below.</p>}
      {blocks.map((b, i) => (
        <div key={i} className="space-y-3 rounded-2xl border border-subtle bg-base/40 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className={labelClass}>{KINDS.find((k) => k.value === b.kind)?.label}</span>
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Move block up" className={iconButton} disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp className="h-4 w-4" aria-hidden />
              </button>
              <button type="button" aria-label="Move block down" className={iconButton} disabled={i === blocks.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown className="h-4 w-4" aria-hidden />
              </button>
              <button type="button" aria-label="Remove block" className={iconButton} onClick={() => remove(i)}>
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
          <BlockFields block={b} onChange={(next) => replace(i, next)} />
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Block type" className={`${selectClass} max-w-[14rem]`} value={adding} onChange={(e) => setAdding(e.target.value as EditorBlock['kind'])}>
          {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
        </select>
        <Button type="button" variant="secondary" size="sm" onClick={() => onChange([...blocks, blankBlock(adding)])}>
          <Plus className="h-4 w-4" aria-hidden /> Add block
        </Button>
      </div>
    </div>
  );
}

function BlockFields({ block, onChange }: { block: EditorBlock; onChange: (b: EditorBlock) => void }) {
  switch (block.kind) {
    case 'heading':
      return (
        <div className="grid gap-3 md:grid-cols-[10rem_1fr]">
          <select aria-label="Heading level" className={selectClass} value={block.level} onChange={(e) => onChange({ ...block, level: e.target.value === '3' ? 3 : 2 })}>
            <option value={2}>Section</option>
            <option value={3}>Sub-section</option>
          </select>
          <Input aria-label="Heading text" maxLength={300} value={block.text} onChange={(e) => onChange({ ...block, text: e.target.value })} />
        </div>
      );
    case 'paragraph':
      return (
        <Textarea aria-label="Paragraph text" rows={4} maxLength={4000} value={block.text} onChange={(e) => onChange({ ...block, text: e.target.value })} />
      );
    case 'list':
      return (
        <div className="space-y-3">
          <label className="flex items-center gap-2 text-sm text-primary">
            <input type="checkbox" checked={block.ordered} onChange={(e) => onChange({ ...block, ordered: e.target.checked })} />
            Numbered list
          </label>
          <Textarea aria-label="List items, one per line" rows={4} value={block.itemsText} placeholder="One item per line" onChange={(e) => onChange({ ...block, itemsText: e.target.value })} />
        </div>
      );
    case 'quote':
      return (
        <div className="space-y-3">
          <Textarea aria-label="Quote text" rows={2} maxLength={1000} value={block.text} onChange={(e) => onChange({ ...block, text: e.target.value })} />
          <Input aria-label="Quote source (optional)" maxLength={160} placeholder="Source (optional)" value={block.cite} onChange={(e) => onChange({ ...block, cite: e.target.value })} />
        </div>
      );
    case 'image':
      return (
        <div className="space-y-3">
          <Input aria-label="Image address" maxLength={500} placeholder="/images/example.jpg or https://…" value={block.src} onChange={(e) => onChange({ ...block, src: e.target.value })} />
          <Input aria-label="Image description (required)" maxLength={200} placeholder="Describe the image for people who cannot see it (required)" value={block.alt} onChange={(e) => onChange({ ...block, alt: e.target.value })} />
          <Input aria-label="Image caption (optional)" maxLength={300} placeholder="Caption (optional)" value={block.caption} onChange={(e) => onChange({ ...block, caption: e.target.value })} />
        </div>
      );
    case 'divider':
      return <p className="text-sm text-muted">A horizontal line separates sections.</p>;
  }
}
