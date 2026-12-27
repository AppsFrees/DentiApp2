/* DentiApp2 · cliente Gemini: solo envía órdenes dictadas, nunca datos de la ficha. */
(function(global){
'use strict';
if(global.DentiGemini)return;
const KEY='dentiapp2.gemini.endpoint.v1';
const TOKEN_KEY='dentiapp2.gemini.client-token.v1';
const read=()=>{try{return localStorage.getItem(KEY)||'';}catch(_){return '';}};
const normalize=url=>{const value=String(url||'').trim().replace(/\/+$/,'');if(!value)return '';try{const parsed=new URL(value);return parsed.protocol==='https:'?value:'';}catch(_){return '';}};
async function configure(){
 const current=read();
 const value=global.prompt('Pega la URL HTTPS de tu Worker de Gemini. La clave API nunca se introduce aquí.',current);
 if(value===null)return false;
 const endpoint=normalize(value);
 if(!endpoint){global.alert('Introduce una URL HTTPS válida de tu Worker.');return false;}
 const token=global.prompt('Introduce el token privado DENTI_CLIENT_TOKEN que configuraste como secreto en Cloudflare. No es la clave de Gemini.');
 if(!token||token.trim().length<20){global.alert('El token debe tener al menos 20 caracteres.');return false;}
 localStorage.setItem(KEY,endpoint);
 localStorage.setItem(TOKEN_KEY,token.trim());
 global.alert('Gemini quedó conectado en este navegador. Puedes probar una orden.');
 return true;
}
async function interpret(transcript,context={}){
 const endpoint=normalize(read());
 if(!endpoint)return null;
 const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-Denti-Token':localStorage.getItem(TOKEN_KEY)||''},body:JSON.stringify({
  transcript:String(transcript||'').slice(0,1200),
  alternatives:Array.isArray(context.alternatives)?context.alternatives.slice(0,5):[],
  module:String(context.module||'módulo actual').slice(0,80),
  availableActions:Array.isArray(context.availableActions)?context.availableActions.slice(0,60):[],
  tariffs:Array.isArray(context.tariffs)?context.tariffs.slice(0,60):[],
  hasActivePatient:Boolean(context.hasActivePatient)
 })});
 let data={};try{data=await response.json();}catch(_){}
 if(!response.ok)throw new Error(data.error||'No se pudo conectar con Gemini.');
 return {command:String(data.command||'').trim(),clarification:String(data.clarification||'').trim(),confidence:Number(data.confidence)||0,actions:Array.isArray(data.actions)?data.actions:[],model:data.model||''};
}
function moduleName(){
 const path=location.pathname;
 if(path.includes('/apps/pacientes/'))return 'ficha clínica, odontograma, pacientes, agenda y presupuestos';
 if(path.includes('/apps/ortho/'))return 'ortodoncia y análisis ortodónticos';
 if(path.includes('/apps/cefalometria/'))return 'cefalometría';
 if(path.includes('/apps/historia/'))return 'historia clínica';
 if(path.includes('/apps/auditoria/'))return 'auditoría';
 return 'panel principal y navegación general';
}
global.DentiGemini=Object.freeze({isConfigured:()=>!!normalize(read()),getEndpoint:read,configure,interpret,moduleName});
})(window);
