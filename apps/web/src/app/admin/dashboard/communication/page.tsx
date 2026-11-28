'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { ErrorState } from '@/components/ui/ErrorState';
import { COMMUNICATION_TABS, CommunicationTab, nextTab, TAB_LABELS } from '@/lib/communication';
import { ActivityPanel, ChannelsPanel, MeetingsPanel, MessagesPanel, Person, PreferencesPanel } from './panels';
import { ListSkeleton, usePolled } from './shared';

export default function CommunicationPage() {
  const [tab, setTab] = useState<CommunicationTab>('messages');
  const people = usePolled<Person>('/admin/messages/people', false);

  return (
    <div className="container-page py-10 space-y-8">
      <div>
        <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Dashboard
        </Link>
        <h1 className="mt-2 text-3xl font-semibold text-primary">Communication</h1>
        <p className="text-secondary">Messages between admins, team channels, project conversations, meetings and notifications.</p>
      </div>

      <div role="tablist" aria-label="Communication sections" className="flex flex-wrap gap-2">
        {COMMUNICATION_TABS.map((t) => {
          const active = tab === t;
          return (
            <button
              key={t}
              id={`tab-${t}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`panel-${t}`}
              tabIndex={active ? 0 : -1}
              onClick={() => setTab(t)}
              onKeyDown={(e) => {
                const next = nextTab(tab, e.key);
                if (next !== tab) {
                  e.preventDefault();
                  setTab(next);
                  document.getElementById(`tab-${next}`)?.focus();
                }
              }}
              className={`min-h-11 rounded-xl px-4 text-sm font-medium focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/30 ${
                active ? 'bg-brand text-white' : 'border border-subtle bg-surface text-primary hover:border-brand/50'
              }`}
            >
              {TAB_LABELS[t]}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} tabIndex={0} className="min-w-0 focus-visible:outline-none">
        {people.error && !people.data && <ErrorState onRetry={people.reload} />}
        {!people.data && !people.error && <ListSkeleton rows={4} />}
        {people.data && tab === 'messages' && <MessagesPanel me={people.data.me} admins={people.data.admins} />}
        {people.data && tab === 'channels' && <ChannelsPanel me={people.data.me} />}
        {people.data && tab === 'meetings' && <MeetingsPanel me={people.data.me} />}
        {people.data && tab === 'activity' && <ActivityPanel />}
        {people.data && tab === 'preferences' && <PreferencesPanel />}
      </div>
    </div>
  );
}
