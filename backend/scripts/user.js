// backend/scripts/user.js — จัดการบัญชีจากเครื่อง server (แพตเทิร์นจาก MECHA2_QC_GAUGE_SYSTEM / SPC_REALTIME)
//
// ใช้:
//   npm run user:add -- <userid> <username> "<ชื่อ>" [ADMIN|USER|COMMON] [process]
//                                              สร้างบัญชี (default role = ADMIN, ถามรหัสผ่าน)
//   npm run user:passwd -- <username>          ตั้งรหัสผ่านใหม่ + เปิดใช้งานกลับ
//   npm run user:disable -- <username>         ปิดบัญชี (มีผลทันที ไม่ต้องรอ token หมดอายุ)
//   npm run user:card -- <username> [รหัสบัตร]  ผูกบัตร (เว้นรหัสบัตร = ถอดบัตร) · เก็บเป็น text ตรงตัว 0 นำหน้าไม่หาย
//   npm run user:list                          ดูรายชื่อ
//   ทุกคำสั่งใส่ --app <แอป> ได้: แต่ละแอปมีบัญชีของตัวเอง (login แยกแอป) · ไม่ใส่ = devices (Monitoring Device)
//     เช่น npm run user:add -- --app buff-inspection <userid> <username> "<ชื่อ>"   = ADMIN คนแรกของแอป Buff / Inspection
//
// ⚠️ เป็นทางเดียวที่สร้าง ADMIN คนแรกได้ — หน้า Register สมัครได้แค่ USER / COMMON
// ⚠️ ไม่รับรหัสผ่านทาง argument โดยตั้งใจ — ค้างอยู่ใน shell history ถามแบบไม่แสดงบนจอแทน
//    (ทดสอบอัตโนมัติส่งผ่าน env USER_SCRIPT_PASSWORD ได้ — ห้ามใช้บนเครื่องจริง)
// ต่างจาก MECHA2: ทำงานได้ทั้ง 2 โหมดผ่าน db/users.js
//   ⚠️ โหมดไฟล์ (ไม่มี DB ใน .env) เขียน data/store.json ตรง ๆ — ต้องปิด backend ก่อน ไม่งั้น backend
//      บันทึกทับทุก 3 วินาที บัญชีที่สร้างจะหาย (สคริปต์เช็คให้ว่า backend ยังเปิดอยู่ไหม)
'use strict';

const readline = require('readline');
const env = require('../config/env');
const { mem, initMemoryStore, saveStore } = require('../db/memory');
const { forApp } = require('../db/users');
const { APPS, isApp } = require('../services/apps');
const { ROLES, MIN_PASSWORD, hashPassword, normalizeRfid } = require('../services/auth');

// readline ที่ไม่ echo ตัวอักษร — แสดงแค่ข้อความคำถาม
const askHidden = (question) => new Promise((resolve) => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  let asked = false;
  rl._writeToOutput = (s) => {
    if (!asked) { rl.output.write(s); asked = true; }
  };
  rl.question(question, (answer) => {
    rl.close();
    process.stdout.write('\n');
    resolve(answer);
  });
});

const askNewPassword = async () => {
  const preset = process.env.USER_SCRIPT_PASSWORD;
  const a = preset ?? await askHidden('รหัสผ่านใหม่: ');
  if (a.length < MIN_PASSWORD) throw new Error(`รหัสผ่านต้องยาวอย่างน้อย ${MIN_PASSWORD} ตัว`);
  const b = preset ?? await askHidden('พิมพ์ซ้ำอีกครั้ง: ');
  if (a !== b) throw new Error('รหัสผ่านสองครั้งไม่ตรงกัน');
  return hashPassword(a);
};

// โหมดไฟล์: backend ที่เปิดอยู่จะเขียนทับ store.json — ถ้าตอบ /health ได้ให้หยุด
async function assertBackendStopped() {
  try {
    const r = await fetch(`http://127.0.0.1:${env.PORT}${env.APP_BASE}/api/health`, { signal: AbortSignal.timeout(1500) });
    if (r.ok) throw new Error(`backend ยังเปิดอยู่ที่ port ${env.PORT} — โหมดไฟล์ต้องปิด backend ก่อน (ไม่งั้นบัญชีที่สร้างจะถูกบันทึกทับ)`);
  } catch (err) {
    if (err.message.startsWith('backend ยังเปิดอยู่')) throw err;
  }
}

let users = null; // ตารางผู้ใช้ของแอปที่เลือก (ตั้งใน main)

const findByUsername = async (username) => {
  const u = await users.findByUsernameWithPassword(username);
  if (!u) throw new Error(`ไม่พบ ${username}`);
  return u;
};

