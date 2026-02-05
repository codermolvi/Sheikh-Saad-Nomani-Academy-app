#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔍 Checking VPS firewall and server configuration...\n');

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  const commands = [
    'echo "🔥 Checking UFW firewall status:"',
    'sudo ufw status verbose || echo "UFW not active or not installed"',
    'echo ""',
    'echo "📊 Checking if port 5003 is listening:"',
    'sudo netstat -tlnp | grep :5003 || sudo ss -tlnp | grep :5003 || echo "Port 5003 not listening"',
    'echo ""',
    'echo "🔍 Checking server process details:"',
    'ps aux | grep server-m.js | grep -v grep',
    'echo ""',
    'echo "📝 Checking recent PM2 logs:"',
    'pm2 logs signaling-server --lines 50 --nostream',
    'echo ""',
    'echo "🌐 Testing local connectivity:"',
    'curl -v http://localhost:5003 2>&1 | head -20',
    'echo ""',
    'echo "🔍 Checking iptables rules:"',
    'sudo iptables -L -n | grep 5003 || echo "No specific iptables rules for port 5003"',
    'echo ""',
    'echo "📡 Checking if server is bound to 0.0.0.0 or localhost:"',
    'sudo lsof -i :5003 || echo "No process listening on port 5003"'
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
