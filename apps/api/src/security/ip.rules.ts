/** Admin IP allow-list (blueprint section 22). Pure: IPv4 and IPv6 CIDR matching. Fails closed on bad input. */

export function parseAllowlist(raw: string | undefined): string[] {
  return (raw ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}

/** Empty list means the allow-list is off. A non-empty list admits only matching addresses. */
export function ipAllowed(ip: string | undefined, rules: string[]): boolean {
  if (rules.length === 0) return true;
  if (!ip) return false;
  const addr = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  return rules.some((rule) => inCidr(addr, rule));
}

function inCidr(addr: string, cidr: string): boolean {
  const [net, bitsRaw] = cidr.split('/');
  const isV4 = addr.includes('.');
  const totalBits = isV4 ? 32 : 128;
  if (net.includes('.') !== isV4) return false;
  const bits = bitsRaw === undefined ? totalBits : Number(bitsRaw);
  if (!Number.isInteger(bits) || bits < 0 || bits > totalBits) return false;
  const a = toBig(addr);
  const n = toBig(net);
  if (a === null || n === null) return false;
  const shift = BigInt(totalBits - bits);
  return a >> shift === n >> shift;
}

function toBig(text: string): bigint | null {
  if (text.includes('.')) {
    const parts = text.split('.');
    if (parts.length !== 4) return null;
    let v = 0n;
    for (const p of parts) {
      const n = Number(p);
      if (!/^\d{1,3}$/.test(p) || n > 255) return null;
      v = (v << 8n) + BigInt(n);
    }
    return v;
  }
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 && head.length !== 8) return null;
  if (halves.length === 2 && missing < 1) return null;
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill('0'), ...tail];
  if (groups.length !== 8) return null;
  let v = 0n;
  for (const g of groups) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null;
    v = (v << 16n) + BigInt(parseInt(g, 16));
  }
  return v;
}
