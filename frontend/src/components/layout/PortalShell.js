// frontend/src/components/layout/PortalShell.js — โครงหน้าแบบเรียบ (แถบบน + เนื้อหา) ใช้กับหน้าเมนูแอปและแอปที่ไม่ใช้ layout ของ MonitorApp
//
// ให้ครบในที่เดียว: AuthContext + ConfirmProvider (เปลี่ยนรหัสผ่านใช้ confirmDialog) + เมนูผู้ใช้ (เปลี่ยนรหัส / ออกจากระบบ)
// logout = ล้าง session แล้ว RequireLogin (App.js) พาไปหน้า login เอง
// title ส่งมา = เป็นหน้าในแอป → มีปุ่มกลับหน้าเมนูและชื่อแอปต่อท้ายแบรนด์
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, LayoutGrid } from 'lucide-react';
import { logoutApi } from '../../utils/api';
import { clearSession, setSession, useSession } from '../../utils/auth';
import { AuthContext, ChangePasswordModal, UserMenu, authValue } from '../shared/auth';
import { ConfirmProvider } from '../ui/confirm';

export function PortalShell({ title, className = '', children }) {
  const session = useSession();
  const [pwOpen, setPwOpen] = useState(false);

  const logout = () => {
    logoutApi().catch(() => {}); // แค่ให้ server log ไว้ — token เป็น JWT ล้างฝั่งเครื่องก็พอ
    clearSession();
  };

  return (
    <AuthContext.Provider value={authValue(session)}>
      <div className={`cctv-app portal-page ${className}`}>
        <ConfirmProvider>
          <header className="home-top">
            <div className="home-top-left">
              {title && (
                <Link to="/" className="home-link" title="กลับหน้าเมนูแอป">
                  <LayoutGrid size={18} />
                </Link>
              )}
              <div className="portal-brand">
                <div className="brand-logo"><Activity /></div>
                <div className="brand-text">
                  <b>MONITORING DEVICE</b>
                  <span>{title || 'IT • NETWORK MONITOR'}</span>
                </div>
              </div>
            </div>
            <UserMenu onLogout={logout} onChangePassword={() => setPwOpen(true)} />
          </header>

          {children}

          {pwOpen && (
            <ChangePasswordModal
              onDone={(next) => { setSession(next); setPwOpen(false); }}
              onClose={() => setPwOpen(false)}
            />
          )}
        </ConfirmProvider>
      </div>
    </AuthContext.Provider>
  );
}
