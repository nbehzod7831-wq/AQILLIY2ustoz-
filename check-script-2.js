
const $=id=>document.getElementById(id);

// ===== TUNGI / KUNDUZGI REJIM =====
function applyTheme(theme){
 if(theme !== "light" && theme !== "dark") theme = "dark";
 document.documentElement.dataset.theme = theme;
 localStorage.setItem("aq_theme", theme);

 const btn = $("themeToggle");
 if(btn){
  btn.textContent = theme === "dark" ? "☀️" : "🌙";
  btn.setAttribute("aria-label",
   theme === "dark" ? "Kunduzgi rejimga o'tish" : "Tungi rejimga o'tish"
  );
 }
 const meta = document.querySelector('meta[name="theme-color"]');
 if(meta) meta.content = theme === "dark" ? "#080f20" : "#f3f6fc";
}

function toggleTheme(){
 const current = document.documentElement.dataset.theme || "dark";
 applyTheme(current === "dark" ? "light" : "dark");
}

applyTheme(localStorage.getItem("aq_theme") || "dark");



function getStored(key,fallback){
 try{
  const v=localStorage.getItem(key);
  return v===null?fallback:JSON.parse(v);
 }catch(e){return fallback}
}

let profile=getStored("aq_profile",{
 name:"Jonibek",studentId:"jonibek1",points:0,tests:0
});

if(!profile.studentId){
 profile.studentId="student_"+Date.now();
}

let chatHistory=getStored("aq_chat_"+profile.studentId,[]);

function save(){
 localStorage.setItem("aq_profile",JSON.stringify(profile));
 updateProfile();
}

function updateProfile(){
 $("points").textContent=profile.points||0;
 $("tests").textContent=profile.tests||0;
 $("homePoints").textContent=profile.points||0;
 $("homeTests").textContent=profile.tests||0;
 $("studentName").value=profile.name||"";
 $("studentIdView").textContent=profile.studentId;

 const levels=["Boshlovchi","Izlanuvchi","Bilimdon","Ustoz","Mutaxassis"];
 const n=Math.min(4,Math.floor((profile.points||0)/50));
 $("levelText").textContent=levels[n];
 $("homeLevel").textContent=levels[n];
 $("levelBar").style.width=((profile.points||0)%50)*2+"%";
}

function showPage(id){
 const target = $(id);
 if(!target || !target.classList.contains("page")){
  console.error("Sahifa topilmadi:", id);
  toast("Sahifa topilmadi: " + id);
  return;
 }
 document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));
 target.classList.add("active");
 document.querySelectorAll(".nav button").forEach(b=>{
  b.classList.toggle("active",b.dataset.page===id);
 });
 window.scrollTo(0,0);
 if(id==="lessons") loadLessons();
 if(id==="ai") setTimeout(()=>$("question").focus(),100);
}

function toast(t){
 $("toast").textContent=t;
 $("toast").style.display="block";
 setTimeout(()=>$("toast").style.display="none",2500);
}

function saveName(){
 const name=$("studentName").value.trim();
 if(!name){toast("Ismingizni kiriting!");return}
 profile.name=name;
 save();
 toast("Profil saqlandi!");
}

async function shareApp(){
 const data={
  title:"AQLLIY USTOZ",
  text:"AI ustoz, darslar va elektron kutubxona. Keling, birga o‘rganamiz!",
  url:location.href
 };
 try{
  if(navigator.share)await navigator.share(data);
  else{
   await navigator.clipboard.writeText(location.href);
   toast("Havola nusxalandi!");
  }
 }catch(e){}
}

/* CHAT TARIXI */
function addMessage(text,who,saveIt=true){
 const el=document.createElement("div");
 el.className="msg "+who;

 const title=document.createElement("div");
 title.className="who";
 title.textContent=who==="user"?"SIZ":"✦ AQLLIY USTOZ";

 const content=document.createElement("div");
 content.textContent=text;

 el.append(title,content);
 $("chat").append(el);
 $("chat").scrollTop=$("chat").scrollHeight;

 if(saveIt){
  chatHistory.push({text,who});
  if(chatHistory.length>80)chatHistory=chatHistory.slice(-80);
  localStorage.setItem("aq_chat_"+profile.studentId,JSON.stringify(chatHistory));
 }
}

