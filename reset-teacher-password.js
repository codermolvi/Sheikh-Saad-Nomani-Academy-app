#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

const teacherEmail = 'teacher104@test.com';
const newPassword = 'asdasd123';

console.log(`🔧 Resetting password for ${teacherEmail}...\n`);

const resetPasswordScript = `const admin = require('firebase-admin');
const serviceAccount = require('/home/ubuntu/signaling-server-m/firebase-service-account.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

async function resetPassword() {
  try {
    console.log('🔍 Finding user: ${teacherEmail}');

    const user = await admin.auth().getUserByEmail('${teacherEmail}');
    console.log('✅ User found:', user.uid);
    console.log('   Display Name:', user.displayName);

    console.log('');
    console.log('🔑 Updating password to: ${newPassword}');

    await admin.auth().updateUser(user.uid, {
      password: '${newPassword}'
    });

    console.log('✅ Password updated successfully!');
    console.log('');
    console.log('📝 You can now login with:');
    console.log('   Email: ${teacherEmail}');
    console.log('   Password: ${newPassword}');

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

resetPassword();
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

    const remotePath = '/home/ubuntu/signaling-server-m/reset-password.js';

    sftp.writeFile(remotePath, resetPasswordScript, (err) => {
      if (err) {
        console.error('❌ File upload error:', err);
        conn.end();
        return;
      }

      const commands = [
        'cd /home/ubuntu/signaling-server-m',
        'node reset-password.js',
        'rm reset-password.js',
        'echo ""',
        'echo "🧪 Testing teacher login now..."',
        `curl -X POST http://localhost:5003/api/auth/login -H "Content-Type: application/json" -d '{"email":"${teacherEmail}","password":"${newPassword}"}' -s`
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
