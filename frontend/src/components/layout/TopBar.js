// frontend/src/components/layout/TopBar.js — แถบบน: ปุ่มกลับหน้าเมนูแอป + ชื่อระบบ + ค้นหา + เมนูผู้ใช้
import { Link } from 'react-router-dom';
import { Activity, LayoutGrid, Search } from 'lucide-react';

// subtitle = ชื่อแอปใต้แบรนด์ · ไม่ส่ง onSearch = ไม่มีช่องค้นหา (แอปที่ยังไม่มีอะไรให้ค้น)
export function TopBar({ search, onSearch, mapName, userMenu, subtitle = 'IT • NETWORK MONITOR' }) {
  return (
    <header className="topbar">
      <div className="topbar-main">
        <Link to="/" className="home-link" title="กลับหน้าเมนูแอป">
          <LayoutGrid size={18} />
        </Link>
        <div className="brand">
          <div className="brand-logo">
            <Activity />
          </div>
          <div className="brand-text">
            <b>MONITORING DEVICE</b>
            <span>{subtitle}</span>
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
