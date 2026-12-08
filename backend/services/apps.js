// backend/services/apps.js — รายชื่อแอปในระบบ + แอปไหนเป็นเจ้าของ API เส้นไหน (pure ไม่แตะ DB)
//
// แต่ละแอปมีบัญชีผู้ใช้ของตัวเอง (login แยก ข้อมูลไม่ใช้ร่วมกัน) — token ฝัง app ไว้ (services/auth.js signToken)
// แล้ว requireApiLogin (middleware/auth.js) ยอมให้ token ของแอปไหนเรียกได้เฉพาะ API ของแอปนั้น
// ⚠️ key ต้องตรงกับ key ใน frontend/src/apps.js · เพิ่มแอปใหม่: เพิ่มใน APPS + USER_TABLES (db/users.js) + appOfPath
'use strict';

const { AppError } = require('../middleware/errorHandler');

const APPS = {
  devices: 'Monitoring Device',
  'buff-inspection': 'Monitoring Buff/Inspection',
};
// token เก่าที่ไม่มี app (ก่อนแยก login) และสคริปต์ที่ไม่ระบุแอป = Monitoring Device — บัญชีเดิมทั้งหมดเป็นของแอปนี้
const DEFAULT_APP = 'devices';

const isApp = (v) => Object.prototype.hasOwnProperty.call(APPS, v);

// ค่าแอปจาก client / argument — ว่าง = DEFAULT_APP · ไม่รู้จัก = 400 (ห้ามเดาเป็นแอปอื่น)
function cleanApp(v) {
  const s = String(v ?? '').trim();
  if (!s) return DEFAULT_APP;
  if (!isApp(s)) throw new AppError(`ไม่รู้จักแอป ${s}`, 400);
  return s;
}

// แอปที่เป็นเจ้าของ path (หลัง /api) · null = ใช้ได้ทุกแอป (login, ผู้ใช้ของแอปตัวเอง, แถบล่าง)
// ⚠️ API ใหม่ของ Buff / Inspection ต้องอยู่ใต้ /sort — path อื่นที่ไม่อยู่ในลิสต์นี้ถือเป็นของ Monitoring Device
const SHARED_PATHS = [/^\/auth(\/|$)/, /^\/health$/, /^\/network$/, /^\/users(\/|$)/];
function appOfPath(p) {
  if (SHARED_PATHS.some((re) => re.test(p))) return null;
  if (/^\/sort(\/|$)/.test(p)) return 'buff-inspection';
  return DEFAULT_APP;
}

module.exports = { APPS, DEFAULT_APP, isApp, cleanApp, appOfPath };
