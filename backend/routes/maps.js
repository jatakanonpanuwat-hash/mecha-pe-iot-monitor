// backend/routes/maps.js — แผนผัง: รายการ / อัปโหลด / แก้ชื่อ-ชั้น / เปลี่ยนรูป / ลบ / นำเข้าทั้งชุด
// mount ที่ `${APP_BASE}/api/maps`
'use strict';

const express = require('express');
const crypto = require('crypto');
const path = require('path');
const { listMaps, getMap, saveMap, deleteMapRow, replaceAllMaps } = require('../db/maps');
const { addLog } = require('../db/logs');
const { uploadImageField, saveUpload, removeUpload } = require('../utils/uploads');
const { requireAdmin } = require('../middleware/auth');
const { AppError, wrap } = require('../middleware/errorHandler');

const router = express.Router();

router.get('/', wrap(async (req, res) => {
  res.json(await listMaps());
}));

// นำเข้าแผนผังทั้งชุด (สคริปต์ import-from-sheet.js) — แทนที่ทั้งหมด (ต้องอยู่ก่อน /:id)
router.post('/import', requireAdmin, wrap(async (req, res) => {
  const rows = Array.isArray(req.body && req.body.maps) ? req.body.maps : [];
  const result = await replaceAllMaps(rows);
  await addLog({ action: 'imported', details: `นำเข้าแผนผัง ${result.imported} รายการ (skipped ${result.skipped})` });
  res.json({ ok: true, ...result });
}));

// อัปโหลดรูปแผนผัง (multipart field "image" + ฟิลด์ map_name / map_id / floor)
router.post('/', requireAdmin, uploadImageField, wrap(async (req, res) => {
  if (!req.file) throw new AppError('ต้องแนบไฟล์รูป (field "image")', 400);
  const { url } = saveUpload('map', path.extname(req.file.originalname).toLowerCase(), req.file.buffer);
  const map = await saveMap({
    map_id: (req.body.map_id || crypto.randomUUID()).toString().trim(),
    map_name: (req.body.map_name || req.file.originalname).toString().trim(),
    image_url: url,
    floor: (req.body.floor || '').toString().trim().slice(0, 50) || null,
  });
  res.status(201).json(map);
}));

// แก้ไขแผนผัง (ชื่อ / ชั้น)
router.put('/:id', requireAdmin, wrap(async (req, res) => {
  const existing = await getMap(req.params.id);
  if (!existing) throw new AppError('Not found', 404);
  const body = req.body || {};
  const map = await saveMap({
    map_id: existing.map_id,
    map_name: String(body.map_name || existing.map_name).trim(),
    image_url: existing.image_url,
    floor: body.floor === undefined ? (existing.floor ?? null) : (String(body.floor).trim().slice(0, 50) || null),
  });
  res.json(map);
}));

router.delete('/:id', requireAdmin, wrap(async (req, res) => {
  await deleteMapRow(req.params.id);
  res.json({ ok: true });
}));

// เปลี่ยนรูปแผนผังเดิม (multipart field "image") — map_id/ชื่อ/ชั้นคงเดิม อุปกรณ์และตำแหน่งอยู่ครบ
router.post('/:id/image', requireAdmin, uploadImageField, wrap(async (req, res) => {
  if (!req.file) throw new AppError('ต้องแนบไฟล์รูป (field "image")', 400);
  const existing = await getMap(req.params.id);
  if (!existing) throw new AppError('Not found', 404);
  const { filename, url } = saveUpload('map', path.extname(req.file.originalname).toLowerCase(), req.file.buffer);
  // จำ URL เก่าก่อน saveMap (โหมด memory แก้ object เดิมในที่)
  const oldUrl = existing.image_url;
  const map = await saveMap({
    map_id: existing.map_id,
    map_name: existing.map_name,
    image_url: url,
    floor: existing.floor ?? null,
  });
  // ลบรูปเก่าที่อยู่ใน uploads ของเรา (ไม่แตะ URL ภายนอก)
  removeUpload(oldUrl, filename);
  res.json(map);
}));

module.exports = router;
