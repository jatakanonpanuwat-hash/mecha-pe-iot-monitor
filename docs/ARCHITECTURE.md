# โครงสร้างโค้ด & วิธีทำงานต่อ

เอกสารนี้สำหรับคนในทีมที่จะแก้ / เพิ่มฟีเจอร์ — อ่านจบแล้วควรรู้ว่าโค้ดแต่ละส่วนอยู่ที่ไหนและต้องแก้กี่ไฟล์
(วิธีติดตั้ง / รัน / นำเข้าข้อมูล ดูที่ [README.md](../README.md)) · โครงตามมาตรฐาน Korn Web Stack

## ภาพรวม

```
เบราว์เซอร์ (React CRA)
   │  GET /MECHA-PE-IOT-MONITOR/...        ──▶ Apache เสิร์ฟ frontend/build (+ RewriteRule ส่ง index.html)
   │  /MECHA-PE-IOT-MONITOR/api/...        ──▶ Apache reverse proxy ──▶ backend (Express :5000) ──▶ MariaDB หรือ data/store.json
   │                                                                     │
   │                                                                     └─ ทุก 60 วิ: ping / TCP / SNMP อุปกรณ์ทุกตัว ─▶ Telegram (เมื่อสถานะเปลี่ยน)
```

- **frontend** ไม่มี state ฝั่ง server — ดึงข้อมูลจาก API ทุก 15 วินาที (`POLL_MS` ใน `MonitorApp.js`)
- **backend** เป็นตัวเดียวที่คุยกับฐานข้อมูลและอุปกรณ์ในเครือข่าย ต้องรันบนเครื่องที่อยู่วง LAN เดียวกับอุปกรณ์
- **Express ไม่เสิร์ฟหน้าเว็บ** (ไม่มี `express.static(build)` / SPA fallback) — เสิร์ฟเฉพาะ API และไฟล์ที่อัปโหลด (`/api/uploads`)
- dev: `npm start` (port 3000) ยิง API ข้ามพอร์ตไป `REACT_APP_API_ORIGIN` (ไม่ใช้ CRA proxy)
- **APP_BASE `/MECHA-PE-IOT-MONITOR`** ต้องตรงกัน 4 ที่: `backend/config/env.js` · `frontend/src/utils/config.js` · `homepage` ใน `frontend/package.json` · config Apache

## Backend (`backend/`)

