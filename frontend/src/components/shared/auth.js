// frontend/src/components/shared/auth.js — context สิทธิ์ + กล่อง login (รหัสผ่าน / แตะบัตร / สมัคร) แบบหน้าเต็มและแบบหน้าต่าง + เมนูผู้ใช้บน TopBar
//
// session จริงอยู่ใน utils/auth.js (localStorage แยกต่อแอป) — ไฟล์นี้แค่ UI · เข้าแอปไหนต้อง login ของแอปนั้น (AppGate ใน App.js)
// LoginBox ใช้ร่วม 2 ที่: LoginPage (ก่อนเข้าแอป) และ LoginModal (สลับบัญชีจากในแอป เช่น COMMON จะแก้ไข)
//   ทั้งคู่ login / สมัครกับแอปปัจจุบัน (utils/api.js ส่ง app ไปให้ backend)
// สิทธิ์: ADMIN = ทุกอย่าง + ตั้งค่า + ผู้ใช้ · USER = เพิ่ม/ย้าย/แก้อุปกรณ์ · COMMON = login ได้แต่ดูอย่างเดียว
// ⚠️ ซ่อนปุ่มตาม canEdit / isAdmin ไม่พอ — backend เช็คสิทธิ์ซ้ำทุกเส้น (middleware/auth.js)
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowLeft, ChevronDown, CreditCard, KeyRound, LogIn, LogOut, UserPlus, UserRound, X } from 'lucide-react';
import { changeMyPassword, login, loginCard, logoutApi, register } from '../../utils/api';
import { ROLE_LABEL, SELF_REGISTER_ROLES, canEdit, clearSession, isAdmin, setSession } from '../../utils/auth';
import { confirmDialog } from '../ui/confirm';

// ---------- context ----------

export const AuthContext = createContext({ user: null, canEdit: false, isAdmin: false, requestLogin: () => {} });
export const useAuth = () => useContext(AuthContext);

export const roleLabel = (r) => ROLE_LABEL[r] || r;

/** ค่าของ AuthContext จาก session — requestLogin = เปิดหน้าต่าง login (สลับบัญชี) */
export const authValue = (session, requestLogin = () => {}) => ({
  user: session?.user || null,
  canEdit: canEdit(session),
  isAdmin: isAdmin(session),
  requestLogin,
});

const MIN_PASSWORD = 6; // ⚠️ ต้องตรงกับ MIN_PASSWORD ใน backend/services/auth.js

// เครื่องอ่านบัตรพิมพ์เลขแล้วกด Enter — ช่องบัตรที่อยู่ในฟอร์มอื่นต้องไม่ให้ Enter ส่งฟอร์มนั้น
const swallowEnter = (e) => {
  if (e.key === 'Enter') e.preventDefault();
};

// ---------- เข้าสู่ระบบ ----------

const TABS = [
  { key: 'password', icon: LogIn, label: 'รหัสผ่าน' },
  { key: 'card', icon: CreditCard, label: 'แตะบัตร' },
  { key: 'register', icon: UserPlus, label: 'สมัคร' },
];

/** หน้าต่าง login ในแอป (สลับบัญชี) — onDone({ token, user }) เมื่อ login สำเร็จ */
export function LoginModal({ reason, onDone, onClose }) {
  return (
    <div className="modal" onClick={onClose}>
      <div className="modal-box auth-box" onClick={(e) => e.stopPropagation()}>
        <LoginBox reason={reason} onDone={onDone} onClose={onClose} />
      </div>
    </div>
  );
}

/** หน้า login เต็มจอก่อนเข้าแอป — app = รายการจาก src/apps.js (ชื่อ / ไอคอน / สี) · ไม่มีปุ่มปิด มีลิงก์กลับหน้าเมนูแทน */
export function LoginPage({ app, reason, onDone }) {
  const Ico = app?.icon || Activity;
  return (
    <div className={`cctv-app portal-page login-page${app?.theme ? ` theme-${app.theme}` : ''}`}>
      <div className="portal-brand">
        <div className="brand-logo" style={app?.color ? { background: app.color } : undefined}><Ico /></div>
        <div className="brand-text">
          <b>{app ? app.name : 'MECHA PE IOT MONITOR'}</b>
          <span>MECHA PE IOT MONITOR</span>
        </div>
      </div>
      <div className="modal-box auth-box">
        <LoginBox reason={reason} onDone={onDone} subtitle={app ? `เข้าสู่ระบบด้วยบัญชีของแอป ${app.name}` : undefined} />
      </div>
      <Link to="/" className="login-back"><ArrowLeft size={14} /> กลับหน้าเมนูแอป</Link>
    </div>
  );
}

