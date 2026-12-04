// backend/services/boards.js — กติกาของเมนู Monitor (ห้อง / ตู้ / หมวดอื่น): ค่าตั้งต้น + ล้าง/ตรวจข้อมูลจาก request (pure ไม่แตะ DB)
//
// โครง: หมวด (category) → สิ่งที่เฝ้า (spot เช่น ห้อง A, ตู้ 3) → แถวลูก (item เช่น ของในตู้)
//   kind = job       : spot มี "งานปัจจุบัน" + สถานะเดิน/หยุด
//          inventory : spot มีรายการของข้างใน (items)
//          custom    : ช่องข้อมูลอย่างเดียว
// ⚠️ ไม่เชื่อ body: ทุกค่าผ่านฟังก์ชันในไฟล์นี้ก่อนลง db/monitorBoards.js
'use strict';

const { AppError } = require('../middleware/errorHandler');

const KINDS = ['job', 'inventory', 'custom'];
const FIELD_TYPES = ['text', 'number', 'date', 'select'];
const SOURCES = ['manual', 'ipbass']; // ipbass = เตรียมไว้ ยังไม่ดึงจริง (ต้องรู้ family + การจับคู่ + token ก่อน)
const COLORS = ['green', 'blue', 'amber', 'red', 'gray', 'purple'];
const KEY_RE = /^[a-z][a-z0-9_]{0,29}$/;

// หมวดตั้งต้น — สร้างครั้งแรกครั้งเดียว (db/monitorBoards.js ensureDefaults) ADMIN แก้/ลบได้ทีหลัง
const DEFAULT_CATEGORIES = [
  {
    name: 'ห้อง', icon: 'door-open', kind: 'job', source: 'manual', sort: 1,
    fields: [
      { key: 'line', label: 'Line / Process', type: 'text' },
      { key: 'owner', label: 'ผู้รับผิดชอบ', type: 'text' },
      { key: 'job_start', label: 'เริ่มงาน', type: 'date' },
    ],
    states: [
      { key: 'running', label: 'เดินงาน', color: 'green' },
      { key: 'setup', label: 'เตรียมงาน', color: 'blue' },
      { key: 'idle', label: 'ว่าง', color: 'gray' },
      { key: 'stopped', label: 'หยุด / มีปัญหา', color: 'red' },
    ],
  },
  {
    name: 'ตู้', icon: 'archive', kind: 'inventory', source: 'manual', sort: 2,
    fields: [
      { key: 'owner', label: 'ผู้ดูแล', type: 'text' },
      { key: 'place', label: 'ที่ตั้ง', type: 'text' },
    ],
    states: [
      { key: 'normal', label: 'ปกติ', color: 'green' },
      { key: 'check', label: 'ต้องตรวจ', color: 'amber' },
      { key: 'locked', label: 'ล็อก / ห้ามใช้', color: 'red' },
    ],
  },
];

const str = (v, max) => (v === undefined || v === null ? '' : String(v).trim().slice(0, max));
const strOrNull = (v, max) => str(v, max) || null;
const numOrNull = (v) => {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};
const pct = (v) => {
  const n = numOrNull(v);
  return n === null ? null : Math.min(Math.max(n, 0), 100);
};

// รายการ { key, label, ... } — key ซ้ำ / ผิดรูป ตัดทิ้ง
function cleanKeyed(list, max, extra) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of list.slice(0, max)) {
    if (!raw || typeof raw !== 'object') continue;
    const key = str(raw.key, 30).toLowerCase();
    const label = str(raw.label, 60);
    if (!KEY_RE.test(key) || !label || seen.has(key)) continue;
    seen.add(key);
    out.push({ key, label, ...extra(raw) });
  }
  return out;
}

const cleanFields = (list) => cleanKeyed(list, 20, (r) => {
  const type = FIELD_TYPES.includes(r.type) ? r.type : 'text';
  const f = { type };
  if (type === 'select') {
    f.options = (Array.isArray(r.options) ? r.options : String(r.options || '').split(','))
      .map((o) => str(o, 60)).filter(Boolean).slice(0, 30);
  }
  return f;
});

const cleanStates = (list) => cleanKeyed(list, 12, (r) => ({ color: COLORS.includes(r.color) ? r.color : 'gray' }));