```
backend/
├── index.js              bootstrap: trust proxy, cors, json → uploads static → identify → mount routes → notFoundApi → errorHandler → start()
├── config/env.js         ค่าตั้งจาก .env ทั้งหมด (ที่เดียวที่อ่าน process.env) · โหมด DB ต้องมี JWT_SECRET ไม่งั้น exit
├── middleware/
│   ├── errorHandler.js   AppError(ข้อความ, status), wrap(), errorHandler (500 = ข้อความกลาง), notFoundApi (404 JSON)
│   ├── auth.js           identify (อ่าน token / x-admin-secret ทุก request) · requireLogin / requireEditor / requireAdmin · actorName
│   └── rateLimit.js      จำกัดจำนวนครั้ง (login / บัตร / สมัคร) — เขียนเอง ไม่ใช้ package
├── services/
│   ├── auth.js           pure: bcryptjs hash/verify, JWT sign/verify, publicUser, normalizeRfid, ROLES · initSecret (โหมดไฟล์)
│   ├── boards.js         pure: กติกาเมนู Monitor (หมวดตั้งต้น ห้อง/ตู้, clean/validate หมวด / รายการ / ของ)
│   ├── checks.js         ตรวจอุปกรณ์ 1 ครั้ง: ping / TCP / SNMP
│   ├── monitor.js        รอบตรวจอัตโนมัติ + ตัดสินสถานะ online / warning / offline
│   ├── telegram.js       แจ้งเตือน Telegram (รวมทั้งรอบเป็นข้อความเดียว)
│   ├── xlsx-sync.js      นำเข้ากล้องจาก Excel + เฝ้าไฟล์ซิงก์อัตโนมัติ
│   ├── xlsx-template.js  สร้างเทมเพลต Excel กรอกข้อมูลกล้อง (คอลัมน์ต้องตรงกับ toDevice ใน utils/xlsx.js)
│   ├── network.js        สถานะเน็ต / WiFi / IP ของ server (แถบล่างของเว็บ)
│   ├── apps.js           pure: รายชื่อแอป + แอปไหนเป็นเจ้าของ API path ไหน (login แยกแอป — appOfPath)
│   ├── sort.js           pure: กะทำงาน (currentShift) + ตรวจข้อมูลที่นั่ง (cleanSeat)
│   └── sortSync.js       ดึงยอด Sort ของกะจากต้นทาง (SORT_SOURCE: mock / as400 / off) ตามรอบ เก็บใน RAM
├── db/
│   ├── pool.js           mysql2 pool (สร้างตอนใช้ครั้งแรก, timezone +07:00) + query() / bulkInsert()
│   ├── memory.js         โหมดไม่มี DB: ข้อมูลใน RAM + บันทึกลง data/store.json ทุก 3 วิ
│   ├── schema.js         สร้างตาราง / เติมคอลัมน์ / ย้ายข้อมูล CCTV เดิม / ตาราง users (รันทุกครั้งที่เริ่ม)
│   ├── migrate.js        npm run db:apply (รัน schema.js ครั้งเดียวแล้วจบ)
│   ├── users.js          ผู้ใช้ + logAction (มีแค่ findByUsernameWithPassword ที่อ่านรหัสผ่าน)
│   ├── devices.js        อุปกรณ์
│   ├── maps.js           แผนผัง
│   ├── logs.js           ประวัติการทำงาน + สถิติ Dashboard
│   ├── history.js        ผลตรวจรายชั่วโมง (กราฟ uptime)
│   ├── snapshots.js      สแนปช็อตรายการอุปกรณ์รายปี
│   ├── catalog.js        รายการ ประเภท / สถานะ / โซน
│   ├── settings.js       ค่าตั้งระบบ (key/value) + ค่าเริ่มต้น
│   ├── tutorials.js      รายการคู่มือ (เก็บเป็น JSON ในค่าตั้ง TUTORIALS — ไม่มีตาราง)
│   ├── monitorBoards.js  เมนู Monitor: monitor_categories / monitor_spots / monitor_items (fields / states / data เป็น JSON ใน LONGTEXT)
│   ├── sortMaps.js       แผนผังของแอป Buff / Inspection (ตาราง sort_maps — แยกจาก maps ของ Monitoring Device)
│   └── sortSeats.js      ที่นั่งพนักงานของ Dashboard การ Sort (ตาราง sort_seats) — ยอด Sort ไม่มีตาราง อยู่ใน RAM ของ services/sortSync.js
├── routes/               HTTP API — express.Router() ต่อกลุ่ม mount ที่ `${APP_BASE}/api/<กลุ่ม>`
│   ├── auth.js           /auth/login, /auth/login-card, /auth/register, /auth/me, /auth/password, /auth/logout
│   ├── users.js          /users (ADMIN ทั้งไฟล์)
│   ├── devices.js        /devices/**
│   ├── import.js         /import/xlsx/**
│   ├── monitor.js        /monitor/**
│   ├── catalog.js        /catalog/**
│   ├── maps.js           /maps/**
│   ├── tutorials.js      /tutorials/** (ไฟล์อยู่ใน uploads/tutorial-*)
│   ├── monitorBoards.js  /boards/** — เมนู Monitor (คนละเรื่องกับ /monitor ที่เป็นวงตรวจ ping)
│   ├── sort.js           /sort/** — Dashboard การ Sort ของแอป Buff / Inspection
│   ├── system.js         /health, /network, /admin/check      ┐ 3 ไฟล์นี้ mount ที่ `${APP_BASE}/api` ตรง ๆ
│   ├── logs.js           /logs/**, /stats/events               │ เพราะมีหลาย prefix
│   └── settings.js       /settings, /telegram/**               ┘
├── utils/
│   ├── xlsx.js           ตัวอ่านไฟล์ .xlsx (ไม่ใช้ package)
│   ├── xlsx-writer.js    ตัวเขียนไฟล์ .xlsx (ไม่ใช้ package)
│   └── uploads.js        รับไฟล์อัปโหลด (multer) + บันทึก/ลบใน uploads/
├── scripts/              สคริปต์ที่รันด้วยมือ
│   ├── store-to-db.js        npm run db:import-store — ย้าย data/store.json เข้า MariaDB (INSERT IGNORE รันซ้ำได้, ไม่ย้าย users)
│   ├── user.js               npm run user:add | user:passwd | user:disable | user:card | user:list (เขียน store ตรง — โหมดไฟล์ต้องปิด backend ก่อน)
│   ├── seed-mock.js          npm run seed          ┐ เรียก API ของ backend ที่รันอยู่
│   ├── import-from-sheet.js  npm run import:sheet  │ ด้วย header x-admin-secret
│   └── import-from-xlsx.js   npm run import:xlsx   ┘ (ต้องตั้ง ADMIN_SECRET)
├── data/                 store.json + ไฟล์ Excel ประจำโปรเจกต์ — ถูก .gitignore แต่ไฟล์ mock ถูก force-add ไว้แล้ว (อย่าลบ/สร้างใหม่โดยไม่ตั้งใจ)
└── uploads/              รูปแผนผัง / ไอคอน / คู่มือที่อัปโหลด — เหมือน data/ (ภาพแผนผังจริงถูก force-add ไว้)
```

