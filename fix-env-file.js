#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔧 Fixing .env file...\n');

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  const commands = [
    'cd /home/ubuntu/signaling-server-m',
    'echo "📄 Current .env file:"',
    'cat .env',
    'echo ""',
    'echo "🔧 Fixing .env file..."',
    // Remove the malformed line
    'sed -i "/^}\'FIREBASE_API_KEY/d" .env',
    // Remove any duplicate FIREBASE_API_KEY lines
    'sed -i "/^FIREBASE_API_KEY=/d" .env',
    // Add clean FIREBASE_API_KEY at the end
    'echo "FIREBASE_API_KEY=AIzaSyA6WeuzikZuLKvDNjFAFQmwyNhTO8Gg5IQ" >> .env',
    'echo ""',
    'echo "📄 Fixed .env file:"',
    'cat .env',
    'echo ""',
    'echo "🔄 Restarting server..."',
    'pm2 restart signaling-server',
    'sleep 3',
    'echo ""',
    'echo "📊 Server status:"',
    'pm2 list',
    'echo ""',
    'echo "🧪 Testing login..."',
    'curl -X POST http://localhost:5003/api/auth/login -H "Content-Type: application/json" -d \'{"email":"student2@sna.com","password":"asdasd123"}\' -s | head -20'
  ];

  const command = commands.join(' && ');

  conn.exec(command, (err, stream) => {
    if (err) {
      console.error('❌ Error:', err);
      conn.end();
      return;
    }

    stream.on('close', (code) => {
      console.log('\n\n📤 Done!\n');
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
