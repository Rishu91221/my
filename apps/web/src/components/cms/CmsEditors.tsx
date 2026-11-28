'use client';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import {
  BLOCK_LABELS,
  newBlock,
  type Block,
  type BlockKind,
  type Link,
  type Section,
} from '@/lib/cms-document';

const labelClass = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-muted';

export function TextField({ caption, value, onChange, max = 300, optional = false }: {
  caption: string; value: string | undefined; onChange: (v: string | undefined) => void; max?: number; optional?: boolean;
}) {
  return (
    <label className="block">
      <span className={labelClass}>{caption}{optional ? ' (optional)' : ''}</span>
      <Input value={value ?? ''} maxLength={max} onChange={(e) => onChange(e.target.value === '' && optional ? undefined : e.target.value)} />
    </label>
  );
}

export function LongField({ caption, value, onChange, max = 4000 }: {
  caption: string; value: string; onChange: (v: string) => void; max?: number;
}) {
  return (
    <label className="block">
      <span className={labelClass}>{caption}</span>
      <Textarea value={value} maxLength={max} rows={4} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function LinkFields({ caption, value, onChange, optional = false }: {
  caption: string; value: Link | undefined; onChange: (v: Link | undefined) => void; optional?: boolean;
}) {
  if (optional && !value) {
    return <Button size="sm" variant="outline" onClick={() => onChange({ label: 'Button', href: '/contact' })}>Add {caption.toLowerCase()}</Button>;
  }
  const current = value ?? { label: '', href: '' };
  return (
    <fieldset className="grid gap-3 rounded-xl border border-subtle p-3 sm:grid-cols-2">
      <legend className={labelClass}>{caption}</legend>
      <TextField caption="Label" value={current.label} max={80} onChange={(v) => onChange({ ...current, label: v ?? '' })} />
      <TextField caption="Link (/page, https://, or mailto:)" value={current.href} max={500} onChange={(v) => onChange({ ...current, href: v ?? '' })} />
      {optional && <Button size="sm" variant="ghost" onClick={() => onChange(undefined)}>Remove {caption.toLowerCase()}</Button>}
    </fieldset>
  );
}

/** A list where each entry is edited with `render`. Entries can be reordered, removed and added. */
export function ItemList<T>({ items, onChange, make, render, addLabel, max = 50 }: {
  items: T[];
  onChange: (next: T[]) => void;
  make: () => T;
  render: (item: T, set: (next: T) => void) => React.ReactNode;
  addLabel: string;
  max?: number;
}) {
  const move = (i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div className="space-y-3">
      {items.map((item, i) => (
        <div key={i} className="space-y-3 rounded-xl border border-subtle p-3">
          {render(item, (next) => onChange(items.map((x, j) => (j === i ? next : x))))}
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)}>Up</Button>
            <Button size="sm" variant="ghost" disabled={i === items.length - 1} onClick={() => move(i, 1)}>Down</Button>
            <Button size="sm" variant="danger" onClick={() => onChange(items.filter((_, j) => j !== i))}>Remove</Button>
          </div>
        </div>
      ))}
      <Button size="sm" variant="outline" disabled={items.length >= max} onClick={() => onChange([...items, make()])}>
        {addLabel}
      </Button>
    </div>
  );
}

export function BlockEditor({ block, onChange }: { block: Block; onChange: (b: Block) => void }) {
  switch (block.kind) {
    case 'heading':
      return (
        <div className="space-y-2">
          <label className="block">
            <span className={labelClass}>Level</span>
            <select className="h-11 w-full rounded-xl border border-subtle bg-surface px-3" value={block.level}
              onChange={(e) => onChange({ ...block, level: Number(e.target.value) as 2 | 3 })}>
              <option value={2}>Large heading</option>
              <option value={3}>Small heading</option>
            </select>
          </label>
          <TextField caption="Text" value={block.text} max={160} onChange={(v) => onChange({ ...block, text: v ?? '' })} />
        </div>
      );
    case 'paragraph':
      return <LongField caption="Paragraph" value={block.text} onChange={(v) => onChange({ ...block, text: v })} />;
    case 'list':
      return (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={block.ordered} onChange={(e) => onChange({ ...block, ordered: e.target.checked })} />
            Numbered
          </label>
          <ItemList
            items={block.items}
            make={() => 'Item'}
            addLabel="Add item"
            onChange={(items) => onChange({ ...block, items })}
            render={(item, set) => <TextField caption="Item" value={item} max={300} onChange={(v) => set(v ?? '')} />}
          />
        </div>
      );
    case 'image':
      return (
        <div className="space-y-2">
          <TextField caption="Image address (/images/... or https://)" value={block.src} max={500} onChange={(v) => onChange({ ...block, src: v ?? '' })} />
          <TextField caption="Alt text (describes the image)" value={block.alt} max={300} onChange={(v) => onChange({ ...block, alt: v ?? '' })} />
          <TextField caption="Caption" value={block.caption} max={300} optional onChange={(v) => onChange({ ...block, caption: v })} />
        </div>
      );
    case 'button':
      return <LinkFields caption="Button" value={{ label: block.label, href: block.href }} onChange={(v) => v && onChange({ kind: 'button', ...v })} />;
    case 'quote':
      return (
        <div className="space-y-2">
          <LongField caption="Quote" value={block.text} max={300} onChange={(v) => onChange({ ...block, text: v })} />
          <TextField caption="Source" value={block.cite} max={80} optional onChange={(v) => onChange({ ...block, cite: v })} />
        </div>
      );
    case 'divider':
      return <p className="text-sm text-muted">A horizontal line. Nothing to edit.</p>;
  }
}

