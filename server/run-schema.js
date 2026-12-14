// server/run-schema.js
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool } from './src/db.js'; // Note: make sure this path matches your folder structure

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runSchema() {
  try {
    const sqlPath = path.join(__dirname, 'sql', 'schema.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    
    console.log('⏳ Running schema.sql...');
    await pool.query(sql);
    console.log('✅ Schema executed successfully! Tables and functions created.');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error running schema:');
    console.error(err.message);
    process.exit(1);
  }
}

runSchema();s