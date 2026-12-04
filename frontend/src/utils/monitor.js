// frontend/src/utils/monitor.js — ประเภท / สถานะ / โซน มาจากรายการที่ผู้ดูแลกำหนด (GET /api/catalog) — key เป็น string
/** วิธีตรวจอุปกรณ์: 'ping' (ICMP) / 'tcp' (เปิดพอร์ต) / 'snmp' (ถาม sysUpTime) */

// ---------- สแนปช็อตรายการอุปกรณ์รายปี ----------

// ---------- ประวัติผลตรวจ (กราฟ uptime ย้อนหลัง) ----------

/** มีตำแหน่งบนแผนผังแล้วหรือยัง */
export const isPlaced = (d) => d.x_percent != null && d.y_percent != null;
/** ยังไม่วาง และไม่ได้ตั้ง "ไม่แสดงบนแผนผัง" — ต้องไปวาง */
export const needsPlacement = (d) => !d.hide_on_map && !isPlaced(d);

export function formatAgo(iso) {
  if (!iso) return '—';
  const sec = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (sec < 60) return `${Math.max(sec, 0)} วิ.ที่แล้ว`;
  if (sec < 3600) return `${Math.floor(sec / 60)} นาทีที่แล้ว`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} ชม.ที่แล้ว`;
  return new Date(iso).toLocaleString('th-TH');
}
