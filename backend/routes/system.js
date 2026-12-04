// backend/routes/system.js — สถานะระบบ: health check, เครือข่ายของเครื่อง server, ตรวจรหัสผู้ดูแล
// mount ที่ `${APP_BASE}/api` (หลาย prefix ในไฟล์เดียว: /health, /network, /admin)
'use strict';

const express = require('express');
const env = require('../config/env');
const { ping } = require('../db/pool');
const { networkInfo } = require('../services/network');
const { requireAdmin } = require('../middleware/auth');
const { AppError, wrap } = require('../middleware/errorHandler');

const router = express.Router();

router.get('/health', wrap(async (req, res) => {
  const dbError = env.USE_DB ? await ping() : null;
  if (dbError) return res.status(500).json({ ok: false, db: false, appBase: env.APP_BASE });
  res.json({ ok: true, db: env.USE_DB, mode: env.USE_DB ? 'mariadb' : 'memory', appBase: env.APP_BASE });
}));

// สถานะเครือข่ายของเครื่อง server + IP ของผู้เปิดเว็บ (แถบล่างของหน้าเว็บ)
router.get('/network', wrap(async (req, res) => {
  try {
    res.json(await networkInfo(req));
  } catch (err) {
    throw new AppError(`อ่านสถานะเครือข่ายไม่ได้: ${err.message}`, 500);
  }
}));

// สคริปต์ใช้ตรวจว่า x-admin-secret ถูก (หรือ token เป็น ADMIN)
router.get('/admin/check', requireAdmin, (req, res) => {
  res.json({ ok: true });
});

module.exports = router;
