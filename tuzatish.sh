
#!/data/data/com.termux/files/usr/bin/bash
cd ~/AQLLIY-USTOZ || exit 1

echo "===== ZAXIRA NUSXA ====="
BACKUP="BACKUP-PATCH-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP"
cp server.js index.html database/db.js package.json "$BACKUP/" || exit 1

echo "===== TUZATISHLAR ====="

node <<'NODE'
const fs = require("fs");
const file = "server.js";
let s = fs.readFileSync(file, "utf8");

function replaceOne(regex, replacement, name) {
  const matches = s.match(regex);
  if (!matches || matches.length !== 1) {
    console.error("XATO: " + name + " topilmadi yoki bir nechta.");
    process.exit(1);
  }
  s = s.replace(regex, replacement);
  console.log("OK:", name);
}

replaceOne(
  /const fs = require\("fs"\);/,
  'const fs = require("fs");\nconst { randomUUID } = require("crypto");\nconst helmet = require("helmet");\nconst { rateLimit } = require("express-rate-limit");',
  "Xavfsizlik modullarini ulash"
);

replaceOne(
  /app\.use\(cors\(\)\);/,
  `const allowedOrigins = (process.env.CORS_ORIGIN || "")
  .split(",").map(x => x.trim()).filter(Boolean);

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}));

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  }
}));

app.use("/api", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: "draft-8",
  legacyHeaders: false
}));

app.use("/api/ai", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false
}));`,
  "Server xavfsizligi va so'rovlar limiti"
);

replaceOne(
  /const mode\s*=\s*String\(req\.body\.mode\s*\|\|\s*"umumiy"\)\.slice\(0,\s*30\);/,
  `const requestedMode = String(req.body.mode || "umumiy").slice(0, 30);
    const mode = ({
      masala: "yechim",
      olimpiada: "tahlil"
    })[requestedMode] || requestedMode;`,
  "AI rejimlarini moslashtirish"
);

replaceOne(
  /const studentId\s*=\s*String\(req\.body\.studentId\s*\|\|\s*"default"\)\.trim\(\);/,
  'const studentId = String(req.body.studentId || ("guest-" + randomUUID())).trim();',
  "Standart o'quvchi ID muammosi"
);

s = s.replace(
  'error: "AI xatosi: " + error.message',
  'error: "AI xizmatida vaqtinchalik xatolik. Birozdan so‘ng qayta urinib ko‘ring."'
);

const testStart = s.indexOf('app.post("/api/test"');
const libraryStart = s.indexOf('// KENGAYTIRILGAN KUTUBXONA API');

if (testStart < 0 || libraryStart < 0 || libraryStart <= testStart) {
  console.error("XATO: Test API chegaralari topilmadi.");
  process.exit(1);
}

let testPart = s.slice(testStart, libraryStart);
testPart = testPart.replace(
  /error:\s*error\.message/g,
  'error: "Test yaratishda xatolik yuz berdi. Qayta urinib ko‘ring."'
);
s = s.slice(0, testStart) + testPart + s.slice(libraryStart);

const libStart = s.indexOf('app.get("/api/kutubxona"');
const notFoundStart = s.indexOf('// 404', libStart);

if (libStart < 0 || notFoundStart < 0) {
  console.error("XATO: Kutubxona API chegaralari topilmadi.");
  process.exit(1);
}

let libPart = s.slice(libStart, notFoundStart);
libPart = libPart.replace(
  /error:\s*error\.message/g,
  'error: "Kutubxona bilan ishlashda xatolik yuz berdi. Keyinroq urinib ko‘ring."'
);
s = s.slice(0, libStart) + libPart + s.slice(notFoundStart);

fs.writeFileSync(file, s);
console.log("\nBARCHA TUZATISHLAR FAYLGA YOZILDI.");
NODE

if [ $? -ne 0 ]; then
  echo "TUZATISH TO'XTADI. ZAXIRA NUSXA: $BACKUP"
  exit 1
fi

echo "===== SERVER SINTAKSISINI TEKSHIRISH ====="
node --check server.js || {
  echo "SINTAKSIS XATOSI! ZAXIRADAN TIKLASH:"
  cp "$BACKUP/server.js" server.js
  exit 1
}

echo "===== MODULLARNI TEKSHIRISH ====="
node -e "require('helmet'); require('express-rate-limit'); console.log('Modullar OK')" || exit 1

echo "===== YAKUN ====="
echo "Zaxira: $BACKUP"
echo "Server sintaksisi: OK"
echo "Endi natijani menga yuboring."