// ตัวกล่อง (หัว + แท็บ + ฟอร์ม) — onClose ไม่ส่งมา = ไม่มีปุ่มปิด
function LoginBox({ reason, onDone, onClose, subtitle = 'บัญชีของแต่ละแอปแยกกัน' }) {
  const [tab, setTab] = useState('password');
  const [info, setInfo] = useState('');
  const head = {
    password: ['เข้าสู่ระบบ', subtitle],
    card: ['แตะบัตรพนักงาน', 'แตะบัตรที่เครื่องอ่าน หรือพิมพ์รหัสบัตรแล้วกด Enter'],
    register: ['สมัครบัญชี', 'สมัครเองได้สิทธิ์ User หรือ Common — สิทธิ์ Admin ให้ Admin ปรับให้'],
  }[tab];
  const Ico = TABS.find((t) => t.key === tab).icon;

  return (
    <>
        <div className="auth-head">
          <span className="auth-ico"><Ico size={20} /></span>
          <div>
            <h2>{head[0]}</h2>
            <p>{head[1]}</p>
          </div>
          {onClose && (
            <button type="button" className="panel-close" onClick={onClose} title="ปิด">
              <X />
            </button>
          )}
        </div>

        <div className="auth-tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={tab === t.key ? 'active' : ''}
              onClick={() => { setTab(t.key); setInfo(''); }}
            >
              <t.icon size={14} /> {t.label}
            </button>
          ))}
        </div>

        {reason && tab !== 'register' && <div className="notice">{reason}</div>}
        {info && <div className="notice ok">{info}</div>}

        {tab === 'password' && <PasswordForm onDone={onDone} />}
        {tab === 'card' && <CardForm onDone={onDone} />}
        {tab === 'register' && (
          <RegisterForm
            onRegistered={(username) => {
              setTab('password');
              setInfo(`สมัครบัญชี ${username} แล้ว — เข้าสู่ระบบได้เลย`);
            }}
          />
        )}
    </>
  );
}

function PasswordForm({ onDone }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      onDone(await login(username.trim(), password));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      {error && <div className="notice error">{error}</div>}
      <div className="form-group">
        <label>ชื่อผู้ใช้</label>
        <input autoFocus autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="เช่น somchai.k" />
      </div>
      <div className="form-group">
        <label>รหัสผ่าน</label>
        <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <button type="submit" className="btn btn-green btn-block auth-submit" disabled={busy || !username.trim() || !password}>
        {busy ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ'}
      </button>
      <p className="hint auth-foot">ลืมรหัสผ่าน? ติดต่อ Admin ให้ตั้งรหัสใหม่</p>
    </form>
  );
}

