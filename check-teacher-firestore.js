#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔍 Checking teacher1@sna.com in Firestore...\n');

const script = `const admin = require('firebase-admin');
const serviceAccount = require('/home/ubuntu/signaling-server-m/firebase-service-account.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

async function checkTeacher() {
  try {
    const db = admin.firestore();

    console.log('📄 Looking for teacher1@sna.com in Firestore...');

    const usersRef = db.collection('users');
    const snapshot = await usersRef.where('email', '==', 'teacher1@sna.com').limit(1).get();

    if (snapshot.empty) {
      console.log('❌ NO USER FOUND in Firestore with email: teacher1@sna.com');
      console.log('   This is why login is failing!');
      console.log('');
      console.log('   The user exists in Firebase Auth but not in Firestore.');
      console.log('   The server requires users to exist in BOTH places.');
    } else {
      const userDoc = snapshot.docs[0];
      const userData = userDoc.data();

      console.log('✅ User found in Firestore!');
      console.log('   Document ID:', userDoc.id);
      console.log('   Email:', userData.email);
      console.log('   Name:', userData.name);
      console.log('   Role:', userData.role);
      console.log('   isActive:', userData.isActive);
      console.log('');
      console.log('   Full data:', JSON.stringify(userData, null, 2));
    }

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkTeacher();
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

    const remotePath = '/home/ubuntu/signaling-server-m/check-teacher-fs.js';

    sftp.writeFile(remotePath, script, (err) => {
      if (err) {
        console.error('❌ File upload error:', err);
        conn.end();
        return;
      }

      const command = 'cd /home/ubuntu/signaling-server-m && node check-teacher-fs.js && rm check-teacher-fs.js';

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
