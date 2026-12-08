// backend/routes/auth.js — login (username/password, บัตร), สมัครเอง, me, logout (ลอกจาก MECHA2_QC_GAUGE_SYSTEM)
//
// ต่างจาก MECHA2: ไม่มีรายการ process ให้เลือก (process เป็นข้อความอิสระ ไม่บังคับ)
// login แยกแอป: body.app = แอปที่จะเข้า (ค่าว่าง = Monitoring Device) — ค้น / สมัครในตารางผู้ใช้ของแอปนั้น และ token ฝังแอปไว้
// mount ที่ `${APP_BASE}/api/auth`
'use strict';

const express = require('express');
const env = require('../config/env');
const { forApp } = require('../db/users');
const { cleanApp } = require('../services/apps');
const {
  MIN_PASSWORD, SELF_REGISTER_ROLES, DUMMY_HASH, hashPassword, verifyPassword, normalizeRfid, publicUser, signToken,
} = require('../services/auth');
const { requireLogin } = require('../middleware/auth');
const { rateLimit } = require('../middleware/rateLimit');
const { AppError, wrap } = require('../middleware/errorHandler');

const router = express.Router();

const WINDOW = 15 * 60 * 1000;

// ⚠️ นับต่อ IP + username ไม่ใช่ IP อย่างเดียว — หลัง Apache reverse proxy req.ip อาจเป็น IP
//    ของ Apache ตัวเดียวทั้งโรงงาน นับต่อ IP ล้วน คนเดียวพิมพ์ผิดรัว ๆ จะล็อกทุกคน
const loginLimiter = rateLimit({
  name: 'login', limit: 10, windowMs: WINDOW,
  message: 'พยายามเข้าสู่ระบบถี่เกินไป กรุณารอ 15 นาทีแล้วลองใหม่',
  keyOf: (req) => `${req.ip || 'unknown'}:${String(req.body?.username ?? '').trim().toLowerCase()}`,
});
// บัตรไม่มี username ให้แยกถัง — นับต่อ IP (สแกนผิดรัว ๆ แล้วต้องรอ แต่ช่อง username/password ยังใช้ได้)
const cardLimiter = rateLimit({
  name: 'card', limit: 30, windowMs: WINDOW,
  message: 'สแกนบัตรไม่ผ่านถี่เกินไป กรุณารอ 15 นาที หรือเข้าด้วยชื่อผู้ใช้และรหัสผ่าน',
});
const registerLimiter = rateLimit({
  name: 'register', limit: 10, windowMs: 60 * 60 * 1000,
  message: 'สมัครบัญชีถี่เกินไป กรุณารอสักครู่แล้วลองใหม่',
});

// ข้อความเดียวกันทั้ง "ไม่พบผู้ใช้" / "รหัสผิด" / "บัญชีถูกปิด" — แยกเมื่อไหร่คือบอกคนเดาว่า username ไหนมีจริง
const BAD_LOGIN = 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง';

const issue = (user, app) => ({ token: signToken(user, app), user: { ...publicUser(user), app } });

router.post('/login', loginLimiter, wrap(async (req, res) => {
  const username = String(req.body?.username ?? '').trim();
  const password = String(req.body?.password ?? '');
  if (!username || !password) throw new AppError('กรอกชื่อผู้ใช้และรหัสผ่าน', 400);
  const app = cleanApp(req.body?.app);
  const users = forApp(app);

  const user = await users.findByUsernameWithPassword(username);
  // ไม่พบ user ก็ยังเสียเวลา verify เท่ากัน — ความเร็วของคำตอบต้องไม่บอกว่า username มีจริงไหม
  const ok = await verifyPassword(password, user?.password ?? DUMMY_HASH);
  if (!user || !ok || !Number(user.is_active)) throw new AppError(BAD_LOGIN, 401);

  await users.logAction('LOGIN_SUCCESS', user.userid, `${user.username} (${app})`);
  res.json(issue(user, app));
}));

// login ด้วยบัตร: ค้นจาก users.rfid (รหัสบัตร) อย่างเดียว ไม่มีรหัสผ่าน (แบบ MECHA1 login_rfid)
// ⚠️ ไม่ fallback ไป userid โดยตั้งใจ — รหัสพนักงานใครก็รู้ได้ แต่เลขบัตรต้องถือบัตรจริง
//    ความเสี่ยงที่เหลือ: บัตรหาย/ถูกยืม = เข้าได้ทันที → ถอดบัตรในหน้าจัดการผู้ใช้ หรือ npm run user:card
router.post('/login-card', cardLimiter, wrap(async (req, res) => {
  const rfid = normalizeRfid(req.body?.rfid);
  if (!rfid) throw new AppError('แตะบัตรหรือกรอกรหัสบัตร', 400);
  const app = cleanApp(req.body?.app);
  const users = forApp(app);

  const user = await users.findByRfid(rfid);
  if (!user || !Number(user.is_active)) throw new AppError('ไม่พบรหัสบัตรนี้ในระบบ', 401);

  await users.logAction('LOGIN_CARD_SUCCESS', user.userid, `via card (${app})`);
  res.json(issue(user, app));
}));

