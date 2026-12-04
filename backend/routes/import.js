// backend/routes/import.js — นำเข้าจากไฟล์ Excel ที่อัปโหลดผ่านหน้าเว็บ (Settings → นำเข้าจาก Excel) + สถานะซิงก์อัตโนมัติ
// dry_run=1 คืนสรุปให้ยืนยันก่อน ยังไม่เขียนอะไร · mount ที่ `${APP_BASE}/api/import`
'use strict';

const express = require('express');
const fs = require('fs');
const path = require('path');
const { BACKEND_DIR } = require('../config/env');
const xlsx = require('../utils/xlsx');
const { uploadXlsxField } = require('../utils/uploads');
const { getSetting } = require('../db/settings');
const { listDevices } = require('../db/devices');
const { listMaps } = require('../db/maps');
const { xlsxSync, applyWorkbook, markSynced } = require('../services/xlsx-sync');
const { buildCameraTemplate } = require('../services/xlsx-template');
const { requireAdmin } = require('../middleware/auth');
const { AppError, wrap } = require('../middleware/errorHandler');

const router = express.Router();

router.post('/xlsx', requireAdmin, uploadXlsxField, wrap(async (req, res) => {
  // ไม่แนบไฟล์ + source=project → อ่านไฟล์ในโปรเจกต์ (backend/data/CCTV-MECHA-PART.xlsx หรือ XLSX_FILE)
  if (!req.file && req.body.source === 'project') {
    const p = xlsx.DEFAULT_XLSX;
    if (!fs.existsSync(p)) throw new AppError(`ไม่พบไฟล์ ${path.relative(BACKEND_DIR, p)} ในโปรเจกต์`, 404);
    req.file = { buffer: fs.readFileSync(p), originalname: path.basename(p) };
  }
  if (!req.file) throw new AppError('ต้องแนบไฟล์ .xlsx (field "file")', 400);
  const only = String(req.body.only || 'cameras').split(',').map((x) => x.trim());
  const dryRun = ['1', 'true'].includes(String(req.body.dry_run || '').toLowerCase());
  let wb;
  try {
    wb = xlsx.parseWorkbook(req.file.buffer, { cameras: only.includes('cameras') });
  } catch (err) {
    throw new AppError(`อ่านไฟล์ไม่ได้: ${err.message}`, 400);
  }
  const existingMaps = await listMaps();
  const mapIds = new Set(existingMaps.map((m) => m.map_id));
  const currentCameras = (await listDevices()).filter((d) => d.device_type === 'camera').length;
  const summary = {
    file: req.file.originalname,
    sheets: wb.sheets,
    warnings: wb.warnings,
    cameras: only.includes('cameras') ? { count: wb.devices.length, skipped: wb.skippedDevices, current: currentCameras } : null,
    maps: wb.mapRows.map((r) => ({ map_id: xlsx.str(r.map_id), map_name: xlsx.str(r.map_name) || xlsx.str(r.map_id), exists: mapIds.has(xlsx.str(r.map_id)) })),
  };
  if (dryRun) return res.json({ ok: true, dry_run: true, ...summary });
  if (only.includes('cameras') && wb.devices.length === 0) {
    throw new AppError('ไม่พบกล้องในแท็บ cctv — ยกเลิกเพื่อไม่ให้กล้องเดิมถูกลบหมด', 400);
  }

  if (xlsxSync.importing) throw new AppError('กำลังนำเข้าไฟล์อื่นอยู่ — รอสักครู่', 409);
  xlsxSync.importing = true;
  try {
    const result = await applyWorkbook(wb, { only, fileName: req.file.originalname });
    // นำเข้าไฟล์ในโปรเจกต์ครบ = ซิงก์แล้ว ไม่ต้องให้ตัวเฝ้าไฟล์นำเข้าซ้ำ
    if (req.body.source === 'project' && only.includes('cameras')) await markSynced(req.file.buffer);
    res.json({ ok: true, ...summary, result });
  } catch (err) {
    console.error('Import xlsx error:', err);
    throw new AppError(`นำเข้าล้มเหลว: ${err.message}`, 500);
  } finally {
    xlsxSync.importing = false;
  }
}));

// ดาวน์โหลดเทมเพลตกรอกข้อมูลกล้อง — data=1 ใส่กล้อง/แผนผังปัจจุบันไว้ด้วย (สิทธิ์เท่ากับ GET /devices)
router.get('/xlsx/template', wrap(async (req, res) => {
  const withData = ['1', 'true'].includes(String(req.query.data || '').toLowerCase());
  let buf;
  try {
    buf = await buildCameraTemplate({ withData });
  } catch (err) {
    console.error('Build xlsx template error:', err);
    throw new AppError(`สร้างเทมเพลตไม่ได้: ${err.message}`, 500);
  }
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  res.set({
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename="camera-${withData ? 'data' : 'template'}-${day}.xlsx"`,
    'Cache-Control': 'no-store',
  });
  res.send(buf);
}));

router.get('/xlsx/status', wrap(async (req, res) => {
  const file = xlsx.DEFAULT_XLSX;
  const st = fs.existsSync(file) ? fs.statSync(file) : null;
  res.json({
    enabled: (await getSetting('XLSX_AUTO_SYNC')) === 'TRUE',
    file: path.relative(BACKEND_DIR, file).split(path.sep).join('/'),
    exists: !!st,
    modified: st ? st.mtime.toISOString() : null,
    last_sync: xlsxSync.lastSync,
    last_result: xlsxSync.lastResult,
    last_error: xlsxSync.lastError,
    syncing: xlsxSync.importing,
  });
}));

module.exports = router;
