// backend/db/schema.js — สร้าง/อัปเดตตารางใน MariaDB ตอนเริ่ม server และ npm run db:apply (ปลอดภัยที่จะรันซ้ำทุกครั้ง)
// เพิ่มคอลัมน์ใหม่ให้ devices: เพิ่มใน DEVICE_COLUMNS แล้ว restart — ระบบ ALTER TABLE ให้เอง
'use strict';

const { query } = require('./pool');
const { getSetting, setSetting } = require('./settings');

// คอลัมน์ที่ตาราง devices ต้องมี — ใช้ทั้งสร้างตารางใหม่และเติมคอลัมน์ให้ตาราง devices รุ่นเก่า
const DEVICE_COLUMNS = {
  device_type:     "VARCHAR(30) NOT NULL DEFAULT 'other'",
  zone:            'VARCHAR(100)',
  floor:           'VARCHAR(50)',
  x_percent:       'DECIMAL(6,3)',
  y_percent:       'DECIMAL(6,3)',
  ip_address:      'VARCHAR(100)',
  mac_address:     'VARCHAR(50)',
  brand:           'VARCHAR(100)',
  model:           'VARCHAR(100)',
  serial_no:       'VARCHAR(100)',
  monitor_enabled: 'TINYINT(1) NOT NULL DEFAULT 1',
  last_latency_ms: 'DECIMAL(10,2)',
  last_checked:    'DATETIME',
  fail_count:      'INT NOT NULL DEFAULT 0',
  remark:          'TEXT',
  map_id:          'VARCHAR(100)',
  direction:       'DECIMAL(6,2)',
  fov_angle:       'DECIMAL(6,2)',
  lan:             'VARCHAR(50)',
  cabinet:         'VARCHAR(50)',
  install_area:    'VARCHAR(200)',
  install_detail:  'TEXT',
  requested_by:    'VARCHAR(200)',
  updated_at:      'DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
  updated_by:      'VARCHAR(200)',
  hide_on_map:     'TINYINT(1) NOT NULL DEFAULT 0', // 1 = ตั้งใจไม่วางบนแผนผัง (ไม่นับเป็น "ยังไม่วาง")
  check_method:   "VARCHAR(10) NOT NULL DEFAULT 'ping'", // วิธีตรวจ: ping / tcp / snmp
  check_port:     'INT',                          // TCP: พอร์ตปลายทาง / SNMP: พอร์ต (ว่าง = 161)
  snmp_community: 'VARCHAR(100)',                  // SNMP v2c community (ว่าง = public)
};

