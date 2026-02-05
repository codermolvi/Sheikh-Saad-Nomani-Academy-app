#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔧 Setting password for teacher1@sna.com and testing login...\n');

const script = `const admin = require('firebase-admin');
const serviceAccount = require('/home/ubuntu/signaling-server-m/firebase-service-account.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

async function testTeacher() {
  try {
    console.log('🔍 Finding teacher1@sna.com...');

    const user = await admin.auth().getUserByEmail('teacher1@sna.com');
    console.log('✅ User found:', user.uid);

    console.log('');
    console.log('🔑 Setting password to: asdasd123');

    await admin.auth().updateUser(user.uid, {
      password: 'asdasd123'
    });

    console.log('✅ Password updated!');

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

testTeacher();
`;

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  conn.sftp((err, sftp) => {
    if (err) {
      console.error('❌ SFTP error:', err);
      conn.end();
      return;
    }

    const remotePath = '/home/ubuntu/signaling-server-m/test-teacher.js';

    sftp.writeFile(remotePath, script, (err) => {
      if (err) {
        console.error('❌ File upload error:', err);
        conn.end();
        return;
      }

      const commands = [
        'cd /home/ubuntu/signaling-server-m',
        'node test-teacher.js',
        'rm test-teacher.js',
        'echo ""',
        'echo "🧪 Testing teacher login now..."',
        'curl -X POST http://localhost:5003/api/auth/login -H "Content-Type: application/json" -d \'{"email":"teacher1@sna.com","password":"asdasd123"}\' -s'
      ];

      const command = commands.join(' && ');

      conn.exec(command, (err, stream) => {
        if (err) {
          console.error('❌ Error:', err);
          conn.end();
          return;
        }

        stream.on('close', (code) => {
          console.log('\n\n📤 Done!\n');
          conn.end();
        }).on('data', (data) => {
          process.stdout.write(data.toString());
        }).stderr.on('data', (data) => {
          process.stderr.write(data.toString());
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
