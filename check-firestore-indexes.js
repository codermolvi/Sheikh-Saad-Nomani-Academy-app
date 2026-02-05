#!/usr/bin/env node

const { Client } = require('ssh2');

const VPS_HOST = '148.113.203.250';
const VPS_USER = 'ubuntu';
const password = 'asdasd123';

console.log('🔍 Checking all Firestore queries for missing indexes...\n');

const script = `const admin = require('firebase-admin');
const serviceAccount = require('/home/ubuntu/signaling-server-m/firebase-service-account.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

async function checkIndexes() {
  console.log('📊 Testing all Firestore queries from server-m.js...\\n');

  const queries = [
    {
      name: 'Login - users by email',
      test: async () => {
        const snapshot = await db.collection('users').where('email', '==', 'test@example.com').limit(1).get();
        return { success: true, count: snapshot.size };
      }
    },
    {
      name: 'Parent children - users by parentIds',
      test: async () => {
        const snapshot = await db.collection('users').where('parentIds', 'array-contains', 'testParentId').get();
        return { success: true, count: snapshot.size };
      }
    },
    {
      name: 'Safety alerts by studentId',
      test: async () => {
        const snapshot = await db.collection('safety_alerts').where('studentId', '==', 'testStudentId').get();
        return { success: true, count: snapshot.size };
      }
    },
    {
      name: 'Messages - recipientId + read status',
      test: async () => {
        const snapshot = await db.collection('messages').where('recipientId', '==', 'testId').where('read', '==', false).get();
        return { success: true, count: snapshot.size };
      }
    },
    {
      name: 'Safety alerts - studentId batch query',
      test: async () => {
        const snapshot = await db.collection('safety_alerts').where('studentId', 'in', ['id1', 'id2']).get();
        return { success: true, count: snapshot.size };
      }
    },
    {
      name: 'Teachers - role query',
      test: async () => {
        const snapshot = await db.collection('users').where('role', '==', 'teacher').get();
        return { success: true, count: snapshot.size };
      }
    },
    {
      name: 'Students - role + assignedTeacher',
      test: async () => {
        const snapshot = await db.collection('users').where('role', '==', 'student').where('assignedTeacher', '==', 'teacherId').get();
        return { success: true, count: snapshot.size };
      }
    },
    {
      name: 'Admin users - role query',
      test: async () => {
        const snapshot = await db.collection('users').where('role', '==', 'admin').get();
        return { success: true, count: snapshot.size };
      }
    },
    {
      name: '⚠️ CRITICAL: Calls by studentId + orderBy startTime',
      test: async () => {
        const snapshot = await db.collection('calls').where('studentId', '==', 'testStudentId').orderBy('startTime', 'desc').get();
        return { success: true, count: snapshot.size };
      }
    },
    {
      name: 'Messages by participants + orderBy timestamp',
      test: async () => {
        const snapshot = await db.collection('messages').where('participants', 'array-contains', 'userId').orderBy('timestamp', 'desc').get();
        return { success: true, count: snapshot.size };
      }
    },
    {
      name: 'Conversations by participants + orderBy lastMessageTime',
      test: async () => {
        const snapshot = await db.collection('conversations').where('participants', 'array-contains', 'userId').orderBy('lastMessageTime', 'desc').get();
        return { success: true, count: snapshot.size };
      }
    },
    {
      name: 'Conversation messages - conversationId + orderBy timestamp',
      test: async () => {
        const snapshot = await db.collection('messages').where('conversationId', '==', 'convId').orderBy('timestamp', 'asc').get();
        return { success: true, count: snapshot.size };
      }
    },
    {
      name: 'Unread messages - conversationId + receiverId + isRead',
      test: async () => {
        const snapshot = await db.collection('messages')
          .where('conversationId', '==', 'convId')
          .where('receiverId', '==', 'userId')
          .where('isRead', '==', false)
          .get();
        return { success: true, count: snapshot.size };
      }
    },
    {
      name: 'Call history - studentId + status (ended) + orderBy startTime',
      test: async () => {
        const snapshot = await db.collection('calls')
          .where('studentId', '==', 'testStudentId')
          .where('status', 'in', ['ended', 'completed'])
          .orderBy('startTime', 'desc')
          .get();
        return { success: true, count: snapshot.size };
      }
    }
  ];

  let successCount = 0;
  let failureCount = 0;
  const missingIndexes = [];

  for (const query of queries) {
    try {
      const result = await query.test();
      console.log(\`✅ \${query.name}\`);
      successCount++;
    } catch (error) {
      console.log(\`❌ \${query.name}\`);
      console.log(\`   Error: \${error.message}\`);

      if (error.code === 9 && error.details && error.details.includes('create_composite')) {
        const match = error.details.match(/https:\\/\\/console\\.firebase[^\\s]+/);
        if (match) {
          missingIndexes.push({
            query: query.name,
            indexUrl: match[0]
          });
          console.log(\`   📝 Index creation URL found\`);
        }
      }
      console.log('');
      failureCount++;
    }
  }

  console.log('\\n' + '='.repeat(60));
  console.log(\`\\n📊 Summary: \${successCount} passed, \${failureCount} failed\\n\`);

  if (missingIndexes.length > 0) {
    console.log('🔧 MISSING INDEXES - Action Required:\\n');
    missingIndexes.forEach((item, i) => {
      console.log(\`\${i + 1}. \${item.query}\`);
      console.log(\`   \${item.indexUrl}\\n\`);
    });
  } else if (failureCount === 0) {
    console.log('✅ All indexes are configured correctly!');
  }

  process.exit(0);
}

checkIndexes().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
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

    const remotePath = '/home/ubuntu/signaling-server-m/check-indexes.js';

    sftp.writeFile(remotePath, script, (err) => {
      if (err) {
        console.error('❌ File upload error:', err);
        conn.end();
        return;
      }

      const command = 'cd /home/ubuntu/signaling-server-m && node check-indexes.js && rm check-indexes.js';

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
