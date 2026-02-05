#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Paths
const svgPath = '/mnt/f/shaikh saad nomani academy/Saad Nomani Logo.svg';
const studentAppPath = '/mnt/f/shaikh saad nomani academy/student';
const teacherAppPath = '/mnt/f/shaikh saad nomani academy/teacher';
const parentAppPath = '/mnt/f/shaikh saad nomani academy/parent-app';

console.log('📱 Generating app icons from SVG logo...\n');

// Check if SVG exists
if (!fs.existsSync(svgPath)) {
    console.error('❌ Error: SVG file not found at:', svgPath);
    process.exit(1);
}

async function generateAppIcons() {
    try {
        // Install sharp if not already installed
        console.log('📦 Ensuring sharp is installed...');
        try {
            require('sharp');
        } catch (e) {
            execSync('npm install sharp --no-save', {
                cwd: '/mnt/f/shaikh saad nomani academy',
                stdio: 'inherit'
            });
        }

        const sharp = require('sharp');

        // Generate PNG logo for each app
        console.log('\n🎨 Generating PNG logos...\n');

        const apps = [
            { name: 'Student', path: studentAppPath },
            { name: 'Teacher', path: teacherAppPath },
            { name: 'Parent', path: parentAppPath }
        ];

        for (const app of apps) {
            const logoPath = path.join(app.path, 'assets', 'images', 'logo.png');

            // Create assets/images directory if it doesn't exist
            const assetsDir = path.dirname(logoPath);
            if (!fs.existsSync(assetsDir)) {
                fs.mkdirSync(assetsDir, { recursive: true });
            }

            // Generate 1024x1024 PNG (high resolution for app icon generation)
            await sharp(svgPath)
                .resize(1024, 1024)
                .png()
                .toFile(logoPath);

            console.log(`✅ ${app.name} app: Generated logo.png (1024x1024)`);
        }

        console.log('\n🔄 Running flutter_launcher_icons for each app...\n');

        // Run flutter pub get and flutter_launcher_icons for each app
        for (const app of apps) {
            console.log(`📦 ${app.name} app: Installing dependencies...`);

            try {
                execSync('flutter pub get', {
                    cwd: app.path,
                    stdio: 'inherit'
                });

                console.log(`🎨 ${app.name} app: Generating app icons...`);

                execSync('flutter pub run flutter_launcher_icons', {
                    cwd: app.path,
                    stdio: 'inherit'
                });

                console.log(`✅ ${app.name} app: Icons generated successfully\n`);
            } catch (error) {
                console.error(`❌ Error generating icons for ${app.name} app:`, error.message);
            }
        }

        console.log('\n✨ Done! App icons have been updated for all mobile apps.');
        console.log('\n📝 Next steps:');
        console.log('   1. Rebuild the apps to see the new icons');
        console.log('   2. For Android: flutter build apk or flutter run');
        console.log('   3. For iOS: flutter build ios or flutter run');

    } catch (error) {
        console.error('\n❌ Error:', error.message);
        process.exit(1);
    }
}

generateAppIcons();
