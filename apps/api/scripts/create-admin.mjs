// First-admin bootstrap. Usage (from apps/api, with DATABASE_URL set):
//   ADMIN_PASSWORD='a-long-passphrase' node scripts/create-admin.mjs <username>
// Then enrol 2FA via POST /v1/auth/setup with ADMIN_SETUP_KEY.
import { pbkdf2, randomBytes } from 'crypto';
import { promisify } from 'util';
import pg from 'pg';

const username = (process.argv[2] ?? '').trim();
const password = process.env.ADMIN_PASSWORD ?? '';
if (!/^[A-Za-z0-9 ._-]{3,64}$/.test(username)) { console.error('Username must be 3-64 safe characters.'); process.exit(1); }
if (password.length < 12) { console.error('ADMIN_PASSWORD must be at least 12 characters.'); process.exit(1); }
if (!process.env.DATABASE_URL) { console.error('DATABASE_URL is required.'); process.exit(1); }

const salt = randomBytes(16);
const hash = await promisify(pbkdf2)(password, salt, 100000, 32, 'sha256');
const stored = `pbkdf2$100000$${salt.toString('hex')}$${hash.toString('hex')}`;

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_URL.includes('sslmode=disable') ? false : { rejectUnauthorized: true } });
try {
  await pool.query('insert into users (username, password_hash, role) values ($1, $2, $3)', [username, stored, 'admin']);
  console.log(`Created admin "${username}". Next: enrol 2FA with POST /v1/auth/setup.`);
} catch (e) {
  console.error(e.code === '23505' ? 'That username already exists.' : e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
