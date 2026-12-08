// frontend/src/components/layout/PortalShell.js — โครงหน้าแบบเรียบ (แถบบน + เนื้อหา) ของหน้าเมนูแอป (Home)
// หน้าเมนูไม่ต้อง login (แต่ละแอป login แยก — ไม่มีบัญชีกลาง) จึงไม่มีเมนูผู้ใช้ · ออกจากระบบทำในแต่ละแอป
// แอปย่อยใช้ layout/AppLayout.js (แถบบน + เมนูซ้าย + แถบล่าง แบบเดียวกับ Monitoring Device) แทน
import { Activity } from 'lucide-react';

export function PortalShell({ className = '', children }) {
  return (
    <div className={`cctv-app portal-page ${className}`}>
      <header className="home-top">
        <div className="portal-brand">
          <div className="brand-logo"><Activity /></div>
          <div className="brand-text">
            <b>MECHA PE IOT MONITOR</b>
            <span>IT • NETWORK MONITOR</span>
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
