#!/usr/bin/env node

const { Client } = require('ssh2');
const fs = require('fs');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔧 Creating student2@sna.com in Firebase Authentication...\n');

const createUserScript = `const admin = require('firebase-admin');
const serviceAccount = require('/home/ubuntu/signaling-server-m/firebase-service-account.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

async function createUser() {
  try {
    console.log('🔍 Checking if user exists in Firebase Auth...');

    // Check if user exists
    try {
      const existingUser = await admin.auth().getUserByEmail('student2@sna.com');
      console.log('✅ User already exists in Firebase Auth:', existingUser.uid);
      console.log('   Email:', existingUser.email);
      console.log('   Created:', existingUser.metadata.creationTime);

      // Update password just in case
      console.log('');
      console.log('🔑 Updating password to ensure it matches...');
      await admin.auth().updateUser(existingUser.uid, {
        password: 'asdasd123'
      });
      console.log('✅ Password updated successfully');

      process.exit(0);
    } catch (err) {
      if (err.code === 'auth/user-not-found') {
        console.log('❌ User NOT found in Firebase Auth');
        console.log('');
        console.log('📝 Creating user in Firebase Authentication...');

        const newUser = await admin.auth().createUser({
          email: 'student2@sna.com',
          password: 'asdasd123',
          displayName: 'Student 2'
        });

        console.log('✅ User created successfully!');
        console.log('   UID:', newUser.uid);
        console.log('   Email:', newUser.email);
        console.log('   Display Name:', newUser.displayName);

        // Now update the Firestore document with the correct UID
        const db = admin.firestore();
        const usersRef = db.collection('users');
        const snapshot = await usersRef.where('email', '==', 'student2@sna.com').limit(1).get();

        if (!snapshot.empty) {
          const oldDoc = snapshot.docs[0];
          const oldData = oldDoc.data();

          console.log('');
          console.log('📄 Found Firestore document with ID:', oldDoc.id);
          console.log('   Creating new document with Firebase Auth UID...');

          // Create new document with correct UID
          await db.collection('users').doc(newUser.uid).set({
            ...oldData,
            uid: newUser.uid,
            email: 'student2@sna.com',
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
          });

          console.log('✅ Firestore document created with UID:', newUser.uid);

          // Delete old document if it has a different ID
          if (oldDoc.id !== newUser.uid) {
            await oldDoc.ref.delete();
            console.log('🗑️  Deleted old Firestore document:', oldDoc.id);
          }
        } else {
          console.log('');
          console.log('📝 Creating Firestore document...');
          await db.collection('users').doc(newUser.uid).set({
            uid: newUser.uid,
            email: 'student2@sna.com',
            name: 'Student 2',
            role: 'student',
            isActive: true,
            isOnline: false,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
          });
          console.log('✅ Firestore document created');
        }

        process.exit(0);
      } else {
        throw err;
      }
    }
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

createUser();
`;

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  // First, upload the script file
  conn.sftp((err, sftp) => {
    if (err) {
      console.error('❌ SFTP error:', err);
      conn.end();
      return;
    }

    const remotePath = '/home/ubuntu/signaling-server-m/create-firebase-user.js';

    sftp.writeFile(remotePath, createUserScript, (err) => {
      if (err) {
        console.error('❌ File upload error:', err);
        conn.end();
        return;
      }

      console.log('✅ Script uploaded to VPS\n');

      // Now run the script
      const commands = [
        'cd /home/ubuntu/signaling-server-m',
        'echo "📦 Checking firebase-admin..."',
        'npm list firebase-admin 2>/dev/null || npm install firebase-admin',
        'echo ""',
        'echo "🚀 Running user creation script..."',
        'node create-firebase-user.js',
        'echo ""',
        'echo "🧹 Cleaning up..."',
        'rm create-firebase-user.js',
        'echo ""',
        'echo "🧪 Testing login now..."',
        'curl -X POST http://localhost:5003/api/auth/login -H "Content-Type: application/json" -d \'{"email":"student2@sna.com","password":"asdasd123"}\' -w "\\n\\nHTTP Status: %{http_code}\\n" -s'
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
          if (code === 0) {
            console.log('✅ User should now be able to login!');
            console.log('📱 Try logging in to the Student app now.\n');
          } else {
            console.log('⚠️  Script finished with exit code:', code);
            console.log('Check the output above for any errors.\n');
          }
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
