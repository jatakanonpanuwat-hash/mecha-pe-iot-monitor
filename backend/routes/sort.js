// backend/routes/sort.js — Dashboard การ Sort (แอป Buff / Inspection): ยอดกะปัจจุบัน + ที่นั่งพนักงานบนแผนผัง
// mount ที่ `${APP_BASE}/api/sort`
// สิทธิ์: อ่าน = ทุกคนที่ login ของแอป Buff / Inspection (ประตูกลางใน index.js — token แอปอื่นเข้าไม่ได้)
//         เพิ่ม / ย้าย / แก้ / ลบที่นั่ง, แผนผัง, ค่าตั้ง = ADMIN ของแอปนี้
// ⚠️ ทุก API ของแอปนี้ต้องอยู่ใต้ /sort (services/apps.js appOfPath) — แผนผังและค่าตั้งจึงอยู่ที่นี่ ไม่ใช้ /maps /settings ของ Monitoring Device
'use strict';

const express = require('express');
const crypto = require('crypto');
const path = require('path');
const seats = require('../db/sortSeats');
const sortMaps = require('../db/sortMaps');
const { getSetting, setSetting } = require('../db/settings');
const { uploadImageField, saveUpload, removeUpload } = require('../utils/uploads');
const { addLog } = require('../db/logs');
const { cleanSeat, checkShiftTimes } = require('../services/sort');
const { boardCounts, scheduleSortSync, runSortSync } = require('../services/sortSync');
const { requireAdmin } = require('../middleware/auth');
const { AppError, wrap } = require('../middleware/errorHandler');

const router = express.Router();

const who = (req) => ({ employee_id: req.body && req.body.employee_id, employee_name: req.body && req.body.employee_name });

async function mustSeat(id) {
  const s = await seats.getSeat(id);
  if (!s) throw new AppError('ไม่พบที่นั่งนี้', 404);
  return s;
}

// ชื่อที่นั่งซ้ำในแผนผังเดียวกัน / พนักงานคนเดียวนั่ง 2 ที่ = ยอดไปขึ้นผิดที่
async function mustNotConflict(data, exceptId) {
  const c = await seats.findConflict(data, exceptId);
  if (!c) return;
  if (c.field === 'label') throw new AppError(`ชื่อที่นั่ง "${c.seat.label}" มีอยู่แล้วในแผนผังนี้`, 409);
  throw new AppError(`รหัสพนักงาน ${c.seat.staff_code} นั่งที่ "${c.seat.label}" อยู่แล้ว`, 409);
}

const APP = 'buff-inspection';
// Log ใช้ช่อง device_id / device_name เดิม · app = แอปนี้ (หน้า Log ของ Monitoring Device ไม่เห็น)
const logSeat = (req, seat, details) => addLog({
  app: APP, action: 'sort_seat', ...who(req), device_id: seat.id, device_name: `ที่นั่ง ${seat.label}`, details,
});
// ฟอร์ม multipart: identify ใส่ชื่อลง req.body ไม่ได้ (multer สร้าง body ใหม่) — ใช้ req.user ตรง ๆ
const actor = (req) => (req.user ? { employee_id: req.user.userid, employee_name: req.user.name } : { employee_name: 'admin-secret' });
const logMap = (req, map, details) => addLog({
  app: APP, action: 'sort_map', ...actor(req), device_id: map.map_id, device_name: `แผนผัง ${map.map_name}`, details,
});

async function mustMap(id) {
  const m = await sortMaps.getSortMap(id);
  if (!m) throw new AppError('ไม่พบแผนผังนี้', 404);
  return m;
}
const mapName = (v, fallback) => String(v ?? '').trim().slice(0, 100) || fallback;

const seatText = (s) => (s.staff_code ? `${s.staff_code}${s.staff_name ? ` ${s.staff_name}` : ''}` : 'ว่าง');

// ทุกอย่างที่ Dashboard ต้องใช้ในครั้งเดียว: กะ, ที่นั่ง, ยอด, สถานะการดึงข้อมูล
router.get('/board', wrap(async (req, res) => {
  const { shift, counts, sync } = await boardCounts();
  res.json({ shift, seats: await seats.listSeats(), counts, sync });
}));

// ---------- ค่าตั้ง (เวลากะ ฯลฯ) — เก็บในตาราง settings แต่อ่าน / แก้ผ่านเส้นนี้เท่านั้น ----------
// ⚠️ ค่าลับห้ามใส่ใน SORT_SETTINGS — ทุกคนที่ login แอปนี้อ่านได้
const SORT_SETTINGS = ['SORT_SHIFT_DAY_START', 'SORT_SHIFT_NIGHT_START', 'SORT_IDLE_MIN', 'SORT_SYNC_SEC'];
const INT_RANGE = { SORT_IDLE_MIN: [1, 240], SORT_SYNC_SEC: [15, 3600] };

router.get('/settings', wrap(async (req, res) => {
  const out = {};
  for (const k of SORT_SETTINGS) out[k] = await getSetting(k);
  res.json(out);
}));

