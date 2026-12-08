// frontend/src/components/sort/SeatMap.js — แผนผัง + หมุดที่นั่งพนักงาน (ใช้ทั้ง Dashboard การ Sort และหน้าตั้งค่าที่นั่ง)
//
// ตำแหน่งหมุดเป็น % ของรูป (x_percent / y_percent) เหมือนอุปกรณ์ — รูปย่อขยายตามจอแล้วหมุดยังตรงที่
// editable: คลิกที่ว่าง = onAdd(x, y) · ลากหมุด = onMove(id, x, y) · คลิกหมุด (ไม่ลาก) = onSelect(id)
// ขนาด: ค่าตั้งต้น "พอดีกรอบ" (ย่อทั้งรูปให้เห็นครบโดยไม่ต้องเลื่อน — แผนผังตึกมักเป็นรูปยาว) · กดปุ่มมุมขวาบนสลับเป็น "เต็มความกว้าง" (ขยาย + เลื่อนดู)
import { useEffect, useRef, useState } from 'react';
import cn from 'clsx';
import { Maximize2, Minimize2 } from 'lucide-react';
import { resolveUploadUrl } from '../shared/catalog';

// สถานะที่นั่งจากยอดของกะ — idleMin = ไม่มียอดเพิ่มกี่นาทีถึงนับว่า "ไม่เคลื่อนไหว"
export const SEAT_STATES = {
  active: { label: 'กำลัง Sort', order: 0 },
  idle: { label: 'ไม่เคลื่อนไหว', order: 1 },
  empty: { label: 'ที่นั่งว่าง', order: 2 },
};
export function seatState(seat, count, idleMin, now = Date.now()) {
  if (!seat || !seat.staff_code) return 'empty';
  const last = count?.last_at ? new Date(count.last_at).getTime() : 0;
  return last && now - last <= idleMin * 60000 ? 'active' : 'idle';
}

// SORT_MAP_IDS (ค่าตั้ง) = map_id ของแผนผังที่แอปนี้ใช้ คั่นด้วย , — แผนผังมาจากชุดเดียวกับแอป Monitoring Device
export const parseMapIds = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);

const clampPct = (v) => Math.round(Math.min(Math.max(v, 0), 100) * 1000) / 1000;
const DRAG_PX = 4; // ขยับไม่ถึงนี้ = นับเป็นคลิก

export function SeatMap({ map, seats, countOf, stateOf, selectedId, onSelect, editable = false, onAdd, onMove, pending }) {
  const boxRef = useRef(null);
  const outerRef = useRef(null);
  const [drag, setDrag] = useState(null); // { id, x, y, sx, sy, moved }
  const [fit, setFit] = useState(true);
  const [nat, setNat] = useState(null); // ขนาดจริงของรูป { w, h }
  const [area, setArea] = useState(null); // ขนาดกรอบ { w, h }
  const mapKey = map ? `${map.map_id}|${map.image_url}` : '';

  useEffect(() => {
    setNat(null);
    const el = outerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setArea({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [mapKey]);

  // พอดีกรอบ: คำนวณเป็น px จากสัดส่วนรูป — หมุดเป็น % ของ .seat-map จึงยังตรงที่ไม่ว่าย่อแค่ไหน
  // กรอบเตี้ยเกินไป (จอแคบที่ซ้อนเป็นคอลัมน์เดียว) ใช้เต็มความกว้างแทน
  let size = null;
  if (fit && nat && area && area.h >= 200) {
    const k = Math.min(area.w / nat.w, area.h / nat.h);
    size = { width: Math.floor(nat.w * k), height: Math.floor(nat.h * k) };
  }

  const pctFrom = (e) => {
    const r = boxRef.current.getBoundingClientRect();
    return { x: clampPct(((e.clientX - r.left) / r.width) * 100), y: clampPct(((e.clientY - r.top) / r.height) * 100) };
  };

  if (!map) return <div className="seat-map-empty hint">ยังไม่มีแผนผัง — ADMIN อัปโหลดรูปแผนผังได้ที่แอป Monitoring Device → Settings</div>;

  const onPinDown = (e, seat) => {
    e.stopPropagation();
    if (!editable) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ id: seat.id, x: seat.x_percent, y: seat.y_percent, sx: e.clientX, sy: e.clientY, moved: false });
  };
  const onPinMove = (e) => {
    if (!drag) return;
    const moved = drag.moved || Math.abs(e.clientX - drag.sx) > DRAG_PX || Math.abs(e.clientY - drag.sy) > DRAG_PX;
    setDrag({ ...drag, ...(moved ? pctFrom(e) : {}), moved });
  };
  const onPinUp = (e, seat) => {
    e.stopPropagation();
    if (drag && drag.moved) onMove?.(seat.id, drag.x, drag.y);
    else onSelect?.(seat.id);
    setDrag(null);
  };

  return (
    <div className="seat-map-box">
      <button
        type="button"
        className="seat-map-zoom"
        title={fit ? 'ขยายเต็มความกว้าง (เลื่อนดู)' : 'ย่อให้พอดีกรอบ'}
        onClick={() => setFit(!fit)}
      >
        {fit ? <Maximize2 size={14} /> : <Minimize2 size={14} />}
      </button>
      <div className="seat-map-scroll" ref={outerRef}>
      <div
        ref={boxRef}
        className={cn('seat-map', editable && 'editable', size && 'fit')}
        style={size || undefined}
        onClick={(e) => editable && onAdd?.(pctFrom(e))}
      >
        <img
          src={resolveUploadUrl(map.image_url)}
          alt={map.map_name}
          draggable={false}
          onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
        />
        {seats.map((s) => {
          const d = drag && drag.id === s.id ? drag : null;
          const st = stateOf(s);
          const c = countOf(s);
          return (
            <button
              key={s.id}
              type="button"
              className={cn('seat-pin', st, selectedId === s.id && 'selected', d && 'dragging')}
              style={{ left: `${d ? d.x : s.x_percent}%`, top: `${d ? d.y : s.y_percent}%` }}
              title={`${s.label}${s.staff_code ? ` · ${s.staff_code} ${s.staff_name || ''}` : ' · ว่าง'} · ${SEAT_STATES[st].label}`}
              onPointerDown={(e) => onPinDown(e, s)}
              onPointerMove={onPinMove}
              onPointerUp={(e) => onPinUp(e, s)}
              onClick={(e) => e.stopPropagation()}
            >
              <span className="seat-label">{s.label}</span>
              {!editable && s.staff_code && <span className="seat-qty">{(c?.qty ?? 0).toLocaleString()}</span>}
              {editable && <span className="seat-qty">{s.staff_name || s.staff_code || 'ว่าง'}</span>}
            </button>
          );
        })}
        {pending && <span className="seat-pin pending" style={{ left: `${pending.x}%`, top: `${pending.y}%` }}><span className="seat-label">ใหม่</span></span>}
      </div>
      </div>
    </div>
  );
}

/** คำอธิบายสีหมุด */
export function SeatLegend() {
  return (
    <div className="seat-legend">
      {Object.entries(SEAT_STATES).map(([k, v]) => (
        <span key={k}><i className={cn('seat-dot', k)} /> {v.label}</span>
      ))}
    </div>
  );
}
