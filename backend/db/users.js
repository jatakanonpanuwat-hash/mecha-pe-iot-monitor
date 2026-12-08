// backend/db/users.js — อ่าน-เขียนบัญชีผู้ใช้ ที่นี่ที่เดียว — แต่ละแอปมีบัญชีของตัวเอง (login แยก)
//
// ชื่อฟังก์ชันตรงกับ MECHA2_QC_GAUGE_SYSTEM แต่ทุกฟังก์ชันมี 2 ทาง (โหมดไฟล์ / MariaDB) เหมือน db/*.js อื่น
// ใช้: users.forApp(app).findById(...) · require ตรง ๆ (users.findById) = บัญชีของ Monitoring Device (แอปเดิม)
// ⚠️ ห้ามส่ง password ออกไปนอก findByUsernameWithPassword — ที่อื่นตัด password ทิ้งด้วย strip()
'use strict';

const { USE_DB } = require('../config/env');
const { mem } = require('./memory');
const { query } = require('./pool');
const { addLog } = require('./logs');
const { DEFAULT_APP, isApp } = require('../services/apps');

const COLUMNS = 'userid, rfid, username, name, role, division, process, is_active, created_at, updated_at';

// ⚠️ แอป -> ตาราง / key ใน mem — ตารางโครงเดียวกัน (db/schema.js initUsersTable) · ชื่อตารางถูกต่อเข้า SQL ตรง ๆ ใส่ได้แค่ค่าในนี้
//    บัญชีเดิม (ก่อนแยก login) อยู่ในตาราง users = ของ Monitoring Device
const USER_TABLES = {
  devices: { table: 'users', memKey: 'users' },
  'buff-inspection': { table: 'buff_users', memKey: 'buffUsers' },
};

const now = () => new Date().toISOString();
// สำเนาที่ไม่มี password (โหมดไฟล์คืน object เดิมไม่ได้ — แก้ข้างนอกแล้วข้อมูลใน mem เปลี่ยนตาม)
const strip = (u) => {
  if (!u) return null;
  const { password, ...rest } = u;
  return rest;
};
const lower = (s) => String(s ?? '').trim().toLowerCase();

