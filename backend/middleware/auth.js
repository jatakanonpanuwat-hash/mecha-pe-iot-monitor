// backend/middleware/auth.js — อ่านตัวตน + กั้นเส้นที่ต้อง login / ต้องเป็น USER ขึ้นไป / ต้องเป็น ADMIN
//
// ขอบเขต: แต่ละแอปมีบัญชีของตัวเอง (login แยกแอป) — หน้าเมนูแอปเปิดได้เลย เข้าแอปไหนต้อง login ของแอปนั้น
//   requireApiLogin = ทุก /api ยกเว้น /auth และ /health (ใส่ทั้งแอปใน index.js) — COMMON ดูได้อย่างเดียว
//                     + token ของแอปไหนเรียกได้เฉพาะ API ของแอปนั้น (services/apps.js appOfPath)
//   req.user.app = แอปของบัญชีที่ login · role (ADMIN / USER / COMMON) เป็นสิทธิ์ในแอปนั้นเท่านั้น
//   requireEditor = ADMIN | USER  (เพิ่ม/แก้/ลบ/ย้ายอุปกรณ์, สั่ง ping ทั้งหมด)
//   requireAdmin  = ADMIN         (ตั้งค่า, รายการประเภท/สถานะ/โซน, แผนผัง, นำเข้า, สแนปช็อต, คู่มือ, ผู้ใช้)
// header x-admin-secret ที่ตรง ADMIN_SECRET = สิทธิ์ ADMIN (ให้สคริปต์ seed / import ใช้ — ไม่ต้อง login)
//
// ⚠️ เช็ค is_active และ role ใน store ทุก request ไม่เชื่อ token อย่างเดียว — ปิดบัญชี / ลดสิทธิ์
//    ต้องมีผลทันที ไม่ใช่รอ token หมดอายุ
'use strict';

const crypto = require('crypto');
const env = require('../config/env');
const users = require('../db/users');
const { verifyToken, publicUser, EDITOR_ROLES } = require('../services/auth');
const { APPS, DEFAULT_APP, isApp, appOfPath } = require('../services/apps');
const { AppError } = require('./errorHandler');

const NEED_LOGIN = 'กรุณาเข้าสู่ระบบ';
const NEED_EDITOR = 'งานนี้ต้องเข้าสู่ระบบเป็น USER หรือ ADMIN';
const NEED_ADMIN = 'งานนี้ต้องเข้าสู่ระบบเป็น ADMIN';

const tokenOf = (req) => {
  const h = req.get('Authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
};

// เทียบแบบเวลาคงที่ — กันเดา secret จากเวลาตอบ
const secretMatches = (given) => {
  if (!env.ADMIN_SECRET || typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(env.ADMIN_SECRET);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

// คืน user จาก token (ผ่าน + บัญชียังเปิด) หรือ null
// ⚠️ ค้นในตารางผู้ใช้ของแอปที่ฝังใน token — userid เดียวกันในอีกแอปเป็นคนละบัญชี
async function userFromRequest(req) {
  const payload = verifyToken(tokenOf(req));
  if (!payload) return null;
  const app = payload.app || DEFAULT_APP;
  if (!isApp(app)) return null;
  const user = await users.forApp(app).findById(payload.userid);
  return user && Number(user.is_active) ? { ...publicUser(user), app } : null;
}

// ใส่ทั้งแอปก่อน route ทั้งหมด (index.js) — ไม่บังคับ login: มี token ที่ใช้ได้ = req.user, ไม่มี/หมดอายุ = ทำต่อแบบไม่ระบุตัว
// + ใส่ชื่อผู้แก้ลง body ให้ Log / อุปกรณ์บันทึกคนทำ (ทับค่าที่ส่งมาเอง กันปลอมชื่อ) — routes อ่าน req.body.employee_* ต่อ
// ⚠️ ฟอร์ม multipart: multer สร้าง req.body ใหม่ทีหลัง ค่าที่ใส่ตรงนี้หาย — route ที่รับไฟล์ใช้ req.user ตรง ๆ
const identify = async (req, res, next) => {
  try {
    req.user = await userFromRequest(req);
    req.viaSecret = !req.user && secretMatches(req.get('x-admin-secret'));
    if (req.user && req.method !== 'GET') {
      if (req.body == null) req.body = {};
      if (typeof req.body === 'object' && !Array.isArray(req.body)) {
        req.body.employee_id = req.user.userid;
        req.body.employee_name = req.user.name;
        req.body.updated_by = req.user.name;
      }
    }
    next();
  } catch (err) {
    next(err);
  }
};

const requireLogin = (req, res, next) => (req.user ? next() : next(new AppError(NEED_LOGIN, 401)));

// ประตูกลางของ API: ไม่ login = ดูข้อมูลไม่ได้ (หน้าเว็บกั้นไว้ก็จริง แต่ซ่อนหน้าอย่างเดียวไม่พอ — เรียก API ตรงได้)
// ⚠️ เส้นที่ต้องเปิดก่อน login มีแค่ /auth/* (login / บัตร / สมัคร) กับ /health — เพิ่มเส้นสาธารณะใหม่ต้องใส่ใน PUBLIC_PATHS
//    x-admin-secret ผ่านได้ (สคริปต์ seed / import อ่านข้อมูลด้วย) · /api/uploads อยู่ก่อนประตูนี้ เพราะ <img> แนบ Bearer ไม่ได้
const PUBLIC_PATHS = [/^\/auth(\/|$)/, /^\/health$/];
const requireApiLogin = (req, res, next) => {
  if (req.viaSecret || PUBLIC_PATHS.some((re) => re.test(req.path))) return next();
  if (!req.user) return next(new AppError(NEED_LOGIN, 401));
  const owner = appOfPath(req.path);
  if (owner && owner !== req.user.app) return next(new AppError(`บัญชีนี้ใช้ได้เฉพาะแอป ${APPS[req.user.app]} — กรุณาเข้าสู่ระบบของแอป ${APPS[owner]}`, 403));
  next();
};

const requireEditor = (req, res, next) => {
  if (req.viaSecret) return next();
  if (!req.user) return next(new AppError(NEED_LOGIN, 401));
  if (!EDITOR_ROLES.includes(req.user.role)) return next(new AppError(NEED_EDITOR, 403));
  next();
};

const requireAdmin = (req, res, next) => {
  if (req.viaSecret) return next();
  if (!req.user) return next(new AppError(NEED_LOGIN, 401));
  if (req.user.role !== 'ADMIN') return next(new AppError(NEED_ADMIN, 403));
  next();
};

// ชื่อผู้ทำรายการ (ใส่ใน Log / created_by)
const actorName = (req) => (req.user ? req.user.name || req.user.username : req.viaSecret ? 'admin-secret' : null);

module.exports = { identify, requireLogin, requireApiLogin, requireEditor, requireAdmin, actorName };
