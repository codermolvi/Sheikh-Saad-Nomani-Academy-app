#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔧 Fixing server step by step...\n');

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  // Step 1: Kill old processes
  conn.exec('sudo pkill -f "server-m.js"; sleep 2; ps aux | grep server-m.js | grep -v grep', (err, stream) => {
    stream.on('data', (data) => {
      console.log('Old processes:', data.toString() || 'None found ✓');
    });

    stream.on('close', () => {
      // Step 2: Clean PM2
      console.log('\n🧹 Cleaning PM2...');
      conn.exec('pm2 delete all 2>/dev/null; pm2 kill; sleep 2', (err, stream2) => {
        stream2.on('data', (data) => process.stdout.write(data.toString()));

        stream2.on('close', () => {
          // Step 3: Add Firebase API key
          console.log('\n📝 Adding FIREBASE_API_KEY...');
          const addKeyCmd = 'cd /home/ubuntu/signaling-server-m && grep -q "FIREBASE_API_KEY" .env || echo "FIREBASE_API_KEY=AIzaSyA6WeuzikZuLKvDNjFAFQmwyNhTO8Gg5IQ" >> .env';
          conn.exec(addKeyCmd, (err, stream3) => {
            stream3.on('data', (data) => process.stdout.write(data.toString()));

            stream3.on('close', () => {
              // Step 4: Start server
              console.log('\n🚀 Starting server...');
              conn.exec('cd /home/ubuntu/signaling-server-m && pm2 start server-m.js --name signaling-server; sleep 5; pm2 list; pm2 save', (err, stream4) => {
                stream4.on('data', (data) => process.stdout.write(data.toString()));

                stream4.on('close', () => {
                  // Step 5: Test server
                  console.log('\n\n🧪 Testing server...');
                  conn.exec('curl -s http://localhost:5003', (err, stream5) => {
                    stream5.on('data', (data) => {
                      console.log('Server response:', data.toString());
                    });

                    stream5.on('close', () => {
                      console.log('\n✅ Done! Try logging in now.\n');
                      conn.end();
                    });
                  });
                });
              });
            });
          });
        });
      });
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