### ทิศทางการเรียกกัน

```
routes/  ──▶  services/  ──▶  db/<ชนิดข้อมูล>.js  ──▶  db/pool.js หรือ db/memory.js
   └──────────────────────────▶ db/<ชนิดข้อมูล>.js
```

- **routes** รับ request, ตรวจ input, เรียก db/services, ตอบ JSON — ไม่เขียน SQL เอง
- **db/<ชนิดข้อมูล>.js** เป็นที่เดียวที่แตะ `query()` และ `mem` — ทุกฟังก์ชันมี 2 ทาง: `if (!USE_DB) { ...mem... }` กับ SQL
- **services** ไม่ require routes; db ไม่ require services (ยกเว้น `services/auth.initSecret` อ่านค่าตั้งผ่าน db/settings และ `services/apps.js` ที่เป็น pure ไม่แตะ db — db/users.js, db/logs.js ใช้)
- ข้อยกเว้นเดียว: `db/catalog.js` ↔ `db/devices.js` เรียกกันไปมา — catalog จึง `require('./devices')` *ในฟังก์ชัน* แทนด้านบนไฟล์ (กัน require วน) ถ้าเพิ่มคู่แบบนี้อีกให้ทำแบบเดียวกัน

### กติกาที่ต้องรู้

1. **ทุกการเปลี่ยนข้อมูลต้องทำทั้ง 2 โหมด** — MariaDB และไฟล์ (`mem`) ทดสอบโหมดไฟล์ได้ง่ายสุด: ไม่ต้องมี `.env`
2. **handler**: `router.get('/', wrap(async (req, res) => { … res.json(x); }))` — `wrap` แค่ส่ง error เข้า `next` ไม่ได้ตอบให้
3. **error ที่ผู้ใช้เห็น**: `throw new AppError('ข้อความไทย', 400)` เท่านั้น (ลำดับ ข้อความ ก่อน status) — error อื่นตอบ 500 ข้อความกลาง ไม่หลุดข้อความ SQL · หน้าเว็บแสดง `error` ตรง ๆ
4. **สิทธิ์**: `requireEditor` (USER/ADMIN — เพิ่ม/แก้/ลบอุปกรณ์, ping ทั้งหมด) หรือ `requireAdmin` (ตั้งค่า, แผนผัง, นำเข้า, คู่มือ, ผู้ใช้) จาก `middleware/auth.js` — `identify` ค้นผู้ใช้ใน store ทุก request (ปิดบัญชี/ลดสิทธิ์มีผลทันที) · `x-admin-secret` = ADMIN
5. **ชื่อผู้แก้** ไม่ต้องรับจาก client: `identify` ใส่ `req.body.employee_id / employee_name` จากบัญชีที่ login ให้แล้ว (log ใช้ `actorName(req)`)
6. **รหัสบัตร (rfid) เป็นความลับ** — ไม่อยู่ใน token / `/auth/me` / `publicUser` / log / Excel · ส่งออกเฉพาะ `GET /users` (ADMIN)
7. **บันทึก Log** ทุกครั้งที่ข้อมูลเปลี่ยนด้วย `addLog({ action, device_id, details, ... })`
8. **IP / hostname** ที่จะส่งเข้าคำสั่ง ping ต้องผ่าน `HOST_RE` (services/checks.js) เสมอ
9. SQL: parameterize เสมอ · ชื่อคอลัมน์ที่ต่อ SQL ตรง ๆ ต้อง whitelist (เช่น `UPDATABLE` ใน db/users.js, `DEVICE_FIELDS`)
10. ทุกไฟล์บรรทัดแรกบอก path + หน้าที่ · comment ภาษาไทย อธิบาย *ทำไม* ไม่ใช่ *ทำอะไร* · ใช้ ⚠️ กับจุดที่ต้องแก้หลายที่พร้อมกัน

