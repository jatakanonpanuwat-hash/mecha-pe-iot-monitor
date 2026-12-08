// backend/db/memory.js — โหมดไม่มีฐานข้อมูล: เก็บข้อมูลใน RAM แล้วบันทึกลงไฟล์ JSON (env.STORE_FILE) อัตโนมัติ
// restart แล้วข้อมูลยังอยู่ — ทุกไฟล์ใน db/ อ่าน/เขียน `mem` เมื่อ env.USE_DB = false
'use strict';

const fs = require('fs');
const path = require('path');
const { STORE_FILE } = require('../config/env');

const mem = {
  devices: [],
  maps: [],
  logs: [],
  settings: {},
  users: [],            // บัญชีผู้ใช้ (db/users.js) { userid, rfid, username, password, name, role, division, process, is_active, ... }
  buffUsers: [],        // บัญชีของแอป Buff / Inspection — แยกจาก users (login แยกแอป ดู db/users.js USER_TABLES)
  usersLegacy: [],      // บัญชีระบบ login เดิม (scrypt) — ย้ายมาเก็บไว้เฉย ๆ ไม่ใช้ login แล้ว (ดู loadStore)
  deviceSnapshots: [],  // สแนปช็อตรายการอุปกรณ์รายปี { year, created_at, created_by, device_count, devices }
  checkHistory: [],     // ประวัติผลตรวจรายชั่วโมง { device_id, hour, checks, alive, latency_sum, latency_n }
  boardCategories: [],  // เมนู Monitor: หมวด / สิ่งที่เฝ้า / แถวลูก (ดู db/monitorBoards.js)
  boardSpots: [],
  boardItems: [],
  sortSeats: [],        // ที่นั่งพนักงาน Dashboard การ Sort (ดู db/sortSeats.js)
  sortMaps: [],         // แผนผังของแอป Buff / Inspection — แยกจาก maps ของ Monitoring Device (ดู db/sortMaps.js)
  historyIndex: new Map(), // `${device_id}|${hour}` -> แถวใน checkHistory (ไม่บันทึกลงไฟล์ สร้างใหม่ตอนโหลด)
};

let lastSaved = '';

// ชื่อ key ในไฟล์คงเดิม (devices, maps, ..., device_snapshots, check_history) — ไฟล์เก่าเปิดได้
function storeSnapshot() {
  return JSON.stringify({
    devices: mem.devices, maps: mem.maps, logs: mem.logs, settings: mem.settings,
    users: mem.users, users_legacy: mem.usersLegacy, device_snapshots: mem.deviceSnapshots, check_history: mem.checkHistory,
    board_categories: mem.boardCategories, board_spots: mem.boardSpots, board_items: mem.boardItems,
    sort_seats: mem.sortSeats, sort_maps: mem.sortMaps, buff_users: mem.buffUsers
  });
}

function loadStore() {
  if (!STORE_FILE || !fs.existsSync(STORE_FILE)) return;
  try {
    const data = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'));
    mem.devices.push(...(data.devices || []));
    mem.maps.push(...(data.maps || []));
    mem.logs.push(...(data.logs || []));
    Object.assign(mem.settings, data.settings || {});
    // บัญชีรูปแบบเดิม (มี password_hash แบบ scrypt) แปลงเป็น bcrypt ไม่ได้ — ย้ายไป users_legacy แล้วให้สร้างใหม่ด้วย npm run user:add
    for (const u of data.users || []) (u && u.password_hash && !u.userid ? mem.usersLegacy : mem.users).push(u);
    mem.usersLegacy.push(...(data.users_legacy || []));
    mem.deviceSnapshots.push(...(data.device_snapshots || []));
    mem.checkHistory.push(...(data.check_history || []));
    mem.boardCategories.push(...(data.board_categories || []));
    mem.boardSpots.push(...(data.board_spots || []));
    mem.boardItems.push(...(data.board_items || []));
    mem.sortSeats.push(...(data.sort_seats || []));
    mem.sortMaps.push(...(data.sort_maps || []));
    mem.buffUsers.push(...(data.buff_users || []));
    for (const r of mem.checkHistory) mem.historyIndex.set(`${r.device_id}|${r.hour}`, r);
    lastSaved = storeSnapshot();
    console.log(`[store] โหลดข้อมูลจาก ${STORE_FILE}: อุปกรณ์ ${mem.devices.length}, แผนผัง ${mem.maps.length}, ประวัติ ${mem.logs.length}`);
  } catch (err) {
    // ไฟล์เสีย — เก็บสำรองไว้ ไม่เขียนทับ แล้วเริ่มจากว่าง
    const backup = `${STORE_FILE}.broken-${Date.now()}`;
    fs.copyFileSync(STORE_FILE, backup);
    console.error(`[store] อ่าน ${STORE_FILE} ไม่ได้ (${err.message}) — สำรองไว้ที่ ${backup}`);
  }
}

// เขียนเมื่อข้อมูลเปลี่ยนเท่านั้น — เขียนไฟล์ชั่วคราวแล้ว rename กันไฟล์เสียถ้าปิดกลางคัน
function saveStore() {
  if (!STORE_FILE) return;
  const text = storeSnapshot();
  if (text === lastSaved) return;
  try {
    fs.mkdirSync(path.dirname(STORE_FILE), { recursive: true });
    const tmp = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, STORE_FILE);
    lastSaved = text;
  } catch (err) {
    console.error('[store] บันทึกไม่สำเร็จ:', err.message);
  }
}

// เรียกครั้งเดียวตอนเริ่ม server (index.js) เมื่อไม่ได้ใช้ MariaDB
// loadOnly: สคริปต์ (scripts/user.js) โหลดอย่างเดียว แล้วเรียก saveStore() เองตอนจบ — ไม่ตั้ง timer / signal
function initMemoryStore({ loadOnly = false } = {}) {
  if (loadOnly) {
    loadStore();
    return;
  }
  if (STORE_FILE) {
    console.warn(`[config] ไม่พบค่า DB (.env) — เก็บข้อมูลในไฟล์ ${STORE_FILE}`);
    loadStore();
    setInterval(saveStore, 3000).unref(); // บันทึกทุก 3 วินาที (เฉพาะเมื่อมีการเปลี่ยน)
    for (const sig of ['SIGINT', 'SIGTERM', 'SIGUSR2']) {
      process.once(sig, () => {
        saveStore();
        process.kill(process.pid, sig);
      });
    }
  } else {
    console.warn('[config] ไม่พบค่า DB (.env) และปิด STORE_FILE — ข้อมูลจะหายเมื่อ restart');
  }
}

module.exports = { mem, initMemoryStore, saveStore };
