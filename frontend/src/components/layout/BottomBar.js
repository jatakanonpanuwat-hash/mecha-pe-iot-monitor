// frontend/src/components/layout/BottomBar.js — แถบล่าง: การเชื่อมต่อ + เครือข่าย (ทุกแอป) แล้วต่อด้วยกลุ่มของแต่ละแอป (children)
import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import cn from 'clsx';
import { getNetworkInfo } from '../../utils/api';

const NETWORK_POLL_MS = 20000;

// สถานะเครือข่าย: อินเทอร์เน็ต/WiFi/IP ของเครื่อง server + IP ของเครื่องที่เปิดเว็บ
function useNetworkInfo() {
  const [info, setInfo] = useState(null);
  const [browserOnline, setBrowserOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    let alive = true;
    const load = () =>
      getNetworkInfo()
        .then((n) => alive && setInfo(n))
        .catch(() => alive && setInfo(null));
    load();
    const t = setInterval(load, NETWORK_POLL_MS);
    const on = () => {
      setBrowserOnline(true);
      load();
    };
    const off = () => setBrowserOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  return { info, browserOnline };
}

// connected ไม่ส่งมา (แอปที่ยังไม่มี API ของตัวเอง) = ถือว่าต่อ backend ได้เมื่อ /network ตอบ
export function BottomBar({ connected: connectedProp, children }) {
  const { info, browserOnline } = useNetworkInfo();
  const connected = connectedProp ?? info != null;
  const [netOpen, setNetOpen] = useState(false);
  const server = info?.server;
  const wifi = server?.wifi;

  // ปิดป๊อปอัพเมื่อคลิกข้างนอก / กด Esc (ดักที่ document ก่อน window — ไม่ให้ Esc ไปยกเลิกโหมดบนแผนผังด้วย)
  useEffect(() => {
    if (!netOpen) return;
    const close = (e) => {
      if (!(e.target).closest?.('.net-dropdown, .net-btn')) setNetOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setNetOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [netOpen]);

  const netBad = !browserOnline || (server != null && !server.internet.online);

  return (
    <footer className="bottom-bar">
      <div className="bottom-bar-inner">
        <div className="bar-group">
          <span className="bar-group-label">การเชื่อมต่อ</span>
          <span className={cn('conn', !connected && 'bad')}>
            <span className="dot" />
            {connected ? 'backend connected' : 'backend disconnected'}
          </span>
          <button
            type="button"
            className={cn('net-btn', info ? netBad && 'bad' : 'unknown')}
            onClick={() => setNetOpen(!netOpen)}
            aria-expanded={netOpen}
            title="ข้อมูลเครือข่าย: เน็ต/WiFi/IP เครื่อง server + IP เครื่องคุณ"
          >
            <span className="dot" />
            เครือข่าย
            <ChevronDown size={12} />
          </button>
        </div>
        {children}
      </div>
      {netOpen && (
        <div className="net-dropdown" role="dialog" aria-label="ข้อมูลเครือข่าย">
          <div className="net-row">
            <span className="net-row-label">อินเทอร์เน็ต (server)</span>
            {server ? (
              <span className={cn('conn', !server.internet.online && 'bad')} title="ทดสอบเชื่อมต่อ 1.1.1.1 / 8.8.8.8">
                <span className="dot" />
                {server.internet.online ? `${server.internet.latencyMs ?? '-'} ms` : 'offline'}
              </span>
            ) : (
              <span className="hint">กำลังโหลด…</span>
            )}
          </div>
          <div className="net-row">
            <span className="net-row-label">WiFi (server)</span>
            {wifi ? (
              <span>{wifi.connected ? `${wifi.ssid || '-'}${wifi.signal != null ? ` (${wifi.signal}%)` : ''}` : 'ไม่ได้เชื่อมต่อ'}</span>
            ) : (
              <span className="hint">—</span>
            )}
          </div>
          <div className="net-row">
            <span className="net-row-label">Server</span>
            {server ? (
              <span className="net-server">
                <b>{server.hostname}</b>
                {server.ips.map((i) => (
                  <span key={`${i.iface}:${i.address}`} className="mono">
                    {i.iface}: {i.address}
                  </span>
                ))}
              </span>
            ) : (
              <span className="hint">กำลังโหลด…</span>
            )}
          </div>
          <div className="net-row">
            <span className="net-row-label">เครื่องคุณ</span>
            {info ? (
              <span className={cn('mono', !browserOnline && 'net-bad')}>
                {info.client.ip}
                {!browserOnline && ' (ออฟไลน์)'}
              </span>
            ) : (
              <span className="hint">กำลังโหลด…</span>
            )}
          </div>
        </div>
      )}
    </footer>
  );
}
