/**
 * Unit checks for session 22 items: PDF output, document formatting, proposal templates,
 * and client company profile rules (blueprint section 7 and 8).
 * Run: node scripts/unit-phase12.cjs   (uses the "typescript" package to read the TS sources)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const cache = new Map();
function load(relative) {
  const file = path.resolve(__dirname, '..', 'src', relative) + '.ts';
  if (cache.has(file)) return cache.get(file).exports;
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const m = { exports: {} };
  cache.set(file, m);
  const dir = path.dirname(file);
  const req = (request) => {
    if (!request.startsWith('.')) return require(request);
    return load(path.relative(path.resolve(__dirname, '..', 'src'), path.resolve(dir, request)));
  };
  new Function('module', 'exports', 'require', js)(m, m.exports, req);
  return m.exports;
}

const writer = load('pdf/pdf.writer');
const format = load('pdf/format');
const docs = load('pdf/documents');
const proposal = load('proposals/proposal.rules');
const company = load('portal/company-profile.rules');

let passed = 0;
const check = (name, fn) => {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
};

/** Reads a PDF the way a strict reader would: cross-reference offsets, object headers, stream lengths. */
function verifyPdf(buf) {
  const text = buf.toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4'), 'header');
  assert.ok(text.trimEnd().endsWith('%%EOF'), 'EOF marker');
  const startxref = Number(/startxref\n(\d+)\n%%EOF/.exec(text)[1]);
  assert.equal(buf.toString('latin1', startxref, startxref + 4), 'xref', 'startxref points at xref');
  const sizeMatch = /xref\n0 (\d+)\n/.exec(text.slice(startxref));
  const size = Number(sizeMatch[1]);
  const entriesStart = startxref + sizeMatch[0].length;
  for (let id = 1; id < size; id++) {
    const entryStart = entriesStart + id * 20; // entry 0 is the free entry, so object id is at id * 20
    const entry = buf.toString('latin1', entryStart, entryStart + 20);
    const offset = Number(entry.slice(0, 10));
    assert.ok(entry.endsWith(' n \n'), `xref entry ${id} format`);
    assert.equal(buf.toString('latin1', offset, offset + `${id} 0 obj`.length), `${id} 0 obj`, `object ${id} offset`);
  }
  // Every stream's /Length must equal the real byte length of its contents.
  const streamRe = /<< \/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/g;
  let m;
  let streams = 0;
  while ((m = streamRe.exec(text))) {
    streams += 1;
    assert.equal(Number(m[1]), Buffer.byteLength(m[2], 'latin1'), 'stream length matches');
  }
  assert.ok(streams >= 1, 'at least one content stream');
  return { size, streams, pages: Number(/\/Count (\d+)/.exec(text)[1]) };
}

check('a blank document is a valid PDF with one page', () => {
  const doc = new writer.PdfWriter();
  doc.text(50, 800, 12, 'hello');
  const info = verifyPdf(doc.build());
  assert.equal(info.pages, 1);
});

check('text with brackets and backslashes is escaped, not broken', () => {
  const doc = new writer.PdfWriter();
  doc.text(50, 800, 10, 'a (b) \\ c');
  const out = doc.build().toString('latin1');
  assert.ok(out.includes('(a \\(b\\) \\\\ c)'));
  verifyPdf(doc.build());
});

check('accents are folded and other characters become ?', () => {
  assert.equal(writer.toPdfText('Caf\u00e9 \u20b9 \u2014 ok'), 'Cafe ? ? ok');
});

check('a quote with many lines breaks onto a second page and stays valid', () => {
  const lines = Array.from({ length: 60 }, (_, i) => ({
    description: `Line item number ${i + 1} with a description that is long enough to wrap onto more than one row`,
    quantity: 1,
    unitPriceMinor: 10000,
    amountMinor: 10000,
  }));
  const pdf = docs.renderQuote({
    number: 'Q-2026-0042',
    status: 'sent',
    issuedOn: '2026-11-28',
    validUntil: '2026-12-12',
    party: { name: 'Asha Rao', company: 'Rao Labs Pvt Ltd', gstin: '27AAPFU0939F1ZV', address: 'Pune, MH', phone: '9800000000' },
    lines,
    subtotalMinor: 600000,
    discountMinor: 0,
    taxBp: 1800,
    taxMinor: 108000,
    totalMinor: 708000,
    notes: 'Payment within 14 days of acceptance. ' .repeat(8),
  });
  const info = verifyPdf(pdf);
  assert.ok(info.pages >= 2, `expected 2+ pages, got ${info.pages}`);
});

check('an invoice renders with paid and balance lines and is a valid PDF', () => {
  const pdf = docs.renderInvoice({
    number: 'INV-2026-0007',
    status: 'open',
    issuedOn: '2026-11-28',
    dueOn: '2026-12-12',
    party: { name: 'Asha Rao', company: null, gstin: null, address: null, phone: null },
    lines: [{ description: 'Website build', quantity: 1, unitPriceMinor: 100000, amountMinor: 100000 }],
    subtotalMinor: 100000,
    taxMinor: 18000,
    totalMinor: 118000,
    paidMinor: 50000,
    balanceMinor: 68000,
  });
  const text = pdf.toString('latin1');
  assert.ok(text.includes('(Balance due)') && text.includes('(INR 680.00)'));
  verifyPdf(pdf);
});

