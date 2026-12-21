const CACHE='life-rpg-v120';
const FILES=[
  './','./index.html','./css/style.css?v=104','./js/app.js?v=95','./js/db.js','./js/data.js?v=41','./js/quest-library.js?v=1',
  './js/core/date.js','./js/services/database.js','./js/modules/quests/activity-ledger.js','./js/modules/calendar/calendar.js?v=62',
  './manifest.json','./assets/icon.svg'
];

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(
    keys.filter(key=>key!==CACHE).map(key=>caches.delete(key))
  )));
  self.clients.claim();
});

self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||new URL(event.request.url).origin!==location.origin)return;

  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    try{
      const response=await fetch(event.request,{cache:'no-cache'});
      if(response.ok) await cache.put(event.request,response.clone());
      return response;
    }catch(error){
      const cached=await cache.match(event.request);
      if(cached) return cached;
      if(event.request.mode==='navigate'){
        const fallback=await cache.match('./index.html');
        if(fallback) return fallback;
      }
      throw error;
    }
  })());
});
