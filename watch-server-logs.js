#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('📊 Watching server logs in real-time...\n');
console.log('Try logging in now, and I\'ll show you what happens on the server.\n');
console.log('Press Ctrl+C to stop.\n');
console.log('─'.repeat(80));
console.log('\n');

const conn = new Client();

conn.on('ready', () => {
  // Watch logs in real-time
  conn.exec('pm2 logs signaling-server --lines 0', (err, stream) => {
    if (err) {
      console.error('❌ Error:', err);
      conn.end();
      return;
    }

    stream.on('data', (data) => {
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

// Handle Ctrl+C gracefully
process.on('SIGINT', () => {
  console.log('\n\n📤 Stopping log watch...');
  conn.end();
  process.exit(0);
});
