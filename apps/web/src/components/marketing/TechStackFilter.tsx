'use client';

import { useState, useMemo } from 'react';
import { 
  Code2, Layout, Server, Database, Cloud, GitBranch, 
  PenTool, Globe, Smartphone, Zap, Shield, Target
} from 'lucide-react';
import { Tech, TechCategory } from '@/content/types';

// Map the string names to the actual components on the client side
const iconMap: Record<string, React.ElementType> = {
  Code2, Layout, Server, Database, Cloud, GitBranch, 
  PenTool, Globe, Smartphone, Zap, Shield, Target
};

interface Props { 
  data: Omit<Tech, 'icon'>[]; // expects just {name, category}
}

export function TechStackFilter({ data }: Props) {
  const [active, setActive] = useState<'All' | TechCategory>('All');

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(data.map((t) => t.category)))] as ('All' | TechCategory)[],
    [data],
  );

  const filtered = active === 'All' ? data : data.filter((t) => t.category === active);

  return (
    <div>
      <div className="flex flex-wrap justify-center gap-2 mb-8" role="tablist">
        {categories.map((cat) => (
          <button
            key={cat}
            role="tab"
            aria-selected={active === cat}
            onClick={() => setActive(cat)}
            className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
              active === cat
                ? 'bg-brand text-white'
                : 'bg-base border border-subtle text-secondary hover:border-brand'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-6 min-h-[100px]">
        {filtered.length === 0 ? (
          <p className="text-secondary">No tools in this category yet.</p>
        ) : (
          filtered.map((tech) => {
            // Look up the component by name. If not found, render null.
            const Icon = iconMap[tech.iconName || 'Code2'];
            
            return (
              <div
                key={tech.name}
                className="flex items-center gap-2 px-6 py-3 rounded-full border border-subtle bg-base animate-fade-up"
              >
                {Icon && <Icon className="h-5 w-5 text-brand" />}
                <span className="font-semibold text-sm">{tech.name}</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
