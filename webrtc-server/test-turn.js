#!/usr/bin/env node

/**
 * TURN Server Test Script
 * Tests if the TURN server is reachable and accepting connections
 */

const dgram = require('dgram');
const net = require('net');

const TURN_HOST = '148.113.203.250';
const TURN_PORT = 3478;
const TURN_USERNAME = 'shahzaib';
const TURN_CREDENTIAL = 'tarteel';

console.log('🔍 Testing TURN Server Configuration\n');
console.log('Configuration:');
console.log(`  Host: ${TURN_HOST}`);
console.log(`  Port: ${TURN_PORT}`);
console.log(`  Username: ${TURN_USERNAME}`);
console.log(`  Credential: ${TURN_CREDENTIAL}`);
console.log('\n' + '='.repeat(60) + '\n');

// Test 1: UDP Port Reachability
function testUDPPort() {
  return new Promise((resolve) => {
    console.log('📡 Test 1: Checking UDP port reachability...');
    const client = dgram.createSocket('udp4');
    const message = Buffer.from('test');

    const timeout = setTimeout(() => {
      client.close();
      console.log('   ❌ FAILED: UDP port 3478 not responding (timeout after 5s)');
      console.log('   → TURN server may not be running or firewall is blocking UDP');
      resolve(false);
    }, 5000);

    client.on('message', () => {
      clearTimeout(timeout);
      client.close();
      console.log('   ✅ PASSED: UDP port 3478 is reachable');
      resolve(true);
    });

    client.on('error', (err) => {
      clearTimeout(timeout);
      client.close();
      console.log(`   ❌ FAILED: UDP error - ${err.message}`);
      resolve(false);
    });

    client.send(message, TURN_PORT, TURN_HOST, (err) => {
      if (err) {
        clearTimeout(timeout);
        client.close();
        console.log(`   ❌ FAILED: Cannot send to UDP port - ${err.message}`);
        resolve(false);
      }
    });
  });
}

// Test 2: TCP Port Reachability
function testTCPPort() {
  return new Promise((resolve) => {
    console.log('\n📡 Test 2: Checking TCP port reachability...');
    const client = new net.Socket();

    const timeout = setTimeout(() => {
      client.destroy();
      console.log('   ❌ FAILED: TCP port 3478 not responding (timeout after 5s)');
      console.log('   → TURN server may not be running or firewall is blocking TCP');
      resolve(false);
    }, 5000);

    client.connect(TURN_PORT, TURN_HOST, () => {
      clearTimeout(timeout);
      console.log('   ✅ PASSED: TCP port 3478 is reachable');
      client.destroy();
      resolve(true);
    });

    client.on('error', (err) => {
      clearTimeout(timeout);
      console.log(`   ❌ FAILED: TCP connection error - ${err.message}`);
      console.log(`   → Code: ${err.code}`);
      resolve(false);
    });
  });
}

// Test 3: TURN Server Process Check (if on same machine)
function checkTURNProcess() {
  console.log('\n🔍 Test 3: TURN Server Status');
  console.log('   ℹ️  Run this on your VPS (148.113.203.250):');
  console.log('   → Check if coturn is running: sudo systemctl status coturn');
  console.log('   → Check if process exists: ps aux | grep turnserver');
  console.log('   → Check listening ports: sudo netstat -tulpn | grep 3478');
}

// Test 4: Configuration Recommendations
function showConfigurationAdvice() {
  console.log('\n📋 Test 4: Configuration Checklist');
  console.log('\nIf TURN server is NOT running, install and configure coturn:');
  console.log('\n1. Install coturn on VPS:');
  console.log('   sudo apt update && sudo apt install coturn -y');

  console.log('\n2. Edit /etc/turnserver.conf with these settings:');
  console.log('   listening-port=3478');
  console.log('   fingerprint');
  console.log('   lt-cred-mech');
  console.log('   user=shahzaib:tarteel');
  console.log('   realm=tarteel.com');
  console.log('   log-file=/var/log/turnserver.log');
  console.log('   verbose');
  console.log('   external-ip=148.113.203.250');

  console.log('\n3. Enable and start coturn:');
  console.log('   sudo systemctl enable coturn');
  console.log('   sudo systemctl start coturn');

  console.log('\n4. Open firewall ports:');
  console.log('   sudo ufw allow 3478/tcp');
  console.log('   sudo ufw allow 3478/udp');
  console.log('   sudo ufw allow 49152:65535/udp  # TURN data ports');

  console.log('\n5. Verify coturn logs:');
  console.log('   sudo tail -f /var/log/turnserver.log');
}

// Run all tests
async function runTests() {
  const udpResult = await testUDPPort();
  const tcpResult = await testTCPPort();

  checkTURNProcess();

  console.log('\n' + '='.repeat(60) + '\n');
  console.log('📊 SUMMARY:');
  console.log(`   UDP Port 3478: ${udpResult ? '✅ Reachable' : '❌ Unreachable'}`);
  console.log(`   TCP Port 3478: ${tcpResult ? '✅ Reachable' : '❌ Unreachable'}`);

  if (!udpResult || !tcpResult) {
    console.log('\n⚠️  TURN server appears to be DOWN or UNREACHABLE');
    console.log('   This explains why calls disconnect after ~30 seconds!');
    showConfigurationAdvice();
  } else {
    console.log('\n✅ TURN server is reachable!');
    console.log('\nIf calls still disconnect, check:');
    console.log('   1. TURN server logs for authentication errors');
    console.log('   2. Credentials match in turnserver.conf (user=shahzaib:tarteel)');
    console.log('   3. Check for "allocation" errors in /var/log/turnserver.log');
  }

  console.log('\n' + '='.repeat(60));
}

runTests().catch(console.error);
