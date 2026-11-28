
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const path = require("path");
const fs = require("fs");
const { GoogleGenAI } = require("@google/genai");

const app = express();


app.disable("x-powered-by");

const allowedOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map(x => x.trim())
  .filter(Boolean);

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
}));

app.use(express.json({ limit: "50kb" }));

const PORT = process.env.PORT || 3001;
const API_KEY = process.env.GEMINI_API_KEY;

const ai = API_KEY
  ? new GoogleGenAI({ apiKey: API_KEY })
  : null;

const PRIMARY_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

const MODELS = [PRIMARY_MODEL, "gemini-3.5-flash-lite"].filter((v, i, a) => a.indexOf(v) === i);

const darslar = [
  { fan: "Matematika", icon: "📐", mavzu: "Algebra va geometriya" },
  { fan: "Fizika", icon: "⚛️", mavzu: "Mexanika va elektr" },
  { fan: "Kimyo", icon: "🧪", mavzu: "Atom va molekulalar" },
  { fan: "Biologiya", icon: "🧬", mavzu: "Hujayra va organizmlar" },
  { fan: "Tarix", icon: "📜", mavzu: "Jahon tarixi" },
  { fan: "Ingliz tili", icon: "🇬🇧", mavzu: "Grammatika va lug'at" },
  { fan: "Geografiya", icon: "🌍", mavzu: "Dunyo geografiyasi" },
  { fan: "Informatika", icon: "💻", mavzu: "Dasturlash asoslari" }
];

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function isTemporaryError(error) {
  return /AI_TIMEOUT|timeout|503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|temporarily/i.test(
    String(error.message || error)
  );
}

function isModelError(error) {
  return /404|NOT_FOUND|no longer available|not supported/i.test(
    String(error.message || error)
  );
}



// SQLite xotira tizimi
const db = require("./database/db");

function readStudentMemory(studentId) {
  const rows = db.prepare(`
    SELECT question, answer, fan, mode, created_at AS date
    FROM conversations
    WHERE student_id = ?
    ORDER BY id DESC
    LIMIT 15
  `).all(studentId);

  return rows.reverse();
}

function saveStudentMemory(studentId, studentName, level, question, answer, fan, mode) {
  db.prepare(`
    INSERT INTO students (id, name, level)
    VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      level = excluded.level
  `).run(studentId, studentName, level);

  db.prepare(`
    INSERT INTO conversations
    (student_id, question, answer, fan, mode)
    VALUES (?, ?, ?, ?, ?)
  `).run(studentId, question, answer, fan, mode);
}

// AI javob tizimi
async function askAI(prompt) {
  if (!ai) throw new Error("GEMINI_API_KEY sozlanmagan.");

  let lastError;

  for (const model of MODELS) {
    for (let attempt = 1; attempt <= 1; attempt++) {
      try {
        console.log("AI modeli:", model);

        let timer;
        let result;
        try {
          result = await Promise.race([
            ai.interactions.create({
              model,
              input: prompt,
              store: false
            }),
            new Promise((_, reject) => {
              timer = setTimeout(
                () => reject(new Error("AI_TIMEOUT: 45 soniya ichida javob kelmadi.")),
                45000
              );
            })
          ]);
        } finally {
          clearTimeout(timer);
        }

        if (!result.output_text) {
          throw new Error("AI bo'sh javob qaytardi.");
        }

        return {
          answer: result.output_text,
          model
        };
      } catch (error) {
        lastError = error;

        console.log("AI xatosi:", model, error.message);

        if (isModelError(error)) break;

        if (isTemporaryError(error)) {
          if (attempt < 2) {
            await sleep(1500 * attempt);
            continue;
          }
          break;
        }

        throw error;
      }
    }
  }

  throw lastError || new Error("AI modellari ishlamadi.");
}

