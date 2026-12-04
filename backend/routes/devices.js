// backend/routes/devices.js — อุปกรณ์: รายการ / เพิ่ม / แก้ / ลบ / กู้คืน / ตรวจทันที / ประวัติ uptime / สแนปช็อตรายปี / นำเข้าทั้งชุด
// mount ที่ `${APP_BASE}/api/devices`
'use strict';

const express = require('express');
const {
  DEVICE_ID_RE, pickDeviceFields, listDevices, getDevice, createDevice, updateDevice, deleteDeviceRow,
  replaceDevicesByType,
} = require('../db/devices');
const { pausedStatusKeys } = require('../db/catalog');
const { snapYearOf, listSnapshotYears, getSnapshot, saveSnapshot } = require('../db/snapshots');
const { getDeviceHistory } = require('../db/history');
const { addLog } = require('../db/logs');
const { HOST_RE, checkMethodOf, runCheck } = require('../services/checks');
const { monitorConfig, shouldMonitor, applyCheckResult, checkSoonIfMonitored } = require('../services/monitor');
const { flushAlerts } = require('../services/telegram');
const { requireEditor, requireAdmin } = require('../middleware/auth');
const { AppError, wrap } = require('../middleware/errorHandler');

const router = express.Router();

const BAD_HOST = 'IP / hostname ไม่ถูกต้อง';

// ---------- สแนปช็อตรายการอุปกรณ์รายปี ----------
// (ต้องอยู่ก่อน /:id ไม่งั้น 'snapshots' จะถูกจับเป็น id)
router.get('/snapshots/years', wrap(async (req, res) => {
  res.json({ years: await listSnapshotYears(), current: new Date().getFullYear() });
}));

router.get('/snapshots', wrap(async (req, res) => {
  const year = snapYearOf(req.query.year);
  if (!year) throw new AppError('ต้องระบุปี (2000–2100)', 400);
  const snap = await getSnapshot(year);
  if (!snap) throw new AppError(`ยังไม่มีสแนปช็อตปี ${year}`, 404);
  res.json(snap);
}));

// บันทึกสแนปช็อตจากรายการอุปกรณ์ปัจจุบัน (มีของปีนั้นแล้ว = เขียนทับ)
router.post('/snapshots', requireAdmin, wrap(async (req, res) => {
  const body = req.body || {};
  const year = snapYearOf(body.year) || new Date().getFullYear();
  const devices = await listDevices(null);
  const rec = await saveSnapshot(year, devices, body.employee_name || null);
  await addLog({
    employee_id: body.employee_id, employee_name: body.employee_name,
    action: 'snapshot', details: `บันทึกสแนปช็อตรายการอุปกรณ์ปี ${year} (${devices.length} เครื่อง)`,
  });
  res.json({ year: rec.year, count: devices.length, created_at: rec.created_at });
}));

// นำเข้าอุปกรณ์ทั้งชุด (สคริปต์ import-from-sheet.js / import-from-xlsx.js) — แทนที่เฉพาะ device_type ที่ระบุ ไม่ลบประเภทอื่น
// เขียน log แค่ 1 ครั้ง ไม่ใช่รายตัว (ต้องอยู่ก่อน /:id)
router.post('/import', requireAdmin, wrap(async (req, res) => {
  const body = req.body || {};
  const rows = Array.isArray(body.devices) ? body.devices : [];
  const type = String(body.type || 'camera');
  const result = await replaceDevicesByType(type, rows);
  await addLog({ action: 'imported', details: `นำเข้าอุปกรณ์ ${result.imported} รายการ (skipped ${result.skipped})` });
  res.json({ ok: true, ...result });
}));

// ---------- อุปกรณ์ ----------
router.get('/', wrap(async (req, res) => {
  res.json(await listDevices(req.query.map_id || null));
}));

router.get('/:id', wrap(async (req, res) => {
  const d = await getDevice(req.params.id);
  if (!d) throw new AppError('Not found', 404);
  res.json(d);
}));

router.post('/', requireEditor, wrap(async (req, res) => {
  const data = await pickDeviceFields(req.body || {});
  if (!data.name || !String(data.name).trim()) throw new AppError('name is required', 400);
  if (data.ip_address && !HOST_RE.test(data.ip_address)) throw new AppError(BAD_HOST, 400);
  data.name = String(data.name).trim();
  if (!data.device_type) data.device_type = (await pickDeviceFields({ device_type: 'other' })).device_type;
  const device = await createDevice(data);
  await addLog({
    employee_id: req.body.employee_id, employee_name: req.body.employee_name,
    action: 'added', device_id: device.id, device_name: device.name,
    zone: device.zone, floor: device.floor, details: `เพิ่มอุปกรณ์ ${device.name}`, new_values: device,
  });
  res.status(201).json(device);
  // ping ทันทีให้เห็นสถานะโดยไม่ต้องรอรอบถัดไป
  checkSoonIfMonitored(device);
}));

