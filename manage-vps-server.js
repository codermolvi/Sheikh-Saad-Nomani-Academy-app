#!/usr/bin/env node

const { Client } = require('ssh2');

console.log('🚀 VPS Server Manager - Starting Signaling Server\n');

// VPS Configuration
const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const SERVER_PATH = '/home/ubuntu/signaling-server-m';

// Get password from command line argument
const password = process.argv[2];

if (!password) {
  console.error('❌ Error: Password not provided');
  console.log('\nUsage: node manage-vps-server.js <password>');
  process.exit(1);
}

console.log('🔌 Connecting to VPS...');

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  // Execute commands to check and start the server
  const commands = [
    'echo "📍 Current directory:"',
    'pwd',
    'echo ""',
    'echo "📂 Navigating to server directory..."',
    `cd ${SERVER_PATH} && pwd || (echo "❌ Directory not found: ${SERVER_PATH}" && exit 1)`,
    'echo ""',
    'echo "📋 Current PM2 processes:"',
    'pm2 list',
    'echo ""',
    'echo "🔄 Starting/Restarting signaling server..."',
    `cd ${SERVER_PATH} && (pm2 restart signaling-server 2>/dev/null || pm2 start server-m.js --name signaling-server)`,
    'echo ""',
    'echo "📊 Updated PM2 processes:"',
    'pm2 list',
    'echo ""',
    'echo "📝 Recent server logs (last 30 lines):"',
    'pm2 logs signaling-server --lines 30 --nostream',
    'echo ""',
    'echo "💾 Saving PM2 process list..."',
    'pm2 save',
    'echo ""',
    'echo "🔍 Testing server connectivity..."',
    'curl -s http://localhost:5003 || echo "Server may still be starting..."',
    'echo ""',
    'echo "✅ Done! Server should be running on port 5003"',
    'echo "🌐 Access URL: http://148.113.203.250:5003"'
  ];

  const command = commands.join(' && ');

  conn.exec(command, (err, stream) => {
    if (err) {
      console.error('❌ Error executing command:', err);
      conn.end();
      process.exit(1);
    }

    stream.on('close', (code, signal) => {
      console.log(`\n\n📤 Connection closed (exit code: ${code})`);

      if (code === 0) {
        console.log('\n✅ SUCCESS! The signaling server is now running.');
        console.log('📱 Your Teacher and Student apps should now be able to login.\n');
      } else {
        console.log('\n⚠️ Warning: Command exited with non-zero code. Check the logs above.\n');
      }

      conn.end();
      process.exit(code);
    }).on('data', (data) => {
      process.stdout.write(data.toString());
    }).stderr.on('data', (data) => {
      process.stderr.write('⚠️ ' + data.toString());
    });
  });
}).on('error', (err) => {
  console.error('❌ Connection error:', err.message);
  console.log('\nPossible issues:');
  console.log('  - Incorrect password');
  console.log('  - Server is unreachable');
  console.log('  - SSH service not running\n');
  process.exit(1);
}).connect({
  host: VPS_HOST,
  port: 22,
  username: VPS_USER,
  password: password,
  readyTimeout: 10000
});
