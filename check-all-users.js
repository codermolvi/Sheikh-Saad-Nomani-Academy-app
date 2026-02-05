#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔍 Checking all users in Firestore and Firebase Auth...\n');

const checkUsersScript = `const admin = require('firebase-admin');
const serviceAccount = require('/home/ubuntu/signaling-server-m/firebase-service-account.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

async function checkUsers() {
  try {
    const db = admin.firestore();

    console.log('📊 Users in Firestore:');
    console.log('='.repeat(80));

    const usersSnapshot = await db.collection('users').get();
    const firestoreUsers = [];

    usersSnapshot.forEach(doc => {
      const data = doc.data();
      firestoreUsers.push({
        id: doc.id,
        email: data.email,
        name: data.name,
        role: data.role,
        isActive: data.isActive
      });
      console.log(\`📄 \${data.role.toUpperCase().padEnd(10)} | \${data.email.padEnd(30)} | \${data.name || 'N/A'}\`);
    });

    console.log('');
    console.log('🔐 Users in Firebase Authentication:');
    console.log('='.repeat(80));

    const authUsers = [];
    const listUsersResult = await admin.auth().listUsers(1000);

    listUsersResult.users.forEach(user => {
      authUsers.push({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName
      });
      console.log(\`🔑 \${user.email ? user.email.padEnd(40) : 'NO EMAIL'.padEnd(40)} | \${user.displayName || 'N/A'}\`);
    });

    console.log('');
    console.log('🔍 Checking which Firestore users are MISSING from Firebase Auth:');
    console.log('='.repeat(80));

    let missingCount = 0;
    for (const fsUser of firestoreUsers) {
      const existsInAuth = authUsers.find(authUser => authUser.email === fsUser.email);
      if (!existsInAuth) {
        console.log(\`❌ MISSING: \${fsUser.role.toUpperCase().padEnd(10)} | \${fsUser.email} | \${fsUser.name}\`);
        missingCount++;
      }
    }

    if (missingCount === 0) {
      console.log('✅ All Firestore users exist in Firebase Authentication');
    } else {
      console.log(\`\\n⚠️  Found \${missingCount} user(s) in Firestore but NOT in Firebase Auth\`);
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

  // Upload and run the script
  conn.sftp((err, sftp) => {
    if (err) {
      console.error('❌ SFTP error:', err);
      conn.end();
      return;
    }

    const remotePath = '/home/ubuntu/signaling-server-m/check-users.js';

    sftp.writeFile(remotePath, checkUsersScript, (err) => {
      if (err) {
        console.error('❌ File upload error:', err);
        conn.end();
        return;
      }

      const command = 'cd /home/ubuntu/signaling-server-m && node check-users.js && rm check-users.js';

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
