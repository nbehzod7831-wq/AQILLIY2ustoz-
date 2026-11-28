const fs = require("fs");
let s = fs.readFileSync("server.js", "utf8");

const pos = s.indexOf("const archiveTask");
if (pos < 0) throw Error("archiveTask topilmadi");
if (s.includes("const npuuTask")) throw Error("NPUU allaqachon bor");

const code = `
    const npuuTask = async () => {
      const url = new URL("https://elib.npuu.uz/books");
      url.searchParams.set("q", q);
      const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw Error("NPUU javob bermadi");
      const html = await response.text();
      const decode = x => x.replace(/&amp;/g, "&").replace(/&quot;/g, '"')
        .replace(/&#039;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
      const books = [];
      for (const m of html.matchAll(/<div class="book-card group">([\\s\\S]*?)<\\/a>/g)) {
        const c = m[1], h = c.match(/href="(\\/books\\/\\d+)"/);
        const t = c.match(/<h3[^>]*book-card__title[^>]*>([\\s\\S]*?)<\\/h3>/);
        const a = c.match(/<p[^>]*book-card__author[^>]*>([\\s\\S]*?)<\\/p>/);
        const y = c.match(/<span class="binding__mark">([^<]*)<\\/span>/);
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

`;
s = s.slice(0, pos) + code + s.slice(pos);

const tasks = "openLibraryTask()";
if (!s.includes(tasks)) throw Error("openLibraryTask topilmadi");
s = s.replace(tasks, tasks + ",\\n      npuuTask()");

const source = 'sources.push(index === 0 ? "Internet Archive" : "Open Library");';
if (!s.includes(source)) throw Error("sources qatori topilmadi");
s = s.replace(source, 'sources.push(["Internet Archive", "Open Library", "NPUU E-Kutubxona"][index]);');

fs.writeFileSync("server.js", s);
console.log("NPUU manbasi qo‘shildi.");
