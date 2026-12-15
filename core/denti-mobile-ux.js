/* DentiApp · navegación rápida con el pulgar */
(()=>{
 if(window.__dentiMobileUXInstalled)return;window.__dentiMobileUXInstalled=true;
 const script=document.currentScript,base=new URL('../',script.src);
 const href=p=>new URL(p,base).href;
 const current=location.pathname;
 const items=[
  {label:'Inicio',icon:'⌂',path:'index.html',active:()=>current===new URL('index.html',base).pathname||current===base.pathname},
  {label:'Pacientes',icon:'♙',path:'apps/pacientes/index.html?dentiTab=patients',active:()=>current.includes('/apps/pacientes')&&new URLSearchParams(location.search).get('dentiTab')==='patients'},
  {label:'Agenda',icon:'▦',path:'apps/pacientes/index.html?dentiTab=agenda',active:()=>current.includes('/apps/pacientes')&&new URLSearchParams(location.search).get('dentiTab')==='agenda'},
  {label:'Más',icon:'•••',action:true}
 ];
 const extra=[
  {label:'Ortodoncia',icon:'✦',path:'apps/ortho/index.html'},
  {label:'Cefalometría',icon:'◉',path:'apps/cefalometria/index.html'},
  {label:'Historia clínica',icon:'▤',path:'apps/historia/index.html'},
  {label:'Auditoría',icon:'✓',path:'apps/auditoria/index.html'}
 ];
 const dock=document.createElement('nav');dock.className='dn-mobile-dock';dock.setAttribute('aria-label','Navegación rápida');
 const moreButton=()=>dock.querySelector('[aria-haspopup=dialog]');
 const backdrop=document.createElement('div');backdrop.className='dn-mobile-backdrop';
 const sheet=document.createElement('section');sheet.className='dn-mobile-sheet';sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');sheet.setAttribute('aria-label','Más secciones');
 sheet.innerHTML='<div class="dn-sheet-head"><div class="dn-sheet-title">Más secciones</div><button class="dn-sheet-close" type="button" aria-label="Cerrar">×</button></div><div class="dn-sheet-grid"></div>';
 const grid=sheet.querySelector('.dn-sheet-grid');
 extra.forEach(item=>{const a=document.createElement('a');a.className='dn-sheet-link';a.href=href(item.path);a.innerHTML='<span aria-hidden="true" style="font-size:19px">'+item.icon+'</span><span>'+item.label+'</span>';grid.append(a);});
 function close(){sheet.classList.remove('is-open');backdrop.classList.remove('is-open');moreButton()?.setAttribute('aria-expanded','false');document.body.style.overflow='';}
 function open(){if(!matchMedia('(max-width:760px)').matches)return;sheet.classList.add('is-open');backdrop.classList.add('is-open');moreButton()?.setAttribute('aria-expanded','true');document.body.style.overflow='hidden';sheet.querySelector('.dn-sheet-close').focus();}
 items.forEach(item=>{const el=document.createElement(item.action?'button':'a');el.className='dn-dock-item';el.innerHTML='<span class="dn-dock-icon" aria-hidden="true">'+item.icon+'</span><span>'+item.label+'</span>';
  if(item.action){el.type='button';el.setAttribute('aria-haspopup','dialog');el.setAttribute('aria-expanded','false');el.addEventListener('click',open);}
  else{el.href=href(item.path);if(item.active())el.setAttribute('aria-current','page');}
  dock.append(el);
 });
 sheet.querySelector('.dn-sheet-close').addEventListener('click',close);backdrop.addEventListener('click',close);
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
 window.addEventListener('resize',()=>{if(!matchMedia('(max-width:760px)').matches)close();});
 document.body.append(backdrop,sheet,dock);
 if(current.includes('/apps/pacientes')&&new URLSearchParams(location.search).get('tab')==='agenda'){const go=()=>{if(typeof window.switchTab==='function')window.switchTab('agenda');};if(document.readyState==='complete')go();else window.addEventListener('load',go,{once:true});}
})();