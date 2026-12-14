/* DentiApp2 · perfiles locales de trabajo. No constituye autenticación ni seguridad de acceso. */
(function(w){
'use strict';
const KEY='dentiapp2.profile.v1';
const ROLES={
 admin:{label:'Administrador',routes:['pacientes','agenda','historia','ortho','cefalometria','presupuestos','auditoria']},
 dentist:{label:'Odontólogo',routes:['pacientes','agenda','historia','ortho','cefalometria','presupuestos']},
 assistant:{label:'Asistente',routes:['pacientes','agenda','historia']}
};
const routeMap=[{path:'/apps/pacientes/',key:'pacientes'},{path:'/apps/historia/',key:'historia'},{path:'/apps/ortho/',key:'ortho'},{path:'/apps/cefalometria/',key:'cefalometria'},{path:'/apps/auditoria/',key:'auditoria'}];
const permissions={
 admin:['*'],
 dentist:['patients:read','patients:create','patients:update','appointments:read','appointments:create','appointments:update','budgets:read','budgets:create','budgets:update','clinical:read','clinical:create','clinical:update','orthodontics:read','orthodontics:create','orthodontics:update','cephalometry:read','cephalometry:create','cephalometry:update'],
 assistant:['patients:read','appointments:read','appointments:create','appointments:update','history:read']
};
function get(){let id='admin';try{id=localStorage.getItem(KEY)||'admin';}catch(_){}return ROLES[id]?id:'admin';}
function set(id){if(!ROLES[id])throw new Error('Perfil no válido.');localStorage.setItem(KEY,id);w.dispatchEvent(new CustomEvent('dentiapp:profilechange',{detail:{profile:id}}));return id;}
function can(key,id=get()){return !!ROLES[id]?.routes.includes(key);}
function canDo(scope,action,id=get()){const list=permissions[id]||[];return list.includes('*')||list.includes(scope+':'+action);}
function require(scope,action){if(canDo(scope,action))return true;const msg='Tu perfil ('+label()+') no tiene permiso para '+action+' en '+scope+'.';if(typeof w.showAlert==='function')w.showAlert('Acceso no permitido',msg);else w.alert(msg);return false;}
function currentRoute(){const p=location.pathname;return routeMap.find(x=>p.includes(x.path))?.key||null;}
function guard(){const key=currentRoute();if(key&&!can(key)){const target=new URL('../../index.html',location.href);target.searchParams.set('access','denied');location.replace(target.href);return false;}return true;}
function applyControls(root=document){root.querySelectorAll('[data-permission]').forEach(el=>{const [scope,action]=el.dataset.permission.split(':');const allowed=canDo(scope,action);el.hidden=!allowed;el.setAttribute('aria-hidden',String(!allowed));});}
function refresh(){applyControls();document.documentElement.dataset.dentiProfile=get();}
let observer=null;function observe(){if(!document.body||observer)return;observer=new MutationObserver(()=>applyControls());observer.observe(document.body,{childList:true,subtree:true});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{refresh();observe();},{once:true});else{refresh();observe();}
w.addEventListener('dentiapp:profilechange',refresh);
w.DentiAccess=Object.freeze({roles:ROLES,get,set,can,canDo,require,guard,label:id=>ROLES[id||get()]?.label||'Administrador',currentRoute,applyControls});
})(window);
