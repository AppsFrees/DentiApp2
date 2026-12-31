/* DentiApp2 Core DB · almacenamiento local compartido · sin servicios externos.
 * API versionada. No sustituye ni migra automáticamente los almacenes históricos de cada módulo.
 */
(function(global){
'use strict';
const DB_NAME='dentiapp2-local',DB_VERSION=2;
const STORES={patients:{keyPath:'id',indexes:[['name','name'],['document','document']]},appointments:{keyPath:'id',indexes:[['patientId','patientId'],['date','date']]},clinicalRecords:{keyPath:'id',indexes:[['patientId','patientId'],['createdAt','createdAt']]},budgets:{keyPath:'id',indexes:[['patientId','patientId'],['createdAt','createdAt']]},settings:{keyPath:'key',indexes:[]},auditLog:{keyPath:'id',indexes:[['createdAt','createdAt']]},clinicalMedia:{keyPath:'id',indexes:[['patientId','patientId'],['recordId','recordId']]}};
let dbPromise;
const uuid=()=>global.crypto&&crypto.randomUUID?crypto.randomUUID():'d2-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
function open(){
 if(!('indexedDB'in global))return Promise.reject(new Error('Este navegador no admite IndexedDB.'));
 if(dbPromise)return dbPromise;
 dbPromise=new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB_NAME,DB_VERSION);
  req.onupgradeneeded=()=>{const db=req.result;Object.entries(STORES).forEach(([name,def])=>{const store=db.objectStoreNames.contains(name)?req.transaction.objectStore(name):db.createObjectStore(name,{keyPath:def.keyPath});def.indexes.forEach(([idx,path])=>{if(!store.indexNames.contains(idx))store.createIndex(idx,path,{unique:false});});});};
  req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();dbPromise=null;};resolve(db);};
  req.onerror=()=>{dbPromise=null;reject(req.error||new Error('No se pudo abrir la base local.'));};
 });
 return dbPromise;
}
function emit(detail){global.dispatchEvent(new CustomEvent('dentiapp:datachange',{detail}));}
async function run(storeName,mode,action){if(!STORES[storeName])throw new Error('Almacén no válido.');const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction(storeName,mode),store=tx.objectStore(storeName);let value;try{value=action(store);}catch(e){reject(e);return;}tx.oncomplete=()=>resolve(value&&value.result!==undefined?value.result:value);tx.onerror=()=>reject(tx.error||new Error('Error de almacenamiento.'));tx.onabort=()=>reject(tx.error||new Error('Operación cancelada.'));});}
const cleanText=(v,max=500)=>String(v??'').trim().slice(0,max);
const api={
 version:DB_VERSION,stores:Object.keys(STORES),
 ready:()=>open().then(()=>true),
 createId:uuid,
 async getAll(store){return run(store,'readonly',s=>{const r=s.getAll();return new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});});},
 async get(store,id){return run(store,'readonly',s=>{const r=s.get(id);return new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error);});});},
 async put(store,record,opts={}){if(!record||typeof record!=='object')throw new Error('Registro no válido.');const copy={...record};if(store!=='settings'&&!copy.id)copy.id=uuid();if(store==='patients'){copy.name=cleanText(copy.name,180);if(!copy.name)throw new Error('El paciente necesita un nombre.');copy.updatedAt=new Date().toISOString();}if(store==='appointments'){copy.date=cleanText(copy.date,30);copy.patientId=cleanText(copy.patientId,100);copy.name=cleanText(copy.name,180);if(!copy.date||(!copy.patientId&&!copy.name))throw new Error('La cita necesita paciente y fecha.');}if(store==='clinicalRecords'||store==='budgets'){copy.patientId=cleanText(copy.patientId,100);if(!copy.patientId)throw new Error('El registro necesita un paciente.');copy.createdAt=copy.createdAt||new Date().toISOString();}await run(store,'readwrite',s=>s.put(copy));emit({store,action:'put',id:copy.id||copy.key});if(!opts?.skipCloud&&window.DentiCloud?.push)window.DentiCloud.push(store,copy).catch(()=>{});return copy;},
 async remove(store,id,opts={}){await run(store,'readwrite',s=>s.delete(id));emit({store,action:'remove',id});if(!opts?.skipCloud&&window.DentiCloud?.remove)window.DentiCloud.remove(store,id).catch(()=>{});},
 async findByIndex(store,index,value){if(!STORES[store]||!STORES[store].indexes.some(x=>x[0]===index))throw new Error('Índice no disponible.');return run(store,'readonly',s=>{const r=s.index(index).getAll(value);return new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});});},
 async log(action,entity,entityId,details){const row={id:uuid(),action:cleanText(action,80),entity:cleanText(entity,80),entityId:cleanText(entityId,120),details:details||{},createdAt:new Date().toISOString()};await run('auditLog','readwrite',s=>s.put(row));return row;},
 async exportAll(){const data={app:'DentiApp2',formatVersion:1,exportedAt:new Date().toISOString(),stores:{}};for(const name of Object.keys(STORES))data.stores[name]=await api.getAll(name);return data;},
 async importAll(data){if(!data||data.app!=='DentiApp2'||data.formatVersion!==1||!data.stores)throw new Error('Respaldo DentiApp2 no válido.');for(const name of Object.keys(STORES)){if(!Array.isArray(data.stores[name]))throw new Error('Falta el almacén '+name+'.');}const db=await open();await new Promise((resolve,reject)=>{const tx=db.transaction(Object.keys(STORES),'readwrite');Object.keys(STORES).forEach(name=>{const s=tx.objectStore(name);s.clear();data.stores[name].forEach(row=>s.put(row));});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});emit({action:'importAll'});return true;}
};
global.DentiDB=Object.freeze(api);
})(window);
