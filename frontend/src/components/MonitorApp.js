// frontend/src/components/MonitorApp.js
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Undo2, X } from 'lucide-react';
import {
  getMe,
  logoutApi,
  createDevice,
  deleteDevice,
  restoreDevice,
  deleteMap,
  getCatalog,
  getDevices,
  getMaps,
  getMonitorStatus,
  getSettings,
  pingDevice,
  renameMap,
  replaceMapImage,
  saveSettings,
  updateDevice,
  uploadMap,
} from '../utils/api';
import { ConfirmProvider, confirmDialog } from './ui/confirm';
import { AddDeviceModal } from './devices/AddDeviceModal';
import { BottomBar } from './layout/BottomBar';
import { DashboardPage } from './pages/DashboardPage';
import { DeviceModal } from './devices/DeviceModal';
import { DeviceTablePage } from './pages/DeviceTablePage';
import { LogsPage } from './pages/LogsPage';
import { BoardsPage } from './pages/BoardsPage';
import { TutorialPage } from './pages/TutorialPage';
import { CatalogModal } from './settings/CatalogModal';
import { CatalogContext, EMPTY_CATALOG } from './shared/catalog';
import { Rail } from './layout/Rail';
import { SlidePanel } from './layout/SlidePanel';
import { SettingsPage } from './pages/SettingsPage';
import { TopBar } from './layout/TopBar';
import { AuthContext, ChangePasswordModal, LoginModal, UserMenu } from './shared/auth';
import { Viewer } from './map/Viewer';
import {
  canEdit as roleCanEdit, clearSession, getSession, isAdmin as roleIsAdmin, onSessionChange, setSession, useSession,
} from '../utils/auth';

// ดึงสถานะอุปกรณ์ใหม่ทุก ๆ กี่วินาที (backend ping เองตามรอบที่ตั้งใน Settings)
const POLL_MS = 15000;
const LAST_MAP_KEY = 'monitoring-device:last-map';

