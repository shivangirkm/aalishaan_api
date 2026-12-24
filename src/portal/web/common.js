const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], root=$('#app'),dlg=$('dialog');
const buyer=document.body.classList.contains('buyer'),sessionKey=buyer?'ag-visitor':'ag-staff';
let token=sessionStorage.getItem(sessionKey)||'',showTimer;
function session(value=''){token=value;if(value)sessionStorage.setItem(sessionKey,value);else sessionStorage.removeItem(sessionKey)}
const e=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const price=x=>'₹'+(x>=1e7?+(x/1e7).toFixed(2)+' Cr':x>=1e5?+(x/1e5).toFixed(2)+' L':Number(x).toLocaleString('en-IN'));
const categories={apartment:'Apartments',shop:'Commercial shops',plot:'Residential plots',industrial:'Industrial land'};
const icon=n=>'<svg class="ic" aria-hidden="true" viewBox="0 0 24 24">'+icons[n]+'</svg>';
const logo='<a class="logo" href="'+(buyer?'/homes/':'/admin/')+'"><svg width="36" height="38" viewBox="0 0 40 42" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 37V17L20 3l17 14v20h-6V20L20 11 9 20v17h6V24l5-5 5 5v13h-5M26 4h8v7"/></svg>Aalishaan Ghar</a>';
const button=(action,label,ic='',cls='btn',attrs='')=>'<button type="button" data-action="'+action+'" class="'+cls+'" '+attrs+'>'+(ic?icon(ic):'')+label+'</button>';
const opts=(xs,v)=>xs.map(x=>'<option value="'+e(x[0])+'" '+(String(x[0])===String(v)?'selected':'')+'>'+e(x[1])+'</option>').join('');
const field=(key,title,v='',attrs='required')=>'<label>'+e(title)+'<input name="'+key+'" value="'+e(v)+'" '+attrs+'></label>';
const select=(key,title,xs,v,attrs='')=>'<label>'+title+'<select name="'+key+'" '+attrs+'>'+opts(xs,v)+'</select></label>';
function notify(text){const n=$('#notice');n.textContent=text;n.hidden=false;clearTimeout(showTimer);showTimer=setTimeout(()=>n.hidden=true,4500)}
const media=v=>typeof v==='string'&&/^(https:\/\/|\/media\/)/i.test(v)?e(v):'/portal-assets/villa.jpg';
const img=(src,cls='')=>'<img alt="" class="'+cls+'" src="'+media(src)+'">';
document.addEventListener('error',event=>{const el=event.target;if(el.tagName==='IMG'&&!el.src.endsWith('/portal-assets/villa.jpg')){el.src='/portal-assets/villa.jpg';el.title='Preview unavailable · sample image'}},true);
function modal(title,body){dlg.innerHTML='<div class="between"><h2>'+e(title)+'</h2>'+button('close','','x','round','aria-label="Close"')+'</div>'+body+'<p class="error"></p>';if(!dlg.open)dlg.showModal()}
async function api(path,method='GET',payload,withMeta=false){
 const headers={};if(token)headers.Authorization='Bearer '+token;
 const file=payload instanceof File;
 if(payload)headers['Content-Type']=file?payload.type:'application/json';
 let res,data;
 try{res=await fetch('/api/v1/'+path,{headers,method,body:file?payload:JSON.stringify(payload),signal:AbortSignal.timeout(file?90000:20000)});data=await res.json()}catch{throw Error('Connection interrupted. Check the server and refresh before retrying a save.')}
 if(res.status===401&&token){session();dlg.close();location.reload();throw Error('Sign in again.')}
 if(!res.ok||!data.status){
 const fields=Object.entries(data.error?.fields||{}).map(([k,v])=>k+' — '+v).join(' ');
 throw Error(fields||data.message||'Request failed.');
 }
 return withMeta?data:data.data;
}
function failure(err){const box=dlg.open?dlg.querySelector('.error'):root.querySelector('.error');if(box){box.textContent=err.message;box.scrollIntoView({block:'nearest'})}else notify(err.message)}
document.addEventListener('click',async ev=>{
 const btn=ev.target.closest('button[data-action]');if(!btn)return;
 if(btn.dataset.action==='close'){dlg.close();return}
 btn.disabled=true;try{await act(...btn.dataset.action.split(':'))}catch(err){failure(err)}finally{btn.disabled=false}
});
document.addEventListener('submit',async ev=>{
 ev.preventDefault(); const f=ev.target;if(f.dataset.saving)return;
 const buttons=[...f.querySelectorAll('button')];f.dataset.saving=1;buttons.forEach(b=>b.disabled=true);
 try{await submit(f,Object.fromEntries(new FormData(f)),ev.submitter?.value)}catch(err){failure(err)}
 finally{buttons.forEach(b=>b.disabled=false);delete f.dataset.saving}
});
const icons={"building-2": "\n  <path d=\"M10 12h4\" />\n  <path d=\"M10 8h4\" />\n  <path d=\"M14 21v-3a2 2 0 0 0-4 0v3\" />\n  <path d=\"M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2\" />\n  <path d=\"M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16\" />\n", "map-pin": "\n  <path d=\"M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0\" />\n  <circle cx=\"12\" cy=\"10\" r=\"3\" />\n", "users": "\n  <path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\" />\n  <path d=\"M16 3.128a4 4 0 0 1 0 7.744\" />\n  <path d=\"M22 21v-2a4 4 0 0 0-3-3.87\" />\n  <circle cx=\"9\" cy=\"7\" r=\"4\" />\n", "messages-square": "\n  <path d=\"M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z\" />\n  <path d=\"M20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1\" />\n", "settings": "\n  <path d=\"M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915\" />\n  <circle cx=\"12\" cy=\"12\" r=\"3\" />\n", "external-link": "\n  <path d=\"M15 3h6v6\" />\n  <path d=\"M10 14 21 3\" />\n  <path d=\"M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6\" />\n", "log-out": "\n  <path d=\"m16 17 5-5-5-5\" />\n  <path d=\"M21 12H9\" />\n  <path d=\"M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4\" />\n", "menu": "\n  <path d=\"M4 5h16\" />\n  <path d=\"M4 12h16\" />\n  <path d=\"M4 19h16\" />\n", "chevron-right": "\n  <path d=\"m9 18 6-6-6-6\" />\n", "chevron-left": "\n  <path d=\"m15 18-6-6 6-6\" />\n", "plus": "\n  <path d=\"M5 12h14\" />\n  <path d=\"M12 5v14\" />\n", "search": "\n  <path d=\"m21 21-4.34-4.34\" />\n  <circle cx=\"11\" cy=\"11\" r=\"8\" />\n", "circle-check": "\n  <circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <path d=\"m16 9-5.5 5.5L8 12\" />\n", "file-pen-line": "\n  <path d=\"M14.364 13.634a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506l4.013-4.009a1 1 0 0 0-3.004-3.004z\" />\n  <path d=\"M14.487 7.858A1 1 0 0 1 14 7V2\" />\n  <path d=\"M20 19.645V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l2.516 2.516\" />\n  <path d=\"M8 18h1\" />\n", "pencil": "\n  <path d=\"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z\" />\n  <path d=\"m15 5 4 4\" />\n", "check": "\n  <path d=\"M20 6 9 17l-5-5\" />\n", "arrow-left": "\n  <path d=\"m12 19-7-7 7-7\" />\n  <path d=\"M19 12H5\" />\n", "arrow-right": "\n  <path d=\"M5 12h14\" />\n  <path d=\"m12 5 7 7-7 7\" />\n", "heart": "\n  <path d=\"M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5\" />\n", "eye": "\n  <path d=\"M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0\" />\n  <circle cx=\"12\" cy=\"12\" r=\"3\" />\n", "x": "\n  <path d=\"M18 6 6 18\" />\n  <path d=\"m6 6 12 12\" />\n", "refresh-cw": "\n  <path d=\"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8\" />\n  <path d=\"M21 3v5h-5\" />\n  <path d=\"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16\" />\n  <path d=\"M8 16H3v5\" />\n", "upload": "\n  <path d=\"M12 3v12\" />\n  <path d=\"m17 8-5-5-5 5\" />\n  <path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" />\n", "scan": "\n  <path d=\"M3 7V5a2 2 0 0 1 2-2h2\" />\n  <path d=\"M17 3h2a2 2 0 0 1 2 2v2\" />\n  <path d=\"M21 17v2a2 2 0 0 1-2 2h-2\" />\n  <path d=\"M7 21H5a2 2 0 0 1-2-2v-2\" />\n", "lock-keyhole": "\n  <circle cx=\"12\" cy=\"16\" r=\"1\" />\n  <rect x=\"3\" y=\"10\" width=\"18\" height=\"12\" rx=\"2\" />\n  <path d=\"M7 10V7a5 5 0 0 1 10 0v3\" />\n", "phone": "\n  <path d=\"M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384\" />\n", "buildings": "\n  <path d=\"M10 12h4\" />\n  <path d=\"M10 8h4\" />\n  <path d=\"M14 21v-3a2 2 0 0 0-4 0v3\" />\n  <path d=\"M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2\" />\n  <path d=\"M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16\" />\n"};
