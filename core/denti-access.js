/* DentiApp2 · perfiles locales de trabajo. No constituye autenticación ni seguridad de acceso. */
(function(w){
'use strict';
const KEY='dentiapp2.profile.v1';
const ROLES={
 admin:{label:'Administrador',routes:['pacientes','agenda','historia','ortho','cefalometria','presupuestos','auditoria']},
 dentist:{label:'Odontólogo',routes:['pacientes','agenda','historia','ortho','cefalometria','presupuestos']},
 assistant:{label:'Asistente',routes:['pacientes','agenda','historia']}
};
const routeMap=[
 {path:'/apps/pacientes/',key:'pacientes'},
 {path:'/apps/historia/',key:'historia'},
 {path:'/apps/ortho/',key:'ortho'},
 {path:'/apps/cefalometria/',key:'cefalometria'},
 {path:'/apps/auditoria/',key:'auditoria'}
];
function get(){let id='admin';try{id=localStorage.getItem(KEY)||'admin';}catch(_){}return ROLES[id]?id:'admin';}
function set(id){if(!ROLES[id])throw new Error('Perfil no válido.');localStorage.setItem(KEY,id);w.dispatchEvent(new CustomEvent('dentiapp:profilechange',{detail:{profile:id}}));return id;}
function can(key,id=get()){return !!ROLES[id]?.routes.includes(key);}
function currentRoute(){const p=location.pathname;return routeMap.find(x=>p.includes(x.path))?.key||null;}
function guard(){const key=currentRoute();if(key&&!can(key)){const target=new URL('../../index.html',location.href);target.searchParams.set('access','denied');location.replace(target.href);return false;}return true;}
function label(id=get()){return ROLES[id]?.label||'Administrador';}
w.DentiAccess=Object.freeze({roles:ROLES,get,set,can,guard,label,currentRoute});
})(window);
