#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🧪 Testing login with student2@sna.com...\n');

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  const commands = [
    'echo "🔍 Testing login API with student2@sna.com..."',
    'curl -X POST http://localhost:5003/api/auth/login \\',
    '  -H "Content-Type: application/json" \\',
    '  -d \'{"email":"student2@sna.com","password":"asdasd123"}\' \\',
    '  -w "\\n\\nHTTP Status: %{http_code}\\n" \\',
    '  -s',
    'echo ""',
    'echo ""',
    'echo "📊 Checking if user exists in Firestore..."',
    'echo "   (Looking for student2@sna.com in Firebase)"',
    'echo ""',
    'echo "📝 Recent server logs:"',
    'pm2 logs signaling-server --lines 20 --nostream',
    'echo ""',
    'echo "🔍 Checking Firebase configuration:"',
    'grep -E "FIREBASE_API_KEY|FIREBASE_PROJECT" /home/ubuntu/signaling-server-m/.env',
    'echo ""',
    'echo "📄 Checking Firebase service account:"',
    'head -5 /home/ubuntu/signaling-server-m/firebase-service-account.json'
  ];

  const command = commands.join(' && ');

  conn.exec(command, (err, stream) => {
    if (err) {
      console.error('❌ Error:', err);
      conn.end();
      return;
    }

    stream.on('close', (code) => {
      console.log('\n\n📤 Connection closed\n');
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
