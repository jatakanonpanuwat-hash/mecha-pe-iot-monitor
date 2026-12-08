// frontend/src/components/sort/SortDashboard.js — Dashboard การ Sort: ซ้าย = แผนผังที่นั่ง, ขวา = ยอด Sort ของแต่ละคนในกะนี้
//
// ข้อมูลทั้งหมดมาจาก GET /sort/board (backend ดึงยอดจาก AS400 เป็นรอบแล้วเก็บไว้ — ไม่ยิง AS400 ตรงจากหน้านี้)
// ยอดรีเซ็ตตามกะ (เวลาเริ่มกะตั้งที่หน้า Set) · ไม่มีเป้าต่อคน — สีหมุดบอกแค่ว่ายังมียอดเพิ่มอยู่หรือไม่
// คนที่มียอดใน AS400 แต่ยังไม่ได้ผูกที่นั่ง แสดงในตารางด้วย (ที่นั่ง "—") จะได้ไม่มียอดหาย
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import cn from 'clsx';
import { AlertTriangle } from 'lucide-react';
import { getMaps, getSettings, getSortBoard } from '../../utils/api';
import { describeFilter, xdt } from '../../utils/exportExcel';
import { formatAgo } from '../../utils/monitor';
import { ExportButton } from '../shared/ExportButton';
import { FilterBar, useDataTable } from '../table/useDataTable';
import { parseMapIds, SEAT_STATES, SeatLegend, SeatMap, seatState } from './SeatMap';

// ⚠️ เท่ากับ POLL_MS ของ MonitorApp — backend ดึง AS400 ตาม SORT_SYNC_SEC แยกต่างหาก ถี่กว่านี้ไม่ได้ข้อมูลใหม่กว่า
const POLL_MS = 15000;

const COLS = {
  seat: { get: (r) => r.seat?.label || '' },
  code: { get: (r) => r.staff_code || '' },
  name: { get: (r) => r.staff_name || '' },
  qty: { get: (r) => r.qty },
  last: { get: (r) => (r.last_at ? new Date(r.last_at).getTime() : 0), text: (r) => (r.last_at ? xdt(r.last_at).slice(11) : '—') },
  state: { get: (r) => SEAT_STATES[r.state].order, text: (r) => SEAT_STATES[r.state].label },
  map: { get: (r) => r.mapName || '' },
};

