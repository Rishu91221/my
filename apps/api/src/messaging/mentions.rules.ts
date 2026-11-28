/**
 * @mentions in comments and messages (blueprint section 18: comments and mentions). Pure.
 * An @ inside an email address (for example name@example.com) is not a mention.
 */

const MENTION = /(^|[^A-Za-z0-9_.@])@([a-z][a-z0-9_.-]{1,31})(?![A-Za-z0-9_@])/gi;
export const MAX_MENTIONS = 20;

/** Usernames mentioned in the text, lower-cased, unique, in order of first appearance. */
export function extractMentions(text: string, max = MAX_MENTIONS): string[] {
  const seen = new Set<string>();
  for (const match of text.matchAll(MENTION)) {
    seen.add(match[2].toLowerCase());
    if (seen.size >= max) break;
  }
  return [...seen];
}

/** Splits mentions into people who exist and names that do not, so the UI can warn about the rest. */
export function resolveMentions(text: string, knownUsers: string[]): { resolved: string[]; unknown: string[] } {
  const known = new Set(knownUsers.map((u) => u.toLowerCase()));
  const mentions = extractMentions(text);
  return {
    resolved: mentions.filter((m) => known.has(m)),
    unknown: mentions.filter((m) => !known.has(m)),
  };
}

/**
 * Who gets a mention alert for a message: every @mentioned user who exists, except the author.
 * Returns canonical usernames, so the notification goes to the right account.
 */
export function mentionRecipients(author: string, body: string, knownUsers: string[]): string[] {
  const canonical = new Map(knownUsers.map((u) => [u.toLowerCase(), u]));
  const self = author.toLowerCase();
  const out: string[] = [];
  for (const m of extractMentions(body)) {
    if (m === self) continue;
    const name = canonical.get(m);
    if (name !== undefined) out.push(name);
  }
  return out;
}
