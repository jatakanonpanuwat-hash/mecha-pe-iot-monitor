// frontend/src/components/settings/BoardCategories.js — Settings → หมวด Monitor (ADMIN): เพิ่ม/แก้หมวด, ช่องข้อมูล, ชุดสถานะ
// backend กั้นซ้ำ (routes/monitorBoards.js requireAdmin) และตรวจค่าทุกช่อง (services/boards.js)
// ⚠️ key ของช่องข้อมูล/สถานะ: a-z 0-9 _ ขึ้นต้นด้วยตัวอักษร — เปลี่ยน key ทีหลัง = ค่าเดิมที่กรอกไว้ใน key เก่าไม่แสดง
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, X } from 'lucide-react';
import { confirmDialog } from '../ui/confirm';
import { createBoardCategory, deleteBoardCategory, getBoardCategories, updateBoardCategory } from '../../utils/api';
import { BOARD_ICONS, BoardIcon, COLOR_LABEL, FIELD_TYPE_LABEL, KIND_LABEL } from '../boards/boardUi';

const KEY_RE = /^[a-z][a-z0-9_]{0,29}$/;
const NEW_CATEGORY = {
  name: '', icon: 'box', kind: 'custom', source: 'manual', sort: 0, is_active: 1,
  fields: [],
  states: [{ key: 'normal', label: 'ปกติ', color: 'green' }],
};

