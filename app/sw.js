
const PREFIX="anas-mobile-app-";
const CACHE=PREFIX+"v1";
const ROOT=new URL("./",self.location.href);
const STATIC=["./","./index.html","./app.js","./manifest.webmanifest","./icon-180.png","./icon-192.png","./icon-512.png","../horaires_priere_zone_sud_reunion_complet.json"].map(p=>new URL(p,ROOT).href);
const CAL=STATIC[STATIC.length-1];
self.addEventListener("install",event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(STATIC.map(url=>new Request(url,{cache:"reload"})));await self.skipWaiting();})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)));await self.clients.claim();})()));
self.addEventListener("fetch",event=>{if(event.request.method!=="GET")return;const u=new URL(event.request.url);if(u.origin!==ROOT.origin)return;const canonical=u.origin+u.pathname;if(!(u.pathname.startsWith(ROOT.pathname)||canonical===CAL))return;
event.respondWith((async()=>{const cache=await caches.open(CACHE);const key=event.request.mode==="navigate"?new URL("./index.html",ROOT).href:canonical;try{const res=await fetch(event.request);if(res.ok&&STATIC.includes(key))await cache.put(key,res.clone());if(res.ok)return res;const fallback=await cache.match(key);return fallback||res;}catch{const saved=await cache.match(key);return saved||new Response("Connexion indisponible.",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8"}});}})());});
