import type { BlogBlock } from '@/lib/blog';

/** Renders an article body. Every value is plain text, rendered as text, so nothing from the CMS is injected as markup. */
export function BlogBody({ blocks }: { blocks: BlogBlock[] }) {
  return (
    <div className="space-y-6 text-[17px] leading-relaxed text-secondary">
      {blocks.map((block, i) => {
        switch (block.kind) {
          case 'heading':
            return block.level === 2 ? (
              <h2 key={i} className="mt-12 text-h3 text-primary">{block.text}</h2>
            ) : (
              <h3 key={i} className="mt-8 text-xl font-semibold text-primary">{block.text}</h3>
            );
          case 'paragraph':
            return <p key={i}>{block.text}</p>;
          case 'list': {
            const items = block.items.map((item, j) => <li key={j}>{item}</li>);
            return block.ordered ? (
              <ol key={i} className="list-decimal space-y-2 pl-6">{items}</ol>
            ) : (
              <ul key={i} className="list-disc space-y-2 pl-6">{items}</ul>
            );
          }
          case 'quote':
            return (
              <blockquote key={i} className="border-l-2 border-brand pl-5 text-lg italic text-primary">
                <p>{block.text}</p>
                {block.cite && <footer className="mt-2 text-sm not-italic text-muted">{block.cite}</footer>}
              </blockquote>
            );
          case 'image':
            return (
              <figure key={i} className="space-y-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={block.src} alt={block.alt} loading="lazy" className="w-full rounded-2xl border border-subtle" />
                {block.caption && <figcaption className="text-sm text-muted">{block.caption}</figcaption>}
              </figure>
            );
          case 'divider':
            return <hr key={i} className="border-subtle" />;
          default:
            return null;
        }
      })}
    </div>
  );
}
