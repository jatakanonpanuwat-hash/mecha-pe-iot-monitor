// frontend/src/index.js — จุดเริ่มของแอป: โหลดฟอนต์ + CSS แล้ว render <App />
import ReactDOM from 'react-dom/client';

// ฟอนต์ bundle มากับเว็บ — ไม่พึ่ง Google Fonts ตอนรัน (เครื่องในไลน์อาจไม่มีเน็ต)
import '@fontsource/noto-sans-thai/400.css';
import '@fontsource/noto-sans-thai/500.css';
import '@fontsource/noto-sans-thai/600.css';
import '@fontsource/noto-sans-thai/700.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/700.css';

// ⚠️ CSS ของทั้งแอป import ที่ไฟล์นี้ที่เดียว และลำดับนี้ห้ามสลับ
//   1. tokens     — ตัวแปรฟอนต์/สี
//   2. preflight  — reset (แทน Tailwind เดิม, อยู่ใน @layer base)
//   3. index.css  — body + ป้าย dev-credit
//   4. monitor    — หน้าตาทั้งแอป (scope ใต้ .cctv-app)
import './styles/tokens.css';
import './styles/preflight.css';
import './index.css';
import './styles/monitor.css';
import './styles/theme-amber.css'; // ธีมส้มของแอป Buff / Inspection — สร้างจาก monitor.css ด้วย scripts/gen-theme.js

import App from './App';

// ไม่ครอบ StrictMode — แอปเดิม (Vite) ไม่ได้ครอบ, effect บางตัว (ping ทั้งหมด / polling) ไม่ได้เขียนรองรับการรันซ้ำใน dev
ReactDOM.createRoot(document.getElementById('root')).render(<App />);
