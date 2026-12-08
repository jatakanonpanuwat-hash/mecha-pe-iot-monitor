# MECHA PE IoT Monitor (Monitoring Device)

ระบบบันทึกอุปกรณ์ IT / เครือข่าย (CCTV, Switch, AP, Server, ...) แสดงเป็นหมุดบนแผนผัง และตรวจสถานะอัตโนมัติ (ping / TCP / SNMP)
โครงตามมาตรฐาน Korn Web Stack: `backend` (Node/Express CommonJS + MariaDB ผ่าน mysql2 หรือโหมดไฟล์) กับ `frontend` (React CRA) — Apache เสิร์ฟหน้าเว็บ + reverse proxy API

## โครงสร้าง

```
MECHA_PE_IOT_MONITOR/
├── backend/                 Node.js + Express API (port 5000)
│   ├── index.js             bootstrap: middleware → mount routes → notFoundApi → errorHandler → listen
│   ├── config/env.js        ค่าตั้งจาก .env ทั้งหมด (ที่เดียวที่อ่าน process.env)
│   ├── middleware/          errorHandler (AppError, wrap), auth (สิทธิ์), rateLimit
│   ├── routes/              HTTP API แยกตามกลุ่ม (mount ที่ /MECHA-PE-IOT-MONITOR/api/<กลุ่ม>)
│   ├── services/            ตรวจอุปกรณ์, monitor, Telegram, ซิงก์ Excel, login (JWT/bcrypt), สถานะเครือข่าย
│   ├── db/                  MariaDB pool / โหมดไฟล์ / schema + อ่าน-เขียนข้อมูลแต่ละชนิด (ทั้ง 2 โหมด)
│   ├── utils/               อ่าน-เขียน .xlsx, รับไฟล์อัปโหลด
│   ├── scripts/             seed / import / user (npm run ...)
│   └── .env.example         ค่าตั้งทั้งหมดพร้อมคำอธิบาย
├── frontend/                React (CRA) — homepage /MECHA-PE-IOT-MONITOR
│   └── src/
│       ├── index.js, App.js       จุดเริ่ม + router (/ เมนูแอป → /devices, /buff-inspection — login แยกแอป)
│       ├── apps.js                รายชื่อแอปบนหน้าเมนู
│       ├── components/            MonitorApp + layout/ map/ devices/ pages/ settings/ shared/ table/ ui/
│       ├── utils/api.js           ฟังก์ชันเรียก API ทั้งหมด
│       ├── utils/auth.js          session ของการ login
│       └── styles/monitor.css     สไตล์ทั้งแอป
├── docs/ARCHITECTURE.md     อธิบายโครงสร้างโค้ด + วิธีเพิ่มฟีเจอร์ (อ่านก่อนแก้โค้ด)
└── gas/Code.gs              Google Apps Script template (log ลง Sheet)
```

