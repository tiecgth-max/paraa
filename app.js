const $ = (id) => document.getElementById(id);
const stage = $('stage');
const STORAGE_KEY = 'donation-fx';
const DEFAULT_CONFIG = {
  key: '',
  base: 'https://easydonate.app',
  rules: [
    { min: 20, video: '', label: 'STARTER' },
    { min: 100, video: '', label: 'HYPE' },
    { min: 500, video: '', label: 'LEGEND' }
  ]
};

let cfg = null;
let queue = [];
let busy = false;
let queueHistory = [];
let toastTimer;

function usesServerProxy() {
  return location.hostname === 'paraa-blue.vercel.app' || location.hostname.endsWith('.vercel.app');
}

function encodeConfig(value) {
  return btoa(unescape(encodeURIComponent(JSON.stringify(value))));
}
function decodeConfig(value) {
  return JSON.parse(decodeURIComponent(escape(atob(value))));
}
function clone(value) {
  return JSON.parse(JSON.stringify(value));
}
function loadConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return { ...clone(DEFAULT_CONFIG), ...saved, rules: Array.isArray(saved?.rules) ? saved.rules : clone(DEFAULT_CONFIG.rules) };
  } catch {
    return clone(DEFAULT_CONFIG);
  }
}
function saveConfig() {
  cfg = readForm();
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg)); } catch { /* localStorage may be blocked */ }
  updateSummary();
}
function readForm() {
  const rules = [...document.querySelectorAll('.rule-row')].map((row) => ({
    min: Number(row.querySelector('[data-field="min"]').value || 0),
    video: row.querySelector('[data-field="video"]').value.trim(),
    label: row.querySelector('[data-field="label"]').value.trim() || 'LEVEL'
  }));
  return { key: $('key').value.trim(), base: $('base').value.trim().replace(/\/$/, ''), rules };
}
function showToast(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
}
function setConnectionState(state, label) {
  const dots = [$('sidebarDot'), $('connectionDot'), document.querySelector('#connectionPill .status-dot')];
  dots.forEach((dot) => { if (!dot) return; dot.classList.remove('success', 'error'); if (state) dot.classList.add(state); });
  $('sidebarStatus').textContent = label;
  $('pillText').textContent = label;
  $('connectionLabel').textContent = label;
}
function updateSummary() {
  const count = cfg?.rules?.length || 0;
  $('ruleMetric').textContent = count;
  $('navRuleCount').textContent = count;
  $('ruleBar').style.width = `${Math.min(count * 25, 100)}%`;
  updateQueueUI();
}
function updateQueueUI() {
  if (!$('queueMetric')) return;
  const active = queue.length + (busy ? 1 : 0);
  $('queueMetric').textContent = active;
  $('queueCount').textContent = `${active} รายการ`;
  const list = $('queueList');
  if (!queueHistory.length) {
    list.innerHTML = '<div class="empty-state"><div class="empty-icon">≋</div><strong>คิวว่างอยู่</strong><span>กดเล่นตัวอย่างเพื่อดูสถานะคิว</span></div>';
    return;
  }
  list.innerHTML = queueHistory.slice(-5).reverse().map((item, index) => `
    <div class="queue-item"><span class="queue-index">${String(index + 1).padStart(2, '0')}</span><div><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.message || 'ไม่มีข้อความ')}</small></div><span class="queue-amount">${item.amount.toLocaleString('th-TH')} ฿</span></div>
  `).join('');
}
function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
}
function makeInput(type, field, value, placeholder) {
  const input = document.createElement('input');
  input.type = type;
  input.dataset.field = field;
  input.value = value ?? '';
  input.placeholder = placeholder;
  return input;
}
function addRuleRow(rule = { min: 0, video: '', label: 'LEVEL' }, index = null) {
  const row = document.createElement('div');
  row.className = 'rule-row';
  const level = document.createElement('div');
  level.className = 'rule-level';
  level.innerHTML = `<span class="level-number">${String((index ?? document.querySelectorAll('.rule-row').length) + 1).padStart(2, '0')}</span><span class="level-name">${escapeHtml(rule.label || 'LEVEL')}</span>`;
  const min = makeInput('number', 'min', rule.min, '0');
  min.min = '0'; min.setAttribute('aria-label', 'ยอดขั้นต่ำ');
  const videoField = document.createElement('div');
  videoField.className = 'video-field';
  const video = makeInput('text', 'video', rule.video, 'effects/your-video.webm');
  video.setAttribute('aria-label', 'URL ไฟล์วิดีโอ');
  videoField.appendChild(video);
  const tools = document.createElement('div');
  tools.className = 'rule-tools';
  const up = document.createElement('button'); up.type = 'button'; up.className = 'small-action'; up.title = 'เลื่อนขึ้น'; up.textContent = '↑';
  const down = document.createElement('button'); down.type = 'button'; down.className = 'small-action'; down.title = 'เลื่อนลง'; down.textContent = '↓';
  const del = document.createElement('button'); del.type = 'button'; del.className = 'small-action delete'; del.title = 'ลบกฎนี้'; del.textContent = '×';
  tools.append(up, down, del);
  const hiddenLabel = makeInput('text', 'label', rule.label || 'LEVEL', 'ชื่อระดับ');
  hiddenLabel.className = 'rule-label-editor';
  hiddenLabel.style.display = 'none';
  row.append(level, min, videoField, tools, hiddenLabel);
  row.addEventListener('input', () => {
    level.querySelector('.level-name').textContent = hiddenLabel.value.trim() || 'LEVEL';
    saveConfig();
  });
  del.addEventListener('click', () => { row.remove(); renumberRules(); saveConfig(); showToast('ลบกฎเอฟเฟกต์แล้ว'); });
  up.addEventListener('click', () => { const prev = row.previousElementSibling; if (prev) { row.parentNode.insertBefore(row, prev); renumberRules(); saveConfig(); } });
  down.addEventListener('click', () => { const next = row.nextElementSibling; if (next) { row.parentNode.insertBefore(next, row); renumberRules(); saveConfig(); } });
  $('rules').appendChild(row);
}
function renumberRules() {
  document.querySelectorAll('.rule-row').forEach((row, index) => { row.querySelector('.level-number').textContent = String(index + 1).padStart(2, '0'); });
}
function renderRules(rules) {
  $('rules').innerHTML = '';
  rules.forEach((rule, index) => addRuleRow(rule, index));
  renumberRules();
}
function pickRule(amount) {
  return (cfg.rules || []).filter((rule) => rule.video && amount >= Number(rule.min)).sort((a, b) => Number(b.min) - Number(a.min))[0];
}
function play(donation) {
  queue.push(donation);
  queueHistory.push(donation);
  updateQueueUI();
  next();
}
function next() {
  if (busy || !queue.length) { updateQueueUI(); return; }
  busy = true;
  updateQueueUI();
  const donation = queue.shift();
  const rule = pickRule(donation.amount);
  const card = document.createElement('div');
  card.className = 'card';
  const name = document.createElement('b'); name.textContent = donation.name;
  const amount = document.createElement('span'); amount.textContent = `${donation.amount.toLocaleString('th-TH')} บาท`;
  const message = document.createElement('p'); message.textContent = donation.message || '';
  card.append(name, amount, message);
  const done = () => { if (!busy) return; stage.innerHTML = ''; busy = false; updateQueueUI(); next(); };
  let limit = 6500;
  if (rule) {
    const video = document.createElement('video');
    video.className = 'stage-video'; video.src = rule.video; video.autoplay = true; video.playsInline = true;
    video.onended = done; video.onerror = () => setTimeout(done, 5000);
    stage.appendChild(video); limit = 20000;
  }
  stage.appendChild(card);
  requestAnimationFrame(() => card.classList.add('show'));
  setTimeout(() => { if (stage.contains(card)) done(); }, rule ? limit : 6000);
}
function listFrom(json) {
  const data = json?.data ?? json;
  if (Array.isArray(data)) return data;
  for (const key of ['items', 'donations', 'results', 'data']) if (Array.isArray(data?.[key])) return data[key];
  return [];
}
function normalize(item) {
  return {
    id: item.id ?? item._id ?? item.uuid ?? JSON.stringify(item),
    name: item.donorName ?? item.donator ?? item.name ?? item.displayName ?? item.username ?? 'ไม่ระบุชื่อ',
    amount: Number(item.amount ?? item.netAmount ?? item.total ?? 0),
    message: item.message ?? item.comment ?? item.note ?? ''
  };
}
async function fetchDonations(config) {
  const proxy = usesServerProxy();
  if (!proxy && !config.base) throw new Error('ยังไม่ได้ระบุ API Base URL');
  const endpoint = proxy ? '/api/donations' : `${config.base.replace(/\/$/, '')}/api/v1/donations`;
  const headers = proxy ? {} : { Authorization: `Bearer ${config.key}` };
  const response = await fetch(endpoint, { headers });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${response.status}: ${JSON.stringify(json).slice(0, 180)}`);
  return listFrom(json).map(normalize);
}
async function checkConnection() {
  saveConfig();
  const button = $('check');
  const result = $('connectionResult');
  button.classList.add('is-loading'); button.disabled = true;
  setConnectionState(null, 'กำลังตรวจสอบ…');
  result.className = 'connection-result'; result.innerHTML = '<div class="result-icon">⌁</div><div><strong>กำลังเชื่อมต่อ EasyDonate…</strong><p>รอสักครู่ ระบบกำลังเรียกข้อมูลโดเนทล่าสุด</p></div>';
  try {
    const list = await fetchDonations(cfg);
    setConnectionState('success', 'เชื่อมต่อแล้ว');
    result.className = 'connection-result success';
    result.innerHTML = `<div class="result-icon">✓</div><div><strong>เชื่อมต่อสำเร็จ</strong><p>พบโดเนท ${list.length.toLocaleString('th-TH')} รายการ${list[0] ? ` · ล่าสุด ${escapeHtml(list[0].name)} ${list[0].amount.toLocaleString('th-TH')} บาท` : ''}</p></div>`;
    showToast('เชื่อมต่อ EasyDonate สำเร็จ');
  } catch (error) {
    setConnectionState('error', 'เชื่อมต่อไม่ได้');
    result.className = 'connection-result error';
    result.innerHTML = `<div class="result-icon">!</div><div><strong>ยังเชื่อมต่อไม่ได้</strong><p>${escapeHtml(error.message)}<br><span style="color:#77849b">หากขึ้น Failed to fetch อาจต้องใช้เซิร์ฟเวอร์กลางเพื่อแก้ CORS</span></p></div>`;
  } finally { button.classList.remove('is-loading'); button.disabled = false; }
}
function createOverlayLink() {
  saveConfig();
  const overlayConfig = usesServerProxy() ? { ...cfg, key: '' } : cfg;
  const url = `${location.href.split('#')[0]}#overlay=${encodeConfig(overlayConfig)}`;
  if (!navigator.clipboard?.writeText) {
    $('linkNote').textContent = url;
    return;
  }
  navigator.clipboard.writeText(url).then(() => {
    $('linkNote').textContent = usesServerProxy() ? 'คัดลอกลิงก์แล้ว · API Key ถูกเก็บบน Vercel Server เท่านั้น นำลิงก์นี้ไปวางใน OBS → Browser Source' : 'คัดลอกลิงก์แล้ว · นำไปวางใน OBS → Browser Source → URL (ลิงก์นี้มี API key อยู่ภายใน ห้ามเผยแพร่)';
    showToast('คัดลอกลิงก์สำหรับ OBS แล้ว');
  }).catch(() => { $('linkNote').textContent = url; });
}
function runOverlay() {
  document.body.classList.add('overlay');
  const seen = new Set(); let first = true;
  const poll = async () => {
    try {
      const donations = await fetchDonations(cfg);
      for (const donation of donations.slice().reverse()) {
        if (seen.has(donation.id)) continue;
        seen.add(donation.id);
        if (!first) play(donation);
      }
      first = false;
    } catch (error) { console.warn('ดึงข้อมูลไม่สำเร็จ', error); }
    setTimeout(poll, 5000);
  };
  poll();
}
function bindSetup() {
  document.body.classList.remove('overlay');
  cfg = loadConfig();
  $('key').value = cfg.key || '';
  $('base').value = cfg.base || DEFAULT_CONFIG.base;
  renderRules(cfg.rules || []);
  updateSummary();
  ['key', 'base'].forEach((id) => $(id).addEventListener('input', saveConfig));
  $('addRule').addEventListener('click', () => { addRuleRow({ min: 0, video: '', label: 'LEVEL' }); renumberRules(); saveConfig(); showToast('เพิ่มกฎเอฟเฟกต์แล้ว'); });
  $('check').addEventListener('click', checkConnection);
  $('test').addEventListener('click', () => play({ name: $('testName').value.trim() || 'ผู้ทดสอบ', amount: Math.max(0, Number($('testAmt').value) || 0), message: $('testMessage').value.trim() }));
  $('makeLink').addEventListener('click', createOverlayLink);
  $('toggleKey').addEventListener('click', () => { const input = $('key'); input.type = input.type === 'password' ? 'text' : 'password'; $('toggleKey').textContent = input.type === 'password' ? 'แสดง' : 'ซ่อน'; });
  $('resetBtn').addEventListener('click', () => { if (!confirm('รีเซ็ตค่าทั้งหมดกลับเป็นค่าเริ่มต้นหรือไม่?')) return; cfg = clone(DEFAULT_CONFIG); localStorage.removeItem(STORAGE_KEY); $('key').value = cfg.key; $('base').value = cfg.base; renderRules(cfg.rules); setConnectionState(null, 'ยังไม่เชื่อมต่อ'); showToast('รีเซ็ตการตั้งค่าแล้ว'); updateSummary(); });
  $('clearData').addEventListener('click', () => { if (!confirm('ลบ API key และกฎเอฟเฟกต์จากอุปกรณ์นี้หรือไม่?')) return; localStorage.removeItem(STORAGE_KEY); location.reload(); });
  document.querySelectorAll('[data-scroll]').forEach((button) => button.addEventListener('click', () => document.getElementById(button.dataset.scroll)?.scrollIntoView({ behavior: 'smooth' })));
  document.querySelectorAll('.side-link').forEach((link) => link.addEventListener('click', () => { document.querySelectorAll('.side-link').forEach((item) => item.classList.remove('active')); link.classList.add('active'); }));
  setConnectionState(null, cfg.key ? 'พร้อมทดสอบ' : 'ยังไม่เชื่อมต่อ');
}

const overlayMatch = location.hash.match(/^#overlay=(.+)$/);
if (overlayMatch) {
  try { cfg = decodeConfig(overlayMatch[1]); runOverlay(); }
  catch { document.body.classList.add('overlay'); const message = document.createElement('div'); message.className = 'card show'; message.innerHTML = '<b>ลิงก์ไม่ถูกต้อง</b><span style="font-size:28px">กรุณาสร้าง Overlay link ใหม่</span>'; stage.appendChild(message); }
} else {
  bindSetup();
}
