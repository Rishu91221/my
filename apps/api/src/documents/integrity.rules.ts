/** Integrity verification (blueprint section 19). Pure rule: compares a re-computed checksum with the stored one. */

export function isSha256Hex(value: string): boolean {
  return /^[0-9a-f]{64}$/.test(value);
}

/** True only when both values are well-formed SHA-256 hex digests and they are equal. */
export function checksumMatches(stored: string, computed: string): boolean {
  return isSha256Hex(stored) && isSha256Hex(computed) && stored === computed;
}
