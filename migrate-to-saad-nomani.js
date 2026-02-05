#!/usr/bin/env node

const { Client } = require('ssh2');
const fs = require('fs');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔧 Migrating server to saad-nomani-academy Firebase project...\n');

// Read the new service account file
const serviceAccountContent = fs.readFileSync('/mnt/f/shaikh saad nomani academy/saad-nomani-academy-firebase-adminsdk-fbsvc-f697ce5813.json', 'utf8');

const conn = new Client();

conn.on('ready', () => {
  console.log('✅ Connected to VPS\n');

  // First, backup old files and upload new service account
  conn.sftp((err, sftp) => {
    if (err) {
      console.error('❌ SFTP error:', err);
      conn.end();
      return;
    }

    console.log('📦 Backing up old configuration...');

    // Backup old files
    const commands1 = [
      'cd /home/ubuntu/signaling-server-m',
      'cp .env .env.backup.tarteel1-$(date +%Y%m%d)',
      'cp firebase-service-account.json firebase-service-account.json.backup.tarteel1-$(date +%Y%m%d)',
      'echo "✅ Backups created"'
    ];

    conn.exec(commands1.join(' && '), (err, stream) => {
      if (err) {
        console.error('❌ Error backing up:', err);
        conn.end();
        return;
      }

      stream.on('data', (data) => process.stdout.write(data.toString()));
      stream.stderr.on('data', (data) => process.stderr.write(data.toString()));

      stream.on('close', () => {
        console.log('\n📤 Uploading new service account file...');

        // Upload new service account file
        const remotePath = '/home/ubuntu/signaling-server-m/firebase-service-account.json';

        sftp.writeFile(remotePath, serviceAccountContent, (err) => {
          if (err) {
            console.error('❌ Upload error:', err);
            conn.end();
            return;
          }

          console.log('✅ Service account file uploaded\n');

          // Now update the .env file
          console.log('🔧 Updating .env file...');

          const commands2 = [
            'cd /home/ubuntu/signaling-server-m',
            // Update FIREBASE_PROJECT_ID
            'sed -i "s/FIREBASE_PROJECT_ID=.*/FIREBASE_PROJECT_ID=saad-nomani-academy/g" .env',
            // Update FIREBASE_CLIENT_EMAIL
            'sed -i "s|FIREBASE_CLIENT_EMAIL=.*|FIREBASE_CLIENT_EMAIL=firebase-adminsdk-fbsvc@saad-nomani-academy.iam.gserviceaccount.com|g" .env',
            // The FIREBASE_PRIVATE_KEY is read from the service account JSON, so we don't need to update it in .env
            'echo "✅ Updated .env file"',
            'echo ""',
            'echo "📄 New Firebase configuration:"',
            'grep "FIREBASE_PROJECT_ID\\|FIREBASE_CLIENT_EMAIL\\|FIREBASE_API_KEY" .env',
            'echo ""',
            'echo "🔄 Restarting server..."',
            'pm2 restart signaling-server',
            'sleep 3',
            'echo ""',
            'echo "📊 Server status:"',
            'pm2 list',
            'echo ""',
            'echo "📝 Server logs:"',
            'pm2 logs signaling-server --lines 15 --nostream',
            'echo ""',
            'echo "🧪 Testing server health..."',
            'curl -s http://localhost:5003 | head -5'
          ];

          const command = commands2.join(' && ');

          conn.exec(command, (err, stream) => {
            if (err) {
              console.error('❌ Error:', err);
              conn.end();
              return;
            }

            stream.on('close', (code) => {
              console.log('\n\n✅ Migration complete!\n');
              console.log('📝 Server is now using saad-nomani-academy Firebase project');
              console.log('🔄 All users from Admin app should now be able to login\n');
              conn.end();
            }).on('data', (data) => {
              process.stdout.write(data.toString());
            }).stderr.on('data', (data) => {
              process.stderr.write(data.toString());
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
