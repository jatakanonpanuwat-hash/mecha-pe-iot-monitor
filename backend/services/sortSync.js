// backend/services/sortSync.js — ดึงยอด Sort ของกะปัจจุบันจากต้นทาง (AS400) ตามรอบ แล้วเก็บไว้ใน RAM ให้ Dashboard อ่าน
//
// ทำไมเก็บใน RAM ไม่ลงตาราง: ต้นทางคืน "ยอดรวมทั้งกะ" ทุกรอบอยู่แล้ว — restart แล้วดึงใหม่รอบเดียวก็ได้ครบ
// (ถ้าต้องการกราฟย้อนหลังรายกะค่อยเพิ่มตาราง sort_counts ทีหลัง)
// Dashboard อ่านจาก cache นี้ ไม่ยิงไปต้นทางทุกครั้งที่มีคนเปิดหน้า — AS400 ไม่โดนโหลดตามจำนวนจอ และต้นทางล่มยังเห็นยอดล่าสุด
//
// ต้นทาง (env SORT_SOURCE):
//   mock  = ข้อมูลตัวอย่าง คำนวณจากเวลาในกะ (ค่าเริ่มต้นของโหมดไฟล์ — ใช้ดูหน้าตาระหว่างรอต่อ AS400)
//   as400 = ยังไม่ได้ทำ — รอข้อมูลจากทีม AS400 (library/file, คอลัมน์, วิธีเชื่อมต่อ) แล้วเขียนใน fetchFromAs400
//   off   = ไม่ดึง (ค่าเริ่มต้นของโหมด DB — กันข้อมูลตัวอย่างขึ้นจอจริง)
// ⚠️ ต้นทางต้องคืน [{ staff_code, qty, last_at }] เป็นยอดรวมของกะที่ส่งไป — Dashboard จับคู่กับที่นั่งด้วย staff_code
'use strict';

const crypto = require('crypto');
const { SORT_SOURCE } = require('../config/env');
const { getSetting, getIntSetting } = require('../db/settings');
const { listSeats } = require('../db/sortSeats');
const { currentShift } = require('./sort');

const SOURCE_LABEL = { mock: 'ข้อมูลตัวอย่าง', as400: 'AS400', off: 'ปิด' };

const state = {
  source: SORT_SOURCE,
  shiftKey: null,    // กะของยอดใน counts
  counts: [],        // [{ staff_code, qty, last_at }]
  lastRunAt: null,
  lastOkAt: null,
  error: null,
  running: false,
  timer: null,
};

async function shiftNow() {
  return currentShift(new Date(), await getSetting('SORT_SHIFT_DAY_START'), await getSetting('SORT_SHIFT_NIGHT_START'));
}

// ---------- ต้นทาง: ข้อมูลตัวอย่าง ----------
// ยอดเพิ่มตามเวลาที่ผ่านไปในกะ ด้วยความเร็วต่อคนที่คงที่ (จาก hash ของรหัส) — รีเฟรชแล้วตัวเลขไม่กระโดดไปมา
// บางคน (hash % 6 === 0) หยุด Sort มา 20-40 นาที ให้เห็นสถานะ "ไม่เคลื่อนไหว"
function fetchMock(shift, seats) {
  const now = Date.now();
  const start = new Date(shift.start).getTime();
  return seats.filter((s) => s.staff_code).map((s) => {
    const h = crypto.createHash('md5').update(s.staff_code).digest().readUInt32BE(0);
    const perMin = 0.6 + (h % 200) / 100;              // 0.6 - 2.6 ชิ้น/นาที
    const idleMs = h % 6 === 0 ? (20 + (h % 21)) * 60000 : 0;
    const lastAt = Math.max(start, now - idleMs - (h % 50) * 1000);
    return {
      staff_code: s.staff_code,
      qty: Math.floor(((lastAt - start) / 60000) * perMin),
      last_at: lastAt > start ? new Date(lastAt).toISOString() : null,
    };
  });
}

// ---------- ต้นทาง: AS400 ----------
// TODO รอข้อมูลจากทีม AS400: library/file ที่เก็บยอด, คอลัมน์ (รหัสพนักงาน / จำนวน / เวลา), วิธีเชื่อมต่อ (ODBC / API / ไฟล์ export)
// ต้องคืนยอดรวมของช่วง shift.start - shift.end ต่อรหัสพนักงาน · ค่าเชื่อมต่อ (host / user / password) ใส่ใน config/env.js เท่านั้น
async function fetchFromAs400() {
  throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ AS400');
}

async function runSortSync() {
  if (state.running || state.source === 'off') return;
  state.running = true;
  state.lastRunAt = new Date().toISOString();
  try {
    const shift = await shiftNow();
    const seats = await listSeats();
    const rows = state.source === 'mock' ? fetchMock(shift, seats) : await fetchFromAs400(shift);
    state.counts = rows;
    state.shiftKey = shift.key;
    state.lastOkAt = new Date().toISOString();
    state.error = null;
  } catch (err) {
    // เก็บยอดเดิมไว้ (ถ้ายังเป็นกะเดียวกัน) — จอยังเห็นตัวเลขล่าสุด พร้อมบอกว่าดึงไม่สำเร็จ
    state.error = err.message;
    console.error('[sort] ดึงยอด Sort ไม่สำเร็จ:', err.message);
  } finally {
    state.running = false;
  }
}

async function scheduleSortSync() {
  if (state.timer) clearTimeout(state.timer);
  if (state.source === 'off') return;
  const sec = await getIntSetting('SORT_SYNC_SEC', 15, 3600).catch(() => 60);
  state.timer = setTimeout(async () => {
    await runSortSync();
    scheduleSortSync();
  }, sec * 1000);
  state.timer.unref();
}

// ยอดของกะปัจจุบันสำหรับ Dashboard — ข้ามกะแล้วยังไม่ได้ดึงรอบใหม่ = ยอดเป็นศูนย์ (ไม่เอายอดกะก่อนมาโชว์) แล้วสั่งดึงทันที
async function boardCounts() {
  const shift = await shiftNow();
  if (state.source !== 'off' && state.shiftKey !== shift.key) runSortSync();
  return {
    shift,
    counts: state.shiftKey === shift.key ? state.counts : [],
    sync: {
      source: state.source,
      sourceLabel: SOURCE_LABEL[state.source] || state.source,
      lastOkAt: state.shiftKey === shift.key ? state.lastOkAt : null,
      error: state.error,
    },
  };
}

module.exports = { runSortSync, scheduleSortSync, boardCounts };
