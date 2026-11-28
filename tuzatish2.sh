#!/data/data/com.termux/files/usr/bin/bash
cd ~/AQLLIY-USTOZ || exit 1

BACKUP="BACKUP-FINAL-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP"
cp server.js index.html database/db.js package.json "$BACKUP/" || exit 1

node <<'NODE'
const fs = require("fs");
let s = fs.readFileSync("server.js", "utf8");

function once(oldText, newText, name) {
  const count = s.split(oldText).length - 1;
  if (count !== 1) {
    console.error("XATO:", name, "topilmadi yoki takrorlangan:", count);
    process.exit(1);
  }
  s = s.replace(oldText, newText);
  console.log("OK:", name);
}

// AI rejimlarini frontend bilan moslashtirish
once(
`    const mode = String(req.body.mode || "umumiy")
      .trim().slice(0, 30);`,
`    const requestedMode = String(req.body.mode || "umumiy")
      .trim().slice(0, 30);

    const mode = ({
      masala: "yechim",
      olimpiada: "tahlil"
    })[requestedMode] || requestedMode;`,
"AI rejimlari"
);

// Standart ID ni tasodifiy ID bilan almashtirish
once(
`    const studentId = String(req.body.studentId || "default")
      .trim();`,
`    const studentId = String(
      req.body.studentId || ("guest-" + require("crypto").randomUUID())
    ).trim();`,
"O'quvchi ID"
);

// AI rejim nomlari
once(
`    dars: "Mavzuni o'qituvchi kabi tushuntir, misollar keltir.",`,
`    dars: "Mavzuni o'qituvchi kabi tushuntir, misollar keltir.",
    masala: "Masalani formulalar va barcha hisoblash bosqichlari bilan yech.",
    olimpiada: "Olimpiada darajasidagi murakkab masalani tahlil qil va yechish yo'lini ko'rsat.",`,
"Prompt rejimlari"
);

// AI xatolarida ichki ma'lumotni yashirish
s = s.replace(
  /error:\s*"AI xatosi: "\s*\+\s*error\.message/g,
  'error: "AI xizmatida vaqtinchalik xatolik. Keyinroq urinib ko‘ring."'
);

// Test xatolari
const a = s.indexOf('app.post("/api/test"');
const b = s.indexOf("// KENGAYTIRILGAN KUTUBXONA API", a);
if (a < 0 || b < 0) {
  console.error("Test API topilmadi");
  process.exit(1);
}
let part = s.slice(a, b).replace(
  /error:\s*error\.message/g,
  'error: "Test yaratishda xatolik yuz berdi. Qayta urinib ko‘ring."'
);
s = s.slice(0, a) + part + s.slice(b);

// Kutubxona xatolari
const c = s.indexOf('app.get("/api/kutubxona"');
const d = s.indexOf("// 404", c);
if (c < 0 || d < 0) {
  console.error("Kutubxona API topilmadi");
  process.exit(1);
}
part = s.slice(c, d).replace(
  /error:\s*error\.message/g,
  'error: "Kutubxona bilan ishlashda xatolik yuz berdi. Keyinroq urinib ko‘ring."'
);
s = s.slice(0, c) + part + s.slice(d);

fs.writeFileSync("server.js", s);
console.log("Barcha mos tuzatishlar yozildi.");
NODE

if [ $? -ne 0 ]; then
  echo "XATO: fayl tiklanmoqda"
  cp "$BACKUP/server.js" server.js
  exit 1
fi

echo "===== SINTAKSIS ====="
node --check server.js || {
  cp "$BACKUP/server.js" server.js
  echo "XATO: server.js zaxiradan tiklandi"
  exit 1
}

echo "===== MODULLAR ====="
node -e "require('helmet');require('express-rate-limit');console.log('Modullar OK')" || exit 1

echo "===== YAKUN ====="
echo "Zaxira: $BACKUP"
echo "Server sintaksisi: OK"
