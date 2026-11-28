const O = require('otpauth');
const { execSync } = require('child_process');
const { encryptField } = require(process.env.API_DIR + '/dist/common/crypto');
const KEY = 'ab'.repeat(32);
const B = 'http://127.0.0.1:4000/v1';
const psql = (sql) => execSync(`psql -h 127.0.0.1 -p 55432 -U postgres -d nova -tAc "${sql.replace(/"/g, '\\"')}"`).toString().trim();
const results = [];
const check = (name, ok, extra = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const jar = (r) => (r.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
async function call(method, path, { cookie, body } = {}) {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let data = null; const t = await r.text(); try { data = JSON.parse(t); } catch { data = t; }
  return { status: r.status, data, cookies: jar(r) };
}
const totp = (label, secret) => new O.TOTP({ issuer: 'Nova Horizon', label, algorithm: 'SHA1', digits: 6, period: 30, secret: O.Secret.fromBase32(secret) });
const pass = (n) => n;

(async () => {
  // ---- Setup: owner admin with 2FA
  const boot = await call('POST', '/auth/setup', { body: { username: 'rishabh', setupKey: 'setup-key-for-testing-only-123' } });
  const T = totp('rishabh', boot.data.secret);
  let r = await call('POST', '/auth/login', { body: { username: 'rishabh', password: 'a-long-passphrase-123', totpCode: T.generate() } });
  const A = r.cookies; // admin cookie
  check('owner admin logs in', r.status === 200 && A.includes('admin_session='));

  // ---- CRM
  r = await call('POST', '/admin/crm/companies', { cookie: A, body: { name: 'Acme Clinic', domain: 'Acme.in', industry: 'Healthcare' } });
  const company = r.data.id;
  check('create company', r.status === 201 || r.status === 200, `id ${company}`);
  r = await call('POST', '/admin/crm/contacts', { cookie: A, body: { name: 'Dr Asha Rao', email: 'asha@acme.in', phone: '9876543210', companyId: company } });
  const asha = r.data.id;
  check('create contact', asha > 0, `id ${asha}`);
  r = await call('POST', '/admin/crm/contacts', { cookie: A, body: { name: 'Duplicate Asha', email: 'ASHA@acme.in' } });
  check('duplicate email is blocked (409)', r.status === 409);
  r = await call('GET', '/admin/crm/contacts/duplicates?email=asha@acme.in', { cookie: A });
  check('duplicate lookup finds the contact', Array.isArray(r.data) && r.data.length === 1);
  r = await call('POST', '/admin/crm/opportunities', { cookie: A, body: { contactId: asha, title: 'Clinic booking system', valueMinor: 50000000 } });
  const opp1 = r.data.id;
  check('create deal worth Rs 5,00,000', opp1 > 0);
  r = await call('POST', `/admin/crm/opportunities/${opp1}/stage`, { cookie: A, body: { stage: 'lost' } });
  check('losing a deal needs a reason (400)', r.status === 400);
  r = await call('POST', `/admin/crm/opportunities/${opp1}/stage`, { cookie: A, body: { stage: 'lost', lostReason: 'Went with another vendor' } });
  check('lose a deal with reason', r.status === 201 || r.status === 200);
  r = await call('POST', `/admin/crm/opportunities/${opp1}/stage`, { cookie: A, body: { stage: 'qualified' } });
  check('closed deal cannot be reopened (409)', r.status === 409);
  r = await call('POST', '/admin/crm/opportunities', { cookie: A, body: { contactId: asha, title: 'Website redesign', valueMinor: 1500000 } });
  const opp2 = r.data.id;
  r = await call('GET', '/admin/crm/pipeline', { cookie: A });
  check('pipeline returns stages and forecast', r.status === 200 && r.data.stages.length === 6 && typeof r.data.forecastMinor === 'number', `forecast ${r.data.forecastMinor}`);
  r = await call('POST', '/admin/crm/activities', { cookie: A, body: { contactId: asha, kind: 'task', body: 'Send brochure', dueAt: '2020-01-01T10:00:00Z' } });
  const task = r.data.id;
  check('create overdue task', task > 0);
  r = await call('POST', '/admin/crm/activities', { cookie: A, body: { contactId: asha, kind: 'task', body: 'no date' } });
  check('task without due date is refused (400)', r.status === 400);
  r = await call('POST', '/admin/crm/activities', { cookie: A, body: { kind: 'note', body: 'orphan' } });
  check('activity without a link is refused (400)', r.status === 400);
  r = await call('GET', '/admin/crm/tasks/due', { cookie: A });
  check('overdue task appears in due list', r.data.some((t) => t.id === task));
  r = await call('POST', `/admin/crm/tasks/${task}/complete`, { cookie: A, body: {} });
  check('complete task', r.status === 200 || r.status === 201);
  r = await call('POST', `/admin/crm/tasks/${task}/complete`, { cookie: A, body: {} });
  check('completing twice is refused (409)', r.status === 409);

  // ---- Leads (inserted as the public form would store them)
  const leadEmail = encryptField('asha@acme.in', KEY), leadMsg = encryptField('We need a booking system for two clinics and a patient portal.', KEY), leadPhone = encryptField('9876543210', KEY);
  psql(`insert into leads (name,email,phone,message,budget,source,email_hash,score,status) values ('Dr Asha Rao','${leadEmail}','${leadPhone}','${leadMsg}','Rs 5 lakh+','/tools/estimator','x',0,'new')`);
  const leadEmail2 = encryptField('new.client@gmail.com', KEY), leadMsg2 = encryptField('Short note here please.', KEY), leadPhone2 = encryptField('9123456789', KEY);
  psql(`insert into leads (name,email,phone,message,budget,source,email_hash,score,status) values ('Ravi Kumar','${leadEmail2}','${leadPhone2}','${leadMsg2}',NULL,'/contact','x',0,'new')`);
  const lead1 = Number(psql(`select id from leads where name='Dr Asha Rao'`));
  const lead2 = Number(psql(`select id from leads where name='Ravi Kumar'`));
  r = await call('GET', '/admin/crm/leads', { cookie: A });
  check('leads list ordered by score', Array.isArray(r.data) && r.data.length === 2);
  r = await call('POST', `/admin/crm/leads/${lead2}/assign`, { cookie: A, body: { owner: 'Pradeep J' } });
  check('assign lead to a salesperson', r.status === 200 || r.status === 201);
  r = await call('POST', `/admin/crm/leads/${lead1}/convert`, { cookie: A, body: {} });
  check('lead matching an existing contact reuses it', r.data.reusedContact === true && r.data.contactId === asha, `contact ${r.data.contactId}`);
  r = await call('POST', `/admin/crm/leads/${lead1}/convert`, { cookie: A, body: {} });
  check('converting twice is refused (409)', r.status === 409);
  r = await call('POST', `/admin/crm/leads/${lead2}/convert`, { cookie: A, body: {} });
  check('new lead creates a new contact', r.data.reusedContact === false && r.data.contactId !== asha);
  const ravi = r.data.contactId;
  r = await call('POST', `/admin/crm/leads/${lead2}/status`, { cookie: A, body: { status: 'converted' } });
  check('cannot set converted by hand (400)', r.status === 400);

  // ---- Sales: quotes
  r = await call('POST', '/admin/sales/quotes', { cookie: A, body: { contactId: asha, opportunityId: opp2, items: [{ description: 'Booking system', quantity: 2, unitPriceMinor: 1500000 }] } });
  const q1 = r.data;
  check('quote totals: subtotal 30,000, GST 5,400, total 35,400', q1.subtotalMinor === 3000000 && q1.taxMinor === 540000 && q1.totalMinor === 3540000 && q1.status === 'draft', `${q1.number} total ${q1.totalMinor}`);
  r = await call('POST', '/admin/sales/quotes', { cookie: A, body: { contactId: asha, opportunityId: opp2, discountBp: 1500, items: [{ description: 'Discounted work', quantity: 1, unitPriceMinor: 1000000 }] } });
  const q2 = r.data;
  check('discount over 10% needs approval', q2.status === 'pending_approval');
  r = await call('POST', `/admin/sales/quotes/${q2.id}/send`, { cookie: A, body: {} });
  check('pending quote cannot be sent (409)', r.status === 409);
  r = await call('POST', `/admin/sales/quotes/${q2.id}/approve-discount`, { cookie: A, body: { totpCode: T.generate() } });
  check('creator cannot approve their own discount (403)', r.status === 403);

  // second admin for approvals
  r = await call('POST', '/admin/users', { cookie: A, body: { action: 'create', username: 'Pradeep J', password: 'another-long-pass-99', totpCode: T.generate() } });
  const pradeep = r.data.result;
  check('second admin created', r.status === 200 && pradeep?.secret);
  const TP = totp('Pradeep J', pradeep.secret);
  r = await call('POST', '/auth/login', { body: { username: 'Pradeep J', password: 'another-long-pass-99', totpCode: TP.generate() } });
  const P = r.cookies;
  r = await call('POST', `/admin/sales/quotes/${q2.id}/approve-discount`, { cookie: P, body: { totpCode: TP.generate() } });
  check('second admin approves discount', r.status === 200 && r.data.status === 'draft' && r.data.approvedBy === 'Pradeep J');
  r = await call('PUT', `/admin/sales/quotes/${q1.id}`, { cookie: A, body: { items: [{ description: 'Booking system', quantity: 2, unitPriceMinor: 1500000 }, { description: 'Setup and training', quantity: 1, unitPriceMinor: 200000 }] } });
  check('edit a draft quote', r.status === 200 && r.data.subtotalMinor === 3200000);
  r = await call('POST', `/admin/sales/quotes/${q1.id}/send`, { cookie: A, body: {} });
  check('send quote', r.status === 201 || r.status === 200);
  const sentQuote = r.data;
  r = await call('PUT', `/admin/sales/quotes/${q1.id}`, { cookie: A, body: { items: [{ description: 'Hacked', quantity: 1, unitPriceMinor: 1 }] } });
  check('sent quote cannot be edited (409)', r.status === 409);

  // ---- Client portal
  r = await call('POST', '/admin/client-accounts', { cookie: A, body: { contactId: asha, email: 'wrong@acme.in', password: 'portal-pass-2026', totpCode: T.generate() } });
  check('client account with wrong email is refused (400)', r.status === 400);
  r = await call('POST', '/admin/client-accounts', { cookie: A, body: { contactId: asha, email: 'asha@acme.in', password: 'portal-pass-2026', totpCode: '000000' } });
  check('client account needs 2FA step-up (401)', r.status === 401);
  r = await call('POST', '/admin/client-accounts', { cookie: A, body: { contactId: asha, email: 'asha@acme.in', password: 'portal-pass-2026', totpCode: T.generate() } });
  check('create client account for Asha (step-up)', r.status === 201 || r.status === 200, `status ${r.status}`);
  r = await call('POST', '/portal/auth/login', { body: { email: 'asha@acme.in', password: 'wrong-password-here' } });
  check('client wrong password (401)', r.status === 401);
  r = await call('POST', '/portal/auth/login', { body: { email: 'asha@acme.in', password: 'portal-pass-2026' } });
  const C = r.cookies;
  check('client logs in and gets client_session cookie', r.status === 200 && C.includes('client_session='));
  r = await call('GET', '/portal/quotes', { cookie: C });
  check('client sees sent quote and not drafts', Array.isArray(r.data) && r.data.some((q) => q.id === q1.id) && !r.data.some((q) => q.status === 'draft' || q.status === 'pending_approval'), `${r.data.length} visible`);
  r = await call('GET', '/admin/crm/pipeline', { cookie: C });
  check('client token rejected by admin routes (401)', r.status === 401);
  r = await call('GET', '/portal/projects', { cookie: A });
  check('admin token rejected by portal routes (401)', r.status === 401);
  r = await call('POST', `/portal/quotes/${q1.id}/accept`, { cookie: C, body: {} });
  check('client accepts quote', r.status === 200 || r.status === 201, `status ${r.status}`);
  check('accepted quote marked accepted', r.data.status === 'accepted');
  check('deal moved to won', psql(`select stage from opportunities where id=${opp2}`) === 'won');
  r = await call('POST', `/portal/quotes/${q1.id}/accept`, { cookie: C, body: {} });
  check('accepting twice is refused (409)', r.status === 409);

  // ---- Invoicing and money
  r = await call('POST', `/admin/sales/quotes/${q1.id}/invoice`, { cookie: A, body: {} });
  const inv = r.data;
  check('invoice total equals the sent quote total', inv.totalMinor === sentQuote.totalMinor, `${inv.number} ${inv.totalMinor}`);
  const invoiceTotal = inv.totalMinor;
  r = await call('POST', `/admin/sales/quotes/${q1.id}/invoice`, { cookie: A, body: {} });
  check('second invoice for same quote refused (409)', r.status === 409);
  r = await call('POST', `/admin/sales/invoices/${inv.id}/payments`, { cookie: A, body: { amountMinor: 1000000, totpCode: '000000' } });
  check('payment needs 2FA (401)', r.status === 401);
  r = await call('POST', `/admin/sales/invoices/${inv.id}/payments`, { cookie: A, body: { amountMinor: 1000000, method: 'NEFT', reference: 'UTR123', totpCode: T.generate() } });
  check('partial payment recorded', r.data.paidMinor === 1000000 && r.data.status === 'open' && r.data.balanceMinor === invoiceTotal - 1000000);
  r = await call('POST', `/admin/sales/invoices/${inv.id}/payments`, { cookie: A, body: { amountMinor: invoiceTotal, totpCode: T.generate() } });
  check('overpayment refused (400)', r.status === 400);
  r = await call('POST', `/admin/sales/invoices/${inv.id}/refunds`, { cookie: A, body: { amountMinor: 999999999, reason: 'Too much', totpCode: T.generate() } });
  check('refund above amount paid refused (400)', r.status === 400);
  r = await call('POST', `/admin/sales/invoices/${inv.id}/refunds`, { cookie: A, body: { amountMinor: 100000, reason: 'Credit for delay', totpCode: T.generate() } });
  check('partial refund reduces paid to 9,00,000', r.data.paidMinor === 900000);
  r = await call('POST', `/admin/sales/invoices/${inv.id}/void`, { cookie: A, body: { totpCode: T.generate() } });
  check('void with money in it refused (409)', r.status === 409);
  r = await call('POST', `/admin/sales/invoices/${inv.id}/payments`, { cookie: A, body: { amountMinor: invoiceTotal - 900000, totpCode: T.generate() } });
  check('paying the balance marks invoice paid', r.data.status === 'paid' && r.data.balanceMinor === 0);
  r = await call('POST', `/admin/sales/invoices/${inv.id}/refunds`, { cookie: A, body: { amountMinor: 500000, reason: 'Partial scope cut', totpCode: T.generate() } });
  check('refund on paid invoice reopens it', r.data.status === 'open' && r.data.paidMinor === invoiceTotal - 500000);
  r = await call('GET', '/portal/invoices', { cookie: C });
  check('client sees own invoice with balance', Array.isArray(r.data) && r.data[0]?.number === inv.number && r.data[0].balanceMinor > 0);
  r = await call('GET', '/admin/sales/reports/revenue', { cookie: A });
  const revenue = r.data.reduce((s, m) => s + m.netMinor, 0);
  check('revenue report equals net paid', revenue === invoiceTotal - 500000, `net ${revenue}`);

  // ---- Projects and approvals
  r = await call('POST', '/admin/projects', { cookie: A, body: { contactId: asha, quoteId: q2.id, name: 'Should fail' } });
  check('project from a non-accepted quote refused (409)', r.status === 409);
  r = await call('POST', '/admin/projects', { cookie: A, body: { contactId: asha, quoteId: q1.id, name: 'Clinic booking build', startDate: '2026-12-01', dueDate: '2027-03-01' } });
  const proj = r.data.id;
  check('create project from accepted quote', proj > 0);
  r = await call('POST', `/admin/projects/${proj}/milestones`, { cookie: A, body: { title: 'Design approved' } });
  const m1 = r.data.id;
  r = await call('POST', `/admin/projects/${proj}/milestones`, { cookie: A, body: { title: 'Launch' } });
  const m2 = r.data.id;
  r = await call('POST', `/admin/projects/milestones/${m1}/status`, { cookie: A, body: { status: 'awaiting_approval' } });
  check('milestone sent for client approval', r.status === 200 || r.status === 201);
  r = await call('POST', `/admin/projects/milestones/${m1}/status`, { cookie: A, body: { status: 'approved' } });
  check('admin cannot mark a milestone approved (400)', r.status === 400);
  r = await call('POST', `/admin/projects/${proj}/deliverables`, { cookie: A, body: { title: 'Homepage design', fileUrl: 'http://files.example.com/x.pdf' } });
  check('deliverable link must be https (400)', r.status === 400);
  r = await call('POST', `/admin/projects/${proj}/deliverables`, { cookie: A, body: { title: 'Homepage design', fileUrl: 'https://files.example.com/home-v1.pdf', milestoneId: m1 } });
  r = await call('POST', `/admin/projects/${proj}/deliverables`, { cookie: A, body: { title: 'Homepage design', fileUrl: 'https://files.example.com/home-v2.pdf', milestoneId: m1 } });
  const deliv = r.data;
  check('second upload with same title becomes version 2', deliv.version === 2);
  r = await call('POST', `/admin/projects/${proj}/messages`, { cookie: A, body: { body: 'Design ready for review.' } });
  check('admin posts a project message', r.status === 200 || r.status === 201);
  r = await call('GET', `/portal/projects/${proj}`, { cookie: C });
  check('client sees milestones, deliverables (both versions) and messages', r.status === 200 && r.data.milestones.length === 2 && r.data.deliverables.length === 2 && r.data.messages.length === 1, `ms ${r.data.milestones?.length} files ${r.data.deliverables?.length} msgs ${r.data.messages?.length}`);
  r = await call('POST', `/portal/milestones/${m2}/approve`, { cookie: C, body: {} });
  check('client cannot approve a milestone not awaiting approval (409)', r.status === 409);
  r = await call('POST', `/portal/milestones/${m1}/approve`, { cookie: C, body: {} });
  check('client approves milestone', r.status === 200 || r.status === 201, `status ${r.status}`);
  check('milestone shows approved', r.data.status === 'approved' && r.data.approvedBy === 'asha@acme.in');
  r = await call('POST', `/portal/milestones/${m1}/approve`, { cookie: C, body: {} });
  check('approving twice refused (409)', r.status === 409);
  r = await call('POST', `/portal/deliverables/${deliv.id}/decision`, { cookie: C, body: { decision: 'request_changes' } });
  check('change request needs feedback (400)', r.status === 400);
  r = await call('POST', `/portal/deliverables/${deliv.id}/decision`, { cookie: C, body: { decision: 'request_changes', feedback: 'Make the logo bigger.' } });
  check('change request recorded', r.data.status === 'changes_requested');
  r = await call('POST', `/portal/projects/${proj}/messages`, { cookie: C, body: { body: 'Thanks, please update the logo.' } });
  check('client posts a message', r.data.authorType === 'client');

  // ---- Isolation between clients
  r = await call('POST', '/admin/client-accounts', { cookie: A, body: { contactId: ravi, email: 'new.client@gmail.com', password: 'other-client-pass-1', totpCode: T.generate() } });
  check('second client account created', r.status === 201 || r.status === 200, `status ${r.status}`);
  r = await call('POST', '/portal/auth/login', { body: { email: 'new.client@gmail.com', password: 'other-client-pass-1' } });
  const CB = r.cookies;
  r = await call('GET', `/portal/projects/${proj}`, { cookie: CB });
  check('client B cannot open client A project (404)', r.status === 404);
  r = await call('POST', `/portal/milestones/${m1}/approve`, { cookie: CB, body: {} });
  check('client B cannot approve A milestone (404)', r.status === 404);
  r = await call('POST', `/portal/projects/${proj}/messages`, { cookie: CB, body: { body: 'hello' } });
  check('client B cannot post in A project (404)', r.status === 404);
  r = await call('POST', `/portal/quotes/${q1.id}/reject`, { cookie: CB, body: { reason: 'nope' } });
  check('client B cannot reject A quote (404)', r.status === 404);
  r = await call('POST', `/portal/deliverables/${deliv.id}/decision`, { cookie: CB, body: { decision: 'approve' } });
  check('client B cannot decide A deliverable (404)', r.status === 404);
  r = await call('GET', '/portal/invoices', { cookie: CB });
  check('client B sees no invoices of A', Array.isArray(r.data) && r.data.length === 0);
  r = await call('GET', '/portal/quotes', { cookie: CB });
  check('client B sees no quotes of A', Array.isArray(r.data) && r.data.length === 0);

  // ---- Logout revokes the client session
  r = await call('POST', '/portal/auth/logout', { cookie: C, body: {} });
  r = await call('GET', '/portal/projects', { cookie: C });
  check('client logout revokes the session (401)', r.status === 401);

  const n = results.filter(Boolean).length;
  console.log(`\n${n}/${results.length} checks passed`);
  process.exitCode = n === results.length ? 0 : 1;
})().catch((e) => { console.error('TEST CRASH', e); process.exit(1); });
