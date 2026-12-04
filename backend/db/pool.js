// backend/db/pool.js — mysql2 pool + helper (ใช้เมื่อ env.USE_DB = true)
//
// กติกา: เรียกผ่าน query() / bulkInsert() เท่านั้น ห้าม require('mysql2') ตรง ๆ ที่อื่น
// ⚠️ query() คืน "rows" (SELECT) หรือ ResultSetHeader (INSERT/UPDATE/DELETE: affectedRows, insertId)
//    ไม่ใช่ [rows, fields] แบบ mysql2 ดิบ — โค้ดใน db/*.js เขียนตามรูปนี้ตั้งแต่สมัยใช้ package mariadb
'use strict';

const mysql = require('mysql2/promise');
const env = require('../config/env');

let pool = null;

// สร้าง pool ตอนใช้ครั้งแรก — โหมดไฟล์ไม่มีค่า DB ไม่ต้องสร้าง
function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: env.DB_HOST,
      port: env.DB_PORT,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      database: env.DB_NAME,
      waitForConnections: true,
      connectionLimit: env.DB_POOL_MAX,
      queueLimit: 0,
      connectTimeout: 30000,
      charset: 'utf8mb4_unicode_ci',
      // เวลาใน DATETIME เป็นเวลาไทย (เหมือนตอนใช้ package mariadb)
      timezone: '+07:00',
      // ⚠️ ห้ามเปิด multipleStatements ที่ pool หลัก
      multipleStatements: false,
    });
  }
  return pool;
}

async function query(sql, params = []) {
  try {
    const [result] = await getPool().query(sql, params);
    return result;
  } catch (err) {
    console.error('Database query error:', err.message);
    throw err;
  }
}

// INSERT หลายแถว ทีละ 200 แถว (ใช้ตอนนำเข้าข้อมูลทั้งชุด)
// ⚠️ table / cols ต่อเข้า SQL ตรง ๆ — ส่งได้เฉพาะค่าคงที่ในโค้ด ห้ามมาจาก request
async function bulkInsert(table, cols, rows) {
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    const placeholders = chunk.map(() => `(${cols.map(() => '?').join(', ')})`).join(', ');
    const values = chunk.flatMap((r) => cols.map((c) => (r[c] !== undefined ? r[c] : null)));
    await query(`INSERT INTO ${table} (${cols.join(', ')}) VALUES ${placeholders}`, values);
  }
}

// เช็คตอน start ว่าต่อ DB ได้ — คืน error message หรือ null
async function ping() {
  try {
    await getPool().query('SELECT 1');
    return null;
  } catch (err) {
    return err.message;
  }
}

async function close() {
  if (pool) await pool.end();
  pool = null;
}

module.exports = { query, bulkInsert, ping, close };
