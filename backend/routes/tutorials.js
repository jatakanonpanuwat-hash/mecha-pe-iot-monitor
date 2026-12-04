// backend/routes/tutorials.js — คู่มือการใช้งาน (เมนู Tutorial): ทุกคนดูได้, ADMIN อัปโหลด / แก้ชื่อ / เรียงลำดับ / ลบ
// mount ที่ `${APP_BASE}/api/tutorials`
'use strict';

const express = require('express');
const crypto = require('crypto');
const path = require('path');
const { uploadTutorialField, TUTORIAL_EXTS, TUTORIAL_MAX_MB, removeUpload } = require('../utils/uploads');
const { listTutorials, addTutorial, updateTutorial, removeTutorial, reorderTutorials } = require('../db/tutorials');
const { requireAdmin, actorName } = require('../middleware/auth');
const { AppError, wrap } = require('../middleware/errorHandler');

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);

const router = express.Router();

router.get('/', wrap(async (req, res) => {
  res.json(await listTutorials());
}));

// ชนิดไฟล์ / ขนาดที่รับ — ให้หน้าเว็บแสดงและตรวจก่อนอัปโหลด
router.get('/limits', (req, res) => {
  res.json({ exts: TUTORIAL_EXTS, max_mb: TUTORIAL_MAX_MB });
});

// อัปโหลด (multipart field "file" + title / description)
router.post('/', requireAdmin, uploadTutorialField, wrap(async (req, res) => {
  if (!req.file) throw new AppError('ต้องแนบไฟล์ (field "file")', 400);
  try {
    // multer อ่านชื่อไฟล์เป็น latin1 — แปลงกลับเป็น UTF-8 ให้ชื่อภาษาไทยถูก
    const original = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    const ext = path.extname(original).toLowerCase();
    const title = clean(req.body.title, 150) || path.basename(original, ext);
    const now = new Date().toISOString();
    const item = await addTutorial({
      id: crypto.randomUUID(),
      title,
      description: clean(req.body.description, 1000),
      file_url: `/api/uploads/${req.file.filename}`,
      file_name: original,
      ext: ext.slice(1),
      size: req.file.size,
      created_at: now,
      updated_at: now,
      created_by: actorName(req),
    });
    res.status(201).json(item);
  } catch (err) {
    removeUpload(`/api/uploads/${req.file.filename}`);
    console.error('Tutorial upload error:', err);
    throw new AppError('บันทึกคู่มือไม่สำเร็จ', 500);
  }
}));

// เรียงลำดับ { ids: [...] } — ต้องอยู่ก่อน /:id
router.put('/order', requireAdmin, wrap(async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : null;
  if (!ids) throw new AppError('ต้องส่ง ids เป็น array', 400);
  res.json(await reorderTutorials(ids));
}));

// แก้ชื่อ / คำอธิบาย
router.put('/:id', requireAdmin, wrap(async (req, res) => {
  const patch = {};
  if (req.body?.title !== undefined) {
    patch.title = clean(req.body.title, 150);
    if (!patch.title) throw new AppError('ต้องมีชื่อคู่มือ', 400);
  }
  if (req.body?.description !== undefined) patch.description = clean(req.body.description, 1000);
  const t = await updateTutorial(req.params.id, patch);
  if (!t) throw new AppError('ไม่พบคู่มือ', 404);
  res.json(t);
}));

router.delete('/:id', requireAdmin, wrap(async (req, res) => {
  const t = await removeTutorial(req.params.id);
  if (!t) throw new AppError('ไม่พบคู่มือ', 404);
  removeUpload(t.file_url);
  res.json({ ok: true });
}));

module.exports = router;
