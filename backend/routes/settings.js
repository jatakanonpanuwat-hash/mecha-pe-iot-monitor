// backend/routes/settings.js — ค่าตั้งระบบที่หน้าเว็บอ่าน/แก้ได้ + การแจ้งเตือน Telegram
// mount ที่ `${APP_BASE}/api` (หลาย prefix: /settings, /telegram)
'use strict';

const express = require('express');
const { getSetting, setSetting } = require('../db/settings');
const { scheduleMonitor } = require('../services/monitor');
const { scheduleXlsxSync } = require('../services/xlsx-sync');
const { scheduleSortSync, runSortSync } = require('../services/sortSync');
const { checkShiftTimes } = require('../services/sort');
const { TOKEN_RE, CHAT_ID_RE, telegramState, telegramConfig, sendTestMessage } = require('../services/telegram');
const { requireAdmin } = require('../middleware/auth');
const { AppError, wrap } = require('../middleware/errorHandler');

// ค่าตั้งที่ส่งให้หน้าเว็บ และที่หน้าเว็บแก้ได้
// ⚠️ ค่าลับ (TELEGRAM_BOT_TOKEN, JWT_SIGN_KEY) ห้ามใส่ที่นี่
const PUBLIC_SETTINGS = ['MONITOR_ENABLED', 'MONITOR_INTERVAL_SEC',
  'MONITOR_TIMEOUT_MS', 'MONITOR_FAIL_THRESHOLD', 'MONITOR_WARN_MS', 'MONITOR_TYPES', 'XLSX_AUTO_SYNC',
  'SORT_SHIFT_DAY_START', 'SORT_SHIFT_NIGHT_START', 'SORT_IDLE_MIN', 'SORT_SYNC_SEC', 'SORT_MAP_IDS'];
const WRITABLE_SETTINGS = PUBLIC_SETTINGS;

const router = express.Router();

router.get('/settings', wrap(async (req, res) => {
  const out = {};
  for (const key of PUBLIC_SETTINGS) out[key] = await getSetting(key);
  res.json(out);
}));

router.post('/settings', requireAdmin, wrap(async (req, res) => {
  const body = req.body || {};
  // เวลากะผิดรูปแบบ = Dashboard คิดกะผิดทั้งระบบ — ตรวจก่อนบันทึกอะไรสักอย่าง
  const shiftChanged = body.SORT_SHIFT_DAY_START !== undefined || body.SORT_SHIFT_NIGHT_START !== undefined;
  if (shiftChanged) {
    checkShiftTimes(
      String(body.SORT_SHIFT_DAY_START ?? await getSetting('SORT_SHIFT_DAY_START')),
      String(body.SORT_SHIFT_NIGHT_START ?? await getSetting('SORT_SHIFT_NIGHT_START'))
    );
  }
  // รายการแผนผังของแอป Sort: ตัดช่องว่าง / ซ้ำ ก่อนเก็บ
  if (body.SORT_MAP_IDS !== undefined) {
    const ids = [...new Set(String(body.SORT_MAP_IDS).split(',').map((x) => x.trim()).filter(Boolean))];
    body.SORT_MAP_IDS = ids.join(',').slice(0, 2000);
  }
  for (const key of WRITABLE_SETTINGS) {
    if (body[key] !== undefined) await setSetting(key, String(body[key]));
  }
  scheduleMonitor(); // interval อาจเปลี่ยน
  if (body.XLSX_AUTO_SYNC === 'TRUE') scheduleXlsxSync('เปิดซิงก์อัตโนมัติ', 500);
  if (body.SORT_SYNC_SEC !== undefined) scheduleSortSync();
  if (shiftChanged) runSortSync(); // กะเปลี่ยนช่วง = ยอดต้องคิดใหม่ทันที
  res.json({ ok: true });
}));

// ---------- Telegram ----------
// token เป็นความลับ: ไม่ส่งกลับ — บอกแค่ว่าตั้งไว้แล้วหรือยัง + 4 ตัวท้าย
router.get('/telegram', requireAdmin, wrap(async (req, res) => {
  const cfg = await telegramConfig();
  res.json({
    enabled: cfg.enabled,
    chatId: cfg.chatId,
    notifyRecovery: cfg.notifyRecovery,
    tokenSet: !!cfg.token,
    tokenHint: cfg.token ? `…${cfg.token.slice(-4)}` : '',
    lastSentAt: telegramState.lastSentAt,
    lastError: telegramState.lastError,
  });
}));

router.put('/telegram', requireAdmin, wrap(async (req, res) => {
  const b = req.body || {};
  const chatId = b.chatId !== undefined ? String(b.chatId).trim() : undefined;
  const token = b.token !== undefined ? String(b.token).trim() : undefined;
  if (chatId && !CHAT_ID_RE.test(chatId)) throw new AppError('Chat ID ต้องเป็นตัวเลข (เช่น -1001234567890) หรือ @ชื่อช่อง', 400);
  if (token && !TOKEN_RE.test(token)) throw new AppError('รูปแบบ Bot Token ไม่ถูกต้อง (เช่น 123456789:AA...)', 400);
  if (b.enabled !== undefined) await setSetting('TELEGRAM_ENABLED', b.enabled ? 'TRUE' : 'FALSE');
  if (b.notifyRecovery !== undefined) await setSetting('TELEGRAM_NOTIFY_RECOVERY', b.notifyRecovery ? 'TRUE' : 'FALSE');
  if (chatId !== undefined) await setSetting('TELEGRAM_CHAT_ID', chatId);
  if (token !== undefined) await setSetting('TELEGRAM_BOT_TOKEN', token); // ส่งมาเฉพาะตอนเปลี่ยน ('' = ลบ)
  res.json({ ok: true });
}));

// ส่งข้อความทดสอบ — ใช้ token/chatId ที่ส่งมา (ทดสอบก่อนบันทึก) หรือค่าที่บันทึกไว้
// ข้อความ error จาก Telegram (เช่น chat not found) ให้ผู้ใช้เห็นตรง ๆ — ไม่มีข้อมูลภายในของเรา
router.post('/telegram/test', requireAdmin, wrap(async (req, res) => {
  const saved = await telegramConfig();
  const token = String(req.body?.token || '').trim() || saved.token;
  const chatId = String(req.body?.chatId || '').trim() || saved.chatId;
  try {
    await sendTestMessage({ token, chatId });
  } catch (err) {
    throw new AppError(err.message, 400);
  }
  res.json({ ok: true });
}));

module.exports = router;
