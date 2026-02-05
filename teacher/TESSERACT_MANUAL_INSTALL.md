# Tesseract OCR - Manual Installation Guide for Windows

## Step 1: Download Tesseract Installer

1. **Download the latest Tesseract installer for Windows:**
   - Go to: https://github.com/UB-Mannheim/tesseract/wiki
   - Click on "tesseract-ocr-w64-setup-5.3.3.20231005.exe" (or latest version)
   - Or direct download link: https://digi.bib.uni-mannheim.de/tesseract/tesseract-ocr-w64-setup-5.3.3.20231005.exe

## Step 2: Run the Installer

1. **Double-click the downloaded .exe file**
2. **During installation:**
   - Accept the license agreement
   - **IMPORTANT:** When asked about components to install, make sure to select:
     - ✅ **Additional language data (download)**
     - ✅ **Arabic language** (ara)
     - ✅ **English language** (eng) - usually selected by default

3. **Installation path:**
   - Default: `C:\Program Files\Tesseract-OCR`
   - You can use the default path or choose a custom one
   - **Remember this path!** You'll need it for the next steps.

## Step 3: Add Tesseract to System PATH

### Method A: During Installation (Recommended)
- Check the box **"Add Tesseract to PATH"** during installation
- This will automatically add Tesseract to your system PATH

### Method B: Manually Add to PATH
If you didn't check the box during installation, follow these steps:

1. **Open System Environment Variables:**
   - Press `Windows Key + R`
   - Type `sysdm.cpl` and press Enter
   - Click on **Advanced** tab
   - Click **Environment Variables** button

2. **Edit PATH:**
   - Under "System variables", find and select **Path**
   - Click **Edit**
   - Click **New**
   - Add: `C:\Program Files\Tesseract-OCR`
   - Click **OK** on all dialogs

3. **Restart PowerShell** (important!)
   - Close all PowerShell windows
   - Open a new PowerShell window

## Step 4: Verify Installation

Open a **new** PowerShell window and run:

```powershell
tesseract --version
```

**Expected output:**
```
tesseract 5.3.3
 leptonica-1.83.1
  libgif 5.2.1 : libjpeg 8d (libjpeg-turbo 2.1.5.1) : libpng 1.6.40 : libtiff 4.5.1 : zlib 1.2.13 : libwebp 1.3.2 : libopenjp2 2.5.0
 Found AVX2
 Found AVX
 Found FMA
 Found SSE4.1
```

## Step 5: Verify Arabic Language Support

```powershell
tesseract --list-langs
```

**Expected output should include:**
```
List of available languages in "C:\Program Files\Tesseract-OCR\tessdata/" (3):
ara
eng
osd
```

If you see `ara` in the list, **Arabic support is installed!** ✅

## Step 6: Manual Arabic Language Data Installation (If Needed)

If Arabic is NOT in the list, download it manually:

1. **Download Arabic traineddata:**
   - Go to: https://github.com/tesseract-ocr/tessdata/blob/main/ara.traineddata
   - Click **Download** button (top right)
   - Save the file

2. **Copy to Tesseract tessdata folder:**
   - Open File Explorer
   - Navigate to: `C:\Program Files\Tesseract-OCR\tessdata\`
   - Copy the downloaded `ara.traineddata` file here
   - You may need administrator permissions

3. **Verify again:**
   ```powershell
   tesseract --list-langs
   ```
   - You should now see `ara` in the list

## Step 7: Test Tesseract OCR

Create a simple test to verify Tesseract is working:

```powershell
# Create a test text file
echo "This is a test" > test.txt

# Create a simple image with text (you can use Paint or any image)
# Save it as test.png

# Run OCR on the image
tesseract test.png output -l eng

# View the result
type output.txt
```

## Troubleshooting

### Issue: "tesseract is not recognized"

**Solution:**
1. Make sure Tesseract is added to PATH (see Step 3)
2. **Restart PowerShell** after adding to PATH
3. Verify PATH contains Tesseract:
   ```powershell
   $env:Path -split ';' | Select-String "Tesseract"
   ```

### Issue: "Error opening data file"

**Solution:**
1. Check that `tessdata` folder exists: `C:\Program Files\Tesseract-OCR\tessdata\`
2. Check that language files exist: `ara.traineddata`, `eng.traineddata`
3. Reinstall Tesseract and select language data during installation

### Issue: "Failed to load language 'ara'"

**Solution:**
1. Download `ara.traineddata` manually (see Step 6)
2. Copy to `C:\Program Files\Tesseract-OCR\tessdata\`
3. Restart your application

## Next Steps

Once Tesseract is installed and verified:

1. **Run Flutter pub get:**
   ```powershell
   cd D:\tarteel\new-apps\teacher-new\teacher
   flutter pub get
   ```

2. **Build and run the teacher app:**
   ```powershell
   flutter run -d windows
   ```

3. **Test pattern detection:**
   - Start a video call
   - Enable pattern detection (click "Monitor" button)
   - Show Arabic/English text to the camera
   - Check logs for OCR detection

## Download Links

- **Tesseract Installer:** https://github.com/UB-Mannheim/tesseract/wiki
- **Arabic Language Data:** https://github.com/tesseract-ocr/tessdata/blob/main/ara.traineddata
- **Tesseract Documentation:** https://tesseract-ocr.github.io/

---

**Installation complete!** 🎉

The pattern detection system will now work entirely client-side on Windows desktop.