function CardForm({ onDone }) {
  const [rfid, setRfid] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ref = useRef(null);

  const submit = async (e) => {
    e.preventDefault();
    if (busy || !rfid.trim()) return;
    setError('');
    setBusy(true);
    try {
      onDone(await loginCard(rfid));
    } catch (err) {
      setError(err.message);
      setBusy(false);
      setRfid(''); // พร้อมให้แตะใหม่ทันที
      setTimeout(() => ref.current?.focus(), 0);
    }
  };

  return (
    <form onSubmit={submit}>
      {error && <div className="notice error">{error}</div>}
      <div className="form-group">
        <label>รหัสบัตร</label>
        {/* type=password — ไม่โชว์เลขบัตรบนจอ (รหัสบัตรใช้แทนรหัสผ่าน) */}
        <input ref={ref} autoFocus type="password" autoComplete="off" value={rfid} onChange={(e) => setRfid(e.target.value)} placeholder="แตะบัตรที่เครื่องอ่าน" />
        <span className="hint">ยังไม่ได้ผูกบัตร? เข้าด้วยรหัสผ่าน หรือให้ Admin ผูกบัตรให้</span>
      </div>
      <button type="submit" className="btn btn-green btn-block auth-submit" disabled={busy || !rfid.trim()}>
        {busy ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบด้วยบัตร'}
      </button>
    </form>
  );
}

const EMPTY_REG = { userid: '', username: '', name: '', process: '', role: 'USER', password: '', confirm: '', rfid: '' };

function RegisterForm({ onRegistered }) {
  const [f, setF] = useState(EMPTY_REG);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    if (f.password !== f.confirm) {
      setError('รหัสผ่านทั้งสองช่องไม่ตรงกัน');
      return;
    }
    setBusy(true);
    try {
      await register({
        userid: f.userid.trim(), username: f.username.trim(), name: f.name.trim(), process: f.process.trim(),
        role: f.role, password: f.password, rfid: f.rfid,
      });
      onRegistered(f.username.trim());
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const ready = f.userid.trim() && f.username.trim() && f.name.trim() && f.password.length >= MIN_PASSWORD;

  return (
    <form onSubmit={submit}>
      {error && <div className="notice error">{error}</div>}
      <div className="form-row">
        <div className="form-group">
          <label>รหัสพนักงาน *</label>
          <input autoFocus value={f.userid} onChange={set('userid')} />
        </div>
        <div className="form-group">
          <label>ชื่อผู้ใช้ *</label>
          <input autoComplete="username" value={f.username} onChange={set('username')} placeholder="a-z 0-9 . _ -" />
        </div>
      </div>
      <div className="form-row">
        <div className="form-group">
          <label>ชื่อ-นามสกุล *</label>
          <input value={f.name} onChange={set('name')} />
        </div>
        <div className="form-group">
          <label>Process</label>
          <input value={f.process} onChange={set('process')} placeholder="ไม่บังคับ" />
        </div>
      </div>
      <div className="form-group">
        <label>สิทธิ์</label>
        <select value={f.role} onChange={set('role')}>
          {SELF_REGISTER_ROLES.map((r) => (
            <option key={r} value={r}>
              {r === 'USER' ? 'User — เพิ่ม/ย้าย/แก้อุปกรณ์' : 'Common — ดูอย่างเดียว'}
            </option>
          ))}
        </select>
      </div>
      <div className="form-row">
        <div className="form-group">
          <label>รหัสผ่าน * (อย่างน้อย {MIN_PASSWORD} ตัว)</label>
          <input type="password" autoComplete="new-password" value={f.password} onChange={set('password')} />
        </div>
        <div className="form-group">
          <label>ยืนยันรหัสผ่าน *</label>
          <input type="password" autoComplete="new-password" value={f.confirm} onChange={set('confirm')} />
        </div>
      </div>
      <div className="form-group">
        <label>รหัสบัตร</label>
        <input type="password" autoComplete="off" value={f.rfid} onChange={set('rfid')} onKeyDown={swallowEnter} placeholder="ไม่บังคับ — แตะบัตรเพื่อผูกไว้เลย" />
      </div>
      <button type="submit" className="btn btn-green btn-block auth-submit" disabled={busy || !ready}>
        {busy ? 'กำลังสมัคร...' : 'สมัครบัญชี'}
      </button>
    </form>
  );
}

// ---------- เปลี่ยนรหัสผ่านตัวเอง ----------
export function ChangePasswordModal({ onDone, onClose }) {
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (newPw !== confirm) {
      setError('รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน');
      return;
    }
    if (!(await confirmDialog({ title: 'เปลี่ยนรหัสผ่าน', message: 'เปลี่ยนรหัสผ่านของบัญชีนี้?', confirmLabel: 'เปลี่ยน' }))) return;
    setBusy(true);
    setError('');
    try {
      onDone(await changeMyPassword(oldPw, newPw));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="modal" onClick={onClose}>
      <form className="modal-box auth-box" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="auth-head">
          <span className="auth-ico">
            <KeyRound size={20} />
          </span>
          <div>
            <h2>เปลี่ยนรหัสผ่าน</h2>
            <p>ใช้รหัสใหม่ตั้งแต่การเข้าสู่ระบบครั้งถัดไป</p>
          </div>
          <button type="button" className="panel-close" onClick={onClose} title="ปิด">
            <X />
          </button>
        </div>
        {error && <div className="notice error">{error}</div>}
        <div className="form-group">
          <label>รหัสผ่านเดิม</label>
          <input autoFocus type="password" autoComplete="current-password" value={oldPw} onChange={(e) => setOldPw(e.target.value)} />
        </div>
        <div className="form-group">
          <label>รหัสผ่านใหม่ (อย่างน้อย {MIN_PASSWORD} ตัว)</label>
          <input type="password" autoComplete="new-password" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
        </div>
        <div className="form-group">
          <label>ยืนยันรหัสผ่านใหม่</label>
          <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-green btn-block auth-submit" disabled={busy || !oldPw || !newPw}>
          {busy ? 'กำลังบันทึก...' : 'บันทึกรหัสผ่านใหม่'}
        </button>
      </form>
    </div>
  );
}

// ---------- เมนูผู้ใช้ + หน้าต่างเปลี่ยนรหัส (สำหรับหน้าที่ไม่ใช่ MonitorApp) ----------
// คืน { menu, modal } — วาง menu ในแถบบน และ modal ไว้ใน ConfirmProvider (เปลี่ยนรหัสใช้ confirmDialog)
// logout = ล้าง session ของแอปนี้ แล้ว AppGate (App.js) แสดงหน้า login ของแอปเอง — แอปอื่นยัง login อยู่
export function useAccountMenu() {
  const [pwOpen, setPwOpen] = useState(false);
  const logout = () => {
    logoutApi().catch(() => {}); // แค่ให้ server log ไว้ — token เป็น JWT ล้างฝั่งเครื่องก็พอ
    clearSession();
  };
  return {
    menu: <UserMenu onLogout={logout} onChangePassword={() => setPwOpen(true)} />,
    modal: pwOpen && (
      <ChangePasswordModal
        onDone={(next) => { setSession(next); setPwOpen(false); }}
        onClose={() => setPwOpen(false)}
      />
    ),
  };
}

// ---------- ปุ่มผู้ใช้บน TopBar ----------
export function UserMenu({ onLogout, onChangePassword }) {
  const { user, requestLogin } = useAuth();
  const [menu, setMenu] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e) => {
      if (!ref.current?.contains(e.target)) setMenu(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menu]);

  if (!user) {
    return (
      <button className="login-btn" onClick={requestLogin} title="เข้าสู่ระบบเพื่อแก้ไข">
        <LogIn size={15} /> เข้าสู่ระบบ
      </button>
    );
  }

  const initials = (user.name || user.username).trim().slice(0, 2).toUpperCase();
  const roleCls = 'role-badge ' + String(user.role).toLowerCase();
  return (
    <div className="user-menu" ref={ref}>
      <button className="user-chip" onClick={() => setMenu(!menu)} title={`${user.name} (${roleLabel(user.role)})`}>
        <span className="user-avatar">{initials}</span>
        <span className="user-chip-text">
          <b>{user.name}</b>
          <small>{roleLabel(user.role)}</small>
        </span>
        <ChevronDown size={14} />
      </button>
      {menu && (
        <div className="user-dropdown">
          <div className="user-dropdown-head">
            <UserRound size={16} />
            <div>
              <b>{user.name}</b>
              <small>
                @{user.username} · {user.userid}
                {user.process ? ` · ${user.process}` : ''}
              </small>
            </div>
            <span className={roleCls}>{roleLabel(user.role)}</span>
          </div>
          <button
            onClick={() => {
              setMenu(false);
              onChangePassword();
            }}
          >
            <KeyRound size={14} /> เปลี่ยนรหัสผ่าน
          </button>
          <button
            className="danger"
            onClick={() => {
              setMenu(false);
              onLogout();
            }}
          >
            <LogOut size={14} /> ออกจากระบบ
          </button>
        </div>
      )}
    </div>
  );
}