**คนในทีมที่จะแก้โค้ด เริ่มอ่านที่ [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**

URL ของเว็บ: **`http://<server>/MECHA-PE-IOT-MONITOR/`** — base path นี้ต้องตรงกัน 4 ที่ (มีคอมเมนต์ ⚠️ ทุกที่):
`backend/config/env.js` (`APP_BASE`) · `frontend/src/utils/config.js` · `homepage` ใน `frontend/package.json` · config Apache

## เริ่มใช้งาน (เครื่อง dev)

```
cd backend
npm install
npm run dev              # http://localhost:5000/MECHA-PE-IOT-MONITOR/api/health

cd frontend
npm install
npm start                # http://localhost:3000/MECHA-PE-IOT-MONITOR/
```

หรือดับเบิลคลิก `run-dev.bat` ที่ root (เปิด backend + frontend คนละหน้าต่าง)

- frontend ตอน dev ยิง API ข้ามพอร์ตไป `http://localhost:5000` ตามค่า `REACT_APP_API_ORIGIN` ใน `frontend/.env.development` (ไม่ใช้ CRA proxy)
- ตรวจ build: `cd frontend && set CI=true && npm run build` (warning = error) · test: `npm test`

### รันแบบไม่ใช้ .env (โหมดไฟล์)

backend รันได้เลยโดยไม่ต้องสร้าง `.env` — ถ้าไม่มีค่า `DB_USER`/`DB_NAME` จะเก็บข้อมูลในไฟล์ **`backend/data/store.json`** (บันทึกอัตโนมัติทุก 3 วินาทีเมื่อมีการเปลี่ยน, restart แล้วข้อมูลยังอยู่)

- เปลี่ยนที่เก็บไฟล์ได้ด้วย env `STORE_FILE=path` หรือปิดด้วย `STORE_FILE=off` (ข้อมูลหายเมื่อ restart)
- ไม่ตั้ง `JWT_SECRET` ได้ในโหมดนี้ — ระบบสุ่ม key แล้วเก็บไว้ในค่าตั้ง `JWT_SIGN_KEY` ของ store เอง
- ล้างข้อมูลทั้งหมด: ปิด backend แล้วลบ `backend/data/store.json`
- nodemon ตั้งให้ข้าม `data/` `uploads/` แล้ว (ใน `package.json`) ไม่งั้นจะ restart วนทุกครั้งที่บันทึก
- ไฟล์อ่านไม่ได้ (เสีย) ระบบจะสำรองเป็น `store.json.broken-<เวลา>` แล้วเริ่มจากว่าง

## ติดตั้งบนเครื่อง server (MariaDB + Apache)

ลำดับ setup:

1. **สร้าง DB** (ว่าง ๆ) เช่น `CREATE DATABASE mecha_pe_iot CHARACTER SET utf8mb4;`
2. **`backend/.env`** ก๊อปจาก `.env.example` แล้วใส่ `DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME` + **`JWT_SECRET`** (บังคับในโหมด DB — สุ่มยาว ๆ) + `ADMIN_SECRET` (ให้สคริปต์ seed/import ใช้)
3. **`npm run db:apply`** สร้างตาราง (รันซ้ำได้ — backend ก็รันให้ทุกครั้งที่เริ่มอยู่แล้ว)
   - รองรับ MariaDB 10.3 ขึ้นไป (ทดสอบจริงกับ 10.3.39)
4. **`npm run db:import-store -- --dry-run`** แล้ว **`npm run db:import-store`** ย้ายข้อมูลจากโหมดไฟล์ (`data/store.json`) เข้า DB — ทำก่อนเปิด backend ครั้งแรก
   - รันซ้ำได้: แถวที่ id ซ้ำข้าม ไม่ทับ · log ย้ายเฉพาะตอนตาราง `logs` ยังว่าง · ไม่ย้ายบัญชีผู้ใช้
   - ไฟล์อื่น: `--file "<path>"`
5. **`npm run user:add -- <รหัสพนักงาน> <username> "<ชื่อ>" ADMIN`** สร้าง ADMIN คนแรก (ถามรหัสผ่านแบบซ่อน)
6. **`npm run user:card -- <username> <รหัสบัตร>`** ผูกบัตรให้ (ไม่บังคับ)
7. `cd frontend && npm install && npm run build` → ได้ `frontend/build/`
8. รัน backend (`npm start` หรือ service/pm2) แล้วตั้ง Apache ตามตัวอย่างข้างล่าง

> ⚠️ backend ต้องรันบนเครื่องที่อยู่วง LAN เดียวกับอุปกรณ์ (มัน ping เอง)

สคริปต์จัดการผู้ใช้อื่น ๆ: `npm run user:passwd -- <username>` · `user:disable -- <username>` · `user:card -- <username>` (ไม่ใส่รหัส = ถอดบัตร) · `user:list`
ในโหมดไฟล์ให้ **ปิด backend ก่อน** รันสคริปต์ user (ไม่งั้น backend บันทึกทับทุก 3 วิ — สคริปต์เช็คแล้วไม่ยอมรันถ้า backend ยังตอบอยู่)

### ตัวอย่าง config Apache

Apache เสิร์ฟ `frontend/build` เอง และส่งต่อเฉพาะ `/MECHA-PE-IOT-MONITOR/api` ไป Express (Express ไม่เสิร์ฟหน้าเว็บ) ต้องเปิด `mod_proxy`, `mod_proxy_http`, `mod_rewrite`:

```apache
# ⚠️ path ต้องตรงกับ APP_BASE ของ backend/frontend
ProxyPass        /MECHA-PE-IOT-MONITOR/api/ http://127.0.0.1:5000/MECHA-PE-IOT-MONITOR/api/
ProxyPassReverse /MECHA-PE-IOT-MONITOR/api/ http://127.0.0.1:5000/MECHA-PE-IOT-MONITOR/api/

Alias /MECHA-PE-IOT-MONITOR "D:/SCRIPT/WEB/MECHA_PE_IOT_MONITOR/frontend/build"
<Directory "D:/SCRIPT/WEB/MECHA_PE_IOT_MONITOR/frontend/build">
    Require all granted
    RewriteEngine On
    # ไฟล์ที่มีจริง (js/css/รูป) ส่งตรง ๆ — นอกนั้นส่ง index.html ให้ React Router
    RewriteCond %{REQUEST_FILENAME} !-f
    RewriteCond %{REQUEST_FILENAME} !-d
    RewriteRule ^ /MECHA-PE-IOT-MONITOR/index.html [L]
</Directory>
```

- อัปโหลดคู่มือได้ถึง 300MB — ถ้า Apache ตั้ง `LimitRequestBody` ไว้ต้องเผื่อด้วย
- Express ตั้ง `trust proxy = loopback` — ให้ Apache อยู่เครื่องเดียวกับ backend (IP ผู้ใช้ในแถบล่าง / rate limit จะได้ถูก)
- หน้าเว็บขึ้น "API ตอบกลับไม่ใช่ JSON" = Apache ไม่ได้ proxy `/api` แล้ว RewriteRule ส่ง index.html มาแทน

## Login และสิทธิ์

**login แยกแอป:** เปิดเว็บ → หน้าเมนูแอป (`/` ไม่ต้อง login) → กดการ์ดเข้าแอป → login ด้วยบัญชีของแอปนั้น (`/devices` — อุปกรณ์และ Monitor ห้อง / ตู้ · `/buff-inspection` — Dashboard การ Sort)
- แต่ละแอปมีบัญชีของตัวเอง: ตาราง `users` = Monitoring Device (บัญชีเดิมทั้งหมด), `buff_users` = Buff / Inspection · role เป็นสิทธิ์ภายในแอปนั้น
- token ฝังแอปไว้ — token ของแอปไหนเรียกได้เฉพาะ API ของแอปนั้น (403) · API ของ Buff / Inspection อยู่ใต้ `/sort` ทั้งหมด ที่เหลือเป็นของ Monitoring Device · `/auth/*`, `/users`, `/network` ใช้ได้ทุกแอป (`backend/services/apps.js`)
- สร้างบัญชีจากเครื่อง server: `npm run user:add -- --app buff-inspection <userid> <username> "<ชื่อ>"` (ไม่ใส่ `--app` = Monitoring Device) — `--app` ใช้กับ `user:passwd` / `user:disable` / `user:card` / `user:list` ได้ด้วย

backend ปฏิเสธทุก `/api` ที่ไม่มี token (401) ยกเว้น `/auth/*` และ `/health` · สคริปต์ที่ส่ง `x-admin-secret` ผ่านได้ทุกแอป · ไฟล์ใน `/api/uploads` (รูปแผนผัง) ยังเปิดได้โดยไม่ต้องมี token เพราะ `<img>` แนบ token ไม่ได้

| role | ทำอะไรได้ |
| ---- | -------- |
| **COMMON** | ดูแผนผัง / Dashboard / รายการ / Log / คู่มือ (ดูอย่างเดียว) |
| **USER** | เพิ่ม / ย้าย / หมุน / แก้ / ลบอุปกรณ์, สั่ง ping ทั้งหมด |
| **ADMIN** | ทุกอย่างของ USER + ตั้งค่า, แผนผัง, ประเภท/สถานะ/โซน, นำเข้า Excel, คู่มือ, สแนปช็อต, จัดการผู้ใช้ |

- เข้าระบบได้ 3 แบบ: ชื่อผู้ใช้ + รหัสผ่าน · **แตะบัตร** (ค้นจากรหัสบัตรที่ผูกไว้เท่านั้น ไม่ใช้รหัสพนักงาน) · **สมัครเอง** (เลือกได้แค่ USER / COMMON — ADMIN ปรับสิทธิ์ให้ทีหลังในหน้า Settings → ผู้ใช้งาน)
- ADMIN คนแรกสร้างด้วย `npm run user:add` เท่านั้น
- token เป็น JWT อายุ `JWT_HOURS` ชม. (ค่าเริ่มต้น 12) — backend ค้นผู้ใช้ทุก request ปิดบัญชี/ลดสิทธิ์จึงมีผลทันที แต่ **เปลี่ยนรหัสผ่านแล้วเครื่องอื่นที่ login ไว้ยังใช้ได้จน token หมดอายุ** (ต้องการเตะออกทันที: ปิดบัญชีแล้วเปิดใหม่)
- ⚠️ บัตรหาย / ถูกยืม = คนถือบัตรเข้าระบบได้ทันทีจนกว่าจะถอดบัตร (Settings → ผู้ใช้งาน หรือ `npm run user:card -- <username>`)
- header `x-admin-secret` ที่ตรงกับ `ADMIN_SECRET` ได้สิทธิ์ ADMIN เสมอ (ใช้กับสคริปต์ seed/import) — ไม่ตั้ง `ADMIN_SECRET` = สคริปต์พวกนั้นใช้ไม่ได้

## ข้อมูลตัวอย่าง (mock)

ตั้ง `ADMIN_SECRET` ใน `backend/.env`, รัน backend ไว้ก่อน แล้วเปิดอีกหน้าต่าง:

```
cd backend
npm run seed             # แผนผัง 2 ชั้น + อุปกรณ์ 28 ตัว
npm run seed -- --clear  # ลบเฉพาะข้อมูล mock
```

สคริปต์อ่าน `ADMIN_SECRET` จาก `.env` เอง ถ้า backend ไม่ได้รันที่ port 5000 ให้ส่ง `--url http://host:port` ไปด้วย
IP ของ mock ตั้งใจให้ได้สถานะต่างกันจริง: `127.0.0.x` = online, `192.0.2.x` = offline, ไม่มี IP = unknown และมีบางเครื่องที่ตั้งเป็น maintenance

## API (backend)

ทุก path ขึ้นต้นด้วย **`/MECHA-PE-IOT-MONITOR/api`** (ในตารางเขียนแค่ส่วนหลัง) · error ตอบเป็น `{ error: "ข้อความไทย" }` เสมอ · path ที่ไม่มีตอบ 404 JSON
สิทธิ์: ว่าง = ทุกคน, **login** = login แล้ว (role ไหนก็ได้), **editor** = USER หรือ ADMIN, **admin** = ADMIN (หรือ header `x-admin-secret`) — คอลัมน์ "ไฟล์" คือไฟล์ใน `backend/routes/`

| Method | Path | สิทธิ์ | หมายเหตุ | ไฟล์ |
| ------ | ---- | ---- | -------- | ---- |
| GET | `/health` | | ตรวจสถานะ + เชื่อม DB | system |
| GET | `/network` | | อินเทอร์เน็ต / WiFi / IP ของเครื่อง server + IP ผู้เปิดเว็บ (แถบล่าง) | system |
| GET | `/admin/check` | admin | ตรวจรหัสผู้ดูแล (`x-admin-secret`) | system |
| POST | `/auth/login` | | `{ username, password, app? }` → `{ token, user }` (`app` = key แอป ว่าง = devices · ค้นในบัญชีของแอปนั้น) (ผิดเกิน 10 ครั้ง/15 นาที ต่อ IP+username = 429) | auth |
| POST | `/auth/login-card` | | `{ rfid, app? }` → `{ token, user }` (ค้นจากรหัสบัตรอย่างเดียว) | auth |
| POST | `/auth/register` | | สมัครเอง `{ userid, username, password, name, role: USER\|COMMON, process?, rfid?, app? }` | auth |
| GET | `/auth/me` | login | ผู้ใช้ปัจจุบัน (role ล่าสุด — ไม่มีรหัสบัตร) | auth |
| POST | `/auth/password` | login | เปลี่ยนรหัสผ่านตัวเอง `{ old_password, new_password }` → token ใหม่ | auth |
| POST | `/auth/logout` | login | บันทึก log การออกจากระบบ (token ลบที่เครื่องผู้ใช้) | auth |
| GET | `/users` | admin | รายชื่อผู้ใช้**ของแอปที่ login** (มีรหัสบัตร — เส้นเดียวที่ส่ง) · x-admin-secret ระบุ `?app=` | users |
| PATCH | `/users/:userid` | admin | แก้ `{ name, role, process, isActive, rfid, password }` เฉพาะที่ส่ง — `rfid: ''` = ถอดบัตร · ลดสิทธิ์/ปิดบัญชีตัวเองไม่ได้ (409) | users |
| GET | `/devices` | | รายการอุปกรณ์ (`?map_id=` กรองตามแผนผัง) | devices |
| GET | `/devices/:id` | | อุปกรณ์ตัวเดียว | devices |
| POST | `/devices` | editor | เพิ่มอุปกรณ์ + log + ping ทันที | devices |
| PUT | `/devices/:id` | editor | แก้ไข/ย้ายอุปกรณ์ + log | devices |
| DELETE | `/devices/:id` | editor | ลบอุปกรณ์ + log | devices |
| POST | `/devices/:id/restore` | editor | กู้คืนอุปกรณ์ที่เพิ่งลบด้วย id เดิม (ปุ่ม "เลิกทำ") | devices |
| POST | `/devices/:id/ping` | | ตรวจตัวเดียวทันทีด้วยวิธีของเครื่องนั้น | devices |
| GET | `/devices/:id/history?range=24h\|7d\|30d` | | ประวัติผลตรวจรายชั่วโมง (30d ยุบเป็นรายวัน) — กราฟ uptime | devices |
| GET | `/devices/snapshots/years` | | ปีที่มีสแนปช็อตรายการอุปกรณ์ + ปีปัจจุบัน | devices |
| GET | `/devices/snapshots?year=` | | สแนปช็อตรายการอุปกรณ์ของปีนั้น (อ่านอย่างเดียว) | devices |
| POST | `/devices/snapshots` | admin | บันทึกสแนปช็อตจากรายการปัจจุบัน (`{ year }`, มีแล้ว = เขียนทับ) + log | devices |
| POST | `/devices/import` | admin | นำเข้าอุปกรณ์ทั้งชุด (`{ type, devices }`) แทนที่เฉพาะ type นั้น + log ครั้งเดียว | devices |
| GET | `/monitor/status` | | ค่าตั้ง monitor + เวลารอบล่าสุด | monitor |
| POST | `/monitor/run` | editor | สั่ง ping ทุกตัวตอนนี้ (ทำเบื้องหลัง) | monitor |
| GET | `/monitor/progress?runId=&since=` | editor | ความคืบหน้า + ผลรายเครื่องของรอบล่าสุด | monitor |
| GET | `/catalog` | | รายการประเภท / สถานะ / โซน | catalog |
| PUT | `/catalog/:kind` | admin | บันทึกรายการ `types` / `statuses` / `zones` (`{ items }`) — ลบรายการที่มีอุปกรณ์ใช้อยู่ไม่ได้ (409) | catalog |
| POST | `/catalog/icon` | admin | อัปโหลดไอคอน/โลโก้ (multipart `image`, ≤512KB, รองรับ .svg) | catalog |
| POST | `/import/xlsx` | admin | อัปโหลดไฟล์ .xlsx (multipart `file`, `dry_run=1` = ดูสรุปก่อน, `source=project` = ใช้ไฟล์ในโปรเจกต์) | import |
| GET | `/import/xlsx/template` | | ดาวน์โหลดเทมเพลต .xlsx กรอกข้อมูลกล้อง (`data=1` = ใส่กล้อง/แผนผังปัจจุบันไว้ด้วย) | import |
| GET | `/import/xlsx/status` | | สถานะซิงก์ Excel อัตโนมัติ | import |
| GET | `/maps` | | รายการแผนผัง | maps |
| POST | `/maps` | admin | อัปโหลดรูปแผนผัง (multipart `image`) | maps |
| POST | `/maps/:id/image` | admin | เปลี่ยนรูปแผนผังเดิม (multipart `image`, อุปกรณ์/ตำแหน่งคงเดิม) | maps |
| PUT | `/maps/:id` | admin | แก้ไขแผนผัง ชื่อ / ชั้น | maps |
| DELETE | `/maps/:id` | admin | ลบแผนผัง | maps |
| POST | `/maps/import` | admin | นำเข้าแผนผังทั้งชุด (`{ maps }`) | maps |
| GET | `/logs` | | ประวัติ (`?limit=`, `?device_id=`) | logs |
| GET | `/stats/events?days=` | | สถิติ offline/online รายวัน (หน้า Dashboard) | logs |
| POST | `/logs/import` | admin | นำเข้าประวัติทั้งชุด (`{ logs }`) | logs |
| GET | `/settings` | | ค่า Monitor / ซิงก์ Excel | settings |
| POST | `/settings` | admin | บันทึกการตั้งค่า | settings |
| GET/PUT | `/telegram` | admin | ค่าตั้งแจ้งเตือน Telegram (token ไม่ถูกส่งกลับ) | settings |
| POST | `/telegram/test` | admin | ส่งข้อความทดสอบ | settings |
| GET | `/tutorials` | | รายการคู่มือ (เมนู Tutorial) | tutorials |
| GET | `/tutorials/limits` | | ชนิดไฟล์ / ขนาดที่อัปโหลดได้ | tutorials |
| POST | `/tutorials` | admin | อัปโหลดคู่มือ (multipart `file` + `title`, `description`) — PDF, รูป, .mp4/.webm, Office, .txt ไม่เกิน 300MB | tutorials |
| PUT | `/tutorials/:id` | admin | แก้ชื่อ / คำอธิบาย | tutorials |
| PUT | `/tutorials/order` | admin | เรียงลำดับ (`{ ids }`) | tutorials |
| DELETE | `/tutorials/:id` | admin | ลบคู่มือ + ไฟล์ | tutorials |
| GET | `/boards/categories` | | หมวดของเมนู Monitor (ห้อง / ตู้ / ...) — `?all=1` รวมหมวดที่ปิด · ครั้งแรกสร้างหมวดตั้งต้นให้ | monitorBoards |
| POST | `/boards/categories` | admin | เพิ่มหมวด `{ name, icon, kind: job\|inventory\|custom, source, sort, is_active, fields, states }` | monitorBoards |
| PUT | `/boards/categories/:id` | admin | แก้หมวด (ส่งเฉพาะที่จะแก้) | monitorBoards |
| DELETE | `/boards/categories/:id` | admin | ลบหมวด — ยังมีรายการอยู่ = 409 | monitorBoards |
| GET | `/boards/spots` | | รายการในหมวด `?category=<id>` พร้อม `item_count` | monitorBoards |
| GET | `/boards/spots/:id` | | รายการเดียว + `items` (ของข้างใน) | monitorBoards |
| POST | `/boards/spots` | editor | เพิ่ม `{ category_id, name, state, current_job, data, zone, map_id, x_percent, y_percent, source_ref, remark }` — `data` รับเฉพาะ key ที่หมวดประกาศ | monitorBoards |
| PUT | `/boards/spots/:id` | editor | แก้ (ส่งเฉพาะที่จะแก้) — เปลี่ยนสถานะ / งาน ลง Log | monitorBoards |
| DELETE | `/boards/spots/:id` | editor | ลบพร้อมของข้างใน | monitorBoards |
| GET | `/boards/items/search` | | ค้นของทุกตู้ `?q=` (ชื่อ / รหัส) พร้อม `spot_name` | monitorBoards |
| POST | `/boards/spots/:id/items` | editor | เพิ่มของ `{ code, name, qty, unit, remark }` | monitorBoards |
| PUT | `/boards/items/:id` | editor | แก้ของ | monitorBoards |
| DELETE | `/boards/items/:id` | editor | ลบของ | monitorBoards |
| GET | `/sort/board` | | Dashboard การ Sort (แอป Buff / Inspection): `{ shift, seats, counts, sync }` — ยอดของกะปัจจุบันจาก cache ที่ backend ดึงจาก AS400 ตามรอบ | sort |
| POST | `/sort/seats` | admin | เพิ่มที่นั่ง `{ label, map_id, x_percent, y_percent, staff_code, staff_name, remark }` — ชื่อซ้ำในแผนผัง / รหัสพนักงานซ้ำ = 409 | sort |
| PUT | `/sort/seats/:id` | admin | แก้ / ลากย้ายที่นั่ง (ส่งเฉพาะที่จะแก้) — ย้ายอย่างเดียวไม่ลง Log | sort |
| DELETE | `/sort/seats/:id` | admin | ลบที่นั่ง | sort |
| GET | `/sort/settings` | | เวลากะ / นาทีไม่เคลื่อนไหว / รอบดึงยอด (`SORT_*`) | sort |
| PUT | `/sort/settings` | admin | บันทึก `SORT_*` (ตรวจทุกค่าก่อนบันทึก) | sort |
| GET | `/sort/maps` | | แผนผังของแอป Buff / Inspection (แยกจาก `/maps`) | sort |
| POST | `/sort/maps` | admin | อัปโหลดแผนผัง (multipart `image` + `map_name`) | sort |
| PUT | `/sort/maps/:id` | admin | เปลี่ยนชื่อ `{ map_name }` | sort |
| POST | `/sort/maps/:id/image` | admin | เปลี่ยนรูป (ที่นั่งอยู่ครบ) | sort |
| DELETE | `/sort/maps/:id` | admin | ลบแผนผัง + รูป — ยังมีที่นั่ง = 409 | sort |
| GET | `/uploads/<ไฟล์>` | | ไฟล์ที่อัปโหลด (รูปแผนผัง / ไอคอน / คู่มือ) — Express เสิร์ฟ static พร้อม `nosniff` + CSP sandbox | index.js |

## Dashboard การ Sort (แอป Buff / Inspection)

- ซ้าย: แผนผัง + หมุดที่นั่งพนักงาน (สีเขียว = กำลัง Sort, ส้ม = ไม่มียอดเพิ่มเกิน `SORT_IDLE_MIN` นาที, เทาเส้นประ = ที่นั่งว่าง) · ขวา: ยอด Sort รายคนของกะนี้ (มาตรฐานตาราง + Excel)
- ยอดรีเซ็ตตามกะ: ตั้งเวลาเริ่มกะเช้า / กะดึกที่เมนู Set (ADMIN) — กะดึกจบเมื่อกะเช้าวันถัดไปเริ่ม · ไม่มีเป้าต่อคน
- ที่นั่ง (ADMIN, เมนู Set): คลิกบนแผนผังเพื่อเพิ่ม · ลากเพื่อย้าย · ผูกรหัสพนักงาน (ต้องตรงกับรหัสใน AS400) — แผนผังของแอปนี้อัปโหลดที่เมนู Set (แยกจากแผนผังของ Monitoring Device)
- ต้นทางยอด (`SORT_SOURCE` ใน `.env`): `mock` = ข้อมูลตัวอย่าง (ค่าเริ่มต้นโหมดไฟล์) · `off` = ไม่ดึง (ค่าเริ่มต้นโหมด DB) · `as400` = **ยังไม่ได้ทำ** รอรายละเอียดจากทีม AS400 แล้วเขียนใน `fetchFromAs400` (`backend/services/sortSync.js`)
- backend ดึงยอดทุก `SORT_SYNC_SEC` วินาทีเก็บไว้ใน RAM — หน้าเว็บไม่ยิง AS400 ตรง, AS400 ล่ม = จอยังเห็นยอดล่าสุดพร้อมแจ้งเตือน

## เมนู Monitor (ห้อง / ตู้ / หมวดอื่น)

ดูว่า**ห้องกำลังรันงานอะไร** และ**ตู้มีของอะไร** ในระบบเดียวกับอุปกรณ์ IT (ปุ่ม "Monitor" ในแถบซ้าย)

- **หมวด** (Settings → หมวด Monitor, ADMIN): ตั้งชื่อ ไอคอน ชนิด ช่องข้อมูล และชุดสถานะเอง — ตั้งต้นมี "ห้อง" กับ "ตู้"
  - `job` = มีช่อง "งานที่กำลังรัน" + สถานะ เช่น เดินงาน / เตรียมงาน / ว่าง / หยุด
  - `inventory` = มีรายการของข้างใน + ช่องค้นของว่าอยู่ตู้ไหน
  - `custom` = ช่องข้อมูลอย่างเดียว
- **รายการ** (USER / ADMIN แก้ได้ · ทุกคนดูได้): ตารางมาตรฐาน กรองหัวคอลัมน์ / freeze / Excel · การ์ดนับตามสถานะกดกรองได้ · กดแถวเปิดรายละเอียด เปลี่ยนสถานะได้ทันที
- ทุกการแก้ลงหน้า Log (กิจกรรม "Monitor: ...")
- ข้อมูลกรอกในเว็บ · หมวดที่ตั้งแหล่งข้อมูลเป็น IPBASS มีช่อง "รหัสอ้างอิง" เตรียมไว้ แต่**ยังไม่ดึงอัตโนมัติ** (ต้องรู้ family, การจับคู่ห้องกับรหัส และขอ token ก่อน)
- ยังไม่แสดงเป็นหมุดบนแผนผัง (เก็บ `map_id` / ตำแหน่งไว้แล้ว)

## ระบบบันทึกและ Monitor อุปกรณ์ IT / เครือข่าย

หน้าเว็บเป็นแอปเต็มจอ (ธีมขาว-น้ำเงิน ต่อยอดจาก UI CCTV เดิม):

- **ประเภท / สถานะ / โซน กำหนดเองได้** (Settings → ประเภท / สถานะ / โซน) — เพิ่ม/ลบ/เปลี่ยนชื่อ/เรียงลำดับ, เลือกสี, เลือกไอคอนจากชุดไอคอน หรืออัปโหลดโลโก้เอง
  - ค่าเริ่มต้นของประเภท: กล้อง CCTV, NVR/DVR, Switch, Router/Firewall, Access Point, Server, PC/Notebook, Printer, UPS, อื่น ๆ
  - สถานะหลัก `online` `offline` `warning` `maintenance` `unknown` ระบบ ping ใช้ ลบไม่ได้ (แก้ชื่อ/สี/ไอคอนได้) — สถานะที่เพิ่มเองเลือกได้ว่าจะ "หยุด ping" หรือไม่
  - โซนเดิมที่พิมพ์ไว้ในอุปกรณ์ถูกดึงเข้ารายการอัตโนมัติ, ลบรายการที่ยังมีอุปกรณ์ใช้อยู่ไม่ได้
  - เก็บเป็น JSON ในตาราง `settings` (`CATALOG_TYPES`, `CATALOG_STATUSES`, `CATALOG_ZONES`) ไอคอนที่อัปโหลดอยู่ใน `backend/uploads/icon-*`
- **ข้อมูลที่บันทึก** — ชื่อ, IP/hostname, MAC, ยี่ห้อ, รุ่น, Serial, โซน, ชั้น, LAN/Port, ตู้/Rack, แผนผัง + ตำแหน่ง, วิธีตรวจ (ping / TCP port / SNMP + community), หมายเหตุ (กล้องมีทิศและ FOV เพิ่ม)
- **ตรวจอัตโนมัติ** — backend ตรวจทุกอุปกรณ์ที่มี IP และเปิด monitor ตามรอบที่ตั้ง (ค่าเริ่มต้น 60 วินาที ครั้งละ 20 เครื่องพร้อมกัน) เลือกวิธีได้รายเครื่อง: `ping` (คำสั่ง ping ของระบบ), `tcp` (ต่อพอร์ตที่ระบุ — สำหรับเครื่องที่ปิด ICMP), `snmp` (ถาม sysUpTime ผ่าน SNMP v2c + community)
  - `online` = ตอบปกติ, `warning` = ตอบช้ากว่าเกณฑ์ หรือหลุดครั้งแรก, `offline` = หลุดติดกันครบเกณฑ์ (ค่าเริ่มต้น 2 ครั้ง)
  - `maintenance` = ตั้งเองเพื่อหยุดตรวจชั่วคราว, `unknown` = ยังไม่เคยตรวจ
  - เมื่อสถานะเปลี่ยนเป็น offline หรือกลับมา online ระบบจะเขียน log (`down` / `up`) พร้อมชื่อวิธีตรวจ
  - ผลตรวจทุกรอบถูกรวมเป็นรายชั่วโมง/อุปกรณ์ เก็บ 30 วัน (ลบของเก่าอัตโนมัติ) — ดูเป็นกราฟ Uptime % + Latency ในหน้าต่างอุปกรณ์ (24 ชม / 7 วัน / 30 วัน)
- **หน้าจอ** — KPI (คลิกเพื่อกรอง), กรองตามสถานะ/ประเภท/โซน, หมุดบนแผนผังแสดงสีตามสถานะ + ไอคอนประเภท, หน้าต่างอุปกรณ์แสดง latency / พบล่าสุด / ปุ่มตรวจตอนนี้ / กราฟ uptime / ประวัติของเครื่องนั้น
- **ตารางรายการ** (รายการอุปกรณ์แบบ List, ประวัติ, ผู้ใช้งาน) — หัวตาราง + คอลัมน์แรกค้างตอนเลื่อน, เรียง/กรองแบบ Excel ที่หัวทุกคอลัมน์, ปุ่ม **Excel (N)** ดาวน์โหลดตามตัวกรองที่เห็นอยู่ (รายการอุปกรณ์มี Export CSV แบบเลือกประเภท/โซน/สถานะเหมือนเดิมด้วย)
- **ตั้งค่า** (Settings) — เปิด/ปิด ping, รอบเวลา, timeout, จำนวนครั้งก่อนนับ offline, เกณฑ์ latency ที่ถือว่าช้า, Telegram, ผู้ใช้งาน

### ย้ายข้อมูลจาก Google Sheet (CCTV เดิม)

ตั้ง `ADMIN_SECRET`, รัน backend ไว้ก่อน แล้วเปิดอีกหน้าต่าง:

```
cd backend
npm run import:sheet -- --dry-run   # ดูจำนวนที่จะนำเข้าโดยยังไม่เขียน
npm run import:sheet                 # นำเข้าจริง
npm run import:sheet -- --only devices,maps   # เลือกเฉพาะบางส่วน
```

สคริปต์ดึงแท็บ `CCTV` (→ อุปกรณ์ประเภท camera), `maps` (รูปอ้างอิง Drive), `Logs` (ประวัติ) ผ่านลิงก์แชร์ (Sheet ต้องเปิด "ใครก็ตามที่มีลิงก์ดูได้") — อุปกรณ์ประเภทอื่นไม่โดนลบ, สถานะ `relocated` ถูกเพิ่มเข้ารายการสถานะให้อัตโนมัติ, แท็บ `inventory` / `TABLE_IP_*` ยังไม่นำเข้า (ยังไม่มีตารางรองรับ)

สคริปต์อ่าน `ADMIN_SECRET` จาก `.env` เอง ถ้า backend ไม่ได้รันที่ port 5000 ให้ส่ง `--url http://host:port` และเปลี่ยน Sheet ได้ด้วย `--sheet <SPREADSHEET_ID>`

### นำเข้าจากไฟล์ Excel (.xlsx ที่ export จาก Sheet CCTV เดิม)

ง่ายสุดคือทำในหน้าเว็บ (login เป็น ADMIN): **Settings → นำเข้าจาก Excel** → เลือกไฟล์ → ดูสรุป (จำนวนกล้อง / แผนผัง) → กด **นำเข้าข้อมูล** หรือใช้สคริปต์ด้านล่าง

ยังไม่มีไฟล์? ดาวน์โหลด **เทมเพลต** ในหน้าเดียวกัน — มีแท็บ cctv / Maps พร้อม dropdown โซน/แผนผัง/สถานะ, ตรวจค่าพิกัด (x/y = % ของรูปแผนผัง 0–100, ทิศ 0–360°) และแท็บ "วิธีใช้" อธิบายทุกคอลัมน์ แบบ "พร้อมข้อมูลปัจจุบัน" ใส่กล้องที่มีอยู่ไว้ให้แก้ต่อ (การนำเข้าแทนที่กล้องทั้งหมด)

**ซิงก์อัตโนมัติ (เปิดเป็นค่าเริ่มต้น):** backend เฝ้าไฟล์ในโปรเจกต์ — แก้ใน Excel แล้วกด Save ภายในไม่กี่วินาทีจะนำเข้ากล้องใหม่เอง (เก็บสถานะ ping เดิมไว้) และตอนเริ่ม backend จะนำเข้าเฉพาะเมื่อไฟล์ต่างจากครั้งล่าสุด (เทียบ hash) — Excel จึงเป็นต้นฉบับ การแก้กล้องในเว็บจะถูกทับเมื่อไฟล์เปลี่ยน ปิดได้ที่ Settings → นำเข้าจาก Excel หรือ `XLSX_WATCH=off` ใน `.env` ดูสถานะที่ `GET /MECHA-PE-IOT-MONITOR/api/import/xlsx/status`

ไฟล์ประจำโปรเจกต์อยู่ที่ `backend/data/CCTV-MECHA-PART.xlsx` (เปลี่ยนได้ด้วย `XLSX_FILE` ใน `.env`) — ปุ่ม **ใช้ไฟล์ในโปรเจกต์** ในหน้าเว็บ และ `npm run import:xlsx` ที่ไม่ใส่ `--file` จะอ่านไฟล์นี้:

```
cd backend
npm run import:xlsx -- --file "C:\path\CCTV-MECHA-PART.xlsx" --dry-run
npm run import:xlsx -- --file "C:\path\CCTV-MECHA-PART.xlsx" --map-image "MAP-17889417978541=C:\path\Layout-MECHA-1-2-1FL.png"
npm run import:xlsx -- --file "C:\path\CCTV-MECHA-PART.xlsx" --clear   # ลบกล้องประเภท camera ทั้งหมด
```

- แท็บ `cctv` → อุปกรณ์ประเภท camera (แทนที่เฉพาะประเภท camera) — อ่านค่าดิบในไฟล์ ช่องที่ Excel แสดงเป็นวันที่ผิด ๆ (เช่น FOV) ได้ตัวเลขเดิม
- แท็บ `Maps` → อัปโหลดแผนผังทีละแผ่นตาม `map_id` เดิม (ไม่ลบแผนผังอื่น) รูปมาจาก `--map-image MAP_ID=path` (ใส่ได้หลายครั้ง) ถ้าไม่ใส่จะลองโหลดจาก Google Drive (ไฟล์ต้องแชร์แบบลิงก์)
- ไม่นำเข้า `Logs` (คอลัมน์ในไฟล์เลื่อนไม่ตรงหัวตาราง), `settings`, `inventory`, แท็บ `TABLE_IP_*`
- อ่าน .xlsx เอง ไม่ต้องลง package เพิ่ม

### ย้ายข้อมูลจาก CCTV เดิม (ฐานข้อมูลเก่า)

ตอนเริ่ม backend ในโหมด MariaDB ครั้งแรก ระบบจะ:
1. เติมคอลัมน์ที่ขาดให้ตาราง `devices` (`ALTER TABLE ... ADD COLUMN IF NOT EXISTS`)
2. คัดลอกทุกแถวจากตาราง `cameras` มาเป็นอุปกรณ์ประเภท `camera` (id เดิม ตำแหน่งบนแผนผังเดิม)
3. คัดลอก `logs.camera_id/camera_name` ไปที่ `device_id/device_name`

ทำครั้งเดียว (ตั้ง flag `MIGRATED_CCTV` ในตาราง `settings`) และ **ไม่ลบ** ตาราง `cameras` เดิม เก็บไว้เป็นสำรอง

ตาราง `users` ของระบบ login เดิม (มีคอลัมน์ `password_hash`) จะถูก **เปลี่ยนชื่อเป็น `users_legacy`** แล้วสร้างตาราง `users` แบบใหม่ — ไม่ลบอะไร แต่บัญชีเดิมใช้ไม่ได้ (รหัสผ่านเข้ารหัสคนละแบบ) ต้องสร้างใหม่ด้วย `npm run user:add` / ให้สมัครเอง (โหมดไฟล์ย้ายไปเก็บใต้ key `users_legacy` ใน store.json)

> ⚠️ backend ต้องรันบนเครื่องที่เข้าถึงอุปกรณ์ได้ (อยู่ในวง LAN เดียวกัน หรือมี route ถึง) ถ้า firewall ของอุปกรณ์ปิด ICMP ให้เปลี่ยนวิธีตรวจของเครื่องนั้นเป็น TCP หรือ SNMP แทนการปิด monitor
