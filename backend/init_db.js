/**
 * Blink2Speak DBMS - Automated Database Initializer
 * Reads and executes all .sql files in sequential order.
 */

const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '.env') });

const config = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  multipleStatements: true
};

const sqlFiles = [
  'schema.sql',
  'triggers.sql',
  'views.sql',
  'procedures.sql',
  'indexes.sql',
  'sample_data.sql'
];

async function initializeDatabase() {
  console.log('====================================================');
  console.log('🚀 Starting Blink2Speak Database Initialization');
  console.log(`Connecting to MySQL host: ${config.host}:${config.port} as ${config.user}`);
  console.log('====================================================');

  let connection;
  try {
    connection = await mysql.createConnection(config);
    console.log('Connected to MySQL server.');

    const dbDir = path.join(__dirname, '..', 'database');

    for (const filename of sqlFiles) {
      const filePath = path.join(dbDir, filename);
      if (!fs.existsSync(filePath)) {
        console.warn(`⚠️ Warning: ${filename} not found at ${filePath}. Skipping.`);
        continue;
      }

      console.log(`\n⏳ Executing: ${filename}...`);
      const sqlContent = fs.readFileSync(filePath, 'utf8');

      // Execute SQL content
      await connection.query(sqlContent);
      console.log(`✅ Successfully executed: ${filename}`);
    }

    // Verify row counts
    console.log('\n====================================================');
    console.log('📊 Verifying Table Row Counts:');
    console.log('====================================================');
    const [tables] = await connection.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'blink2speak_db' AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `);

    for (const row of tables) {
      const tableName = row.TABLE_NAME || row.table_name;
      const [countResult] = await connection.query(`SELECT COUNT(*) AS total FROM blink2speak_db.${tableName}`);
      console.log(` - ${tableName.padEnd(30)}: ${countResult[0].total} rows`);
    }

    console.log('\n🎉 Database initialization finished successfully!');
    console.log('Ready to run the backend server with: npm start');
  } catch (error) {
    console.error('\n❌ Initialization Error:', error.message);
    if (error.code === 'ECONNREFUSED') {
      console.error('\n👉 Could not connect to MySQL server. Please ensure:');
      console.error('   1. MySQL Server is installed and running (e.g. XAMPP Control Panel, or Windows Service).');
      console.error('   2. The credentials in backend/.env match your MySQL settings.');
    }
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

initializeDatabase();