router.post('/register', registerLimiter, wrap(async (req, res) => {
  const b = req.body || {};
  const users = forApp(cleanApp(b.app));
  const userid = String(b.userid ?? '').trim().slice(0, 50);
  const username = String(b.username ?? '').trim();
  const password = String(b.password ?? '');
  const name = String(b.name ?? '').trim().slice(0, 200);
  const role = String(b.role ?? 'USER');
  const process = String(b.process ?? '').trim().slice(0, 100) || null;
  const rfid = normalizeRfid(b.rfid); // ไม่บังคับ — ผูกบัตรทีหลังได้

  if (!userid || !username || !password || !name) throw new AppError('กรอกรหัสพนักงาน ชื่อผู้ใช้ รหัสผ่าน และชื่อให้ครบ', 400);
  if (!/^[A-Za-z0-9._-]{3,40}$/.test(username)) throw new AppError('ชื่อผู้ใช้ต้องเป็น a-z, 0-9, . _ - ยาว 3-40 ตัว', 400);
  if (password.length < MIN_PASSWORD) throw new AppError(`รหัสผ่านต้องยาวอย่างน้อย ${MIN_PASSWORD} ตัว`, 400);
  if (!SELF_REGISTER_ROLES.includes(role)) throw new AppError(`สมัครเองได้เฉพาะ ${SELF_REGISTER_ROLES.join(' / ')}`, 400);

  const conflict = await users.findConflict(userid, username);
  if (conflict) {
    throw new AppError(conflict.userid === userid ? `รหัสพนักงาน ${userid} มีบัญชีแล้ว` : `ชื่อผู้ใช้ ${username} ถูกใช้แล้ว`, 409);
  }
  if (rfid && await users.findByRfid(rfid)) throw new AppError('รหัสบัตรนี้ผูกกับบัญชีอื่นแล้ว', 409);

  await users.insert({
    userid, rfid, username, passwordHash: await hashPassword(password), name, role, division: env.DIVISION, process,
  });
  await users.logAction('REGISTER', userid, `สมัครบัญชี ${username} (${role})`, { userid, name });
  res.status(201).json({ ok: true });
}));

// หน้าเว็บใช้เช็คว่า token ที่เก็บไว้ยังใช้ได้ และเอาข้อมูล user ล่าสุด (role อาจถูกเปลี่ยนหลัง login)
// req.user มาจาก identify (index.js) ซึ่งค้น user ใน store ทุก request แล้ว
router.get('/me', requireLogin, (req, res) => res.json({ user: req.user }));

// เปลี่ยนรหัสผ่านตัวเอง (เมนูผู้ใช้บน TopBar — มีมาตั้งแต่ระบบ login เดิม ไม่มีใน MECHA2)
// ⚠️ token เป็น JWT ไม่มี session — เครื่องอื่นที่ login ไว้ยังใช้ได้จน token หมดอายุ (JWT_HOURS)
//    ต้องการเตะออกทันที: ADMIN ปิดบัญชี (isActive) แล้วเปิดใหม่ หรือ npm run user:disable
const passwordLimiter = rateLimit({
  name: 'password', limit: 10, windowMs: WINDOW,
  message: 'เปลี่ยนรหัสผ่านถี่เกินไป กรุณารอ 15 นาทีแล้วลองใหม่',
  keyOf: (req) => req.user?.userid || req.ip || 'unknown',
});
router.post('/password', requireLogin, passwordLimiter, wrap(async (req, res) => {
  const oldPassword = String(req.body?.old_password ?? '');
  const newPassword = String(req.body?.new_password ?? '');
  const users = forApp(req.user.app);
  const user = await users.findByUsernameWithPassword(req.user.username);
  if (!user || !(await verifyPassword(oldPassword, user.password))) throw new AppError('รหัสผ่านเดิมไม่ถูกต้อง', 400);
  if (newPassword.length < MIN_PASSWORD) throw new AppError(`รหัสผ่านใหม่ต้องยาวอย่างน้อย ${MIN_PASSWORD} ตัว`, 400);
  const updated = await users.update(user.userid, {}, await hashPassword(newPassword));
  await users.logAction('PASSWORD_CHANGE', user.userid, `เปลี่ยนรหัสผ่านของ ${user.username}`, req.user);
  res.json(issue(updated, req.user.app));
}));

router.post('/logout', requireLogin, wrap(async (req, res) => {
  await forApp(req.user.app).logAction('LOGOUT', req.user.userid, req.user.username);
  res.json({ ok: true });
}));

module.exports = router;