export function BoardCategories() {
  const [cats, setCats] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [edit, setEdit] = useState(null); // หมวดที่กำลังแก้ (object) / NEW

  const load = () =>
    getBoardCategories(true)
      .then((c) => {
        setCats(c);
        setError('');
      })
      .catch((e) => setError(e.message));

  useEffect(() => {
    load();
  }, []);

  const remove = async (c) => {
    if (!(await confirmDialog({ title: 'ลบหมวด', message: `ลบหมวด "${c.name}"?\n(ลบได้เฉพาะหมวดที่ไม่มีรายการแล้ว)`, confirmLabel: 'ลบ', danger: true }))) return;
    setMsg('');
    try {
      await deleteBoardCategory(c.id);
      setMsg(`ลบหมวด ${c.name} แล้ว`);
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  const toggle = async (c) => {
    try {
      await updateBoardCategory(c.id, { is_active: !c.is_active });
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <>
      {error && <div className="notice error">{error}</div>}
      {msg && <div className="notice ok">{msg}</div>}
      <div className="users-toolbar">
        <span className="hint" style={{ flex: 1 }}>
          แต่ละหมวดเป็นแท็บในเมนู Monitor — USER / ADMIN เพิ่มรายการและแก้สถานะได้ ส่วนหมวดแก้ได้เฉพาะ ADMIN
        </span>
        <button className="btn btn-green btn-sm" onClick={() => setEdit({ ...NEW_CATEGORY, sort: (cats || []).length + 1 })}>
          <Plus size={14} /> เพิ่มหมวด
        </button>
      </div>
      <div className="table-wrap users-table-wrap">
        <table className="cctv-table users-table">
          <thead>
            <tr>
              <th>หมวด</th>
              <th>ชนิด</th>
              <th>ช่องข้อมูล</th>
              <th>สถานะ</th>
              <th>ลำดับ</th>
              <th>เปิดใช้</th>
              <th>จัดการ</th>
            </tr>
          </thead>
          <tbody>
            {(cats || []).map((c) => (
              <tr key={c.id} className={c.is_active ? '' : 'row-disabled'}>
                <td>
                  <span className="board-cat-name">
                    <BoardIcon name={c.icon} /> <b>{c.name}</b>
                  </span>
                </td>
                <td>{KIND_LABEL[c.kind] || c.kind}{c.source === 'ipbass' ? ' · IPBASS (เตรียมไว้)' : ''}</td>
                <td>{c.fields.map((f) => f.label).join(', ') || '—'}</td>
                <td>
                  <span className="board-state-list">
                    {c.states.map((s) => (
                      <span key={s.key} className={`board-state ${s.color}`}>{s.label}</span>
                    ))}
                  </span>
                </td>
                <td className="mono">{c.sort}</td>
                <td>
                  <label className="user-active">
                    <input type="checkbox" checked={!!c.is_active} onChange={() => toggle(c)} />
                    เปิด
                  </label>
                </td>
                <td>
                  <span className="users-actions">
                    <button className="mini-btn" title="แก้ไขหมวด" onClick={() => setEdit(c)}>
                      <Pencil />
                    </button>
                    <button className="mini-btn" title="ลบหมวด" onClick={() => remove(c)}>
                      <Trash2 />
                    </button>
                  </span>
                </td>
              </tr>
            ))}
            {cats && cats.length === 0 && (
              <tr>
                <td colSpan={7} className="hint">ยังไม่มีหมวด</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {edit && (
        <CategoryModal
          key={edit.id || 'new'}
          initial={edit}
          onClose={() => setEdit(null)}
          onSaved={(name) => {
            setEdit(null);
            setMsg(`บันทึกหมวด ${name} แล้ว`);
            load();
          }}
        />
      )}
    </>
  );
}

// แก้รายการ (ช่องข้อมูล / สถานะ) แบบตาราง: เพิ่ม ลบ เลื่อนขึ้นลง
function useRows(initial) {
  const [rows, setRows] = useState(initial);
  const update = (i, patch) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const remove = (i) => setRows(rows.filter((_, j) => j !== i));
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    setRows(next);
  };
  return { rows, setRows, update, remove, move };
}

function CategoryModal({ initial, onClose, onSaved }) {
  const isNew = !initial.id;
  const [form, setForm] = useState({
    name: initial.name, icon: initial.icon || 'box', kind: initial.kind, source: initial.source || 'manual',
    sort: initial.sort ?? 0, is_active: initial.is_active ?? 1,
  });
  const fields = useRows((initial.fields || []).map((f) => ({ ...f, options: (f.options || []).join(', ') })));
  const states = useRows(initial.states || []);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const badKey = (list) => list.find((r) => !KEY_RE.test(r.key || '') || !String(r.label || '').trim());
  const dupKey = (list) => list.find((r, i) => list.findIndex((x) => x.key === r.key) !== i);

  const save = async (e) => {
    e.preventDefault();
    if (badKey(fields.rows) || badKey(states.rows)) {
      setError('key ต้องเป็น a-z 0-9 _ ขึ้นต้นด้วยตัวอักษร และต้องใส่ชื่อที่แสดงทุกแถว');
      return;
    }
    if (dupKey(fields.rows) || dupKey(states.rows)) {
      setError('key ซ้ำกันในรายการเดียวกัน');
      return;
    }
    if (states.rows.length === 0) {
      setError('ต้องมีสถานะอย่างน้อย 1 แบบ');
      return;
    }
    const body = {
      ...form,
      sort: Number(form.sort) || 0,
      fields: fields.rows.map((f) => ({
        key: f.key, label: f.label, type: f.type,
        ...(f.type === 'select' ? { options: String(f.options || '').split(',').map((o) => o.trim()).filter(Boolean) } : {}),
      })),
      states: states.rows,
    };
    setBusy(true);
    setError('');
    try {
      const saved = isNew ? await createBoardCategory(body) : await updateBoardCategory(initial.id, body);
      onSaved(saved.name);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const rowTools = (list, i) => (
    <span className="users-actions">
      <button type="button" className="mini-btn" title="เลื่อนขึ้น" onClick={() => list.move(i, -1)}>
        <ArrowUp />
      </button>
      <button type="button" className="mini-btn" title="เลื่อนลง" onClick={() => list.move(i, 1)}>
        <ArrowDown />
      </button>
      <button type="button" className="mini-btn" title="ลบแถว" onClick={() => list.remove(i)}>
        <Trash2 />
      </button>
    </span>
  );

  return (
    <div className="modal" onClick={onClose}>
      <form className="modal-box wide board-modal" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <h2>
          <span className="board-modal-title">
            <BoardIcon name={form.icon} size={18} />
            {isNew ? 'เพิ่มหมวด Monitor' : `แก้หมวด ${initial.name}`}
          </span>
          <button type="button" className="mini-btn" onClick={onClose} title="ปิด">
            <X />
          </button>
        </h2>
        {error && <div className="notice error">{error}</div>}

        <div className="settings-fields">
          <div className="form-group">
            <label>ชื่อหมวด *</label>
            <input autoFocus value={form.name} onChange={set('name')} maxLength={100} placeholder="เช่น ห้อง / ตู้ / เครื่องจักร" />
          </div>
          <div className="form-group">
            <label>ชนิด</label>
            <select value={form.kind} onChange={set('kind')}>
              {Object.entries(KIND_LABEL).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>แหล่งข้อมูล</label>
            <select value={form.source} onChange={set('source')}>
              <option value="manual">กรอกในเว็บ</option>
              <option value="ipbass">IPBASS (เตรียมช่องรหัสอ้างอิงไว้ ยังไม่ดึงอัตโนมัติ)</option>
            </select>
          </div>
          <div className="form-group">
            <label>ลำดับแท็บ</label>
            <input type="number" value={form.sort} onChange={set('sort')} />
          </div>
        </div>
        <div className="form-group">
          <label>ไอคอน</label>
          <div className="board-icon-pick">
            {Object.keys(BOARD_ICONS).map((k) => (
              <button
                type="button"
                key={k}
                className={`mini-btn ${form.icon === k ? 'active' : ''}`}
                title={k}
                onClick={() => setForm({ ...form, icon: k })}
              >
                <BoardIcon name={k} />
              </button>
            ))}
          </div>
        </div>

        <div className="board-sub-head">
          <h3>ช่องข้อมูล</h3>
          <button type="button" className="btn btn-dark btn-sm" onClick={() => fields.setRows([...fields.rows, { key: '', label: '', type: 'text', options: '' }])}>
            <Plus size={14} /> เพิ่มช่อง
          </button>
        </div>
        <table className="cctv-table board-edit-table">
          <thead>
            <tr><th>key</th><th>ชื่อที่แสดง</th><th>ชนิด</th><th>ตัวเลือก (คั่นด้วย ,)</th><th /></tr>
          </thead>
          <tbody>
            {fields.rows.map((f, i) => (
              <tr key={i}>
                <td><input className="board-cell-input" value={f.key} onChange={(e) => fields.update(i, { key: e.target.value.toLowerCase() })} placeholder="line" /></td>
                <td><input className="board-cell-input" value={f.label} onChange={(e) => fields.update(i, { label: e.target.value })} placeholder="Line / Process" /></td>
                <td>
                  <select value={f.type} onChange={(e) => fields.update(i, { type: e.target.value })}>
                    {Object.entries(FIELD_TYPE_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <input className="board-cell-input" value={f.options || ''} disabled={f.type !== 'select'} onChange={(e) => fields.update(i, { options: e.target.value })} />
                </td>
                <td>{rowTools(fields, i)}</td>
              </tr>
            ))}
            {fields.rows.length === 0 && (
              <tr><td colSpan={5} className="hint">ไม่มีช่องข้อมูลเพิ่มเติม (มีชื่อ / สถานะ / โซน / แผนผัง / หมายเหตุ ให้อยู่แล้ว)</td></tr>
            )}
          </tbody>
        </table>

        <div className="board-sub-head">
          <h3>สถานะ</h3>
          <button type="button" className="btn btn-dark btn-sm" onClick={() => states.setRows([...states.rows, { key: '', label: '', color: 'gray' }])}>
            <Plus size={14} /> เพิ่มสถานะ
          </button>
        </div>
        <table className="cctv-table board-edit-table">
          <thead>
            <tr><th>key</th><th>ชื่อที่แสดง</th><th>สี</th><th>ตัวอย่าง</th><th /></tr>
          </thead>
          <tbody>
            {states.rows.map((s, i) => (
              <tr key={i}>
                <td><input className="board-cell-input" value={s.key} onChange={(e) => states.update(i, { key: e.target.value.toLowerCase() })} placeholder="running" /></td>
                <td><input className="board-cell-input" value={s.label} onChange={(e) => states.update(i, { label: e.target.value })} placeholder="เดินงาน" /></td>
                <td>
                  <select value={s.color} onChange={(e) => states.update(i, { color: e.target.value })}>
                    {Object.entries(COLOR_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </td>
                <td><span className={`board-state ${s.color}`}>{s.label || '—'}</span></td>
                <td>{rowTools(states, i)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint">สถานะแรกในรายการ = ค่าเริ่มต้นตอนเพิ่มรายการใหม่</p>

        <div className="btn-row">
          <button type="submit" className="btn btn-green" disabled={busy || !form.name.trim()}>
            {busy ? 'กำลังบันทึก…' : 'บันทึก'}
          </button>
          <button type="button" className="btn btn-dark" onClick={onClose}>
            ยกเลิก
          </button>
        </div>
      </form>
    </div>
  );
}
