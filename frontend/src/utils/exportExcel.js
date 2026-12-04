// frontend/src/utils/exportExcel.js — ดาวน์โหลดตารางเป็น Excel ตามตัวกรองที่เห็นอยู่ (ลอกจาก MECHA2_QC_GAUGE_SYSTEM)
// ทุกตารางรายการใช้ตัวนี้ผ่าน <ExportButton> (components/shared/ExportButton.js)
//   แถว 1 = หัวข้อ · ตัวกรอง · เวลาดาวน์โหลด · จำนวน   แถว 2 = หัวคอลัมน์   แถว 3+ = ข้อมูล
//   freeze 2 แถวบน + คอลัมน์แรก · ส่ง rows ชุดที่กรองแล้วทั้งชุด (ตัวเดียวกับที่เข้า usePager) ไม่ใช่แค่หน้าที่แสดง

const pad = (n) => String(n).padStart(2, '0');

/** [['ค้น', q], ['Process', proc], ...] → 'ค้น "x" · Process P1' — ค่าว่างข้าม · label ว่าง = ใส่ค่าเฉยๆ */
export const describeFilter = (pairs) => pairs
  .map(([label, v]) => {
    const s = typeof v === 'string' ? v.trim() : v;
    if (!s) return '';
    if (!label) return String(s);
    return label === 'ค้น' ? `ค้น "${s}"` : `${label} ${s}`;
  })
  .filter(Boolean).join(' · ');

/** วันที่/เวลา ISO → dd/mm/yyyy HH:mm (ว่าง = '' ไม่ใช่ '—' ให้ Excel กรอง/เรียงได้) */
export const xdt = (s) => {
  if (!s) return '';
  const t = new Date(s);
  if (Number.isNaN(t.getTime())) return String(s);
  return `${pad(t.getDate())}/${pad(t.getMonth() + 1)}/${t.getFullYear()} ${pad(t.getHours())}:${pad(t.getMinutes())}`;
};

const cellValue = (v) => (v == null ? '' : typeof v === 'number' || typeof v === 'boolean' ? v : String(v));

/** pure: rows → sheetData (แยกไว้ให้เทสได้) */
export function sheetOf({ title, filter, columns, rows, now = new Date() }) {
  const at = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const info = [
    { value: title, fontWeight: 'bold' },
    `ตัวกรอง: ${filter || 'ทั้งหมด'}`,
    `ดาวน์โหลด ${at}`,
    `${rows.length} รายการ`,
  ];
  const head = columns.map((c) => ({ value: c.label, fontWeight: 'bold', backgroundColor: '#DBEAFE' }));
  const body = rows.map((r, i) => columns.map((c) => ({ value: cellValue(c.value(r, i)) })));
  // แถว 1 สั้นกว่าหัวได้ — เติมช่องว่างให้ทุกแถวกว้างเท่ากัน
  const width = Math.max(columns.length, info.length);
  const fill = (row) => [...row, ...Array(width - row.length).fill(null)];
  return [fill(info.map((v) => (typeof v === 'string' ? { value: v } : v))), fill(head), ...body.map(fill)];
}

/** สร้างไฟล์แล้วให้เบราว์เซอร์ดาวน์โหลด — lib โหลดตอนกดครั้งแรก (แยก chunk) */
export async function exportExcel({ name, title, filter, columns, rows }) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const now = new Date();
  const file = `${name}-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}.xlsx`;
  await writeXlsxFile(sheetOf({ title, filter, columns, rows, now }), {
    columns: columns.map((c) => ({ width: c.width || 16 })),
    stickyRowsCount: 2,
    stickyColumnsCount: 1,
  }).toFile(file);
}
