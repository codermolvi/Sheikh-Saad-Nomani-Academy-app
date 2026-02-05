#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('📊 Checking server logs...\n');

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  const commands = [
    'echo "📝 Last 30 lines of server logs:"',
    'pm2 logs signaling-server --lines 30 --nostream',
    'echo ""',
    'echo ""',
    'echo "🔍 Checking environment variables:"',
    'pm2 show signaling-server | grep -A 20 "env:" || echo "Could not get env vars from PM2"',
    'echo ""',
    'echo "📄 Checking .env file:"',
    'cat /home/ubuntu/signaling-server-m/.env | grep -E "FIREBASE_API_KEY|PORT"'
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
