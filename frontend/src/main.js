import { StartDownload, StopDownload, SelectFolder } from '../wailsjs/go/main/App';
import { EventsOn } from '../wailsjs/runtime/runtime';

document.head.insertAdjacentHTML('beforeend', `
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, system-ui, sans-serif; }
    body { background: #0f172a; color: #f8fafc; padding: 24px; height: 100vh; display: flex; flex-direction: column; gap: 14px; }
    .header { display: flex; align-items: center; gap: 12px; }
    .logo { width: 42px; height: 42px; border-radius: 10px; object-fit: cover; border: 1px solid #334155; }
    h1 { font-size: 22px; font-weight: 700; letter-spacing: 0.5px; color: #38bdf8; }
    .subtitle { font-size: 13px; color: #94a3b8; margin-top: 2px; }
    textarea { width: 100%; height: 95px; background: #1e293b; color: #f8fafc; border: 1px solid #334155; border-radius: 10px; padding: 12px; font-size: 14px; resize: none; outline: none; }
    textarea:focus { border-color: #38bdf8; }
    .row { display: flex; gap: 10px; align-items: center; }
    input[type="text"], select { background: #1e293b; color: #f8fafc; border: 1px solid #334155; border-radius: 8px; padding: 10px 12px; font-size: 14px; outline: none; }
    input[type="text"] { flex: 1; }
    button { border: none; border-radius: 8px; padding: 10px 16px; font-size: 14px; font-weight: 600; cursor: pointer; transition: 0.15s; }
    .btn-folder { background: #334155; color: #f8fafc; }
    .btn-folder:hover { background: #475569; }
    .btn-start { background: linear-gradient(135deg, #06b6d4, #6366f1); color: white; flex: 1; padding: 12px; font-size: 15px; }
    .btn-start:hover { opacity: 0.9; }
    .btn-stop { background: #ef4444; color: white; padding: 12px 20px; }
    .btn-stop:hover { background: #dc2626; }
    .progress-box { background: #1e293b; border: 1px solid #334155; border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
    .progress-stats { display: flex; justify-content: space-between; font-size: 13px; color: #cbd5e1; font-weight: 600; }
    .progress-track { width: 100%; height: 10px; background: #0f172a; border-radius: 999px; overflow: hidden; }
    .progress-fill { height: 100%; width: 0%; background: linear-gradient(90deg, #06b6d4, #6366f1); transition: width 0.2s ease; }
    #logs { flex: 1; background: #020617; border: 1px solid #1e293b; border-radius: 10px; padding: 12px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; color: #94a3b8; overflow-y: auto; white-space: pre-wrap; }
  </style>
`);

document.querySelector('#app').innerHTML = `
  <div class="header">
    <img src="/logo.png" class="logo" alt="MediaBatch" onerror="this.style.display='none'" />
    <div>
      <h1>MediaBatch</h1>
      <div class="subtitle">Paste URLs (one per line), choose a folder, and hit download.</div>
    </div>
  </div>

  <textarea id="urls" placeholder="https://www.youtube.com/watch?v=..."></textarea>

  <div class="row">
    <input type="text" id="folder" placeholder="Download folder..." readonly />
    <button class="btn-folder" id="btnFolder">Browse</button>
  </div>

  <div class="row">
    <select id="quality">
      <option value="max">Quality: Best Available</option>
      <option value="1080p">Quality: 1080p</option>
      <option value="720p">Quality: 720p</option>
      <option value="mp3">Audio Only (MP3)</option>
    </select>

    <select id="browser">
      <option value="none">Cookies: None</option>
      <option value="chrome">Browser: Chrome</option>
      <option value="edge">Browser: Edge</option>
      <option value="firefox">Browser: Firefox</option>
      <option value="safari">Browser: Safari (macOS)</option>
    </select>
  </div>

  <div class="row">
    <button class="btn-start" id="btnStart">▶ Download</button>
    <button class="btn-stop" id="btnStop">⏹ Stop</button>
  </div>

  <div class="progress-box">
    <div class="progress-stats">
      <span id="statPercent">0%</span>
      <span id="statSpeed">Idle</span>
      <span id="statEta">ETA: --:--</span>
    </div>
    <div class="progress-track">
      <div class="progress-fill" id="progressFill"></div>
    </div>
  </div>

  <div id="logs">Ready to download...</div>
`;

const logsEl = document.getElementById('logs');
const folderEl = document.getElementById('folder');
const fillEl = document.getElementById('progressFill');
const pctEl = document.getElementById('statPercent');
const speedEl = document.getElementById('statSpeed');
const etaEl = document.getElementById('statEta');

function addLog(msg) {
  logsEl.textContent += '\n' + msg;
  logsEl.scrollTop = logsEl.scrollHeight;
}

document.getElementById('btnFolder').addEventListener('click', async () => {
  const dir = await SelectFolder();
  if (dir) folderEl.value = dir;
});

document.getElementById('btnStart').addEventListener('click', async () => {
  const urls = document.getElementById('urls').value;
  const folder = folderEl.value;
  const quality = document.getElementById('quality').value;
  const browser = document.getElementById('browser').value;
  const res = await StartDownload(urls, folder, quality, browser);
  if (res !== 'OK') addLog('⚠️ ' + res);
});

document.getElementById('btnStop').addEventListener('click', async () => {
  await StopDownload();
});

EventsOn('log', (msg) => addLog(msg));

EventsOn('progress', (data) => {
  const num = parseFloat(data.percent) || 0;
  fillEl.style.width = Math.min(100, Math.max(0, num)) + '%';
  pctEl.textContent = num.toFixed(1) + '%';
  speedEl.textContent = data.speed || '';
  etaEl.textContent = 'ETA: ' + (data.eta || '--:--');
});
