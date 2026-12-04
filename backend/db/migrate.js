// backend/db/migrate.js — สร้าง/อัปเดตตารางโดยไม่ต้องเปิด server (npm run db:apply)
//
// ทำไมต้องมี: เครื่องที่ใช้งานไม่มี mysql CLI · โปรเจกต์นี้เก็บ DDL ไว้ใน db/schema.js (ไม่ใช่ไฟล์ .sql)
// เพราะคอลัมน์ของ devices มาจาก DEVICE_COLUMNS และมีขั้นย้ายข้อมูลจาก CCTV เดิม — รันซ้ำได้ ปลอดภัย
// (server ก็เรียก initSchema ทุกครั้งที่ start อยู่แล้ว สคริปต์นี้ไว้เตรียม DB ก่อนสร้าง ADMIN คนแรก)
'use strict';

const env = require('../config/env');
const { initSchema } = require('./schema');
const { close } = require('./pool');

const main = async () => {
  if (!env.USE_DB) {
    console.log('[migrate] ไม่ได้ตั้ง DB_USER / DB_NAME ใน .env — โหมดไฟล์ไม่ต้องสร้างตาราง');
    return;
  }
  console.log(`[migrate] ${env.DB_USER}@${env.DB_HOST}:${env.DB_PORT}/${env.DB_NAME}`);
  await initSchema();
  console.log('[migrate] สำเร็จ');
};

main()
  .catch((err) => {
    console.error(`[migrate] ล้มเหลว: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => close());
