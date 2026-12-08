// backend/config/env.js — ที่เดียวที่อ่าน process.env (ดูตัวอย่างค่าที่ backend/.env.example)
//
// 2 โหมดเก็บข้อมูล:
//   - มี DB_USER + DB_NAME = MariaDB (db/pool.js)
//   - ไม่มี = เก็บใน RAM + ไฟล์ STORE_FILE (db/memory.js) — รันได้ทันทีโดยไม่ต้องมี .env
// ค่าที่ขาดไม่ได้ให้ fail fast ตั้งแต่ตอน start ไม่ใช่รอให้ request แรกพัง
'use strict';

require('dotenv').config();
const path = require('path');

// โฟลเดอร์ backend/ — ทุก path อ้างจากที่นี่ ไม่ขึ้นกับ working directory
const BACKEND_DIR = path.resolve(__dirname, '..');

const USE_DB = !!(process.env.DB_USER && process.env.DB_NAME);

// โหมด DB: JWT_SECRET ห้ามมีค่า default ที่เดาได้ (บทเรียน H4 ของ MECHA1_DAILY_RECORD)
// โหมดไฟล์: ไม่ตั้ง = สุ่มแล้วเก็บในค่าตั้ง JWT_SIGN_KEY ของ store.json (services/auth.js initSecret)
const REQUIRED = USE_DB ? ['DB_USER', 'DB_NAME', 'JWT_SECRET'] : [];
const missing = REQUIRED.filter((key) => !process.env[key]);
if (missing.length > 0) {
  console.error(`[env] ขาดค่าใน backend/.env : ${missing.join(', ')}`);
  console.error('[env] ดูเทมเพลตได้ที่ backend/.env.example');
  process.exit(1);
}

const env = {
  BACKEND_DIR,
  PORT: parseInt(process.env.PORT, 10) || 5000,

  // prefix ที่แอปถูก mount ไว้หลัง Apache reverse proxy — API อยู่ที่ `${APP_BASE}/api`
  // ⚠️ ต้องตรงกับ APP_BASE ใน frontend/src/utils/config.js, homepage ใน frontend/package.json และ config Apache
  APP_BASE: (process.env.APP_BASE || '/MECHA-PE-IOT-MONITOR').replace(/\/+$/, ''),

  // รหัสสำหรับสคริปต์ (seed / import): header x-admin-secret ที่ตรงค่านี้ = สิทธิ์ ADMIN
  // ไม่ตั้ง = ปิดทางนี้ (สคริปต์ใช้ไม่ได้ แต่หน้าเว็บ login ตามปกติ)
  ADMIN_SECRET: process.env.ADMIN_SECRET || '',

  USE_DB,
  DB_HOST: process.env.DB_HOST || 'localhost',
  DB_PORT: parseInt(process.env.DB_PORT, 10) || 3306,
  DB_USER: process.env.DB_USER,
  // DB_PASS = ชื่อเดิมก่อนย้ายโครง — .env เก่าบนเครื่อง server ยังใช้ได้
  DB_PASSWORD: process.env.DB_PASSWORD || process.env.DB_PASS || '',
  DB_NAME: process.env.DB_NAME,
  DB_POOL_MAX: parseInt(process.env.DB_POOL_MAX, 10) || 10,

  // ลายเซ็น JWT — เปลี่ยนค่านี้ = ทุกคนต้อง login ใหม่
  JWT_SECRET: process.env.JWT_SECRET || '',
  // อายุ token (ชั่วโมง) — 12 = หนึ่งกะ
  JWT_HOURS: Number(process.env.JWT_HOURS) > 0 ? Number(process.env.JWT_HOURS) : 12,
  // division ที่ใส่ให้ user ที่สมัครเองผ่านหน้า Register / npm run user:add
  DIVISION: process.env.DIVISION || 'mecha-pe',

  // STORE_FILE=off = ไม่บันทึกลงไฟล์ (ข้อมูลหายเมื่อ restart)
  STORE_FILE: process.env.STORE_FILE === 'off'
    ? null
    : path.resolve(BACKEND_DIR, process.env.STORE_FILE || path.join('data', 'store.json')),

  // ไฟล์ที่อัปโหลด (รูปแผนผัง / ไอคอน / คู่มือ) — เสิร์ฟที่ `${APP_BASE}/api/uploads`
  UPLOADS_DIR: path.join(BACKEND_DIR, 'uploads'),

  // ไฟล์ Excel ประจำโปรเจกต์ (ซิงก์อัตโนมัติ / ปุ่ม "ใช้ไฟล์ในโปรเจกต์") — XLSX_WATCH=off ปิดการเฝ้าไฟล์
  XLSX_FILE: path.resolve(BACKEND_DIR, process.env.XLSX_FILE || 'data/CCTV-MECHA-PART.xlsx'),
  XLSX_WATCH: process.env.XLSX_WATCH !== 'off',

  // ต้นทางยอด Sort ของ Dashboard Buff / Inspection (services/sortSync.js): mock | as400 | off
  // ไม่ตั้ง: โหมดไฟล์ = mock (ดูหน้าตาตอนพัฒนา) · โหมด DB = off (กันข้อมูลตัวอย่างขึ้นจอจริง)
  SORT_SOURCE: ['mock', 'as400', 'off'].includes(process.env.SORT_SOURCE)
    ? process.env.SORT_SOURCE
    : (USE_DB ? 'off' : 'mock'),
};

module.exports = env;