export function BlocksSection({ blocks, onChange }: { blocks: Block[]; onChange: (b: Block[]) => void }) {
  const kinds = Object.keys(BLOCK_LABELS) as BlockKind[];
  return (
    <div className="space-y-3">
      <ItemList
        items={blocks}
        make={() => newBlock('paragraph')}
        addLabel="Add paragraph block"
        onChange={onChange}
        render={(block, set) => (
          <div className="space-y-2">
            <label className="block">
              <span className={labelClass}>Block type</span>
              <select className="h-11 w-full rounded-xl border border-subtle bg-surface px-3" value={block.kind}
                onChange={(e) => set(newBlock(e.target.value as BlockKind))}>
                {kinds.map((k) => <option key={k} value={k}>{BLOCK_LABELS[k]}</option>)}
              </select>
            </label>
            <BlockEditor block={block} onChange={set} />
          </div>
        )}
      />
    </div>
  );
}

/** Editing one section. The fields depend on its kind; a free-form section holds any mix of blocks. */
export function SectionEditor({ section, onChange }: { section: Section; onChange: (s: Section) => void }) {
  switch (section.kind) {
    case 'hero':
      return (
        <div className="space-y-3">
          <TextField caption="Heading" value={section.heading} max={160} onChange={(v) => onChange({ ...section, heading: v ?? '' })} />
          <TextField caption="Subheading" value={section.subheading} max={300} optional onChange={(v) => onChange({ ...section, subheading: v })} />
          <LinkFields caption="Button" value={section.cta} optional onChange={(v) => onChange({ ...section, cta: v })} />
        </div>
      );
    case 'cards':
      return (
        <div className="space-y-3">
          <TextField caption="Heading" value={section.heading} max={160} optional onChange={(v) => onChange({ ...section, heading: v })} />
          <ItemList
            items={section.items}
            make={() => ({ title: 'Card title', text: undefined, href: undefined })}
            addLabel="Add card"
            onChange={(items) => onChange({ ...section, items })}
            render={(item, set) => (
              <div className="space-y-2">
                <TextField caption="Title" value={item.title} max={160} onChange={(v) => set({ ...item, title: v ?? '' })} />
                <TextField caption="Text" value={item.text} max={300} optional onChange={(v) => set({ ...item, text: v })} />
                <TextField caption="Link" value={item.href} max={500} optional onChange={(v) => set({ ...item, href: v })} />
              </div>
            )}
          />
        </div>
      );
    case 'faq':
      return (
        <div className="space-y-3">
          <TextField caption="Heading" value={section.heading} max={160} optional onChange={(v) => onChange({ ...section, heading: v })} />
          <ItemList
            items={section.items}
            make={() => ({ question: 'Question?', answer: 'Answer.' })}
            addLabel="Add question"
            onChange={(items) => onChange({ ...section, items })}
            render={(item, set) => (
              <div className="space-y-2">
                <TextField caption="Question" value={item.question} max={300} onChange={(v) => set({ ...item, question: v ?? '' })} />
                <LongField caption="Answer" value={item.answer} onChange={(v) => set({ ...item, answer: v })} />
              </div>
            )}
          />
        </div>
      );
    case 'cta':
      return (
        <div className="space-y-3">
          <TextField caption="Heading" value={section.heading} max={160} onChange={(v) => onChange({ ...section, heading: v ?? '' })} />
          <TextField caption="Text" value={section.text} max={300} optional onChange={(v) => onChange({ ...section, text: v })} />
          <LinkFields caption="Button" value={section.button} onChange={(v) => v && onChange({ ...section, button: v })} />
        </div>
      );
    case 'blocks':
      return <BlocksSection blocks={section.blocks} onChange={(blocks) => onChange({ ...section, blocks })} />;
  }
}
