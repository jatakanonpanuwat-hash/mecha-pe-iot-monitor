// backend/db/sortSeats.js — ที่นั่งพนักงานบนแผนผัง (Dashboard การ Sort ของแอป Buff / Inspection)
//   ตาราง sort_seats · โหมดไฟล์ mem.sortSeats (store.json key sort_seats)
// ค่าที่เข้ามาต้องผ่าน services/sort.js cleanSeat มาแล้ว — ไฟล์นี้แค่อ่าน/เขียน
// ยอด Sort ไม่เก็บที่นี่: ดึงจาก AS400 เป็นยอดทั้งกะทุกรอบ เก็บใน RAM (services/sortSync.js)
// ⚠️ ทุกฟังก์ชันมี 2 ทาง (mem / SQL) แก้ทางหนึ่งต้องแก้อีกทางด้วย
'use strict';

const crypto = require('crypto');
const { USE_DB } = require('../config/env');
const { mem } = require('./memory');
const { query } = require('./pool');

// คอลัมน์ที่เขียนได้ (whitelist — ชื่อคอลัมน์ต่อเข้า SQL ตรง ๆ)
const SEAT_COLS = ['map_id', 'label', 'x_percent', 'y_percent', 'staff_code', 'staff_name', 'remark', 'updated_by'];

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
// mysql2 คืน DECIMAL เป็น string — ทำให้ทั้ง 2 โหมดหน้าตาเดียวกัน
const norm = (r) => r && ({ ...r, x_percent: num(r.x_percent), y_percent: num(r.y_percent) });

async function listSeats() {
  const rows = !USE_DB ? mem.sortSeats.map(norm) : (await query('SELECT * FROM sort_seats')).map(norm);
  return rows.sort((a, b) => String(a.label).localeCompare(String(b.label), 'th', { numeric: true }));
}

async function getSeat(id) {
  if (!USE_DB) return norm(mem.sortSeats.find((s) => s.id === id)) || null;
  const rows = await query('SELECT * FROM sort_seats WHERE id = ?', [id]);
  return norm(rows[0]) || null;
}

// หาที่นั่งที่ใช้ชื่อ / รหัสพนักงานนี้อยู่แล้ว (กันซ้ำ) — exceptId = ที่นั่งที่กำลังแก้
async function findConflict({ label, map_id, staff_code }, exceptId = null) {
  const seats = (await listSeats()).filter((s) => s.id !== exceptId);
  if (label && map_id) {
    const dup = seats.find((s) => s.map_id === map_id && String(s.label).toLowerCase() === String(label).toLowerCase());
    if (dup) return { field: 'label', seat: dup };
  }
  if (staff_code) {
    const dup = seats.find((s) => s.staff_code && s.staff_code.toLowerCase() === String(staff_code).toLowerCase());
    if (dup) return { field: 'staff_code', seat: dup };
  }
  return null;
}

async function createSeat(data) {
  const row = { id: crypto.randomUUID(), ...data };
  if (!USE_DB) {
    const now = new Date().toISOString();
    mem.sortSeats.push({ ...row, created_at: now, updated_at: now });
  } else {
    const keys = SEAT_COLS.filter((c) => row[c] !== undefined);
    await query(
      `INSERT INTO sort_seats (id, ${keys.join(', ')}) VALUES (?, ${keys.map(() => '?').join(', ')})`,
      [row.id, ...keys.map((k) => row[k])]
    );
  }
  return getSeat(row.id);
}

async function updateSeat(id, patch) {
  if (!USE_DB) {
    const s = mem.sortSeats.find((x) => x.id === id);
    if (s) Object.assign(s, patch, { updated_at: new Date().toISOString() });
  } else {
    const keys = SEAT_COLS.filter((c) => patch[c] !== undefined);
    if (keys.length) {
      await query(`UPDATE sort_seats SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...keys.map((k) => patch[k]), id]);
    }
  }
  return getSeat(id);
}

async function deleteSeat(id) {
  if (!USE_DB) {
    const i = mem.sortSeats.findIndex((s) => s.id === id);
    if (i !== -1) mem.sortSeats.splice(i, 1);
    return;
  }
  await query('DELETE FROM sort_seats WHERE id = ?', [id]);
}

module.exports = { listSeats, getSeat, findConflict, createSeat, updateSeat, deleteSeat };
