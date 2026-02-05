#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('👀 Watching for login attempts in real-time...\n');
console.log('📱 Now try logging in from your Student/Teacher app.');
console.log('    I will show you exactly what the server receives.\n');
console.log('─'.repeat(80));
console.log('\n');

const conn = new Client();

conn.on('ready', () => {
  // Watch logs in real-time
  conn.exec('pm2 logs signaling-server --lines 0 --raw', (err, stream) => {
    if (err) {
      console.error('❌ Error:', err);
      conn.end();
      return;
    }

    let lastTime = Date.now();

    stream.on('data', (data) => {
      const output = data.toString();
      const now = Date.now();

      // Add timestamp prefix for each line
      if (now - lastTime > 1000) {
        process.stdout.write(`\n[${new Date().toLocaleTimeString()}] `);
      }
      lastTime = now;

      process.stdout.write(output);
    }).stderr.on('data', (data) => {
      const output = data.toString();
      if (output.includes('Error') || output.includes('error')) {
        process.stderr.write('⚠️ ERROR: ' + output);
      }
    });
  });

  console.log('✅ Watching server logs...\n');
  console.log('Press Ctrl+C to stop.\n');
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
