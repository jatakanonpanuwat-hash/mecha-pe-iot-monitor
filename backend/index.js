// backend/index.js — bootstrap ของ backend: middleware → mount routes → error handler → เตรียมที่เก็บข้อมูล → listen
//                    → เริ่มตรวจอุปกรณ์อัตโนมัติ + ซิงก์ Excel
//
// ⚠️ Apache เสิร์ฟ frontend/build เอง และ reverse proxy `${APP_BASE}/api` มาที่นี่
//    ห้ามใส่ express.static ของหน้าเว็บ / React fallback route ในไฟล์นี้
//    (ที่ Express เสิร์ฟเองมีแค่ไฟล์ที่อัปโหลด ที่ `${APP_BASE}/api/uploads` เพราะเป็นข้อมูลของ API)
// เพิ่มกลุ่ม API ใหม่: สร้าง routes/<หมวด>.js แล้ว mount ด้านล่าง
'use strict';

const express = require('express');
const cors = require('cors');
const path = require('path');
const env = require('./config/env');
const { initMemoryStore } = require('./db/memory');
const { identify, requireApiLogin } = require('./middleware/auth');
const { errorHandler, notFoundApi } = require('./middleware/errorHandler');

const API = `${env.APP_BASE}/api`;
const app = express();

// หลัง Apache (เครื่องเดียวกัน): req.ip ต้องเป็น IP ของผู้เปิดเว็บ (X-Forwarded-For) — ใช้กับ rate limit login
// เชื่อ header เฉพาะเมื่อ request มาจาก loopback (Apache บนเครื่องนี้) — คนนอกส่ง X-Forwarded-For มาเองหลบ rate limit ไม่ได้
// (แถบล่างใช้ตรรกะเดียวกันใน services/network.js clientIp)
app.set('trust proxy', 'loopback');
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// ไฟล์ที่อัปโหลด (รูปแผนผัง / ไอคอน / คู่มือ) — URL ที่เก็บใน DB เป็น "/api/uploads/<ไฟล์>" (frontend ต่อ APP_BASE ให้)
// CSP sandbox: ไฟล์ที่อัปโหลด (รวม .svg ของไอคอน) ห้ามรันสคริปต์แม้เปิด URL ตรง ๆ
// ยกเว้น PDF ของคู่มือ (tutorial-*.pdf): Chrome ไม่ยอมแสดง PDF ในหน้าที่ติด sandbox — ตัวเปิด PDF ของเบราว์เซอร์ไม่รันสคริปต์ในไฟล์อยู่แล้ว
app.use(`${API}/uploads`, express.static(env.UPLOADS_DIR, {
  setHeaders: (res, filePath) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (/^tutorial-[0-9a-f-]+\.pdf$/i.test(path.basename(filePath))) return;
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  },
}));

// อ่านตัวตนจาก token / x-admin-secret ทุก request (ไม่บังคับ login) — ต้องอยู่หลัง express.json และก่อน routes
app.use(API, identify);
// ต้อง login ก่อนเรียก API ใด ๆ (ยกเว้น /auth/*, /health) — อยู่หลัง identify เพราะใช้ req.user
app.use(API, requireApiLogin);

app.use(`${API}/auth`, require('./routes/auth'));
app.use(`${API}/users`, require('./routes/users'));
app.use(`${API}/devices`, require('./routes/devices'));
app.use(`${API}/import`, require('./routes/import'));
app.use(`${API}/monitor`, require('./routes/monitor'));
app.use(`${API}/catalog`, require('./routes/catalog'));
app.use(`${API}/maps`, require('./routes/maps'));
app.use(`${API}/tutorials`, require('./routes/tutorials'));
app.use(`${API}/boards`, require('./routes/monitorBoards')); // เมนู Monitor: ห้อง / ตู้ / หมวดอื่น
app.use(`${API}/sort`, require('./routes/sort')); // แอป Buff / Inspection: Dashboard การ Sort
// ไฟล์ที่มีหลาย prefix: system (/health /network /admin), logs (/logs /stats), settings (/settings /telegram)
app.use(API, require('./routes/system'));
app.use(API, require('./routes/logs'));
app.use(API, require('./routes/settings'));

app.use(API, notFoundApi);
app.use(errorHandler);

async function start() {
  if (env.USE_DB) {
    await require('./db/schema').initSchema();
  } else {
    initMemoryStore();
  }
  await require('./services/auth').initSecret();
  if (!env.ADMIN_SECRET) console.log('[config] ไม่ได้ตั้ง ADMIN_SECRET — สคริปต์ seed / import ใช้ไม่ได้ (หน้าเว็บ login ตามปกติ)');

  app.listen(env.PORT, () => {
    console.log(`Monitoring Device backend listening on port ${env.PORT} — API ${API} (mode: ${env.USE_DB ? 'mariadb' : 'memory'})`);
  });

  const { runMonitorCycle, scheduleMonitor } = require('./services/monitor');
  runMonitorCycle().finally(scheduleMonitor);
  if (env.XLSX_WATCH) require('./services/xlsx-sync').startXlsxWatch();
  const { runSortSync, scheduleSortSync } = require('./services/sortSync');
  runSortSync().finally(scheduleSortSync);
}

start().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
