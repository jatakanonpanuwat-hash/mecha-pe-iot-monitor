// backend/db/sortMaps.js — แผนผังของแอป Buff / Inspection (ตาราง sort_maps · โหมดไฟล์ mem.sortMaps, store.json key sort_maps)
// แยกจาก maps ของ Monitoring Device โดยตั้งใจ — login แยกแอป ข้อมูลไม่ใช้ร่วมกัน · ตัวไฟล์รูปอยู่ใน backend/uploads/ (prefix sortmap-)
// ⚠️ ทุกฟังก์ชันมี 2 ทาง (mem / SQL) แก้ทางหนึ่งต้องแก้อีกทางด้วย
'use strict';

const { USE_DB } = require('../config/env');
const { mem } = require('./memory');
const { query } = require('./pool');

async function listSortMaps() {
  const rows = !USE_DB ? mem.sortMaps.map((m) => ({ ...m })) : await query('SELECT * FROM sort_maps');
  return rows.sort((a, b) => String(a.map_name).localeCompare(String(b.map_name), 'th', { numeric: true }));
}

async function getSortMap(mapId) {
  if (!USE_DB) {
    const m = mem.sortMaps.find((x) => x.map_id === mapId);
    return m ? { ...m } : null;
  }
  const rows = await query('SELECT * FROM sort_maps WHERE map_id = ?', [mapId]);
  return rows[0] || null;
}

async function createSortMap({ map_id, map_name, image_url, updated_by }) {
  if (!USE_DB) {
    mem.sortMaps.push({ map_id, map_name, image_url, created_at: new Date().toISOString(), updated_by: updated_by ?? null });
  } else {
    await query('INSERT INTO sort_maps (map_id, map_name, image_url, updated_by) VALUES (?, ?, ?, ?)',
      [map_id, map_name, image_url, updated_by ?? null]);
  }
  return getSortMap(map_id);
}

// patch: { map_name?, image_url?, updated_by? }
async function updateSortMap(mapId, patch) {
  const keys = ['map_name', 'image_url', 'updated_by'].filter((k) => patch[k] !== undefined);
  if (!USE_DB) {
    const m = mem.sortMaps.find((x) => x.map_id === mapId);
    if (m) for (const k of keys) m[k] = patch[k];
  } else if (keys.length) {
    await query(`UPDATE sort_maps SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE map_id = ?`, [...keys.map((k) => patch[k]), mapId]);
  }
  return getSortMap(mapId);
}

async function deleteSortMap(mapId) {
  if (!USE_DB) {
    const i = mem.sortMaps.findIndex((x) => x.map_id === mapId);
    if (i >= 0) mem.sortMaps.splice(i, 1);
    return;
  }
  await query('DELETE FROM sort_maps WHERE map_id = ?', [mapId]);
}

module.exports = { listSortMaps, getSortMap, createSortMap, updateSortMap, deleteSortMap };
