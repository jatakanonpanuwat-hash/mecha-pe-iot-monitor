// frontend/scripts/gen-theme.js — สร้างธีมสีของแอปย่อยจาก monitor.css (ธีมหลักสีน้ำเงินของ Monitoring Device)
//
// ใช้: node scripts/gen-theme.js            (รันในโฟลเดอร์ frontend)
// อ่าน src/styles/monitor.css → เก็บเฉพาะกฎที่ใช้สีน้ำเงิน → เปลี่ยน selector เป็น `.cctv-app.theme-<ชื่อ>` + สลับสีตาม THEMES
// → เขียน src/styles/theme-<ชื่อ>.css (import ต่อจาก monitor.css ใน src/index.js)
// ธีมเพิ่ม class 1 ชั้น specificity สูงกว่ากฎเดิมเสมอ — ไม่ต้องพึ่งลำดับไฟล์ · แอปที่ไม่ใส่ class ธีม (Monitoring Device) ไม่โดนแตะ
// ⚠️ แก้สีน้ำเงินใน monitor.css แล้วต้องรันสคริปต์นี้ใหม่ ไม่งั้นแอปที่ใช้ธีมจะยังเห็นสไตล์เก่า · ห้ามแก้ไฟล์ theme-*.css ด้วยมือ
'use strict';

const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'src', 'styles', 'monitor.css');

// น้ำเงิน (Tailwind blue) -> เฉดเดียวกันของสีธีม · rgb ใช้กับ rgba(37, 99, 235, a)
const THEMES = {
  // แอป Monitoring Buff/Inspection — ⚠️ ต้องตรงกับ color / theme ใน src/apps.js
  amber: {
    hex: {
      '#eff6ff': '#fffbeb', '#dbeafe': '#fef3c7', '#bfdbfe': '#fde68a', '#93c5fd': '#fcd34d', '#60a5fa': '#fbbf24',
      '#3b82f6': '#f59e0b', '#2563eb': '#d97706', '#1d4ed8': '#b45309', '#1e40af': '#92400e', '#1e3a8a': '#78350f',
    },
    rgb: { '37, 99, 235': '217, 119, 6' },
  },
};

const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

// แยกระดับบนสุดเป็น [{ prelude, body }] ตามวงเล็บปีกกา (รองรับ @media ซ้อน 1 ชั้นด้วยการเรียกซ้ำ)
function blocks(css) {
  const out = [];
  let depth = 0;
  let start = 0;
  let open = -1;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '{') {
      if (depth === 0) open = i;
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        out.push({ prelude: css.slice(start, open).trim(), body: css.slice(open + 1, i) });
        start = i + 1;
      }
    }
  }
  return out;
}

function makeTheme(name, { hex, rgb }) {
  const hexRe = new RegExp(Object.keys(hex).join('|'), 'gi');
  const rgbRe = new RegExp(`rgba?\\(\\s*(${Object.keys(rgb).map((k) => k.replace(/,\s*/g, ',\\s*')).join('|')})`, 'gi');
  const hasBlue = (v) => { hexRe.lastIndex = 0; rgbRe.lastIndex = 0; return hexRe.test(v) || rgbRe.test(v); };
  const swap = (v) => v
    .replace(hexRe, (m) => hex[m.toLowerCase()])
    .replace(rgbRe, (m, k) => m.replace(k, rgb[Object.keys(rgb).find((x) => x.replace(/\s/g, '') === k.replace(/\s/g, ''))]));

  const scope = `.cctv-app.theme-${name}`;
  const rescope = (sel) => {
    const s = sel.trim();
    if (s.startsWith('.cctv-app')) return scope + s.slice('.cctv-app'.length);
    if (/^(:root|html|body)\b/.test(s)) return null; // ตัวแปรทั้งหน้า — ไม่เกี่ยวกับแอป
    return `${scope} ${s}`;
  };

  const rules = (css, indent) => {
    const lines = [];
    for (const { prelude, body } of blocks(css)) {
      if (prelude.startsWith('@media') || prelude.startsWith('@supports')) {
        const inner = rules(body, `${indent}  `);
        if (inner.length) lines.push(`${indent}${prelude} {`, ...inner, `${indent}}`);
        continue;
      }
      if (prelude.startsWith('@')) continue; // @keyframes ฯลฯ — ไม่มีสีของแอป
      const decls = body.split(';').map((d) => d.trim()).filter((d) => d && hasBlue(d));
      if (!decls.length) continue;
      const sels = prelude.split(',').map(rescope).filter(Boolean);
      if (!sels.length) continue;
      lines.push(`${indent}${sels.join(', ')} { ${decls.map(swap).join('; ')}; }`);
    }
    return lines;
  };

  const body = rules(stripComments(fs.readFileSync(SRC, 'utf8')), '');
  const head = [
    `/* frontend/src/styles/theme-${name}.css — ธีมสี ${name} ของแอปย่อย (class ${scope}) */`,
    '/* ⚠️ ไฟล์นี้สร้างอัตโนมัติจาก monitor.css ด้วย `node scripts/gen-theme.js` — ห้ามแก้ด้วยมือ */',
    `${scope} { --accent: ${hex['#2563eb']}; }`,
  ];
  const file = path.join(__dirname, '..', 'src', 'styles', `theme-${name}.css`);
  fs.writeFileSync(file, `${[...head, ...body].join('\n')}\n`);
  console.log(`${path.relative(process.cwd(), file)}: ${body.length} บรรทัด`);
}

for (const [name, t] of Object.entries(THEMES)) makeTheme(name, t);
