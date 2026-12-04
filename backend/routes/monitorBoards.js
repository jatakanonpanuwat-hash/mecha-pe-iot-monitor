// backend/routes/monitorBoards.js — เมนู Monitor (ห้อง / ตู้ / หมวดอื่น): หมวด, สิ่งที่เฝ้า (spot), ของข้างใน (item)
// mount ที่ `${APP_BASE}/api/boards` (คนละเรื่องกับ /monitor ที่เป็นวงตรวจ ping ของอุปกรณ์)
// สิทธิ์: อ่าน = ทุกคน · แก้ spot / item = ADMIN | USER · แก้หมวด = ADMIN
'use strict';

const express = require('express');
const boards = require('../db/monitorBoards');
const { addLog } = require('../db/logs');
const { cleanCategory, cleanSpot, cleanItem } = require('../services/boards');
const { requireEditor, requireAdmin } = require('../middleware/auth');
const { AppError, wrap } = require('../middleware/errorHandler');

const router = express.Router();

const who = (req) => ({ employee_id: req.body && req.body.employee_id, employee_name: req.body && req.body.employee_name });

async function mustCategory(id) {
  const c = await boards.getCategory(id);
  if (!c) throw new AppError('ไม่พบหมวดนี้', 404);
  return c;
}
async function mustSpot(id) {
  const s = await boards.getSpot(id);
  if (!s) throw new AppError('ไม่พบรายการนี้', 404);
  return s;
}

// Log ใช้ช่อง device_id / device_name เดิม (เก็บ id / "หมวด: ชื่อ" ของ spot) — หน้า Log เดิมแสดงได้เลย
// ชื่อขึ้นต้นด้วยชื่อหมวดอยู่แล้ว ("ห้อง Press") ไม่ต้องเติมซ้ำเป็น "ห้อง: ห้อง Press"
async function logSpot(req, action, category, spot, details, extra = {}) {
  const name = String(spot.name).startsWith(category.name) ? spot.name : `${category.name}: ${spot.name}`;
  await addLog({
    action, ...who(req), device_id: spot.id, device_name: name,
    zone: spot.zone || null, details, ...extra,
  });
}

// ---------- หมวด ----------

// ?all=1 = รวมหมวดที่ปิดไว้ (หน้า Settings)
router.get('/categories', wrap(async (req, res) => {
  await boards.ensureDefaults();
  res.json(await boards.listCategories({ all: req.query.all === '1' }));
}));

router.post('/categories', requireAdmin, wrap(async (req, res) => {
  const cat = await boards.createCategory(cleanCategory(req.body));
  await addLog({ action: 'board_category', ...who(req), details: `เพิ่มหมวด Monitor "${cat.name}"` });
  res.status(201).json(cat);
}));

router.put('/categories/:id', requireAdmin, wrap(async (req, res) => {
  const old = await mustCategory(req.params.id);
  const patch = cleanCategory(req.body, { partial: true });
  const cat = await boards.updateCategory(old.id, patch);
  await addLog({ action: 'board_category', ...who(req), details: `แก้หมวด Monitor "${cat.name}"` });
  res.json(cat);
}));

// ลบได้เฉพาะหมวดว่าง — กันข้อมูลห้อง/ตู้หายทั้งชุดเพราะกดพลาด (ปิดหมวดแทนได้)
router.delete('/categories/:id', requireAdmin, wrap(async (req, res) => {
  const cat = await mustCategory(req.params.id);
  const n = await boards.countSpots(cat.id);
  if (n > 0) throw new AppError(`หมวดนี้ยังมี ${n} รายการ — ลบรายการก่อน หรือปิดหมวดแทน`, 409);
  await boards.deleteCategory(cat.id);
  await addLog({ action: 'board_category', ...who(req), details: `ลบหมวด Monitor "${cat.name}"` });
  res.json({ ok: true });
}));

// ---------- สิ่งที่เฝ้า (spot) ----------

router.get('/spots', wrap(async (req, res) => {
  res.json(await boards.listSpots({ categoryId: req.query.category ? String(req.query.category) : null }));
}));