const USAGE = 'ใช้: node scripts/user.js [--app <แอป>] add <userid> <username> "<ชื่อ>" [role] [process] | passwd <username> | disable <username> | card <username> [รหัสบัตร] | list';

const main = async () => {
  const argv = process.argv.slice(2);
  // --app <แอป> / --app=<แอป> อยู่ตรงไหนก็ได้
  let app = 'devices';
  const i = argv.findIndex((a) => a === '--app' || a.startsWith('--app='));
  if (i >= 0) {
    const [flag, value] = argv.splice(i, argv[i] === '--app' ? 2 : 1);
    app = flag === '--app' ? value ?? '' : flag.slice('--app='.length);
  }
  if (!isApp(app)) throw new Error(`--app ต้องเป็น ${Object.keys(APPS).join(' / ')}`);
  users = forApp(app);
  console.log(`[แอป] ${app} (${APPS[app]})`);
  const [cmd, ...args] = argv;
  if (!cmd || (cmd !== 'list' && !args[0])) throw new Error(USAGE);

  const writes = cmd !== 'list';
  if (!env.USE_DB) {
    if (writes && env.STORE_FILE) await assertBackendStopped();
    initMemoryStore({ loadOnly: true });
    console.log(`[โหมดไฟล์] ${env.STORE_FILE || '(ไม่บันทึกลงไฟล์)'}`);
  }

  if (cmd === 'add') {
    const [userid, username, name, role = 'ADMIN', proc = null] = args;
    if (!userid || !username || !name) throw new Error(USAGE);
    if (!ROLES.includes(role)) throw new Error(`role ต้องเป็น ${ROLES.join(' / ')}`);
    if (!/^[A-Za-z0-9._-]{3,40}$/.test(username)) throw new Error('ชื่อผู้ใช้ต้องเป็น a-z, 0-9, . _ - ยาว 3-40 ตัว');
    if (await users.findConflict(userid, username)) throw new Error(`มี ${userid} / ${username} อยู่แล้ว — เปลี่ยนรหัสใช้ passwd`);
    const passwordHash = await askNewPassword();
    await users.insert({ userid, rfid: null, username, passwordHash, name, role, division: env.DIVISION, process: proc });
    console.log(`สร้างบัญชี ${username} (${role}) แล้ว`);
  } else if (cmd === 'passwd') {
    const u = await findByUsername(args[0]);
    const passwordHash = await askNewPassword();
    await users.update(u.userid, { is_active: 1 }, passwordHash);
    console.log(`ตั้งรหัสผ่านใหม่ให้ ${u.username} แล้ว (เปิดใช้งานด้วย)`);
  } else if (cmd === 'disable') {
    const u = await findByUsername(args[0]);
    await users.update(u.userid, { is_active: 0 });
    console.log(`ปิดบัญชี ${u.username} แล้ว — มีผลทันทีกับทุกหน้าที่เปิดค้างอยู่`);
  } else if (cmd === 'card') {
    const u = await findByUsername(args[0]);
    const rfid = normalizeRfid(args[1]);
    if (rfid) {
      const taken = await users.findByRfidExcept(rfid, u.userid);
      if (taken) throw new Error(`รหัสบัตรนี้ผูกกับ ${taken.username} อยู่แล้ว`);
    }
    await users.update(u.userid, { rfid });
    console.log(rfid ? `ผูกบัตรให้ ${u.username} แล้ว` : `ถอดบัตรของ ${u.username} แล้ว`);
  } else if (cmd === 'list') {
    const rows = await users.list();
    if (!rows.length) console.log('ยังไม่มีบัญชี — สร้าง ADMIN คนแรกด้วย npm run user:add -- <userid> <username> "<ชื่อ>"');
    for (const u of rows) {
      console.log(`${Number(u.is_active) ? 'ON ' : 'OFF'} ${String(u.role).padEnd(6)} ${String(u.userid).padEnd(12)} ${String(u.username).padEnd(16)} ${u.rfid ? '[บัตร]' : '[----]'} ${u.name}${u.process ? ` · ${u.process}` : ''}`);
    }
    if (!env.USE_DB && mem.usersLegacy.length) console.log(`(มีบัญชีระบบ login เดิม ${mem.usersLegacy.length} บัญชีเก็บไว้ใน users_legacy — ใช้ login ไม่ได้แล้ว)`);
  } else {
    throw new Error(USAGE);
  }

  if (!env.USE_DB && writes) saveStore();
};

main()
  .catch((err) => {
    console.error(err.code === 'ER_NO_SUCH_TABLE' ? 'ยังไม่มีตาราง users — รัน npm run db:apply ก่อน' : err.message);
    process.exitCode = 1;
  })
  .finally(() => require('../db/pool').close());
