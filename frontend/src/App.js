// frontend/src/App.js — router ของแอป: /login → / (เมนูแอป) → แอปย่อย (/devices, /buff-inspection) + ป้ายผู้พัฒนา · ห้าม import CSS ที่นี่ (อยู่ใน index.js)
//
// ⚠️ path ของแอปย่อยต้องตรงกับ APPS ใน src/apps.js — เพิ่มแอปใหม่แก้ทั้ง 2 ที่
// ⚠️ ทุก path ต้องให้ Apache ส่ง index.html (RewriteRule ใน config Apache) ไม่งั้นกด refresh แล้วเจอ 404
// ทุกหน้ายกเว้น /login ต้อง login ก่อน — ซ่อนหน้าอย่างเดียวไม่พอ backend ปฏิเสธ API ที่ไม่มี token อยู่แล้ว (middleware/auth.js)
import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { APP_BASE } from './utils/config';
import { setSession, getEndReason, useSession } from './utils/auth';
import { MonitorApp } from './components/MonitorApp';
import { HomePage } from './components/pages/HomePage';
import { BuffInspectionApp } from './components/pages/BuffInspectionApp';
import { LoginPage } from './components/shared/auth';

// ยังไม่ login (หรือ session หลุดระหว่างใช้) → ไปหน้า login พร้อมจำหน้าที่จะกลับมา
function RequireLogin({ children }) {
  const session = useSession();
  const location = useLocation();
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return children;
}

function LoginRoute() {
  const session = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  // อ่านครั้งเดียวตอนเปิดหน้า — เหตุผลที่หลุด (token หมดอายุ / บัญชีถูกปิด) จาก utils/api.js
  const [reason] = useState(getEndReason);
  const from = location.state?.from || '/';
  if (session) return <Navigate to={from} replace />;
  return (
    <LoginPage
      reason={reason}
      onDone={(next) => {
        setSession(next);
        navigate(from, { replace: true });
      }}
    />
  );
}

export default function App() {
  return (
    <BrowserRouter basename={APP_BASE}>
      <Routes>
        <Route path="/login" element={<LoginRoute />} />
        <Route path="/" element={<RequireLogin><HomePage /></RequireLogin>} />
        <Route path="/devices" element={<RequireLogin><MonitorApp /></RequireLogin>} />
        <Route path="/buff-inspection" element={<RequireLogin><BuffInspectionApp /></RequireLogin>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <div className="dev-credit" aria-hidden="true">พัฒนาโดย <b>PANUWAT</b></div>
    </BrowserRouter>
  );
}
