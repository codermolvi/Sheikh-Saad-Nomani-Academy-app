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

try {
    // Try using sharp package for conversion
    console.log('📦 Installing required packages...');

    try {
        execSync('npm install sharp png-to-ico --no-save', {
            cwd: '/mnt/f/shaikh saad nomani academy',
            stdio: 'inherit'
        });
    } catch (installError) {
        console.error('❌ Failed to install packages');
        throw installError;
    }

    console.log('\n✅ Packages installed\n');

    // Now use the packages
    const sharp = require('sharp');
    const pngToIco = require('png-to-ico').default || require('png-to-ico');

    // Convert SVG to multiple PNG sizes
    const sizes = [16, 32, 48, 256];
    const pngFiles = [];

    console.log('🖼️  Converting SVG to PNG files...');

    const convertPromises = sizes.map(async (size) => {
        const pngPath = path.join(tempPngDir, `logo-${size}.png`);
        await sharp(svgPath)
            .resize(size, size)
            .png()
            .toFile(pngPath);
        pngFiles.push(pngPath);
        console.log(`   ✓ Created ${size}x${size} PNG`);
        return pngPath;
    });

    Promise.all(convertPromises)
        .then((files) => {
            console.log('\n🔄 Converting PNGs to ICO...');

            // Convert PNGs to ICO
            return pngToIco(files);
        })
        .then((icoBuffer) => {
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
            fs.rmSync(tempPngDir, { recursive: true, force: true });

            console.log('\n✨ Done! Title bar icons have been updated.');
            console.log('\n📝 Next steps:');
            console.log('   1. Run: flutter clean (for both student and teacher apps)');
            console.log('   2. Rebuild the apps to see the new icon');

            process.exit(0);
        })
        .catch((error) => {
            console.error('\n❌ Error during conversion:', error.message);

            // Cleanup on error
            if (fs.existsSync(tempPngDir)) {
                fs.rmSync(tempPngDir, { recursive: true, force: true });
            }

            process.exit(1);
        });

} catch (error) {
    console.error('\n❌ Error:', error.message);

    // Cleanup on error
    if (fs.existsSync(tempPngDir)) {
        fs.rmSync(tempPngDir, { recursive: true, force: true });
    }

    process.exit(1);
}
