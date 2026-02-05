const { app, BrowserWindow, Menu, ipcMain } = require('electron');
const path = require('path');
// Better development detection (matches teacher app)
const isDev = process.env.NODE_ENV === 'development' || 
              process.env.ELECTRON_IS_DEV === 'true' ||
              !app.isPackaged ||
              process.argv.includes('--dev');

console.log('🔍 Admin App Development mode detection:');
console.log('   NODE_ENV:', process.env.NODE_ENV);
console.log('   ELECTRON_IS_DEV:', process.env.ELECTRON_IS_DEV);
console.log('   app.isPackaged:', app.isPackaged);
console.log('   isDev result:', isDev);

let mainWindow;

function createWindow() {
  // Create the browser window at full size (1200x800)
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 1200,
    minHeight: 800,
    frame: false, // Remove system frame for borderless window
    transparent: true, // Enable full transparency
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden',

    // Remove any background materials that could cause artifacts
    vibrancy: null,
    backgroundMaterial: 'none',
    backgroundColor: 'rgba(0,0,0,0)', // Fully transparent background

    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: !isDev,
      allowRunningInsecureContent: isDev,
      webviewTag: true,
      backgroundThrottling: false, // Prevent background rendering optimizations
      devTools: isDev // Only allow DevTools in development mode
    },
    // Use .ico on Windows for taskbar/app icon, png on other platforms
    icon: process.platform === 'win32'
      ? path.join(__dirname, 'assets', 'app_icon.ico')
      : path.join(__dirname, 'public', 'logo.png'),
    show: false,
    autoHideMenuBar: true,
    center: true, // Center the window on screen
    resizable: true, // Allow resizing
    minimizable: true,
    maximizable: true,
    alwaysOnTop: false,
    skipTaskbar: false,

    // Additional transparency settings
    hasShadow: false, // Remove window shadow that could show square edges
    thickFrame: false, // Remove thick frame
    roundedCorners: false // Disable OS rounded corners (we'll handle this in CSS)
  });

  // Load the app
  if (isDev) {
    mainWindow.loadURL('http://localhost:3001'); // Updated to match vite config
    // Open DevTools in a separate window (detached mode)
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    // In production, load the built React app
    const htmlPath = path.join(__dirname, 'dist', 'index.html');
    console.log('Loading HTML from:', htmlPath);
    mainWindow.loadFile(htmlPath);
    // DevTools disabled in production
  }

  // Show window when ready
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    
    if (isDev) {
      mainWindow.webContents.openDevTools();
    }
  });

  // Handle window closed
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Set up menu
  setupMenu();
}

function setupMenu() {
  // Build view submenu based on dev/production mode
  const viewSubmenu = [
    { role: 'reload' },
    { role: 'forceReload' },
  ];

  // Only add DevTools option in development mode
  if (isDev) {
    viewSubmenu.push({ role: 'toggleDevTools' });
  }

  viewSubmenu.push(
    { type: 'separator' },
    { role: 'resetZoom' },
    { role: 'zoomIn' },
    { role: 'zoomOut' },
    { type: 'separator' },
    { role: 'togglefullscreen' }
  );

  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Exit',
          accelerator: 'CmdOrCtrl+Q',
          click: () => {
            app.quit();
          }
        }
      ]
    },
    {
      label: 'View',
      submenu: viewSubmenu
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'close' }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// Function to expand window after login
function expandWindowAfterLogin() {
  if (mainWindow) {
    mainWindow.setSize(1200, 800);
    mainWindow.setMinimumSize(1200, 800); // Set minimum size constraint
    mainWindow.center();
    mainWindow.setResizable(true); // Allow resizing but with minimum constraints
    mainWindow.setMinimizable(true);
    mainWindow.setMaximizable(true); // Allow maximize
    // Always maximize after login (both dev and production)
    mainWindow.maximize();
  }
}

// IPC handlers for window controls
ipcMain.handle('window-minimize', () => {
  if (mainWindow) {
    mainWindow.minimize();
  }
});

ipcMain.handle('window-maximize', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
});

ipcMain.handle('window-close', () => {
  if (mainWindow) {
    mainWindow.close();
  }
});

ipcMain.handle('app-version', () => {
  return app.getVersion();
});

// App event handlers
app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// IPC handlers
ipcMain.handle('get-app-version', () => {
  return app.getVersion();
});

ipcMain.handle('minimize-window', () => {
  if (mainWindow) {
    mainWindow.minimize();
  }
});

ipcMain.handle('close-window', () => {
  if (mainWindow) {
    mainWindow.close();
  }
});

// Handle window expansion after successful login
ipcMain.handle('expand-window-after-login', () => {
  expandWindowAfterLogin();
});

// Handle window expansion for already logged in users
ipcMain.handle('expand-window-for-logged-in-user', () => {
  expandWindowAfterLogin();
});

// Security: Prevent new window creation
app.on('web-contents-created', (event, contents) => {
  contents.on('new-window', (event, navigationUrl) => {
    event.preventDefault();
  });

  // Block DevTools keyboard shortcuts in production
  if (!isDev) {
    contents.on('before-input-event', (event, input) => {
      // Block F12
      if (input.key === 'F12') {
        event.preventDefault();
      }
      // Block Ctrl+Shift+I (Windows/Linux) and Cmd+Option+I (Mac)
      if (input.control && input.shift && input.key.toLowerCase() === 'i') {
        event.preventDefault();
      }
      // Block Ctrl+Shift+J (Windows/Linux) and Cmd+Option+J (Mac)
      if (input.control && input.shift && input.key.toLowerCase() === 'j') {
        event.preventDefault();
      }
      // Block Ctrl+Shift+C (Windows/Linux) and Cmd+Option+C (Mac)
      if (input.control && input.shift && input.key.toLowerCase() === 'c') {
        event.preventDefault();
      }
    });
  }
});
