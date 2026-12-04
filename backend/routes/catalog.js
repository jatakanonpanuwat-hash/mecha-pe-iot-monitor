// backend/routes/catalog.js — รายการ ประเภท / สถานะ / โซน (หน้า Settings → จัดการรายการ)
// mount ที่ `${APP_BASE}/api/catalog`
'use strict';

const express = require('express');
const path = require('path');
const { CATALOG_KINDS, DEVICE_FIELD_OF, getCatalog, saveCatalogKind, validateCatalog } = require('../db/catalog');
const { listDevices } = require('../db/devices');
const { uploadIconField, saveUpload } = require('../utils/uploads');
const { requireAdmin } = require('../middleware/auth');
const { AppError, wrap } = require('../middleware/errorHandler');

const router = express.Router();

router.get('/', wrap(async (req, res) => {
  res.json(await getCatalog());
}));

// อัปโหลดไอคอน/โลโก้ (multipart field "image") → คืน { icon: "/api/uploads/icon-....png" }
// (ต้องอยู่ก่อน /:kind)
router.post('/icon', requireAdmin, uploadIconField, wrap(async (req, res) => {
  if (!req.file) throw new AppError('ต้องแนบไฟล์รูป (field "image")', 400);
  const { url } = saveUpload('icon', path.extname(req.file.originalname).toLowerCase(), req.file.buffer);
  res.status(201).json({ icon: url });
}));

// บันทึกทั้งรายการของ kind (types / statuses / zones) — body { items }
router.put('/:kind', requireAdmin, wrap(async (req, res) => {
  const kind = req.params.kind;
  if (!CATALOG_KINDS[kind]) throw new AppError('Not found', 404);
  const result = validateCatalog(kind, (req.body || {}).items);
  if (result.error) throw new AppError(result.error, 400);
  // ห้ามลบรายการที่อุปกรณ์ยังใช้อยู่
  const keep = new Set(result.items.map((i) => i.key));
  const field = DEVICE_FIELD_OF[kind];
  const inUse = {};
  for (const d of await listDevices()) {
    const v = d[field];
    if (v && !keep.has(v)) inUse[v] = (inUse[v] || 0) + 1;
  }
  const blocked = Object.entries(inUse);
  if (blocked.length) {
    const old = (await getCatalog())[kind];
    const names = blocked.map(([k, n]) => `${(old.find((i) => i.key === k) || { label: k }).label} (${n} เครื่อง)`);
    throw new AppError(`ลบไม่ได้ ยังมีอุปกรณ์ใช้อยู่: ${names.join(', ')}`, 409);
  }
  await saveCatalogKind(kind, result.items);
  res.json(await getCatalog());
}));

module.exports = router;
