# Changelog

## [Unreleased]

### Added
- **หน้าเมนูแอป + login แยกแอป**: เปิดเว็บเจอการ์ดแอปให้เลือก (Monitoring Device ซึ่งรวม Monitor ห้อง / ตู้ ไว้ด้วย และ Monitoring Buff/Inspection) → กดเข้าแอปแล้ว login ด้วยบัญชีของแอปนั้น
  - **แต่ละแอปมีบัญชีผู้ใช้ของตัวเอง** (ตาราง `users` = Monitoring Device, `buff_users` = Buff / Inspection) — login แอปหนึ่งเข้าอีกแอปไม่ได้ backend กั้นที่ token
  - บัญชีเดิมทั้งหมดเป็นของ Monitoring Device · ADMIN คนแรกของ Buff / Inspection: `npm run user:add -- --app buff-inspection <userid> <username> "<ชื่อ>"`
  - login ค้างไว้ได้ทั้ง 2 แอปพร้อมกัน (คนละบัญชีก็ได้) · การ์ดบนหน้าเมนูบอกว่า login แอปไหนอยู่ · ออกจากระบบแอปหนึ่งไม่กระทบอีกแอป
  - Log แยกตามแอป (คอลัมน์ `logs.app`) — หน้า Log ของ Monitoring Device ไม่เห็นการแก้ที่นั่ง / แผนผังของ Buff
  - แต่ละแอปมีปุ่มกลับหน้าเมนูที่มุมซ้ายบน
  - เพิ่มแอปใหม่ได้ด้วยการเพิ่มรายการใน `frontend/src/apps.js` + route ใน `App.js`
- **Dashboard การ Sort** ในแอป Buff / Inspection: แผนผังที่นั่งพนักงาน (สีตามความเคลื่อนไหว) + ตารางยอด Sort รายคนของกะนี้ (กรองหัวคอลัมน์ / Excel)
- แอป Buff / Inspection มีแผนผังของตัวเอง (ตาราง `sort_maps` แยกจากแผนผังของ Monitoring Device): เมนู Set กด "+ แผนผัง" เพื่ออัปโหลดรูป · แผนผังย่อพอดีกรอบเป็นค่าตั้งต้น กดปุ่มมุมขวาบนเพื่อขยายเต็มความกว้าง
  - เมนู User (ADMIN) จัดการบัญชีของแอปนี้
  - ทั้งแอป (รวมหน้า login ของแอป) เป็นโทนส้ม — Monitoring Device ยังเป็นน้ำเงินเหมือนเดิม
  - ADMIN ตั้งเวลากะ และวาง / ลาก / ผูกรหัสพนักงานกับที่นั่งได้ที่เมนู Set
  - ยอดรีเซ็ตตามกะ · ตอนนี้เป็นข้อมูลตัวอย่าง — การดึงจาก AS400 รอรายละเอียดจากทีม AS400
- **เมนู Monitor ใหม่** (ปุ่ม "Monitor" ในแถบซ้าย): ดูว่าห้องกำลังรันงานอะไร และตู้มีของอะไร ในระบบเดียวกับอุปกรณ์ IT
  - แท็บตามหมวด · การ์ดนับตามสถานะ (กดกรองได้)
  - ตารางมาตรฐาน: กรองหัวคอลัมน์ / freeze / Excel
  - กดแถวเพื่อดูรายละเอียด และเปลี่ยนสถานะได้ทันที
  - หมวดห้อง: ช่อง "งานที่กำลังรัน" + สถานะ เดินงาน / เตรียมงาน / ว่าง / หยุด
  - หมวดตู้: รายการของข้างใน (เพิ่ม / แก้ในแถว / ลบ / Excel) + ช่องค้นของว่าอยู่ตู้ไหน
  - ทุกการแก้ลงหน้า Log (กิจกรรม "Monitor: ...")
- Settings → **หมวด Monitor** (ADMIN): เพิ่มหมวดเองได้ (ชื่อ, ไอคอน, ชนิด, ช่องข้อมูล, ชุดสถานะ, เปิด/ปิด)
  - ตั้งต้นมีหมวด "ห้อง" กับ "ตู้"
  - ลบได้เฉพาะหมวดที่ไม่มีรายการ
- API ใหม่ `/boards/**` (หมวด / รายการ / ของในตู้ / ค้นของ) และตาราง `monitor_categories`, `monitor_spots`, `monitor_items`
- เตรียมช่องสำหรับดึงจาก IPBASS: หมวดเลือกแหล่งข้อมูลได้ และรายการมี "รหัสอ้างอิง" — ยังไม่ดึงอัตโนมัติ
- สคริปต์ `npm run db:import-store` ย้ายข้อมูลจาก `data/store.json` เข้า MariaDB
  - รันซ้ำได้ ไม่ทับของเดิม
  - log ย้ายเฉพาะตอนตารางว่าง
  - ไม่ย้ายบัญชีผู้ใช้
