# Convert SVG Logo to ICO for Windows Title Bar
# This script converts Saad Nomani Logo.svg to app_icon.ico with multiple sizes

$svgPath = "F:\shaikh saad nomani academy\Saad Nomani Logo.svg"
$outputIcoPath = "F:\shaikh saad nomani academy\app_icon.ico"

Write-Host "Converting SVG to ICO format..." -ForegroundColor Cyan

# Check if SVG file exists
if (-not (Test-Path $svgPath)) {
    Write-Host "Error: SVG file not found at $svgPath" -ForegroundColor Red
    exit 1
}

# Try to use Windows built-in capabilities to convert
# First, we'll try to use magick (ImageMagick) if available
$magickPath = "magick"
$hasImageMagick = $null -ne (Get-Command $magickPath -ErrorAction SilentlyContinue)

if ($hasImageMagick) {
    Write-Host "Using ImageMagick to convert..." -ForegroundColor Green

    # Convert SVG to ICO with multiple sizes (16, 32, 48, 256)
    & magick "$svgPath" -background transparent `
        \( -clone 0 -resize 16x16 \) `
        \( -clone 0 -resize 32x32 \) `
        \( -clone 0 -resize 48x48 \) `
        \( -clone 0 -resize 256x256 \) `
        -delete 0 "$outputIcoPath"

    if (Test-Path $outputIcoPath) {
        Write-Host "Successfully created ICO file at: $outputIcoPath" -ForegroundColor Green

        # Copy to student app
        $studentIcoPath = "F:\shaikh saad nomani academy\student\windows\runner\resources\app_icon.ico"
        Copy-Item -Path $outputIcoPath -Destination $studentIcoPath -Force
        Write-Host "Copied to Student app: $studentIcoPath" -ForegroundColor Green

        # Copy to teacher app
        $teacherIcoPath = "F:\shaikh saad nomani academy\teacher\windows\runner\resources\app_icon.ico"
        Copy-Item -Path $outputIcoPath -Destination $teacherIcoPath -Force
        Write-Host "Copied to Teacher app: $teacherIcoPath" -ForegroundColor Green

        Write-Host "`nDone! Please rebuild your apps to see the new icon." -ForegroundColor Cyan
    } else {
        Write-Host "Error: Failed to create ICO file" -ForegroundColor Red
        exit 1
    }
} else {
    Write-Host "`nImageMagick not found. Please install ImageMagick or use an online converter:" -ForegroundColor Yellow
    Write-Host "1. Install ImageMagick: https://imagemagick.org/script/download.php#windows" -ForegroundColor White
    Write-Host "   OR" -ForegroundColor Yellow
    Write-Host "2. Use online converter:" -ForegroundColor White
    Write-Host "   - Go to: https://cloudconvert.com/svg-to-ico" -ForegroundColor White
    Write-Host "   - Upload: $svgPath" -ForegroundColor White
    Write-Host "   - Download the ICO file" -ForegroundColor White
    Write-Host "   - Replace these files:" -ForegroundColor White
    Write-Host "     * F:\shaikh saad nomani academy\student\windows\runner\resources\app_icon.ico" -ForegroundColor Gray
    Write-Host "     * F:\shaikh saad nomani academy\teacher\windows\runner\resources\app_icon.ico" -ForegroundColor Gray
    Write-Host "`nNote: Make sure to select multiple sizes (16, 32, 48, 256) when converting" -ForegroundColor Yellow
}
