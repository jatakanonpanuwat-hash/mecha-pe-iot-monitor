// frontend/src/components/settings/Users.js — จัดการผู้ใช้ (หน้า Settings · ADMIN เท่านั้น — backend กั้นซ้ำที่ routes/users.js)
//
// เพิ่มผู้ใช้ใหม่: ให้สมัครเอง (ปุ่ม "สมัคร" ในหน้าต่าง login) แล้ว Admin ปรับสิทธิ์ที่นี่ · ADMIN คนแรก: npm run user:add
// ⚠️ รหัสบัตรเป็นความลับ — ตาราง/Excel แสดงแค่ "ผูกแล้ว" ไม่โชว์เลข
import { useEffect, useMemo, useState } from 'react';
import { CreditCard, KeyRound, Pencil, Search } from 'lucide-react';
import { confirmDialog } from '../ui/confirm';
import { listUsers, updateUser } from '../../utils/api';
import { ROLES } from '../../utils/auth';
import { describeFilter, xdt } from '../../utils/exportExcel';
import { roleLabel, useAuth } from '../shared/auth';
import { ExportButton } from '../shared/ExportButton';
import { FilterBar, useDataTable } from '../table/useDataTable';

const MIN_PASSWORD = 6; // ⚠️ ต้องตรงกับ MIN_PASSWORD ใน backend/services/auth.js

const COLS = {
  userid: { get: (u) => u.userid },
  username: { get: (u) => u.username },
  name: { get: (u) => u.name },
  role: { get: (u) => ROLES.indexOf(u.role), text: (u) => roleLabel(u.role) },
  process: { get: (u) => u.process || '' },
  card: { get: (u) => (u.rfid ? 1 : 0), text: (u) => (u.rfid ? 'ผูกแล้ว' : 'ยังไม่ผูก') },
  active: { get: (u) => (u.isActive ? 1 : 0), text: (u) => (u.isActive ? 'ใช้งาน' : 'ปิด') },
};

const EXCEL_COLS = [
  { label: 'รหัสพนักงาน', value: (u) => u.userid, width: 14 },
  { label: 'ชื่อผู้ใช้', value: (u) => u.username, width: 16 },
  { label: 'ชื่อ', value: (u) => u.name, width: 26 },
  { label: 'สิทธิ์', value: (u) => roleLabel(u.role), width: 10 },
  { label: 'Process', value: (u) => u.process || '', width: 14 },
  { label: 'บัตร', value: (u) => (u.rfid ? 'ผูกแล้ว' : ''), width: 10 },
  { label: 'สถานะ', value: (u) => (u.isActive ? 'ใช้งาน' : 'ปิด'), width: 10 },
  { label: 'สร้างเมื่อ', value: (u) => xdt(u.createdAt), width: 17 },
];

const swallowEnter = (e) => {
  if (e.key === 'Enter') e.preventDefault();
};

