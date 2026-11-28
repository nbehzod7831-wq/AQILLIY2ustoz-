require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const { GoogleGenAI } = require("@google/genai");

const app = express();
app.use(cors());
app.use(express.json({limit:"30kb"}));

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({apiKey:process.env.GEMINI_API_KEY})
  : null;

app.get("/", (req,res) => res.sendFile(path.join(__dirname,"index.html")));

app.get("/api/health",(req,res)=>{
 res.json({project:"AQLLIY USTOZ",status:"online"});
});

app.get("/api/darslar",(req,res)=>{
 res.json([
  {fan:"Matematika",icon:"📐",mavzu:"Algebra va geometriya"},
  {fan:"Fizika",icon:"⚛️",mavzu:"Mexanika va elektr"},
  {fan:"Kimyo",icon:"🧪",mavzu:"Atom va molekulalar"},
  {fan:"Biologiya",icon:"🧬",mavzu:"Hujayra va organizmlar"},
  {fan:"Tarix",icon:"📜",mavzu:"Jahon tarixi"},
  {fan:"Ingliz tili",icon:"🇬🇧",mavzu:"Grammatika va lug'at"},
  {fan:"Geografiya",icon:"🌍",mavzu:"Dunyo geografiyasi"},
  {fan:"Informatika",icon:"💻",mavzu:"Dasturlash asoslari"}
 ]);
});

app.post("/api/ai",async(req,res)=>{
 try{
  const question=String(req.body.question||"").trim();
  if(!question) return res.status(400).json({error:"Savolingizni yozing."});
  if(question.length>5000) return res.status(400).json({error:"Savol juda uzun."});
  if(!ai) return res.status(503).json({error:"Gemini API kaliti sozlanmagan. .env faylini tekshiring."});

  const prompt=`
Sen AQLLIY USTOZ nomli professional, mehribon va sabrli o'qituvchisan.
O'quvchiga o'zbek tilida javob ber.
Murakkab masalalarni bosqichma-bosqich tushuntir.
Matematik hisoblarda formulalar va tekshiruvlardan foydalan.
Noto'g'ri ma'lumotni to'qib chiqarma.
Savol: ${question}`;

  const result=await ai.models.generateContent({
   model:process.env.GEMINI_MODEL||"gemini-2.5-flash",
   contents:prompt
  });

  res.json({answer:result.text||"Javob olinmadi."});
 }catch(e){
  console.error("AI:",e.message);
  res.status(500).json({error:"AI bilan aloqa xatosi: "+e.message});
 }
});

app.get("/api/kutubxona",async(req,res)=>{
 try{
  const q=String(req.query.q||"").trim();
  if(!q) return res.status(400).json({error:"Kitob nomini kiriting."});
  if(q.length>150) return res.status(400).json({error:"Qidiruv juda uzun."});

  const url=new URL("https://openlibrary.org/search.json");
  url.searchParams.set("q",q);
  url.searchParams.set("limit","20");
  url.searchParams.set("fields","key,title,author_name,first_publish_year,cover_i,ia,public_scan_b");

  const response=await fetch(url);
  if(!response.ok) throw new Error("Kitoblar bazasi javob bermadi.");

  const data=await response.json();
  const books=(data.docs||[]).map(b=>({
   title:b.title||"Noma'lum kitob",
   author:b.author_name?.[0]||"Muallif noma'lum",
   year:b.first_publish_year||"",
   cover:b.cover_i?`https://covers.openlibrary.org/b/id/${b.cover_i}-M.jpg`:null,
   free:b.public_scan_b===true,
   url:b.key?`https://openlibrary.org${b.key}`:"https://openlibrary.org",
   archive:b.ia?.[0]||null
  }));
  res.json({books});
 }catch(e){
  console.error("Kutubxona:",e.message);
  res.status(500).json({error:"Kutubxonaga ulanishda xatolik."});
 }
});

const PORT=process.env.PORT||3001;
app.listen(PORT,"0.0.0.0",()=>{
 console.log("✦ AQLLIY USTOZ ishga tushdi!");
 console.log("http://127.0.0.1:"+PORT);
});
