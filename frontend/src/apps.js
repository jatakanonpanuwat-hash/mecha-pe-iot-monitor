// frontend/src/apps.js — รายชื่อแอปบนหน้าเมนู (Home) — เพิ่มแอปใหม่ = เพิ่ม 1 รายการที่นี่ + 1 <Route> ใน App.js
//
// path ต้องตรงกับ <Route> ใน App.js (⚠️ แก้คู่กัน) · icon ใช้ lucide-react เท่านั้น (ห้าม emoji)
// ทุกคนที่ login แล้วเห็นทุกแอป — สิทธิ์แก้ไขในแต่ละแอปยังตัดสินด้วย role เหมือนเดิม (backend ตรวจซ้ำ)
import { Activity, ScanSearch } from 'lucide-react';

export const APPS = [
  {
    key: 'devices',
    path: '/devices',
    name: 'Monitoring Device',
    // Monitor ห้อง / ตู้ อยู่ในแอปนี้ (ปุ่ม Monitor ในแถบซ้าย) — ไม่แยกเป็นแอปเอง
    desc: 'แผนผัง สถานะออนไลน์ ตารางอุปกรณ์ IT / Network และ Monitor ห้อง / ตู้',
    icon: Activity,
    color: '#2563eb',
  },
  {
    key: 'buff-inspection',
    path: '/buff-inspection',
    name: 'Monitoring Buff/Inspection',
    desc: 'ติดตามงาน Buff และ Inspection (อยู่ระหว่างพัฒนา)',
    icon: ScanSearch,
    color: '#d97706',
  },
];
