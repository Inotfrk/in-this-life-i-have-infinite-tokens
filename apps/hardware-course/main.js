/**
 * Electron 主进程。
 *
 * 默认打开 1360×920 的窗口加载渲染进程；
 * SMOKE=1 时不显示窗口，等页面加载后截图到 smoke.png 再退出，用于无人工验收；
 * COURSE_QUERY='selftest=1' 可以带上调试参数。
 *
 * 安全边界（文档要求）：只加载本地文件，contextIsolation 开、nodeIntegration 关，
 * 不打开外链、不读取系统信息、不发网络请求。
 */
import { app, BrowserWindow, Menu } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs/promises';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SMOKE = process.env.SMOKE === '1';

// 无 GPU 的 CI / 容器里退回软件渲染；有 GPU 也不改默认行为
if (process.env.COURSE_SOFTWARE === '1' || SMOKE) {
  app.disableHardwareAcceleration();
}

async function createWindow() {
  Menu.setApplicationMenu(null);

  const win = new BrowserWindow({
    width: 1360,
    height: 920,
    minWidth: 760,
    minHeight: 580,
    show: !SMOKE,
    backgroundColor: '#0b1620',
    title: '硬件认知与装机练习',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.webContents.on('console-message', (_event, level, message) => {
    if (level >= 2) console.log('[renderer]', message);
  });

  const query = process.env.COURSE_QUERY || '';
  await win.loadFile(
    path.join(__dirname, 'src', 'index.html'),
    query ? { search: `?${query.replace(/^\?/, '')}` } : undefined
  );

  if (SMOKE) {
    await new Promise((resolve) => setTimeout(resolve, Number(process.env.COURSE_WAIT || 3800)));
    try {
      const image = await win.webContents.capturePage();
      await fs.writeFile(path.join(__dirname, 'smoke.png'), image.toPNG());
      console.log('SMOKE_OK');
    } catch (error) {
      console.error('SMOKE_FAIL', error);
    }
    app.quit();
  }
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
