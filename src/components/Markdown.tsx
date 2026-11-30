import { Info } from 'lucide-react';
import type { Block, Inline } from '../lib/markdown';

function Inlines({ items }: { items: Inline[] }) {
  return (
    <>
      {items.map((t, i) => {
        if (t.type === 'strong') return <strong key={i} className="font-semibold text-text">{t.text}</strong>;
        if (t.type === 'em') return <em key={i}>{t.text}</em>;
        if (t.type === 'link') {
          const safe = /^(?:https?:\/\/|mailto:|#|\/(?!\/))/i.test(t.href.trim());
          if (!safe) return <span key={i}>{t.text}</span>;
          const external = /^https?:/i.test(t.href.trim());
          return (
            <a key={i} href={t.href} className="font-medium text-accent underline" {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
              {t.text}
            </a>
          );
        }
        return <span key={i}>{t.text}</span>;
      })}
    </>
  );
}

/** Renders parsed Markdown blocks with the app's typography. */
export function Markdown({ blocks }: { blocks: Block[] }) {
  return (
    <div className="flex flex-col gap-3 text-[15px] leading-relaxed text-text/90">
      {blocks.map((b, i) => {
        switch (b.type) {
          case 'h2':
            return (
              <h2 key={i} className="mt-3 text-lg font-bold text-text">
                <Inlines items={b.content} />
              </h2>
            );
          case 'h3':
            return (
              <h3 key={i} className="mt-2 font-bold text-text">
                <Inlines items={b.content} />
              </h3>
            );
          case 'quote':
            return (
              <p key={i} className="flex gap-2 rounded-xl bg-surface-2/70 p-3 text-sm">
                <Info className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                <span>
                  <Inlines items={b.content} />
                </span>
              </p>
            );
          case 'ul':
          case 'ol': {
            const Tag = b.type;
            return (
              <Tag key={i} className={`flex flex-col gap-1.5 pl-5 ${b.type === 'ul' ? 'list-disc' : 'list-decimal'} marker:text-muted`}>
                {b.items.map((item, k) => (
                  <li key={k}>
                    <Inlines items={item} />
                  </li>
                ))}
              </Tag>
            );
          }
          default:
            return (
              <p key={i}>
                <Inlines items={b.content} />
              </p>
            );
        }
      })}
    </div>
  );
}
