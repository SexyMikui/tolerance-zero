// Dead By Castells — version bureau (Electron) : ouvre le jeu dans sa propre fenêtre, sans navigateur ni Internet
const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');

// le son démarre sans attendre un clic, comme dans un vrai jeu
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

function createWindow() {
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 960,
    minHeight: 540,
    title: 'Dead By Castells',
    backgroundColor: '#07090c',
    autoHideMenuBar: true,
    show: false,
    webPreferences: { contextIsolation: true, backgroundThrottling: false }
  });
  win.loadFile(path.join(__dirname, 'game', 'index.html'));
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  // F11 : plein écran
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
