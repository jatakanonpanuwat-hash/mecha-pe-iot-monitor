// frontend/src/components/pages/BuffInspectionApp.js — แอป Monitoring Buff/Inspection (route /buff-inspection)
//
// โครงเดียวกับ Monitoring Device (layout/AppLayout.js)
//   Dash = Dashboard การ Sort (แผนผังที่นั่ง + ยอดรายคนของกะ) — components/sort/SortDashboard.js
//   Set  = ตั้งเวลากะ + วางที่นั่ง (ADMIN) — components/sort/SortSettings.js
// เพิ่มหน้าใหม่: เพิ่มใน ITEMS แล้วเพิ่มเงื่อนไขแสดงหน้าด้านล่าง
import { useState } from 'react';
import { LayoutDashboard, ScanSearch, Settings } from 'lucide-react';
import { AppLayout } from '../layout/AppLayout';
import { SortDashboard } from '../sort/SortDashboard';
import { SortSettings } from '../sort/SortSettings';

const ITEMS = [
  { key: 'dashboard', icon: LayoutDashboard, label: 'Dash', title: 'Dashboard - การ Sort งานของพนักงาน' },
  { key: 'settings', icon: Settings, label: 'Set', title: 'Settings - เวลากะ / วางที่นั่ง', adminOnly: true },
];

export function BuffInspectionApp() {
  const [page, setPage] = useState('dashboard');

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
      {page === 'settings' ? <SortSettings /> : <SortDashboard />}
    </AppLayout>
  );
}