function restoreChat(){
 if(!chatHistory.length)return;
 $("chat").replaceChildren();
 chatHistory.forEach(m=>addMessage(m.text,m.who,false));
}

function clearChat(){
 if(!confirm("Suhbat tarixini tozalaysizmi?"))return;
 chatHistory=[];
 localStorage.removeItem("aq_chat_"+profile.studentId);
 $("chat").replaceChildren();
 addMessage("Yangi suhbat boshlandi! Qaysi mavzuni o‘rganamiz?","bot",false);
}

$("chatForm").addEventListener("submit",async e=>{
 e.preventDefault();

 const q=$("question").value.trim();
 if(!q)return;

 if(!profile.name){
  toast("Avval profilingizga ismingizni kiriting.");
  showPage("profile");
  return;
 }

 addMessage(q,"user");
 $("question").value="";

 const btn=$("sendBtn");
 btn.disabled=true;
 btn.textContent="...";

 try{
  const payload={
   studentId:profile.studentId,
   studentName:profile.name,
   fan:$("fan").value,
   mode:$("mode").value,
   level:$("level").value,
   question:"Mening ismim "+profile.name+". "+q
  };

  const r=await fetch("/api/ai",{
   method:"POST",
   headers:{"Content-Type":"application/json"},
   body:JSON.stringify(payload)
  });

  const d=await r.json();

  if(!r.ok||d.success===false){
   throw new Error(d.error||"AI javob bera olmadi.");
  }

  addMessage(d.answer||"Javob topilmadi.","bot");

 }catch(err){
  addMessage("Xatolik: "+err.message,"bot");
 }finally{
  btn.disabled=false;
  btn.textContent="➤";
 }
});

/* KUTUBXONA */
async function searchBooks(q){
 $("bookStatus").textContent="Kitoblar qidirilmoqda...";
 $("bookResults").replaceChildren();

 try{
  const r=await fetch("/api/kutubxona?q="+encodeURIComponent(q));
  const d=await r.json();

  if(!r.ok)throw new Error(d.error||"Qidiruv xatosi");
  if(!Array.isArray(d.books)||!d.books.length){
   $("bookStatus").textContent="Kitob topilmadi.";
   return;
  }

  $("bookStatus").textContent="Topilgan kitoblar: "+d.books.length;

  d.books.forEach(b=>{
   const card=document.createElement("div");
   card.className="book";

   const img=document.createElement("img");
   img.alt="Kitob muqovasi";
   img.loading="lazy";
   img.src=b.cover||"https://placehold.co/150x200/243653/ffffff?text=Kitob";

   const title=document.createElement("h3");
   title.textContent=b.title||"Nomsiz kitob";

   const author=document.createElement("p");
   author.textContent=b.author||"Muallif noma'lum";

   const year=document.createElement("p");
   year.textContent=b.year||"";

   const btn=document.createElement("button");
   btn.className="btn";
   btn.textContent=b.free&&b.archive?"📖 O‘qish":"ℹ️ Kitob sahifasi";

   btn.onclick=()=>{
    const url=b.free&&b.archive
     ?"https://archive.org/details/"+encodeURIComponent(b.archive)
     :b.url;

    if(url){
     try{
      const u=new URL(url);
      if(u.protocol==="https:"||u.protocol==="http:"){
       window.open(u.href,"_blank","noopener");
      }
     }catch(e){}
    }
   };

   card.append(img,title,author,year,btn);
   $("bookResults").append(card);
  });

 }catch(e){
  $("bookStatus").textContent="Xatolik: "+e.message;
 }
}

$("bookForm").addEventListener("submit",e=>{
 e.preventDefault();
 searchBooks($("bookQuery").value.trim());
});

function quickSearch(q){
 $("bookQuery").value=q;
 searchBooks(q);
}

/* DARSLAR */

