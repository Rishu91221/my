/**
 * Minimal PDF 1.4 writer with no dependencies. It writes A4 pages, the two standard
 * Helvetica fonts, filled rectangles and straight lines, and a correct cross-reference
 * table. Text is limited to printable ASCII (accents are folded, anything else becomes "?"),
 * because the standard fonts use WinAnsi and this keeps every byte predictable.
 */
export const PAGE_WIDTH = 595;
export const PAGE_HEIGHT = 842;

/** Folds accents and replaces anything outside printable ASCII. Pure, so it can be tested. */
export function toPdfText(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\t/g, ' ')
    .replace(/[^\x20-\x7e]/g, '?');
}

/** Escapes text for a PDF literal string. Input must already be printable ASCII. */
export function escapePdfString(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/** Rough width of a Helvetica string in points. Average glyph is about half the font size. */
export function approxWidth(s: string, size: number, bold = false): number {
  return s.length * size * (bold ? 0.56 : 0.5);
}

export class PdfWriter {
  private pages: string[][] = [[]];

  get pageCount(): number {
    return this.pages.length;
  }

  /** Index of the page being drawn on (0-based). */
  get currentPage(): number {
    return this.pages.length - 1;
  }

  newPage(): void {
    this.pages.push([]);
  }

  text(x: number, y: number, size: number, value: string, bold = false): void {
    const s = escapePdfString(toPdfText(value));
    const font = bold ? 'F2' : 'F1';
    this.pages[this.currentPage].push(`BT /${font} ${size} Tf ${round(x)} ${round(y)} Td (${s}) Tj ET`);
  }

  /** Filled rectangle. `gray` is 0 (black) to 1 (white). */
  rect(x: number, y: number, w: number, h: number, gray: number): void {
    this.pages[this.currentPage].push(`q ${round(gray)} g ${round(x)} ${round(y)} ${round(w)} ${round(h)} re f Q`);
  }

  line(x1: number, y1: number, x2: number, y2: number, width = 0.5, gray = 0.6): void {
    this.pages[this.currentPage].push(
      `q ${round(gray)} G ${round(width)} w ${round(x1)} ${round(y1)} m ${round(x2)} ${round(y2)} l S Q`,
    );
  }

  build(): Buffer {
    const pageCount = this.pages.length;
    // Object numbers: 1 catalog, 2 page tree, 3 Helvetica, 4 Helvetica-Bold,
    // then for each page a page object and a content stream.
    const pageObjId = (i: number) => 5 + 2 * i;
    const contentObjId = (i: number) => 6 + 2 * i;
    const objects: string[] = [];
    objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    const kids = Array.from({ length: pageCount }, (_, i) => `${pageObjId(i)} 0 R`).join(' ');
    objects[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>`;
    objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    for (let i = 0; i < pageCount; i++) {
      objects[pageObjId(i)] =
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId(i)} 0 R >>`;
      const body = this.pages[i].join('\n');
      objects[contentObjId(i)] = `<< /Length ${Buffer.byteLength(body, 'latin1')} >>\nstream\n${body}\nendstream`;
    }

    const header = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
    const chunks: string[] = [header];
    const offsets: number[] = [];
    let position = Buffer.byteLength(header, 'latin1');
    for (let id = 1; id < objects.length; id++) {
      offsets[id] = position;
      const piece = `${id} 0 obj\n${objects[id]}\nendobj\n`;
      chunks.push(piece);
      position += Buffer.byteLength(piece, 'latin1');
    }
    const xrefAt = position;
    const size = objects.length; // object 0 plus objects 1..n-1
    let xref = `xref\n0 ${size}\n0000000000 65535 f \n`;
    for (let id = 1; id < size; id++) {
      xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
    }
    const trailer = `trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
    return Buffer.from(chunks.join('') + xref + trailer, 'latin1');
  }
}

function round(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}
