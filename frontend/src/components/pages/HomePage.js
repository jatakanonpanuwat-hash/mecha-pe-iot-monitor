// frontend/src/components/pages/HomePage.js — หน้าเมนูหลังเข้าสู่ระบบ: การ์ดแอปให้เลือก (รายชื่อแอปอยู่ใน src/apps.js)
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ChevronRight } from 'lucide-react';
import { APPS } from '../../apps';
import { logoutApi } from '../../utils/api';
import { clearSession, setSession, useSession } from '../../utils/auth';
import { AuthContext, ChangePasswordModal, UserMenu, authValue } from '../shared/auth';
import { ConfirmProvider } from '../ui/confirm';

export function HomePage() {
  const session = useSession();
  const [pwOpen, setPwOpen] = useState(false);

  // logout = ล้าง session แล้ว RequireLogin (App.js) พาไปหน้า login เอง
  const logout = () => {
    logoutApi().catch(() => {}); // แค่ให้ server log ไว้ — token เป็น JWT ล้างฝั่งเครื่องก็พอ
    clearSession();
  };

  return (
    <AuthContext.Provider value={authValue(session)}>
      <div className="cctv-app portal-page home-page">
        {/* ConfirmProvider อยู่ใน .cctv-app — เปลี่ยนรหัสผ่านใช้ confirmDialog */}
        <ConfirmProvider>
          <header className="home-top">
            <div className="portal-brand">
              <div className="brand-logo"><Activity /></div>
              <div className="brand-text">
                <b>MONITORING DEVICE</b>
                <span>IT • NETWORK MONITOR</span>
              </div>
            </div>
            <UserMenu onLogout={logout} onChangePassword={() => setPwOpen(true)} />
          </header>

          <main className="home-main">
            <h1>เลือกแอปที่ต้องการใช้งาน</h1>
            <p className="home-sub">สวัสดี {session?.user?.name} — กดการ์ดเพื่อเข้าแอป</p>
            <div className="app-grid">
              {APPS.map((app) => (
                <Link key={app.key} to={app.path} className="app-card" style={{ '--c': app.color }}>
                  <span className="app-card-ico"><app.icon size={26} /></span>
                  <span className="app-card-text">
                    <b>{app.name}</b>
                    <small>{app.desc}</small>
                  </span>
                  <ChevronRight className="app-card-go" size={18} />
                </Link>
              ))}
            </div>
          </main>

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
