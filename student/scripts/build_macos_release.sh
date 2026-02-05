#!/bin/bash

# Tarteel Student - macOS Release Build Script
# This script builds, signs, and notarizes the macOS app for distribution

set -e

echo "🔨 Building macOS release..."
flutter build macos --release

echo "✅ Build complete!"
echo ""
echo "📦 App location: build/macos/Build/Products/Release/tarteel_student.app"
echo ""
echo "🔐 Next steps for distribution:"
echo "1. Sign the app with your Developer ID certificate:"
echo "   codesign --deep --force --verify --verbose --sign \"Developer ID Application: YOUR_NAME\" build/macos/Build/Products/Release/tarteel_student.app"
echo ""
echo "2. Create a DMG file:"
echo "   hdiutil create -volname \"Tarteel Student\" -srcfolder build/macos/Build/Products/Release/tarteel_student.app -ov -format UDZO TarteelStudent.dmg"
echo ""
echo "3. Notarize with Apple (prevents Gatekeeper warnings):"
echo "   xcrun notarytool submit TarteelStudent.dmg --apple-id YOUR_EMAIL --team-id YOUR_TEAM_ID --password YOUR_APP_PASSWORD --wait"
echo ""
echo "4. Staple the notarization ticket:"
echo "   xcrun stapler staple TarteelStudent.dmg"
echo ""
echo "5. Distribute TarteelStudent.dmg to users!"
echo ""
echo "📚 More info: https://developer.apple.com/documentation/security/notarizing_macos_software_before_distribution"
