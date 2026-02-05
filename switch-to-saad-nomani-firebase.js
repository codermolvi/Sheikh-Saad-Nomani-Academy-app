#!/usr/bin/env node

const { Client } = require('ssh2');
const fs = require('fs');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔧 Switching server to saad-nomani-academy Firebase project...\n');
console.log('⚠️  IMPORTANT: This requires the Firebase service account JSON file\n');
console.log('Please provide the path to your saad-nomani-academy service account JSON file,');
console.log('or press Ctrl+C if you need to download it from Firebase Console first.\n');
console.log('Firebase Console: https://console.firebase.google.com/');
console.log('Project: saad-nomani-academy > Project Settings > Service Accounts > Generate New Private Key\n');

// For now, let's just update the .env file and show instructions
const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  const commands = [
    'cd /home/ubuntu/signaling-server-m',
    'echo "📄 Backing up current configuration..."',
    'cp .env .env.backup.tarteel1',
    'cp firebase-service-account.json firebase-service-account.json.backup.tarteel1',
    'echo "✅ Backup created"',
    'echo ""',
    'echo "🔧 Updating .env to use saad-nomani-academy project..."',
    // Update FIREBASE_PROJECT_ID
    'sed -i "s/FIREBASE_PROJECT_ID=.*/FIREBASE_PROJECT_ID=saad-nomani-academy/g" .env',
    'echo "✅ Updated FIREBASE_PROJECT_ID"',
    'echo ""',
    'echo "📄 Updated .env configuration:"',
    'grep FIREBASE .env',
    'echo ""',
    'echo "⚠️  You need to update the firebase-service-account.json file!"',
    'echo "   Current file is still for tarteel1-b4050 project"',
    'echo ""',
    'echo "📝 Steps to complete the migration:"',
    'echo "   1. Go to https://console.firebase.google.com/"',
    'echo "   2. Select project: saad-nomani-academy"',
    'echo "   3. Go to Project Settings > Service Accounts"',
    'echo "   4. Click Generate New Private Key"',
    'echo "   5. Save the JSON file"',
    'echo "   6. Upload it to: /home/ubuntu/signaling-server-m/firebase-service-account.json"',
    'echo "   7. Restart the server with: pm2 restart signaling-server"',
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
      console.log('\n📤 Configuration updated (partial)\n');
      console.log('⚠️  NEXT: Upload the saad-nomani-academy service account JSON file');
      console.log('Then I can complete the migration and restart the server.\n');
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