router.put('/:id', requireEditor, wrap(async (req, res) => {
  const old = await getDevice(req.params.id);
  if (!old) throw new AppError('Not found', 404);
  const data = await pickDeviceFields(req.body || {});
  if (data.name) data.name = String(data.name).trim();
  if (data.ip_address && !HOST_RE.test(data.ip_address)) throw new AppError(BAD_HOST, 400);
  // เปลี่ยน IP หรือออกจาก maintenance — เริ่มนับ ping ใหม่
  if ((data.ip_address !== undefined && data.ip_address !== old.ip_address) ||
      (data.status && data.status !== old.status && (await pausedStatusKeys()).has(old.status))) {
    data.fail_count = 0;
  }
  const device = await updateDevice(req.params.id, data);
  const removed = old.x_percent != null && device.x_percent == null;
  const moved = !removed && ((data.x_percent !== undefined && Number(data.x_percent) !== old.x_percent) ||
                (data.y_percent !== undefined && Number(data.y_percent) !== old.y_percent));
  const action = moved ? 'moved' : 'updated';
  await addLog({
    employee_id: req.body.employee_id, employee_name: req.body.employee_name,
    action, device_id: device.id, device_name: device.name,
    zone: device.zone, floor: device.floor,
    details: removed ? `เอาออกจากแผนผัง ${device.name}` : moved ? `ย้ายตำแหน่ง ${device.name}` : `แก้ไข ${device.name}`,
    old_values: old, new_values: device,
  });
  res.json(device);
}));

router.delete('/:id', requireEditor, wrap(async (req, res) => {
  const old = await getDevice(req.params.id);
  if (!old) throw new AppError('Not found', 404);
  await deleteDeviceRow(req.params.id);
  await addLog({
    employee_id: req.body && req.body.employee_id, employee_name: req.body && req.body.employee_name,
    action: 'deleted', device_id: old.id, device_name: old.name,
    zone: old.zone, floor: old.floor, details: `ลบอุปกรณ์ ${old.name}`, old_values: old,
  });
  res.json({ ok: true });
}));

// กู้คืนอุปกรณ์ที่เพิ่งลบ (ปุ่ม "เลิกทำ" บนหน้าเว็บ) — body = ข้อมูลอุปกรณ์ก่อนลบ, ใช้ id เดิม
router.post('/:id/restore', requireEditor, wrap(async (req, res) => {
  const id = req.params.id;
  if (!DEVICE_ID_RE.test(id)) throw new AppError('id ไม่ถูกต้อง', 400);
  if (await getDevice(id)) throw new AppError('อุปกรณ์นี้มีอยู่แล้ว', 409);
  const data = await pickDeviceFields(req.body || {});
  if (!data.name || !String(data.name).trim()) throw new AppError('name is required', 400);
  if (data.ip_address && !HOST_RE.test(data.ip_address)) throw new AppError(BAD_HOST, 400);
  const device = await createDevice(data, id);
  await addLog({
    employee_id: req.body.employee_id, employee_name: req.body.employee_name,
    action: 'added', device_id: device.id, device_name: device.name,
    zone: device.zone, floor: device.floor, details: `กู้คืนอุปกรณ์ ${device.name} (เลิกทำการลบ)`, new_values: device,
  });
  res.status(201).json(device);
  checkSoonIfMonitored(device);
}));

// ตรวจอุปกรณ์ตัวเดียวทันทีด้วยวิธีของเครื่องนั้น (ปุ่ม "ตรวจตอนนี้") — เปิดให้ทุกคน (ไม่แก้ข้อมูลที่คนกรอก)
router.post('/:id/ping', wrap(async (req, res) => {
  const device = await getDevice(req.params.id);
  if (!device) throw new AppError('Not found', 404);
  if (!device.ip_address) throw new AppError('อุปกรณ์นี้ยังไม่มี IP', 400);
  const cfg = await monitorConfig();
  const method = checkMethodOf(device);
  const result = await runCheck(device, method, cfg.timeoutMs);
  // อยู่ในสถานะที่หยุดตรวจ (เช่น maintenance), ปิด monitor หรือประเภทไม่ได้เลือกไว้ — แสดงผลอย่างเดียว ไม่เปลี่ยนสถานะ
  if (shouldMonitor(device, await pausedStatusKeys(), cfg)) {
    await applyCheckResult(device, result, cfg, method);
    flushAlerts();
  }
  res.json({ ...result, method, device: await getDevice(device.id) });
}));

// ประวัติผลตรวจรายเครื่อง — กราฟ uptime ย้อนหลัง (?range=24h|7d|30d)
router.get('/:id/history', wrap(async (req, res) => {
  const device = await getDevice(req.params.id);
  if (!device) throw new AppError('Not found', 404);
  const range = ['24h', '7d', '30d'].includes(req.query.range) ? req.query.range : '24h';
  res.json({ device_id: device.id, range, buckets: await getDeviceHistory(device.id, range) });
}));

module.exports = router;
