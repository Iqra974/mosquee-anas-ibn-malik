
"use strict";
const $=id=>document.getElementById(id);
const ENDPOINT="https://volmqjjvcytkojbfvvfz.supabase.co/functions/v1/";
const ADMIN_URL=new URL("../responsables.html",location.href);
const ANN_URL=new URL("../responsables-annonces.html",location.href);
const CAL_URL=new URL("../horaires_priere_zone_sud_reunion_complet.json?v=20260901offline6",location.href);
const STORAGE="anas.mobile.v1.";
const NAMES=["Fajr","Dhuhr","Asr","Maghrib","Isha"];
const ARABIC=["الفجر","الظهر","العصر","المغرب","العشاء"];
const TIME=/^([01]\d|2[0-3]):[0-5]\d$/;
const TOKEN=/^[a-f0-9]{64}$/;
function read(key,fallback){try{const raw=localStorage.getItem(STORAGE+key);return raw?JSON.parse(raw):fallback;}catch{return fallback;}}
function write(key,value){try{localStorage.setItem(STORAGE+key,JSON.stringify(value));return true;}catch{return false;}}
function remove(key){try{localStorage.removeItem(STORAGE+key);}catch{}}
let settings=read("settings",null),lastSync=read("last-sync",0),calendar=read("calendar",[]),announcements=read("announcements",null),access=read("access",{}),connected=false,lastAnnOK=false,fetching=false,annFetching=false,tab="times";
if(!Array.isArray(calendar))calendar=[];
if(!access||typeof access!=="object")access={};
for(const key of ["admin","announcements"])if(!TOKEN.test(access[key]||""))delete access[key];
const two=n=>String(n).padStart(2,"0");
const tz="Indian/Reunion";
const nowParts=()=>{const d=new Date(Date.now()+4*3600000);return {year:d.getUTCFullYear(),month:d.getUTCMonth()+1,day:d.getUTCDate(),hours:d.getUTCHours(),minutes:d.getUTCMinutes(),seconds:d.getUTCSeconds()};};
function mins(t){return TIME.test(t||"")?Number(t.slice(0,2))*60+Number(t.slice(3)):null;}
function asTime(n){n=(n%1440+1440)%1440;return two(Math.floor(n/60))+":"+two(n%60);}
function calendarTime(v,pm,correction){if(typeof v!=="string")return null;const p=v.split(":");let h=Number(p[0]),m=Number(p[1]);if(!Number.isFinite(h)||!Number.isFinite(m)||m<0||m>59)return null;if(pm&&h<12)h+=12;if(!pm&&h===12)h=0;return asTime(h*60+m+correction);}
function hijri(p){const h=settings?.hijri;if(h?.start&&h.month&&h.year){const day=Math.floor((Date.UTC(p.year,p.month-1,p.day)-Date.parse(h.start+"T00:00:00Z"))/86400000)+1;if(day>0&&day<=30)return day+" "+h.month+" "+h.year;}
try{return new Intl.DateTimeFormat("fr-FR-u-ca-islamic-umalqura",{day:"numeric",month:"long",year:"numeric",timeZone:tz}).format(new Date())+" · estimée";}catch{return "—";}}
function tick(){const p=nowParts();$("clock").textContent=two(p.hours)+":"+two(p.minutes);$("date").textContent=new Intl.DateTimeFormat("fr-FR",{weekday:"long",day:"numeric",month:"long",timeZone:tz}).format(new Date());$("hijri").textContent=hijri(p);renderTimes(p);}
function valid(v){return TIME.test(v||"")?v:null;}
function renderTimes(p=nowParts()){
const d=calendar.find(x=>Number(x.mois_numero)===p.month&&Number(x.jour)===p.day);
const autoMaghrib=d?calendarTime(d.maghreb,true,3):null;
const times=NAMES.map((name,i)=>({name,ar:ARABIC[i],a:name==="Maghrib"?autoMaghrib:valid(settings?.adhan?.[name]),q:name==="Maghrib"?autoMaghrib:valid(settings?.prayers?.[name])}));
const now=p.hours*60+p.minutes+p.seconds/60;
let next=times.find(t=>mins(t.q)!==null&&mins(t.q)>now),tomorrow=false;
if(!next){next=times.find(t=>t.name==="Fajr"&&t.q);tomorrow=!!next;}
$("next-name").textContent=next?next.name:"—";$("next-time").textContent=next?.q||"--:--";$("next-label").textContent=tomorrow?"Prochaine prière · demain":"Prochaine prière";
if(next){const gap=Math.max(0,Math.ceil(mins(next.q)+(tomorrow?1440:0)-now));$("countdown").textContent=gap>=60?"Dans "+Math.floor(gap/60)+" h "+two(gap%60):"Dans "+gap+" min";}else{$("countdown").textContent="";}
const tbody=$("prayers");const key=JSON.stringify(times)+String(next?.name);
if(tbody.dataset.key!==key){tbody.dataset.key=key;tbody.replaceChildren(...times.map(t=>{const row=document.createElement("tr");if(next?.name===t.name)row.className="active";const a=document.createElement("td"),b=document.createElement("td"),c=document.createElement("td");a.textContent=t.name;b.textContent=t.a||"--:--";c.textContent=t.q||"--:--";row.append(a,b,c);return row;}));}
$("sunrise").textContent=d?calendarTime(d.lever_soleil,false,-3)||"--:--":"--:--";$("jumua").textContent=valid(settings?.jumua)||"--:--";
}
function syncLabel(){const el=$("sync"),label=$("sync-text");el.className="sync "+(connected?"ok":"warn");const when=lastSync?new Intl.DateTimeFormat("fr-FR",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:tz}).format(new Date(lastSync)):"";if(connected){label.textContent="Horaires synchronisés"+(when?" · "+when:"");}else if(settings){label.textContent="Connexion indisponible · horaires mémorisés"+(when?" le "+when:"");}else{label.textContent="Horaires indisponibles. Une première connexion est nécessaire.";}if(!calendar.length)label.textContent+=" · Calendrier en attente";}
async function getJSON(url,options={}){const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),9000);try{const r=await fetch(url,{cache:"no-store",...options,signal:controller.signal});const data=await r.json();if(!r.ok)throw Error(data.error||"Connexion indisponible.");return data;}finally{clearTimeout(timeout);}}
async function refreshSettings(){if(fetching)return;fetching=true;$("refresh").disabled=true;try{const data=await getJSON(ENDPOINT+"public-display-settings?t="+Date.now());if(!data||typeof data.prayers!=="object"||typeof data.adhan!=="object")throw Error("Réponse invalide.");settings=data;lastSync=Date.now();connected=true;write("settings",data);write("last-sync",lastSync);}catch{connected=false;}finally{fetching=false;$("refresh").disabled=false;tick();syncLabel();}}
async function refreshCalendar(){try{const data=await getJSON(CAL_URL);if(!Array.isArray(data.horaires)||data.horaires.length<365)throw Error("Calendrier invalide");calendar=data.horaires;write("calendar",calendar);}catch{}finally{tick();syncLabel();}}
function safeImage(url){try{const u=new URL(url);return u.protocol==="https:"&&u.hostname==="volmqjjvcytkojbfvvfz.supabase.co"&&u.pathname.startsWith("/storage/v1/object/public/mosque-announcements/")?u.href:null;}catch{return null;}}
function renderAnnouncements(){const list=$("announcement-list");list.replaceChildren();$("announcement-status").textContent=lastAnnOK?"Informations importantes de la mosquée.":announcements!==null?"Dernières annonces reçues. Actualisation indisponible.":"Connexion nécessaire pour consulter les annonces.";
if(!Array.isArray(announcements)||announcements.length===0){const box=document.createElement("div");box.className="card empty";const strong=document.createElement("strong");strong.textContent=announcements===null?"Annonces indisponibles":"Aucune annonce en cours";const p=document.createElement("span");p.textContent=announcements===null?"Réessayez lorsque la connexion sera rétablie.":"Les prochaines informations apparaîtront ici.";box.append(strong,p);list.append(box);return;}
for(const item of announcements){const article=document.createElement("article");article.className="card announcement";if(item.title){const h=document.createElement("h3");h.textContent=item.title;article.append(h);}if(item.message){const p=document.createElement("p");p.textContent=item.message;article.append(p);}const src=safeImage(item.image_url);if(src){const img=document.createElement("img");img.src=src;img.alt="Affiche de la mosquée";img.loading="lazy";article.append(img);}list.append(article);}}
async function refreshAnnouncements(){if(annFetching)return;annFetching=true;try{const d=await getJSON(ENDPOINT+"public-announcements?t="+Date.now());if(!Array.isArray(d.announcements))throw Error("Réponse invalide.");announcements=d.announcements;lastAnnOK=true;write("announcements",announcements);}catch{lastAnnOK=false;}finally{annFetching=false;renderAnnouncements();}}
function switchTab(name){tab=name;for(const btn of document.querySelectorAll("[data-tab]")){const active=btn.dataset.tab===name;btn.classList.toggle("active",active);if(active)btn.setAttribute("aria-current","page");else btn.removeAttribute("aria-current");}
for(const id of ["times","announcements","manage"])$("page-"+id).hidden=id!==name;
window.scrollTo(0,0);if(name==="announcements"){if(announcements!==null)renderAnnouncements();refreshAnnouncements();}if(name==="manage")updateAccess();}
for(const btn of document.querySelectorAll("[data-tab]"))btn.addEventListener("click",()=>switchTab(btn.dataset.tab));
function openFrame(url,title){$("frame-title").textContent=title;$("site-frame").src=url;$("frame").hidden=false;document.body.style.overflow="hidden";}
function closeFrame(){$("frame").hidden=true;$("site-frame").removeAttribute("src");document.body.style.overflow="";refreshSettings();if(tab==="announcements")refreshAnnouncements();}
$("back-app").addEventListener("click",closeFrame);
$("tv").addEventListener("click",()=>openFrame(new URL("../",location.href).href,"Affichage télévision"));
$("edit-times").addEventListener("click",()=>openFrame(new URL("../modifier-horaires.html",location.href).href,"Modification des horaires"));
function updateAccess(){const admin=TOKEN.test(access.admin||""),ann=TOKEN.test(access.announcements||"")||admin;$("manage-admin").disabled=!admin;$("manage-ann").disabled=!ann;$("admin-note").textContent=admin?"Accès configuré":"Lien privé requis";$("ann-note").textContent=ann?"Accès configuré":"Lien privé requis";$("private-state").textContent=admin?"Administration et annonces : accès configurés.":ann?"Annonces : accès configuré.":"Aucun accès privé enregistré.";$("remove-private").hidden=!(admin||ann);}
function privatePage(base,token){const u=new URL(base);u.hash=token;return u.href;}
$("manage-admin").addEventListener("click",()=>{if(TOKEN.test(access.admin||""))openFrame(privatePage(ADMIN_URL,access.admin),"Administration");});
$("manage-ann").addEventListener("click",()=>{const k=access.announcements||access.admin;if(TOKEN.test(k||""))openFrame(privatePage(ANN_URL,k),"Gestion des annonces");});
function privateFeedback(msg,error=false){$("private-feedback").textContent=msg;$("private-feedback").className="message"+(error?" error":"");}
$("private-form").addEventListener("submit",async event=>{event.preventDefault();let u,token;try{u=new URL($("private-link").value.trim());token=u.hash.slice(1);if(u.origin!==location.origin||![ADMIN_URL.pathname,ANN_URL.pathname].includes(u.pathname)||!TOKEN.test(token))throw Error("Lien invalide.");}catch{privateFeedback("Collez le lien privé complet de la mosquée, y compris la partie après #.",true);return;}$("save-private").disabled=true;privateFeedback("Vérification du lien…");try{const result=await getJSON(ENDPOINT+"committee-access",{method:"POST",headers:{"Content-Type":"application/json","apikey":"sb_publishable_diSeRgkeYT7DAvDZnWSNmQ_BbgOYgvj"},body:JSON.stringify({action:"verify",access:token})});if(!["admin","announcements"].includes(result.scope))throw Error("Lien privé invalide.");access[result.scope]=token;const saved=write("access",access);$("private-link").value="";updateAccess();privateFeedback(saved?"✓ Lien enregistré sur cet appareil.":"Lien validé pour cette session seulement : le stockage est indisponible.");}catch(e){privateFeedback(e.message==="Failed to fetch"?"Connexion indisponible. Réessayez.":e.message,true);}finally{$("save-private").disabled=false;}});
$("remove-private").addEventListener("click",()=>{if(confirm("Oublier les liens privés enregistrés sur cet appareil ?")){access={};remove("access");updateAccess();privateFeedback("Accès privés effacés de cet appareil.");}});
let deferredInstall=null;
function standalone(){return matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;}
function installVisibility(){$("install").hidden=standalone();}
window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();deferredInstall=event;installVisibility();});
window.addEventListener("appinstalled",()=>{deferredInstall=null;$("install").hidden=true;});
$("install").addEventListener("click",async()=>{if(deferredInstall){const p=deferredInstall;deferredInstall=null;try{await p.prompt();await p.userChoice;}catch{$("install-dialog").hidden=false;}}else $("install-dialog").hidden=false;});
$("close-install").addEventListener("click",()=>$("install-dialog").hidden=true);
$("refresh").addEventListener("click",()=>{refreshSettings();if(!calendar.length)refreshCalendar();});
window.addEventListener("online",()=>{refreshSettings();refreshCalendar();refreshAnnouncements();});
window.addEventListener("offline",()=>{connected=false;lastAnnOK=false;syncLabel();if(tab==="announcements")renderAnnouncements();});
document.addEventListener("visibilitychange",()=>{if(!document.hidden){tick();refreshSettings();if(tab==="announcements")refreshAnnouncements();}});
if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js",{scope:"./"}).catch(()=>{});
installVisibility();updateAccess();tick();syncLabel();if(!settings)$("sync-text").textContent="Connexion aux horaires…";refreshSettings();refreshCalendar();refreshAnnouncements();
setInterval(tick,1000);setInterval(()=>{if(!document.hidden)refreshSettings();},10000);setInterval(()=>{if(!document.hidden&&tab==="announcements")refreshAnnouncements();},30000);
