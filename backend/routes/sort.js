// backend/routes/sort.js — Dashboard การ Sort (แอป Buff / Inspection): ยอดกะปัจจุบัน + ที่นั่งพนักงานบนแผนผัง
// mount ที่ `${APP_BASE}/api/sort`
// สิทธิ์: อ่าน = ทุกคนที่ login (ประตูกลางใน index.js) · เพิ่ม / ย้าย / แก้ / ลบที่นั่ง = ADMIN
'use strict';

const express = require('express');
const seats = require('../db/sortSeats');
const { addLog } = require('../db/logs');
const { cleanSeat } = require('../services/sort');
const { boardCounts } = require('../services/sortSync');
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

// Log ใช้ช่อง device_id / device_name เดิม — หน้า Log เดิมแสดงได้เลย
const logSeat = (req, seat, details) => addLog({
  action: 'sort_seat', ...who(req), device_id: seat.id, device_name: `ที่นั่ง ${seat.label}`, details,
});

const seatText = (s) => (s.staff_code ? `${s.staff_code}${s.staff_name ? ` ${s.staff_name}` : ''}` : 'ว่าง');

// ทุกอย่างที่ Dashboard ต้องใช้ในครั้งเดียว: กะ, ที่นั่ง, ยอด, สถานะการดึงข้อมูล
router.get('/board', wrap(async (req, res) => {
  const { shift, counts, sync } = await boardCounts();
  res.json({ shift, seats: await seats.listSeats(), counts, sync });
}));

router.post('/seats', requireAdmin, wrap(async (req, res) => {
  const data = cleanSeat(req.body);
  await mustNotConflict(data, null);
  const seat = await seats.createSeat({ ...data, updated_by: req.user ? req.user.name : null });
  await logSeat(req, seat, `เพิ่มที่นั่ง (${seatText(seat)})`);
  res.status(201).json(seat);
}));

router.put('/seats/:id', requireAdmin, wrap(async (req, res) => {
  const old = await mustSeat(req.params.id);
  const patch = cleanSeat(req.body, { partial: true });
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
