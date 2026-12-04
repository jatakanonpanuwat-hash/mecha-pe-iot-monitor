// frontend/src/components/pages/BoardsPage.js — เมนู Monitor: ห้องรันงานอะไร / ตู้มีของอะไร / หมวดอื่นที่ ADMIN เพิ่มเอง
// แท็บ = หมวดที่เปิดใช้ (backend/routes/monitorBoards.js) · ตารางมาตรฐาน (กรองหัวคอลัมน์ + freeze + Excel)
// ข้อมูลกรอกในเว็บ — หมวดที่ตั้ง source = ipbass มีช่อง "รหัสอ้างอิง" เตรียมไว้ ยังไม่ดึงอัตโนมัติ
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Map as MapIcon, Plus, Search, X } from 'lucide-react';
import cn from 'clsx';
import { getBoardCategories, getBoardSpots, searchBoardItems } from '../../utils/api';
import { describeFilter, xdt } from '../../utils/exportExcel';
import { useAuth } from '../shared/auth';
import { useCatalog } from '../shared/catalog';
import { ExportButton } from '../shared/ExportButton';
import { FilterBar, useDataTable } from '../table/useDataTable';
import { BoardIcon, StateBadge, fieldText, stateOf } from '../boards/boardUi';
import { SpotModal } from '../boards/SpotModal';

const POLL_MS = 15000; // ⚠️ เท่ากับ POLL_MS ของ MonitorApp — หลายคนแก้พร้อมกันจะเห็นของกันและกัน
const TAB_KEY = 'monitoring-device:boards-tab';

export function BoardsPage({ onClose, maps }) {
  const [cats, setCats] = useState(null);
  const [activeId, setActiveId] = useState(() => {
    try {
      return localStorage.getItem(TAB_KEY) || '';
    } catch {
      return '';
    }
  });
  const [error, setError] = useState('');

  useEffect(() => {
    getBoardCategories()
      .then((c) => {
        setCats(c);
        setError('');
      })
      .catch((e) => setError(e.message));
  }, []);

  const active = (cats || []).find((c) => c.id === activeId) || (cats || [])[0] || null;
  const pick = (id) => {
    setActiveId(id);
    try {
      localStorage.setItem(TAB_KEY, id);
    } catch {
      /* storage ใช้ไม่ได้ */
    }
  };

  return (
    <div className="dash-page">
      <div className="dash-inner">
        <h2 className="dash-head">
          Monitor
          <button className="btn btn-dark btn-sm dash-back" onClick={onClose} title="กลับไปที่แผนผัง">
            <MapIcon size={14} /> กลับไปแผนผัง
          </button>
        </h2>
        {error && <div className="notice error">{error}</div>}
        {cats && cats.length === 0 && (
          <div className="dash-card dash-empty">ยังไม่มีหมวด — ADMIN เพิ่มได้ที่ Settings → หมวด Monitor</div>
        )}
        {cats && cats.length > 0 && (
          <div className="board-tabs" role="tablist">
            {cats.map((c) => (
              <button
                key={c.id}
                role="tab"
                aria-selected={active?.id === c.id}
                className={cn('board-tab', active?.id === c.id && 'active')}
                onClick={() => pick(c.id)}
              >
                <BoardIcon name={c.icon} size={15} />
                {c.name}
              </button>
            ))}
          </div>
        )}
        {/* key = หมวด: เปลี่ยนแท็บแล้วตัวกรอง/การเรียงเริ่มใหม่ (คอลัมน์แต่ละหมวดไม่เหมือนกัน) */}
        {active && <CategoryBoard key={active.id} category={active} maps={maps} />}
      </div>
    </div>
  );
}

