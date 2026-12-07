// frontend/src/utils/auth.js — session ของการ login (ลอกจาก MECHA2_QC_GAUGE_SYSTEM)
//
// ขอบเขต: ต้อง login ก่อนเข้าทุกหน้า (App.js กั้นด้วย RequireLogin) · COMMON ดูอย่างเดียว · USER แก้ไข · ADMIN ตั้งค่า
// token ถูกแนบไปกับทุก request ที่ผ่าน utils/api.js — backend ปฏิเสธทุก /api ที่ไม่มี token (ยกเว้น /auth, /health)
//
// ⚠️ อ่านและเขียน localStorage ห่อ try/catch ทั้งคู่ — โหมด private / นโยบายบล็อกคุกกี้ throw ได้
//    ต้องแปลว่า "ยังไม่ได้ login" ไม่ใช่หน้าขาว
import { useEffect, useState } from 'react';

const KEY = 'mecha-pe-iot:auth';
const listeners = new Set();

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
export const getSession = () => {
  let s;
  try {
    s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
  if (!s?.token) return null;
  const exp = expOf(s.token);
  if (typeof exp !== 'number' || exp * 1000 <= Date.now()) return null;
  return s;
};

export const getToken = () => getSession()?.token ?? null;
export const isAdmin = (s = getSession()) => s?.user?.role === 'ADMIN';
// ⚠️ ต้องตรงกับ EDITOR_ROLES ใน backend/services/auth.js — COMMON login ได้แต่ดูอย่างเดียว
export const canEdit = (s = getSession()) => s?.user?.role === 'ADMIN' || s?.user?.role === 'USER';
export const ROLE_LABEL = { ADMIN: 'Admin', USER: 'User', COMMON: 'Common' };

const notify = () => listeners.forEach((fn) => fn(getSession()));

export const setSession = (session) => {
  endReason = '';
  try { localStorage.setItem(KEY, JSON.stringify(session)); } catch { /* จำไม่ได้ก็ต้อง login ใหม่ */ }
  notify();
};

// เหตุผลที่ session หลุด (เช่น token หมดอายุ) — หน้า login อ่านไปโชว์ด้วย getEndReason() · ล้างเมื่อ login ใหม่
// logout ด้วยปุ่มไม่ใส่ reason = ไม่ต้องเตือนอะไร
// (ไม่ทำแบบอ่านแล้วลบ — StrictMode เรียก initializer ของ useState 2 รอบ รอบหลังจะได้ค่าว่าง)
let endReason = '';

export const clearSession = (reason = '') => {
  endReason = reason;
  try { localStorage.removeItem(KEY); } catch { /* ไม่มีอะไรให้ลบ */ }
  notify();
};

export const getEndReason = () => endReason;

export const onSessionChange = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** session ปัจจุบัน + render ใหม่เมื่อ login / logout / token ถูกล้าง */
export function useSession() {
  const [session, set] = useState(getSession);
  useEffect(() => onSessionChange(set), []);
  return session;
}
