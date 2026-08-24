// bbb.js
// مضاف: تسجيل دخول/تسجيل مستخدمين وحفظ بيانات per-user في localStorage
// يستخدم hashing لكلمات المرور (SHA-256) عبر Web Crypto API

// ------- default template data per user -------
const templateData = {
  profile: { name: "طالب", parent: "ولى الأمر", grade: "1" },
  attendance: { attended: 0, absent: 0 },
  selfstudy: {
    modules: [
      { id: 1, title: "مقدمة", progress: 100, lessonsCompleted: 5, lessonsTotal: 5 },
      { id: 2, title: "الدرس الثاني", progress: 70, lessonsCompleted: 7, lessonsTotal: 10 },
      { id: 3, title: "وحدة الرياضيات", progress: 0, lessonsCompleted: 0, lessonsTotal: 8 }
    ]
  },
  lectures: {
    home: [
      { id: "h1", title: "شرح قواعد اللغة", date: "2026-08-20" },
      { id: "h2", title: "مراجعة العلوم", date: "2026-08-18" }
    ],
    school: [
      { id: "s1", title: "تجارب مختبرية", date: "2026-08-19" }
    ],
    ratings: {}
  },
  messages: []
};

// ------- 전체 state structure -------
const STORAGE_KEY = "school_data_v2";
let state = {
  users: [],            // [{id, username, passwordHash, role, linkedToEmail?}]
  userData: {},         // userId -> data (profile, attendance, ...)
  currentUserId: null
};

// i18n (كما قبل) — حدثت brand و appTitle ليظهر "EduBridge"
const i18n = {
  ar: { /* same as before */ 
    appTitle: "EduBridge",
    brand: "EduBridge",
    navDashboard: "الرئيسية", navLectures: "المحاضرات",
    navSelfStudy: "التعلم الذاتي", navMessages: "التواصل", navProfile: "الملف الشخصي",
    viewTitleDashboard: "الرئيسية",
    attendanceTitle: "الحضور والغياب", attended: "حضر", absent: "غاب",
    selfStudyTitle: "التعلم الذاتي", selfStudyPercent: "النسبة المكتملة", recentLectures: "المحاضرات الأخيرة",
    lecturesHome: "محاضرات (من البيت)", lecturesSchool: "محاضرات (في المدرسة)",
    selfStudyModules: "وحدات التعلم الذاتي", contactTeachers: "التواصل مع المعلمين",
    messagePlaceholder: "اكتب رسالة للمعلم...", sendMessage: "ارسل",
    profileTitle: "الملف الشخصي", studentName: "اسم الطالب", parentName: "اسم ولى الأمر",
    gradeLabel: "الصف", saveProfile: "حفظ", rateLecture: "تقييم المحاضرة",
    saveRating: "حفظ التقييم", cancel: "الغاء", loginTitle: "تسجيل الدخول", registerTitle: "تسجيل حساب"
  },
  en: { /* english */
    appTitle: "EduBridge",
    brand: "EduBridge",
    navDashboard: "Dashboard", navLectures: "Lectures",
    navSelfStudy: "Self-Study", navMessages: "Messages", navProfile: "Profile",
    viewTitleDashboard: "Dashboard", attendanceTitle: "Attendance", attended: "Attended", absent: "Absent",
    selfStudyTitle: "Self Study", selfStudyPercent: "Completion", recentLectures: "Recent Lectures",
    lecturesHome: "Lectures (Home)", lecturesSchool: "Lectures (School)", selfStudyModules: "Self-Study Modules",
    contactTeachers: "Contact Teachers", messagePlaceholder: "Write a message to a teacher...", sendMessage: "Send",
    profileTitle: "Profile", studentName: "Student name", parentName: "Parent name",
    gradeLabel: "Grade", saveProfile: "Save", rateLecture: "Rate Lecture",
    saveRating: "Save Rating", cancel: "Cancel", loginTitle: "Login", registerTitle: "Register"
  }
};

let currentLang = localStorage.getItem("lang") || "ar";

