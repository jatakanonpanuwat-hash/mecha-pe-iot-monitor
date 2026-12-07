// frontend/src/components/layout/TopBar.js — แถบบน: ปุ่มกลับหน้าเมนูแอป + ชื่อระบบ + ค้นหา + เมนูผู้ใช้
import { Link } from 'react-router-dom';
import { Activity, LayoutGrid, Search } from 'lucide-react';

// title / subtitle / icon = แบรนด์ของแต่ละแอป (ค่าตั้งต้นเป็นของ Monitoring Device) · subtitle="" = ไม่มีบรรทัดรอง · ไม่ส่ง onSearch = ไม่มีช่องค้นหา
export function TopBar({
  search, onSearch, mapName, userMenu,
  title = 'MONITORING DEVICE', subtitle = 'IT • NETWORK MONITOR', icon: Icon = Activity, color,
}) {
  return (
    <header className="topbar">
      <div className="topbar-main">
        <Link to="/" className="home-link" title="กลับหน้าเมนูแอป">
          <LayoutGrid size={18} />
        </Link>
        <div className="brand">
          {/* color = สีโลโก้ของแอป (ไม่ส่ง = ฟ้าตามธีม) */}
          <div className="brand-logo" style={color ? { background: color, boxShadow: 'none' } : undefined}>
            <Icon />
          </div>
          <div className="brand-text">
            <b>{title}</b>
            {subtitle && <span>{subtitle}</span>}
          </div>
        </div>

        <div className="topbar-right">
          {onSearch && (
            <div className="global-search">
              <span className="search-ico">
                <Search />
              </span>
              <input placeholder="ค้นหาชื่อ / IP / MAC..." value={search} onChange={(e) => onSearch(e.target.value)} />
            </div>
          )}
          {mapName && <span className="map-name-pill">{mapName}</span>}
          {userMenu}
        </div>
      </div>
    </header>
  );
}
