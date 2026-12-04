// frontend/src/utils/config.js — ค่าคงที่ที่ต้องตรงกับ backend
//
// dev: REACT_APP_API_ORIGIN=http://localhost:5000 (.env.development) — ยิงข้ามพอร์ตไป backend ตรง ๆ
// production: ว่าง = origin เดียวกับหน้าเว็บ (Apache reverse proxy <APP_BASE>/api ไป Express)
export const API_ORIGIN = (process.env.REACT_APP_API_ORIGIN || '').replace(/\/+$/, '');

// ⚠️ ต้องตรงกับ APP_BASE ใน backend/config/env.js, homepage ใน frontend/package.json และ config Apache
//    (ใช้เป็น basename ของ BrowserRouter ใน App.js ด้วย)
export const APP_BASE = '/MECHA-PE-IOT-MONITOR';

export const API_BASE = `${API_ORIGIN}${APP_BASE}/api`;
