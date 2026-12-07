// frontend/src/components/layout/DeviceBarGroups.js — กลุ่ม "มอนิเตอร์" + "มุมมอง" บนแถบล่างของแอป Monitoring Device (ส่งเป็น children ของ BottomBar)
import { formatAgo } from '../../utils/monitor';

const modeLabel = {
  view: 'โหมด: ดู',
  place: 'โหมด: วางอุปกรณ์',
  move: 'โหมด: ย้ายอุปกรณ์',
};

export function DeviceBarGroups({ deviceCount, mapName, mode, zoom, monitor }) {
  return (
    <>
      <span className="bar-divider" />
      <div className="bar-group">
        <span className="bar-group-label">มอนิเตอร์</span>
        <span>
          อุปกรณ์ <span className="mono">{deviceCount}</span> ตัว
        </span>
        {monitor && (
          <span>
            {monitor.enabled
              ? `ping ทุก ${monitor.intervalSec} วิ. • รอบล่าสุด ${formatAgo(monitor.lastRunAt)} (${monitor.checked} เครื่อง)`
              : 'ping อัตโนมัติ: ปิด'}
          </span>
        )}
      </div>
      <span className="spacer" />
      <div className="bar-group">
        <span className="bar-group-label">มุมมอง</span>
        {mapName && <span>แผนที่: {mapName}</span>}
        <span>{modeLabel[mode]}</span>
        <span className="mono">{Math.round(zoom * 100)}%</span>
      </div>
    </>
  );
}
