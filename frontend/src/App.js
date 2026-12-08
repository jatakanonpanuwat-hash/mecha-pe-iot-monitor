// frontend/src/App.js — router ของแอป: / (เมนูแอป — เปิดได้เลย) → แอปย่อย (/devices, /buff-inspection) แต่ละแอป login แยก + ป้ายผู้พัฒนา
// ห้าม import CSS ที่นี่ (อยู่ใน index.js)
//
// ⚠️ path และ key ของแอปย่อยต้องตรงกับ APPS ใน src/apps.js — เพิ่มแอปใหม่แก้ทั้ง 2 ที่
// ⚠️ ทุก path ต้องให้ Apache ส่ง index.html (RewriteRule ใน config Apache) ไม่งั้นกด refresh แล้วเจอ 404
// login แยกแอป: AppGate แสดงหน้า login ของแอปนั้นแทนตัวแอปจนกว่าจะ login — ซ่อนหน้าอย่างเดียวไม่พอ
// backend ปฏิเสธ API ที่ไม่มี token และ token ของแอปอื่นอยู่แล้ว (middleware/auth.js)
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { APP_BASE } from './utils/config';
import { getEndReason, setCurrentApp, setSession, useSession } from './utils/auth';
import { APPS } from './apps';
import { MonitorApp } from './components/MonitorApp';
import { HomePage } from './components/pages/HomePage';
import { BuffInspectionApp } from './components/pages/BuffInspectionApp';
import { LoginPage } from './components/shared/auth';

// ตั้งแอปปัจจุบัน (utils/api.js ใช้ token ของแอปนี้) แล้วกั้นด้วยหน้า login ของแอปนั้น
// ⚠️ setCurrentApp ต้องเรียกก่อนลูก render — ลูกอ่าน session / ยิง API ตั้งแต่ render แรก
function AppGate({ app, children }) {
  setCurrentApp(app);
  const session = useSession(app);
  if (!session) {
    return (
      <LoginPage
        app={APPS.find((a) => a.key === app)}
        reason={getEndReason(app)}
        onDone={(next) => setSession(next, app)}
      />
    );
  }
  return children;
}

export default function App() {
  return (
    <BrowserRouter basename={APP_BASE}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        {/* ลิงก์ /login เดิม (ก่อนแยก login แอป) → หน้าเมนู */}
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="/devices" element={<AppGate key="devices" app="devices"><MonitorApp /></AppGate>} />
        <Route path="/buff-inspection" element={<AppGate key="buff-inspection" app="buff-inspection"><BuffInspectionApp /></AppGate>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <div className="dev-credit" aria-hidden="true">พัฒนาโดย <b>PANUWAT</b></div>
    </BrowserRouter>
  );
}
