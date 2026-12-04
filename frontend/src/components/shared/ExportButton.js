// frontend/src/components/shared/ExportButton.js — ปุ่ม "Excel (N)" ดาวน์โหลดตารางตามตัวกรองที่เห็นอยู่ (ลอกจาก MECHA2 ui.js)
//   <ExportButton name="Devices" title="รายการอุปกรณ์" filter={describeFilter([...])} columns={COLS} rows={dt.rows} />
//   rows = ชุดที่กรอง/เรียงแล้วทั้งชุด (dt.rows) ไม่ใช่แค่ที่แสดงบนจอ · columns = [{ label, value: (r) => …, width }]
//   ⚠️ ห้ามใส่ข้อมูลลับ (รหัสบัตร / token / Telegram token) ใน columns
import { useState } from 'react';
import { Download } from 'lucide-react';
import { exportExcel } from '../../utils/exportExcel';

export function ExportButton({ name, title, filter, columns, rows, label = 'Excel', className = 'btn btn-dark btn-sm' }) {
  const [busy, setBusy] = useState(false);
  const n = rows?.length || 0;
  const click = async () => {
    setBusy(true);
    try { await exportExcel({ name, title, filter, columns, rows }); }
    catch (err) { window.alert(`ดาวน์โหลดไม่ได้: ${err.message}`); }
    finally { setBusy(false); }
  };
  return (
    <button type="button" className={className} disabled={busy || !n} onClick={click}
      title={`ดาวน์โหลด ${n} รายการ${filter ? ` · ตัวกรอง: ${filter}` : ''}`}>
      <Download size={14} /> {busy ? 'กำลังสร้าง…' : `${label} (${n.toLocaleString()})`}
    </button>
  );
}