// ค้นของทุกตู้ (ต้องอยู่ก่อน /spots/:id ไม่ชนกันอยู่แล้ว แต่วางไว้กลุ่มอ่านด้วยกัน)
router.get('/items/search', wrap(async (req, res) => {
  res.json(await boards.searchItems(req.query.q));
}));

router.get('/spots/:id', wrap(async (req, res) => {
  const spot = await mustSpot(req.params.id);
  res.json({ ...spot, items: await boards.listItems(spot.id) });
}));

router.post('/spots', requireEditor, wrap(async (req, res) => {
  const category = await mustCategory(String((req.body && req.body.category_id) || ''));
  const spot = await boards.createSpot({ category_id: category.id, ...cleanSpot(req.body, category) });
  await logSpot(req, 'board_added', category, spot, 'เพิ่มรายการ');
  res.status(201).json(spot);
}));

router.put('/spots/:id', requireEditor, wrap(async (req, res) => {
  const old = await mustSpot(req.params.id);
  const category = await mustCategory(old.category_id);
  const patch = cleanSpot(req.body, category, old);
  // เก็บเฉพาะค่าที่เปลี่ยนลง Log (สถานะ / งาน เป็นเรื่องที่คนอยากย้อนดูที่สุด)
  const changed = Object.keys(patch).filter((k) => k !== 'updated_by' && JSON.stringify(patch[k]) !== JSON.stringify(old[k] ?? null));
  const spot = await boards.updateSpot(old.id, patch);
  if (changed.length > 0) {
    const label = (k) => (category.states.find((s) => s.key === k) || {}).label || k || '-';
    const parts = [];
    if (changed.includes('state')) parts.push(`สถานะ ${label(old.state)} → ${label(spot.state)}`);
    if (changed.includes('current_job')) parts.push(`งาน ${old.current_job || '-'} → ${spot.current_job || '-'}`);
    await logSpot(req, 'board_updated', category, spot, parts.join(' · ') || `แก้ ${changed.join(', ')}`, {
      old_values: Object.fromEntries(changed.map((k) => [k, old[k] ?? null])),
      new_values: Object.fromEntries(changed.map((k) => [k, spot[k] ?? null])),
    });
  }
  res.json(spot);
}));

router.delete('/spots/:id', requireEditor, wrap(async (req, res) => {
  const spot = await mustSpot(req.params.id);
  const category = (await boards.getCategory(spot.category_id)) || { name: '?' };
  await boards.deleteSpot(spot.id);
  await logSpot(req, 'board_deleted', category, spot, 'ลบรายการ (รวมของข้างใน)');
  res.json({ ok: true });
}));

// ---------- ของข้างใน (item) ----------

router.post('/spots/:id/items', requireEditor, wrap(async (req, res) => {
  const spot = await mustSpot(req.params.id);
  const category = await mustCategory(spot.category_id);
  const item = await boards.createItem({ spot_id: spot.id, ...cleanItem(req.body) });
  await logSpot(req, 'board_item', category, spot, `เพิ่มของ "${item.name}"${item.qty !== null ? ` ${item.qty} ${item.unit || ''}` : ''}`);
  res.status(201).json(item);
}));

router.put('/items/:id', requireEditor, wrap(async (req, res) => {
  const old = await boards.getItem(req.params.id);
  if (!old) throw new AppError('ไม่พบของรายการนี้', 404);
  const spot = await mustSpot(old.spot_id);
  const category = await mustCategory(spot.category_id);
  const item = await boards.updateItem(old.id, cleanItem(req.body, { partial: true }));
  const qtyNote = old.qty !== item.qty ? ` จำนวน ${old.qty ?? '-'} → ${item.qty ?? '-'}` : '';
  await logSpot(req, 'board_item', category, spot, `แก้ของ "${item.name}"${qtyNote}`);
  res.json(item);
}));

router.delete('/items/:id', requireEditor, wrap(async (req, res) => {
  const item = await boards.getItem(req.params.id);
  if (!item) throw new AppError('ไม่พบของรายการนี้', 404);
  const spot = await mustSpot(item.spot_id);
  const category = await mustCategory(spot.category_id);
  await boards.deleteItem(item.id);
  await logSpot(req, 'board_item', category, spot, `ลบของ "${item.name}"`);
  res.json({ ok: true });
}));

module.exports = router;
