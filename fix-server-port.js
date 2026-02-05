#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔧 Fixing server port configuration...\n');

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  const commands = [
    'echo "📝 Backing up current .env file..."',
    'cp /home/ubuntu/signaling-server-m/.env /home/ubuntu/signaling-server-m/.env.backup',
    'echo ""',
    'echo "🔧 Updating PORT from 5005 to 5003..."',
    'sed -i "s/PORT=5005/PORT=5003/g" /home/ubuntu/signaling-server-m/.env',
    'sed -i "s|SOCKET_URL=http://148.113.203.250:5005|SOCKET_URL=http://148.113.203.250:5003|g" /home/ubuntu/signaling-server-m/.env',
    'echo ""',
    'echo "📝 Updated .env file:"',
    'cat /home/ubuntu/signaling-server-m/.env',
    'echo ""',
    'echo "🔄 Stopping the server..."',
    'pm2 stop signaling-server',
    'echo ""',
    'echo "🗑️ Deleting old PM2 process..."',
    'pm2 delete signaling-server',
    'echo ""',
    'echo "🚀 Starting server with correct port..."',
    'cd /home/ubuntu/signaling-server-m && pm2 start server-m.js --name signaling-server',
    'echo ""',
    'echo "📊 Server status:"',
    'pm2 list',
    'echo ""',
    'echo "📝 Saving PM2 configuration..."',
    'pm2 save',
    'echo ""',
    'echo "⏰ Waiting 3 seconds for server to start..."',
    'sleep 3',
    'echo ""',
    'echo "🔍 Testing server..."',
    'curl -s http://localhost:5003',
    'echo ""',
    'echo ""',
    'echo "✅ Server should now be running on port 5003!"'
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
        console.log('\n\n✅ SUCCESS! Server is now running on port 5003.');
        console.log('📱 Try logging in to your apps now!\n');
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
