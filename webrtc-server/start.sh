#!/bin/bash

# Start Signaling Server (Port 5003)

echo "🚀 Starting Signaling Server on port 5003..."
echo ""

# Check if .env exists
if [ ! -f .env ]; then
    echo "❌ Error: .env file not found!"
    echo "Please create .env file. See README.md for configuration."
    exit 1
fi

# Start the server
node server-m.js
