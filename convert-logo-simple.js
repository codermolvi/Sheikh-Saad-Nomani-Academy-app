#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Paths
const svgPath = '/mnt/f/shaikh saad nomani academy/Saad Nomani Logo.svg';
const tempPngDir = '/mnt/f/shaikh saad nomani academy/temp-ico-conversion';
const outputIcoPath = '/mnt/f/shaikh saad nomani academy/app_icon.ico';
const studentIcoPath = '/mnt/f/shaikh saad nomani academy/student/windows/runner/resources/app_icon.ico';
const teacherIcoPath = '/mnt/f/shaikh saad nomani academy/teacher/windows/runner/resources/app_icon.ico';

console.log('🎨 Converting SVG logo to ICO format...\n');

// Check if SVG exists
if (!fs.existsSync(svgPath)) {
    console.error('❌ Error: SVG file not found at:', svgPath);
    process.exit(1);
}

// Create temp directory
if (!fs.existsSync(tempPngDir)) {
    fs.mkdirSync(tempPngDir, { recursive: true });
}

async function convertLogo() {
    try {
        // Install packages
        console.log('📦 Installing required packages...');
        execSync('npm install sharp to-ico --no-save', {
            cwd: '/mnt/f/shaikh saad nomani academy',
            stdio: 'inherit'
        });

        console.log('\n✅ Packages installed\n');

        // Load packages
        const sharp = require('sharp');
        const toIco = require('to-ico');

        // Convert SVG to multiple PNG sizes
        const sizes = [16, 32, 48, 256];
        console.log('🖼️  Converting SVG to PNG files...');

        const pngBuffers = [];
        for (const size of sizes) {
            const buffer = await sharp(svgPath)
                .resize(size, size)
                .png()
                .toBuffer();
            pngBuffers.push(buffer);
            console.log(`   ✓ Created ${size}x${size} PNG`);
        }

        console.log('\n🔄 Converting PNGs to ICO...');

        // Convert PNGs to ICO
        const icoBuffer = await toIco(pngBuffers);

        // Write ICO file
        fs.writeFileSync(outputIcoPath, icoBuffer);
        console.log('✅ Created ICO file at:', outputIcoPath);

        // Copy to student app
        fs.copyFileSync(outputIcoPath, studentIcoPath);
        console.log('✅ Updated Student app icon:', studentIcoPath);

        // Copy to teacher app
        fs.copyFileSync(outputIcoPath, teacherIcoPath);
        console.log('✅ Updated Teacher app icon:', teacherIcoPath);

        // Cleanup temp directory
        console.log('\n🧹 Cleaning up temporary files...');
        if (fs.existsSync(tempPngDir)) {
            fs.rmSync(tempPngDir, { recursive: true, force: true });
        }

        console.log('\n✨ Done! Title bar icons have been updated.');
        console.log('\n📝 Next steps:');
        console.log('   1. Rebuild the Student and Teacher apps');
        console.log('   2. The new logo will appear in the title bar');

    } catch (error) {
        console.error('\n❌ Error:', error.message);

        // Cleanup on error
        if (fs.existsSync(tempPngDir)) {
            fs.rmSync(tempPngDir, { recursive: true, force: true });
        }

        process.exit(1);
    }
}

convertLogo();
