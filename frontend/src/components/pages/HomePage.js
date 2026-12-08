// frontend/src/components/pages/HomePage.js — หน้าเมนูแอป (เปิดได้โดยไม่ต้อง login): การ์ดแอปให้เลือก (รายชื่อแอปอยู่ใน src/apps.js)
// แต่ละแอปมีบัญชีของตัวเอง — กดการ์ดแล้วแอปนั้นถาม login เอง (AppGate ใน App.js) · การ์ดบอกว่า login แอปนั้นค้างไว้หรือยัง
import { Link } from 'react-router-dom';
import { ChevronRight, LogIn, UserRound } from 'lucide-react';
import { APPS } from '../../apps';
import { useSession } from '../../utils/auth';
import { PortalShell } from '../layout/PortalShell';

function AppCard({ app }) {
  const session = useSession(app.key);
  return (
    <Link to={app.path} className="app-card" style={{ '--c': app.color }}>
      <span className="app-card-ico"><app.icon size={26} /></span>
      <span className="app-card-text">
        <b>{app.name}</b>
        <small>{app.desc}</small>
        <span className={session ? 'app-card-login on' : 'app-card-login'}>
          {session
            ? <><UserRound size={12} /> เข้าสู่ระบบแล้ว: {session.user.name}</>
            : <><LogIn size={12} /> ต้องเข้าสู่ระบบของแอปนี้</>}
        </span>
      </span>
      <ChevronRight className="app-card-go" size={18} />
    </Link>
  );
}

export function HomePage() {
  return (
    <PortalShell className="home-page">
      <main className="home-main">
        <h1>เลือกแอปที่ต้องการใช้งาน</h1>
        <p className="home-sub">แต่ละแอปมีบัญชีผู้ใช้ของตัวเอง — กดการ์ดเพื่อเข้าแอป แล้วเข้าสู่ระบบด้วยบัญชีของแอปนั้น</p>
        <div className="app-grid">
          {APPS.map((app) => <AppCard key={app.key} app={app} />)}
        </div>
      </main>
    </PortalShell>
  );
}
