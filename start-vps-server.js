#!/usr/bin/env node

const { Client } = require('ssh2');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

console.log('🚀 VPS Server Manager - Starting Signaling Server\n');

// VPS Configuration
const VPS_HOST = '148.113.203.250';
const VPS_USER = 'root';
const SERVER_PATH = '/root/webrtc-server'; // Adjust if different

function question(query) {
  return new Promise(resolve => rl.question(query, resolve));
}

async function connectAndStartServer() {
  const password = await question('Enter SSH password for root@148.113.203.250: ');

  console.log('\n🔌 Connecting to VPS...');

  const conn = new Client();

  conn.on('ready', () => {
    console.log('✅ Connected to VPS\n');

    // Execute commands to check and start the server
    const commands = [
      'echo "📍 Checking current location..."',
      'pwd',
      `echo "📂 Navigating to server directory..."`,
      `cd ${SERVER_PATH} || echo "❌ Directory not found: ${SERVER_PATH}"`,
      `echo "📋 Checking PM2 processes..."`,
      `pm2 list`,
      `echo "🔄 Starting/Restarting signaling server..."`,
      `cd ${SERVER_PATH} && pm2 restart signaling-server || pm2 start server-m.js --name signaling-server`,
      `echo "📊 Checking server status..."`,
      `pm2 list`,
      `echo "📝 Showing recent logs..."`,
      `pm2 logs signaling-server --lines 20 --nostream`,
      `echo "💾 Saving PM2 process list..."`,
      `pm2 save`,
      `echo "\n✅ Done! Server should be running on port 5003"`
    ];

    const command = commands.join(' && ');

    conn.exec(command, (err, stream) => {
      if (err) {
        console.error('❌ Error executing command:', err);
        conn.end();
        rl.close();
        return;
      }

      stream.on('close', (code, signal) => {
        console.log(`\n\n📤 Connection closed (exit code: ${code})`);
        conn.end();
        rl.close();
      }).on('data', (data) => {
        process.stdout.write(data.toString());
      }).stderr.on('data', (data) => {
        process.stderr.write(data.toString());
      });
    });
  }).on('error', (err) => {
    console.error('❌ Connection error:', err.message);
    rl.close();
  }).connect({
    host: VPS_HOST,
    port: 22,
    username: VPS_USER,
    password: password
  });
}

// Run the script
connectAndStartServer().catch(err => {
  console.error('❌ Error:', err);
  rl.close();
});
