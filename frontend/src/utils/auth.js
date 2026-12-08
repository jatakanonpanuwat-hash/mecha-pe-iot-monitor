// frontend/src/utils/auth.js — session ของการ login (ลอกจาก MECHA2_QC_GAUGE_SYSTEM)
//
// login แยกแอป: แต่ละแอปมีบัญชีและ session ของตัวเอง (เก็บคนละ key) — login แอปหนึ่งไม่ได้เข้าอีกแอป
//   หน้าเมนูแอปเปิดได้เลย · เข้าแอปไหนต้อง login ของแอปนั้น (App.js AppGate) · COMMON ดูอย่างเดียว · USER แก้ไข · ADMIN ตั้งค่า
// "แอปปัจจุบัน" = แอปที่เปิดอยู่ (AppGate ตั้งด้วย setCurrentApp) — ฟังก์ชันที่ไม่ระบุ app ใช้ค่านี้
// token ถูกแนบไปกับทุก request ที่ผ่าน utils/api.js — backend ปฏิเสธทุก /api ที่ไม่มี token (ยกเว้น /auth, /health)
//   และ token ของแอปไหนเรียกได้เฉพาะ API ของแอปนั้น (backend/services/apps.js)
//
// ⚠️ อ่านและเขียน localStorage ห่อ try/catch ทั้งคู่ — โหมด private / นโยบายบล็อกคุกกี้ throw ได้
//    ต้องแปลว่า "ยังไม่ได้ login" ไม่ใช่หน้าขาว
import { useEffect, useState } from 'react';

// ⚠️ key ของ Monitoring Device คงชื่อเดิม (ก่อนแยก login) — คนที่ login ค้างไว้ไม่หลุด · แอปอื่นต่อท้ายด้วย key แอป
// key แอปต้องตรงกับ src/apps.js และ backend/services/apps.js
const DEFAULT_APP = 'devices';
const keyOf = (app) => (app === DEFAULT_APP ? 'mecha-pe-iot:auth' : `mecha-pe-iot:auth:${app}`);
const listeners = new Set();

let currentApp = DEFAULT_APP;
export const setCurrentApp = (app) => {
  currentApp = app;
};
export const getCurrentApp = () => currentApp;

// ⚠️ ต้องตรงกับ ROLES ใน backend/services/auth.js และ ENUM users.role ใน backend/db/schema.js (initUsersTable)
export const ROLES = ['ADMIN', 'USER', 'COMMON'];
export const SELF_REGISTER_ROLES = ['USER', 'COMMON'];

// อ่าน exp จาก payload ของ JWT (ส่วนกลาง) — แค่ไว้ไม่ต้องยิง request ที่รู้อยู่แล้วว่าไม่ผ่าน
// ตัวตัดสินจริงคือ server (middleware/auth.js) ไม่ใช่ตรงนี้
const expOf = (token) => {
  try {
    const body = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(body)).exp ?? null;
  } catch {
    return null;
  }
};

// session = { token, user: { userid, username, name, role, division, process } }
export const getSession = (app = currentApp) => {
  let s;
  try {
    s = JSON.parse(localStorage.getItem(keyOf(app)) ?? 'null');
  } catch {
    return null;
  }
  if (!s?.token) return null;
  const exp = expOf(s.token);
  if (typeof exp !== 'number' || exp * 1000 <= Date.now()) return null;
  return s;
};

export const getToken = (app = currentApp) => getSession(app)?.token ?? null;
export const isAdmin = (s = getSession()) => s?.user?.role === 'ADMIN';
// ⚠️ ต้องตรงกับ EDITOR_ROLES ใน backend/services/auth.js — COMMON login ได้แต่ดูอย่างเดียว
export const canEdit = (s = getSession()) => s?.user?.role === 'ADMIN' || s?.user?.role === 'USER';
export const ROLE_LABEL = { ADMIN: 'Admin', USER: 'User', COMMON: 'Common' };

const notify = (app) => listeners.forEach((fn) => fn(app));

export const setSession = (session, app = currentApp) => {
  endReasons[app] = '';
  try { localStorage.setItem(keyOf(app), JSON.stringify(session)); } catch { /* จำไม่ได้ก็ต้อง login ใหม่ */ }
  notify(app);
};

// เหตุผลที่ session หลุด (เช่น token หมดอายุ) — หน้า login อ่านไปโชว์ด้วย getEndReason() · ล้างเมื่อ login ใหม่
// logout ด้วยปุ่มไม่ใส่ reason = ไม่ต้องเตือนอะไร
// (ไม่ทำแบบอ่านแล้วลบ — StrictMode เรียก initializer ของ useState 2 รอบ รอบหลังจะได้ค่าว่าง)
const endReasons = {};

export const clearSession = (reason = '', app = currentApp) => {
  endReasons[app] = reason;
  try { localStorage.removeItem(keyOf(app)); } catch { /* ไม่มีอะไรให้ลบ */ }
  notify(app);
};

export const getEndReason = (app = currentApp) => endReasons[app] || '';

export const onSessionChange = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** session ของแอป (ค่าเริ่มต้น = แอปปัจจุบัน) + render ใหม่เมื่อ login / logout / token ถูกล้าง */
export function useSession(app = currentApp) {
  const [session, set] = useState(() => getSession(app));
  useEffect(() => {
    set(getSession(app));
    return onSessionChange((changed) => {
      if (changed === app) set(getSession(app));
    });
  }, [app]);
  return session;
}
