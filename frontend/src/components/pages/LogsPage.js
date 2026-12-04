// frontend/src/components/pages/LogsPage.js — หน้าประวัติ (500 รายการล่าสุด) + ตัวกรองหัวคอลัมน์ / Excel
import { useEffect, useMemo, useState } from 'react';
import {
  ArchiveRestore, Boxes, Camera, CircleCheck, CircleX, FileDown, FolderTree, Map as MapIcon, MapPin, Package, Pencil, Plus, Trash2,
} from 'lucide-react';
import { getLogs } from '../../utils/api';
import { describeFilter, xdt } from '../../utils/exportExcel';
import { ExportButton } from '../shared/ExportButton';
import { FilterBar, useDataTable } from '../table/useDataTable';

// ⚠️ ห้ามใช้ emoji (Korn สั่ง) — ไอคอนใช้ lucide-react ผ่าน <ActionLabel> · actionLabel เป็นข้อความล้วน (ใช้ในตัวกรอง / Excel ด้วย)
export const actionLabel = {
  added: 'เพิ่ม',
  updated: 'แก้ไข',
  moved: 'ย้าย',
  deleted: 'ลบ',
  down: 'Offline',
  up: 'Online',
  imported: 'นำเข้า',
  ip_table: 'TABLE_IP',
  snapshot: 'สแนปช็อต',
  // เมนู Monitor (backend/routes/monitorBoards.js)
  board_added: 'Monitor: เพิ่ม',
  board_updated: 'Monitor: แก้ไข',
  board_deleted: 'Monitor: ลบ',
  board_item: 'Monitor: ของในตู้',
  board_category: 'Monitor: หมวด',
};

const ACTION_ICON = {
  added: [Plus, '#2563eb'],
  updated: [Pencil, '#475569'],
  moved: [MapPin, '#7c3aed'],
  deleted: [Trash2, '#dc2626'],
  down: [CircleX, '#ef4444'],
  up: [CircleCheck, '#16a34a'],
  imported: [FileDown, '#0891b2'],
  ip_table: [FolderTree, '#475569'],
  snapshot: [Camera, '#475569'],
  board_added: [Plus, '#2563eb'],
  board_updated: [Pencil, '#475569'],
  board_deleted: [Trash2, '#dc2626'],
  board_item: [Package, '#b45309'],
  board_category: [Boxes, '#475569'],
};

export function ActionLabel({ action }) {
  const [Icon, color] = ACTION_ICON[action] || [ArchiveRestore, '#94a3b8'];
  return (
    <span className="action-label">
      <Icon size={13} color={color} aria-hidden="true" />
      {actionLabel[action] || action}
    </span>
  );
}

const who = (l) => l.employee_name || l.employee_id || '';
const ts = (l) => new Date(l.timestamp).getTime();

// ตัวกรองหัวคอลัมน์ (มาตรฐานทุกตาราง) — ต่อท้ายตัวกรองเดิม (select ประเภทกิจกรรม)
const COLS = {
  time: { get: ts, text: (l) => new Date(l.timestamp).toLocaleDateString('th-TH') },
  action: { get: (l) => l.action, text: (l) => actionLabel[l.action] || l.action },
  device: { get: (l) => l.device_name || '' },
  zone: { get: (l) => l.zone || '' },
  by: { get: who },
  details: { get: (l) => l.details || '' },
};

const EXCEL_COLS = [
  { label: 'เวลา', value: (l) => xdt(l.timestamp), width: 17 },
  { label: 'กิจกรรม', value: (l) => actionLabel[l.action] || l.action, width: 14 },
  { label: 'อุปกรณ์', value: (l) => l.device_name || '', width: 24 },
  { label: 'โซน', value: (l) => l.zone || '', width: 14 },
  { label: 'โดย', value: who, width: 18 },
  { label: 'รายละเอียด', value: (l) => l.details || '', width: 50 },
];

const FILTER_LABEL = { status: 'สถานะ online / offline', edit: 'การแก้ไขข้อมูล' };

export function LogsPage({ onClose }) {
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');

  useEffect(() => {
    getLogs(500)
      .then((rows) => {
        setLogs(rows);
        setError('');
      })
      .catch(() => setError('โหลดประวัติไม่ได้'));
  }, []);

  const base = useMemo(() => logs.filter((l) => {
    if (filter === 'status') return l.action === 'down' || l.action === 'up';
    if (filter === 'edit') return l.action !== 'down' && l.action !== 'up';
    return true;
  }), [logs, filter]);
  const dt = useDataTable(base, COLS);
  const shown = dt.rows;

  return (
    <div className="dash-page">
      <div className="dash-inner">
        <h2 className="dash-head">
          ประวัติ ({shown.length})
          <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <ExportButton
              name="Logs"
              title="ประวัติ — MECHA PE IoT Monitor"
              filter={describeFilter([['', FILTER_LABEL[filter]], ['', dt.active ? `กรองหัวคอลัมน์ ${dt.active} คอลัมน์` : '']])}
              columns={EXCEL_COLS}
              rows={shown}
            />
            <button className="btn btn-dark btn-sm dash-back" onClick={onClose} title="กลับไปที่แผนผัง">
              <MapIcon size={14} /> กลับไปแผนผัง
            </button>
          </span>
        </h2>
        <div className="filters" style={{ marginBottom: 12 }}>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">ทั้งหมด</option>
            <option value="status">สถานะ online / offline</option>
            <option value="edit">การแก้ไขข้อมูล</option>
          </select>
        </div>
        <FilterBar dt={dt} />
        {error && <div className="notice error">{error}</div>}
        <div className="dash-card list-page-card table-wrap">
          <table className="cctv-table list-page-table">
            <thead>
              <tr>
                {dt.th('time', 'เวลา')}
                {dt.th('action', 'กิจกรรม')}
                {dt.th('device', 'อุปกรณ์')}
                {dt.th('zone', 'โซน')}
                {dt.th('by', 'โดย')}
                {dt.th('details', 'รายละเอียด')}
              </tr>
            </thead>
            <tbody>
              {shown.map((log) => (
                <tr key={log.id}>
                  <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                    {new Date(log.timestamp).toLocaleString('th-TH')}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}><ActionLabel action={log.action} /></td>
                  <td>{log.device_name || '—'}</td>
                  <td>{log.zone || '—'}</td>
                  <td>{log.employee_name || log.employee_id || '—'}</td>
                  <td>{log.details || '—'}</td>
                </tr>
              ))}
              {shown.length === 0 && !error && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: '#94a3b8', padding: 24 }}>
                    {logs.length ? 'ไม่มีรายการตามตัวกรอง' : 'ยังไม่มีประวัติ'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
