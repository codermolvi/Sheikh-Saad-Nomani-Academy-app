// Simple SVG to PNG converter using Chrome/Chromium headless
const fs = require('fs');
const { spawn } = require('child_process');

const svgPath = 'Saad Nomani Logo.svg';
const pngPath = 'saad-nomani-logo.png';

// Read SVG content
const svgContent = fs.readFileSync(svgPath, 'utf8');

// Create an HTML file that renders the SVG
const html = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { margin: 0; padding: 0; width: 1024px; height: 1024px; }
    svg { width: 100%; height: 100%; }
  </style>
</head>
<body>
  ${svgContent}
</body>
</html>
`;

fs.writeFileSync('temp-logo.html', html);
console.log('HTML file created. Please convert manually or use online tool.');
console.log('Visit: https://cloudconvert.com/svg-to-png');
