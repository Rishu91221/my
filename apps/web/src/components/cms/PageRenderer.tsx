import Link from 'next/link';
import type { Block, Link as LinkType, PageDocument, Section } from '@/lib/cms-document';

/**
 * Turns a published page document into markup. Plain React elements only: no raw HTML, so content cannot inject script.
 * Internal links use the router. External links are plain anchors with noopener. Works in server and client components.
 */

function Anchor({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  if (href.startsWith('/') || href.startsWith('#')) {
    return <Link href={href} className={className}>{children}</Link>;
  }
  return <a href={href} className={className} rel="noopener noreferrer">{children}</a>;
}

const buttonClass =
  'inline-flex items-center rounded-xl bg-brand-gradient px-6 py-3 font-semibold text-on-brand shadow-md shadow-brand/25 hover:-translate-y-0.5 transition-transform';

function BlockView({ block }: { block: Block }) {
  switch (block.kind) {
    case 'heading':
      return block.level === 2 ? (
        <h2 className="text-3xl font-bold text-primary">{block.text}</h2>
      ) : (
        <h3 className="text-2xl font-semibold text-primary">{block.text}</h3>
      );
    case 'paragraph':
      return <p className="leading-relaxed text-secondary">{block.text}</p>;
    case 'list': {
      const Tag = block.ordered ? 'ol' : 'ul';
      return (
        <Tag className={`space-y-2 pl-6 text-secondary ${block.ordered ? 'list-decimal' : 'list-disc'}`}>
          {block.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </Tag>
      );
    }
    case 'image':
      return (
        <figure className="space-y-2">
          {/* Images come from the site or https only, checked by the API. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={block.src} alt={block.alt} loading="lazy" className="h-auto w-full rounded-2xl" />
          {block.caption && <figcaption className="text-sm text-muted">{block.caption}</figcaption>}
        </figure>
      );
    case 'button':
      return <Anchor href={block.href} className={buttonClass}>{block.label}</Anchor>;
    case 'quote':
      return (
        <blockquote className="border-l-4 border-brand pl-4 text-lg italic text-secondary">
          {block.text}
          {block.cite && <cite className="mt-2 block text-sm not-italic text-muted">— {block.cite}</cite>}
        </blockquote>
      );
    case 'divider':
      return <hr className="border-subtle" />;
  }
}

function CtaButton({ link }: { link: LinkType }) {
  return <Anchor href={link.href} className={buttonClass}>{link.label}</Anchor>;
}

function SectionView({ section }: { section: Section }) {
  switch (section.kind) {
    case 'hero':
      return (
        <section id={section.id} className="space-y-4 py-12">
          <h2 className="text-4xl font-bold text-primary">{section.heading}</h2>
          {section.subheading && <p className="text-lg text-secondary">{section.subheading}</p>}
          {section.cta && <CtaButton link={section.cta} />}
        </section>
      );
    case 'cards':
      return (
        <section id={section.id} className="space-y-6 py-12">
          {section.heading && <h2 className="text-3xl font-bold text-primary">{section.heading}</h2>}
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {section.items.map((item, i) => {
              const body = (
                <div className="h-full rounded-3xl border border-subtle bg-elevated/85 p-6 shadow-sm">
                  <h3 className="text-xl font-semibold text-primary">{item.title}</h3>
                  {item.text && <p className="mt-2 text-secondary">{item.text}</p>}
                </div>
              );
              return item.href ? (
                <Anchor key={i} href={item.href} className="block">{body}</Anchor>
              ) : (
                <div key={i}>{body}</div>
              );
            })}
          </div>
        </section>
      );
    case 'faq':
      return (
        <section id={section.id} className="space-y-4 py-12">
          {section.heading && <h2 className="text-3xl font-bold text-primary">{section.heading}</h2>}
          {section.items.map((item, i) => (
            <details key={i} className="rounded-2xl border border-subtle bg-elevated/85 p-5">
              <summary className="cursor-pointer font-semibold text-primary">{item.question}</summary>
              <p className="mt-3 text-secondary">{item.answer}</p>
            </details>
          ))}
        </section>
      );
    case 'cta':
      return (
        <section id={section.id} className="space-y-4 rounded-3xl border border-subtle bg-elevated/85 p-10 text-center">
          <h2 className="text-3xl font-bold text-primary">{section.heading}</h2>
          {section.text && <p className="text-secondary">{section.text}</p>}
          <CtaButton link={section.button} />
        </section>
      );
    case 'blocks':
      return (
        <section id={section.id} className="space-y-5 py-8">
          {section.blocks.map((block, i) => (
            <BlockView key={i} block={block} />
          ))}
        </section>
      );
  }
}

export function PageRenderer({ document }: { document: PageDocument }) {
  return (
    <article className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="text-5xl font-bold text-primary">{document.meta.title}</h1>
      {document.meta.description && <p className="mt-3 text-lg text-secondary">{document.meta.description}</p>}
      <div className="mt-8 space-y-4">
        {document.sections.map((section) => (
          <SectionView key={section.id} section={section} />
        ))}
      </div>
    </article>
  );
}