const cache = new Map();
function forApp(app = DEFAULT_APP) {
  if (!isApp(app) || !USER_TABLES[app]) throw new Error(`ไม่มีตารางผู้ใช้ของแอป ${app}`);
  if (cache.has(app)) return cache.get(app);
  const { table: T, memKey } = USER_TABLES[app];
  const rowsOf = () => mem[memKey];

  const findById = async (userid) => {
    if (!USE_DB) return strip(rowsOf().find((u) => u.userid === String(userid)));
    const rows = await query(`SELECT ${COLUMNS} FROM ${T} WHERE userid = ?`, [String(userid)]);
    return rows[0] ?? null;
  };

  // login ด้วยบัตร — ค้นจาก rfid อย่างเดียว (ไม่ fallback ไป userid โดยตั้งใจ)
  const findByRfid = async (rfid) => {
    if (!USE_DB) return strip(rowsOf().find((u) => u.rfid != null && u.rfid === String(rfid)));
    const rows = await query(`SELECT ${COLUMNS} FROM ${T} WHERE rfid = ?`, [String(rfid)]);
    return rows[0] ?? null;
  };

  // บัตรนี้ผูกกับคนอื่นอยู่ไหม (ไม่นับตัวเอง) — ใช้ตอนแก้ไข
  const findByRfidExcept = async (rfid, userid) => {
    if (!USE_DB) return strip(rowsOf().find((u) => u.rfid === String(rfid) && u.userid !== String(userid)));
    const rows = await query(`SELECT userid, username FROM ${T} WHERE rfid = ? AND userid <> ?`, [String(rfid), String(userid)]);
    return rows[0] ?? null;
  };

  // username ไม่สนตัวพิมพ์ (collation ของ MariaDB ก็ไม่สนอยู่แล้ว — โหมดไฟล์ทำให้เหมือนกัน)
  const findByUsernameWithPassword = async (username) => {
    if (!USE_DB) {
      const u = rowsOf().find((x) => lower(x.username) === lower(username));
      return u ? { ...u } : null;
    }
    const rows = await query(`SELECT ${COLUMNS}, password FROM ${T} WHERE username = ?`, [String(username)]);
    return rows[0] ?? null;
  };

  // คืนแถวที่ username หรือ userid ชนกัน (ไว้แยกข้อความ 409)
  const findConflict = async (userid, username) => {
    if (!USE_DB) return strip(rowsOf().find((u) => u.userid === userid || lower(u.username) === lower(username)));
    const rows = await query(`SELECT userid, username FROM ${T} WHERE userid = ? OR username = ?`, [userid, username]);
    return rows[0] ?? null;
  };

  const ROLE_ORDER = { ADMIN: 0, USER: 1, COMMON: 2 };
  const list = async () => {
    if (!USE_DB) {
      return rowsOf().map(strip).sort((a, b) =>
        (ROLE_ORDER[a.role] ?? 9) - (ROLE_ORDER[b.role] ?? 9) || String(a.username).localeCompare(String(b.username)));
    }
    return query(`SELECT ${COLUMNS} FROM ${T} ORDER BY FIELD(role, 'ADMIN', 'USER', 'COMMON'), username`);
  };

  const insert = async ({ userid, rfid, username, passwordHash, name, role, division, process }) => {
    if (!USE_DB) {
      rowsOf().push({
        userid, rfid: rfid ?? null, username, password: passwordHash, name, role,
        division: division ?? null, process: process ?? null, is_active: 1, created_at: now(), updated_at: null,
      });
      return;
    }
    await query(
      `INSERT INTO ${T} (userid, rfid, username, password, name, role, division, process, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, NOW())`,
      [userid, rfid ?? null, username, passwordHash, name, role, division ?? null, process ?? null]
    );
  };

  // ⚠️ ชื่อคอลัมน์ถูกต่อเข้า SQL ตรง ๆ — รับเฉพาะ key ในลิสต์นี้ (กันพลาดแม้ route กรองมาแล้ว)
  const UPDATABLE = ['name', 'role', 'division', 'process', 'is_active', 'rfid'];

  // fields = เฉพาะคอลัมน์ที่อนุญาต · passwordHash แยกต่างหาก
  const update = async (userid, fields, passwordHash) => {
    const clean = {};
    for (const k of UPDATABLE) if (fields[k] !== undefined) clean[k] = fields[k];
    if (!USE_DB) {
      const u = rowsOf().find((x) => x.userid === String(userid));
      if (!u) return null;
      if (!Object.keys(clean).length && !passwordHash) return strip(u);
      Object.assign(u, clean, passwordHash ? { password: passwordHash } : {}, { updated_at: now() });
      return strip(u);
    }
    const sets = Object.keys(clean).map((k) => `${k} = ?`);
    const params = Object.values(clean);
    if (passwordHash) { sets.push('password = ?'); params.push(passwordHash); }
    if (!sets.length) return findById(userid);
    sets.push('updated_at = NOW()');
    await query(`UPDATE ${T} SET ${sets.join(', ')} WHERE userid = ?`, [...params, String(userid)]);
    return findById(userid);
  };

  // ที่นี่ใช้ตาราง logs ร่วมกับประวัติอุปกรณ์ (ไม่มีตาราง log แยกแบบ MECHA2)
  // → login / logout เขียนแค่ console ไม่งั้นหน้า Log เต็มไปด้วยการ login · สมัคร / แก้ผู้ใช้ เขียนลงหน้า Log เหมือนระบบเดิม
  // พังแค่ console.error — log เขียนไม่ได้ต้องไม่ทำให้ login ล้ม
  const logAction = async (action, targetId, comment, actor = null) => {
    try {
      if (action.startsWith('LOGIN') || action === 'LOGOUT') {
        console.log(`[auth] ${action} ${targetId ?? ''} ${comment ?? ''}`);
        return;
      }
      await addLog({
        app,
        action: 'updated',
        employee_id: actor?.userid ?? targetId ?? null,
        employee_name: actor?.name ?? null,
        details: comment,
      });
    } catch (err) {
      console.error('[log] เขียน log ไม่ได้:', err.message);
    }
  };

  const api = { app, findById, findByRfid, findByRfidExcept, findByUsernameWithPassword, findConflict, list, insert, update, logAction };
  cache.set(app, api);
  return api;
}

module.exports = { ...forApp(DEFAULT_APP), forApp, USER_TABLES };
