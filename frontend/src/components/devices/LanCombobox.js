// frontend/src/components/devices/LanCombobox.js
import { Network } from 'lucide-react';
import { SuggestCombobox } from './SuggestCombobox';

/** ช่องวงแลน: พิมพ์ค่าใหม่ได้ หรือเลือกจากวงแลนที่มีอยู่แล้วในระบบ (พร้อมจำนวนเครื่อง) */
export function LanCombobox({ value, onChange, devices, placeholder }) {
  return (
    <SuggestCombobox
      value={value}
      onChange={onChange}
      devices={devices}
      getValue={(d) => d.lan}
      label="วงแลน"
      newNoun="วง"
      icon={<Network size={12} />}
      placeholder={placeholder}
    />
  );
}
