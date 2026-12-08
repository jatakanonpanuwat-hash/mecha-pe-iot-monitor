// backend/scripts/store-to-db.js — ย้ายข้อมูลจากโหมดไฟล์ (data/store.json) เข้า MariaDB ครั้งเดียวตอนเปลี่ยนไปใช้ DB
//
//   npm run db:import-store -- --dry-run                 ดูจำนวนที่จะย้าย ไม่เขียนอะไร
//   npm run db:import-store                              ย้ายจาก data/store.json
//   npm run db:import-store -- --file "C:\...\store.json"
//
// - ต้องตั้ง DB_* ใน .env และรัน npm run db:apply ก่อน (สคริปต์เรียก initSchema ให้อีกรอบอยู่แล้ว)
// - รันซ้ำได้ ไม่ลบ/ไม่ทับของที่มีใน DB: แถวที่ id / key ซ้ำจะข้าม (INSERT IGNORE)
//   ยกเว้น logs (id เป็นเลขรัน ใช้เทียบไม่ได้) — ย้ายเฉพาะตอนตาราง logs ใน DB ยังว่าง
// - ไม่ย้ายบัญชีผู้ใช้ (ระบบ login ใหม่ใช้ bcrypt — สร้าง ADMIN ด้วย npm run user:add)
//   และไม่ย้ายค่าตั้งที่ใช้เฉพาะโหมดไฟล์ (JWT_SIGN_KEY, AUTH_SIGN_KEY ของระบบเดิม)
// - ไฟล์รูปใน backend/uploads/ ใช้ path เดิม ไม่ต้องย้าย
// ⚠️ ทำก่อนเปิด backend โหมด DB ครั้งแรกจะดีที่สุด (backend ซิงก์ Excel ใส่กล้องให้เองตอน start — id คนละชุดกับในไฟล์)
'use strict';

const fs = require('fs');
const path = require('path');
const env = require('../config/env');

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i !== -1 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : def;
};
const FILE = path.resolve(opt('file', path.join(env.BACKEND_DIR, 'data', 'store.json')));
const DRY_RUN = args.includes('--dry-run');

const SKIP_SETTINGS = new Set(['JWT_SIGN_KEY', 'AUTH_SIGN_KEY']);
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

// วันที่ในไฟล์เป็น ISO (UTC) — แปลงเป็น Date ให้ mysql2 เขียนเป็นเวลาไทยตาม timezone ของ pool
// (ส่ง string ISO ตรง ๆ MariaDB จะตัด Z ทิ้ง เวลาเพี้ยน 7 ชม.)
const toDb = (v) => {
  if (typeof v === 'string' && ISO_RE.test(v)) {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v && typeof v === 'object' && !(v instanceof Date)) return JSON.stringify(v);
  return v === undefined ? null : v;
};

async function main() {
  if (!env.USE_DB) {
    console.error('[store-to-db] ยังไม่ได้ตั้ง DB_USER / DB_NAME ใน backend/.env');
    process.exitCode = 1;
    return;
  }
  if (!fs.existsSync(FILE)) {
    console.error(`[store-to-db] ไม่พบไฟล์ ${FILE}`);
    process.exitCode = 1;
    return;
  }
  const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const { query, close } = require('../db/pool');
  try {
    console.log(`[store-to-db] ${FILE} → ${env.DB_USER}@${env.DB_HOST}/${env.DB_NAME}${DRY_RUN ? '  (dry-run)' : ''}`);
    if (!DRY_RUN) await require('../db/schema').initSchema();

    // คอลัมน์จริงของตารางใน DB — key ในไฟล์ที่ตารางไม่มี (ฟิลด์เก่า) ตัดทิ้ง
    const columnsOf = async (table) => (await query(`SHOW COLUMNS FROM ${table}`)).map((c) => c.Field);

    // ⚠️ table / cols มาจากโค้ดและ SHOW COLUMNS เท่านั้น ไม่ได้มาจากไฟล์ตรง ๆ
    async function insertIgnore(table, rows, { mapRow = (r) => r } = {}) {
      const cols = await columnsOf(table);
      const mapped = rows.map(mapRow).filter(Boolean);
      const used = cols.filter((c) => mapped.some((r) => r[c] !== undefined));
      let inserted = 0;
      if (!DRY_RUN && used.length > 0) {
        for (let i = 0; i < mapped.length; i += 200) {
          const chunk = mapped.slice(i, i + 200);
          const ph = chunk.map(() => `(${used.map(() => '?').join(', ')})`).join(', ');
          const res = await query(
            `INSERT IGNORE INTO ${table} (${used.map((c) => `\`${c}\``).join(', ')}) VALUES ${ph}`,
            chunk.flatMap((r) => used.map((c) => toDb(r[c])))
          );
          inserted += res.affectedRows || 0;
        }
      }
      const note = DRY_RUN ? `${mapped.length} แถว` : `ใส่ใหม่ ${inserted} / ${mapped.length} (ที่เหลือมีอยู่แล้ว)`;
      console.log(`  ${table.padEnd(20)} ${note}`);
    }

    await insertIgnore('maps', data.maps || []);
    await insertIgnore('devices', data.devices || []);
    await insertIgnore('settings', Object.entries(data.settings || {})
      .filter(([k]) => !SKIP_SETTINGS.has(k))
      .map(([key, value]) => ({ key, value: value === null || value === undefined ? '' : String(value) })));
    await insertIgnore('check_history', data.check_history || []);
    await insertIgnore('device_snapshots', data.device_snapshots || [], {
      mapRow: (s) => ({ year: s.year, created_at: s.created_at, created_by: s.created_by,
        device_count: s.device_count, data: JSON.stringify(s.devices || []) }),
    });
    await insertIgnore('monitor_categories', data.board_categories || []);
    await insertIgnore('monitor_spots', data.board_spots || []);
    await insertIgnore('monitor_items', data.board_items || []);
    await insertIgnore('sort_maps', data.sort_maps || []);   // แผนผังของแอป Buff / Inspection
    await insertIgnore('sort_seats', data.sort_seats || []); // ที่นั่ง Dashboard การ Sort (ยอด Sort อยู่ใน RAM ไม่ต้องย้าย)

    // logs: id ในไฟล์เป็นเลขรัน ชนกับ log ที่ DB สร้างเองได้ — ย้ายเฉพาะตอนตารางยังว่าง
    const logs = data.logs || [];
    const [{ n }] = DRY_RUN ? [{ n: 0 }] : await query('SELECT COUNT(*) AS n FROM logs');
    if (Number(n) > 0) {
      console.log(`  ${'logs'.padEnd(20)} ข้าม — ใน DB มี log อยู่แล้ว ${n} แถว (ย้ายได้เฉพาะตอนตารางว่าง)`);
    } else {
      await insertIgnore('logs', logs);
    }

    const legacy = (data.users || []).length + (data.users_legacy || []).length;
    if (legacy > 0) console.log(`  (ไม่ย้ายบัญชีผู้ใช้ ${legacy} บัญชี — สร้าง ADMIN ใหม่ด้วย npm run user:add)`);
    console.log(DRY_RUN ? '[store-to-db] dry-run เสร็จ — ยังไม่ได้เขียนอะไร' : '[store-to-db] สำเร็จ');
  } finally {
    await close();
  }
}

main().catch((err) => {
  console.error(`[store-to-db] ล้มเหลว: ${err.message}`);
  process.exitCode = 1;
});
