// frontend/src/components/layout/TopBar.js
import { Activity, Search } from 'lucide-react';

export function TopBar({ search, onSearch, mapName, userMenu }) {
  return (
    <header className="topbar">
      <div className="topbar-main">
        <div className="brand">
          <div className="brand-logo">
            <Activity />
          </div>
          <div className="brand-text">
            <b>MONITORING DEVICE</b>
            <span>IT • NETWORK MONITOR</span>
          </div>
        </div>

        <div className="topbar-right">
          <div className="global-search">
            <span className="search-ico">
              <Search />
            </span>
            <input placeholder="ค้นหาชื่อ / IP / MAC..." value={search} onChange={(e) => onSearch(e.target.value)} />
          </div>
          {mapName && <span className="map-name-pill">{mapName}</span>}
          {userMenu}
        </div>
      </div>
    </header>
  );
}