export function SortDashboard() {
  const [board, setBoard] = useState(null);
  const [maps, setMaps] = useState([]);
  const [idleMin, setIdleMin] = useState(15);
  const [mapIds, setMapIds] = useState([]);
  const [error, setError] = useState('');
  const [mapId, setMapId] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const rowRefs = useRef(new Map());

  const load = useCallback(async () => {
    try {
      setBoard(await getSortBoard());
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
    getMaps().then(setMaps).catch(() => {});
    getSettings().then((s) => {
      setIdleMin(Math.max(1, parseInt(s.SORT_IDLE_MIN, 10) || 15));
      setMapIds(parseMapIds(s.SORT_MAP_IDS));
    }).catch(() => {});
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  const seats = useMemo(() => board?.seats || [], [board]);
  const countByCode = useMemo(() => {
    const m = new Map();
    for (const c of board?.counts || []) m.set(String(c.staff_code).toLowerCase(), c);
    return m;
  }, [board]);
  const countOf = useCallback((s) => (s.staff_code ? countByCode.get(s.staff_code.toLowerCase()) : null), [countByCode]);
  const stateOf = useCallback((s) => seatState(s, countOf(s), idleMin), [countOf, idleMin]);

  // แผนผังของแอปนี้ (ค่าตั้ง SORT_MAP_IDS ที่หน้า Set) + แผนผังที่มีที่นั่ง — เปิดแผนผังแรกเป็นค่าตั้งต้น
  const seatMaps = useMemo(
    () => maps.filter((m) => mapIds.includes(m.map_id) || seats.some((s) => s.map_id === m.map_id)),
    [maps, mapIds, seats]
  );
  const mapName = useCallback((id) => maps.find((m) => m.map_id === id)?.map_name || '', [maps]);
  useEffect(() => {
    if (!seatMaps.some((m) => m.map_id === mapId) && seatMaps[0]) setMapId(seatMaps[0].map_id);
  }, [seatMaps, mapId]);
  const map = maps.find((m) => m.map_id === mapId) || null;

  // แถวตาราง = ทุกที่นั่ง + คนที่มียอดแต่ไม่มีที่นั่ง · เรียงยอดมากไปน้อยเป็นค่าตั้งต้น
  const rows = useMemo(() => {
    const seated = new Set();
    const out = seats.map((s) => {
      const c = countOf(s);
      if (s.staff_code) seated.add(s.staff_code.toLowerCase());
      return {
        key: s.id, seat: s, staff_code: s.staff_code, staff_name: s.staff_name,
        qty: c?.qty ?? 0, last_at: c?.last_at || null, state: stateOf(s), mapName: mapName(s.map_id),
      };
    });
    for (const c of board?.counts || []) {
      if (seated.has(String(c.staff_code).toLowerCase())) continue;
      const last = c.last_at ? new Date(c.last_at).getTime() : 0;
      out.push({
        key: `x-${c.staff_code}`, seat: null, staff_code: c.staff_code, staff_name: c.staff_name || '',
        qty: c.qty, last_at: c.last_at, state: last && Date.now() - last <= idleMin * 60000 ? 'active' : 'idle', mapName: '',
      });
    }
    return out.sort((a, b) => b.qty - a.qty || String(a.seat?.label || '~').localeCompare(String(b.seat?.label || '~'), 'th', { numeric: true }));
  }, [seats, board, countOf, stateOf, mapName, idleMin]);
  const dt = useDataTable(rows, COLS);

  const staffed = rows.filter((r) => r.staff_code);
  const total = staffed.reduce((n, r) => n + (Number(r.qty) || 0), 0);
  const activeN = staffed.filter((r) => r.state === 'active').length;

  // คลิกหมุด → เลื่อนตารางไปแถวนั้น · คลิกแถว → สลับแผนผังไปที่ที่นั่งนั้น
  const selectSeat = (id) => {
    setSelectedId(id);
    rowRefs.current.get(id)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const selectRow = (r) => {
    if (!r.seat) return;
    setSelectedId(r.seat.id);
    if (r.seat.map_id !== mapId) setMapId(r.seat.map_id);
  };

  const sync = board?.sync;
  const excelCols = [
    { label: 'ที่นั่ง', value: (r) => r.seat?.label || '', width: 10 },
    { label: 'รหัสพนักงาน', value: (r) => r.staff_code || '', width: 14 },
    { label: 'ชื่อ', value: (r) => r.staff_name || '', width: 22 },
    { label: 'ยอด Sort', value: (r) => r.qty, width: 12 },
    { label: 'Sort ล่าสุด', value: (r) => xdt(r.last_at), width: 17 },
    { label: 'สถานะ', value: (r) => SEAT_STATES[r.state].label, width: 14 },
    { label: 'แผนผัง', value: (r) => r.mapName, width: 18 },
  ];

  return (
    <div className="sort-page">
      <div className="sort-kpis">
        <div className="kpi-card total">
          <span className="kpi-main">
            <span className="kpi-label">กะ</span>
            <span className="kpi-value sort-kpi-text">{board?.shift.label || '—'}</span>
          </span>
        </div>
        <div className="kpi-card total">
          <span className="kpi-main">
            <span className="kpi-label">ยอด Sort รวม</span>
            <span className="kpi-value">{total.toLocaleString()}</span>
          </span>
        </div>
        <div className="kpi-card mecha1">
          <span className="kpi-dot" />
          <span className="kpi-main">
            <span className="kpi-label">กำลัง Sort</span>
            <span className="kpi-value">{activeN} / {staffed.length} คน</span>
          </span>
        </div>
        <div className={cn('kpi-card', sync?.error ? 'offline' : 'total')}>
          <span className="kpi-main">
            <span className="kpi-label">ข้อมูลล่าสุด ({sync?.sourceLabel || '—'})</span>
            <span className="kpi-value sort-kpi-text">{sync?.lastOkAt ? formatAgo(sync.lastOkAt) : '—'}</span>
          </span>
        </div>
      </div>

      {sync?.source === 'mock' && (
        <div className="notice"><AlertTriangle size={14} /> ยอดที่เห็นเป็นข้อมูลตัวอย่าง — ยังไม่ได้ต่อ AS400</div>
      )}
      {sync?.source === 'off' && <div className="notice">ยังไม่ได้เปิดการดึงยอดจาก AS400 — เห็นเฉพาะที่นั่ง ยอดเป็น 0</div>}
      {sync?.error && <div className="notice error">ดึงยอดล่าสุดไม่สำเร็จ: {sync.error} — ตัวเลขที่เห็นเป็นยอดก่อนหน้า</div>}
      {error && <div className="notice error">{error}</div>}

      <div className="sort-split">
        <div className="dash-card sort-map-card">
          <div className="sort-card-head">
            <div className="sort-map-tabs">
              {seatMaps.map((m) => (
                <button key={m.map_id} className={cn('sort-tab', m.map_id === mapId && 'active')} onClick={() => setMapId(m.map_id)}>
                  {m.map_name}
                </button>
              ))}
            </div>
            <SeatLegend />
          </div>
          {board && !map ? (
            <div className="seat-map-empty hint">ยังไม่มีแผนผัง — ADMIN ไปที่เมนู Set เพื่ออัปโหลดแผนผังและวางที่นั่ง</div>
          ) : (
            <SeatMap
              map={map}
              seats={seats.filter((s) => s.map_id === mapId)}
              countOf={countOf}
              stateOf={stateOf}
              selectedId={selectedId}
              onSelect={selectSeat}
            />
          )}
        </div>

        <div className="dash-card sort-list-card">
          <div className="sort-card-head">
            <b>ยอด Sort รายคน</b>
            <ExportButton
              name="Sort-รายคน"
              title={`ยอด Sort รายคน ${board?.shift.label || ''} — MECHA PE IoT Monitor`}
              filter={describeFilter([['', dt.active ? `กรองหัวคอลัมน์ ${dt.active} คอลัมน์` : '']])}
              columns={excelCols}
              rows={dt.rows}
            />
          </div>
          <FilterBar dt={dt} />
          <div className="table-wrap sort-table-wrap">
            <table className="cctv-table list-page-table">
              <thead>
                <tr>
                  {dt.th('seat', 'ที่นั่ง')}
                  {dt.th('code', 'รหัส')}
                  {dt.th('name', 'ชื่อ')}
                  {dt.th('qty', 'Sort', { className: 'text-end' })}
                  {dt.th('last', 'ล่าสุด')}
                  {dt.th('state', 'สถานะ')}
                  {seatMaps.length > 1 && dt.th('map', 'แผนผัง')}
                </tr>
              </thead>
              <tbody>
                {dt.rows.map((r) => (
                  <tr
                    key={r.key}
                    ref={(el) => (r.seat ? (el ? rowRefs.current.set(r.seat.id, el) : rowRefs.current.delete(r.seat.id)) : null)}
                    className={cn(r.seat && 'click', r.seat && r.seat.id === selectedId && 'selected')}
                    onClick={() => selectRow(r)}
                  >
                    <td><b>{r.seat?.label || '—'}</b></td>
                    <td className="mono">{r.staff_code || '—'}</td>
                    <td>{r.staff_name || (r.staff_code ? '' : <span className="hint">ว่าง</span>)}</td>
                    <td className="mono text-end"><b>{r.staff_code ? r.qty.toLocaleString() : '—'}</b></td>
                    <td className="mono">{r.last_at ? formatAgo(r.last_at) : '—'}</td>
                    <td><span className={cn('seat-state', r.state)}><i className={cn('seat-dot', r.state)} /> {SEAT_STATES[r.state].label}</span></td>
                    {seatMaps.length > 1 && <td>{r.mapName || '—'}</td>}
                  </tr>
                ))}
                {board && dt.rows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="hint" style={{ textAlign: 'center', padding: 24 }}>
                      {rows.length ? 'ไม่มีรายการตามตัวกรอง' : 'ยังไม่มีที่นั่งและยังไม่มียอด Sort ในกะนี้'}
                    </td>
                  </tr>
                )}
                {!board && !error && (
                  <tr><td colSpan={7} className="hint">กำลังโหลด…</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
