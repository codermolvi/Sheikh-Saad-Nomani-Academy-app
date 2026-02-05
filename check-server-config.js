#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔍 Checking server configuration...\n');

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  const commands = [
    'echo "📁 Server directory contents:"',
    'ls -la /home/ubuntu/signaling-server-m/',
    'echo ""',
    'echo "📝 Checking .env file:"',
    'cat /home/ubuntu/signaling-server-m/.env',
    'echo ""',
    'echo "🔍 Checking if Firebase service account exists:"',
    'ls -lh /home/ubuntu/signaling-server-m/firebase-service-account.json',
    'echo ""',
    'echo "📊 PM2 process info:"',
    'pm2 describe signaling-server',
    'echo ""',
    'echo "🌐 Testing login endpoint:"',
    'curl -X POST http://localhost:5003/api/auth/login -H "Content-Type: application/json" -d \'{"email":"test@example.com","password":"test123"}\' -v',
    'echo ""',
    'echo "📝 Recent error logs:"',
    'tail -50 /home/ubuntu/.pm2/logs/signaling-server-error.log',
    'echo ""',
    'echo "📝 Recent output logs:"',
    'tail -20 /home/ubuntu/.pm2/logs/signaling-server-out.log'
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
