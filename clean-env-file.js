#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔧 Cleaning .env file to remove conflicting credentials...\n');

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  const commands = [
    'cd /home/ubuntu/signaling-server-m',
    'echo "🗑️  Removing old Firebase credentials from .env..."',
    // Remove FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY
    // Keep only FIREBASE_API_KEY
    'sed -i "/^FIREBASE_PROJECT_ID=/d" .env',
    'sed -i "/^FIREBASE_CLIENT_EMAIL=/d" .env',
    'sed -i "/^FIREBASE_PRIVATE_KEY=/d" .env',
    'echo "✅ Removed old credentials"',
    'echo ""',
    'echo "📄 New .env file:"',
    'cat .env',
    'echo ""',
    'echo "🔄 Restarting server..."',
    'pm2 restart signaling-server --update-env',
    'sleep 5',
    'echo ""',
    'echo "📊 Server status:"',
    'pm2 list',
    'echo ""',
    'echo "🧪 Testing student2 login..."',
    'curl -X POST http://localhost:5003/api/auth/login -H "Content-Type: application/json" -d \'{"email":"student2@sna.com","password":"asdasd123"}\' -s',
    'echo ""',
    'echo ""',
    'echo "🧪 Testing teacher1 login..."',
    'curl -X POST http://localhost:5003/api/auth/login -H "Content-Type: application/json" -d \'{"email":"teacher1@sna.com","password":"asdasd123"}\' -s'
  ];

  const command = commands.join(' && ');

  conn.exec(command, (err, stream) => {
    if (err) {
      console.error('❌ Error:', err);
      conn.end();
      return;
    }

    stream.on('close', (code) => {
      console.log('\n\n✅ Done!\n');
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