## Frontend (`frontend/src/`)

```
src/
├── index.js                  โหลดฟอนต์ + CSS (tokens → preflight → index.css → monitor.css) แล้ว render
├── App.js                    BrowserRouter basename={APP_BASE} · / (HomePage เมนูแอป ไม่ต้อง login) → /devices (MonitorApp — รวม Monitor ห้อง / ตู้ ไว้ในแอปเดียว), /buff-inspection (BuffInspectionApp — Dashboard การ Sort) · AppGate กั้นแต่ละแอปด้วยหน้า login ของแอปนั้น (login แยกแอป) · ป้าย dev-credit
├── apps.js                   รายชื่อแอปบนหน้าเมนู (ชื่อ / คำอธิบาย / ไอคอน / path)
├── index.css                 body + ป้าย dev-credit
├── styles/
│   ├── tokens.css            ตัวแปรฟอนต์/สี
│   ├── preflight.css         reset ของ Tailwind v4 ที่ก๊อปมา (monitor.css อิงค่าตั้งต้นพวกนี้ — ห้ามลบ)
│   └── monitor.css           สไตล์ทั้งแอป (class อยู่ใต้ .cctv-app) — popover ตัวกรอง .mc-colf อยู่นอก .cctv-app เพราะ render ใน body
├── utils/
│   ├── config.js             API_ORIGIN, APP_BASE, API_BASE
│   ├── api.js                ฟังก์ชันเรียก API ทั้งหมด (แนบ Bearer token ให้เอง, 401 = ล้าง session อย่างเดียว)
│   ├── auth.js               session { token, user } ใน localStorage · useSession / isAdmin / canEdit / ROLES
│   ├── exportExcel.js        ดาวน์โหลดตารางเป็น .xlsx ตามตัวกรอง (write-excel-file โหลดตอนกด)
│   └── monitor.js            helper เล็ก ๆ ของข้อมูลอุปกรณ์ (isPlaced, needsPlacement, formatAgo)
└── components/
    ├── MonitorApp.js         ตัวหลัก: ถือ state ทั้งหมด (อุปกรณ์, แผนผัง, หน้าปัจจุบัน, modal, session) แล้วส่งลงไป
    ├── layout/               โครงหน้าจอ: TopBar, Rail (เมนูซ้าย), SlidePanel (รายการข้างแผนผัง), BottomBar
    ├── map/                  แผนผัง: Viewer, PlacePanel, DirectionDial, ExportMapDialog + exportMapImage + exportLayout
    ├── devices/              ฟอร์มและหน้าต่างอุปกรณ์: DeviceModal, AddDeviceModal, DeviceHistory (กราฟ), ExportCsvDialog + ช่องกรอกร่วม
    ├── pages/                หน้าเต็มจอ: Dashboard, ตารางอุปกรณ์, Monitor (BoardsPage — ห้อง/ตู้), Log, Tutorial (คู่มือ), Settings
    ├── sort/                 แอป Buff / Inspection: SeatMap (แผนผัง + หมุดที่นั่ง ลากได้), SortDashboard, SortSettings (เวลากะ + วางที่นั่ง)
    ├── boards/               เมนู Monitor: SpotModal (รายละเอียด / แก้ / ของในตู้), boardUi (ไอคอนหมวด, ป้ายสถานะ)
    ├── settings/             ส่วนย่อยของหน้า Settings: จัดการรายการ, Excel, ผู้ใช้งาน (Users.js), หมวด Monitor (BoardCategories.js), Telegram, Ping ทั้งหมด
    ├── shared/               ใช้หลายที่: auth (login 3 แท็บ / เมนูผู้ใช้ / context สิทธิ์), catalog (ไอคอน/สี/ป้ายสถานะ), ExportButton, ColumnChart
    ├── table/                ตัวกรอง/เรียงหัวคอลัมน์แบบ Excel: useDataTable + ColumnFilter + dataTable (pure, มี test)
    └── ui/confirm.js         กล่องยืนยัน confirmDialog()
```

