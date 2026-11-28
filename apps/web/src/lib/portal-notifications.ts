export type PortalNotification = {
  id: number;
  title: string;
  body: string | null;
  readAt: string | null;
  createdAt: string;
};

export type NotificationFilter = 'all' | 'unread';

/** Filters the list for the screen. The order from the server (newest first) is kept. */
export function visibleNotifications(rows: PortalNotification[], filter: NotificationFilter): PortalNotification[] {
  return filter === 'unread' ? rows.filter((n) => n.readAt === null) : rows;
}
