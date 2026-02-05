#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔍 Finding server location on VPS...\n');

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  const commands = [
    'echo "📂 Current directory:"',
    'pwd',
    'echo ""',
    'echo "📋 Listing home directory contents:"',
    'ls -la ~/',
    'echo ""',
    'echo "🔍 Searching for server-m.js file:"',
    'find /home/ubuntu -name "server-m.js" 2>/dev/null || echo "Not found in /home/ubuntu"',
    'find /root -name "server-m.js" 2>/dev/null || echo "Not found in /root (permission denied is ok)"',
    'find /opt -name "server-m.js" 2>/dev/null || echo "Not found in /opt"',
    'find /var -name "server-m.js" 2>/dev/null || echo "Not found in /var"',
    'echo ""',
    'echo "📊 Current PM2 processes:"',
    'pm2 list',
    'echo ""',
    'echo "🔍 PM2 process details:"',
    'pm2 show signaling-server 2>/dev/null || echo "Process signaling-server not found in PM2"',
    'echo ""',
    'echo "📁 Checking common server locations:"',
    'ls -la /home/ubuntu/server* 2>/dev/null || echo "No server* directories in /home/ubuntu"',
    'ls -la /home/ubuntu/*server* 2>/dev/null || echo "No *server* directories in /home/ubuntu"'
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
