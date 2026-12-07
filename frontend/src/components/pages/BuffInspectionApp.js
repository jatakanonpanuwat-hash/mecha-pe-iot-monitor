// frontend/src/components/pages/BuffInspectionApp.js — แอป Monitoring Buff/Inspection (route /buff-inspection)
//
// โครงเดียวกับ Monitoring Device (layout/AppLayout.js) — ตอนนี้ทุกเมนูเป็นหน้าว่างรอออกแบบ
// ยังไม่มี API / ตารางของตัวเอง (เพิ่มตามสูตร "เพิ่ม API ใหม่" ใน docs/ARCHITECTURE.md)
// เมนูซ้ายเป็นโครงตั้งต้น — เปลี่ยนชื่อ / เพิ่ม / ลบได้ที่ ITEMS
import { useState } from 'react';
import { History, LayoutDashboard, ScanSearch, Settings, Table } from 'lucide-react';
import { AppLayout } from '../layout/AppLayout';

const ITEMS = [
  { key: 'dashboard', icon: LayoutDashboard, label: 'Dash', title: 'Dashboard - ภาพรวม Buff / Inspection' },
  { key: 'list', icon: Table, label: 'List', title: 'List - รายการงาน' },
  { key: 'logs', icon: History, label: 'Log', title: 'Logs - ประวัติ' },
  { key: 'settings', icon: Settings, label: 'Set', title: 'Settings - ตั้งค่า', adminOnly: true },
];

export function BuffInspectionApp() {
  const [page, setPage] = useState('dashboard');
  const current = ITEMS.find((it) => it.key === page) || ITEMS[0];

  return (
    // ⚠️ ชื่อ / ไอคอน / สี ให้ตรงกับการ์ดใน src/apps.js
    <AppLayout
      title="MONITORING Buff / Inspection"
      subtitle=""
      icon={ScanSearch}
      color="#d97706"
      items={ITEMS}
      page={page}
      onPage={setPage}
    >
      <div className="app-placeholder">
        <span className="app-card-ico" style={{ '--c': '#d97706' }}><ScanSearch size={30} /></span>
        <h1>{current.title}</h1>
        <p className="home-sub">หน้านี้อยู่ระหว่างพัฒนา</p>
      </div>
    </AppLayout>
  );
}
