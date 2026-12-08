// frontend/src/components/sort/SortSettings.js — ตั้งค่า Dashboard การ Sort (ADMIN): เวลากะ + วาง / ผูกที่นั่งพนักงานบนแผนผัง
//
// วางที่นั่ง: คลิกที่ว่างบนแผนผัง → กรอกชื่อที่นั่ง + รหัสพนักงาน · ลากหมุดเพื่อย้าย (บันทึกทันทีตอนปล่อย) · คลิกหมุดเพื่อแก้ / ลบ
// รหัสพนักงานต้องตรงกับรหัสในข้อมูลจาก AS400 — ใช้จับคู่ยอดกับที่นั่ง
// แผนผัง: อัปโหลดรูปใหม่ หรือเลือกแผนผังที่มีอยู่แล้วในระบบ → เก็บ map_id ไว้ในค่าตั้ง SORT_MAP_IDS
//   (รูปเก็บในชุดแผนผังเดียวกับแอป Monitoring Device — เอาออกจากแอปนี้ไม่ได้ลบรูป)
// ⚠️ ซ่อนหน้านี้จากคนที่ไม่ใช่ ADMIN อย่างเดียวไม่พอ — backend เช็ค requireAdmin ทุกเส้นที่แก้ (routes/sort.js, routes/settings.js)
import { useCallback, useEffect, useMemo, useState } from 'react';
import cn from 'clsx';
import { Plus, Save, Trash2, Upload, X } from 'lucide-react';
import {
  createSortSeat, deleteSortSeat, getMaps, getSettings, getSortBoard, saveSettings, updateSortSeat, uploadMap,
} from '../../utils/api';
import { useAuth } from '../shared/auth';
import { confirmDialog } from '../ui/confirm';
import { parseMapIds, SeatMap } from './SeatMap';

const EMPTY_FORM = { label: '', staff_code: '', staff_name: '', remark: '' };

