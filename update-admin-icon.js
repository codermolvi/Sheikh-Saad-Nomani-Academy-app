#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Paths
const svgPath = '/mnt/f/shaikh saad nomani academy/Saad Nomani Logo.svg';
const adminIconPath = '/mnt/f/shaikh saad nomani academy/Admin/assets/icon.png';

console.log('🖥️  Updating Admin app icon for Windows...\n');

// Check if SVG exists
if (!fs.existsSync(svgPath)) {
    console.error('❌ Error: SVG file not found at:', svgPath);
    process.exit(1);
}

async function updateAdminIcon() {
    try {
        // Ensure sharp is available
        const sharp = require('sharp');

        // Create assets directory if it doesn't exist
        const assetsDir = path.dirname(adminIconPath);
        if (!fs.existsSync(assetsDir)) {
            fs.mkdirSync(assetsDir, { recursive: true });
        }

        // Generate 512x512 PNG for Windows app icon (Electron default)
        console.log('🎨 Generating icon.png (512x512)...');
        await sharp(svgPath)
            .resize(512, 512)
            .png()
            .toFile(adminIconPath);

        console.log('✅ Admin app icon updated:', adminIconPath);

        // Also update logo.svg and logo.png in public folder
        const publicLogoSvg = '/mnt/f/shaikh saad nomani academy/Admin/public/logo.svg';
        const publicLogoPng = '/mnt/f/shaikh saad nomani academy/Admin/public/logo.png';

        console.log('\n🎨 Updating public logo files...');

        // Copy SVG
        fs.copyFileSync(svgPath, publicLogoSvg);
        console.log('✅ Updated public/logo.svg');

        // Generate PNG
        await sharp(svgPath)
            .resize(512, 512)
            .png()
            .toFile(publicLogoPng);
        console.log('✅ Updated public/logo.png');

        console.log('\n✨ Done! Admin app icon has been updated.');
        console.log('\n📝 Next steps:');
        console.log('   1. Rebuild the Admin app using: npm run electron:build');
        console.log('   2. The new icon will appear in the Windows title bar and app icon');

    } catch (error) {
        console.error('\n❌ Error:', error.message);
        process.exit(1);
    }
}

updateAdminIcon();