check('a proposal renders as a valid PDF with its title', () => {
  const pdf = docs.renderProposal('Q-2026-0042', 'Standard website proposal', 'Dear Asha,\n\nThank you for the enquiry.\n\nWe propose the work below.');
  assert.ok(pdf.toString('latin1').includes('(Standard website proposal)'));
  verifyPdf(pdf);
});

check('money uses paise and Indian grouping; negatives keep their sign', () => {
  assert.equal(format.formatMoney(123456), 'INR 1,234.56');
  assert.equal(format.formatMoney(-500), '-INR 5.00');
  assert.equal(format.formatMoney(0), 'INR 0.00');
});

check('dates are shown in India time', () => {
  assert.equal(format.formatDate('2026-11-30T00:00:00+05:30'), '2026-11-30');
  assert.equal(format.formatDate('2026-11-29T20:00:00Z'), '2026-11-30');
  assert.equal(format.formatDate(null), null);
  assert.equal(format.formatDate('not a date'), null);
});

check('long words are split so no line overflows', () => {
  const out = format.wrapText('x'.repeat(25), 10);
  assert.deepEqual(out, ['xxxxxxxxxx', 'xxxxxxxxxx', 'xxxxx']);
});

check('wrapText keeps short text on one line and preserves blank lines', () => {
  assert.deepEqual(format.wrapText('one two\n\nthree', 40), ['one two', '', 'three']);
});

check('a template with only known placeholders is accepted', () => {
  const body = 'Dear {{client_name}}, the total for {{quote_number}} is {{total}}, valid until {{valid_until}}.\n{{items}}';
  assert.equal(proposal.validateTemplate('Website proposal', body), null);
});

check('an unknown placeholder is refused and named', () => {
  const problem = proposal.validateTemplate('Website proposal', 'Dear {{client_nme}}, here is the proposal you asked for.');
  assert.match(problem, /Unknown placeholder: \{\{client_nme\}\}/);
});

check('a template body that is too short is refused', () => {
  assert.match(proposal.validateTemplate('Website proposal', 'Too short'), /at least 20/);
});

check('a template name that is too short is refused', () => {
  assert.match(proposal.validateTemplate('ab', 'A body that is long enough to pass the length rule.'), /name/);
});

check('renderTemplate fills known values and leaves missing ones visible', () => {
  const out = proposal.renderTemplate('Hi {{client_name}}, total {{total}}, note {{valid_until}}', { client_name: 'Asha', total: 'INR 10.00' });
  assert.equal(out, 'Hi Asha, total INR 10.00, note {{valid_until}}');
});

check('renderTemplate accepts spaces inside the braces', () => {
  assert.equal(proposal.renderTemplate('{{ client_name }}', { client_name: 'Asha' }), 'Asha');
});

check('itemsText numbers the lines and says so when there are none', () => {
  assert.equal(
    proposal.itemsText([{ description: 'Design', quantity: 2, amountText: 'INR 100.00' }, { description: 'Build', quantity: 1, amountText: 'INR 50.00' }]),
    '1. Design (qty 2): INR 100.00\n2. Build (qty 1): INR 50.00',
  );
  assert.equal(proposal.itemsText([]), 'No line items.');
});

check('a valid GST number is accepted (published sample 27AAPFU0939F1ZV)', () => {
  assert.equal(company.validateGstin('27AAPFU0939F1ZV'), null);
});

check('a GST number with a wrong check character is refused', () => {
  assert.match(company.validateGstin('27AAPFU0939F1ZX'), /check character/);
});

check('a GST number in the wrong shape is refused', () => {
  assert.match(company.validateGstin('27AAPFU0939F1'), /15 characters/);
});

check('lower case GST input is compared in upper case', () => {
  assert.equal(company.validateGstin('27aapfu0939f1zv'), null);
});

check('an empty GST number means cleared and is allowed', () => {
  assert.equal(company.validateGstin(''), null);
  assert.equal(company.validateGstin(null), null);
});

check('phone numbers with spaces and a plus sign are accepted', () => {
  assert.equal(company.validatePhone('+91 98765 43210'), null);
});

check('a phone number with letters is refused', () => {
  assert.match(company.validatePhone('98765-ABCDE'), /10 to 15 digits/);
});

check('the PDF cross-reference table is checked on a real document', () => {
  const info = verifyPdf(docs.renderProposal('Q-1', 'Check', 'Body text for the cross reference check.'));
  assert.equal(info.pages, 1);
  assert.equal(info.size, 7, "catalog, pages, two fonts, one page and its content, plus the free entry");
});

console.log(`\n${passed} checks passed`);
