const CACHE='dentiapp2-shell-v38';
const ASSETS=[
 './','./index.html','./theme/denti-theme.css','./icon.svg','./manifest.json','./sw.js','./politica-privacidad.html',
 './core/denti-db.js','./core/denti-auth.js','./core/denti-context.js','./core/denti-access.js','./core/denti-voice.js','./core/denti-gemini.js','./core/denti-radiology.js','./core/denti-mobile-ux.js',
 './apps/pacientes/index.html','./apps/ortho/index.html','./apps/ortho/manifest.json','./apps/ortho/sw.js',
'./apps/farmacologia/index.html', './apps/cefalometria/index.html','./apps/historia/index.html','./apps/auditoria/index.html'
];
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);await Promise.all(ASSETS.map(async url=>{try{const response=await fetch(url,{cache:'reload'});if(response.ok)await cache.put(url,response);}catch(_){}}));await self.skipWaiting();})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(key=>key.startsWith('dentiapp2-shell-')&&key!==CACHE).map(key=>caches.delete(key)));await self.clients.claim();})()));
self.addEventListener('fetch',event=>{
 const request=event.request;if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin)return;
 event.respondWith((async()=>{try{const response=await fetch(request);if(response&&response.ok){const cache=await caches.open(CACHE);cache.put(request,response.clone()).catch(()=>{});}return response;}catch(error){const cached=await caches.match(request);if(cached)return cached; if(request.mode==='navigate'){const fallback=await caches.match('./index.html');if(fallback)return fallback;}throw error;}})());
});
