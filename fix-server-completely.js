#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔧 Fixing server completely...\n');

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  const commands = [
    'echo "🛑 Killing all old server processes..."',
    'pkill -f "server-m.js" || echo "No old processes found"',
    'sleep 2',
    'echo ""',
    'echo "🧹 Cleaning PM2..."',
    'pm2 delete all || echo "No PM2 processes"',
    'pm2 kill',
    'sleep 2',
    'echo ""',
    'echo "📝 Adding FIREBASE_API_KEY to .env file..."',
    'cd /home/ubuntu/signaling-server-m',
    'echo "" >> .env',
    'echo "FIREBASE_API_KEY=AIzaSyA6WeuzikZuLKvDNjFAFQmwyNhTO8Gg5IQ" >> .env',
    'echo ""',
    'echo "📄 Updated .env file content:"',
    'cat .env',
    'echo ""',
    'echo "🚀 Starting fresh PM2..."',
    'pm2 start server-m.js --name signaling-server',
    'echo ""',
    'echo "⏰ Waiting 5 seconds for server to start..."',
    'sleep 5',
    'echo ""',
    'echo "📊 PM2 Status:"',
    'pm2 list',
    'echo ""',
    'echo "📝 Server logs:"',
    'pm2 logs signaling-server --lines 20 --nostream',
    'echo ""',
    'echo "🔍 Checking port 5003:"',
    'sudo netstat -tlnp | grep :5003 || sudo ss -tlnp | grep :5003',
    'echo ""',
    'echo "🧪 Testing server:"',
    'curl -s http://localhost:5003',
    'echo ""',
    'echo ""',
    'echo "💾 Saving PM2 config:"',
    'pm2 save',
    'echo ""',
    'echo "✅ Server should now be working!"'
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
        console.log('\n\n✅ SUCCESS! Server is completely fixed and running.');
        console.log('📱 Now try logging in to your Student/Teacher app!\n');
      } else {
        console.log('\n\n⚠️ Warning: Some commands may have failed. Check the output above.\n');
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