// partial = PUT (ไม่ส่ง key = ไม่แตะ)
function cleanCategory(body, { partial = false } = {}) {
  const b = body || {};
  const out = {};
  if (!partial || b.name !== undefined) {
    out.name = str(b.name, 100);
    if (!out.name) throw new AppError('กรุณาใส่ชื่อหมวด', 400);
  }
  if (!partial || b.icon !== undefined) out.icon = str(b.icon, 40) || 'box';
  if (!partial || b.kind !== undefined) {
    if (!KINDS.includes(b.kind)) throw new AppError('ชนิดหมวดต้องเป็น job / inventory / custom', 400);
    out.kind = b.kind;
  }
  if (!partial || b.source !== undefined) out.source = SOURCES.includes(b.source) ? b.source : 'manual';
  if (!partial || b.sort !== undefined) out.sort = Math.trunc(numOrNull(b.sort) || 0);
  if (!partial || b.is_active !== undefined) out.is_active = b.is_active === undefined ? 1 : (b.is_active ? 1 : 0);
  if (!partial || b.fields !== undefined) out.fields = cleanFields(b.fields);
  if (!partial || b.states !== undefined) {
    out.states = cleanStates(b.states);
    if (out.states.length === 0) throw new AppError('ต้องมีสถานะอย่างน้อย 1 แบบ', 400);
  }
  return out;
}

// ค่าใน data รับเฉพาะ key ที่หมวดประกาศไว้ — กันยัดข้อมูลแปลก ๆ ลง DB
function cleanData(data, fields) {
  const src = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  const out = {};
  for (const f of fields || []) {
    if (src[f.key] === undefined) continue;
    let v = src[f.key];
    if (f.type === 'number') v = numOrNull(v);
    else if (f.type === 'date') v = /^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 16) : null;
    else if (f.type === 'select') v = (f.options || []).includes(String(v)) ? String(v) : null;
    else v = strOrNull(v, 500);
    if (v !== null) out[f.key] = v;
  }
  return out;
}

// category = หมวดของ spot (ตรวจ state / data ตามหมวด) · existing = spot เดิม (PUT)
function cleanSpot(body, category, existing = null) {
  const b = body || {};
  const has = (k) => !existing || b[k] !== undefined;
  const out = {};
  if (has('name')) {
    out.name = str(b.name, 200);
    if (!out.name) throw new AppError('กรุณาใส่ชื่อ', 400);
  }
  if (has('state')) {
    const keys = (category.states || []).map((s) => s.key);
    out.state = keys.includes(b.state) ? b.state : (keys[0] || null);
  }
  if (has('zone')) out.zone = strOrNull(b.zone, 100);
  if (has('map_id')) out.map_id = strOrNull(b.map_id, 100);
  if (has('x_percent')) out.x_percent = pct(b.x_percent);
  if (has('y_percent')) out.y_percent = pct(b.y_percent);
  if (has('current_job')) out.current_job = category.kind === 'job' ? strOrNull(b.current_job, 200) : null;
  if (has('source_ref')) out.source_ref = strOrNull(b.source_ref, 100);
  if (has('remark')) out.remark = strOrNull(b.remark, 2000);
  if (has('data')) out.data = cleanData(b.data, category.fields);
  out.updated_by = strOrNull(b.updated_by, 200);
  return out;
}

function cleanItem(body, { partial = false } = {}) {
  const b = body || {};
  const has = (k) => !partial || b[k] !== undefined;
  const out = {};
  if (has('name')) {
    out.name = str(b.name, 200);
    if (!out.name) throw new AppError('กรุณาใส่ชื่อของ', 400);
  }
  if (has('code')) out.code = strOrNull(b.code, 100);
  if (has('qty')) out.qty = numOrNull(b.qty);
  if (has('unit')) out.unit = strOrNull(b.unit, 30);
  if (has('remark')) out.remark = strOrNull(b.remark, 1000);
  out.updated_by = strOrNull(b.updated_by, 200);
  return out;
}

module.exports = {
  KINDS, FIELD_TYPES, SOURCES, COLORS, DEFAULT_CATEGORIES,
  cleanCategory, cleanSpot, cleanItem, cleanData, cleanFields, cleanStates,
};