function loadLessons(){
 const data = [
  {fan:"Matematika",icon:"📐",mavzu:"Algebra va geometriya"},
  {fan:"Fizika",icon:"⚛️",mavzu:"Mexanika va elektr"},
  {fan:"Kimyo",icon:"🧪",mavzu:"Atom va molekulalar"},
  {fan:"Biologiya",icon:"🧬",mavzu:"Hujayra va organizmlar"},
  {fan:"Tarix",icon:"📜",mavzu:"Jahon tarixi"},
  {fan:"Ingliz tili",icon:"🇬🇧",mavzu:"Grammatika va lug'at"},
  {fan:"Geografiya",icon:"🌍",mavzu:"Dunyo geografiyasi"},
  {fan:"Informatika",icon:"💻",mavzu:"Dasturlash asoslari"}
 ];

 const area=$("lessonList");
 area.replaceChildren();

 data.forEach(x=>{
  const b=document.createElement("button");
  b.className="tile";
  const icon=document.createElement("span");
  icon.textContent=x.icon;
  const name=document.createElement("strong");
  name.textContent=x.fan;
  const desc=document.createElement("p");
  desc.className="muted";
  desc.textContent=x.mavzu;
  b.append(icon,name,desc);
  b.onclick=()=>openSubjectLesson(x);
  area.append(b);
 });
}



/* FANLAR VA VIDEO DARSLAR */
let selectedLesson = null;

const lessonTopics = {
 "Matematika":["Arifmetika","Algebra","Geometriya","Tenglamalar","Funksiyalar","Trigonometriya","Olimpiada masalalari"],
 "Fizika":["Mexanika","Kinematika","Dinamika","Elektr toki","Optika","Issiqlik hodisalari"],
 "Kimyo":["Atom va molekulalar","Kimyoviy reaksiyalar","Davriy jadval","Kislotalar va asoslar"],
 "Biologiya":["Hujayra","Odam anatomiyasi","Genetika","O‘simliklar","Hayvonot olami"],
 "Tarix":["Qadimgi dunyo","O‘rta asrlar","O‘zbekiston tarixi","Jahon tarixi"],
 "Ingliz tili":["Alifbo va talaffuz","Grammatika","Zamonlar","Lug‘at","Speaking"],
 "Geografiya":["Materiklar","Okeanlar","Iqlim","Xaritalar","Tabiiy resurslar"],
 "Informatika":["Kompyuter asoslari","Algoritmlar","HTML va CSS","JavaScript","Dasturlash"]
};

function openSubjectLesson(subject){
 selectedLesson = subject;
 $("lessonTitle").textContent=(subject.icon||"📚")+" "+subject.fan;
 $("lessonDescription").textContent=subject.mavzu||"Fan mavzularini o‘rganing.";
 $("videoUrl").value="";
 $("videoPlayer").replaceChildren();

 const area=$("topicList");
 area.replaceChildren();

 const topics=lessonTopics[subject.fan]||[subject.mavzu||subject.fan+" asoslari"];

 topics.forEach(topic=>{
  const b=document.createElement("button");
  b.className="tile";
  b.innerHTML="<span>📘</span>";
  const name=document.createElement("strong");
  name.textContent=topic;
  b.append(name);
  b.onclick=()=>selectLessonTopic(topic);
  area.append(b);
 });

 showPage("lessonDetail");
}

let selectedTopic = null;