// O'qituvchi prompti
function createPrompt({ question, fan, level, history, mode, studentName }) {
  const modes = {
    dars: "Mavzuni o'qituvchi kabi tushuntir, misollar keltir.",
    masala: "Masalani formulalar va barcha hisoblash bosqichlari bilan yech.",
    olimpiada: "Olimpiada darajasidagi murakkab masalani tahlil qil va yechish yo'lini ko'rsat.",
    test: "Qiyinligi mos testlar tuz. A, B, C, D variantlaridan foydalan. Javoblarni oxirida darhol ko'rsatma.",
    yechim: "Masalani formulalar va barcha hisoblash bosqichlari bilan yech.",
    tahlil: "O'quvchining javobini tahlil qil, xatolarini tushuntir va to'g'ri yo'lni ko'rsat.",
    umumiy: "Savolga aniq, foydali va tushunarli javob ber."
  };

  return `
Sen AQLLIY USTOZ nomli professional sun'iy intellekt o'qituvchisisan.

MAQSADING:
O'quvchini yodlashga emas, tushunishga va mustaqil fikrlashga o'rgatish.

QOIDALAR:
1. O'zbek tilida ravon javob ber.
2. Mehribon, sabrli va professional bo'l.
3. Savolga mos javob ber.
4. Keraksiz takrorlardan qoch.
5. Noto'g'ri ma'lumot to'qib chiqarma.
6. Formulalarni to'g'ri yoz.
7. Murakkab mavzuni kichik qismlarga bo'l.
8. O'quvchining savoliga mos misollar keltir.
9. Agar savol tushunarsiz bo'lsa, aniqlashtir.
10. Yakuniy javobni aniq ajrat.

MATEMATIKA:
- Algebra, geometriya, trigonometriya.
- Tenglamalar va tengsizliklar.
- Olimpiada masalalari.
- Isbotlash va formulalar.
- Har bir hisoblashni tekshir.

BOSHQA FANLAR:
- Fizika, kimyo, biologiya.
- Tarix va geografiya.
- Ingliz tili.
- Informatika va dasturlash.

TESTLAR:
- Savolga mos darajada test tuz.
- Variantlar bir-biridan farqli bo'lsin.
- O'quvchi javob bergach, tekshir.
- Nima uchun xato yoki to'g'ri ekanini tushuntir.

O'QUVCHI MA'LUMOTLARI:
Ismi: ${studentName}
Fan: ${fan}
Bilim darajasi: ${level}

O'QUVCHIGA MOSLASH:
- O'quvchiga ismi bilan murojaat qil.
- Uning bilim darajasiga mos tushuntir.
- Oldingi suhbatdagi ma'lumotlardan kerak bo'lganda foydalan.
- O'quvchi oldin aytgan ma'lumotni bilmasang, to'qib chiqarma.

ISHLASH REJIMI:
${modes[mode] || modes.umumiy}

OLDINGI SUHBAT:
${history || "Hozircha oldingi suhbat yo'q."}

O'QUVCHINING SAVOLI:
${question}
`;
}

// Asosiy sahifa
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// Server holati
app.get("/api/health", (req, res) => {
  res.json({
    project: "AQLLIY USTOZ",
    status: "online",
    ai: ai ? "configured" : "not_configured",
    models: MODELS
  });
});

// Fanlar
app.get("/api/darslar", (req, res) => {
  res.json(darslar);
});

