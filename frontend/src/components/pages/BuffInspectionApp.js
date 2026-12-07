// frontend/src/components/pages/BuffInspectionApp.js — แอป Monitoring Buff/Inspection (route /buff-inspection)
// ตอนนี้เป็นหน้าว่างรอออกแบบ — ยังไม่มี API / ตารางของตัวเอง (เพิ่มตามสูตร "เพิ่ม API ใหม่" ใน docs/ARCHITECTURE.md)
import { ScanSearch } from 'lucide-react';
import { PortalShell } from '../layout/PortalShell';

export function BuffInspectionApp() {
  return (
    <PortalShell title="Monitoring Buff/Inspection">
      <main className="home-main">
        <div className="app-placeholder">
          <span className="app-card-ico" style={{ '--c': '#d97706' }}><ScanSearch size={30} /></span>
          <h1>Monitoring Buff/Inspection</h1>
          <p className="home-sub">แอปนี้อยู่ระหว่างพัฒนา</p>
        </div>
      </main>
    </PortalShell>
  );
}
