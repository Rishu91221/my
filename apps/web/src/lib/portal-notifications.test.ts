import { describe, expect, it } from 'vitest';
import { visibleNotifications, type PortalNotification } from './portal-notifications';

const rows: PortalNotification[] = [
  { id: 2, title: 'Invoice sent', body: null, readAt: null, createdAt: '2026-11-02T10:00:00Z' },
  { id: 1, title: 'Quote ready', body: 'See the attachment', readAt: '2026-11-01T10:00:00Z', createdAt: '2026-11-01T09:00:00Z' },
];

describe('portal notification filter', () => {
  it('shows everything for all', () => {
    expect(visibleNotifications(rows, 'all')).toHaveLength(2);
  });

  it('shows only unread for unread and keeps the server order', () => {
    const unread = visibleNotifications(rows, 'unread');
    expect(unread.map((n) => n.id)).toEqual([2]);
  });
});
