// backend/routes/logs.js — ประวัติ (Log) + สถิติเหตุการณ์สำหรับหน้า Dashboard
// mount ที่ `${APP_BASE}/api` (หลาย prefix: /logs, /stats)
'use strict';

const express = require('express');
const { listLogs, replaceAllLogs, addLog, eventStats } = require('../db/logs');
const { requireAdmin } = require('../middleware/auth');
const { wrap } = require('../middleware/errorHandler');

const router = express.Router();

// ?limit= (1–1000, ค่าเริ่มต้น 200), ?device_id=
router.get('/logs', wrap(async (req, res) => {
  res.json(await listLogs({ limit: req.query.limit, deviceId: req.query.device_id || null }));
}));

// สถิติเหตุการณ์ online/offline รายวัน — นับตามวันเวลาไทย (?days= 1–90, ค่าเริ่มต้น 14)
router.get('/stats/events', wrap(async (req, res) => {
  const days = Math.min(Math.max(parseInt(req.query.days, 10) || 14, 1), 90);
  res.json(await eventStats(days));
}));

// นำเข้าประวัติทั้งชุด (สคริปต์ import-from-sheet.js) — แทนที่ทั้งหมด
router.post('/logs/import', requireAdmin, wrap(async (req, res) => {
  const rows = Array.isArray(req.body && req.body.logs) ? req.body.logs : [];
  const result = await replaceAllLogs(rows);
  await addLog({ action: 'imported', details: `นำเข้าประวัติ ${result.imported} รายการ (skipped ${result.skipped})` });
  res.json({ ok: true, ...result });
}));

module.exports = router;
