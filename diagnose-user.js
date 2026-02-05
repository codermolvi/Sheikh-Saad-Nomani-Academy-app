#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔍 Diagnosing user: student2@sna.com\n');

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  const commands = [
    'echo "📊 Checking server logs for any authentication errors..."',
    'pm2 logs signaling-server --lines 50 --nostream | grep -i "student2\\|error\\|firebase" || echo "No relevant logs found"',
    'echo ""',
    'echo "🔍 Checking Firebase configuration..."',
    'cat /home/ubuntu/signaling-server-m/.env | grep -E "FIREBASE_|PORT"',
    'echo ""',
    'echo "📄 Checking if Firebase service account exists..."',
    'ls -lh /home/ubuntu/signaling-server-m/firebase-service-account.json',
    'echo ""',
    'echo "🧪 Testing login API with verbose output..."',
    'curl -X POST http://localhost:5003/api/auth/login \\',
    '  -H "Content-Type: application/json" \\',
    '  -d \'{"email":"student2@sna.com","password":"asdasd123"}\' \\',
    '  -w "\\n\\nHTTP Status: %{http_code}\\nResponse Time: %{time_total}s\\n" \\',
    '  -s',
    'echo ""',
    'echo "🔍 Checking server authentication code..."',
    'grep -A 30 "router.post.*login" /home/ubuntu/signaling-server-m/server-m.js | head -35',
    'echo ""',
    'echo "📊 Checking if Firestore connection is working..."',
    'pm2 logs signaling-server --lines 100 --nostream | grep -i "firestore\\|firebase initialized" || echo "No Firestore logs found"'
  ];

  const command = commands.join(' && ');

  conn.exec(command, (err, stream) => {
    if (err) {
      console.error('❌ Error:', err);
      conn.end();
      return;
    }

    stream.on('close', (code) => {
      console.log('\n\n📤 Diagnosis complete\n');
      conn.end();
    }).on('data', (data) => {
      process.stdout.write(data.toString());
    }).stderr.on('data', (data) => {
      process.stderr.write(data.toString());
    });
  });
}).on('error', (err) => {
  console.error('❌ Connection error:', err.message);
}).connect({
  host: VPS_HOST,
  port: 22,
  username: VPS_USER,
  password: password
});
