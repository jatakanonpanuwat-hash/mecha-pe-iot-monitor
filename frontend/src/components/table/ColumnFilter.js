// frontend/src/components/table/ColumnFilter.js — หัวคอลัมน์ที่เรียง + กรองแบบ Excel ได้ (ใช้ผ่าน useDataTable().th)
//
// ก๊อปจาก skill korn-ui-theme แต่แอปนี้ไม่มี react-bootstrap → popover ทำเองด้วย createPortal + position: fixed
// ⚠️ popover ต้อง render ใน body ไม่งั้นกล่องเลื่อน .table-wrap ตัดขอบทิ้ง — CSS ของ .mc-colf จึงไม่อยู่ใต้ .cctv-app
// ⚠️ ตำแหน่งคิดตอนเปิดครั้งเดียว — เลื่อนหน้า/ย่อจอแล้วปิดเอง (ปุ่มกรวยย้ายที่แล้ว popover ค้างผิดที่)
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDownUp, ArrowDownWideNarrow, ArrowUpNarrowWide, ChevronDown, ChevronUp, Filter } from 'lucide-react';
import { EMPTY_LABEL } from './dataTable';

const MAX_SHOWN = 300; // คอลัมน์ที่ค่าไม่ซ้ำเยอะ (รหัส/ชื่อ) แสดงแค่นี้ ที่เหลือหาด้วยช่องค้นหา
const POP_W = 280;

function FilterPanel({ options, selected, sortDir, onSort, onApply, onClose }) {
  const [q, setQ] = useState('');
  // ร่างของค่าที่ติ๊ก — กด "ตกลง" แล้วถึงกรองจริง (เหมือน Excel)
  const [draft, setDraft] = useState(() => new Set(selected || options.map((o) => o.value)));
  const allRef = useRef(null);
  const searchRef = useRef(null);

  // ⚠️ ห้ามใช้ autoFocus — focus ก่อนจัดตำแหน่งเสร็จแล้วหน้าเลื่อนไปหา
  useEffect(() => {
    const t = setTimeout(() => searchRef.current?.focus({ preventScroll: true }), 0);
    return () => clearTimeout(t);
  }, []);

  const needle = q.trim().toLowerCase();
  const matched = useMemo(
    () => (needle ? options.filter((o) => (o.value || EMPTY_LABEL).toLowerCase().includes(needle)) : options),
    [options, needle]
  );
  const shown = matched.slice(0, MAX_SHOWN);
  const nOn = matched.filter((o) => draft.has(o.value)).length;
  const allOn = matched.length > 0 && nOn === matched.length;

  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = nOn > 0 && !allOn;
  }, [nOn, allOn]);

  const toggleAll = () => {
    setDraft((d) => {
      const next = new Set(d);
      matched.forEach((o) => (allOn ? next.delete(o.value) : next.add(o.value)));
      return next;
    });
  };
  const toggle = (v) => setDraft((d) => {
    const next = new Set(d);
    if (next.has(v)) next.delete(v); else next.add(v);
    return next;
  });

  const apply = () => {
    // พิมพ์ค้นหาแล้วกดตกลง = เอาเฉพาะที่ค้นเจอและติ๊กไว้ (พฤติกรรมเดียวกับ Excel)
    const chosen = needle ? new Set(matched.filter((o) => draft.has(o.value)).map((o) => o.value)) : draft;
    onApply(chosen.size === options.length && !needle ? null : chosen);
    onClose();
  };

  return (
    <div className="mc-colf" onKeyDown={(e) => { if (e.key === 'Enter') apply(); if (e.key === 'Escape') onClose(); }}>
      <div className="mc-colf__sort">
        <button type="button" className={sortDir === 1 ? 'on' : ''} onClick={() => { onSort(1); onClose(); }}>
          <ArrowUpNarrowWide size={13} /> น้อย → มาก
        </button>
        <button type="button" className={sortDir === -1 ? 'on' : ''} onClick={() => { onSort(-1); onClose(); }}>
          <ArrowDownWideNarrow size={13} /> มาก → น้อย
        </button>
      </div>
      <input className="mc-colf__search" placeholder="ค้นหา..." value={q} onChange={(e) => setQ(e.target.value)} ref={searchRef} />
      <label className="mc-colf__item mc-colf__item--all">
        <input ref={allRef} type="checkbox" checked={allOn} onChange={toggleAll} />
        <span>{needle ? 'เลือกทั้งหมดที่ค้นเจอ' : 'เลือกทั้งหมด'}</span>
        <small>{matched.length}</small>
      </label>
      <div className="mc-colf__list">
        {shown.map((o) => (
          <label key={o.value} className="mc-colf__item">
            <input type="checkbox" checked={draft.has(o.value)} onChange={() => toggle(o.value)} />
            <span className={o.value ? '' : 'mc-colf__empty'}>{o.value || EMPTY_LABEL}</span>
            <small>{o.count}</small>
          </label>
        ))}
        {matched.length > MAX_SHOWN && (
          <div className="mc-colf__more">แสดง {MAX_SHOWN} จาก {matched.length} ค่า — พิมพ์ค้นหาเพื่อหาเพิ่ม</div>
        )}
        {matched.length === 0 && <div className="mc-colf__more">ไม่พบค่าที่ค้นหา</div>}
      </div>
      <div className="mc-colf__foot">
        <button type="button" className="mc-colf__btn" onClick={() => { onApply(null); onClose(); }} disabled={!selected}>
          ล้าง
        </button>
        <button type="button" className="mc-colf__btn primary" onClick={apply} disabled={nOn === 0}>
          ตกลง
        </button>
      </div>
    </div>
  );
}

