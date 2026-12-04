// frontend/src/components/ui/confirm.js
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Info, X } from 'lucide-react';

const ConfirmContext = createContext(() => Promise.resolve(false));

export const useConfirm = () => useContext(ConfirmContext);

// เรียกจาก handler ตรง ๆ ได้โดยไม่ต้องอยู่ใน tree (เช่น handler ใน MonitorApp)
let globalConfirm = () => Promise.resolve(false);
export const confirmDialog = (opts) => globalConfirm(opts);

/** Modal ยืนยันกลาง — เรียกผ่าน useConfirm() แล้ว await ผล (true = ยืนยัน) */
export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null);
  const resolver = useRef(() => {});
  const pending = useRef(false);

  const confirm = useCallback(
    (opts) =>
      new Promise((resolve) => {
        if (pending.current) resolver.current(false); // มีอันเก่าค้าง = ยกเลิกอันเก่า
        pending.current = true;
        resolver.current = (ok) => {
          pending.current = false;
          resolve(ok);
        };
        setState(opts);
      }),
    []
  );

  const done = useCallback((ok) => {
    setState(null);
    resolver.current(ok);
  }, []);

  useEffect(() => {
    globalConfirm = confirm;
  }, [confirm]);

  // Esc = ยกเลิก
  useEffect(() => {
    if (!state) return;
    const onKey = (e) => {
      if (e.key === 'Escape') done(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, done]);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {state && (
        // คลิกพื้นหลัง = ยกเลิก
        <div className="modal confirm-backdrop" onMouseDown={(e) => e.target === e.currentTarget && done(false)}>
          <div
            className={state.danger ? 'modal-box confirm-box danger' : 'modal-box confirm-box'}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
          >
            <button className="panel-close confirm-close" onClick={() => done(false)} title="ปิด (Esc)">
              <X size={16} />
            </button>
            <div className="confirm-body">
              <span className={state.danger ? 'confirm-ico danger' : 'confirm-ico'}>
                {state.danger ? <AlertTriangle size={22} /> : <Info size={22} />}
              </span>
              <div className="confirm-text">
                <h2 id="confirm-title">{state.title}</h2>
                <div className="confirm-msg">{state.message}</div>
              </div>
            </div>
            <div className="confirm-actions">
              <button className="btn btn-dark" onClick={() => done(false)}>
                {state.cancelLabel ?? 'ยกเลิก'}
              </button>
              <button autoFocus className={state.danger ? 'btn btn-red' : 'btn btn-green'} onClick={() => done(true)}>
                {state.confirmLabel ?? 'ยืนยัน'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}
