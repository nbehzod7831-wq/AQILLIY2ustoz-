#!/data/data/com.termux/files/usr/bin/bash
cd ~/AQLLIY-USTOZ || exit 1

REPORT="YAKUNIY-AUDIT.txt"
BACKUP="BACKUP-YAKUNIY-$(date +%Y%m%d-%H%M%S)"

mkdir -p "$BACKUP"
cp server.js index.html package.json "$BACKUP/" 2>/dev/null
cp database/db.js "$BACKUP/" 2>/dev/null

exec > >(tee "$REPORT") 2>&1

echo "======================================"
echo "       AQLLIY USTOZ YAKUNIY AUDIT"
echo "======================================"
echo "Sana: $(date)"
echo "Zaxira: $BACKUP"

echo
echo "[1] SERVER SINTAKSISI"
node --check server.js && echo "OK" || echo "XATO"

echo
echo "[2] FRONTEND JAVASCRIPT"
node <<'NODE'
const fs=require("fs");
const cp=require("child_process");
const h=fs.readFileSync("index.html","utf8");
const scripts=[...h.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)];
let bad=0;
scripts.forEach((s,i)=>{
 if(!s[1].trim()) return;
 try {
  cp.execFileSync("node",["--check"],{input:s[1]});
  console.log("Script "+(i+1)+": OK");
 } catch(e) {
  bad++;
  console.log("Script "+(i+1)+": XATO");
  console.log(e.stderr?.toString()||e.message);
 }
});
console.log("Jami script:",scripts.length,"Xatolar:",bad);
NODE

echo
echo "[3] SERVER API"
for p in /api/health /api/darslar /api/kutubxona?q=matematika /api/memory/jonibek1; do
 echo "---- $p ----"
 curl -sS --max-time 20 "http://127.0.0.1:3001$p" | head -c 700
 echo
done

echo
echo "[4] AI TEST"
curl -sS --max-time 60 -X POST http://127.0.0.1:3001/api/ai \
-H "Content-Type: application/json" \
-d '{"question":"Salom. Faqat OK deb javob ber.","studentId":"audit-test","mode":"umumiy","fan":"Matematika"}' \
-w "\nHTTP: %{http_code}\n"
echo

echo
echo "[5] FRONTEND FUNKSIYALARI"
grep -nE 'function (askAI|startQuiz|loadLessons|addLessonVideo|searchLessonVideo|askAILesson)|fetch\(|/api/' index.html | head -100

echo
echo "[6] SERVER ENDPOINTLARI"
grep -nE 'app\.(get|post|put|delete|patch)\(' server.js

echo
echo "[7] DATABASE TUZILMASI"
grep -nE 'CREATE TABLE|CREATE INDEX|INSERT INTO|SELECT .* FROM|DELETE FROM' database/db.js server.js | head -100

echo
echo "[8] VIDEO, TEST VA XOTIRA BELGILARI"
grep -nEi 'video|quiz|test_results|conversations|memory|localStorage|savedVideoList' index.html server.js database/db.js | head -100

echo
echo "======================================"
echo "AUDIT TUGADI"
echo "Hisobot: $REPORT"
echo "Zaxira: $BACKUP"
echo "======================================"
