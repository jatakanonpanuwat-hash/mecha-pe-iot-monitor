// backend/db/monitorBoards.js — เมนู Monitor: หมวด / สิ่งที่เฝ้า / แถวลูก
//   ตาราง monitor_categories / monitor_spots / monitor_items  ·  โหมดไฟล์ mem.boardCategories / boardSpots / boardItems
// ค่าที่เข้ามาต้องผ่าน services/boards.js (clean*) มาแล้ว — ไฟล์นี้แค่อ่าน/เขียน
// ⚠️ ทุกฟังก์ชันมี 2 ทาง (mem / SQL) แก้ทางหนึ่งต้องแก้อีกทางด้วย
'use strict';

const crypto = require('crypto');
const { USE_DB } = require('../config/env');
const { mem } = require('./memory');
const { query } = require('./pool');
const { getSetting, setSetting } = require('./settings');
const { DEFAULT_CATEGORIES } = require('../services/boards');

// คอลัมน์ที่เขียนได้ (whitelist — ชื่อคอลัมน์ต่อเข้า SQL ตรง ๆ)
const CATEGORY_COLS = ['name', 'icon', 'kind', 'source', 'sort', 'is_active', 'fields', 'states'];
const SPOT_COLS = ['category_id', 'name', 'zone', 'map_id', 'x_percent', 'y_percent', 'state', 'current_job',
  'data', 'source_ref', 'remark', 'updated_by'];
const ITEM_COLS = ['spot_id', 'code', 'name', 'qty', 'unit', 'remark', 'updated_by'];
const JSON_COLS = new Set(['fields', 'states', 'data']);

const parseJson = (v, fallback) => {
  if (v && typeof v === 'object') return v;
  try { return v ? JSON.parse(v) : fallback; } catch { return fallback; }
};
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

// mysql2 คืน DECIMAL เป็น string / TINYINT เป็นเลข / JSON (LONGTEXT) เป็น string — ทำให้ทั้ง 2 โหมดหน้าตาเดียวกัน
const normCategory = (r) => r && ({
  ...r, sort: Number(r.sort) || 0, is_active: Number(r.is_active) ? 1 : 0,
  fields: parseJson(r.fields, []), states: parseJson(r.states, []),
});
const normSpot = (r) => r && ({
  ...r, x_percent: num(r.x_percent), y_percent: num(r.y_percent), data: parseJson(r.data, {}),
});
const normItem = (r) => r && ({ ...r, qty: num(r.qty) });

// แปลง object → ค่าที่ลง SQL (JSON เป็น string)
const toRow = (obj, cols) => {
  const keys = cols.filter((c) => obj[c] !== undefined);
  return { keys, values: keys.map((k) => (JSON_COLS.has(k) ? JSON.stringify(obj[k]) : obj[k])) };
};

async function insertRow(table, cols, obj) {
  const { keys, values } = toRow(obj, cols);
  await query(`INSERT INTO ${table} (id, ${keys.join(', ')}) VALUES (?, ${keys.map(() => '?').join(', ')})`, [obj.id, ...values]);
}

async function updateRow(table, cols, id, patch) {
  const { keys, values } = toRow(patch, cols);
  if (keys.length === 0) return;
  await query(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...values, id]);
}

// ---------- หมวด ----------

// สร้างหมวดตั้งต้น (ห้อง / ตู้) ครั้งแรกครั้งเดียว — ADMIN ลบไปแล้วจะไม่กลับมาเอง
async function ensureDefaults() {
  if ((await getSetting('BOARDS_SEEDED')) === 'TRUE') return;
  if ((await listCategories({ all: true })).length === 0) {
    for (const c of DEFAULT_CATEGORIES) await createCategory({ ...c, is_active: 1 });
  }
  await setSetting('BOARDS_SEEDED', 'TRUE');
}

async function listCategories({ all = false } = {}) {
  let rows;
  if (!USE_DB) rows = mem.boardCategories.map(normCategory);
  else rows = (await query('SELECT * FROM monitor_categories')).map(normCategory);
  return rows
    .filter((c) => all || c.is_active)
    .sort((a, b) => a.sort - b.sort || String(a.name).localeCompare(String(b.name)));
}

async function getCategory(id) {
  if (!USE_DB) return normCategory(mem.boardCategories.find((c) => c.id === id)) || null;
  const rows = await query('SELECT * FROM monitor_categories WHERE id = ?', [id]);
  return normCategory(rows[0]) || null;
}

async function createCategory(data) {
  const row = { id: crypto.randomUUID(), ...data };
  if (!USE_DB) {
    mem.boardCategories.push({ ...row, created_at: new Date().toISOString() });
  } else {
    await insertRow('monitor_categories', CATEGORY_COLS, row);
  }
  return getCategory(row.id);
}

async function updateCategory(id, patch) {
  if (!USE_DB) {
    const c = mem.boardCategories.find((x) => x.id === id);
    if (c) Object.assign(c, patch);
  } else {
    await updateRow('monitor_categories', CATEGORY_COLS, id, patch);
  }
  return getCategory(id);
}

async function deleteCategory(id) {
  if (!USE_DB) {
    const i = mem.boardCategories.findIndex((c) => c.id === id);
    if (i !== -1) mem.boardCategories.splice(i, 1);
    return;
  }
  await query('DELETE FROM monitor_categories WHERE id = ?', [id]);
}

// ---------- สิ่งที่เฝ้า (spot) ----------