export function SortSettings() {
  const { isAdmin } = useAuth();
  const [maps, setMaps] = useState([]);
  const [seats, setSeats] = useState([]);
  const [mapId, setMapId] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // แก้ที่นั่ง: editing = { id } (ที่มีอยู่) หรือ { x, y } (จุดใหม่ที่คลิก)
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);

  const [shift, setShift] = useState(null); // { SORT_SHIFT_DAY_START, ... }

  // แผนผังของแอปนี้ + ฟอร์มเพิ่มแผนผัง (อัปโหลดใหม่ / เลือกที่มีอยู่)
  const [mapIds, setMapIds] = useState([]);
  const [adding, setAdding] = useState(false);
  const [upFile, setUpFile] = useState(null);
  const [upName, setUpName] = useState('');
  const [pickId, setPickId] = useState('');

  const loadSeats = useCallback(async () => {
    const b = await getSortBoard();
    setSeats(b.seats);
  }, []);

  useEffect(() => {
    getMaps().then(setMaps).catch((err) => setError(err.message));
    loadSeats().catch((err) => setError(err.message));
    getSettings().then((s) => {
      setShift({
        SORT_SHIFT_DAY_START: s.SORT_SHIFT_DAY_START, SORT_SHIFT_NIGHT_START: s.SORT_SHIFT_NIGHT_START,
        SORT_IDLE_MIN: s.SORT_IDLE_MIN, SORT_SYNC_SEC: s.SORT_SYNC_SEC,
      });
      setMapIds(parseMapIds(s.SORT_MAP_IDS));
    }).catch(() => {});
  }, [loadSeats]);

  const mapSeats = useMemo(() => seats.filter((s) => s.map_id === mapId), [seats, mapId]);
  const seatCount = useMemo(() => {
    const m = {};
    for (const s of seats) m[s.map_id] = (m[s.map_id] || 0) + 1;
    return m;
  }, [seats]);
  // แผนผังที่เลือกไว้ + แผนผังที่มีที่นั่งอยู่ (กันที่นั่งหายจากจอถ้ารายการถูกแก้)
  const sortMaps = useMemo(
    () => maps.filter((m) => mapIds.includes(m.map_id) || seatCount[m.map_id]),
    [maps, mapIds, seatCount]
  );
  const otherMaps = maps.filter((m) => !sortMaps.includes(m));
  useEffect(() => {
    if (!sortMaps.some((m) => m.map_id === mapId)) setMapId(sortMaps[0]?.map_id || '');
  }, [sortMaps, mapId]);
  const map = sortMaps.find((m) => m.map_id === mapId) || null;

  const flash = (msg) => {
    setInfo(msg);
    setError('');
    setTimeout(() => setInfo(''), 2500);
  };
  const fail = (err) => {
    setError(err.message);
    setInfo('');
  };

  const openSeat = (id) => {
    const s = seats.find((x) => x.id === id);
    if (!s) return;
    setEditing({ id });
    setForm({ label: s.label, staff_code: s.staff_code || '', staff_name: s.staff_name || '', remark: s.remark || '' });
  };
  const openNew = ({ x, y }) => {
    setEditing({ x, y });
    setForm(EMPTY_FORM);
  };
  const closeForm = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
  };

  const saveSeat = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      if (editing.id) {
        await updateSortSeat(editing.id, form);
        flash(`บันทึกที่นั่ง ${form.label} แล้ว`);
      } else {
        await createSortSeat({ ...form, map_id: mapId, x_percent: editing.x, y_percent: editing.y });
        flash(`เพิ่มที่นั่ง ${form.label} แล้ว`);
      }
      await loadSeats();
      closeForm();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const removeSeat = async () => {
    const s = seats.find((x) => x.id === editing?.id);
    if (!s) return;
    const ok = await confirmDialog({
      title: 'ลบที่นั่ง', message: `ลบที่นั่ง ${s.label}${s.staff_name ? ` (${s.staff_name})` : ''}?`, confirmLabel: 'ลบ', danger: true,
    });
    if (!ok) return;
    try {
      await deleteSortSeat(s.id);
      await loadSeats();
      closeForm();
      flash(`ลบที่นั่ง ${s.label} แล้ว`);
    } catch (err) {
      fail(err);
    }
  };

  // ลากย้าย: ขยับบนจอทันที แล้วค่อยบันทึก — บันทึกไม่ผ่านโหลดตำแหน่งจริงกลับมา
  const moveSeat = async (id, x, y) => {
    setSeats((list) => list.map((s) => (s.id === id ? { ...s, x_percent: x, y_percent: y } : s)));
    try {
      await updateSortSeat(id, { x_percent: x, y_percent: y });
    } catch (err) {
      fail(err);
      loadSeats().catch(() => {});
    }
  };

  const saveMapIds = async (ids) => {
    await saveSettings({ SORT_MAP_IDS: ids.join(',') });
    setMapIds(ids);
  };
  const closeAdd = () => {
    setAdding(false);
    setUpFile(null);
    setUpName('');
    setPickId('');
  };
  const addMap = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      let id = pickId;
      if (upFile) {
        const m = await uploadMap(upFile, upName.trim() || upFile.name.replace(/\.[^.]+$/, ''));
        setMaps(await getMaps());
        id = m.map_id;
      }
      if (!id) return;
      await saveMapIds([...mapIds.filter((x) => x !== id), id]);
      setMapId(id);
      closeForm();
      closeAdd();
      flash('เพิ่มแผนผังแล้ว — คลิกบนแผนผังเพื่อวางที่นั่ง');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };
  const removeMap = async () => {
    if (!map) return;
    const ok = await confirmDialog({
      title: 'เอาแผนผังออก',
      message: `เอาแผนผัง ${map.map_name} ออกจากแอปนี้? (รูปยังอยู่ในระบบ ไม่ได้ลบ)`,
      confirmLabel: 'เอาออก',
    });
    if (!ok) return;
    try {
      await saveMapIds(mapIds.filter((x) => x !== map.map_id));
      closeForm();
      flash(`เอาแผนผัง ${map.map_name} ออกแล้ว`);
    } catch (err) {
      fail(err);
    }
  };

  const saveShift = async (e) => {
    e.preventDefault();
    try {
      await saveSettings(shift);
      flash('บันทึกเวลากะแล้ว');
    } catch (err) {
      fail(err);
    }
  };

  if (!isAdmin) {
    return <div className="settings-gate"><h3>หน้านี้สำหรับ Admin</h3><p>ตั้งเวลากะและวางที่นั่งได้เฉพาะ Admin</p></div>;
  }

  const setF = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const setS = (k) => (e) => setShift({ ...shift, [k]: e.target.value });

  return (
    <div className="sort-page">
      {error && <div className="notice error">{error}</div>}
      {info && <div className="notice ok">{info}</div>}

      <div className="sort-split sort-settings">
        <div className="dash-card sort-map-card">
          <div className="sort-card-head">
            <div className="sort-map-tabs">
              {sortMaps.map((m) => (
                <button
                  key={m.map_id}
                  className={cn('sort-tab', m.map_id === mapId && 'active')}
                  onClick={() => { setMapId(m.map_id); closeForm(); }}
                >
                  {m.map_name} <small>{seatCount[m.map_id] || 0}</small>
                </button>
              ))}
              <button className="sort-tab add" onClick={() => { closeForm(); setAdding(true); }} title="เพิ่มแผนผัง">
                <Plus size={12} /> แผนผัง
              </button>
            </div>
            {map && (
              seatCount[map.map_id]
                ? <span className="hint">คลิกที่ว่างเพื่อเพิ่มที่นั่ง · ลากหมุดเพื่อย้าย · คลิกหมุดเพื่อแก้</span>
                : <button className="sort-tab add" onClick={removeMap}><X size={12} /> เอาแผนผังนี้ออก</button>
            )}
          </div>
          {!map ? (
            <div className="seat-map-empty hint">ยังไม่มีแผนผัง — กด "+ แผนผัง" เพื่ออัปโหลดรูปแผนผัง</div>
          ) : (
          <SeatMap
            map={map}
            seats={mapSeats}
            countOf={() => null}
            stateOf={(s) => (s.staff_code ? 'active' : 'empty')}
            selectedId={editing?.id || null}
            onSelect={openSeat}
            editable
            onAdd={openNew}
            onMove={moveSeat}
            pending={editing && !editing.id ? editing : null}
          />
          )}
        </div>

        <div className="sort-side">
          {adding && (
            <form className="dash-card" onSubmit={addMap}>
              <div className="sort-card-head">
                <b>เพิ่มแผนผัง</b>
                <button type="button" className="panel-close" onClick={closeAdd} title="ปิด"><X /></button>
              </div>
              <div className="form-group">
                <label>อัปโหลดรูปใหม่ (PNG / JPG)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setUpFile(f);
                    setPickId('');
                    if (f && !upName) setUpName(f.name.replace(/\.[^.]+$/, ''));
                  }}
                />
              </div>
              {upFile && (
                <div className="form-group">
                  <label>ชื่อแผนผัง</label>
                  <input value={upName} onChange={(e) => setUpName(e.target.value)} maxLength={100} />
                </div>
              )}
              {!upFile && otherMaps.length > 0 && (
                <div className="form-group">
                  <label>หรือเลือกแผนผังที่มีอยู่ในระบบ</label>
                  <select value={pickId} onChange={(e) => setPickId(e.target.value)}>
                    <option value="">— เลือก —</option>
                    {otherMaps.map((m) => <option key={m.map_id} value={m.map_id}>{m.map_name}{m.floor ? ` (${m.floor})` : ''}</option>)}
                  </select>
                </div>
              )}
              <span className="hint">รูปแผนผังเก็บรวมกับแผนผังของแอป Monitoring Device</span>
              <div className="sort-form-actions">
                <span className="spacer" />
                <button type="submit" className="btn btn-green btn-sm" disabled={busy || (!upFile && !pickId)}>
                  <Upload size={14} /> {busy ? 'กำลังบันทึก...' : 'เพิ่มแผนผัง'}
                </button>
              </div>
            </form>
          )}

          <div className="dash-card">
            {editing ? (
              <form onSubmit={saveSeat}>
                <div className="sort-card-head">
                  <b>{editing.id ? `แก้ที่นั่ง ${seats.find((s) => s.id === editing.id)?.label || ''}` : 'เพิ่มที่นั่งใหม่'}</b>
                  <button type="button" className="panel-close" onClick={closeForm} title="ปิด"><X /></button>
                </div>
                <div className="form-group">
                  <label>ชื่อที่นั่ง *</label>
                  <input autoFocus value={form.label} onChange={setF('label')} placeholder="เช่น A1" maxLength={50} />
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>รหัสพนักงาน</label>
                    <input value={form.staff_code} onChange={setF('staff_code')} placeholder="ว่าง = ที่นั่งว่าง" maxLength={30} />
                  </div>
                  <div className="form-group">
                    <label>ชื่อพนักงาน</label>
                    <input value={form.staff_name} onChange={setF('staff_name')} maxLength={100} />
                  </div>
                </div>
                <span className="hint">รหัสพนักงานต้องตรงกับรหัสในข้อมูล AS400 — ใช้จับคู่ยอด Sort กับที่นั่ง</span>
                <div className="form-group">
                  <label>หมายเหตุ</label>
                  <input value={form.remark} onChange={setF('remark')} maxLength={200} />
                </div>
                <div className="sort-form-actions">
                  {editing.id && (
                    <button type="button" className="btn btn-red btn-sm" onClick={removeSeat}><Trash2 size={14} /> ลบ</button>
                  )}
                  <span className="spacer" />
                  <button type="submit" className="btn btn-green btn-sm" disabled={busy || !form.label.trim()}>
                    <Save size={14} /> {busy ? 'กำลังบันทึก...' : 'บันทึก'}
                  </button>
                </div>
              </form>
            ) : (
              <p className="hint">{map ? 'คลิกบนแผนผังเพื่อเพิ่มที่นั่ง หรือคลิกหมุดที่มีอยู่เพื่อแก้ไข' : 'เพิ่มแผนผังก่อน แล้วคลิกบนแผนผังเพื่อวางที่นั่ง'}</p>
            )}
          </div>

          {shift && (
            <form className="dash-card" onSubmit={saveShift}>
              <div className="sort-card-head"><b>เวลากะ</b></div>
              <div className="form-row">
                <div className="form-group">
                  <label>เริ่มกะเช้า</label>
                  <input type="time" value={shift.SORT_SHIFT_DAY_START} onChange={setS('SORT_SHIFT_DAY_START')} />
                </div>
                <div className="form-group">
                  <label>เริ่มกะดึก</label>
                  <input type="time" value={shift.SORT_SHIFT_NIGHT_START} onChange={setS('SORT_SHIFT_NIGHT_START')} />
                </div>
              </div>
              <span className="hint">ยอด Sort เริ่มนับใหม่ทุกครั้งที่ขึ้นกะ · กะดึกจบเมื่อกะเช้าวันถัดไปเริ่ม</span>
              <div className="form-row">
                <div className="form-group">
                  <label>ไม่มียอดเพิ่มกี่นาที = ไม่เคลื่อนไหว</label>
                  <input type="number" min="1" max="240" value={shift.SORT_IDLE_MIN} onChange={setS('SORT_IDLE_MIN')} />
                </div>
                <div className="form-group">
                  <label>ดึงยอดจาก AS400 ทุกกี่วินาที</label>
                  <input type="number" min="15" max="3600" value={shift.SORT_SYNC_SEC} onChange={setS('SORT_SYNC_SEC')} />
                </div>
              </div>
              <div className="sort-form-actions">
                <span className="spacer" />
                <button type="submit" className="btn btn-green btn-sm"><Save size={14} /> บันทึกเวลากะ</button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