- เพิ่ม `CLAUDE.md` สรุปคำสั่ง dev/build, โครงสร้าง backend 2 โหมด (MariaDB / store.json), กติกาสิทธิ์, ซิงก์ Excel และ base path สำหรับ Claude Code
- ระบบ login มาตรฐาน (ลอกจาก MECHA2_QC_GAUGE_SYSTEM): เข้าด้วยชื่อผู้ใช้ + รหัสผ่าน, **แตะบัตร (รหัสบัตร)** และ **สมัครเอง** (เลือกได้แค่ User / Common) — หน้าต่าง login มี 3 แท็บ
- role ใหม่ `ADMIN` / `USER` / `COMMON` (COMMON login ได้แต่ดูอย่างเดียว) — ดูข้อมูลยังเปิดให้ทุกคนโดยไม่ต้อง login เหมือนเดิม
- หน้า Settings → ผู้ใช้งาน เป็นตารางใหม่: เปลี่ยนสิทธิ์, เปิด/ปิดบัญชี, แก้ชื่อ/Process, ตั้งรหัสผ่านใหม่, ผูก / เปลี่ยน / ถอดบัตร
- สคริปต์ `npm run user:add | user:passwd | user:disable | user:card | user:list` (ใช้ได้ทั้งโหมด DB และโหมดไฟล์) และ `npm run db:apply`
- API ใหม่ `POST /auth/login-card`, `POST /auth/register`, `POST /auth/logout`, `PATCH /users/:userid`
- ตารางรายการ (รายการอุปกรณ์แบบ List, ประวัติ, ผู้ใช้งาน): หัวตาราง + คอลัมน์แรกค้างตอนเลื่อน, เรียง/กรองแบบ Excel ที่หัวทุกคอลัมน์ และปุ่ม **Excel (N)** ดาวน์โหลดตามตัวกรองที่เห็นอยู่ (ไฟล์ freeze หัว + คอลัมน์แรก)
- ป้าย "พัฒนาโดย กรณ์" กลางแถบบน
- ตัวอย่าง config Apache + ลำดับการติดตั้งบน server ใน README

### Changed
- **ต้อง login ก่อนใช้งานทุกแอป** (เดิมดูได้โดยไม่ login): backend ตอบ 401 ทุก API ที่ไม่มี token ยกเว้น login / สมัคร / `/health` — จอที่เปิดค้างไว้โดยไม่ login ต้อง login ใหม่ · หน้าเมนูแอปเปิดได้โดยไม่ต้อง login
- **ต่อ MariaDB จริงแล้ว** (10.3.39, ฐาน `mecha_pe_iot_monitor`)
  - สร้างตารางด้วย `db:apply`
  - ย้ายข้อมูลจาก store.json เข้าแล้ว: อุปกรณ์ 294, แผนผัง 2, log 1,390, ประวัติ ping 14,856 แถว
  - ยังไม่มีบัญชีผู้ใช้ใน DB — ต้องสร้าง ADMIN ด้วย `npm run user:add`
- **เลิกใช้ emoji ทั้งระบบ** เปลี่ยนเป็นไอคอน lucide-react:
  - ป้ายกิจกรรมในหน้า Log / ประวัติอุปกรณ์
  - Dashboard, รายการข้างแผนผัง, หน้านำเข้า Excel
- ที่ที่ใส่ไอคอนไม่ได้ เปลี่ยนเป็นป้ายข้อความ:
  - ข้อความ Telegram: `[OFFLINE]` / `[ONLINE]` / `[TEST]`
  - เทมเพลต Excel: `สำคัญ!`
  - `user:list`: `ON` / `OFF`
- **URL ใหม่ `/MECHA-PE-IOT-MONITOR/`** (เดิม `/monitoring-device/`) — API อยู่ที่ `/MECHA-PE-IOT-MONITOR/api/...` path ย่อยเหมือนเดิมทุกเส้น
- ย้ายโครงโปรเจกต์เป็นมาตรฐาน Korn Web Stack:
  - **backend:** `backend/src/*` แยกเป็น `config/`, `middleware/`, `routes/` (express.Router ต่อกลุ่ม), `services/`, `db/` (ย้ายจาก models), `utils/` (ย้ายจาก lib)
  - **error:** ทุก route ใช้ `wrap` + `AppError` และ error ตอบเป็น `{ error }` เสมอ — ข้อความไทยเหมือนเดิม
  - **DB driver:** `mariadb` เปลี่ยนเป็น `mysql2`
