import 'dotenv/config';
import pg from 'pg';

// Test with raw pg client - us-east-1 pooler
const client = new pg.Client({
  host: 'aws-0-us-east-1.pooler.supabase.com',
  port: 5432,
  database: 'postgres',
  user: 'postgres.wlweexddutdyeajfvaix',
  password: 'De7824$$De7824',   // raw password, no encoding
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 10000,
});

try {
  await client.connect();
  const r = await client.query('SELECT current_database()');
  console.log('SUCCESS:', r.rows[0].current_database);
} catch (e) {
  console.error('ERROR:', e.message);
} finally {
  await client.end();
}