const mathLessons = {
 "Arifmetika": `
  <h3>Arifmetika asoslari</h3>
  <p>Arifmetika — sonlar ustida amallar bajarishni o‘rganuvchi matematika bo‘limi.</p>
  <h3>Asosiy amallar</h3>
  <p>➕ Qo‘shish: 15 + 8 = 23</p>
  <p>➖ Ayirish: 20 - 7 = 13</p>
  <p>✖️ Ko‘paytirish: 6 × 7 = 42</p>
  <p>➗ Bo‘lish: 48 ÷ 6 = 8</p>
  <h3>Mustaqil ishlang</h3>
  <p>1) 125 + 275 = ?</p>
  <p>2) 15 × 12 = ?</p>
  <p>3) 144 ÷ 12 = ?</p>
 `,
 "Algebra": `
  <h3>Algebra nima?</h3>
  <p>Algebra — sonlar, harflar va noma’lum miqdorlar bilan ishlaydigan matematika bo‘limi.</p>
  <h3>Asosiy tushuncha</h3>
  <p>x — noma’lum son.</p>
  <p>Masalan: x + 5 = 12</p>
  <p>x = 12 - 5</p>
  <p><b>Javob: x = 7</b></p>
  <h3>Formulalar</h3>
  <p>(a + b)² = a² + 2ab + b²</p>
  <p>(a - b)² = a² - 2ab + b²</p>
  <p>a² - b² = (a-b)(a+b)</p>
  <h3>Mustaqil ishlang</h3>
  <p>1) x + 9 = 20</p>
  <p>2) 3x = 27</p>
  <p>3) 2x + 6 = 18</p>
 `,
 "Geometriya": `
  <h3>Geometriya</h3>
  <p>Geometriya — shakllar, ularning tomonlari, burchaklari, yuzi va hajmini o‘rganuvchi fan.</p>
  <h3>Asosiy formulalar</h3>
  <p>To‘g‘ri to‘rtburchak: S = a × b</p>
  <p>Uchburchak: S = (a × h) / 2</p>
  <p>Doira: S = πr²</p>
  <p>Aylana uzunligi: L = 2πr</p>
  <h3>Misol</h3>
  <p>Tomonlari 5 sm va 8 sm bo‘lgan to‘g‘ri to‘rtburchak yuzi:</p>
  <p>S = 5 × 8 = <b>40 sm²</b></p>
  <h3>Mustaqil ishlang</h3>
  <p>Tomonlari 6 sm va 9 sm bo‘lgan to‘g‘ri to‘rtburchak yuzini toping.</p>
 `,
 "Tenglamalar": `
  <h3>Tenglamalar</h3>
  <p>Tenglama — noma’lum son qatnashgan tenglik.</p>
  <h3>Misol</h3>
  <p>2x + 4 = 14</p>
  <p>2x = 14 - 4</p>
  <p>2x = 10</p>
  <p><b>x = 5</b></p>
  <h3>Mustaqil ishlang</h3>
  <p>1) x + 12 = 30</p>
  <p>2) 4x = 36</p>
  <p>3) 3x - 5 = 16</p>
 `,
 "Funksiyalar": `
  <h3>Funksiya</h3>
  <p>Funksiya — bir o‘zgaruvchining qiymatiga ikkinchi o‘zgaruvchining mos kelishini ifodalaydi.</p>
  <h3>Misol</h3>
  <p>y = 2x + 1</p>
  <p>Agar x = 3 bo‘lsa:</p>
  <p>y = 2 × 3 + 1 = <b>7</b></p>
  <h3>Mustaqil ishlang</h3>
  <p>y = 3x + 2 bo‘lsa, x = 4 da y ni toping.</p>
 `,
 "Trigonometriya": `
  <h3>Trigonometriya</h3>
  <p>Trigonometriya burchaklar va uchburchak tomonlari orasidagi bog‘lanishlarni o‘rganadi.</p>
  <h3>Asosiy formulalar</h3>
  <p>sin α = qarshi katet / gipotenuza</p>
  <p>cos α = yondosh katet / gipotenuza</p>
  <p>tg α = qarshi katet / yondosh katet</p>
  <p>sin² α + cos² α = 1</p>
  <h3>Mustaqil ishlang</h3>
  <p>sin 30° va cos 60° qiymatlarini eslang.</p>
 `,
 "Olimpiada masalalari": `
  <h3>Olimpiada matematikasi</h3>
  <p>Olimpiada masalalarida mantiqiy fikrlash, qonuniyat va bir nechta usuldan foydalanish muhim.</p>
  <h3>Masala</h3>
  <p>1 + 2 + 3 + ... + 100 yig‘indisini toping.</p>
  <p>Formula: S = n(n+1)/2</p>
  <p>S = 100 × 101 / 2 = <b>5050</b></p>
  <h3>Mustaqil ishlang</h3>
  <p>1 dan 50 gacha bo‘lgan natural sonlar yig‘indisini toping.</p>
 `
};

