#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔍 Debugging login API for teacher1@sna.com...\n');

const script = `const fetch = require('node-fetch');

async function debugLogin() {
  const email = 'teacher1@sna.com';
  const password = 'asdasd123';
  const FIREBASE_API_KEY = process.env.FIREBASE_API_KEY || 'AIzaSyA6WeuzikZuLKvDNjFAFQmwyNhTO8Gg5IQ';

  console.log('🔑 Firebase API Key:', FIREBASE_API_KEY);
  console.log('📧 Email:', email);
  console.log('🔐 Password:', password.replace(/./g, '*'));
  console.log('');

  try {
    console.log('📡 Making request to Firebase Identity Toolkit...');

    const verifyPasswordResponse = await fetch(
      \`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=\${FIREBASE_API_KEY}\`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email,
          password: password,
          returnSecureToken: true
        })
      }
    );

    console.log('📊 Response status:', verifyPasswordResponse.status);
    console.log('📊 Response ok:', verifyPasswordResponse.ok);
    console.log('');

    const responseText = await verifyPasswordResponse.text();
    console.log('📄 Response body:', responseText);

    if (!verifyPasswordResponse.ok) {
      console.log('');
      console.log('❌ Password verification FAILED');
      try {
        const errorData = JSON.parse(responseText);
        console.log('   Error:', JSON.stringify(errorData, null, 2));
      } catch (e) {
        console.log('   Raw error:', responseText);
      }
    } else {
      console.log('');
      console.log('✅ Password verification SUCCESSFUL');
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

debugLogin();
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

    const remotePath = '/home/ubuntu/signaling-server-m/debug-login.js';

    sftp.writeFile(remotePath, script, (err) => {
      if (err) {
        console.error('❌ File upload error:', err);
        conn.end();
        return;
      }

      const commands = [
        'cd /home/ubuntu/signaling-server-m',
        'export FIREBASE_API_KEY=AIzaSyA6WeuzikZuLKvDNjFAFQmwyNhTO8Gg5IQ',
        'node debug-login.js',
        'rm debug-login.js'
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