/** กล่อง popover ลอยใต้ปุ่ม (อยู่ในจอเสมอ) · ปิดเมื่อคลิกข้างนอก / เลื่อน / ย่อจอ */
function Popover({ anchor, onHide, children }) {
  const boxRef = useRef(null);
  const [pos, setPos] = useState(null);

  useLayoutEffect(() => {
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const h = boxRef.current?.offsetHeight || 0;
    const left = Math.max(8, Math.min(r.left, window.innerWidth - POP_W - 8));
    // ล้นจอล่าง → พลิกขึ้นข้างบนปุ่ม
    const below = r.bottom + 4;
    const top = h && below + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 4) : below;
    setPos({ left, top });
  }, [anchor]);

  useEffect(() => {
    const down = (e) => {
      if (boxRef.current?.contains(e.target) || anchor?.contains(e.target)) return;
      onHide();
    };
    // scroll ใน popover เอง (รายการค่า) ไม่นับ
    const scroll = (e) => { if (!boxRef.current?.contains(e.target)) onHide(); };
    document.addEventListener('mousedown', down);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', onHide);
    return () => {
      document.removeEventListener('mousedown', down);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', onHide);
    };
  }, [anchor, onHide]);

  return createPortal(
    <div
      ref={boxRef}
      className="mc-colf-pop"
      role="dialog"
      style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: 0 }}
    >
      {children}
    </div>,
    document.body
  );
}

/**
 * <th> ที่มีปุ่มเรียง (กดชื่อคอลัมน์) + ปุ่มกรวยเปิดตัวกรอง
 * sortable / filterable = false ปิดทีละอย่างได้
 */
export default function DataTh({
  label, sortDir, onSortClick, onSort, filterActive, selected, getOptions, onFilter,
  sortable = true, filterable = true, className, style, title, ...rest
}) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  const options = useMemo(() => (open ? getOptions() : []), [open, getOptions]);
  const cls = ['mc-th', filterActive ? 'mc-th--filtered' : '', className || ''].filter(Boolean).join(' ');
  const close = useMemo(() => () => setOpen(false), []);
  const Arrow = sortDir === 1 ? ChevronUp : sortDir === -1 ? ChevronDown : ArrowDownUp;

  return (
    <th
      className={cls}
      style={style}
      title={title}
      aria-sort={sortDir === 1 ? 'ascending' : sortDir === -1 ? 'descending' : 'none'}
      {...rest}
    >
      <span className="mc-th__in">
        {sortable ? (
          <button type="button" className={`mc-th__sort${sortDir ? ' on' : ''}`} onClick={onSortClick}
            title="กดเพื่อเรียง น้อย→มาก / มาก→น้อย / ลำดับเดิม">
            <span className="mc-th__label">{label}</span>
            <span className="mc-th__arrow" aria-hidden="true"><Arrow size={11} /></span>
          </button>
        ) : <span className="mc-th__label">{label}</span>}
        {filterable && (
          <button
            ref={btnRef}
            type="button"
            className={`mc-th__filter${filterActive ? ' on' : ''}`}
            onClick={() => setOpen((o) => !o)}
            aria-label={`กรองคอลัมน์ ${typeof label === 'string' ? label : ''}`}
            title={filterActive ? 'กรองอยู่ — กดเพื่อแก้' : 'กรอง'}
          >
            <Filter size={12} fill={filterActive ? 'currentColor' : 'none'} />
          </button>
        )}
      </span>
      {filterable && open && (
        <Popover anchor={btnRef.current} onHide={close}>
          <FilterPanel
            options={options}
            selected={selected}
            sortDir={sortDir}
            onSort={onSort}
            onApply={onFilter}
            onClose={close}
          />
        </Popover>
      )}
    </th>
  );
}