function selectLessonTopic(topic){
 selectedTopic = topic;
 $("videoTopicTitle").textContent = selectedLesson.fan+" — "+topic;
 $("videoPlayer").replaceChildren();
 renderSavedVideos();

 const lesson = $("topicLesson");
 const body = $("topicLessonBody");
 const title = $("topicLessonTitle");

 title.textContent = "📖 "+topic;

 if(selectedLesson.fan === "Matematika"){
  body.innerHTML = mathLessons[topic] ||
   "<p>Bu mavzu uchun dars tayyorlanmoqda.</p>";
 }else{
  body.innerHTML = "<h3>"+topic+"</h3><p>Bu mavzu bo‘yicha dars materiallari tayyorlanmoqda. Hozircha video darslardan foydalanishingiz mumkin.</p>";
 }

 lesson.style.display = "block";
 lesson.scrollIntoView({behavior:"smooth",block:"start"});
}

function getLessonVideos(){
 try{
  return JSON.parse(localStorage.getItem("aq_lesson_videos")||"{}");
 }catch(e){return {};}
}

function renderSavedVideos(){
 const area=$("savedVideoList");
 area.replaceChildren();

 if(!selectedLesson || !selectedTopic){
  area.textContent="Videolarni ko‘rish uchun mavzuni tanlang.";
  return;
 }

 const key=selectedLesson.fan+"::"+selectedTopic;
 const videos=getLessonVideos()[key]||[];

 if(!videos.length){
  const msg=document.createElement("p");
  msg.className="muted";
  msg.textContent="Bu mavzuga hali video qo‘shilmagan.";
  area.append(msg);
  return;
 }

 videos.forEach((video,index)=>{
  const item=document.createElement("div");
  item.className="tile";
  item.style.marginBottom="8px";

  const title=document.createElement("strong");
  title.textContent="▶ "+video.title;

  const play=document.createElement("button");
  play.className="btn full";
  play.textContent="Videoni ko‘rish";
  play.onclick=()=>playVideoUrl(video.url);

  const remove=document.createElement("button");
  remove.className="btn secondary full";
  remove.style.marginTop="6px";
  remove.textContent="🗑 O‘chirish";
  remove.onclick=()=>{
   const data=getLessonVideos();
   data[key].splice(index,1);
   localStorage.setItem("aq_lesson_videos",JSON.stringify(data));
   renderSavedVideos();
  };

  item.append(title,play,remove);
  area.append(item);
 });
}

function addLessonVideo(){
 if(!selectedLesson || !selectedTopic){
  toast("Avval mavzuni tanlang!");
  return;
 }

 const title=$("videoTitle").value.trim();
 const url=$("videoUrl").value.trim();

 if(!title){
  toast("Video nomini kiriting!");
  return;
 }

 if(!getYouTubeId(url)){
  toast("YouTube havolasi noto‘g‘ri!");
  return;
 }

 const key=selectedLesson.fan+"::"+selectedTopic;
 const data=getLessonVideos();
 if(!data[key]) data[key]=[];

 data[key].push({title,url});
 localStorage.setItem("aq_lesson_videos",JSON.stringify(data));

 $("videoTitle").value="";
 $("videoUrl").value="";
 toast("Video saqlandi!");
 renderSavedVideos();
}

function searchLessonVideo(){
 if(!selectedLesson || !selectedTopic){
  toast("Avval mavzuni tanlang!");
  return;
 }
 const query=selectedLesson.fan+" "+selectedTopic+" video dars o'zbek tilida";
 const url="https://www.youtube.com/results?search_query="+encodeURIComponent(query);
 window.open(url,"_blank","noopener");
}

