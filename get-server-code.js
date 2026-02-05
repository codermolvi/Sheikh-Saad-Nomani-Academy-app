#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('📥 Getting server-m.js code...\n');

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  const command = 'cat /home/ubuntu/signaling-server-m/server-m.js';

  conn.exec(command, (err, stream) => {
    if (err) {
      console.error('❌ Error:', err);
      conn.end();
      return;
    }

    let output = '';

    stream.on('close', (code) => {
      // Save to local file
      const fs = require('fs');
      fs.writeFileSync('/mnt/f/shaikh saad nomani academy/server-m-backup.js', output);
      console.log('\n\n✅ Server code saved to server-m-backup.js\n');
      conn.end();
    }).on('data', (data) => {
      output += data.toString();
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
