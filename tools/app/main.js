// Hope Street masaüstü kabuğu: dist klasörünü app:// üzerinden tam ekran açar.
const { app, BrowserWindow, Menu, ipcMain, protocol, session, powerSaveBlocker } = require('electron'); const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, 'dist'), TEST = process.env.HOPE_TEST; // HOPE_TEST: yalnız geliştirici denemesi için kayıt dosyası
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.wasm': 'application/wasm' };
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
app.commandLine.appendSwitch('force_high_performance_gpu'); app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (!app.requestSingleInstanceLock()) app.quit();
app.whenReady().then(() => {
  protocol.handle('app', async q => { const u = decodeURIComponent(new URL(q.url).pathname), f = path.normalize(path.join(ROOT, u === '/' ? 'index.html' : u)); if (TEST) fs.appendFileSync(TEST, u + '\n'); if (!f.startsWith(ROOT)) return new Response('', { status: 403 }); try { return new Response(await fs.promises.readFile(f), { headers: { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' } }); } catch { return new Response('', { status: 404 }); } });
  session.defaultSession.setPermissionRequestHandler((w, p, cb) => cb(['pointerLock', 'fullscreen'].includes(p)));
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: 'Hope Street', submenu: [{ role: 'togglefullscreen', label: 'Tam ekran' }, { type: 'separator' }, { role: 'hide', label: 'Gizle' }, { role: 'quit', label: 'Çık' }] }]));
  const w = new BrowserWindow({ width: 1600, height: 900, fullscreen: !TEST, show: false, backgroundColor: '#000', title: 'Hope Street', webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: !TEST } });
  w.webContents.on('will-navigate', e => e.preventDefault()); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.once('ready-to-show', () => { w.show(); w.focus(); }); powerSaveBlocker.start('prevent-display-sleep'); ipcMain.on('cik', () => app.quit()); w.loadURL('app://oyun/');
  app.on('second-instance', () => { if (w.isMinimized()) w.restore(); w.focus(); });
  if (TEST) require('./test.js')(w, TEST);
});
app.on('window-all-closed', () => app.quit());
