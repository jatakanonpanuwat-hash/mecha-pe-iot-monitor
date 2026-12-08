// frontend/src/components/pages/BuffInspectionApp.js — แอป Monitoring Buff/Inspection (route /buff-inspection)
//
// โครงเดียวกับ Monitoring Device (layout/AppLayout.js)
//   Dash = Dashboard การ Sort (แผนผังที่นั่ง + ยอดรายคนของกะ) — components/sort/SortDashboard.js
//   Set  = แผนผัง + วางที่นั่ง + เวลากะ (ADMIN) — components/sort/SortSettings.js
//   User = บัญชีผู้ใช้ของแอปนี้ (ADMIN) — ใช้ตารางเดียวกับ Monitoring Device แต่ backend คืนเฉพาะบัญชีของแอปนี้ (login แยกแอป)
// เพิ่มหน้าใหม่: เพิ่มใน ITEMS แล้วเพิ่มเงื่อนไขแสดงหน้าด้านล่าง
import { useState } from 'react';
import { LayoutDashboard, ScanSearch, Settings, Users } from 'lucide-react';
import { AppLayout } from '../layout/AppLayout';
import { SortDashboard } from '../sort/SortDashboard';
import { SortSettings } from '../sort/SortSettings';
import { UsersTable } from '../settings/Users';

const ITEMS = [
  { key: 'dashboard', icon: LayoutDashboard, label: 'Dash', title: 'Dashboard - การ Sort งานของพนักงาน' },
  { key: 'settings', icon: Settings, label: 'Set', title: 'Settings - แผนผัง / วางที่นั่ง / เวลากะ', adminOnly: true },
  { key: 'users', icon: Users, label: 'User', title: 'ผู้ใช้งานของแอปนี้', adminOnly: true },
];

export function BuffInspectionApp() {
  const [page, setPage] = useState('dashboard');

  return (
    // ⚠️ ชื่อ / ไอคอน / สี / ธีม ให้ตรงกับการ์ดใน src/apps.js
    <AppLayout
      title="MONITORING Buff / Inspection"
      subtitle=""
      icon={ScanSearch}
      color="#d97706"
      theme="amber"
      items={ITEMS}
      page={page}
      onPage={setPage}
    >
      {page === 'settings' && <SortSettings />}
      {page === 'users' && <div className="sort-page"><UsersTable /></div>}
      {page === 'dashboard' && <SortDashboard />}
    </AppLayout>
  );
}