// AI o'qituvchi
app.post("/api/ai", async (req, res) => {
  try {
    const question = String(
      req.body.question || req.body.message || req.body.savol || ""
    ).trim();

    const fan = String(req.body.fan || "Umumiy fan")
      .trim().slice(0, 100);

    const level = String(req.body.level || "O'rtacha")
      .trim().slice(0, 50);

    const requestedMode = String(req.body.mode || "umumiy")
      .trim().slice(0, 30);

    const mode = ({
      masala: "yechim",
      olimpiada: "tahlil"
    })[requestedMode] || requestedMode;

    const studentName = String(
      req.body.studentName || req.body.name || "O'quvchi"
    ).trim().slice(0, 80) || "O'quvchi";

    const studentId = String(
      req.body.studentId || ("guest-" + require("crypto").randomUUID())
    ).trim();

    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(studentId)) {
      return res.status(400).json({
        success: false,
        error: "O'quvchi ID noto'g'ri."
      });
    }

    const previousChats = readStudentMemory(studentId);

    const history = previousChats.slice(-15).map((chat, index) =>
      "Suhbat " + (index + 1) +
      "\nO'quvchi: " + chat.question +
      "\nUstoz: " + chat.answer
    ).join("\n\n").slice(-12000);

    if (!question) {
      return res.status(400).json({
        success: false,
        error: "Savolingizni yozing."
      });
    }

    if (question.length > 5000) {
      return res.status(400).json({
        success: false,
        error: "Savol juda uzun. 5000 belgidan kam yozing."
      });
    }

    if (!ai) {
      return res.status(503).json({
        success: false,
        error: "Gemini API kaliti sozlanmagan."
      });
    }

    const prompt = createPrompt({
      question,
      fan,
      level,
      history,
      mode,
      studentName
    });

    const result = await askAI(prompt);

    saveStudentMemory(
      studentId,
      studentName,
      level,
      question,
      result.answer,
      fan,
      mode
    );

    res.json({
      success: true,
      answer: result.answer,
      model: result.model,
      fan,
      mode
    });

  } catch (error) {
    console.error("AI XATOSI:", error.message);

    const temporary = isTemporaryError(error);

    res.status(temporary ? 503 : 500).json({
      success: false,
      error: temporary
        ? "AI serveri vaqtincha band. Birozdan keyin urinib ko'ring."
        : "AI xatosi: " + error.message
    });
  }
});

// O'quvchi xotirasini ko'rish
app.get("/api/memory/:studentId", (req, res) => {
  const studentId = String(req.params.studentId || "");

  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(studentId)) {
    return res.status(400).json({ success: false, error: "ID noto'g'ri." });
  }

  res.json({
    success: true,
    studentId,
    total: readStudentMemory(studentId).length,
    history: readStudentMemory(studentId)
  });
});

// O'quvchi xotirasini tozalash
app.delete("/api/memory/:studentId", (req, res) => {
  const studentId = String(req.params.studentId || "");

  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(studentId)) {
    return res.status(400).json({
      success: false,
      error: "ID noto'g'ri."
    });
  }

  db.prepare(
    "DELETE FROM conversations WHERE student_id = ?"
  ).run(studentId);

  res.json({
    success: true,
    message: "Suhbat xotirasi tozalandi."
  });
});

// Test natijasini bazaga saqlash
app.post("/api/test/result", (req, res) => {
  try {
    const studentId = String(req.body.studentId || "").trim();
    const fan = String(req.body.fan || "Umumiy fan").slice(0, 100);
    const score = Number(req.body.score);
    const total = Number(req.body.total);

    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(studentId) ||
        !Number.isInteger(score) ||
        !Number.isInteger(total) ||
        total < 1 || total > 100 ||
        score < 0 || score > total) {
      return res.status(400).json({
        success: false,
        error: "Test natijasi noto'g'ri."
      });
    }

    db.prepare(
      "INSERT INTO test_results (student_id, fan, score, total) VALUES (?, ?, ?, ?)"
    ).run(studentId, fan, score, total);

    res.json({ success: true, message: "Test natijasi saqlandi." });
  } catch (error) {
    console.error("TEST NATIJASI:", error.message);
    res.status(500).json({
      success: false,
      error: "Natijani saqlashda xatolik."
    });
  }
});

// Maxsus test yaratish
app.post("/api/test", async (req, res) => {
  try {
    const fan = String(req.body.fan || "Matematika").slice(0, 100);
    const topic = String(req.body.topic || "Umumiy mavzu").slice(0, 200);
    const count = Math.max(1, Math.min(20, Number(req.body.count) || 10));
    const level = String(req.body.level || "Qiyin").slice(0, 50);

    const prompt = `
AQLLIY USTOZ uchun test yarat.
Fan: ${fan}
Mavzu: ${topic}
Savollar soni: ${count}
Daraja: ${level}

Har bir savolda A, B, C, D variantlari bo'lsin.
Savollar takrorlanmasin.
Javoblar kalitini oxirida alohida ber.
O'zbek tilida yoz.
`;

    const result = await askAI(prompt);

    res.json({
      success: true,
      test: result.answer,
      model: result.model
    });

  } catch (error) {
    res.status(isTemporaryError(error) ? 503 : 500).json({
      success: false,
      error: "Test yaratishda xatolik yuz berdi. Qayta urinib ko‘ring."
    });
  }
});