async function initSchema() {
  await query(`
    CREATE TABLE IF NOT EXISTS devices (
      id         VARCHAR(36)  NOT NULL PRIMARY KEY,
      name       VARCHAR(200) NOT NULL,
      location   VARCHAR(200),
      status     VARCHAR(20)  NOT NULL DEFAULT 'unknown',
      last_seen  DATETIME,
      created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  // ตาราง devices รุ่นแรกมีแค่ name/location/status — เติมคอลัมน์ที่ขาด
  for (const [col, def] of Object.entries(DEVICE_COLUMNS)) {
    await query(`ALTER TABLE devices ADD COLUMN IF NOT EXISTS ${col} ${def}`);
  }
  await query(`
    CREATE TABLE IF NOT EXISTS maps (
      map_id    VARCHAR(100) NOT NULL PRIMARY KEY,
      map_name  VARCHAR(200) NOT NULL,
      image_url VARCHAR(500) NOT NULL,
      floor     VARCHAR(50)
    )
  `);
  await query('ALTER TABLE maps ADD COLUMN IF NOT EXISTS floor VARCHAR(50)');
  await query(`
    CREATE TABLE IF NOT EXISTS logs (
      id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      timestamp     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      employee_id   VARCHAR(50),
      employee_name VARCHAR(200),
      action        VARCHAR(50)  NOT NULL,
      device_id     VARCHAR(36),
      device_name   VARCHAR(200),
      zone          VARCHAR(100),
      floor         VARCHAR(50),
      details       TEXT,
      old_values    TEXT,
      new_values    TEXT
    )
  `);
  await query('ALTER TABLE logs ADD COLUMN IF NOT EXISTS device_id VARCHAR(36)');
  await query('ALTER TABLE logs ADD COLUMN IF NOT EXISTS device_name VARCHAR(200)');
  // แอปเจ้าของ Log (login แยกแอป — หน้า Log ของแต่ละแอปเห็นแค่ของตัวเอง) · แถวเดิมทั้งหมดเป็นของ Monitoring Device
  await query("ALTER TABLE logs ADD COLUMN IF NOT EXISTS app VARCHAR(30) NOT NULL DEFAULT 'devices'");
  await query(`
    CREATE TABLE IF NOT EXISTS settings (
      \`key\`   VARCHAR(100) NOT NULL PRIMARY KEY,
      \`value\` TEXT
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS device_snapshots (
      year         INT          NOT NULL PRIMARY KEY,
      created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      created_by   VARCHAR(200),
      device_count INT          NOT NULL DEFAULT 0,
      data         LONGTEXT
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS check_history (
      device_id   VARCHAR(36) NOT NULL,
      hour        VARCHAR(13) NOT NULL,
      checks      INT         NOT NULL DEFAULT 0,
      alive       INT         NOT NULL DEFAULT 0,
      latency_sum DECIMAL(12,2) NOT NULL DEFAULT 0,
      latency_n   INT         NOT NULL DEFAULT 0,
      PRIMARY KEY (device_id, hour)
    )
  `);
  await migrateFromCctv();
  await initUsersTable();
  await initBoardTables();
  await initSortTables();
}

// Dashboard การ Sort (แอป Buff / Inspection) — ดู db/sortSeats.js · ยอด Sort อยู่ใน RAM ไม่มีตาราง (services/sortSync.js)
async function initSortTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS sort_seats (
      id            VARCHAR(36)  NOT NULL PRIMARY KEY,
      map_id        VARCHAR(100) NOT NULL,
      label         VARCHAR(50)  NOT NULL,
      x_percent     DECIMAL(6,3) NOT NULL,
      y_percent     DECIMAL(6,3) NOT NULL,
      staff_code    VARCHAR(30),
      staff_name    VARCHAR(100),
      remark        VARCHAR(200),
      created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      updated_by    VARCHAR(200),
      INDEX idx_sort_seat_map (map_id)
    )
  `);
  // แผนผังของแอปนี้แยกจากตาราง maps ของ Monitoring Device (ข้อมูลคนละแอป ไม่ใช้ร่วมกัน)
  await query(`
    CREATE TABLE IF NOT EXISTS sort_maps (
      map_id     VARCHAR(36)  NOT NULL PRIMARY KEY,
      map_name   VARCHAR(100) NOT NULL,
      image_url  VARCHAR(500) NOT NULL,
      created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_by VARCHAR(200)
    )
  `);
}

// เมนู Monitor (ห้อง / ตู้ / หมวดอื่น) — ดู db/monitorBoards.js และ services/boards.js
// fields / states / data เก็บเป็น JSON ใน LONGTEXT (MariaDB รุ่นเก่าบน server อาจไม่มีชนิด JSON)
async function initBoardTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS monitor_categories (
      id         VARCHAR(36)  NOT NULL PRIMARY KEY,
      name       VARCHAR(100) NOT NULL,
      icon       VARCHAR(40),
      kind       VARCHAR(20)  NOT NULL DEFAULT 'custom',
      source     VARCHAR(20)  NOT NULL DEFAULT 'manual',
      sort       INT          NOT NULL DEFAULT 0,
      is_active  TINYINT(1)   NOT NULL DEFAULT 1,
      fields     LONGTEXT,
      states     LONGTEXT,
      created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS monitor_spots (
      id          VARCHAR(36)  NOT NULL PRIMARY KEY,
      category_id VARCHAR(36)  NOT NULL,
      name        VARCHAR(200) NOT NULL,
      zone        VARCHAR(100),
      map_id      VARCHAR(100),
      x_percent   DECIMAL(6,3),
      y_percent   DECIMAL(6,3),
      state       VARCHAR(30),
      current_job VARCHAR(200),
      data        LONGTEXT,
      source_ref  VARCHAR(100),
      remark      TEXT,
      created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      updated_by  VARCHAR(200),
      INDEX idx_spot_category (category_id)
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS monitor_items (
      id         VARCHAR(36)  NOT NULL PRIMARY KEY,
      spot_id    VARCHAR(36)  NOT NULL,
      code       VARCHAR(100),
      name       VARCHAR(200) NOT NULL,
      qty        DECIMAL(14,3),
      unit       VARCHAR(30),
      remark     TEXT,
      created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      updated_by VARCHAR(200),
      INDEX idx_item_spot (spot_id)
    )
  `);
}

