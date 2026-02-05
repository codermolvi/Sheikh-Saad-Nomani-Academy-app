#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔥 Opening port 5003 in UFW firewall...\n');

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  const commands = [
    'echo "🔥 Adding port 5003 to UFW firewall..."',
    'sudo ufw allow 5003/tcp',
    'echo ""',
    'echo "📊 Firewall status after adding port 5003:"',
    'sudo ufw status | grep 5003',
    'echo ""',
    'echo "🔄 Reloading UFW firewall..."',
    'sudo ufw reload',
    'echo ""',
    'echo "✅ Testing server connectivity from localhost:"',
    'curl -s http://localhost:5003 | head -5',
    'echo ""',
    'echo "✅ Port 5003 is now open in the firewall!"'
  ];

  const command = commands.join(' && ');

  conn.exec(command, (err, stream) => {
    if (err) {
      console.error('❌ Error:', err);
      conn.end();
      return;
    }

    stream.on('close', (code) => {
      if (code === 0) {
        console.log('\n\n✅ SUCCESS! Port 5003 is now accessible from the internet.');
        console.log('📱 Your apps should now be able to connect to the server.\n');
      } else {
        console.log('\n\n⚠️ Warning: Command exited with code:', code);
      }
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
