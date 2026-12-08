// backend/services/sort.js — กติกา pure ของ Dashboard การ Sort (แอป Buff / Inspection): กะทำงาน + ตรวจข้อมูลที่นั่ง
// ไม่แตะ DB — routes/sort.js และ services/sortSync.js เรียกใช้
'use strict';

const { AppError } = require('../middleware/errorHandler');

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const pad = (n) => String(n).padStart(2, '0');
const minutesOf = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

// ช่วงเวลาของกะที่ "now" อยู่ — ยอด Sort รีเซ็ตตามกะ
// กะเช้า = dayStart → nightStart · กะดึก = nightStart → dayStart วันถัดไป (ข้ามเที่ยงคืน)
// key ของกะใช้วันที่ที่กะเริ่ม: กะดึกตอนตี 2 ของวันที่ 8 = กะดึกของวันที่ 7 ("2026-12-07-N")
// ⚠️ ใช้เวลาท้องถิ่นของเครื่อง backend (ไทย +07:00) — เครื่อง server ต้องตั้งโซนเวลาถูก
function currentShift(now = new Date(), dayStart = '08:00', nightStart = '20:00') {
  if (!TIME_RE.test(dayStart)) dayStart = '08:00';
  if (!TIME_RE.test(nightStart)) nightStart = '20:00';
  const day = minutesOf(dayStart);
  const night = minutesOf(nightStart);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const at = (base, addDays, min) => {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + addDays, 0, 0, 0, 0);
    d.setMinutes(min);
    return d;
  };

  let code;
  let start;
  let end;
  if (nowMin >= day && nowMin < night) {
    code = 'D';
    start = at(now, 0, day);
    end = at(now, 0, night);
  } else {
    code = 'N';
    start = nowMin >= night ? at(now, 0, night) : at(now, -1, night);
    end = at(start, 1, day);
  }
  const date = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`;
  return {
    key: `${date}-${code}`,
    code,
    date,
    label: `${code === 'D' ? 'กะเช้า' : 'กะดึก'} ${pad(start.getDate())}/${pad(start.getMonth() + 1)}/${start.getFullYear()} ${code === 'D' ? dayStart : nightStart}-${code === 'D' ? nightStart : dayStart}`,
    start: start.toISOString(),
    end: end.toISOString(),
  };
}

// ตรวจเวลาเริ่มกะ (หน้า Settings) — ต้องเป็น HH:MM และกะเช้าเริ่มก่อนกะดึกในวันเดียวกัน
function checkShiftTimes(dayStart, nightStart) {
  if (!TIME_RE.test(dayStart) || !TIME_RE.test(nightStart)) throw new AppError('เวลาเริ่มกะต้องเป็นรูปแบบ HH:MM เช่น 08:00', 400);
  if (minutesOf(dayStart) >= minutesOf(nightStart)) throw new AppError('เวลาเริ่มกะเช้าต้องมาก่อนเวลาเริ่มกะดึก', 400);
}

const text = (v, max) => (v === undefined || v === null ? '' : String(v).trim().slice(0, max));
const pct = (v, label) => {
  const n = Number(v);
  if (v === '' || v === null || v === undefined || !Number.isFinite(n) || n < 0 || n > 100) {
    throw new AppError(`ตำแหน่ง ${label} ต้องเป็นตัวเลข 0-100`, 400);
  }
  return Math.round(n * 1000) / 1000;
};

// ข้อมูลที่นั่งจาก client → ค่าที่ลง DB ได้ (partial = แก้บางช่อง เช่นลากย้ายตำแหน่ง)
// staff_code = รหัสพนักงานที่ใช้จับคู่กับยอดจาก AS400 · ว่าง = ที่นั่งว่าง
// ⚠️ ห้ามตั้งชื่อช่องว่า employee_id / employee_name — middleware/auth.js identify เขียนทับ 2 ช่องนี้ด้วยชื่อคนที่ login (คนแก้)
function cleanSeat(body, { partial = false } = {}) {
  const b = body || {};
  const out = {};
  if (!partial || b.label !== undefined) {
    out.label = text(b.label, 50);
    if (!out.label) throw new AppError('กรุณาใส่ชื่อที่นั่ง', 400);
  }
  if (!partial || b.map_id !== undefined) {
    out.map_id = text(b.map_id, 100);
    if (!out.map_id) throw new AppError('กรุณาเลือกแผนผัง', 400);
  }
  if (!partial || b.x_percent !== undefined) out.x_percent = pct(b.x_percent, 'X');
  if (!partial || b.y_percent !== undefined) out.y_percent = pct(b.y_percent, 'Y');
  if (!partial || b.staff_code !== undefined) out.staff_code = text(b.staff_code, 30) || null;
  if (!partial || b.staff_name !== undefined) out.staff_name = text(b.staff_name, 100) || null;
  if (!partial || b.remark !== undefined) out.remark = text(b.remark, 200) || null;
  return out;
}

module.exports = { TIME_RE, currentShift, checkShiftTimes, cleanSeat };