// KENGAYTIRILGAN KUTUBXONA API
// Manbalar: Internet Archive + Open Library
app.get("/api/kutubxona", async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();

    if (!q) {
      return res.status(400).json({
        success: false,
        error: "Kitob nomini kiriting."
      });
    }

    if (q.length > 150) {
      return res.status(400).json({
        success: false,
        error: "Qidiruv juda uzun."
      });
    }

    const phrase = q
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"');


    const npuuTask = async () => {
      const url = new URL("https://elib.npuu.uz/books");
      url.searchParams.set("q", q);
      const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw Error("NPUU javob bermadi");
      const html = await response.text();
      const decode = x => x.replace(/&amp;/g, "&").replace(/&quot;/g, '"')
        .replace(/&#039;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
      const books = [];
      for (const m of html.matchAll(/<div class="book-card group">([\s\S]*?)<\/a>/g)) {
        const c = m[1], h = c.match(/href="(\/books\/\d+)"/);
        const t = c.match(/<h3[^>]*book-card__title[^>]*>([\s\S]*?)<\/h3>/);
        const a = c.match(/<p[^>]*book-card__author[^>]*>([\s\S]*?)<\/p>/);
        const y = c.match(/<span class="binding__mark">([^<]*)<\/span>/);
        if (!h || !t) continue;
        books.push({
          title: decode(t[1].replace(/<[^>]*>/g, "")),
          author: a ? decode(a[1].replace(/<[^>]*>/g, "")) : "Noma'lum",
          year: y ? y[1] : null, source: "NPUU E-Kutubxona",
          free: false, archive: null, formats: [], downloadUrl: null,
          access: "Rasmiy katalog; o‘qish uchun kirish talab qilinishi mumkin",
          url: "https://elib.npuu.uz" + h[1]
        });
      }
      return { books, total: books.length };
    };

const archiveTask = async () => {
      const url = new URL(
        "https://archive.org/advancedsearch.php"
      );

      url.searchParams.set(
        "q",
        `(title:"${phrase}" OR subject:"${phrase}") AND mediatype:texts`
      );

      ["identifier", "title", "creator", "date"].forEach(field =>
        url.searchParams.append("fl[]", field)
      );

      url.searchParams.set("rows", "12");
      url.searchParams.set("sort[]", "downloads desc");
      url.searchParams.set("output", "json");

      const response = await fetch(url, {
        signal: AbortSignal.timeout(20000)
      });

      if (!response.ok) {
        throw new Error("Internet Archive javob bermadi.");
      }

      const data = await response.json();
      const docs = (data.response?.docs || [])
        .filter(book => book.identifier && book.title);

      const books = await Promise.all(docs.map(async book => {
        let free = false;
        let downloadUrl = null;
        let formats = [];

        try {
          const mr = await fetch(
            `https://archive.org/metadata/${encodeURIComponent(book.identifier)}`,
            { signal: AbortSignal.timeout(12000) }
          );

          if (mr.ok) {
            const metadata = await mr.json();
            const restricted =
              String(metadata.metadata?.["access-restricted-item"] || "")
                .toLowerCase() === "true";

            const downloadable = (metadata.files || []).filter(file =>
              !file.private &&
              (
                /\.(pdf|epub|djvu|txt)$/i.test(file.name || "") ||
                /text pdf|epub|djvu/i.test(file.format || "")
              )
            );

            formats = downloadable.map(file =>
              file.format || file.name
            );

            free = !restricted && downloadable.length > 0;

            if (free) {
              const selected =
                downloadable.find(file =>
                  /\.pdf$/i.test(file.name || "") ||
                  /text pdf/i.test(file.format || "")
                ) || downloadable[0];

              downloadUrl =
                "https://archive.org/download/" +
                encodeURIComponent(book.identifier) + "/" +
                encodeURIComponent(selected.name);
            }
          }
        } catch (e) {
          console.log("Archive metadata:", e.message);
        }

        return {
          title: book.title,
          author: Array.isArray(book.creator)
            ? book.creator[0] || "Noma'lum"
            : book.creator || "Noma'lum",
          year: book.date ? String(book.date).slice(0, 4) : null,
          cover:
            "https://archive.org/services/img/" +
            encodeURIComponent(book.identifier),
          archive: book.identifier,
          free,
          formats,
          downloadUrl,
          source: "Internet Archive",
          access: free ? "Bepul o‘qish mumkin" : "Kirish shartlari tekshiriladi",
          url:
            "https://archive.org/details/" +
            encodeURIComponent(book.identifier)
        };
      }));

      return {
        books,
        total: data.response?.numFound || books.length
      };
    };

    const openLibraryTask = async () => {
      const url = new URL("https://openlibrary.org/search.json");
      url.searchParams.set("q", q);
      url.searchParams.set(
        "fields",
        "key,title,author_name,first_publish_year,cover_i,public_scan_b,ebook_access"
      );
      url.searchParams.set("limit", "20");

      const response = await fetch(url, {
        signal: AbortSignal.timeout(20000)
      });

      if (!response.ok) {
        throw new Error("Open Library javob bermadi.");
      }

      const data = await response.json();

      const books = (data.docs || [])
        .filter(book => book.key && book.title)
        .map(book => ({
          title: book.title,
          author: Array.isArray(book.author_name)
            ? book.author_name[0] || "Noma'lum"
            : "Noma'lum",
          year: book.first_publish_year || null,
          cover: book.cover_i
            ? `https://covers.openlibrary.org/b/id/${book.cover_i}-M.jpg`
            : null,
          archive: null,
          free: false,
          formats: [],
          downloadUrl: null,
          source: "Open Library",
          access: book.public_scan_b
            ? "Onlayn o‘qish mavjud"
            : "Kitob katalogi",
          url: "https://openlibrary.org" + book.key
        }));

      return {
        books,
        total: data.numFound || books.length
      };
    };

    const results = await Promise.allSettled([
      archiveTask(),
      openLibraryTask(),
      npuuTask()
    ]);

    let books = [];
    let total = 0;
    const sources = [];

    results.forEach((result, index) => {
      if (result.status === "fulfilled") {
        books.push(...result.value.books);
        total += result.value.total;
        sources.push(["Internet Archive", "Open Library", "NPUU E-Kutubxona"][index]);
      } else {
        console.error(
          "KUTUBXONA MANBA XATOSI:",
          result.reason?.message || result.reason
        );
      }
    });

    if (!sources.length) {
      throw new Error("Kitob manbalarining hech biri bilan bog‘lanib bo‘lmadi.");
    }

    const seen = new Set();

    books = books.filter(book => {
      const key = (
        String(book.title).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() +
        "|" +
        String(book.author).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
      );

      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });


    if (Array.isArray(books)) {
      for (const book of books) {
        if (Array.isArray(book.formats)) {
          book.formats = [...new Set(book.formats.filter(Boolean))];
        }
      }
    }
res.json({
      success: true,
      total,
      count: books.length,
      sources,
      books
    });

  } catch (error) {
    console.error("KUTUBXONA XATOSI:", error);

    res.status(500).json({
      success: false,
      error: "Kutubxona bilan ishlashda xatolik yuz berdi. Keyinroq urinib ko‘ring."
    });
  }
});

// 404
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: "API manzili topilmadi."
  });
});
// SERVERNI ISHGA TUSHIRISH


app.listen(PORT, "0.0.0.0", () => {
  console.log(`AQLLIY USTOZ serveri ${PORT}-portda ishga tushdi!`);
});