- ข้อมูลไหลทางเดียว: `MonitorApp` โหลดผ่าน `utils/api.js` → ส่ง props ลงไป → ลูกเรียก callback ขึ้นมาเมื่อต้องการแก้
- ข้อมูลที่ทุกที่ใช้ส่งผ่าน context แทน props: `useCatalog()` (shared/catalog.js), `useAuth()` (shared/auth.js)
- ซ่อนปุ่มตามสิทธิ์ด้วย `useAuth()` → `canEdit` (USER/ADMIN) / `isAdmin` — backend ตรวจสิทธิ์ซ้ำเสมอ ซ่อนปุ่มอย่างเดียวไม่พอ
- login แยกแอป (บัญชี / session / token แยกกัน): token หมดอายุ / บัญชีถูกปิดระหว่างใช้งาน → `api.js` ล้าง session ของแอปนั้นพร้อมเหตุผล → `AppGate` (App.js) แสดงหน้า login ของแอปที่โชว์เหตุผลนั้น
- backend: `requireApiLogin` (middleware/auth.js) ตอบ 401 ทุก `/api` ที่ไม่มี token ยกเว้น `/auth/*`, `/health` — เส้นสาธารณะใหม่ต้องใส่ใน `PUBLIC_PATHS`
- ไฟล์อัปโหลดเก็บ URL เป็น `/api/uploads/x` → แสดงผ่าน `resolveUploadUrl()` (shared/catalog.js) ที่ต่อ API_ORIGIN + APP_BASE

### ตารางรายการ (มาตรฐานทุกตาราง)

ตารางที่แสดงรายการ (List อุปกรณ์, ประวัติ, ผู้ใช้งาน) ต้องมีครบ 3 อย่าง:

1. ครอบ `<div className="table-wrap"><table>` → หัวตาราง + คอลัมน์แรกค้าง
2. `const dt = useDataTable(rowsที่กรองแล้ว, COLS)` → หัวคอลัมน์ใช้ `dt.th('key', 'ชื่อ')`, แสดง `dt.rows`, วาง `<FilterBar dt={dt} />` เหนือตาราง
3. `<ExportButton name title filter={describeFilter([...])} columns={EXCEL_COLS} rows={dt.rows} />` — **ห้ามใส่ข้อมูลลับ** (รหัสบัตร, snmp_community, token) ใน columns

## สูตรงานที่เจอบ่อย

### เพิ่ม API ใหม่
1. เพิ่ม route ในไฟล์ที่ตรงกลุ่มใน `backend/routes/` (กลุ่มใหม่: สร้าง `express.Router()` ไฟล์ใหม่ แล้ว `app.use(\`${API}/<กลุ่ม>\`, …)` ใน `index.js` ก่อน `notFoundApi`)
2. งานอ่าน-เขียนข้อมูลใส่ใน `backend/db/<ชนิดข้อมูล>.js` (ทั้ง 2 โหมด)
3. เพิ่มฟังก์ชันเรียกใน `frontend/src/utils/api.js`
4. เพิ่มแถวในตาราง API ของ README

### เพิ่มฟิลด์ให้อุปกรณ์ (เช่น "วันหมดประกัน")
1. `backend/db/schema.js` → `DEVICE_COLUMNS` (MariaDB เติมคอลัมน์ให้เองตอน restart)
2. `backend/db/devices.js` → `DEVICE_FIELDS` (ไม่ใส่ = API ทิ้งค่านี้)
3. ถ้าเป็นตัวเลข/boolean: แปลงใน `normalizeDevice()`
4. ช่องกรอกใน `components/devices/DeviceModal.js` (+ `AddDeviceModal.js`, `map/PlacePanel.js` ถ้าต้องกรอกตอนเพิ่ม)
5. คอลัมน์ใน `pages/DeviceTablePage.js` (`listColumns()` — ทั้งตัวกรองหัวคอลัมน์และ Excel)

### เพิ่มค่าตั้งระบบ
1. ค่าเริ่มต้นใน `SETTING_DEFAULTS` (`backend/db/settings.js`)
2. ถ้าหน้าเว็บต้องอ่าน/แก้: เพิ่มใน `PUBLIC_SETTINGS` (`backend/routes/settings.js`) — **ห้ามใส่ค่าลับ**
3. ช่องกรอกใน `components/pages/SettingsPage.js`

### เพิ่มวิธีตรวจอุปกรณ์ (เช่น HTTP)
1. เขียนฟังก์ชันตรวจใน `backend/services/checks.js` คืน `{ alive, latency }` แล้วเพิ่มใน `CHECK_METHODS`, `runCheck`, `checkMethodLabel`
2. รายการที่ยอมรับใน `pickDeviceFields()` (`db/devices.js`)
3. ตัวเลือกใน `frontend/src/components/devices/CheckMethodFields.js`

### เพิ่มหน้าใหม่ในเมนูซ้าย
1. สร้างไฟล์ใน `frontend/src/components/pages/`
2. เพิ่มปุ่มใน `layout/Rail.js`
3. เพิ่มเงื่อนไขแสดงหน้าใน `MonitorApp.js` (ค้นคำว่า `page === 'logs'`)

