/* DentiApp2 · asistente de voz global con activación por comando y Gemini opcional. */
(function(){
'use strict';
if(window.DentiVoice)return;
// Los módulos especializados se muestran dentro de un iframe: el micrófono global pertenece únicamente a la ventana principal.
if(window.self!==window.top)return;
const routes=[
 {keys:['ficha clinica','ficha clínica','paciente','pacientes','directorio'],url:'/apps/pacientes/index.html?dentiTab=patients',label:'Directorio de pacientes'},
 {keys:['odontograma','examen dental','odontograma dental','atencion clinica','atención clínica'],url:'/apps/pacientes/index.html?dentiTab=clinical',label:'Ficha clínica y odontograma'},
 {keys:['agenda','cita','citas'],url:'/apps/pacientes/index.html?dentiTab=agenda',label:'Agenda y citas'},
 {keys:['presupuesto','presupuestos','cotizacion','cotización'],url:'/apps/pacientes/index.html?dentiTab=budget',label:'Presupuestos'},
 {keys:['ortodoncia','analisis ortodontico','análisis ortodóntico'],url:'/apps/ortho/index.html',label:'Ortodoncia'},
 {keys:['cefalometria','cefalometría','analisis cefalometrico','análisis cefalométrico'],url:'/apps/cefalometria/index.html',label:'Cefalometría'},
 {keys:['historia clinica','historia clínica','historia','registros clinicos','registros clínicos'],url:'/apps/historia/index.html',label:'Historia clínica'},
 {keys:['auditoria','auditoría','registro de actividad'],url:'/apps/auditoria/index.html',label:'Auditoría'},
 {keys:['inicio','menu principal','menú principal','panel principal','dashboard','panel'],url:'/apps/pacientes/index.html?dentiTab=dashboard',label:'Panel principal'}
];
const base=()=>{const p=location.pathname;const marker='/apps/';const i=p.indexOf(marker);return i>=0?p.slice(0,i):p.replace(/\/[^/]*$/,'');};
const go=url=>location.href=(base()+url).replace(/\/+/g,'/');
let recognition=null,listening=false,autoWakeEnabled=true,restartTimer=null,wakeArmed=false,wakeTimer=null,silenceTimer=null,manualCapture=false;
let ignoreUntil=0,lastCmd='',lastCmdAt=0; let lastAlternatives=[];
const norm=s=>String(s||'').toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9ñ ]/g,' ').replace(/\s+/g,' ').trim();
function speak(t){status.textContent=t;ignoreUntil=Date.now()+Math.min(5000,Math.max(1800,String(t||'').length*75));if('speechSynthesis'in window){speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='es-ES';u.onend=()=>{ignoreUntil=Date.now()+600;};u.onerror=()=>{ignoreUntil=Date.now()+400;};speechSynthesis.speak(u);}}
const wrap=document.createElement('div');wrap.id='denti-voice-assistant';wrap.innerHTML='<button type="button" id="denti-voice-toggle" aria-label="Activar micrófono de Denti" title="Activar micrófono de Denti">🎙️</button><div id="denti-voice-panel" hidden><div class="dv-head"><strong>Asistente DentiApp</strong><button type="button" id="denti-voice-close" aria-label="Cerrar">×</button></div><p id="denti-voice-status" aria-live="polite">Pulsa el micrófono flotante y habla.</p><div class="dv-row"><input id="denti-voice-text" type="text" placeholder="Ej. abre ortodoncia o busca a Ana"><button id="denti-voice-send" type="button">Enviar</button></div><button id="denti-voice-mic" type="button" style="width:100%;margin-top:9px;padding:11px;border:0;border-radius:10px;background:#123e5c;color:white;font-weight:700">🎙️ Iniciar / detener escucha</button><small>Ejemplos: «abre pacientes», «entra a ortodoncia», «busca al paciente Juan Pérez».</small><button type="button" id="denti-gemini-config" style="margin-top:12px;padding:8px 10px;border:1px solid #d7e4eb;border-radius:9px;background:#f7fafc;color:#174d6c;font-weight:700;width:100%">⚙ Configurar Gemini</button><small id="denti-gemini-state">Motor local activo. Configura tu Worker para activar la IA.</small></div>';
const style=document.createElement('style');style.textContent=`
#denti-voice-assistant{position:fixed;right:18px;bottom:22px;z-index:100001;font:14px system-ui;color:#17364d}
#denti-voice-toggle{width:60px;height:60px;display:grid;place-items:center;padding:0;border:3px solid #fff;border-radius:50%;background:#123e5c;color:white;font-size:27px;line-height:1;box-shadow:0 8px 26px #102f4948;cursor:pointer}
#denti-voice-toggle.is-listening{background:#149b91;box-shadow:0 0 0 6px #149b9130,0 8px 26px #102f4948}
#denti-voice-toggle:focus-visible{outline:3px solid #ffc93c;outline-offset:4px}
#denti-voice-panel{position:absolute;right:0;bottom:72px;width:min( min(360px, calc(100vw - 28px)), 360px);padding:16px;background:#fff;border:1px solid #d9e5ed;border-radius:18px;box-shadow:0 18px 55px #102f4940}
#denti-voice-panel[hidden]{display:none}.dv-head,.dv-row{display:flex;align-items:center;gap:8px}.dv-head{justify-content:space-between}
#denti-voice-close{border:0;background:#eef3f6;border-radius:8px;font-size:22px;width:32px;height:32px}
#denti-voice-status{padding:10px;background:#f1f7fa;border-radius:10px;line-height:1.45}
.dv-row input{min-width:0;flex:1;padding:11px;border:1px solid #cbd9e2;border-radius:10px;font:inherit}
.dv-row button{padding:11px 13px;border:0;border-radius:10px;background:#176b9b;color:#fff;font-weight:700}
#denti-voice-panel small{display:block;color:#637889;margin-top:10px;line-height:1.4}
@media(max-width:760px){
 #denti-voice-assistant{right:16px;bottom:calc(94px + env(safe-area-inset-bottom,0px))}
 #denti-voice-toggle{width:58px;height:58px;font-size:26px}
 #denti-voice-panel{position:fixed;left:14px;right:14px;bottom:calc(164px + env(safe-area-inset-bottom,0px));width:auto;max-height:65dvh;overflow:auto}
}
`;
document.head.appendChild(style);document.body.appendChild(wrap);
const panel=wrap.querySelector('#denti-voice-panel'),status=wrap.querySelector('#denti-voice-status'),input=wrap.querySelector('#denti-voice-text');
window.DentiVoiceStatus=t=>{status.textContent=t;};
wrap.querySelector('#denti-voice-toggle').onclick=()=>{panel.hidden=false;manualCapture=true;autoWakeEnabled=true;if(!listening)start();};
wrap.querySelector('#denti-voice-close').onclick=()=>panel.hidden=true;
const geminiConfig=wrap.querySelector('#denti-gemini-config');
const geminiState=wrap.querySelector('#denti-gemini-state');
function refreshGeminiState(){if(!geminiState)return;geminiState.textContent=window.DentiGemini&&DentiGemini.isConfigured()?'Gemini configurado · gemini-3.1-flash-lite':'Motor local activo · configura tu Worker de Gemini';}
if(geminiConfig){geminiConfig.addEventListener('click',async()=>{if(!window.DentiGemini){speak('No se cargó el módulo de Gemini. Actualiza la aplicación.');return;}await DentiGemini.configure();refreshGeminiState();});refreshGeminiState();}

