// backend/services/auth.js — hash รหัสผ่าน + เซ็น/ตรวจ JWT (ลอกจาก MECHA2_QC_GAUGE_SYSTEM)
//
// ⚠️ bcryptjs ไม่ใช่ bcrypt โดยตั้งใจ — bcrypt เป็น native module ต้อง compile ตอน npm install
//    และเครื่อง server ในเครือไม่มีเน็ตออก · hash เป็นรูป $2a$/$2b$ เหมือนกัน ใช้ร่วมกับ MECHA1 ได้
// ต่างจาก MECHA2: secret มาจาก initSecret() — โหมดไฟล์ (ไม่มี .env) สุ่มแล้วเก็บในค่าตั้ง JWT_SIGN_KEY
'use strict';

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { getSetting, setSetting } = require('../db/settings');

const SALT_ROUNDS = 10;
const MIN_PASSWORD = 6;

// ⚠️ ต้องตรงกับ ENUM ของ users.role ใน db/schema.js และ ROLES ใน frontend/src/utils/auth.js
//    ADMIN = ทุกอย่าง (ตั้งค่า แผนผัง นำเข้า ผู้ใช้) · USER = เพิ่ม/แก้/ลบ/ย้ายอุปกรณ์ · COMMON = login ได้แต่ดูอย่างเดียว
const ROLES = ['ADMIN', 'USER', 'COMMON'];
// role ที่แก้อุปกรณ์ได้ (requireEditor)
const EDITOR_ROLES = ['ADMIN', 'USER'];
// สมัครเองได้แค่นี้ — ADMIN สร้างด้วย `npm run user:add` หรือให้ ADMIN คนอื่นเลื่อนให้เท่านั้น
const SELF_REGISTER_ROLES = ['USER', 'COMMON'];

const hashPassword = (password) => bcrypt.hash(String(password), SALT_ROUNDS);

// คืน false ทุกกรณีที่ผิดรูป ไม่ throw — hash เพี้ยนต้องแปลว่า "login ไม่ผ่าน" ไม่ใช่ 500
const verifyPassword = async (password, hash) => {
  try {
    return await bcrypt.compare(String(password ?? ''), String(hash ?? ''));
  } catch {
    return false;
  }
};

// hash ทิ้งไว้ใช้ตอนไม่พบ user — ให้เวลาตอบเท่ากับเคสที่มี user จริง (จับเวลาเดา username ไม่ได้)
const DUMMY_HASH = bcrypt.hashSync('no-such-user', SALT_ROUNDS);

// รหัสบัตร: เก็บเป็น string ตามที่เครื่องอ่านส่งมา (ห้าม Number() — เลข 0 นำหน้าหาย) · ว่าง = null (ไม่ผูกบัตร)
const normalizeRfid = (v) => {
  const s = String(v ?? '').trim();
  return s || null;
};

// ข้อมูลที่ส่งให้หน้าเว็บ / ใส่ใน token — ไม่มี password และ**ไม่มี rfid** (รหัสบัตรใช้ login ได้ = ความลับ)
const publicUser = (u) => ({
  userid: u.userid,
  username: u.username,
  name: u.name,
  role: u.role,
  division: u.division ?? null,
  process: u.process ?? null,
});

// ---------- secret ----------
let secret = env.JWT_SECRET || null;

// เรียกครั้งเดียวตอน start (index.js) ก่อนรับ request
async function initSecret() {
  if (secret) return;
  let k = await getSetting('JWT_SIGN_KEY');
  if (!k) {
    k = crypto.randomBytes(32).toString('hex');
    await setSetting('JWT_SIGN_KEY', k);
  }
  console.warn('[auth] ไม่ได้ตั้ง JWT_SECRET — ใช้ค่าที่สุ่มเก็บไว้ใน store (โหมดไฟล์เท่านั้น)');
  secret = k;
}

// ⚠️ token ฝังแอปที่ login ไว้ (login แยกแอป) — token ของแอปหนึ่งใช้เรียก API ของอีกแอปไม่ได้ (middleware/auth.js)
//    token เก่าที่ไม่มี app = Monitoring Device (services/apps.js DEFAULT_APP)
const signToken = (user, app) => jwt.sign({ ...publicUser(user), app }, secret, { expiresIn: `${env.JWT_HOURS}h` });

// คืน payload เมื่อผ่าน · ลายเซ็นผิด / หมดอายุ / รูปเพี้ยน คืน null
const verifyToken = (token) => {
  if (typeof token !== 'string' || !token || !secret) return null;
  try {
    return jwt.verify(token, secret);
  } catch {
    return null;
  }
};

module.exports = {
  SALT_ROUNDS, MIN_PASSWORD, ROLES, EDITOR_ROLES, SELF_REGISTER_ROLES, DUMMY_HASH,
  hashPassword, verifyPassword, normalizeRfid, publicUser, initSecret, signToken, verifyToken,
};