export function MonitorApp() {
  const [maps, setMaps] = useState([]);
  const [activeMapId, setActiveMapIdState] = useState('');
  // จำแผนผังที่เลือกล่าสุดไว้ในเบราว์เซอร์ (เปิดครั้งหน้ากลับมาที่เดิม)
  const setActiveMapId = useCallback((v) => {
    setActiveMapIdState((prev) => {
      const next = typeof v === 'function' ? v(prev) : v;
      try {
        if (next) localStorage.setItem(LAST_MAP_KEY, next);
      } catch {
        /* storage ใช้ไม่ได้ — ไม่เป็นไร */
      }
      return next;
    });
  }, []);
  const [devices, setDevices] = useState([]);
  const [connected, setConnected] = useState(true);
  const [mode, setMode] = useState('view');
  const [panelOpen, setPanelOpen] = useState(true);
  const [modal, setModal] = useState(null);
  // หน้าหลัก: แผนผัง / Dashboard / รายการอุปกรณ์ (เต็มจอ)
  const [page, setPage] = useState('map');
  const togglePage = (p) => setPage((cur) => (cur === p ? 'map' : p));
  const [selected, setSelected] = useState(null);
  const [modalError, setModalError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [zoneFilter, setZoneFilter] = useState('');
  // ---------- login ---------- (session อยู่ใน utils/auth.js — localStorage)
  const session = useSession();
  const [loginOpen, setLoginOpen] = useState(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [adminResult, setAdminResult] = useState('');
  const [monitorForm, setMonitorForm] = useState({
    enabled: true, intervalSec: '60', timeoutMs: '1000', failThreshold: '2', warnMs: '200', types: null,
  });
  const [monitorResult, setMonitorResult] = useState('');
  const [focus, setFocus] = useState(null);
  const [monitorStatus, setMonitorStatus] = useState(null);
  const [catalog, setCatalog] = useState(EMPTY_CATALOG);
  const [zoom, setZoom] = useState(1);

  const refreshMaps = useCallback(async () => {
    try {
      const rows = await getMaps();
      setMaps(rows);
      let saved = '';
      try {
        saved = localStorage.getItem(LAST_MAP_KEY) || '';
      } catch {
        /* storage ใช้ไม่ได้ */
      }
      setActiveMapId((prev) =>
        rows.some((m) => m.map_id === prev) ? prev
          : rows.some((m) => m.map_id === saved) ? saved
          : rows[0]?.map_id || ''
      );
      setConnected(true);
    } catch {
      setConnected(false);
    }
  }, [setActiveMapId]);

  // ค่าล่าสุดจาก backend — ใช้จำค่าเดิมก่อนแก้ เพื่อ "เลิกทำ"
  const savedRef = useRef([]);

  const refreshDevices = useCallback(async () => {
    try {
      const rows = await getDevices();
      savedRef.current = rows;
      setDevices(rows);
      // ให้ modal ที่เปิดอยู่เห็นสถานะล่าสุดด้วย
      setSelected((prev) => (prev ? rows.find((d) => d.id === prev.id) || prev : prev));
      setConnected(true);
    } catch {
      setConnected(false);
    }
    getMonitorStatus().then(setMonitorStatus).catch(() => {});
  }, []);

  const loadSettings = useCallback(async () => {
    const s = await getSettings();
    setMonitorForm({
      enabled: s.MONITOR_ENABLED === 'TRUE',
      intervalSec: s.MONITOR_INTERVAL_SEC,
      timeoutMs: s.MONITOR_TIMEOUT_MS,
      failThreshold: s.MONITOR_FAIL_THRESHOLD,
      warnMs: s.MONITOR_WARN_MS,
      types: s.MONITOR_TYPES ? s.MONITOR_TYPES.split(',').map((x) => x.trim()).filter(Boolean) : null,
    });
  }, []);

  useEffect(() => {
    refreshMaps();
    refreshDevices();
    loadSettings().catch(() => {});
    getCatalog().then(setCatalog).catch(() => {});
    // เอา role / ชื่อล่าสุดจาก server (อาจถูกเปลี่ยนหลัง login) — token ใช้ไม่ได้แล้ว api.js ล้าง session ให้เอง
    if (getSession()) {
      getMe().then(({ user }) => {
        const s = getSession();
        if (s) setSession({ ...s, user });
      }).catch(() => {});
    }
    const t = setInterval(refreshDevices, POLL_MS);
    return () => clearInterval(t);
  }, [refreshMaps, refreshDevices, loadSettings]);

  const activeMap = maps.find((m) => m.map_id === activeMapId) || null;
  const zones = catalog.zones;

  const pausedKeys = useMemo(
    () => new Set(catalog.statuses.filter((s) => s.pause_monitor).map((s) => s.key)),
    [catalog]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return devices.filter((d) => {
      if (statusFilter === 'problem') {
        if (d.status !== 'offline' && d.status !== 'warning') return false;
      } else if (statusFilter === 'paused') {
        if (!pausedKeys.has(d.status)) return false;
      } else if (statusFilter && d.status !== statusFilter) return false;
      if (typeFilter && d.device_type !== typeFilter) return false;
      if (zoneFilter && d.zone !== zoneFilter) return false;
      if (!q) return true;
      return [d.name, d.ip_address, d.mac_address, d.zone, d.brand, d.model, d.serial_no].some((v) =>
        (v || '').toLowerCase().includes(q)
      );
    });
  }, [devices, search, statusFilter, typeFilter, zoneFilter, pausedKeys]);

  const visibleOnMap = useMemo(
    () => filtered.filter((d) => !activeMap || !d.map_id || d.map_id === activeMap.map_id),
    [filtered, activeMap]
  );

  const openPanel = () => {
    if (page !== 'map') {
      // อยู่หน้าอื่น — กลับไปแผนผังแล้วเปิดแผง
      setPage('map');
      setPanelOpen(true);
    } else {
      setPanelOpen(!panelOpen);
    }
  };

  // ไปที่อุปกรณ์บนแผนผัง — ล้างตัวกรองให้เห็นแน่ ๆ, สลับแผนผัง, ไฮไลต์, ซูมเข้า
  const focusDevice = (d) => {
    setSearch('');
    setStatusFilter('');
    setTypeFilter('');
    setZoneFilter('');
    if (d.map_id) setActiveMapId(d.map_id);
    setPage('map');
    setSelected(d);
    setModal(null);
    setFocus((f) => ({ id: d.id, n: (f?.n || 0) + 1 }));
  };

  const openDevice = (d) => {
    setSelected(d);
    setModalError('');
    setModal('device');
  };

  // ---------- device actions ----------
  // วางอุปกรณ์ใหม่จากแผง PlacePanel
  const handleConfirmPlace = async (
    data,
    x,
    y
  ) => {
    if (!activeMap) return 'ยังไม่ได้เลือกแผนผัง';
    const payload = { ...data, map_id: activeMap.map_id, x_percent: x, y_percent: y };
    // แผนผังระบุชั้นไว้ + ฟอร์มไม่ได้กรอกชั้น = ใส่ชั้นตามแผนผังให้อัตโนมัติ
    if (!payload.floor && activeMap.floor) payload.floor = activeMap.floor;
    if (!(await confirmDialog({ title: 'บันทึกอุปกรณ์ใหม่', message: `บันทึกอุปกรณ์ ${data.name} บนแผนผัง ${activeMap.map_name}?`, confirmLabel: 'บันทึก' }))) return null;
    try {
      const saved = await createDevice({ ...payload, name: data.name || '' });
      setMode('view');
      await refreshDevices();
      // เลือก + ซูมไปที่ตัวใหม่ (ล้างตัวกรองด้วย) — จุดเล็กสีเทาบนแผนผังที่มีอุปกรณ์เยอะมองหาไม่เจอ
      focusDevice(saved);
      // backend ping ตัวใหม่ทันที — ดึงอีกรอบให้เห็นสถานะ
      setTimeout(refreshDevices, 2500);
      return null;
    } catch (e) {
      const msg = (e).message;
      return /401|403/.test(msg)
        ? 'บันทึกไม่สำเร็จ — ไม่มีสิทธิ์ — กรุณาเข้าสู่ระบบ'
        : `บันทึกไม่สำเร็จ — ${msg}`;
    }
  };

  // ---------- วางอุปกรณ์ที่ยังไม่มีตำแหน่ง (เช่นนำเข้าจาก Excel) ----------
  const [placingId, setPlacingId] = useState(null);
  const placingDevice = placingId ? devices.find((d) => d.id === placingId) || null : null;

  // เปลี่ยนโหมดจากแถบเครื่องมือ — ออกจากการวางอุปกรณ์เดิมเสมอ
  // จุดเริ่มของรอบ "ย้าย / หมุน" ในประวัติเลิกทำ — ใช้ตอนกด "ยกเลิก" เพื่อคืนทุกอย่างในรอบนี้
  const editStart = useRef(0);

  const changeMode = (m) => {
    setPlacingId(null);
    if (m === 'move') editStart.current = undoStack.length;
    setMode(m);
  };

  const startPlacing = (d) => {
    if (maps.length === 0) {
      window.alert('ยังไม่มีแผนผัง — อัปโหลดแผนผังก่อน (เมนู Map ด้านซ้าย)');
      return;
    }
    // ไปแผนผังของอุปกรณ์ (ถ้ามี) ไม่งั้นใช้แผนผังที่เปิดอยู่
    if (d.map_id && maps.some((m) => m.map_id === d.map_id)) setActiveMapId(d.map_id);
    setModal(null);
    setSelected(null);
    setPage('map');
    setPlacingId(d.id);
    setMode('place');
  };

  const handleConfirmPlaceExisting = async (id, x, y) => {
    if (!activeMap) return 'ยังไม่ได้เลือกแผนผัง';
    const placing = devices.find((d) => d.id === id);
    if (!(await confirmDialog({ title: 'วางอุปกรณ์', message: `วาง ${placing?.name || ''} ที่จุดนี้${activeMap.floor ? ` (ชั้น ${activeMap.floor})` : ''}?`, confirmLabel: 'วาง' }))) return null;
    try {
      // วางลงแผนผังที่ระบุชั้นไว้ = ย้ายชั้นอุปกรณ์ตามไปด้วย (แผนผังไม่ระบุชั้น = คงชั้นเดิม)
      const patch = { map_id: activeMap.map_id, x_percent: x, y_percent: y };
      if (activeMap.floor) patch.floor = activeMap.floor;
      const saved = await updateDevice(id, patch);
      pushUndo(id, 'วางตำแหน่ง', ['map_id', 'x_percent', 'y_percent', 'floor']);
      changeMode('view');
      await refreshDevices();
      focusDevice(saved);
      return null;
    } catch (e) {
      const msg = (e).message;
      return /401|403/.test(msg) ? 'ไม่มีสิทธิ์ — กรุณาเข้าสู่ระบบ' : `บันทึกไม่สำเร็จ — ${msg}`;
    }
  };

  const handlePreviewMove =(id, x, y) => {
    setDevices((prev) => prev.map((d) => (d.id === id ? { ...d, x_percent: x, y_percent: y } : d)));
  };

  // ---------- เลิกทำ (Undo) การย้าย / หมุน / วางตำแหน่ง ----------
  // update = คืนค่าฟิลด์เดิม, delete = สร้างอุปกรณ์คืนด้วย id เดิม
  const [undoStack, setUndoStack] = useState([]);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(undefined);

  const showToast = (text, canUndo, error = false) => {
    setToast({ text, canUndo, error });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), error ? 6000 : 10000);
  };

  /** จำค่าเดิม (จาก backend) ของฟิลด์ที่กำลังจะเปลี่ยน — เรียกก่อน refreshDevices */
  const pushUndo = (id, verb, fields) => {
    const old = savedRef.current.find((d) => d.id === id);
    if (!old) return;
    const prev = {};
    for (const f of fields) (prev)[f] = old[f];
    const label = `${verb} ${old.name}`;
    setUndoStack((st) => [...st.slice(-19), { kind: 'update', id, label, prev }]);
    showToast(`${label} แล้ว`, true);
  };

  // คืนค่าหนึ่งรายการในประวัติ (โยน error ถ้าบันทึกไม่สำเร็จ)
  const revertEntry = async (entry) => {
    if (entry.kind === 'delete') {
      // สร้างคืน — ตัวอื่นที่ใช้ id นี้ในประวัติเลิกทำยังใช้ได้ต่อ
      await restoreDevice(entry.snapshot);
    } else {
      setDevices((prev) => prev.map((d) => (d.id === entry.id ? { ...d, ...entry.prev } : d)));
      await updateDevice(entry.id, entry.prev);
    }
  };

  /** จำนวนการแก้ในรอบ ย้าย / หมุน ปัจจุบัน */
  const editCount = mode === 'move' ? Math.max(undoStack.length - editStart.current, 0) : 0;

  // ปุ่ม "ยกเลิก" บนแถบเครื่องมือ: โหมดเพิ่ม = ออกโดยไม่บันทึก, โหมดย้าย/หมุน = คืนทุกอย่างที่ทำในรอบนี้แล้วออก
  const cancelEdit = async () => {
    if (mode !== 'move') {
      changeMode('view');
      return;
    }
    const start = Math.min(editStart.current, undoStack.length);
    const entries = undoStack.slice(start).reverse();
    changeMode('view');
    if (entries.length === 0) return;
    setUndoStack((st) => st.slice(0, start));
    let failed = 0;
    for (const e of entries) {
      try {
        await revertEntry(e);
      } catch {
        failed++;
      }
    }
    if (failed) showToast(`ยกเลิกไม่สำเร็จ ${failed} รายการ — ไม่มีสิทธิ์หรือยังไม่ได้เข้าสู่ระบบ`, false, true);
    else showToast(`ยกเลิกการย้าย / หมุนแล้ว ${entries.length} รายการ`, false);
    refreshDevices();
  };

  const undoLast = async () => {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    setUndoStack((st) => st.slice(0, -1));
    // เลิกทำเกินจุดเริ่มรอบย้าย/หมุน → เลื่อนจุดเริ่มตาม
    if (editStart.current > undoStack.length - 1) editStart.current = undoStack.length - 1;
    try {
      await revertEntry(last);
      showToast(`เลิกทำแล้ว — ${last.label}`, undoStack.length > 1);
    } catch (e) {
      const msg = (e).message;
      showToast(
        /401|403/.test(msg) ? 'เลิกทำไม่สำเร็จ — ไม่มีสิทธิ์หรือยังไม่ได้เข้าสู่ระบบ' : `เลิกทำไม่สำเร็จ — ${msg}`,
        false,
        true
      );
    }
    refreshDevices();
  };

  // Ctrl+Z / ⌘+Z = เลิกทำ (ไม่ทำงานตอนพิมพ์ในช่องกรอก หรือมีหน้าต่างเปิดอยู่)
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
      const t = e.target;
      if (t.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (document.querySelector('.cctv-app .modal') || undoStack.length === 0) return;
      e.preventDefault();
      undoLast();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleCommitMove = async (id, x, y) => {
    try {
      await updateDevice(id, { x_percent: x, y_percent: y });
      pushUndo(id, 'ย้าย', ['x_percent', 'y_percent']);
    } catch {
      showToast('ย้ายอุปกรณ์ไม่สำเร็จ — ไม่มีสิทธิ์หรือยังไม่ได้เข้าสู่ระบบ', false, true);
    }
    refreshDevices();
  };

  const handleCommitRotate = async (id, direction, fov) => {
    // แสดงทิศใหม่ทันที ไม่ต้องรอ backend
    setDevices((prev) => prev.map((d) => (d.id === id ? { ...d, direction, fov_angle: fov } : d)));
    try {
      await updateDevice(id, { direction, fov_angle: fov });
      pushUndo(id, 'หมุนทิศ', ['direction', 'fov_angle']);
    } catch {
      showToast('หมุนทิศกล้องไม่สำเร็จ — ไม่มีสิทธิ์หรือยังไม่ได้เข้าสู่ระบบ', false, true);
    }
    refreshDevices();
  };

  // ไม่แสดงบนแผนผัง (ล้างตำแหน่ง) / ยกเลิก — หน้าต่างอุปกรณ์ยังเปิดอยู่ แสดงสถานะใหม่
  const handleSetHidden = async (id, hidden) => {
    const target = devices.find((d) => d.id === id);
    const placed = target?.x_percent != null && target?.y_percent != null;
    const ok = await confirmDialog(
      hidden
        ? {
            title: placed ? 'เอาออกจากแผนผัง' : 'ไม่ต้องวางบนแผนผัง',
            message: `${placed ? 'เอาหมุด' : 'ตั้งค่า'} ${target?.name || ''} ${placed ? 'ออกจากแผนผัง' : 'เป็น "ไม่แสดงบนแผนผัง"'}?\nอุปกรณ์ยังอยู่ในระบบ ถูก ping และแจ้งเตือนตามปกติ — วางกลับได้ภายหลัง`,
            confirmLabel: placed ? 'เอาออก' : 'ยืนยัน',
            danger: placed,
          }
        : { title: 'ยกเลิก "ไม่แสดงบนแผนผัง"', message: `${target?.name || ''} จะกลับไปนับเป็น "ยังไม่วาง"?`, confirmLabel: 'ยืนยัน' }
    );
    if (!ok) return;
    try {
      const updated = await updateDevice(id, { hide_on_map: hidden });
      // หน้าต่างอุปกรณ์ตัวนี้เปิดอยู่ → แสดงสถานะใหม่ (กดจากหมุดบนแผนผังจะไม่เปิดหน้าต่าง)
      setSelected((cur) => (cur?.id === id ? updated : cur));
      setModalError('');
      refreshDevices();
    } catch (e) {
      const msg = `บันทึกไม่สำเร็จ — ${(e).message}`;
      if (modal) setModalError(msg);
      else window.alert(msg);
    }
  };

  // เพิ่มอุปกรณ์จากหน้ารายการ (ไม่ต้องคลิกบนแผนผัง)
  const [addOpen, setAddOpen] = useState(false);
  const handleAddDevice = async ({ data, placeAfter }) => {
    try {
      const saved = await createDevice(data);
      setAddOpen(false);
      await refreshDevices();
      setTimeout(refreshDevices, 2500); // backend ping ตัวใหม่ทันที — ดึงอีกรอบให้เห็นสถานะ
      if (placeAfter) startPlacing(saved);
      else openDevice(saved);
      return null;
    } catch (e) {
      const msg = (e).message;
      return /401|403/.test(msg) ? 'บันทึกไม่สำเร็จ — ไม่มีสิทธิ์ — กรุณาเข้าสู่ระบบ' : `บันทึกไม่สำเร็จ — ${msg}`;
    }
  };

  const handleSaveDevice =async (id, data) => {
    const target = devices.find((d) => d.id === id);
    if (!(await confirmDialog({ title: 'บันทึกการแก้ไข', message: `บันทึกการแก้ไขอุปกรณ์ ${target?.name || ''}?`, confirmLabel: 'บันทึก' }))) return;
    try {
      await updateDevice(id, data);
      setModal(null);
      setSelected(null);
      refreshDevices();
    } catch (e) {
      setModalError(`บันทึกไม่สำเร็จ — ${(e).message}`);
    }
  };

  const handleDeleteDevice = async (id) => {
    // เก็บข้อมูลก่อนลบ ไว้สร้างคืนเมื่อกด "เลิกทำ"
    const snapshot = savedRef.current.find((d) => d.id === id) || devices.find((d) => d.id === id);
    if (!(await confirmDialog({ title: 'ลบอุปกรณ์', message: `ลบอุปกรณ์ ${snapshot?.name || ''}?\n(กด "เลิกทำ" ได้หลังลบ)`, confirmLabel: 'ลบ', danger: true }))) return;
    try {
      await deleteDevice(id);
      setModal(null);
      setSelected(null);
      if (snapshot) {
        const label = `ลบ ${snapshot.name}`;
        setUndoStack((st) => [...st.slice(-19), { kind: 'delete', id, label, snapshot }]);
        showToast(`${label} แล้ว`, true);
      }
      refreshDevices();
    } catch {
      setModalError('ลบไม่สำเร็จ — ไม่มีสิทธิ์หรือยังไม่ได้เข้าสู่ระบบ');
    }
  };

  const handlePing = async (id) => {
    const r = await pingDevice(id);
    setDevices((prev) => prev.map((d) => (d.id === id ? r.device : d)));
    setSelected((prev) => (prev && prev.id === id ? r.device : prev));
    return r;
  };

  // ---------- map actions ----------
  const handleUploadMap = async (file, name, floor) => {
    if (!(await confirmDialog({ title: 'อัปโหลดแผนผัง', message: `อัปโหลดแผนผัง ${name}${floor ? ` (ชั้น ${floor})` : ''}?`, confirmLabel: 'อัปโหลด' }))) return;
    try {
      const map = await uploadMap(file, name, floor);
      await refreshMaps();
      setActiveMapId(map.map_id);
      setAdminResult('');
      showToast(`อัปโหลดแผนผัง ${map.map_name} แล้ว${map.floor ? ` (ชั้น ${map.floor})` : ''}`, false);
    } catch (e) {
      const msg = `อัปโหลดแผนผังไม่สำเร็จ — ${(e).message}`;
      setAdminResult(msg);
      showToast(msg, false, true);
    }
  };

  const handleReplaceMapImage = async (id, file) => {
    const target = maps.find((m) => m.map_id === id);
    if (!target) return;
    if (!(await confirmDialog({ title: 'เปลี่ยนรูปแผนผัง', message: `เปลี่ยนรูปแผนผัง ${target.map_name}?\nอุปกรณ์และตำแหน่งบนแผนผังคงเดิม (รูปควรมีขนาด/สัดส่วนเดียวกับรูปเดิม)`, confirmLabel: 'เปลี่ยนรูป', danger: true }))) return;
    try {
      await replaceMapImage(id, file);
      refreshMaps();
      showToast(`เปลี่ยนรูปแผนผัง ${target.map_name} แล้ว`, false);
    } catch (e) {
      const msg = `เปลี่ยนรูปแผนผังไม่สำเร็จ — ${(e).message}`;
      setAdminResult(msg);
      showToast(msg, false, true);
    }
  };

  const handleRenameMap = async (id, name, floor) => {
    if (!(await confirmDialog({ title: 'บันทึกแผนผัง', message: `บันทึกแผนผัง ${name}${floor ? ` (ชั้น ${floor})` : ''}?`, confirmLabel: 'บันทึก' }))) return;
    try {
      const map = await renameMap(id, name, floor);
      refreshMaps();
      showToast(`บันทึกแผนผัง ${map.map_name} แล้ว${map.floor ? ` (ชั้น ${map.floor})` : ''}`, false);
    } catch {
      const msg = 'บันทึกแผนผังไม่สำเร็จ — ไม่มีสิทธิ์หรือยังไม่ได้เข้าสู่ระบบ';
      setAdminResult(msg);
      showToast(msg, false, true);
    }
  };

  const handleDeleteMap = async (id) => {
    const target = maps.find((m) => m.map_id === id);
    const n = devices.filter((d) => d.map_id === id).length;
    if (!(await confirmDialog({
      title: 'ลบแผนผัง',
      message: `ลบแผนผัง ${target?.map_name || ''}?` + (n > 0 ? `\nมีอุปกรณ์บนแผนผังนี้ ${n} เครื่อง — อุปกรณ์จะไม่ถูกลบ แต่ต้องวางใหม่` : ''),
      confirmLabel: 'ลบ',
      danger: true,
    }))) return;
    try {
      await deleteMap(id);
      if (id === activeMapId) setActiveMapId('');
      refreshMaps();
    } catch {
      setAdminResult('ลบแผนผังไม่สำเร็จ — ไม่มีสิทธิ์หรือยังไม่ได้เข้าสู่ระบบ');
    }
  };

  // ---------- settings ----------
  const handleSaveMonitor = async () => {
    if (monitorForm.types && monitorForm.types.length === 0) {
      setMonitorResult('เลือกประเภทอุปกรณ์ที่จะ ping อย่างน้อย 1 ประเภท (หรือเลือก "ทุกประเภท")');
      return;
    }
    if (!(await confirmDialog({ title: 'บันทึกการตั้งค่า', message: 'บันทึกการตั้งค่า Monitor?', confirmLabel: 'บันทึก' }))) return;
    try {
      await saveSettings(
        {
          MONITOR_ENABLED: monitorForm.enabled ? 'TRUE' : 'FALSE',
          MONITOR_INTERVAL_SEC: monitorForm.intervalSec,
          MONITOR_TIMEOUT_MS: monitorForm.timeoutMs,
          MONITOR_FAIL_THRESHOLD: monitorForm.failThreshold,
          MONITOR_WARN_MS: monitorForm.warnMs,
          MONITOR_TYPES: monitorForm.types ? monitorForm.types.join(',') : '',
        });
      setMonitorResult('บันทึกการตั้งค่า Monitor แล้ว');
      refreshDevices();
    } catch {
      setMonitorResult('บันทึกไม่สำเร็จ — ไม่มีสิทธิ์หรือยังไม่ได้เข้าสู่ระบบ');
    }
  };

  // ปุ่ม/ความคืบหน้า "Ping ทั้งหมด" อยู่ใน MonitorRunLog — ครบรอบแล้วโหลดสถานะใหม่
  const handleMonitorRunDone = () => {
    refreshDevices();
  };

  // ---------- login / logout ----------
  const onSession = (next) => {
    setSession(next);
    setLoginOpen(null);
    setPwOpen(false);
    showToast(`สวัสดี ${next.user.name}`, false);
  };

  const resetEditState = () => {
    setMode('view');
    setPlacingId(null);
    setUndoStack([]); // ประวัติเลิกทำผูกกับคนที่ทำ
  };

  const loggingOut = useRef(false);
  const logout = () => {
    logoutApi().catch(() => {}); // แค่ให้ server log ไว้ — token เป็น JWT ล้างฝั่งเครื่องก็พอ
    loggingOut.current = true;
    clearSession();
    resetEditState();
    if (page === 'settings') setPage('map');
    showToast('ออกจากระบบแล้ว', false);
  };

  // session หายเองขณะ login อยู่ (server ตอบ 401: token หมดอายุ / บัญชีถูกปิด) = ให้ login ใหม่
  // logout ด้วยปุ่มเรียก clearSession เหมือนกัน → แยกด้วย loggingOut
  const userRef = useRef(session?.user || null);
  useEffect(() => onSessionChange((s) => {
    const had = userRef.current;
    userRef.current = s?.user || null;
    if (had && !s && !loggingOut.current) {
      resetEditState();
      setLoginOpen({ reason: 'เซสชันหมดอายุหรือบัญชีถูกเปลี่ยนแปลง — กรุณาเข้าสู่ระบบใหม่' });
    }
    loggingOut.current = false;
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const authInfo = {
    user: session?.user || null,
    canEdit: roleCanEdit(session),
    isAdmin: roleIsAdmin(session),
    requestLogin: () => setLoginOpen({}),
  };

  return (
    <AuthContext.Provider value={authInfo}>
    <CatalogContext.Provider value={catalog}>
    <div className="cctv-app">
    {/* ConfirmProvider อยู่ใน .cctv-app เพื่อให้ popup ได้สไตล์ .cctv-app .modal / .btn */}
    <ConfirmProvider>
      <TopBar
        search={search}
        onSearch={(v) => {
          setSearch(v);
          setPage((p) => (p === 'table' ? p : 'map'));
          setPanelOpen(true);
        }}
        mapName={activeMap?.map_name || ''}
        onOpenSettings={() => {
          setPage('settings');
        }}
        userMenu={<UserMenu onLogout={logout} onChangePassword={() => setPwOpen(true)} />}
      />
      <Rail
        panelOpen={panelOpen}
        onPanel={openPanel}
        onOpenTable={() => togglePage('table')}
        onOpenLogs={() => togglePage('logs')}
        onOpenBoards={() => togglePage('boards')}
        page={page}
        onOpenDashboard={() => togglePage('dashboard')}
        onOpenSettings={() => togglePage('settings')}
        onOpenTutorial={() => togglePage('tutorial')}
      />
      <main className="main-area">
        {page === 'dashboard' ? (
          <DashboardPage devices={devices} monitor={monitorStatus} onClose={() => setPage('map')} onSelect={openDevice} />
        ) : page === 'settings' ? (
          <SettingsPage
            onClose={() => setPage('map')}
            adminResult={adminResult}
            monitorForm={monitorForm}
            onMonitorForm={setMonitorForm}
            onSaveMonitor={handleSaveMonitor}
            onMonitorRunDone={handleMonitorRunDone}
            monitorResult={monitorResult}
            onOpenCatalog={() => setModal('catalog')}
            onImported={() => {
              refreshMaps();
              refreshDevices();
              getCatalog().then(setCatalog).catch(() => {});
            }}
          />
        ) : page === 'tutorial' ? (
          <TutorialPage onClose={() => setPage('map')} />
        ) : page === 'boards' ? (
          <BoardsPage onClose={() => setPage('map')} maps={maps} />
        ) : page === 'logs' ? (
          <LogsPage onClose={() => setPage('map')} />
        ) : page === 'table' ? (
          <DeviceTablePage
            devices={filtered}
            totalAll={devices.length}
            filtered={!!(search.trim() || statusFilter || typeFilter || zoneFilter)}
            onClose={() => setPage('map')}
            onSelect={openDevice}
            onPlace={startPlacing}
            onAdd={() => setAddOpen(true)}
          />
        ) : (
        <>
        <SlidePanel
          open={panelOpen}
          onClose={() => setPanelOpen(false)}
          devices={filtered}
          totalAll={devices.length}
          statusFilter={statusFilter}
          onStatusFilter={setStatusFilter}
          typeFilter={typeFilter}
          onTypeFilter={setTypeFilter}
          zoneFilter={zoneFilter}
          onZoneFilter={setZoneFilter}
          zones={zones}
          selectedId={selected?.id || null}
          onSelect={openDevice}
          maps={maps}
          activeMapId={activeMapId}
          onSelectMap={setActiveMapId}
          onUploadMap={handleUploadMap}
          onRenameMap={handleRenameMap}
          onReplaceMapImage={handleReplaceMapImage}
          onDeleteMap={handleDeleteMap}
          onPlace={startPlacing}
        />
        <Viewer
          map={activeMap}
          devices={visibleOnMap}
          allDevices={devices}
          mode={mode}
          selectedId={selected?.id || null}
          onViewChange={setZoom}
          onSelect={openDevice}
          onConfirmPlace={handleConfirmPlace}
          onPreviewMove={handlePreviewMove}
          onCommitMove={handleCommitMove}
          onCommitRotate={handleCommitRotate}
          onMode={changeMode}
          onCancelEdit={cancelEdit}
          editCount={editCount}
          placing={placingDevice}
          onConfirmPlaceExisting={handleConfirmPlaceExisting}
          onAddUnplaced={() => setAddOpen(true)}
          onRemoveFromMap={(d) => handleSetHidden(d.id, true)}
          focus={focus}
        />
        </>
        )}
      </main>
      {toast && (
        <div className={'undo-toast' + (toast.error ? ' error' : '')} role="status">
          <span>{toast.text}</span>
          {toast.canUndo && undoStack.length > 0 && (
            <button className="undo-btn" onClick={undoLast} title="เลิกทำ (Ctrl+Z)">
              <Undo2 size={14} /> เลิกทำ
            </button>
          )}
          <button className="undo-close" onClick={() => setToast(null)} title="ปิด">
            <X size={14} />
          </button>
        </div>
      )}
      <BottomBar
        connected={connected}
        deviceCount={devices.length}
        mapName={activeMap?.map_name || ''}
        mode={mode}
        zoom={zoom}
        monitor={monitorStatus}
      />
      {modal === 'catalog' && (
        <CatalogModal
          catalog={catalog}
          devices={devices}
          onSaved={(c) => {
            setCatalog(c);
            refreshDevices();
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'device' && selected && (
        <DeviceModal
          key={selected.id}
          device={selected}
          maps={maps}
          onClose={() => {
            setModal(null);
            setSelected(null);
          }}
          onSave={handleSaveDevice}
          onDelete={handleDeleteDevice}
          onPing={handlePing}
          onPlace={() => startPlacing(selected)}
          error={modalError}
          allDevices={devices}
          onSetHidden={(hidden) => handleSetHidden(selected.id, hidden)}
        />
      )}
      {loginOpen && (
        <LoginModal
          reason={loginOpen.reason}
          onDone={onSession}
          onClose={() => setLoginOpen(null)}
        />
      )}
      {addOpen && (
        <AddDeviceModal allDevices={devices} hasMaps={maps.length > 0} onClose={() => setAddOpen(false)} onSubmit={handleAddDevice} />
      )}
      {pwOpen && <ChangePasswordModal onDone={onSession} onClose={() => setPwOpen(false)} />}
    </ConfirmProvider>
    </div>
    </CatalogContext.Provider>
    </AuthContext.Provider>
  );
}
