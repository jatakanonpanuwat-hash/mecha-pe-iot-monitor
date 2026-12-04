// frontend/src/components/boards/boardUi.js — ของใช้ร่วมของเมนู Monitor: ไอคอนหมวด, ป้ายสถานะ, ค่าของช่องข้อมูล
// ⚠️ ชื่อไอคอน / สี / ชนิด ต้องตรงกับที่ backend/services/boards.js ยอมรับ (COLORS, KINDS, FIELD_TYPES)
import { Archive, Box, Boxes, Cpu, DoorOpen, Factory, Package, Thermometer, Warehouse, Wrench } from 'lucide-react';

export const BOARD_ICONS = {
  'door-open': DoorOpen,
  archive: Archive,
  box: Box,
  boxes: Boxes,
  package: Package,
  factory: Factory,
  warehouse: Warehouse,
  wrench: Wrench,
  cpu: Cpu,
  thermometer: Thermometer,
};

export const BoardIcon = ({ name, size = 16 }) => {
  const Icon = BOARD_ICONS[name] || Box;
  return <Icon size={size} />;
};

export const KIND_LABEL = {
  job: 'งานที่กำลังรัน (ห้อง / เครื่อง)',
  inventory: 'ของข้างใน (ตู้ / ชั้นวาง)',
  custom: 'ช่องข้อมูลอย่างเดียว',
};
export const FIELD_TYPE_LABEL = { text: 'ข้อความ', number: 'ตัวเลข', date: 'วันที่-เวลา', select: 'ตัวเลือก' };
export const COLOR_LABEL = { green: 'เขียว', blue: 'น้ำเงิน', amber: 'ส้ม', red: 'แดง', gray: 'เทา', purple: 'ม่วง' };

export const stateOf = (category, key) =>
  (category?.states || []).find((s) => s.key === key) || { key, label: key || '—', color: 'gray' };

export const StateBadge = ({ category, state }) => {
  const s = stateOf(category, state);
  return <span className={`board-state ${s.color}`}>{s.label}</span>;
};

// แสดงค่าของช่องข้อมูลตามชนิด (วันที่เก็บเป็น 'YYYY-MM-DDTHH:mm' / 'YYYY-MM-DD')
export function fieldText(field, value) {
  if (value === null || value === undefined || value === '') return '';
  if (field.type === 'date') {
    const [d, t] = String(value).split('T');
    const [y, m, day] = d.split('-');
    return `${day}/${m}/${y}${t ? ` ${t.slice(0, 5)}` : ''}`;
  }
  if (field.type === 'number') return Number(value).toLocaleString('th-TH');
  return String(value);
}
