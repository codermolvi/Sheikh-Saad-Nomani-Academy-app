#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔧 Updating server to use saad-nomani-academy Firebase project...\n');

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  const commands = [
    'cd /home/ubuntu/signaling-server-m',
    'echo "📄 Current Firebase configuration:"',
    'grep FIREBASE .env | head -5',
    'echo ""',
    'echo ""',
    'echo "🔧 Updating .env file to use saad-nomani-academy..."',
    // Update FIREBASE_PROJECT_ID
    'sed -i "s/FIREBASE_PROJECT_ID=tarteel1-b4050/FIREBASE_PROJECT_ID=saad-nomani-academy/g" .env',
    // Update FIREBASE_CLIENT_EMAIL
    'sed -i "s/firebase-adminsdk-fbsvc@tarteel1-b4050.iam.gserviceaccount.com/firebase-adminsdk-fbsvc@saad-nomani-academy.iam.gserviceaccount.com/g" .env',
    'echo "✅ Updated .env file"',
    'echo ""',
    'echo "📄 New Firebase configuration in .env:"',
    'grep FIREBASE .env | head -5',
    'echo ""',
    'echo ""',
    'echo "⚠️  IMPORTANT: You need to provide the correct service account JSON file for saad-nomani-academy"',
    'echo "   The server will need the firebase-service-account.json file updated."',
    'echo "   Please download it from Firebase Console: https://console.firebase.google.com/"',
    'echo "   Project: saad-nomani-academy > Project Settings > Service Accounts > Generate New Private Key"',
    'echo ""'
  ];

  const command = commands.join(' && ');

  conn.exec(command, (err, stream) => {
    if (err) {
      console.error('❌ Error:', err);
      conn.end();
      return;
    }

    stream.on('close', (code) => {
      console.log('\n📤 Done!\n');
      console.log('⚠️  NEXT STEPS:');
      console.log('1. Download the service account JSON from Firebase Console');
      console.log('2. Upload it to the server at: /home/ubuntu/signaling-server-m/firebase-service-account.json');
      console.log('3. Restart the server\n');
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