### เพิ่มแอปใหม่บนหน้าเมนู
1. สร้าง component ของแอปใน `components/pages/` ห่อด้วย `<AppLayout subtitle items page onPage>` (`layout/AppLayout.js` — แถบบน + เมนูไอคอนซ้าย + แถบล่าง แบบเดียวกับ Monitoring Device, ให้ AuthContext / ConfirmProvider ครบ) ดูตัวอย่าง `pages/BuffInspectionApp.js` · กลุ่มเฉพาะแอปบนแถบล่างส่งผ่าน prop `bottom`
2. เพิ่มรายการใน `frontend/src/apps.js` (key, path, name, desc, icon จาก lucide, color)
3. เพิ่ม `<Route path="..." element={<AppGate key="<key>" app="<key>">...</AppGate>} />` ใน `App.js` — path / key ต้องตรงกับ apps.js
4. login แยกแอป (backend): เพิ่ม key ใน `APPS` ของ `backend/services/apps.js` + prefix API ของแอปใน `appOfPath` · ตารางผู้ใช้ใน `USER_TABLES` (`db/users.js`) + ชื่อตารางใน `initUsersTable` (`db/schema.js`) + key ใน `db/memory.js` (mem + storeSnapshot + loadStore)
5. API ของแอป: ทำตาม "เพิ่ม API ใหม่" โดยวางใต้ prefix ของแอป · `addLog({ app: '<key>', ... })` · ADMIN คนแรก: `npm run user:add -- --app <key> ...`

### ต่อยอด Sort จาก AS400 (ยังไม่ได้ทำ)
1. ค่าเชื่อมต่อ (host / user / password / library) ใส่ใน `backend/config/env.js` + `.env.example` — ห้ามใส่ในค่าตั้งที่หน้าเว็บอ่านได้
2. เขียน `fetchFromAs400(shift)` ใน `backend/services/sortSync.js` ให้คืน `[{ staff_code, staff_name?, qty, last_at }]` เป็นยอดรวมช่วง `shift.start` - `shift.end`
3. ตั้ง `SORT_SOURCE=as400` ใน `.env` ของเครื่อง server — หน้าเว็บไม่ต้องแก้

### เพิ่มหมวด Monitor ใหม่ (เช่น "เครื่องจักร")
ไม่ต้องแก้โค้ด — ADMIN เพิ่มที่ Settings → หมวด Monitor (ชื่อ / ไอคอน / ชนิด / ช่องข้อมูล / สถานะ)
- ไอคอนใหม่: เพิ่มใน `BOARD_ICONS` (`frontend/src/components/boards/boardUi.js`)
- สีใหม่: ต้องเพิ่มทั้ง `COLORS` (`backend/services/boards.js`), `COLOR_LABEL` (boardUi.js) และ CSS `.board-state.<สี>` / `.board-dot.<สี>` ใน `monitor.css`
- ดึงจาก IPBASS (ยังไม่ทำ): หมวดมี `source = ipbass` และรายการมี `source_ref` เตรียมไว้ — ยิงด้วย raw fetch ตามกฎใน global CLAUDE.md แล้วส่งค่าที่แปลงแล้วเข้า `PUT /boards/spots/:id`

### ห้ามใช้ emoji
Korn สั่ง: ไม่มี emoji ในหน้าเว็บ / ข้อความ / Telegram / เทมเพลต Excel — ไอคอนใช้ `lucide-react` (ที่ใส่ไอคอนไม่ได้ใช้ป้ายข้อความ เช่น `[OFFLINE]`)

## ทดสอบก่อนส่งงาน

```
cd frontend && set CI=true && npm run build     # warning = error ต้องผ่าน
cd frontend && set CI=true && npm test          # test ของ components/table/dataTable
cd backend  && npm run dev                      # เปิดได้ ไม่มี error ใน console
```

แล้วลองใช้ฟีเจอร์ที่แก้ในหน้าเว็บจริง โดย login เป็น COMMON / USER / ADMIN (ไม่ login = เข้าได้แค่หน้า login)
ทดสอบด้วยข้อมูลแยก: `STORE_FILE=<ไฟล์ชั่วคราว>` + `npm run user:add` (ปิด backend ก่อน) แล้วค่อยเปิด backend · อย่าเขียนทับ `backend/data/store.json` ที่อยู่ใน git
