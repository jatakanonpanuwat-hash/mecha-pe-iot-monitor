// frontend/src/utils/api.js — ตัวเรียก API ตัวเดียวของแอป (เดิม app/utils/monitorClient.ts)
// backend ตอบ error มาในรูป { error: "..." } เสมอ (backend/middleware/errorHandler.js)
//
// แนบ Bearer token เมื่อ login อยู่ (utils/auth.js) — backend ปฏิเสธทุกเส้นที่ไม่มี token ยกเว้น /auth/* และ /health
// ⚠️ 401 = ล้าง session ของแอปนั้นอย่างเดียว ไม่ redirect เอง — AppGate (App.js) ฟัง session แล้วแสดงหน้า login ของแอปให้
// ⚠️ IPBASS / SAP Hana ต้องยิง raw fetch ไม่ผ่านไฟล์นี้ (กฎใน global CLAUDE.md)
import { API_BASE, APP_BASE } from './config';
import { clearSession, getCurrentApp, getToken } from './auth';

export { API_BASE };

async function request(path, init = {}) {
  // จำแอปไว้ตั้งแต่ต้น — คำตอบที่มาถึงหลังสลับแอปแล้วต้องไม่ไปล้าง session ของอีกแอป
  const app = getCurrentApp();
  // ไม่แนบ token ตอน login — ADMIN ที่สลับบัญชีแล้วพิมพ์รหัสผิดจะได้ 401 ซึ่งต้องไม่ล้าง session เดิมทิ้ง
  const token = path.startsWith('/auth/login') ? null : getToken(app);
  const headers = new Headers(init.headers);
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(API_BASE + path, { ...init, headers });
  const data = await res.json().catch(() => null);
  // 200 แต่ไม่ใช่ JSON = Apache ไม่ได้ proxy /api ไป backend แล้ว RewriteRule ส่ง index.html มาแทน
  if (res.ok && data === null) {
    throw new Error(`API ตอบกลับไม่ใช่ JSON — เช็ค ProxyPass ${APP_BASE}/api/ ใน config Apache`);
  }
  if (!res.ok) {
    // token ที่ส่งไปใช้ไม่ได้แล้ว (หมดอายุ / บัญชีถูกปิด) — login ผิดตอนยังไม่มี session ไม่ต้องล้างอะไร
    if (res.status === 401 && token) clearSession('เซสชันหมดอายุหรือบัญชีถูกเปลี่ยนแปลง — กรุณาเข้าสู่ระบบใหม่', app);
    const err = new Error(data?.error || `${init.method || 'GET'} ${path} failed: ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };
const sendJson = (method, body) => ({ method, headers: JSON_HEADERS, body: JSON.stringify(body ?? {}) });

// ---------- auth / users ----------
// login / สมัคร ส่งแอปปัจจุบันไปด้วย — แต่ละแอปมีบัญชีของตัวเอง (backend/routes/auth.js)
export const login = (username, password) => request('/auth/login', sendJson('POST', { username, password, app: getCurrentApp() }));
export const loginCard = (rfid) => request('/auth/login-card', sendJson('POST', { rfid, app: getCurrentApp() }));
export const register = (data) => request('/auth/register', sendJson('POST', { ...data, app: getCurrentApp() }));
export const getMe = () => request('/auth/me');
export const logoutApi = () => request('/auth/logout', sendJson('POST'));
export const changeMyPassword = (old_password, new_password) =>
  request('/auth/password', sendJson('POST', { old_password, new_password }));
export const listUsers = () => request('/users');
/** patch: { name, role, process, isActive, rfid } — rfid '' = ถอดบัตร, ไม่ส่ง key = ไม่แตะ */
export const updateUser = (userid, patch) => request(`/users/${encodeURIComponent(userid)}`, sendJson('PATCH', patch));

// ---------- devices ----------
export async function getDevices(mapId) {
  const q = mapId ? `?map_id=${encodeURIComponent(mapId)}` : '';
  return request(`/devices${q}`);
}

export async function createDevice(data) {
  return request('/devices', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
}

export async function updateDevice(id, data) {
  return request(`/devices/${id}`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
}

/** กู้คืนอุปกรณ์ที่เพิ่งลบด้วย id เดิม (เลิกทำการลบ) */
export async function restoreDevice(device) {
  return request(`/devices/${encodeURIComponent(device.id)}/restore`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(device),
  });
}

export async function deleteDevice(id) {
  await request(`/devices/${id}`, {
    method: 'DELETE',
  });
}

export async function pingDevice(id) {
  return request(`/devices/${id}/ping`, { method: 'POST' });
}

// ---------- สแนปช็อตรายการอุปกรณ์รายปี ----------
export async function getDeviceSnapshotYears() {
  return request('/devices/snapshots/years');
}

export async function getDeviceSnapshot(year) {
  return request(`/devices/snapshots?year=${year}`);
}

export async function saveDeviceSnapshot(year) {
  return request('/devices/snapshots', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ year }) });
}

// ---------- network (แถบล่าง) ----------
export async function getNetworkInfo() {
  return request('/network');
}

// ---------- monitor ----------
export async function getMonitorStatus() {
  return request('/monitor/status');
}

/** เริ่ม ping ทั้งหมด (เบื้องหลัง) — ติดตามผลด้วย getMonitorProgress */
export async function runMonitorNow() {
  return request('/monitor/run', { method: 'POST' });
}

export async function getMonitorProgress(runId, since) {
  return request(`/monitor/progress?runId=${runId}&since=${since}`);
}

// ---------- catalog (ประเภท / สถานะ / โซน) ----------
export async function getCatalog() {
  return request('/catalog');
}

export async function saveCatalog(kind, items) {
  return request(`/catalog/${kind}`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify({ items }),
  });
}

export async function uploadIcon(file) {
  const form = new FormData();
  form.append('image', file);
  const r = await request('/catalog/icon', {
    method: 'POST',
    body: form,
  });
  return r.icon;
}

// ---------- maps ----------
export async function getMaps() {
  return request('/maps');
}

export async function uploadMap(file, mapName, floor) {
  const form = new FormData();
  form.append('image', file);
  form.append('map_name', mapName);
  if (floor) form.append('floor', floor);
  return request('/maps', {
    method: 'POST',
    body: form,
  });
}

export async function replaceMapImage(mapId, file) {
  const form = new FormData();
  form.append('image', file);
  return request(`/maps/${mapId}/image`, {
    method: 'POST',
    body: form,
  });
}

export async function renameMap(mapId, mapName, floor) {
  return request(`/maps/${mapId}`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify(floor === undefined ? { map_name: mapName } : { map_name: mapName, floor }),
  });
}

export async function deleteMap(mapId) {
  await request(`/maps/${mapId}`, {
    method: 'DELETE',
  });
}

// ---------- logs ----------
export async function getLogs(limit = 200, deviceId) {
  const q = deviceId ? `&device_id=${encodeURIComponent(deviceId)}` : '';
  return request(`/logs?limit=${limit}${q}`);
}

export async function getEventStats(days = 14) {
  return request(`/stats/events?days=${days}`);
}

export async function getDeviceHistory(id, range) {
  return request(`/devices/${id}/history?range=${range}`);
}

// ---------- settings / notify ----------
export async function getSettings() {
  return request('/settings');
}

export async function saveSettings(data) {
  await request('/settings', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
}

// ---------- นำเข้าไฟล์ Excel (.xlsx) ----------

export async function getXlsxSyncStatus() {
  return request('/import/xlsx/status');
}

/** ลิงก์ดาวน์โหลดเทมเพลต Excel กรอกข้อมูลกล้อง — withData = ใส่กล้อง/แผนผังปัจจุบันไว้ด้วย */
export function xlsxTemplateUrl(withData) {
  return `${API_BASE}/import/xlsx/template${withData ? '?data=1' : ''}`;
}

export async function importXlsx(
  file, // 'project' = อ่าน backend/data/CCTV-MECHA-PART.xlsx ในโปรเจกต์
  opts) {
  const form = new FormData();
  if (file === 'project') form.append('source', 'project');
  else form.append('file', file);
  form.append('only', opts.cameras ? 'cameras' : '');
  if (opts.dryRun) form.append('dry_run', '1');
  return request('/import/xlsx', {
    method: 'POST',
    body: form,
  });
}

// ---------- แจ้งเตือน Telegram ----------

export async function getTelegramConfig() {
  return request('/telegram');
}

/** token: ส่งเฉพาะตอนเปลี่ยน ('' = ลบ, undefined = คงเดิม) */
export async function saveTelegramConfig(data) {
  await request('/telegram', {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
}

export async function testTelegram(data) {
  await request('/telegram/test', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
}

// ---------- คู่มือการใช้งาน (เมนู Tutorial) ----------

export async function getTutorials() {
  return request('/tutorials');
}

export async function getTutorialLimits() {
  return request('/tutorials/limits');
}

/** อัปโหลดคู่มือ — ใช้ XHR เพื่อแสดงความคืบหน้า (ไฟล์วิดีโออาจใหญ่) */
export function uploadTutorial(
  file,
  meta,
  onProgress,
) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append('title', meta.title);
    form.append('description', meta.description);
    form.append('file', file); // ฟิลด์ข้อความก่อนไฟล์ — multer อ่าน title ได้ครบ
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}/tutorials`);
    const token = getToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let body = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        /* ไม่ใช่ JSON */
      }
      if (xhr.status >= 200 && xhr.status < 300 && body) resolve(body);
      else {
        if (xhr.status === 401 && token) clearSession();
        reject(new Error(body?.error || `อัปโหลดไม่สำเร็จ (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error('อัปโหลดไม่สำเร็จ — การเชื่อมต่อขาด'));
    xhr.send(form);
  });
}

export async function updateTutorial(id, patch) {
  return request(`/tutorials/${id}`, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify(patch) });
}

export async function reorderTutorials(ids) {
  return request('/tutorials/order', { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ ids }) });
}

export async function deleteTutorial(id) {
  await request(`/tutorials/${id}`, { method: 'DELETE' });
}

// ---------- เมนู Monitor (ห้อง / ตู้ / หมวดอื่น) — backend/routes/monitorBoards.js ----------
const enc = encodeURIComponent;
export const getBoardCategories = (all = false) => request(`/boards/categories${all ? '?all=1' : ''}`);
export const createBoardCategory = (data) => request('/boards/categories', sendJson('POST', data));
export const updateBoardCategory = (id, data) => request(`/boards/categories/${enc(id)}`, sendJson('PUT', data));
export const deleteBoardCategory = (id) => request(`/boards/categories/${enc(id)}`, { method: 'DELETE' });
export const getBoardSpots = (categoryId) => request(`/boards/spots${categoryId ? `?category=${enc(categoryId)}` : ''}`);
export const getBoardSpot = (id) => request(`/boards/spots/${enc(id)}`); // รวม items
export const createBoardSpot = (data) => request('/boards/spots', sendJson('POST', data));
export const updateBoardSpot = (id, data) => request(`/boards/spots/${enc(id)}`, sendJson('PUT', data));
export const deleteBoardSpot = (id) => request(`/boards/spots/${enc(id)}`, { method: 'DELETE' });
export const searchBoardItems = (q) => request(`/boards/items/search?q=${enc(q)}`);
export const createBoardItem = (spotId, data) => request(`/boards/spots/${enc(spotId)}/items`, sendJson('POST', data));
export const updateBoardItem = (id, data) => request(`/boards/items/${enc(id)}`, sendJson('PUT', data));
export const deleteBoardItem = (id) => request(`/boards/items/${enc(id)}`, { method: 'DELETE' });

// ---------- แอป Buff / Inspection: Dashboard การ Sort — backend/routes/sort.js ----------
export const getSortBoard = () => request('/sort/board'); // { shift, seats, counts, sync }
export const createSortSeat = (data) => request('/sort/seats', sendJson('POST', data));
export const updateSortSeat = (id, data) => request(`/sort/seats/${enc(id)}`, sendJson('PUT', data));
export const deleteSortSeat = (id) => request(`/sort/seats/${enc(id)}`, { method: 'DELETE' });
// แผนผังและค่าตั้งของแอปนี้แยกจาก Monitoring Device (login แยกแอป — ข้อมูลไม่ใช้ร่วมกัน)
export const getSortSettings = () => request('/sort/settings');
export const saveSortSettings = (data) => request('/sort/settings', sendJson('PUT', data));
export const getSortMaps = () => request('/sort/maps');
export function uploadSortMap(file, mapName) {
  const form = new FormData();
  form.append('image', file);
  form.append('map_name', mapName);
  return request('/sort/maps', { method: 'POST', body: form });
}
export const deleteSortMap = (id) => request(`/sort/maps/${enc(id)}`, { method: 'DELETE' });