router.put('/settings', requireAdmin, wrap(async (req, res) => {
  const b = req.body || {};
  // ตรวจทุกค่าก่อนบันทึกอะไรสักอย่าง — เวลากะผิด = Dashboard คิดกะผิดทั้งระบบ
  const shiftChanged = b.SORT_SHIFT_DAY_START !== undefined || b.SORT_SHIFT_NIGHT_START !== undefined;
  if (shiftChanged) {
    checkShiftTimes(
      String(b.SORT_SHIFT_DAY_START ?? await getSetting('SORT_SHIFT_DAY_START')),
      String(b.SORT_SHIFT_NIGHT_START ?? await getSetting('SORT_SHIFT_NIGHT_START'))
    );
  }
  for (const [k, [min, max]] of Object.entries(INT_RANGE)) {
    if (b[k] === undefined) continue;
    const n = Number(b[k]);
    if (!Number.isInteger(n) || n < min || n > max) throw new AppError(`ค่า ${k} ต้องเป็นจำนวนเต็ม ${min}-${max}`, 400);
  }
  for (const k of SORT_SETTINGS) if (b[k] !== undefined) await setSetting(k, String(b[k]));
  if (b.SORT_SYNC_SEC !== undefined) scheduleSortSync();
  if (shiftChanged) runSortSync(); // กะเปลี่ยนช่วง = ยอดต้องคิดใหม่ทันที
  res.json({ ok: true });
}));

// ---------- แผนผัง ----------
router.get('/maps', wrap(async (req, res) => {
  res.json(await sortMaps.listSortMaps());
}));

// อัปโหลดแผนผังใหม่ (multipart field "image" + map_name)
router.post('/maps', requireAdmin, uploadImageField, wrap(async (req, res) => {
  if (!req.file) throw new AppError('ต้องแนบไฟล์รูป (field "image")', 400);
  const { url } = saveUpload('sortmap', path.extname(req.file.originalname).toLowerCase(), req.file.buffer);
  const map = await sortMaps.createSortMap({
    map_id: crypto.randomUUID(),
    map_name: mapName(req.body && req.body.map_name, path.parse(req.file.originalname).name.slice(0, 100)),
    image_url: url,
    updated_by: actor(req).employee_name,
  });
  await logMap(req, map, 'เพิ่มแผนผัง');
  res.status(201).json(map);
}));

router.put('/maps/:id', requireAdmin, wrap(async (req, res) => {
  const old = await mustMap(req.params.id);
  const map = await sortMaps.updateSortMap(old.map_id, { map_name: mapName(req.body && req.body.map_name, old.map_name), updated_by: actor(req).employee_name });
  if (map.map_name !== old.map_name) await logMap(req, map, `เปลี่ยนชื่อแผนผัง ${old.map_name} -> ${map.map_name}`);
  res.json(map);
}));

// เปลี่ยนรูป — ที่นั่งอยู่ครบ (ตำแหน่งเป็น % ของรูป ถ้าสัดส่วนรูปใหม่ต่างจากเดิม หมุดจะเพี้ยน)
router.post('/maps/:id/image', requireAdmin, uploadImageField, wrap(async (req, res) => {
  if (!req.file) throw new AppError('ต้องแนบไฟล์รูป (field "image")', 400);
  const old = await mustMap(req.params.id);
  const { filename, url } = saveUpload('sortmap', path.extname(req.file.originalname).toLowerCase(), req.file.buffer);
  const map = await sortMaps.updateSortMap(old.map_id, { image_url: url, updated_by: actor(req).employee_name });
  removeUpload(old.image_url, filename);
  await logMap(req, map, 'เปลี่ยนรูปแผนผัง');
  res.json(map);
}));

// ลบได้เฉพาะแผนผังที่ไม่มีที่นั่งแล้ว — กันที่นั่งค้างโดยไม่มีแผนผังให้แสดง
router.delete('/maps/:id', requireAdmin, wrap(async (req, res) => {
  const map = await mustMap(req.params.id);
  const n = (await seats.listSeats()).filter((s) => s.map_id === map.map_id).length;
  if (n) throw new AppError(`แผนผัง ${map.map_name} ยังมีที่นั่ง ${n} ที่ — ลบที่นั่งก่อน`, 409);
  await sortMaps.deleteSortMap(map.map_id);
  removeUpload(map.image_url);
  await logMap(req, map, 'ลบแผนผัง');
  res.json({ ok: true });
}));

// ---------- ที่นั่ง ----------
router.post('/seats', requireAdmin, wrap(async (req, res) => {
  const data = cleanSeat(req.body);
  await mustMap(data.map_id);
  await mustNotConflict(data, null);
  const seat = await seats.createSeat({ ...data, updated_by: req.user ? req.user.name : null });
  await logSeat(req, seat, `เพิ่มที่นั่ง (${seatText(seat)})`);
  res.status(201).json(seat);
}));

router.put('/seats/:id', requireAdmin, wrap(async (req, res) => {
  const old = await mustSeat(req.params.id);
  const patch = cleanSeat(req.body, { partial: true });
  if (patch.map_id !== undefined) await mustMap(patch.map_id);
  await mustNotConflict({ ...old, ...patch }, old.id);
  const seat = await seats.updateSeat(old.id, { ...patch, updated_by: req.user ? req.user.name : null });
  // ลากย้ายอย่างเดียวไม่ลง Log — ลากทีละนิดหลายครั้งจะท่วมหน้า Log
  const moved = Object.keys(patch).every((k) => k === 'x_percent' || k === 'y_percent');
  if (!moved) {
    const changed = seatText(old) !== seatText(seat) ? ` ${seatText(old)} -> ${seatText(seat)}` : '';
    await logSeat(req, seat, `แก้ที่นั่ง${changed}`);
  }
  res.json(seat);
}));

router.delete('/seats/:id', requireAdmin, wrap(async (req, res) => {
  const seat = await mustSeat(req.params.id);
  await seats.deleteSeat(seat.id);
  await logSeat(req, seat, `ลบที่นั่ง (${seatText(seat)})`);
  res.json({ ok: true });
}));

module.exports = router;
