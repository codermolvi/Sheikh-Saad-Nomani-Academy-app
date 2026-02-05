#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🧪 Testing Login API and watching server logs...\n');

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  const commands = [
    'echo "📊 Checking current server status:"',
    'pm2 list | grep signaling-server',
    'echo ""',
    'echo "🔍 Checking if server is listening on port 5003:"',
    'sudo netstat -tlnp | grep :5003 || sudo ss -tlnp | grep :5003',
    'echo ""',
    'echo "📝 Checking recent server logs (last 30 lines):"',
    'pm2 logs signaling-server --lines 30 --nostream',
    'echo ""',
    'echo "🧪 Testing login with a real Firebase user..."',
    'echo "   (This will show if Firebase authentication is working)"',
    'echo ""',
    'curl -X POST http://localhost:5003/api/auth/login \\',
    '  -H "Content-Type: application/json" \\',
    '  -d \'{"email":"your-test-email@example.com","password":"test-password"}\' \\',
    '  -v 2>&1 | head -40',
    'echo ""',
    'echo ""',
    'echo "🔍 Checking Firebase API Key in environment:"',
    'grep FIREBASE_API_KEY /home/ubuntu/signaling-server-m/.env || echo "Firebase API Key not found"',
    'echo ""',
    'echo "🔍 Checking if Firebase service account file exists:"',
    'ls -lh /home/ubuntu/signaling-server-m/firebase-service-account.json',
    'echo ""',
    'echo "📊 Server process details:"',
    'ps aux | grep "server-m.js" | grep -v grep'
  ];

  const command = commands.join(' && ');

  conn.exec(command, (err, stream) => {
    if (err) {
      console.error('❌ Error:', err);
      conn.end();
      return;
    }

    stream.on('close', (code) => {
      console.log('\n\n📤 Connection closed');
      console.log('\n📝 Now please try logging in from your Student/Teacher app.');
      console.log('   I will watch the logs to see what happens.\n');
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
