const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Sends a Telegram alert. Never throws: a failed alert must not lose the lead. */
export async function notifyTelegram(
  botToken: string | undefined,
  chatId: string | undefined,
  lead: { name: string; email: string; phone: string; budget?: string; message: string; source?: string },
): Promise<void> {
  if (!botToken || !chatId) return;
  const text = [
    '<b>New enquiry</b>',
    `Name: ${escapeHtml(lead.name)}`,
    `Email: ${escapeHtml(lead.email)}`,
    `Phone: ${escapeHtml(lead.phone)}`,
    `Budget: ${escapeHtml(lead.budget || 'Not specified')}`,
    lead.source ? `Source: ${escapeHtml(lead.source)}` : '',
    `Message: ${escapeHtml(lead.message)}`,
  ]
    .filter(Boolean)
    .join('\n');
  try {
    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' }),
    });
  } catch {
    // Swallowed on purpose: the lead is already saved.
  }
}