- frontend ย้ายจาก Vite + TypeScript + Tailwind เป็น **CRA (react-scripts 5) + React 19 + ไฟล์ `.js`**
  - หน้าตาเหมือนเดิม (คง `monitor.css`, ก๊อป reset ของ Tailwind มาเป็น `styles/preflight.css`)
  - dev เปิดที่ port 3000
- deploy: **Apache เสิร์ฟ `frontend/build` และ reverse proxy `/MECHA-PE-IOT-MONITOR/api`** ไป Express — Express ไม่เสิร์ฟหน้าเว็บ/SPA fallback แล้ว (เสิร์ฟเฉพาะ API + ไฟล์อัปโหลด)
- สิทธิ์ของ route เดิม: Editor เดิม = USER, Admin เดิม = ADMIN
- สคริปต์ seed / import ต้องตั้ง `ADMIN_SECRET` ทั้งที่ backend และตอนรันสคริปต์ (เรียกผ่าน `x-admin-secret`)
- `run-dev.bat` เปิดทั้ง backend และ frontend
- `.env.example` เพิ่ม `APP_BASE`, `JWT_SECRET`, `JWT_HOURS`, `DIVISION`, `DB_PORT`, `DB_PASSWORD` (ยังรับ `DB_PASS` เดิมได้)
- `README.md`, `docs/ARCHITECTURE.md`, `CLAUDE.md` เขียนใหม่ตามโครงใหม่

### Removed
- ระบบ login เดิม (scrypt + token ของตัวเอง): `POST /auth/setup` (สร้าง Admin คนแรกจากหน้าเว็บ), `GET /admin/mode`, `POST /users`, `PUT/DELETE /users/:id`
  - ADMIN คนแรกสร้างด้วย `npm run user:add` แทน
  - ผู้ใช้ใหม่สมัครเองแล้วให้ ADMIN ปรับสิทธิ์
- **บัญชีผู้ใช้เดิมใช้ไม่ได้** (รหัสผ่านเข้ารหัสคนละแบบ):
  - โหมด DB: ตาราง `users` เดิมถูกเปลี่ยนชื่อเป็น `users_legacy`
  - โหมดไฟล์: ย้ายไปเก็บใต้ key `users_legacy`
  - ไม่มีอะไรถูกลบ
- โหมดเปิด (ยังไม่มีผู้ใช้ + ไม่ตั้ง `ADMIN_SECRET` = ทุกคนแก้ได้)
- ไฟล์ Vite / TypeScript / Tailwind และ component UI ที่ไม่ได้ใช้ (`button`, `card`, `input`)

### Security
- รหัสผ่านเก็บด้วย bcryptjs
- token เป็น JWT อายุ `JWT_HOURS` (ค่าเริ่มต้น 12 ชม.)
- โหมด DB บังคับตั้ง `JWT_SECRET`; โหมดไฟล์สุ่มเก็บในค่าตั้ง `JWT_SIGN_KEY`
- backend ค้นผู้ใช้ทุก request — ปิดบัญชี / ลดสิทธิ์มีผลทันทีกับ token ที่ออกไปแล้ว
- login ผิดตอบข้อความเดียวกันทุกกรณี และใช้เวลาตอบเท่ากัน (เดาชื่อผู้ใช้ไม่ได้)
- จำกัดจำนวนครั้ง:
  - login นับต่อ IP + ชื่อผู้ใช้
  - บัตร / สมัคร / เปลี่ยนรหัส แยกถังกัน
- สมัครเองเป็น ADMIN ไม่ได้ (ตรวจที่ server)
- ADMIN ลดสิทธิ์หรือปิดบัญชีตัวเองไม่ได้
- รหัสบัตรเป็นความลับ:
  - ไม่อยู่ใน token, `/auth/me`, log หรือไฟล์ Excel
  - ส่งออกเฉพาะ `GET /users` (ADMIN)
- login ด้วยบัตรค้นจากรหัสบัตรอย่างเดียว ไม่ใช้รหัสพนักงาน
- ⚠️ ความเสี่ยงที่ยอมรับ: บัตรหาย / ถูกยืม = เข้าระบบได้ทันทีจนกว่าจะถอดบัตร
- ⚠️ เปลี่ยนรหัสผ่านแล้วเครื่องอื่นที่ login ไว้ยังใช้ได้จน token หมดอายุ (ระบบเดิมเตะออกทันที)
- ทดสอบ SQL กับ MariaDB จริงแล้ว (API เดิม 44 ข้อ + เมนู Monitor 30 ข้อ ผ่านทั้งหมด) และลบข้อมูลทดสอบออกแล้ว
- เมนู Monitor: server ตรวจสิทธิ์ทุกเส้น (ดู = ทุกคน, แก้รายการ = USER/ADMIN, แก้หมวด = ADMIN) และรับค่าในช่องข้อมูลเฉพาะ key ที่หมวดประกาศไว้
