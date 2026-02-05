#!/bin/bash

# Tarteel Admin App - Rebuild and Run Script

echo "🔨 Building Admin app with WebRTC fix..."
cd /Users/mc/tarteel/dev/admin

# Build the app
npm run build

if [ $? -eq 0 ]; then
    echo "✅ Build successful!"
    echo "🚀 Starting Electron app..."
    npm run electron
else
    echo "❌ Build failed!"
    echo "Please check the error messages above"
    exit 1
fi
