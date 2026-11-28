/** Client-facing notifications (blueprint section 8). Pure rules. */

/**
 * Recipient key for a client company. Every login on that contact sees these notifications, and
 * staff-facing recipients (usernames, 'owner', 'support-queue') never match it.
 */
export function clientRecipient(contactId: number): string {
  if (!Number.isInteger(contactId) || contactId <= 0) throw new Error('clientRecipient needs a positive contact id');
  return `client:${contactId}`;
}
