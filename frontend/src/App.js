// frontend/src/App.js — router ของแอป (หน้าเดียว: MonitorApp) + ป้ายผู้พัฒนา · ห้าม import CSS ที่นี่ (อยู่ใน index.js)
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { APP_BASE } from './utils/config';
import { MonitorApp } from './components/MonitorApp';

export default function App() {
  return (
    <BrowserRouter basename={APP_BASE}>
      <Routes>
        <Route path="/" element={<MonitorApp />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <div className="dev-credit" aria-hidden="true">พัฒนาโดย <b>PANUWAT</b></div>
    </BrowserRouter>
  );
}