// ------- storage helpers -------
function loadState(){
  const raw = localStorage.getItem(STORAGE_KEY);
  if(raw){
    try {
      const parsed = JSON.parse(raw);
      // Migration: if old format (school_data_v1) exists, try to migrate
      if(parsed && (parsed.users || parsed.userData)) {
        state = parsed;
      } else {
        // no users — keep parsed if it looks like legacy (profile at root)
        if(parsed && parsed.profile){
          // migrate single-user into new structure
          const uid = "u_" + Date.now();
          state.users = [{ id: uid, username: "local", passwordHash: "", role: "student" }];
          state.userData[uid] = parsed;
          state.currentUserId = uid;
        } else {
          state = parsed || state;
        }
      }
    } catch(e){
      console.error("loadState parse error", e);
    }
  } else {
    // initialize empty
    saveState();
  }
}
function saveState(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }

// simple uid
function genId(prefix="u"){
  return prefix + "_" + Date.now() + "_" + Math.floor(Math.random()*1000);
}

// ------- password hashing (SHA-256) -------
async function hashPassword(password){
  const enc = new TextEncoder();
  const data = enc.encode(password);
  const hashBuf = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuf));
  return hashArray.map(b => b.toString(16).padStart(2,'0')).join('');
}

// ------- i18n apply -------
function applyI18n(){
  document.querySelectorAll("[data-i18n]").forEach(el=>{
    const key = el.getAttribute("data-i18n");
    const txt = (i18n[currentLang] && i18n[currentLang][key]) || el.textContent;
    el.textContent = txt;
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach(el=>{
    const key = el.getAttribute("data-i18n-placeholder");
    el.placeholder = (i18n[currentLang] && i18n[currentLang][key]) || el.placeholder;
  });
  document.documentElement.lang = currentLang;
  document.documentElement.dir = currentLang === "ar" ? "rtl" : "ltr";
  // set document title to appTitle (EduBridge)
  document.title = (i18n[currentLang] && i18n[currentLang].appTitle) || document.title;
  updateTopBar();
}

// ------- auth helpers -------
function getUserByUsername(username){
  return state.users.find(u=>u.username.toLowerCase() === (username||"").toLowerCase());
}
function getCurrentUser(){
  return state.users.find(u=>u.id === state.currentUserId) || null;
}
function getCurrentData(forUserId){
  const uid = forUserId || state.currentUserId;
  if(!uid) return null;
  if(!state.userData[uid]) {
    // initialize
    state.userData[uid] = JSON.parse(JSON.stringify(templateData));
    saveState();
  }
  return state.userData[uid];
}

// ------- UI control: show/hide auth view -------
function showAuthView(){
  document.getElementById("auth-view").classList.remove("hidden");
  document.querySelectorAll(".view").forEach(v=>{
    if(v.id !== "auth-view") v.classList.add("hidden");
  });
  document.getElementById("logout-btn").style.display = "none";
  document.getElementById("sidebar-user").textContent = (currentLang==="ar" ? "مستخدم: زائر" : "User: Guest");
  document.getElementById("btn-switch-view-child").style.display = "none";
}
function hideAuthView(){
  document.getElementById("auth-view").classList.add("hidden");
  // show dashboard by default
  setActiveNav("dashboard");
  document.getElementById("logout-btn").style.display = "inline-block";
}

// ------- register & login -------
document.getElementById("register-form").addEventListener("submit", async (e)=>{
  e.preventDefault();
  const name = document.getElementById("reg-name").value.trim();
  const username = document.getElementById("reg-username").value.trim().toLowerCase();
  const password = document.getElementById("reg-password").value;
  const role = document.getElementById("reg-role").value;
  const linkedEmail = document.getElementById("reg-linked-email").value.trim().toLowerCase();

  if(!username || !password){ alert(currentLang==="ar" ? "اكمل البيانات" : "Fill required fields"); return; }
  if(getUserByUsername(username)){ alert(currentLang==="ar" ? "الايميل مستخدم بالفعل" : "Email already used"); return; }

  const pwHash = await hashPassword(password);
  const uid = genId("u");
  const user = { id: uid, username, passwordHash: pwHash, role, name };
  if(linkedEmail) user.linkedTo = linkedEmail;
  state.users.push(user);
  // create userData using template and set profile name
  state.userData[uid] = JSON.parse(JSON.stringify(templateData));
  state.userData[uid].profile.name = name || (role==="parent" ? "ولى الأمر":"طالب");
  // if linkedEmail exists and matches existing user, set bi-directional link via meta
  const linked = getUserByUsername(linkedEmail);
  if(linked){
    user.linkedToId = linked.id;
    linked.linkedToId = uid;
  }
  // auto-login after registration
  state.currentUserId = uid;
  saveState();
  applyI18n();
  renderAll();
  hideAuthView();
  alert(currentLang==="ar" ? "تم التسجيل والدخول" : "Registered and logged in");
});

document.getElementById("login-form").addEventListener("submit", async (e)=>{
  e.preventDefault();
  const username = document.getElementById("login-username").value.trim().toLowerCase();
  const password = document.getElementById("login-password").value;
  const user = getUserByUsername(username);
  if(!user){ alert(currentLang==="ar" ? "مستخدم غير موجود" : "User not found"); return; }
  const hash = await hashPassword(password);
  if(hash !== user.passwordHash){ alert(currentLang==="ar" ? "كلمة المرور خاطئة" : "Wrong password"); return; }
  state.currentUserId = user.id;
  saveState();
  applyI18n();
  renderAll();
  hideAuthView();
  alert(currentLang==="ar" ? "تم تسجيل الدخول" : "Logged in");
});

// logout
document.getElementById("logout-btn").addEventListener("click", ()=>{
  state.currentUserId = null;
  saveState();
  showAuthView();
  alert(currentLang==="ar" ? "تم الخروج" : "Logged out");
});

// switch view child (for parents with linked student)
document.getElementById("btn-switch-view-child").addEventListener("click", ()=>{
  const me = getCurrentUser();
  if(!me) return;
  const childId = me.linkedToId;
  if(!childId){ alert(currentLang==="ar" ? "لا يوجد حساب مرتبط" : "No linked child account"); return; }
  // toggle viewing as child: we keep currentUserId as parent but set a temporary viewUserId
  if(window._viewAsChild === childId){
    window._viewAsChild = null;
    document.getElementById("btn-switch-view-child").textContent = (currentLang==="ar" ? "عرض كـ ابن" : "View as child");
  } else {
    window._viewAsChild = childId;
    document.getElementById("btn-switch-view-child").textContent = (currentLang==="ar" ? "الرجوع" : "Back");
  }
  renderAll();
});

// ------- navigation -------
function setActiveNav(view){
  document.querySelectorAll(".nav-item").forEach(btn=>btn.classList.toggle("active", btn.getAttribute("data-view")===view));
  document.querySelectorAll(".view").forEach(v=>{
    // always hide auth view here
    if(v.id === "auth-view") return;
    v.classList.toggle("hidden", v.id !== view + "-view");
  });
  document.getElementById("rating-area").classList.add("hidden");
  const titleMap = {
    dashboard: getI18n("viewTitleDashboard"),
    lectures: getI18n("lecturesHome"),
    selfstudy: getI18n("selfStudyModules"),
    messages: getI18n("contactTeachers"),
    profile: getI18n("profileTitle")
  };
  document.getElementById("view-title").textContent = titleMap[view] || "";
}

function getI18n(key){ return (i18n[currentLang] && i18n[currentLang][key]) || key; }

// wire nav buttons
document.querySelectorAll(".nav-item").forEach(btn=>{
  btn.addEventListener("click", ()=>{
    document.querySelectorAll(".nav-item").forEach(b=>b.classList.remove("active"));
    btn.classList.add("active");
    setActiveNav(btn.getAttribute("data-view"));
  });
});

// ------- render functions (use getCurrentData()) -------
function updateTopBar(){
  const me = getCurrentUser();
  const viewerId = (me && window._viewAsChild) ? window._viewAsChild : (me ? me.id : null);
  const data = getCurrentData(viewerId);
  if(!me){
    document.getElementById("user-name").textContent = currentLang==="ar" ? "زائر" : "Guest";
    document.getElementById("user-grade").textContent = "";
    document.getElementById("sidebar-user").textContent = currentLang==="ar" ? "مستخدم: زائر" : "User: Guest";
    document.getElementById("logout-btn").style.display = "none";
    document.getElementById("btn-switch-view-child").style.display = "none";
    return;
  }
  // show name and grade based on viewer data
  document.getElementById("user-name").textContent = data.profile.name || me.name || me.username;
  document.getElementById("user-grade").textContent = (currentLang==="ar" ? "الصف: " : "Grade: ") + (data.profile.grade || "");
  document.getElementById("sidebar-user").textContent = (currentLang==="ar" ? "مستخدم: " : "User: ") + (me.name || me.username);
  document.getElementById("logout-btn").style.display = "inline-block";

  // parent switch button
  if(me.role === "parent" && me.linkedToId){
    document.getElementById("btn-switch-view-child").style.display = "inline-block";
    document.getElementById("btn-switch-view-child").textContent = window._viewAsChild ? (currentLang==="ar" ? "الرجوع" : "Back") : (currentLang==="ar" ? "عرض كـ ابن" : "View as child");
  } else {
    document.getElementById("btn-switch-view-child").style.display = "none";
  }
}

function renderDashboard(){
  const me = getCurrentUser();
  const viewerId = (me && window._viewAsChild) ? window._viewAsChild : (me ? me.id : null);
  if(!viewerId){ /* no user -> nothing */ return; }
  const d = getCurrentData(viewerId);
  document.getElementById("attended-count").textContent = d.attendance.attended;
  document.getElementById("absent-count").textContent = d.attendance.absent;

  const modules = d.selfstudy.modules;
  const totalLessons = modules.reduce((s,m)=>s + (m.lessonsTotal||0),0);
  const doneLessons = modules.reduce((s,m)=>s + (m.lessonsCompleted||0),0);
  const percent = totalLessons ? Math.round((doneLessons/totalLessons)*100) : 0;
  document.getElementById("selfstudy-percent").textContent = percent + "%";
  document.getElementById("selfstudy-bar").style.width = percent + "%";
  document.getElementById("lessons-info").textContent = `${doneLessons} / ${totalLessons}`;

  const recent = [...d.lectures.home, ...d.lectures.school].slice(0,5);
  const ul = document.getElementById("recent-lectures"); ul.innerHTML = "";
  recent.forEach(l=>{
    const li = document.createElement("li"); li.className="lecture-item";
    const meta = document.createElement("div"); meta.className = "meta";
    meta.innerHTML = `<strong>${l.title}</strong><small>${l.date}</small>`;
    const actions = document.createElement("div");
    const rateBtn = document.createElement("button"); rateBtn.className="btn"; rateBtn.textContent = getI18n("rateLecture");
    rateBtn.onclick = ()=>openRating(l.id, l.title, viewerId);
    actions.appendChild(rateBtn);
    li.appendChild(meta); li.appendChild(actions); ul.appendChild(li);
  });
}

function renderLectures(){
  const me = getCurrentUser();
  const viewerId = (me && window._viewAsChild) ? window._viewAsChild : (me ? me.id : null);
  if(!viewerId) return;
  const d = getCurrentData(viewerId);
  const h = document.getElementById("home-lectures"); h.innerHTML="";
  d.lectures.home.forEach(l=>{
    const li = document.createElement("li"); li.className="lecture-item";
    const meta = document.createElement("div"); meta.className="meta";
    meta.innerHTML = `<strong>${l.title}</strong><small>${l.date}</small>`;
    const actions = document.createElement("div");
    const rate = document.createElement("button"); rate.className="btn"; rate.textContent = getI18n("rateLecture");
    rate.onclick = ()=>openRating(l.id, l.title, viewerId);
    actions.appendChild(rate); li.appendChild(meta); li.appendChild(actions); h.appendChild(li);
  });
  const s = document.getElementById("school-lectures"); s.innerHTML="";
  d.lectures.school.forEach(l=>{
    const li = document.createElement("li"); li.className="lecture-item";
    const meta = document.createElement("div"); meta.className="meta";
    meta.innerHTML = `<strong>${l.title}</strong><small>${l.date}</small>`;
    const actions = document.createElement("div");
    const rate = document.createElement("button"); rate.className="btn"; rate.textContent = getI18n("rateLecture");
    rate.onclick = ()=>openRating(l.id, l.title, viewerId);
    actions.appendChild(rate); li.appendChild(meta); li.appendChild(actions); s.appendChild(li);
  });
}

function renderModules(){
  const me = getCurrentUser();
  const viewerId = (me && window._viewAsChild) ? window._viewAsChild : (me ? me.id : null);
  if(!viewerId) return;
  const d = getCurrentData(viewerId);
  const ul = document.getElementById("modules-list"); ul.innerHTML="";
  d.selfstudy.modules.forEach((m, idx)=>{
    const li = document.createElement("li"); li.className="module-item";
    const left = document.createElement("div"); left.style.textAlign = currentLang==="ar" ? "right":"left";
    left.innerHTML = `<strong>${m.title}</strong><div style="color:var(--muted);font-size:13px">${m.lessonsCompleted} / ${m.lessonsTotal} - ${m.progress}%</div>`;
    const right = document.createElement("div");
    const openBtn = document.createElement("button"); openBtn.className="btn"; openBtn.textContent = currentLang==="ar" ? "ادخل" : "Open";
    openBtn.onclick = ()=>openModule(idx);
    const isLocked = idx>0 && (d.selfstudy.modules[idx-1].progress < 85);
    if(isLocked){
      const lockInfo = document.createElement("div");
      lockInfo.style.fontSize="13px"; lockInfo.style.color="var(--danger)";
      lockInfo.textContent = currentLang==="ar" ? "مقفول — اكمل السابق 85%" : "Locked — finish previous 85%";
      right.appendChild(lockInfo);
      openBtn.disabled = true; openBtn.classList.add("ghost");
    }
    right.appendChild(openBtn);
    li.appendChild(left); li.appendChild(right);
    ul.appendChild(li);
  });
}

function renderMessages(){
  const me = getCurrentUser();
  const viewerId = (me && window._viewAsChild) ? window._viewAsChild : (me ? me.id : null);
  if(!viewerId) return;
  const d = getCurrentData(viewerId);
  const area = document.getElementById("messages-area"); area.innerHTML = "";
  d.messages.slice().reverse().forEach(m=>{
    const div = document.createElement("div"); div.className="message";
    div.innerHTML = `<div class="from">${m.from}</div><div class="text">${m.text}</div><div style="font-size:12px;color:var(--muted)">${m.time}</div>`;
    area.appendChild(div);
  });
}

// ------- rating -------
let currentRatingLecture = null;
let currentRatingViewer = null;
function openRating(id, title, viewerId){
  currentRatingLecture = id;
  currentRatingViewer = viewerId;
  const area = document.getElementById("rating-area");
  const qdiv = document.getElementById("rating-questions");
  qdiv.innerHTML = "";
  const questions = [
    currentLang==="ar" ? "هل الشرح كان سهل؟" : "Was the explanation easy?",
    currentLang==="ar" ? "هل كان المحتوى واضح؟" : "Was the content clear?",
    currentLang==="ar" ? "هل تريد مراجعة إضافية؟" : "Need more review?"
  ];
  questions.forEach((q, qi)=>{
    const qrow = document.createElement("div"); qrow.className="rating-q";
    const qtext = document.createElement("div"); qtext.textContent = q;
    const stars = document.createElement("div"); stars.className="stars";
    for(let s=1;s<=5;s++){
      const span = document.createElement("div");
      span.className="star"; span.textContent = "★";
      span.dataset.value = s;
      span.onclick = ()=>setStar(qi, s);
      stars.appendChild(span);
    }
    qrow.appendChild(qtext); qrow.appendChild(stars);
    qdiv.appendChild(qrow);
  });
  // load saved
  const d = getCurrentData(viewerId);
  const saved = (d.lectures.ratings && d.lectures.ratings[id]) || {};
  qdiv.querySelectorAll(".rating-q").forEach((row, i)=>{
    const val = saved["q"+i] || 0;
    row.querySelectorAll(".star").forEach(st => st.classList.toggle("active", Number(st.dataset.value) <= val));
    row.dataset.score = val;
  });
  area.classList.remove("hidden");
  area.scrollIntoView({behavior:"smooth"});
}

function setStar(qIndex, value){
  const qrow = document.getElementById("rating-questions").children[qIndex];
  qrow.querySelectorAll(".star").forEach(st=>{
    st.classList.toggle("active", Number(st.dataset.value) <= value);
  });
  qrow.dataset.score = value;
}

document.addEventListener("click", (e)=>{
  if(e.target.id === "rating-save"){
    if(!currentRatingLecture || !currentRatingViewer) return;
    const rows = document.querySelectorAll("#rating-questions .rating-q");
    const obj = {};
    rows.forEach((r,i)=> obj["q"+i] = Number(r.dataset.score || 0));
    const d = getCurrentData(currentRatingViewer);
    if(!d.lectures.ratings) d.lectures.ratings = {};
    d.lectures.ratings[currentRatingLecture] = obj;
    saveState();
    alert(currentLang==="ar" ? "تم حفظ التقييم" : "Rating saved");
    document.getElementById("rating-area").classList.add("hidden");
  } else if(e.target.id === "rating-cancel"){
    document.getElementById("rating-area").classList.add("hidden");
  }
});

// ------- module behavior (simulate progress) -------
function openModule(index){
  const me = getCurrentUser();
  const viewerId = (me && window._viewAsChild) ? window._viewAsChild : (me ? me.id : null);
  if(!viewerId) return;
  const d = getCurrentData(viewerId);
  const module = d.selfstudy.modules[index];
  const proceed = confirm((currentLang==="ar" ? `فتح ${module.title} — اضغط موافق لتقديم تقدم (يضيف 15%)` : `Open ${module.title} — press OK to simulate progress (+15%)`));
  if(!proceed) return;
  module.lessonsCompleted = Math.min(module.lessonsTotal, module.lessonsCompleted + Math.ceil(module.lessonsTotal*0.15));
  module.progress = Math.round((module.lessonsCompleted / module.lessonsTotal) * 100);
  saveState();
  renderModules();
  renderDashboard();
}

// ------- messages send -------
document.getElementById("message-form").addEventListener("submit", (e)=>{
  e.preventDefault();
  const me = getCurrentUser();
  if(!me){ alert(currentLang==="ar" ? "سجل دخول اولا" : "Please login"); return; }
  const viewerId = (me && window._viewAsChild) ? window._viewAsChild : me.id;
  const txt = document.getElementById("message-text").value.trim();
  if(!txt) return alert(currentLang==="ar" ? "اكتب رسالة" : "Write a message");
  const msg = { from: getCurrentData(viewerId).profile.name || me.name || me.username, text: txt, time: new Date().toLocaleString() };
  getCurrentData(viewerId).messages.push(msg);
  saveState();
  document.getElementById("message-text").value = "";
  renderMessages();
  alert(currentLang==="ar" ? "تم الارسال" : "Sent");
});

// ------- profile save -------
document.getElementById("profile-form").addEventListener("submit",(e)=>{
  e.preventDefault();
  const me = getCurrentUser();
  if(!me) return alert(currentLang==="ar" ? "سجل دخول اولا" : "Please login");
  const viewerId = (me && window._viewAsChild) ? window._viewAsChild : me.id;
  const data = getCurrentData(viewerId);
  data.profile.name = document.getElementById("profile-name").value || data.profile.name;
  data.profile.parent = document.getElementById("profile-parent").value || data.profile.parent;
  data.profile.grade = document.getElementById("profile-grade").value || data.profile.grade;
  saveState();
  updateTopBar();
  alert(currentLang==="ar" ? "تم حفظ الملف" : "Profile saved");
});

// ------- language toggle -------
function setLang(lang){
  currentLang = lang;
  localStorage.setItem("lang", lang);
  document.getElementById("lang-ar").classList.toggle("active", lang==="ar");
  document.getElementById("lang-en").classList.toggle("active", lang==="en");
  applyI18n();
  renderAll();
}
document.getElementById("lang-ar").addEventListener("click", ()=>setLang("ar"));
document.getElementById("lang-en").addEventListener("click", ()=>setLang("en"));

// ------- initial render orchestration -------
loadState();
applyI18n();

function renderAll(){
  updateTopBar();
  // fill profile fields for current viewer
  const me = getCurrentUser();
  const viewerId = (me && window._viewAsChild) ? window._viewAsChild : (me ? me.id : null);
  if(viewerId){
    const d = getCurrentData(viewerId);
    document.getElementById("profile-name").value = d.profile.name || "";
    document.getElementById("profile-parent").value = d.profile.parent || "";
    document.getElementById("profile-grade").value = d.profile.grade || "1";
  } else {
    document.getElementById("profile-name").value = "";
    document.getElementById("profile-parent").value = "";
    document.getElementById("profile-grade").value = "1";
  }

  renderDashboard();
  renderLectures();
  renderModules();
  renderMessages();
}

// initial view: if not logged -> show auth
if(!state.currentUserId){
  showAuthView();
} else {
  hideAuthView();
  renderAll();
  setActiveNav("dashboard");
}