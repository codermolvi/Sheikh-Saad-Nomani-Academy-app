#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔍 Checking users in saad-nomani-academy Firebase project...\n');

const checkUsersScript = `const admin = require('firebase-admin');
const serviceAccount = require('/home/ubuntu/signaling-server-m/firebase-service-account.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

async function checkUsers() {
  try {
    console.log('📊 Firebase Project:', serviceAccount.project_id);
    console.log('='.repeat(80));
    console.log('');

    console.log('🔐 Users in Firebase Authentication:');
    console.log('='.repeat(80));

    const listUsersResult = await admin.auth().listUsers(1000);

    if (listUsersResult.users.length === 0) {
      console.log('❌ NO USERS FOUND in Firebase Authentication!');
      console.log('   This means users were created in a different Firebase project.');
    } else {
      console.log(\`✅ Found \${listUsersResult.users.length} users in Firebase Auth:\\n\`);

      listUsersResult.users.forEach(user => {
        console.log(\`   🔑 \${user.email ? user.email : 'NO EMAIL'} | \${user.displayName || 'N/A'}\`);
      });
    }

    console.log('');
    console.log('📄 Users in Firestore:');
    console.log('='.repeat(80));

    const db = admin.firestore();
    const usersSnapshot = await db.collection('users').get();

    if (usersSnapshot.empty) {
      console.log('❌ NO USERS FOUND in Firestore!');
    } else {
      console.log(\`✅ Found \${usersSnapshot.size} users in Firestore:\\n\`);

      usersSnapshot.forEach(doc => {
        const data = doc.data();
        console.log(\`   📄 \${data.role ? data.role.toUpperCase().padEnd(10) : 'N/A'.padEnd(10)} | \${data.email || 'N/A'} | \${data.name || 'N/A'}\`);
      });
    }

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkUsers();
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

    const remotePath = '/home/ubuntu/signaling-server-m/check-firebase-users.js';

    sftp.writeFile(remotePath, checkUsersScript, (err) => {
      if (err) {
        console.error('❌ File upload error:', err);
        conn.end();
        return;
      }

      const command = 'cd /home/ubuntu/signaling-server-m && node check-firebase-users.js && rm check-firebase-users.js';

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