export function UsersTable() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null); // { userid, mode: 'edit' | 'password' | 'card' }

  const load = () =>
    listUsers()
      .then((u) => {
        setUsers(u);
        setError('');
      })
      .catch((e) => setError(e.message));

  useEffect(() => {
    load();
  }, []);

  const run = async (fn, ok) => {
    setError('');
    setMsg('');
    try {
      await fn();
      setMsg(ok);
      await load();
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  };

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (users || []).filter(
      (u) => !needle || [u.userid, u.username, u.name, u.process].some((v) => (v || '').toLowerCase().includes(needle))
    );
  }, [users, q]);
  const dt = useDataTable(filtered, COLS);
  const editing = edit && (users || []).find((u) => u.userid === edit.userid);

  return (
    <>
      {error && <div className="notice error">{error}</div>}
      {msg && <div className="notice ok">{msg}</div>}

      <div className="users-toolbar">
        <label className="users-search">
          <Search size={14} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นรหัส / ชื่อผู้ใช้ / ชื่อ / Process" />
        </label>
        <ExportButton
          name="Users"
          title="ผู้ใช้งาน — MECHA PE IoT Monitor"
          filter={describeFilter([['ค้น', q], ['', dt.active ? `กรองหัวคอลัมน์ ${dt.active} คอลัมน์` : '']])}
          columns={EXCEL_COLS}
          rows={dt.rows}
        />
      </div>
      <FilterBar dt={dt} />

      <div className="table-wrap users-table-wrap">
        <table className="cctv-table users-table">
          <thead>
            <tr>
              {dt.th('userid', 'รหัสพนักงาน')}
              {dt.th('username', 'ชื่อผู้ใช้')}
              {dt.th('name', 'ชื่อ')}
              {dt.th('role', 'สิทธิ์')}
              {dt.th('process', 'Process')}
              {dt.th('card', 'บัตร')}
              {dt.th('active', 'ใช้งาน')}
              <th>จัดการ</th>
            </tr>
          </thead>
          <tbody>
            {dt.rows.map((u) => {
              const isMe = me?.userid === u.userid;
              return (
                <tr key={u.userid} className={u.isActive ? '' : 'row-disabled'}>
                  <td className="mono">{u.userid}</td>
                  <td>@{u.username}</td>
                  <td>
                    {u.name}
                    {isMe && <em className="users-me"> (คุณ)</em>}
                  </td>
                  <td>
                    <select
                      value={u.role}
                      disabled={isMe}
                      title={isMe ? 'ลดสิทธิ์ของตัวเองไม่ได้' : 'สิทธิ์'}
                      onChange={(e) => run(() => updateUser(u.userid, { role: e.target.value }), `เปลี่ยนสิทธิ์ ${u.username} เป็น ${roleLabel(e.target.value)} แล้ว`)}
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>{roleLabel(r)}</option>
                      ))}
                    </select>
                  </td>
                  <td>{u.process || '—'}</td>
                  <td>{u.rfid ? <span className="pill online">ผูกแล้ว</span> : <span className="hint">—</span>}</td>
                  <td>
                    <label className="user-active" title={isMe ? 'ปิดบัญชีของตัวเองไม่ได้' : 'เปิด/ปิดการใช้งาน'}>
                      <input
                        type="checkbox"
                        checked={u.isActive}
                        disabled={isMe}
                        onChange={(e) =>
                          run(() => updateUser(u.userid, { isActive: e.target.checked }), `${e.target.checked ? 'เปิด' : 'ปิด'}ใช้งาน ${u.username} แล้ว`)
                        }
                      />
                      ใช้งาน
                    </label>
                  </td>
                  <td>
                    <span className="users-actions">
                    <button className="mini-btn" title="แก้ชื่อ / Process" onClick={() => setEdit({ userid: u.userid, mode: 'edit' })}>
                      <Pencil />
                    </button>
                    <button className="mini-btn" title="ตั้งรหัสผ่านใหม่" onClick={() => setEdit({ userid: u.userid, mode: 'password' })}>
                      <KeyRound />
                    </button>
                    <button className="mini-btn" title={u.rfid ? 'เปลี่ยน / ถอดบัตร' : 'ผูกบัตร'} onClick={() => setEdit({ userid: u.userid, mode: 'card' })}>
                      <CreditCard />
                    </button>
                    </span>
                  </td>
                </tr>
              );
            })}
            {users && dt.rows.length === 0 && (
              <tr>
                <td colSpan={8} className="hint">ไม่พบผู้ใช้ตามตัวกรอง</td>
              </tr>
            )}
            {!users && !error && (
              <tr>
                <td colSpan={8} className="hint">กำลังโหลด...</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <EditUserModal
          key={`${edit.userid}:${edit.mode}`}
          user={editing}
          mode={edit.mode}
          onClose={() => setEdit(null)}
          onSave={async (patch, ok) => {
            if (await run(() => updateUser(editing.userid, patch), ok)) setEdit(null);
          }}
        />
      )}

      <p className="hint" style={{ marginTop: 12 }}>
        <b>User</b>: เพิ่ม / ย้าย / หมุน / แก้ / ลบอุปกรณ์ · <b>Admin</b>: ทุกอย่างของ User + ตั้งค่า, แผนผัง, ประเภท/สถานะ/โซน, นำเข้า Excel และจัดการผู้ใช้ ·{' '}
        <b>Common</b>: login ได้แต่ดูอย่างเดียว · ทุกคนดูแผนผัง / Dashboard / Log ได้โดยไม่ต้อง login ·
        ผู้ใช้ใหม่สมัครเองจากปุ่ม "เข้าสู่ระบบ" → แท็บ "สมัคร"
      </p>
    </>
  );
}

