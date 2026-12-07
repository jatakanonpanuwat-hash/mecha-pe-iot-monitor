// frontend/src/components/layout/AppLayout.js — โครงแอปแบบเดียวกับ Monitoring Device: แถบบน (TopBar) + เมนูไอคอนซ้าย + พื้นที่หลัก + แถบล่าง (BottomBar)
//
// ใช้กับแอปย่อยที่ไม่ใช่ MonitorApp (MonitorApp มี Rail ของตัวเองเพราะปุ่ม Map ผูกกับแผงข้าง)
// items = [{ key, icon, label, title, adminOnly }] — adminOnly ซ่อนปุ่มอย่างเดียว หน้า/ API ต้องเช็คสิทธิ์เองด้วย
// ให้ context ครบ: AuthContext (useAuth) + ConfirmProvider (confirmDialog) — ลูกใช้ได้เลย
import cn from 'clsx';
import { useSession } from '../../utils/auth';
import { AuthContext, authValue, useAccountMenu } from '../shared/auth';
import { ConfirmProvider } from '../ui/confirm';
import { BottomBar } from './BottomBar';
import { TopBar } from './TopBar';

export function AppLayout({ title, subtitle, icon, color, items, page, onPage, connected, bottom, children }) {
  const session = useSession();
  const auth = authValue(session);
  const account = useAccountMenu();

  return (
    <AuthContext.Provider value={auth}>
      <div className="cctv-app">
        <ConfirmProvider>
          <TopBar title={title} subtitle={subtitle} icon={icon} color={color} userMenu={account.menu} />
          <nav className="rail">
            {items.filter((it) => !it.adminOnly || auth.isAdmin).map((it) => (
              <button
                key={it.key}
                className={cn('rail-btn', page === it.key && 'active')}
                title={it.title || it.label}
                onClick={() => onPage(it.key)}
              >
                <it.icon />
                <span>{it.label}</span>
              </button>
            ))}
          </nav>
          <main className="main-area">{children}</main>
          <BottomBar connected={connected}>{bottom}</BottomBar>
          {account.modal}
        </ConfirmProvider>
      </div>
    </AuthContext.Provider>
  );
}
