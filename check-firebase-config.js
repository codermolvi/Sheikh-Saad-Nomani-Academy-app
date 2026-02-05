#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔍 Checking Firebase configuration...\n');

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  const commands = [
    'echo "📄 Server .env Firebase Config:"',
    'echo "================================"',
    'cat /home/ubuntu/signaling-server-m/.env | grep FIREBASE',
    'echo ""',
    'echo ""',
    'echo "📄 Firebase Service Account:"',
    'echo "================================"',
    'cat /home/ubuntu/signaling-server-m/firebase-service-account.json | head -10',
    'echo ""',
    'echo ""',
    'echo "📄 Admin App Firebase Config:"',
    'echo "================================"',
    'cat "/mnt/f/shaikh saad nomani academy/admin/src/firebase/config.js" 2>/dev/null || echo "Not found on server"',
    'echo ""',
    'echo ""',
    'echo "📄 Student App Firebase Config:"',
    'echo "================================"',
    'cat "/mnt/f/shaikh saad nomani academy/student/lib/services/firebase_config.dart" 2>/dev/null | head -20 || echo "Not found on server"',
    'echo ""',
    'echo ""',
    'echo "📄 Teacher App Firebase Config:"',
    'echo "================================"',
    'cat "/mnt/f/shaikh saad nomani academy/teacher/lib/services/firebase_config.dart" 2>/dev/null | head -20 || echo "Not found on server"'
  ];

  const command = commands.join(' && ');

  conn.exec(command, (err, stream) => {
    if (err) {
      console.error('❌ Error:', err);
      conn.end();
      return;
    }

    stream.on('close', (code) => {
      console.log('\n\n📤 Done\n');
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