function getYouTubeId(raw){
 try{
  const url=new URL(raw);
  let id="";
  if(url.hostname==="youtu.be"){
   id=url.pathname.split("/").filter(Boolean)[0]||"";
  }else if(url.hostname==="www.youtube.com" || url.hostname==="youtube.com" || url.hostname==="m.youtube.com"){
   if(url.pathname==="/watch") id=url.searchParams.get("v")||"";
   else if(/^\/(embed|shorts)\//.test(url.pathname)){
    id=url.pathname.split("/")[2]||"";
   }
  }
  return /^[a-zA-Z0-9_-]{11}$/.test(id)?id:"";
 }catch(e){return "";}
}

function playVideoUrl(raw){
 const id=getYouTubeId(raw);
 if(!id){
  toast("Video havolasi noto‘g‘ri!");
  return;
 }

 const frame=document.createElement("iframe");
 frame.src="https://www.youtube-nocookie.com/embed/"+id;
 frame.title="AQLLIY USTOZ video darsi";
 frame.width="100%";
 frame.height="230";
 frame.allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
 frame.allowFullscreen=true;
 frame.style.border="0";
 frame.style.borderRadius="14px";

 const player=$("videoPlayer");
 player.replaceChildren(frame);
 player.scrollIntoView({behavior:"smooth",block:"center"});
}

function askAILesson(){
 if(!selectedLesson)return;
 $("fan").value=selectedLesson.fan;
 $("question").value=selectedLesson.fan+" fanidan "+selectedLesson.mavzu+" mavzusini menga bosqichma-bosqich o‘rgat.";
 showPage("ai");
}

/* TESTLAR */
const questions=[
 ["5 × 8 nechaga teng?",["35","40","45","48"],1],
 ["Uchburchak burchaklari yig‘indisi?",["90°","180°","270°","360°"],1],
 ["144 ning kvadrat ildizi?",["10","11","12","14"],2],
 ["2x + 6 = 14. x nechaga teng?",["2","3","4","5"],2],
 ["Kvadratning tomoni 5 sm bo‘lsa, yuzi?",["10","20","25","30"],2]
];

let qi=0,score=0;

function startQuiz(){
 qi=0;
 score=0;
 renderQuestion();
}

function renderQuestion(){
 const area=$("quizArea");
 area.replaceChildren();

 if(qi>=questions.length){
  profile.points=(profile.points||0)+score*10;
  profile.tests=(profile.tests||0)+1;
  save();

  const h=document.createElement("h3");
  h.textContent="🎉 Test yakunlandi!";

  const p=document.createElement("p");
  p.textContent="Natijangiz: "+score+"/"+questions.length;

  const btn=document.createElement("button");
  btn.className="btn full";
  btn.textContent="Qayta ishlash";
  btn.onclick=startQuiz;

  area.append(h,p,btn);
  return;
 }

 const q=questions[qi];

 const progress=document.createElement("p");
 progress.className="muted";
 progress.textContent="Savol "+(qi+1)+"/"+questions.length;

 const h=document.createElement("h3");
 h.textContent=q[0];

 area.append(progress,h);

 q[1].forEach((a,i)=>{
  const b=document.createElement("button");
  b.className="option";
  b.textContent=(i+1)+". "+a;

  b.onclick=()=>{
   if(b.disabled)return;

   area.querySelectorAll(".option").forEach(x=>x.disabled=true);

   if(i===q[2]){
    score++;
    b.textContent+=" ✓ To‘g‘ri!";
    b.style.borderColor="#48d6a0";
   }else{
    b.textContent+=" ✗ Noto‘g‘ri";
    b.style.borderColor="#ef7777";

    const correct=document.createElement("p");
    correct.className="muted";
    correct.textContent="To‘g‘ri javob: "+q[1][q[2]];
    area.append(correct);
   }

   const next=document.createElement("button");
   next.className="btn full";
   next.style.marginTop="12px";
   next.textContent=qi===questions.length-1?"Natijani ko‘rish":"Keyingi savol";
   next.onclick=()=>{
    qi++;
    renderQuestion();
   };
   area.append(next);
  };

  area.append(b);
 });
}

/* ISHGA TUSHIRISH */
updateProfile();
restoreChat();