function EditUserModal({ user, mode, onClose, onSave }) {
  const [name, setName] = useState(user.name);
  const [process, setProcess] = useState(user.process || '');
  const [password, setPassword] = useState('');
  const [rfid, setRfid] = useState('');

  const title = { edit: 'แก้ไขผู้ใช้', password: 'ตั้งรหัสผ่านใหม่', card: user.rfid ? 'เปลี่ยน / ถอดบัตร' : 'ผูกบัตร' }[mode];

  const submit = async (e) => {
    e.preventDefault();
    if (mode === 'edit') {
      onSave({ name: name.trim(), process: process.trim() }, `บันทึกข้อมูล ${user.username} แล้ว`);
    } else if (mode === 'password') {
      if (!(await confirmDialog({ title: 'ตั้งรหัสผ่านใหม่', message: `ตั้งรหัสผ่านใหม่ให้ ${user.username}?`, confirmLabel: 'บันทึก' }))) return;
      onSave({ password }, `ตั้งรหัสผ่านใหม่ให้ ${user.username} แล้ว`);
    } else {
      onSave({ rfid }, `${user.rfid ? 'เปลี่ยน' : 'ผูก'}บัตรให้ ${user.username} แล้ว`);
    }
  };

  const unbind = async () => {
    if (!(await confirmDialog({ title: 'ถอดบัตร', message: `ถอดบัตรออกจากบัญชี ${user.username}?\n(แตะบัตรนี้แล้วจะเข้าระบบไม่ได้อีก)`, confirmLabel: 'ถอดบัตร', danger: true }))) return;
    onSave({ rfid: '' }, `ถอดบัตรของ ${user.username} แล้ว`);
  };

  const ready = mode === 'edit' ? !!name.trim() : mode === 'password' ? password.length >= MIN_PASSWORD : !!rfid.trim();

  return (
    <div className="modal" onClick={onClose}>
      <form className="modal-box auth-box" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="auth-head">
          <span className="auth-ico">{mode === 'card' ? <CreditCard size={20} /> : mode === 'password' ? <KeyRound size={20} /> : <Pencil size={20} />}</span>
          <div>
            <h2>{title}</h2>
            <p>
              {user.name} · @{user.username} · {user.userid}
            </p>
          </div>
        </div>

        {mode === 'edit' && (
          <>
            <div className="form-group">
              <label>ชื่อ-นามสกุล</label>
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Process</label>
              <input value={process} onChange={(e) => setProcess(e.target.value)} placeholder="ไม่บังคับ" />
            </div>
          </>
        )}
        {mode === 'password' && (
          <div className="form-group">
            <label>รหัสผ่านใหม่ (อย่างน้อย {MIN_PASSWORD} ตัว)</label>
            <input autoFocus type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
        )}
        {mode === 'card' && (
          <div className="form-group">
            <label>รหัสบัตร{user.rfid ? 'ใหม่' : ''}</label>
            <input autoFocus type="password" autoComplete="off" value={rfid} onChange={(e) => setRfid(e.target.value)} onKeyDown={swallowEnter} placeholder="แตะบัตรที่เครื่องอ่าน" />
            <span className="hint">{user.rfid ? 'บัญชีนี้ผูกบัตรไว้แล้ว — แตะบัตรใบใหม่เพื่อเปลี่ยน' : 'บัตรหาย / ถูกยืม = คนถือบัตรเข้าระบบได้ทันที ถอดบัตรที่นี่'}</span>
          </div>
        )}

        <div className="btn-row">
          <button type="submit" className="btn btn-green" disabled={!ready}>
            บันทึก
          </button>
          {mode === 'card' && user.rfid && (
            <button type="button" className="btn btn-red" onClick={unbind}>
              ถอดบัตร
            </button>
          )}
          <button type="button" className="btn btn-dark" onClick={onClose}>
            ยกเลิก
          </button>
        </div>
      </form>
    </div>
  );
}