function CategoryBoard({ category, maps }) {
  const { canEdit } = useAuth();
  const catalog = useCatalog();
  const [spots, setSpots] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [open, setOpen] = useState(null); // { id } | { id: null } = เพิ่มใหม่

  const load = useCallback(
    () =>
      getBoardSpots(category.id)
        .then((s) => {
          setSpots(s);
          setError('');
        })
        .catch((e) => setError(e.message)),
    [category.id]
  );

  useEffect(() => {
    load();
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  const zoneName = useCallback((key) => catalog.zones.find((z) => z.key === key)?.label || key || '', [catalog.zones]);
  const mapName = useCallback((id) => (maps || []).find((m) => m.map_id === id)?.map_name || id || '', [maps]);
  const isJob = category.kind === 'job';
  const isInv = category.kind === 'inventory';

  // คอลัมน์สร้างจากช่องข้อมูลของหมวด
  const cols = useMemo(() => {
    const c = {
      name: { get: (s) => s.name },
      state: {
        get: (s) => category.states.findIndex((x) => x.key === s.state),
        text: (s) => stateOf(category, s.state).label,
      },
    };
    if (isJob) c.job = { get: (s) => s.current_job || '' };
    if (isInv) c.items = { get: (s) => s.item_count };
    for (const f of category.fields) {
      c[`f_${f.key}`] = {
        get: (s) => (f.type === 'number' ? Number(s.data?.[f.key] ?? -Infinity) : s.data?.[f.key] ?? ''),
        text: (s) => fieldText(f, s.data?.[f.key]),
      };
    }
    c.zone = { get: (s) => zoneName(s.zone) };
    c.map = { get: (s) => mapName(s.map_id) };
    c.updated = { get: (s) => new Date(s.updated_at).getTime() || 0, text: (s) => xdt(s.updated_at).slice(0, 10) };
    return c;
  }, [category, isJob, isInv, zoneName, mapName]);

  const excelCols = useMemo(
    () => [
      { label: 'ชื่อ', value: (s) => s.name, width: 22 },
      { label: 'สถานะ', value: (s) => stateOf(category, s.state).label, width: 14 },
      ...(isJob ? [{ label: 'งานที่กำลังรัน', value: (s) => s.current_job || '', width: 22 }] : []),
      ...(isInv ? [{ label: 'จำนวนรายการของ', value: (s) => s.item_count, width: 12 }] : []),
      ...category.fields.map((f) => ({ label: f.label, value: (s) => fieldText(f, s.data?.[f.key]), width: 16 })),
      { label: 'โซน', value: (s) => zoneName(s.zone), width: 14 },
      { label: 'แผนผัง', value: (s) => mapName(s.map_id), width: 18 },
      { label: 'หมายเหตุ', value: (s) => s.remark || '', width: 30 },
      { label: 'แก้ล่าสุด', value: (s) => xdt(s.updated_at), width: 17 },
      { label: 'โดย', value: (s) => s.updated_by || '', width: 16 },
    ],
    [category, isJob, isInv, zoneName, mapName]
  );

  const counts = useMemo(() => {
    const m = {};
    for (const s of spots || []) m[s.state] = (m[s.state] || 0) + 1;
    return m;
  }, [spots]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (spots || []).filter((s) => {
      if (stateFilter && s.state !== stateFilter) return false;
      if (!needle) return true;
      const hay = [s.name, s.current_job, s.remark, ...Object.values(s.data || {})].join(' ').toLowerCase();
      return hay.includes(needle);
    });
  }, [spots, q, stateFilter]);
  const dt = useDataTable(filtered, cols);
  const colCount = 5 + (isJob ? 1 : 0) + (isInv ? 1 : 0) + category.fields.length;

  return (
    <>
      <div className="board-kpis">
        <button className={cn('kpi-card clickable', !stateFilter && 'board-kpi-on')} onClick={() => setStateFilter('')}>
          <span className="kpi-dot board-dot all" />
          <span className="kpi-main">
            <span className="kpi-label">ทั้งหมด</span>
            <span className="kpi-value">{(spots || []).length}</span>
          </span>
        </button>
        {category.states.map((s) => (
          <button
            key={s.key}
            className={cn('kpi-card clickable', stateFilter === s.key && 'board-kpi-on', !counts[s.key] && 'has-zero')}
            onClick={() => setStateFilter(stateFilter === s.key ? '' : s.key)}
            title={`กรองเฉพาะ ${s.label}`}
          >
            <span className={`kpi-dot board-dot ${s.color}`} />
            <span className="kpi-main">
              <span className="kpi-label">{s.label}</span>
              <span className="kpi-value">{counts[s.key] || 0}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="users-toolbar">
        <label className="users-search">
          <Search size={14} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`ค้นชื่อ${category.name}${isJob ? ' / งาน' : ''} / ข้อมูล`} />
          {q && (
            <button className="mini-btn" onClick={() => setQ('')} title="ล้าง">
              <X />
            </button>
          )}
        </label>
        <ExportButton
          name={`Monitor-${category.name}`}
          title={`Monitor: ${category.name} — MECHA PE IoT Monitor`}
          filter={describeFilter([
            ['ค้น', q],
            ['สถานะ', stateFilter ? stateOf(category, stateFilter).label : ''],
            ['', dt.active ? `กรองหัวคอลัมน์ ${dt.active} คอลัมน์` : ''],
          ])}
          columns={excelCols}
          rows={dt.rows}
        />
        {canEdit && (
          <button className="btn btn-green btn-sm" onClick={() => setOpen({ id: null })}>
            <Plus size={14} /> เพิ่ม{category.name}
          </button>
        )}
      </div>

      {isInv && <ItemSearch spots={spots || []} onOpen={(id) => setOpen({ id })} />}

      <FilterBar dt={dt} />
      {error && <div className="notice error">{error}</div>}
      <div className="dash-card list-page-card table-wrap">
        <table className="cctv-table list-page-table board-table">
          <thead>
            <tr>
              {dt.th('name', 'ชื่อ')}
              {dt.th('state', 'สถานะ')}
              {isJob && dt.th('job', 'งานที่กำลังรัน')}
              {isInv && dt.th('items', 'ของข้างใน')}
              {category.fields.map((f) => dt.th(`f_${f.key}`, f.label))}
              {dt.th('zone', 'โซน')}
              {dt.th('map', 'แผนผัง')}
              {dt.th('updated', 'แก้ล่าสุด')}
            </tr>
          </thead>
          <tbody>
            {dt.rows.map((s) => (
              <tr key={s.id} className="click" onClick={() => setOpen({ id: s.id })}>
                <td><b>{s.name}</b></td>
                <td><StateBadge category={category} state={s.state} /></td>
                {isJob && <td className="board-job">{s.current_job || '—'}</td>}
                {isInv && <td className="mono">{s.item_count}</td>}
                {category.fields.map((f) => (
                  <td key={f.key}>{fieldText(f, s.data?.[f.key]) || '—'}</td>
                ))}
                <td>{zoneName(s.zone) || '—'}</td>
                <td>{mapName(s.map_id) || '—'}</td>
                <td className="mono" style={{ whiteSpace: 'nowrap' }} title={s.updated_by || ''}>
                  {xdt(s.updated_at)}
                </td>
              </tr>
            ))}
            {spots && dt.rows.length === 0 && (
              <tr>
                <td colSpan={colCount} className="hint" style={{ textAlign: 'center', padding: 24 }}>
                  {spots.length ? 'ไม่มีรายการตามตัวกรอง' : `ยังไม่มี${category.name}${canEdit ? ' — กด "เพิ่ม" เพื่อเริ่ม' : ''}`}
                </td>
              </tr>
            )}
            {!spots && !error && (
              <tr>
                <td colSpan={colCount} className="hint">กำลังโหลด…</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {open && (
        <SpotModal
          key={open.id || 'new'}
          category={category}
          spotId={open.id}
          maps={maps}
          onChanged={load}
          onClose={(created) => setOpen(created ? { id: created.id } : null)}
        />
      )}
    </>
  );
}

// ค้นของทุกตู้ในหมวดนี้: พิมพ์ชื่อ/รหัส แล้วบอกว่าอยู่ตู้ไหน
function ItemSearch({ spots, onOpen }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState(null);
  const ids = useMemo(() => new Set(spots.map((s) => s.id)), [spots]);

  useEffect(() => {
    const text = q.trim();
    if (!text) {
      setHits(null);
      return undefined;
    }
    // หน่วงนิดหนึ่ง ไม่ยิงทุกตัวอักษร
    const t = setTimeout(() => {
      searchBoardItems(text)
        .then((rows) => setHits(rows.filter((r) => ids.has(r.spot_id))))
        .catch(() => setHits([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q, ids]);

  return (
    <div className="board-item-search">
      <label className="users-search">
        <Search size={14} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นของ: พิมพ์ชื่อหรือรหัส แล้วดูว่าอยู่ตู้ไหน" />
      </label>
      {hits && (
        <div className="board-item-hits">
          {hits.length === 0 ? (
            <span className="hint">ไม่พบของที่ตรงกับ "{q.trim()}"</span>
          ) : (
            hits.map((h) => (
              <button key={h.id} className="board-hit" onClick={() => onOpen(h.spot_id)}>
                <b>{h.name}</b>
                {h.code && <span className="mono">{h.code}</span>}
                {h.qty !== null && <span>{h.qty.toLocaleString('th-TH')} {h.unit || ''}</span>}
                <span className="board-hit-where">อยู่ที่ {h.spot_name}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
