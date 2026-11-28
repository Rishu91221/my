'use client';

import { useCopy } from '@/lib/copy-context';

import { useState } from 'react';
import { Search, BookOpen } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { glossaryTerms } from '@/content/glossary'; // <-- IMPORTED HERE

const CATEGORIES = ['All', 'Development', 'Design', 'Business', 'Infrastructure', 'Security', 'Marketing'];

export default function GlossaryPage() {
  const copy = useCopy();
  const [searchTerm, setSearchTerm] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');

  // Filter logic uses the imported glossaryTerms
  const filteredTerms = glossaryTerms.filter((item) => {
    const matchesSearch = 
      item.term.toLowerCase().includes(searchTerm.toLowerCase()) || 
      item.definition.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesCategory = activeCategory === 'All' || item.category === activeCategory;
    
    return matchesSearch && matchesCategory;
  }).sort((a, b) => a.term.localeCompare(b.term));

  return (
    <div className="bg-base min-h-screen pb-24">
      
      {/* HERO */}
      <section className="bg-surface border-b border-subtle pt-32 pb-16 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-brand/10 via-transparent to-transparent -z-10" />
        <div className="container-page max-w-4xl text-center">
          <div className="inline-flex items-center justify-center p-3 bg-brand/10 rounded-2xl mb-6">
            <BookOpen className="h-8 w-8 text-brand" />
          </div>
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight mb-6">
            Tech Glossary
          </h1>
          <p className="text-xl text-secondary mb-10 max-w-2xl mx-auto">
            Demystifying the jargon. A plain-English guide to the terms we use every day to build your digital products.
          </p>
          
          {/* Search Bar */}
          <div className="relative max-w-xl mx-auto">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted h-5 w-5" />
            <Input 
              type="text" 
              placeholder={copy.t('glossary.search-for-a-term')} 
              className="pl-12 h-14 text-lg rounded-full shadow-lg"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
      </section>

      {/* CATEGORIES & RESULTS */}
      <section className="container-page py-12">
        
        {/* Category Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-12">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-colors border ${
                activeCategory === cat 
                  ? 'bg-brand text-white border-brand' 
                  : 'bg-surface text-secondary border-subtle hover:border-brand/50 hover:text-primary'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Results Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
          {filteredTerms.length > 0 ? (
            filteredTerms.map((item, index) => (
              <Card key={index} className="p-6 flex flex-col h-full bg-surface hover:border-brand/30 transition-colors">
                <div className="flex items-start justify-between gap-4 mb-4">
                  <h3 className="text-lg font-bold leading-tight">{item.term}</h3>
                  <Badge className="bg-brand/10 text-brand border-none whitespace-nowrap">{item.category}</Badge>
                </div>
                <p className="text-secondary text-sm leading-relaxed flex-1">
                  {item.definition}
                </p>
              </Card>
            ))
          ) : (
            <div className="col-span-full py-24 text-center">
              <h3 className="text-2xl font-bold text-primary mb-2">{copy.t('glossary.no-terms-found')}</h3>
              <p className="text-secondary">{copy.t('glossary.try-adjusting-your-search')}</p>
              <button 
                onClick={() => { setSearchTerm(''); setActiveCategory('All'); }}
                className="mt-6 text-brand font-medium hover:underline"
              >
                Clear all filters
              </button>
            </div>
          )}
        </div>
      </section>

    </div>
  );
}