function findPatient(query){if(!window.DentiContext)return Promise.resolve([]);return DentiContext.list().then(rows=>{const q=norm(query);return rows.filter(p=>norm(p.name).includes(q)||norm(p.id).includes(q)||norm(p.dni||p.document).includes(q));});}
let pendingAction=null;
function visible(el){return !!(el.offsetWidth||el.offsetHeight||el.getClientRects().length);}
function cleanIntent(q){return q.replace(/^(?:por favor )?(?:abre|abrir|muestra|mostrar|entra a|ve a|ir a|selecciona|pulsa|presiona|haz clic en|ejecuta|activa)\s+/,'').trim();}
function actionLabel(el){return norm([el.innerText,el.getAttribute('aria-label'),el.getAttribute('title')].filter(Boolean).join(' '));}
function askConfirmation(el){
 pendingAction=el;
 const label=(el.innerText||el.getAttribute('aria-label')||el.getAttribute('title')||'acción').trim().replace(/\s+/g,' ').slice(0,100);
 speak('Vas a ejecutar: '+label+'. Para continuar di confirmar acción. Para cancelar di cancelar acción.');
}
async function execute(raw,skipGemini=false){
 let q=norm(raw);if(!q)return;
 const wake=q.match(/^(?:oye )?dent[iey][ ,]*(.*)$/);if(!wake){speak('Di «Denti» seguido de tu orden.');return;}q=norm(wake[1]);if(!q){speak('Te escucho. ¿Qué necesitas?');return;}
 // Gemini interpreta una sola orden después de la activación. Si no está configurado
 // o no responde, se conserva el motor local sin bloquear la operación.
 if(!skipGemini && window.DentiGemini && DentiGemini.isConfigured()){
  status.textContent='Gemini está interpretando tu orden…';
  try{
   const availableActions=[...new Set([...document.querySelectorAll('button,a,[role=tab],[data-clinical-nav]')].filter(visible).map(el=>(el.innerText||el.getAttribute('aria-label')||el.getAttribute('title')||'').trim().replace(/\s+/g,' ').slice(0,90)).filter(Boolean))].slice(0,60);const tariffs=(window.appSettings&&Array.isArray(window.appSettings.tariffs)?window.appSettings.tariffs:[]).slice(0,60).map(t=>({name:String(t&&t.name||'').slice(0,80),price:Number(t&&t.price)||0})).filter(t=>t.name);const hasActivePatient=Boolean((window.patientData&&window.patientData.name)||(window.DentiContext&&DentiContext.getActive()));;const interpreted=await DentiGemini.interpret(q,{module:DentiGemini.moduleName(),availableActions,alternatives:lastAlternatives,tariffs,hasActivePatient });
   if(interpreted && Array.isArray(interpreted.actions) && interpreted.actions.length){let allDone=true;for(const a of interpreted.actions){if(!a||!a.type){allDone=false;continue;}if(a.type==='open_route'){const rk=norm(a.route||'');const r=routes.find(x=>x.url.includes('dentiTab='+rk)||x.keys.some(k=>norm(k)===rk));if(location.pathname.includes('/apps/pacientes/')&&typeof switchTab==='function'&&rk){switchTab(rk);}else if(r){go(r.url);}else{allDone=false;}}else if(a.type==='open_patient'){const rows=await findPatient(a.name||'');const p=rows[0];if(!p){allDone=false;continue;}if(typeof loadPatientFromLocal==='function'){loadPatientFromLocal(p.id);if(typeof switchTab==='function')switchTab('clinical');}else{go('/apps/historia/index.html');}}else if(a.type==='add_budget_item'){if(typeof window.dentiVoiceAddBudgetItem==='function'){window.dentiVoiceAddBudgetItem({qty:a.qty,description:a.description,price:a.price>=0?a.price:NaN,toothNumbers:a.toothNumbers});}else{allDone=false;}}else if(a.type==='update_odontogram'){if(typeof window.dentiVoicePrepareOdontogramBatch==='function'){const prepared=window.dentiVoicePrepareOdontogramBatch(a.command);if(prepared&&typeof prepared.commit==='function')prepared.commit();else allDone=false;}else{allDone=false;}}else if(a.type==='zoom_radiograph'){if(window.DentiRadiology){if(a.mode==='reset'&&DentiRadiology.resetZoom)DentiRadiology.resetZoom();else if(a.focusTooth&&DentiRadiology.focusTooth)DentiRadiology.focusTooth(a.focusTooth);else if(DentiRadiology.zoomBy)DentiRadiology.zoomBy(Number(a.delta)||0.35);}else{allDone=false;}}else if(a.type==='click_action'){const target=norm(a.label||a.action||a.text||'');const el=[...document.querySelectorAll('button,a,[role=tab],[data-clinical-nav]')].filter(visible).find(x=>actionLabel(x)===target);if(el)el.click();else allDone=false;}else if(a.type==='new_patient'){if(location.pathname.includes('/apps/pacientes/')&&typeof window.createNewPatientFromDirectory==='function'){window.createNewPatientFromDirectory();}else{sessionStorage.setItem('dentiapp2.newPatientRequest','1');go('/apps/pacientes/index.html?dentiTab=clinical');}}else if(a.type==='fill_patient'){if(typeof window.dentiVoiceFillPatientFields==='function'){const res=window.dentiVoiceFillPatientFields(a.fields||a);if(!res||!res.ok)allDone=false;}else{allDone=false;}}else if(a.type==='budget_from_odontogram'){if(typeof window.dentiVoiceCreateBudgetFromOdontogram==='function'){const res=window.dentiVoiceCreateBudgetFromOdontogram({clearExisting:Boolean(a.clearExisting)});if(!res||!res.ok)allDone=false;}else{allDone=false;}}else if(a.type==='create_appointment'){if(typeof window.dentiVoiceCreateAppointment==='function'){const res=await window.dentiVoiceCreateAppointment({patientName:a.patientName||a.name,date:a.date,time:a.time,reason:a.reason});if(!res||!res.ok)allDone=false;}else{allDone=false;}}else{allDone=false;}}if(allDone)return;}
   if(interpreted && interpreted.command && interpreted.confidence>=0.65){
    status.textContent='Gemini entendió: '+interpreted.command;
    await execute('Denti '+interpreted.command,true);
    return;
   }
   if(interpreted && interpreted.clarification){speak(interpreted.clarification);return;}
  }catch(error){
   status.textContent='Gemini no está disponible; usaré el reconocimiento local.';
   console.warn('DentiApp Gemini:',error);
  }
 }
 if(/(?:tamano normal|tamaño normal|restablecer zoom|reiniciar zoom|reset zoom|zoom normal|zoom original|sin zoom|ajustar zoom)/.test(q)){if(window.DentiRadiology&&(DentiRadiology.resetZoom?DentiRadiology.resetZoom():DentiRadiology.zoomBy(-10)))return;speak('Primero abre una radiografía.');return;} if(/(?:\bacerca(?:r)?\b|\bagranda(?:r)?\b|\bamplia(?:r)?\b|haz zoom|aumenta(?:r)? (?:el )?zoom|zoom mas|mas zoom)/.test(q)){if(window.DentiRadiology&&DentiRadiology.zoomBy(0.35))return;speak('Primero abre una radiografía.');return;}
 if(/(?:\baleja(?:r)?\b|\breduce|reducir|\bdisminuye|disminuir|quita(?:r)?(?: el)? zoom|reduce(?: el)? zoom|zoom menos|zoom mas pequen|zoom mas pequeñ|menos zoom)/.test(q)){if(window.DentiRadiology&&DentiRadiology.zoomBy(-0.35))return;speak('Primero abre una radiografía.');return;}
 if(/^(confirmar|confirmar accion|confirmar accion por voz)$/.test(q)){
  if(!pendingAction){speak('No hay una acción pendiente.');return;}
  const action=pendingAction;pendingAction=null;
  if(typeof action.run==='function'){action.run();speak('Odontograma actualizado. Revisa la pieza y guarda la historia clínica para conservar los cambios.');return;}
  if(!action.isConnected||!visible(action)){speak('La acción ya no está disponible.');return;}
  action.click();speak('Acción ejecutada. Verifica el resultado en pantalla.');return;
 }
 if(/^(cancelar|cancelar accion|no confirmar)$/.test(q)){pendingAction=null;speak('Acción cancelada.');return;}
 // Radiografías: abre la imagen correcta incluso si el paciente se seleccionó desde otro módulo.
 const radiograph=q.match(/^(?:abre|muestra|ver|abre la|muestra la) (?:la )?radiografia (panoramica|cefalometrica|periapical)(?: (?:del|de la) paciente (.+)| de este paciente)?$/);
 if(radiograph){
  const type={panoramica:'panoramic',cefalometrica:'cephalometric',periapical:'periapical'}[radiograph[1]];
  let person=null;
  if(radiograph[2]){const matches=await findPatient(radiograph[2].trim());if(matches.length!==1){speak(matches.length?'Encontré varios pacientes. Di el nombre completo.':'No encontré ese paciente.');return;}person=matches[0];}
  else if(window.DentiContext)person=DentiContext.getActive();
  if(!person){speak('Primero indica el nombre del paciente o selecciona su ficha.');return;}
  if(location.pathname.includes('/apps/pacientes/')&&window.DentiPatientRadiology){const opened=await window.DentiPatientRadiology.openForPatient(person,type);speak(opened?'Abriendo la radiografía solicitada.':'Este paciente aún no tiene una radiografía de ese tipo. Puedes añadirla en su ficha.');return;}
  if(window.DentiContext)DentiContext.setActive(person);sessionStorage.setItem('dentiapp2.radiologyRequest',JSON.stringify({patient:person,type}));go('/apps/pacientes/index.html?dentiTab=clinical');return;
 }
 if(/^(?:enumera|numera|muestra) (?:los )?(?:dientes|piezas(?: dentarias)?)(?: o (?:las )?piezas(?: dentarias)?)?(?: en| de)?(?: esa| esta)? radiografia?$/.test(q)){
  if(window.DentiRadiology&&window.DentiRadiology.enumerate()){speak('Mostré la guía FDI. Verifica cada pieza directamente en la radiografía.');return;}
  speak('Primero abre una radiografía del paciente.');return;
 }
 const radiographTooth=q.match(/^(?:agranda|amplia|acerca|enfoca) (?:la imagen de |la zona de la |la zona |la )?(?:pieza|diente) (\d{2})$/);
 if(radiographTooth){
  if(window.DentiRadiology&&window.DentiRadiology.focusTooth(radiographTooth[1])){return;}
  speak('Primero abre una radiografía para ampliar una pieza.');return;
 }
if(/^(?:abre|abrir|crea|crear|inicia|iniciar|empieza|empezar|nueva|nuevo)?\s*(?:una\s+|un\s+)?(?:nueva historia(?: clinica)?|nueva ficha(?: clinica)?|nuevo paciente)$/.test(q)){ if(location.pathname.includes('/apps/pacientes/')&&typeof window.createNewPatientFromDirectory==='function'){ pendingAction=null;window.createNewPatientFromDirectory();speak('Abriendo nueva ficha clínica.');return; } sessionStorage.setItem('dentiapp2.newPatientRequest','1');go('/apps/pacientes/index.html?dentiTab=clinical');return; } if(/(?:presupuesto|cotizacion).*(?:odontograma|hallazgo)|(?:odontograma|hallazgo).*(?:presupuesto|cotizacion)/.test(q) && typeof window.dentiVoiceCreateBudgetFromOdontogram==='function'){ const clearExisting=/\bnuevo\b|\bdesde cero\b|\blimpia\b/.test(q); const res=window.dentiVoiceCreateBudgetFromOdontogram({clearExisting});speak(res.message);return; } const apptCmd=q.match(/(?:agenda|agendar|crea|crear|genera|generar|programa|programar|pon)\s+(?:una\s+)?cita\b(.*)$/); if(apptCmd && typeof window.dentiVoiceCreateAppointment==='function'){ const rest=apptCmd[1].trim(); const d=new Date(); if(/\bpasado manana\b/.test(rest))d.setDate(d.getDate()+2); else if(/\bmanana\b/.test(rest))d.setDate(d.getDate()+1); const dateMatch=rest.match(/(\d{4}-\d{2}-\d{2})/); const date=dateMatch?dateMatch[1]:(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')); let time='10:00'; const tm=rest.match(/(?:a las|alas|hora)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm|de la manana|de la tarde|de la noche)?/); if(tm){let h=Number(tm[1]);const min=tm[2]||'00';const mer=(tm[3]||'').trim();if((mer==='pm'||mer==='de la tarde'||mer==='de la noche')&&h<12)h+=12;if((mer==='am'||mer==='de la manana')&&h===12)h=0;time=String(h).padStart(2,'0')+':'+min;} const reasonM=rest.match(/(?:por|motivo(?: de)?)\s+(.+)$/); const reason=reasonM?reasonM[1].trim():'Control odontológico'; const nameM=rest.match(/(?:para|de|del paciente)\s+([a-zñ ]+?)(?=\s+(?:hoy|manana|pasado|el|a las|alas|por|motivo|$))/); const patientName=nameM?nameM[1].trim():''; const res=await window.dentiVoiceCreateAppointment({patientName,date,time,reason});speak(res.message);return; } // Agregar ítems directamente al presupuesto por voz: ej. "agregale al presupuesto 5 restauraciones con resina a 50 soles cada uno"
const budgetCmd=q.match(/(?:agrega(?:le|r)?|anade(?:le|r)?|añade(?:le|r)?|pon(?:le|er)?|incluye|incluir|mete(?:r)?|suma(?:r)?)(?:\s+(?:al|en el|a la|en))?\s+(?:presupuesto|cotizacion)(?:\s+de este paciente)?\s+(.+)$/);
const budgetCmd2=!budgetCmd && q.match(/(?:agrega(?:le|r)?|anade(?:le|r)?|añade(?:le|r)?|pon(?:le|er)?|incluye|incluir)\s+(.+?)\s+(?:al|en el)\s+(?:presupuesto|cotizacion)/);
const rawBudget=(budgetCmd&&budgetCmd[1])||(budgetCmd2&&budgetCmd2[1])||'';
if(rawBudget && typeof window.dentiVoiceAddBudgetItem==='function'){
 const wordNums={un:1,uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,quince:15,veinte:20,veinticinco:25,treinta:30,cuarenta:40,cincuenta:50,sesenta:60,setenta:70,ochenta:80,noventa:90,cien:100,ciento:100};
 let text=rawBudget.trim();
 let qty=1;
 const qm=text.match(/^(\d+|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte)\s+(.+)$/);
 if(qm){qty=Number(qm[1])||wordNums[qm[1]]||1;text=qm[2].trim();}
 let price=NaN;
 const pm=text.match(/(?:a|en|por|precio(?: de)?)\s+(?:s\s*\/\s*)?(\d+(?:[.,]\d{1,2})?|cincuenta|sesenta|setenta|ochenta|noventa|cien|veinte|treinta|cuarenta)(?:\s+(?:soles?|dolares?|pesos?))?(?:\s+(?:cada\s+un[oa]|c\/u|por\s+unidad|la\s+unidad))?\s*$/);
 if(pm){price=Number(String(pm[1]).replace(',','.'))||wordNums[pm[1]];text=text.slice(0,pm.index).trim();}
 const tm=text.match(/(?:piezas?|dientes?)\s+([\d ,y]+)$/);
 let toothNumbers='';
 if(tm){toothNumbers=tm[1].replace(/\s+y\s+/g,',').replace(/\s+/g,',').replace(/,+/g,', ').trim();text=text.slice(0,tm.index).trim();}
 const res=window.dentiVoiceAddBudgetItem({description:text,qty,price,toothNumbers});
 speak(res.message);return;
}
 
 // Registro directo por voz del odontograma: una o varias piezas en una sola orden.
 if(/(?:pieza|diente|empieza)\s|\b(?:caries|endodoncia|obturacion|resina|extraido|ausente|corona|pulpotomia|pulpectomia|sellante|remanente radicular|conducto|curacion|restauracion|empaste|calza|exodoncia|bucal|labial|mesial|distal|oclusal|vestibular|palatina|lingual)\b/.test(q) && typeof window.dentiVoicePrepareOdontogramBatch==='function'){
  const prepared=window.dentiVoicePrepareOdontogramBatch(q);
  if(prepared&&prepared.ok){
   pendingAction=null;
   prepared.commit();
   speak(prepared.message+' Los cambios ya se aplicaron al odontograma. Guarda la historia clínica para conservarlos.');
   return;
  }
  if(prepared&&prepared.message){speak(prepared.message);return;}
 }
 // Normaliza órdenes habladas con artículos y variantes naturales:
 // "abre la agenda", "Denti, abre agenda", "quiero ir a la agenda", etc.
 const routeCommand=q.replace(/^(?:por favor )?(?:abre|abrir|habre|habrir|muestra|mostrar|entra(?:r)? (?:a la|al|a)|ingresa(?:r)? (?:a la|al|a)|ve (?:a la|al|a)|ir (?:a la|al|a)|llevame (?:a la|al|a)|ponme en|quiero ver|quiero entrar (?:a la|al|a)|quiero ir (?:a la|al|a)|quiero abrir|accede (?:a la|al|a)|acceder (?:a la|al|a))\s+/,'')
   .replace(/^(?:(?:el|la|los|las|un|una)\s+)/,'').trim();
 const route=routes.find(r=>r.keys.some(k=>{
   const key=norm(k);
   return routeCommand===key || routeCommand.startsWith(key+' ') ||
     q===key;
 }));
 if(route && location.pathname.includes('/apps/pacientes/') && route.url.includes('dentiTab=') && typeof window.switchTab==='function'){
  const tab=new URL(route.url,'https://local').searchParams.get('dentiTab');
  if(tab){pendingAction=null;window.switchTab(tab);speak('Abriendo '+route.label+'.');return;}
 }
 if(route){pendingAction=null;speak('Abriendo '+route.label+'.');go(route.url);return;}
 const historyPatient=q.match(/^(?:abre|abrir|muestra|mostrar|entra(?:r)? a|ingresa(?:r)? a|ve a|ir a|ver) (?:la )?historia(?: clinica)?(?: del paciente| de la paciente| de)? (.+)$/);
 const patientMatch=historyPatient||q.match(/^(?:busca(?:r)?|encuentra|localiza|selecciona|ingresa(?:r)? a(?: la ficha(?: clinica)? de)?|abre(?: la)?(?: ficha(?: clinica)?| odontograma| expediente)? de(?:l| la)?(?: paciente)?|entra(?:r)? a(?: la ficha(?: clinica)? de)?|ir al paciente|abre(?: al)? paciente|ver(?: al)? paciente)\s+(?:al\s+)?(?:paciente\s+)?(.+)$/);
 if(patientMatch){
  const name=patientMatch[1].replace(/^(?:al paciente|del paciente|de la paciente|a la paciente|la paciente|el paciente|paciente|del|de la|de|al|a la|a)\s+/,'').trim();
  if(!name || /^(?:este|esta|ese|esa|presupuesto|presupuestos|agenda|citas|odontograma|ortodoncia|cefalometria|historia|auditoria|inicio|panel|ficha)$/.test(name))return;
  const matches=await findPatient(name);
  if(matches.length===1){const p=matches[0];DentiContext.setActive(p);pendingAction=null;if(historyPatient){speak('Paciente '+p.name+' seleccionado. Abriendo su historia clínica.');go('/apps/historia/index.html');}else if(location.pathname.includes('/apps/pacientes/')&&typeof window.loadPatientFromLocal==='function'){window.loadPatientFromLocal(p.id);if(typeof window.switchTab==='function')window.switchTab('clinical');speak('Paciente '+p.name+' abierto en su ficha clínica.');}else{speak('Paciente '+p.name+' seleccionado. Abriendo su ficha clínica.');go('/apps/pacientes/index.html');}return;}
  if(matches.length>1){speak('Encontré varios pacientes. Escribe el nombre completo para distinguirlos: '+matches.slice(0,4).map(x=>x.name).join(', '));return;}
  speak('No encontré un paciente con ese nombre. Comprueba que esté registrado.');return;
 }
 const searchIntent=q.match(/^(?:escribe|filtra|buscar en|busca en)\s+(.+)$/);
 if(searchIntent){
  const value=searchIntent[1].trim();
  const fields=[...document.querySelectorAll('input[type="search"],input[placeholder],input[aria-label]')].filter(visible).filter(el=>/buscar|busca|search|paciente/i.test(norm([el.placeholder,el.getAttribute('aria-label'),el.id].join(' '))));
  if(fields.length===1){fields[0].focus();fields[0].value=value;fields[0].dispatchEvent(new Event('input',{bubbles:true}));fields[0].dispatchEvent(new Event('change',{bubbles:true}));speak('He escrito '+value+' en el buscador visible.');return;}
  if(fields.length>1){speak('Hay varios buscadores en esta pantalla. Indica el módulo o utiliza el campo de búsqueda.');return;}
 }
 const sectionIntent=q.match(/^(?:abre|muestra|ve a|entra a) (?:la )?(?:seccion|apartado|pestana|panel) (.+)$/);
 if(sectionIntent){
  const target=norm(sectionIntent[1]);
  const nodes=[...document.querySelectorAll('h1,h2,h3,h4,[data-clinical-nav],button,a,[role=tab]')].filter(visible);
  const exact=nodes.filter(el=>norm(el.innerText||el.textContent||el.getAttribute('aria-label')||'')===target);
  const exactTabs=exact.filter(el=>el.matches('[role=tab],[data-clinical-nav],nav button'));
  const partial=nodes.filter(el=>norm(el.innerText||el.textContent||el.getAttribute('aria-label')||'').includes(target));
  const partialTabs=partial.filter(el=>el.matches('[role=tab],[data-clinical-nav],nav button'));
  const found=exactTabs.length?exactTabs:exact.length?exact:partialTabs.length?partialTabs:partial;
  if(found.length===1){const el=found[0];el.scrollIntoView({behavior:'smooth',block:'center'});if(el.matches('button,a,[role=tab]')){if(/eliminar|borrar|anular|suprimir|delete|remove|destruir/i.test(actionLabel(el))){askConfirmation(el);}else{el.click();speak('Abriendo '+(el.innerText||target)+'.');}}else speak('Mostrando la sección '+(el.innerText||target));return;}
  speak(found.length?'Hay varias secciones con ese nombre. Sé más específico.':'No encontré esa sección en este módulo.');return;
 }
 if(q.includes('calcula')||q.includes('recalcula')){
  const tasks=[];if(typeof window.calculatePermanent==='function')tasks.push(window.calculatePermanent);if(typeof window.calculateBoltonAuto==='function')tasks.push(window.calculateBoltonAuto);
  if(tasks.length){tasks.forEach(fn=>fn());speak('He actualizado los cálculos disponibles de ortodoncia. Revisa los resultados.');return;}
  speak('En este módulo los resultados se actualizan al modificar los datos. No encontré un cálculo manual disponible.');return;
 }
 const target=cleanIntent(q);
 const all=[...document.querySelectorAll('button,a,[role=button],[role=tab]')].filter(visible);
 const exactC=all.filter(el=>{const l=actionLabel(el);return l===q||l===target;});
 const partialC=all.filter(el=>{const l=actionLabel(el);return target.length>2&&l.includes(target);});
 const navC=partialC.filter(el=>el.matches('[role=tab],[data-clinical-nav],nav button'));
 const candidates=exactC.length?exactC:navC.length?navC:partialC;
 if(candidates.length===1){const el=candidates[0];if(/eliminar|borrar|anular|suprimir|delete|remove|destruir/i.test(actionLabel(el))){askConfirmation(el);return;}el.click();speak('Acción ejecutada: '+(el.innerText||el.getAttribute('aria-label')||'comando')+'.');return;}
 if(candidates.length>1){speak('Hay varias acciones con ese nombre. Necesito que indiques cuál módulo o sección.');return;}
 speak('No reconozco esa orden en este módulo. Prueba: abre agenda, abre historia del paciente, abre la sección odontograma, calcula Bolton o indica el nombre exacto de un botón.');
}
wrap.querySelector('#denti-voice-send').onclick=()=>execute(input.value);
input.addEventListener('keydown',e=>{if(e.key==='Enter')execute(input.value);});
wrap.querySelector('#denti-voice-toggle').addEventListener('contextmenu',e=>e.preventDefault());
function armSilenceStop(){clearTimeout(silenceTimer);silenceTimer=setTimeout(()=>{wakeArmed=false;manualCapture=false;if(listening)status.textContent='En espera. Di «Denti» para volver a activarme.';},5000);}
function start(){
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR){speak('El reconocimiento manos libres no está disponible en este navegador. Puedes escribir la orden.');return;}
 if(listening){recognition.stop();return;}
 clearTimeout(restartTimer);recognition=new SR();recognition.lang='es-PE';recognition.continuous=true;recognition.interimResults=true;recognition.maxAlternatives=5;
 recognition.onstart=()=>{listening=true;status.textContent='Escuchando. Puedes decir «Denti» o «Dente» y luego tu orden.';wrap.querySelector('#denti-voice-toggle').classList.add('is-listening');};
 recognition.onresult=e=>{
  for(let i=e.resultIndex;i<e.results.length;i++){
   if(wakeArmed||manualCapture)armSilenceStop();
   const result=e.results[i];if(!result.isFinal){const interimTxt=norm(result[0]&&result[0].transcript||'');if(interimTxt && Date.now()>=ignoreUntil && /(?:^|\b)(?:oye\s+)?dent[iey](?:s|n)?\b/.test(interimTxt)){if(!wakeArmed){wakeArmed=true;panel.hidden=false;status.textContent='Te escucho… dime tu orden (5 s en silencio).';}armSilenceStop();}continue;}
   const alternatives=[];for(let a=0;a<result.length;a++)alternatives.push(norm(result[a].transcript));
   const spoken=alternatives.find(x=>x.length>0)||'';
   if(!spoken)continue;
if(Date.now()<ignoreUntil)continue;
if(spoken===lastCmd && Date.now()-lastCmdAt<2500)continue;
lastCmd=spoken;lastCmdAt=Date.now();lastAlternatives=alternatives;
   if(manualCapture){manualCapture=false;clearTimeout(silenceTimer);input.value=spoken;execute('Denti '+spoken,false);continue;}
   let wake=null;for(const alt of alternatives){const m=alt.match(/(?:^|\b)(?:oye\s+)?dent[iey](?:s|n)?(?:\b|[ ,]*)(.*)$/);if(m){wake=m;break;}}
   if(wake){
    const command=(wake[1]||'').trim();
    if(command){wakeArmed=false;clearTimeout(wakeTimer);input.value='Denti '+command;execute(input.value);}
    else{wakeArmed=true;panel.hidden=false;clearTimeout(wakeTimer);wakeTimer=setTimeout(()=>{wakeArmed=false;},5000);status.textContent='Te escucho. Dime tu orden (me detendré tras 5 s en silencio).';}
    continue;
   }
   if(wakeArmed){wakeArmed=false;clearTimeout(wakeTimer);clearTimeout(silenceTimer);input.value='Denti '+spoken;execute(input.value);}
  }
 };
 recognition.onerror=e=>{if(e.error==='not-allowed'||e.error==='service-not-allowed'){autoWakeEnabled=false;status.textContent='El navegador bloqueó el micrófono. Permite el acceso para usar el modo manos libres.';}else if(e.error==='audio-capture'){status.textContent='No se detectó ningún micrófono. Conecta o selecciona un micrófono e inténtalo de nuevo.';}else if(e.error==='network'){status.textContent='Error de red en el servicio de voz. Verifica tu conexión e inténtalo de nuevo.';}else if(e.error!=='no-speech'&&e.error!=='aborted'){status.textContent='No pude reconocer el audio. Mantén esta pestaña abierta e inténtalo de nuevo.';}};
 recognition.onend=()=>{listening=false;wrap.querySelector('#denti-voice-toggle').classList.remove('is-listening');if(autoWakeEnabled && !document.hidden)restartTimer=setTimeout(()=>{try{recognition.start();}catch(e){}},600);};
 try{recognition.start();}catch(e){status.textContent='No se pudo iniciar el micrófono. Comprueba los permisos del navegador.';}
}
wrap.querySelector('#denti-voice-mic').addEventListener('click',()=>{if(listening){manualCapture=false;autoWakeEnabled=false;recognition?.stop();status.textContent='Micrófono detenido.';}else{manualCapture=true;autoWakeEnabled=true;start();}});
function autoArmWake(){
 if(listening||!autoWakeEnabled)return;
 start();
}
setTimeout(autoArmWake,600);
['pointerdown','keydown'].forEach(ev=>window.addEventListener(ev,()=>{if(!listening&&autoWakeEnabled)autoArmWake();},{passive:true}));
 window.DentiVoice=Object.freeze({execute,start});
})();
