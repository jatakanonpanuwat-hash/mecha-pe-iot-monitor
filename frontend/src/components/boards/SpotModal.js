// frontend/src/components/boards/SpotModal.js — ดู / เพิ่ม / แก้ "สิ่งที่เฝ้า" 1 รายการ (ห้อง / ตู้ / ...) + ของข้างใน (หมวด inventory)
// ปุ่มแก้ซ่อนตาม canEdit อย่างเดียว — backend กั้นซ้ำ (routes/monitorBoards.js requireEditor)
import { useEffect, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { confirmDialog } from '../ui/confirm';
import {
  createBoardItem, createBoardSpot, deleteBoardItem, deleteBoardSpot, getBoardSpot, updateBoardItem, updateBoardSpot,
} from '../../utils/api';
import { describeFilter, xdt } from '../../utils/exportExcel';
import { useAuth } from '../shared/auth';
import { useCatalog } from '../shared/catalog';
import { ExportButton } from '../shared/ExportButton';
import { FilterBar, useDataTable } from '../table/useDataTable';
import { BoardIcon, StateBadge, fieldText } from './boardUi';

const ITEM_COLS = {
  code: { get: (i) => i.code || '' },
  name: { get: (i) => i.name },
  qty: { get: (i) => (i.qty === null ? -Infinity : i.qty), text: (i) => (i.qty === null ? '' : String(i.qty)) },
  unit: { get: (i) => i.unit || '' },
  remark: { get: (i) => i.remark || '' },
};
const ITEM_EXCEL = [
  { label: 'รหัส', value: (i) => i.code || '', width: 14 },
  { label: 'ชื่อของ', value: (i) => i.name, width: 30 },
  { label: 'จำนวน', value: (i) => (i.qty === null ? '' : i.qty), width: 10 },
  { label: 'หน่วย', value: (i) => i.unit || '', width: 8 },
  { label: 'หมายเหตุ', value: (i) => i.remark || '', width: 30 },
  { label: 'แก้ล่าสุด', value: (i) => xdt(i.updated_at), width: 17 },
  { label: 'โดย', value: (i) => i.updated_by || '', width: 16 },
];
const EMPTY_ITEM = { code: '', name: '', qty: '', unit: '', remark: '' };

// spotId = null → เพิ่มใหม่
export function SpotModal({ category, spotId, maps, onClose, onChanged }) {
  const { canEdit } = useAuth();
  const catalog = useCatalog();
  const isNew = !spotId;
  const [spot, setSpot] = useState(null);
  const [form, setForm] = useState(null);
  const [editing, setEditing] = useState(isNew);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () =>
    getBoardSpot(spotId)
      .then((s) => {
        setSpot(s);
        setError('');
      })
      .catch((e) => setError(e.message));

  useEffect(() => {
    if (isNew) {
      setForm({ name: '', state: category.states[0]?.key || '', current_job: '', zone: '', map_id: '', remark: '', source_ref: '', data: {} });
    } else {
      load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spotId]);

  const startEdit = () => {
    setForm({
      name: spot.name, state: spot.state || '', current_job: spot.current_job || '', zone: spot.zone || '',
      map_id: spot.map_id || '', remark: spot.remark || '', source_ref: spot.source_ref || '', data: { ...(spot.data || {}) },
    });
    setEditing(true);
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const setData = (k) => (e) => setForm({ ...form, data: { ...form.data, [k]: e.target.value } });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (isNew) {
        const created = await createBoardSpot({ ...form, category_id: category.id });
        onChanged();
        onClose(created);
        return;
      }
      setSpot({ ...(await updateBoardSpot(spot.id, form)), items: spot.items });
      setEditing(false);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  // เปลี่ยนสถานะเร็ว ๆ จากหน้ารายละเอียด (ไม่ต้องเข้าโหมดแก้)
  const quickState = async (state) => {
    try {
      setSpot({ ...(await updateBoardSpot(spot.id, { state })), items: spot.items });
      onChanged();
    } catch (err) {
      setError(err.message);
    }
  };

  const remove = async () => {
    const extra = spot.items?.length ? `\n(ของข้างใน ${spot.items.length} รายการจะถูกลบด้วย)` : '';
    if (!(await confirmDialog({ title: `ลบ${category.name}`, message: `ลบ "${spot.name}"?${extra}`, confirmLabel: 'ลบ', danger: true }))) return;
    try {
      await deleteBoardSpot(spot.id);
      onChanged();
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };

  const mapName = (id) => (maps || []).find((m) => m.map_id === id)?.map_name || id || '—';
  const zoneName = (key) => catalog.zones.find((z) => z.key === key)?.label || key || '—';

  return (
    <div className="modal" onClick={() => onClose()}>
      <div className="modal-box wide board-modal" onClick={(e) => e.stopPropagation()}>
        <h2>
          <span className="board-modal-title">
            <BoardIcon name={category.icon} size={18} />
            {isNew ? `เพิ่ม${category.name}` : spot?.name || '…'}
          </span>
          <button className="mini-btn" onClick={() => onClose()} title="ปิด">
            <X />
          </button>
        </h2>
        {error && <div className="notice error">{error}</div>}

        {editing && form ? (
          <form onSubmit={save} className="board-form">
            <div className="settings-fields">
              <div className="form-group">
                <label>ชื่อ{category.name} *</label>
                <input autoFocus value={form.name} onChange={set('name')} maxLength={200} />
              </div>
              <div className="form-group">
                <label>สถานะ</label>
                <select value={form.state} onChange={set('state')}>
                  {category.states.map((s) => (
                    <option key={s.key} value={s.key}>{s.label}</option>
                  ))}
                </select>
              </div>
              {category.kind === 'job' && (
                <div className="form-group">
                  <label>งานที่กำลังรัน</label>
                  <input value={form.current_job} onChange={set('current_job')} maxLength={200} placeholder="เช่น เลข MO / ชื่องาน" />
                </div>
              )}
              {category.fields.map((f) => (
                <div className="form-group" key={f.key}>
                  <label>{f.label}</label>
                  {f.type === 'select' ? (
                    <select value={form.data[f.key] ?? ''} onChange={setData(f.key)}>
                      <option value="">—</option>
                      {(f.options || []).map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={f.type === 'number' ? 'number' : f.type === 'date' ? 'datetime-local' : 'text'}
                      step={f.type === 'number' ? 'any' : undefined}
                      value={form.data[f.key] ?? ''}
                      onChange={setData(f.key)}
                    />
                  )}
                </div>
              ))}
              <div className="form-group">
                <label>โซน</label>
                <select value={form.zone} onChange={set('zone')}>
                  <option value="">—</option>
                  {catalog.zones.map((z) => (
                    <option key={z.key} value={z.key}>{z.label}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>แผนผัง</label>
                <select value={form.map_id} onChange={set('map_id')}>
                  <option value="">—</option>
                  {(maps || []).map((m) => (
                    <option key={m.map_id} value={m.map_id}>{m.map_name}</option>
                  ))}
                </select>
              </div>
              {category.source === 'ipbass' && (
                <div className="form-group">
                  <label>รหัสอ้างอิง IPBASS</label>
                  <input value={form.source_ref} onChange={set('source_ref')} maxLength={100} placeholder="เตรียมไว้ — ยังไม่ดึงอัตโนมัติ" />
                </div>
              )}
            </div>
            <div className="form-group">
              <label>หมายเหตุ</label>
              <textarea rows={2} value={form.remark} onChange={set('remark')} maxLength={2000} />
            </div>
            <div className="btn-row">
              <button type="submit" className="btn btn-green" disabled={busy || !form.name.trim()}>
                {busy ? 'กำลังบันทึก…' : 'บันทึก'}
              </button>
              <button type="button" className="btn btn-dark" onClick={() => (isNew ? onClose() : setEditing(false))}>
                ยกเลิก
              </button>
            </div>
          </form>
        ) : spot ? (
          <>
            <div className="board-detail">
              <div className="board-detail-row">
                <span>สถานะ</span>
                {canEdit ? (
                  <span className="board-quick-states">
                    {category.states.map((s) => (
                      <button
                        key={s.key}
                        className={`board-state ${s.color} ${spot.state === s.key ? 'active' : 'dim'}`}
                        onClick={() => spot.state !== s.key && quickState(s.key)}
                        title={spot.state === s.key ? 'สถานะปัจจุบัน' : `เปลี่ยนเป็น ${s.label}`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </span>
                ) : (
                  <StateBadge category={category} state={spot.state} />
                )}
              </div>
              {category.kind === 'job' && (
                <div className="board-detail-row">
                  <span>งานที่กำลังรัน</span>
                  <b className="board-job">{spot.current_job || '—'}</b>
                </div>
              )}
              {category.fields.map((f) => (
                <div className="board-detail-row" key={f.key}>
                  <span>{f.label}</span>
                  <b>{fieldText(f, spot.data?.[f.key]) || '—'}</b>
                </div>
              ))}
              <div className="board-detail-row">
                <span>โซน / แผนผัง</span>
                <b>{zoneName(spot.zone)} · {mapName(spot.map_id)}</b>
              </div>
              {spot.remark && (
                <div className="board-detail-row">
                  <span>หมายเหตุ</span>
                  <b style={{ whiteSpace: 'pre-line' }}>{spot.remark}</b>
                </div>
              )}
              <div className="board-detail-row hint">
                <span>แก้ล่าสุด</span>
                <span>{xdt(spot.updated_at)}{spot.updated_by ? ` · ${spot.updated_by}` : ''}</span>
              </div>
            </div>
            {canEdit && (
              <div className="btn-row board-actions">
                <button className="btn btn-green" onClick={startEdit}>
                  <Pencil size={14} /> แก้ไข
                </button>
                <button className="btn btn-red" onClick={remove}>
                  <Trash2 size={14} /> ลบ
                </button>
              </div>
            )}
            {category.kind === 'inventory' && (
              <ItemsTable spot={spot} canEdit={canEdit} onChanged={() => { load(); onChanged(); }} onError={setError} />
            )}
          </>
        ) : (
          !error && <p className="hint">กำลังโหลด…</p>
        )}
      </div>
    </div>
  );
}

// ของในตู้ — เพิ่ม / แก้ในแถว / ลบ · ตารางมาตรฐาน (กรองหัวคอลัมน์ + freeze + Excel)
function ItemsTable({ spot, canEdit, onChanged, onError }) {
  const items = spot.items || [];
  const dt = useDataTable(items, ITEM_COLS);
  const [draft, setDraft] = useState(EMPTY_ITEM);
  const [edit, setEdit] = useState(null); // { id, ...ค่า }

  const run = async (fn) => {
    onError('');
    try {
      await fn();
      onChanged();
      return true;
    } catch (err) {
      onError(err.message);
      return false;
    }
  };
  const add = async (e) => {
    e.preventDefault();
    if (await run(() => createBoardItem(spot.id, draft))) setDraft(EMPTY_ITEM);
  };
  const saveEdit = async () => {
    const { id, ...patch } = edit;
    if (await run(() => updateBoardItem(id, patch))) setEdit(null);
  };
  const remove = async (it) => {
    if (!(await confirmDialog({ title: 'ลบของ', message: `ลบ "${it.name}" ออกจาก ${spot.name}?`, confirmLabel: 'ลบ', danger: true }))) return;
    run(() => deleteBoardItem(it.id));
  };
  const cell = (k, props = {}) => (
    <input className="board-cell-input" value={edit[k] ?? ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} {...props} />
  );

  return (
    <div className="board-items">
      <div className="board-items-head">
        <h3>ของข้างใน ({dt.rows.length})</h3>
        <ExportButton
          name="Items"
          title={`ของใน ${spot.name} — MECHA PE IoT Monitor`}
          filter={describeFilter([['', dt.active ? `กรองหัวคอลัมน์ ${dt.active} คอลัมน์` : '']])}
          columns={ITEM_EXCEL}
          rows={dt.rows}
        />
      </div>
      {canEdit && (
        <form className="board-item-add" onSubmit={add}>
          <input placeholder="รหัส" value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value })} maxLength={100} />
          <input placeholder="ชื่อของ *" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={200} />
          <input placeholder="จำนวน" type="number" step="any" value={draft.qty} onChange={(e) => setDraft({ ...draft, qty: e.target.value })} />
          <input placeholder="หน่วย" value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value })} maxLength={30} />
          <input placeholder="หมายเหตุ" value={draft.remark} onChange={(e) => setDraft({ ...draft, remark: e.target.value })} maxLength={1000} />
          <button className="btn btn-green btn-sm" disabled={!draft.name.trim()}>
            <Plus size={14} /> เพิ่ม
          </button>
        </form>
      )}
      <FilterBar dt={dt} />
      <div className="table-wrap board-items-wrap">
        <table className="cctv-table board-table">
          <thead>
            <tr>
              {dt.th('name', 'ชื่อของ')}
              {dt.th('code', 'รหัส')}
              {dt.th('qty', 'จำนวน')}
              {dt.th('unit', 'หน่วย')}
              {dt.th('remark', 'หมายเหตุ')}
              {canEdit && <th>จัดการ</th>}
            </tr>
          </thead>
          <tbody>
            {dt.rows.map((it) =>
              edit?.id === it.id ? (
                <tr key={it.id}>
                  <td>{cell('name', { autoFocus: true })}</td>
                  <td>{cell('code')}</td>
                  <td>{cell('qty', { type: 'number', step: 'any' })}</td>
                  <td>{cell('unit')}</td>
                  <td>{cell('remark')}</td>
                  <td>
                    <span className="users-actions">
                      <button className="mini-btn" title="บันทึก" onClick={saveEdit} disabled={!String(edit.name || '').trim()}>
                        <Check />
                      </button>
                      <button className="mini-btn" title="ยกเลิก" onClick={() => setEdit(null)}>
                        <X />
                      </button>
                    </span>
                  </td>
                </tr>
              ) : (
                <tr key={it.id}>
                  <td>{it.name}</td>
                  <td className="mono">{it.code || '—'}</td>
                  <td className="mono">{it.qty === null ? '—' : it.qty.toLocaleString('th-TH')}</td>
                  <td>{it.unit || ''}</td>
                  <td>{it.remark || ''}</td>
                  {canEdit && (
                    <td>
                      <span className="users-actions">
                        <button className="mini-btn" title="แก้ไข" onClick={() => setEdit({ id: it.id, name: it.name, code: it.code || '', qty: it.qty ?? '', unit: it.unit || '', remark: it.remark || '' })}>
                          <Pencil />
                        </button>
                        <button className="mini-btn" title="ลบ" onClick={() => remove(it)}>
                          <Trash2 />
                        </button>
                      </span>
                    </td>
                  )}
                </tr>
              )
            )}
            {dt.rows.length === 0 && (
              <tr>
                <td colSpan={canEdit ? 6 : 5} className="hint">{items.length ? 'ไม่มีรายการตามตัวกรอง' : 'ยังไม่มีของ'}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