// คืน spot พร้อม item_count (ตารางหน้า Monitor ใช้)
async function listSpots({ categoryId = null } = {}) {
  let rows;
  let counts;
  if (!USE_DB) {
    rows = mem.boardSpots.filter((s) => !categoryId || s.category_id === categoryId);
    counts = new Map();
    for (const it of mem.boardItems) counts.set(it.spot_id, (counts.get(it.spot_id) || 0) + 1);
  } else {
    rows = categoryId
      ? await query('SELECT * FROM monitor_spots WHERE category_id = ?', [categoryId])
      : await query('SELECT * FROM monitor_spots');
    const c = await query('SELECT spot_id, COUNT(*) AS n FROM monitor_items GROUP BY spot_id');
    counts = new Map(c.map((r) => [r.spot_id, Number(r.n)]));
  }
  return rows
    .map((s) => ({ ...normSpot(s), item_count: counts.get(s.id) || 0 }))
    .sort((a, b) => String(a.name).localeCompare(String(b.name), 'th', { numeric: true }));
}

async function getSpot(id) {
  if (!USE_DB) return normSpot(mem.boardSpots.find((s) => s.id === id)) || null;
  const rows = await query('SELECT * FROM monitor_spots WHERE id = ?', [id]);
  return normSpot(rows[0]) || null;
}

async function countSpots(categoryId) {
  if (!USE_DB) return mem.boardSpots.filter((s) => s.category_id === categoryId).length;
  const rows = await query('SELECT COUNT(*) AS n FROM monitor_spots WHERE category_id = ?', [categoryId]);
  return Number(rows[0] && rows[0].n) || 0;
}

async function createSpot(data) {
  const row = { id: crypto.randomUUID(), ...data };
  if (!USE_DB) {
    const now = new Date().toISOString();
    mem.boardSpots.push({ ...row, created_at: now, updated_at: now });
  } else {
    await insertRow('monitor_spots', SPOT_COLS, row);
  }
  return getSpot(row.id);
}

async function updateSpot(id, patch) {
  if (!USE_DB) {
    const s = mem.boardSpots.find((x) => x.id === id);
    if (s) Object.assign(s, patch, { updated_at: new Date().toISOString() });
  } else {
    await updateRow('monitor_spots', SPOT_COLS, id, patch);
  }
  return getSpot(id);
}

// ลบ spot พร้อมของข้างใน
async function deleteSpot(id) {
  if (!USE_DB) {
    const i = mem.boardSpots.findIndex((s) => s.id === id);
    if (i !== -1) mem.boardSpots.splice(i, 1);
    for (let j = mem.boardItems.length - 1; j >= 0; j--) if (mem.boardItems[j].spot_id === id) mem.boardItems.splice(j, 1);
    return;
  }
  await query('DELETE FROM monitor_items WHERE spot_id = ?', [id]);
  await query('DELETE FROM monitor_spots WHERE id = ?', [id]);
}

// ---------- แถวลูก (item) ----------

async function listItems(spotId) {
  let rows;
  if (!USE_DB) rows = mem.boardItems.filter((it) => it.spot_id === spotId);
  else rows = await query('SELECT * FROM monitor_items WHERE spot_id = ?', [spotId]);
  return rows.map(normItem).sort((a, b) => String(a.name).localeCompare(String(b.name), 'th', { numeric: true }));
}

async function getItem(id) {
  if (!USE_DB) return normItem(mem.boardItems.find((it) => it.id === id)) || null;
  const rows = await query('SELECT * FROM monitor_items WHERE id = ?', [id]);
  return normItem(rows[0]) || null;
}

// ค้นของทุก spot (ชื่อ / รหัส) — คืนพร้อมชื่อ spot และหมวด
async function searchItems(q, limit = 100) {
  const text = String(q || '').trim().toLowerCase();
  if (!text) return [];
  let rows;
  if (!USE_DB) {
    const spots = new Map(mem.boardSpots.map((s) => [s.id, s]));
    rows = mem.boardItems
      .filter((it) => `${it.name || ''} ${it.code || ''}`.toLowerCase().includes(text))
      .slice(0, limit)
      .map((it) => {
        const s = spots.get(it.spot_id) || {};
        return { ...it, spot_name: s.name || null, category_id: s.category_id || null };
      });
  } else {
    const like = `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    rows = await query(
      `SELECT i.*, s.name AS spot_name, s.category_id
         FROM monitor_items i JOIN monitor_spots s ON s.id = i.spot_id
        WHERE LOWER(i.name) LIKE ? OR LOWER(i.code) LIKE ?
        ORDER BY i.name LIMIT ?`,
      [like, like, limit]
    );
  }
  return rows.map(normItem);
}

async function createItem(data) {
  const row = { id: crypto.randomUUID(), ...data };
  if (!USE_DB) {
    const now = new Date().toISOString();
    mem.boardItems.push({ ...row, created_at: now, updated_at: now });
  } else {
    await insertRow('monitor_items', ITEM_COLS, row);
  }
  return getItem(row.id);
}

async function updateItem(id, patch) {
  if (!USE_DB) {
    const it = mem.boardItems.find((x) => x.id === id);
    if (it) Object.assign(it, patch, { updated_at: new Date().toISOString() });
  } else {
    await updateRow('monitor_items', ITEM_COLS, id, patch);
  }
  return getItem(id);
}

async function deleteItem(id) {
  if (!USE_DB) {
    const i = mem.boardItems.findIndex((it) => it.id === id);
    if (i !== -1) mem.boardItems.splice(i, 1);
    return;
  }
  await query('DELETE FROM monitor_items WHERE id = ?', [id]);
}

module.exports = {
  ensureDefaults,
  listCategories, getCategory, createCategory, updateCategory, deleteCategory,
  listSpots, getSpot, countSpots, createSpot, updateSpot, deleteSpot,
  listItems, getItem, searchItems, createItem, updateItem, deleteItem,
};
