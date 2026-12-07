// frontend/src/components/pages/HomePage.js — หน้าเมนูหลังเข้าสู่ระบบ: การ์ดแอปให้เลือก (รายชื่อแอปอยู่ใน src/apps.js)
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { APPS } from '../../apps';
import { useSession } from '../../utils/auth';
import { PortalShell } from '../layout/PortalShell';

export function HomePage() {
  const session = useSession();
  return (
    <PortalShell className="home-page">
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
    </PortalShell>
  );
}
