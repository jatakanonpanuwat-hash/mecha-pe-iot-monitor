// frontend/src/components/layout/PortalShell.js — โครงหน้าแบบเรียบ (แถบบน + เนื้อหา) ของหน้าเมนูแอป (Home)
// แอปย่อยใช้ layout/AppLayout.js (แถบบน + เมนูซ้าย + แถบล่าง แบบเดียวกับ Monitoring Device) แทน
import { Activity } from 'lucide-react';
import { useSession } from '../../utils/auth';
import { AuthContext, authValue, useAccountMenu } from '../shared/auth';
import { ConfirmProvider } from '../ui/confirm';

export function PortalShell({ className = '', children }) {
  const session = useSession();
  const account = useAccountMenu();

  return (
    <AuthContext.Provider value={authValue(session)}>
      <div className={`cctv-app portal-page ${className}`}>
        {/* ConfirmProvider อยู่ใน .cctv-app — เปลี่ยนรหัสผ่านใช้ confirmDialog */}
        <ConfirmProvider>
          <header className="home-top">
            <div className="portal-brand">
              <div className="brand-logo"><Activity /></div>
              <div className="brand-text">
                <b>MECHA PE IOT MONITOR</b>
                <span>IT • NETWORK MONITOR</span>
              </div>
            </div>
            {account.menu}
          </header>
          {children}
          {account.modal}
        </ConfirmProvider>
      </div>
    </AuthContext.Provider>
  );
}
