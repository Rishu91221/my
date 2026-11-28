/** Redis wire protocol (RESP2). Pure: encodes commands and reads replies, with no socket. */

export type RespValue = string | number | null | RespValue[] | { error: string };

/** Builds one command as a RESP array of bulk strings. Byte lengths are counted, so UTF-8 is safe. */
export function encodeCommand(args: Array<string | number>): string {
  let out = `*${args.length}\r\n`;
  for (const a of args) {
    const s = String(a);
    out += `$${Buffer.byteLength(s, 'utf8')}\r\n${s}\r\n`;
  }
  return out;
}

const CRLF = Buffer.from('\r\n');

function readLine(buf: Buffer, from: number): { line: string; next: number } | null {
  const idx = buf.indexOf(CRLF, from);
  if (idx === -1) return null;
  return { line: buf.toString('utf8', from, idx), next: idx + 2 };
}

/**
 * Reads one complete reply starting at `offset`. Returns null when the reply is not fully received yet,
 * so the caller can wait for more bytes. Error replies come back as { error } values, not thrown.
 */
export function parseReply(buf: Buffer, offset = 0): { value: RespValue; next: number } | null {
  if (offset >= buf.length) return null;
  const type = String.fromCharCode(buf[offset]);
  const header = readLine(buf, offset + 1);
  if (!header) return null;
  const { line, next } = header;

  switch (type) {
    case '+':
      return { value: line, next };
    case '-':
      return { value: { error: line }, next };
    case ':': {
      const n = Number(line);
      if (!Number.isInteger(n)) throw new Error('Malformed integer reply');
      return { value: n, next };
    }
    case '$': {
      const len = Number(line);
      if (!Number.isInteger(len)) throw new Error('Malformed bulk length');
      if (len === -1) return { value: null, next };
      if (buf.length < next + len + 2) return null;
      return { value: buf.toString('utf8', next, next + len), next: next + len + 2 };
    }
    case '*': {
      const count = Number(line);
      if (!Number.isInteger(count)) throw new Error('Malformed array length');
      if (count === -1) return { value: null, next };
      const items: RespValue[] = [];
      let pos = next;
      for (let i = 0; i < count; i += 1) {
        const item = parseReply(buf, pos);
        if (!item) return null;
        items.push(item.value);
        pos = item.next;
      }
      return { value: items, next: pos };
    }
    default:
      throw new Error(`Unknown reply type ${JSON.stringify(type)}`);
  }
}