// บัญชีผู้ใช้ (ระบบ login มาตรฐาน — JWT + bcryptjs + บัตร) ดู db/users.js
// ⚠️ ENUM role ต้องตรงกับ ROLES ใน services/auth.js และ frontend/src/utils/auth.js
// rfid เป็น VARCHAR (ไม่ใช่ INT) — เลขบัตร 0 นำหน้าต้องไม่หาย
async function initUsersTable() {
  // ตาราง users ของระบบ login เดิม (scrypt, คอลัมน์ password_hash) แปลง hash เป็น bcrypt ไม่ได้
  // → เปลี่ยนชื่อเก็บไว้เป็น users_legacy (ไม่ลบ) แล้วสร้างตารางใหม่ ให้ ADMIN สร้างบัญชีใหม่ด้วย npm run user:add
  const hasUsers = (await query("SHOW TABLES LIKE 'users'")).length > 0;
  if (hasUsers && (await query("SHOW COLUMNS FROM users LIKE 'password_hash'")).length > 0) {
    await query('RENAME TABLE users TO users_legacy');
    console.warn('[schema] ย้ายตาราง users ของระบบ login เดิมไปเป็น users_legacy — สร้าง ADMIN ใหม่ด้วย npm run user:add');
  }
  // ⚠️ ตารางผู้ใช้ 1 ตารางต่อแอป (login แยกแอป) — ชื่อตารางต้องตรงกับ USER_TABLES ใน db/users.js
  for (const table of ['users', 'buff_users']) {
    await query(`
      CREATE TABLE IF NOT EXISTS ${table} (
        userid     VARCHAR(50)  NOT NULL PRIMARY KEY,
        rfid       VARCHAR(50)  NULL UNIQUE,
        username   VARCHAR(40)  NOT NULL UNIQUE,
        password   VARCHAR(100) NOT NULL,
        name       VARCHAR(200) NOT NULL,
        role       ENUM('ADMIN','USER','COMMON') NOT NULL DEFAULT 'USER',
        division   VARCHAR(100),
        process    VARCHAR(100),
        is_active  TINYINT(1)   NOT NULL DEFAULT 1,
        created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME     NULL
      )
    `);
  }
}

// ย้ายข้อมูลจากระบบ CCTV เดิม (ตาราง cameras + logs.camera_*) มาเป็นอุปกรณ์ประเภท camera — ทำครั้งเดียว
// ตาราง cameras เดิมไม่ถูกลบ เก็บไว้เป็นสำรอง
async function migrateFromCctv() {
  if ((await getSetting('MIGRATED_CCTV')) === 'TRUE') return;
  const tables = await query("SHOW TABLES LIKE 'cameras'");
  if (tables.length > 0) {
    const cols = ['id', 'name', 'zone', 'floor', 'x_percent', 'y_percent', 'ip_address', 'model', 'status',
      'remark', 'map_id', 'direction', 'fov_angle', 'lan', 'cabinet', 'install_area', 'install_detail',
      'requested_by', 'updated_by'];
    const res = await query(
      `INSERT IGNORE INTO devices (${cols.join(', ')}, device_type)
       SELECT ${cols.join(', ')}, 'camera' FROM cameras`
    );
    console.log(`[migrate] ย้ายกล้องจาก CCTV เดิมเป็นอุปกรณ์ ${res.affectedRows} รายการ`);
  }
  const logCols = await query("SHOW COLUMNS FROM logs LIKE 'camera_id'");
  if (logCols.length > 0) {
    await query('UPDATE logs SET device_id = camera_id, device_name = camera_name WHERE device_id IS NULL AND camera_id IS NOT NULL');
  }
  await setSetting('MIGRATED_CCTV', 'TRUE');
}

module.exports = { initSchema, DEVICE_COLUMNS };
