let data,cfg,tab='projects',page=1,search='',city='',category='',status='',draft,editing,uploading=0,dirty=false;
const admin=(p,...args)=>api('admin/'+p,...args);
const items={projects:['Projects','buildings'],locations:['Locations','map-pin'],leads:['Leads','users'],enquiries:['Enquiries','messages-square'],settings:['Settings','settings']};
const visible=p=>p.published&&p.options>0;
const locations=(arr)=>arr.map(c=>[c.id,c.name]);
const link='<a class="btn" href="/homes/" target="_blank" rel="noopener">'+icon('external-link')+'Customer view</a>';
function login(){
 root.innerHTML='<div class="login"><div class="splash">'+logo+'<div><h1>Every home starts<br>with a listing.</h1><p>Property management · Aalishaan Ghar</p></div></div><div class="panel"><form id="login"><span class="eyebrow">Aalishaan Ghar / Admin</span><h1>Welcome back</h1><p>Sign in to manage your projects and enquiries.</p>'+field('email','Email address','admin@aalishaan.test','required type="email" autocomplete="username"')+field('password','Password','','required type="password" autocomplete="current-password"')+'<p class="error"></p><button class="btn primary">Sign in '+icon('arrow-right')+'</button><a class="text" href="/homes/">Browse as a customer</a></form></div></div>';
}
async function load(){
 if(!token)return login();
 [data,cfg]=await Promise.all([admin('portal/catalogue'),api('config')]);await view();
}
function frame(body){
 root.innerHTML='<aside>'+logo+'<div class="eyebrow">Workspace</div><nav>'+Object.entries(items).map(([id,[label,ic]])=>button('nav:'+id,label,ic,'nav '+(tab===id?'chosen':''))).join('')+'</nav><div class="bottom"><span class="avatar">AG</span><div>Administrator<small>'+ (data.local?'Local workspace':'Management')+'</small></div>'+button('logout','','log-out','round','aria-label="Log out" title="Log out"')+'</div></aside><main><div class="top between"><div class="row">'+button('menu','','menu','round mobile','aria-label="Menu"')+'<span class="muted">Admin</span>'+icon('chevron-right')+items[tab][0]+'</div>'+link+'</div><div class="workspace">'+body+'</div></main>';
 window.scrollTo(0,0)
}
const head=(title,sub,extra='')=>'<div class="between heading"><div><h1>'+title+'</h1><p>'+sub+'</p></div>'+extra+'</div>';
const pager=(n,max)=>'<div class="between pager"><small>'+n+' record'+(n===1?'':'s')+'</small><div class="row">'+button('prev','','chevron-left','round','aria-label="Previous" '+(page<=1?'disabled':''))+'<small>Page '+page+' of '+Math.max(1,Math.ceil(n/max))+'</small>'+button('next','','chevron-right','round','aria-label="Next" '+(page*max>=n?'disabled':''))+'</div></div>';
function table(){
 const rows=data.projects.filter(p=>(!city||p.city_id==city)&&(!category||category===p.category)&&(!status||(status==='live')===visible(p))&&[p.name,p.city,p.area].join(' ').toLowerCase().includes(search.toLowerCase().trim()));
 page=Math.max(1,Math.min(page,Math.ceil(rows.length/8)));
 $('#rows').innerHTML='<div class="tablewrap"><table><thead><tr><th>Project</th><th>Type</th><th>Starting price</th><th>Active options</th><th>Status</th><th></th></tr></thead><tbody>'+rows.slice((page-1)*8,page*8).map(p=>'<tr><td>'+button('edit:'+p.id,img(p.cover)+'<span>'+e(p.name)+'<small>'+e(p.area)+', '+e(p.city)+'</small></span>','','project')+'</td><td>'+categories[p.category]+'</td><td><b>'+price(p.start_price)+'</b></td><td>'+p.options+'</td><td><span class="badge '+(visible(p)?'good':'')+'">'+(visible(p)?'Published':'Draft')+'</span></td><td><div class="row">'+(visible(p)?'<a class="round" title="Preview" target="_blank" rel="noopener" href="/homes/?project='+p.id+'">'+icon('eye')+'</a>':'')+button('edit:'+p.id,'','pencil','round','aria-label="Edit project"')+'</div></td></tr>').join('')+'</tbody></table></div>'+(!rows.length?'<div class="empty">No matching projects. Try another search or add a project.</div>':'')+pager(rows.length,8)
}
async function view(){
 editing=false;dirty=false;
 if(tab==='projects'){
 const live=data.projects.filter(visible);
 frame(head('Projects','Manage listings, pricing and available units.',button('add','Add project','plus','btn primary'))+
 '<div class="stats">'+[['Total projects',data.projects.length,'buildings'],['Published',live.length,'circle-check'],['Drafts',data.projects.length-live.length,'file-pen-line'],['Cities',data.cities.length,'map-pin']].map(([title,n,ic])=>'<div class="stat"><span class="round">'+icon(ic)+'</span><div><small>'+title+'</small><strong>'+n+'</strong></div></div>').join('')+'</div>'+
 '<div class="card flush"><div class="tools"><div class="search">'+icon('search')+'<input aria-label="Search projects" placeholder="Search by project or area" id="q" value="'+e(search)+'"></div>'+select('city','',[['','All cities'],...locations(data.cities)],city,'aria-label="Filter city"')+select('type','',[['','All types'],...Object.entries(categories)],category,'aria-label="Filter category"')+select('status','',[['','All statuses'],['live','Published'],['draft','Drafts']],status,'aria-label="Filter status"')+'</div><div id="rows"></div></div>');
 $('#q').oninput=ev=>{search=ev.target.value;page=1;table()};
 for(const x of $$('.tools select'))x.onchange=()=>{city=$('[name=city]').value;status=$('[name=status]').value;category=$('[name=type]').value;page=1;table()};table();
 }else if(tab==='locations'){
 frame(head('Locations','Choose a city and add the areas you serve.',button('city','Add city','plus','btn primary'))+'<div class="locations">'+data.cities.map(c=>'<section class="card"><div class="between"><h2>'+e(c.name)+'</h2>'+button('city:'+c.id,'','pencil','round','title="Rename city"')+'</div>'+data.areas.filter(a=>a.city_id===c.id).map(a=>'<div class="between line"><span>'+e(a.name)+'</span>'+button('area:'+c.id+':'+a.id,'','pencil','round','title="Rename area"')+'</div>').join('')+button('area:'+c.id,'Add area','plus','text')+'</section>').join('')+'</div>')
 }else if(tab==='settings'){
 frame(head('Business details','These contacts appear in the customer view.')+'<form class="card narrow" id="settings">'+field('brand','Display name',cfg.brand)+field('phone','Mobile number',cfg.phone,'type="tel" placeholder="+91 followed by 10 digits"')+field('instagram','Instagram URL',cfg.instagram,'type="url"')+field('facebook','Facebook URL',cfg.facebook,'type="url"')+'<p class="error"></p><button class="btn primary">Save details</button></form>')
 }else{
 const inbox=tab==='enquiries';
 const out=await admin(tab+'?page='+page+'&limit=15','GET',undefined,true);
 frame(head(items[tab][0],inbox?'Customers who asked for a callback.':'Interest recorded after mobile verification.',button('refresh','Refresh','refresh-cw'))+'<div class="card flush"><div class="tablewrap"><table><thead><tr><th>Customer</th><th>Project</th><th>'+(inbox?'Message':'City')+'</th><th>Date</th><th>Status</th></tr></thead><tbody>'+out.data.map(x=>'<tr><td><b>'+e(x.name)+'</b><small><a href="tel:'+e(x.mobile)+'">'+e(x.mobile)+'</a></small></td><td>'+e(x.project)+'<small>'+e(x.label)+'</small></td><td class="msg">'+e(inbox?x.message:x.city)+'</td><td>'+new Date(x.created_at).toLocaleDateString('en-IN')+'</td><td>'+select(x.id,'',[inbox?'requested':'new','contacted','closed'].map(v=>[v,v]),x.status,'aria-label="Follow-up status"')+'</td></tr>').join('')+'</tbody></table></div>'+(out.data.length?'':'<div class="empty">No '+tab+' yet.</div>')+pager(out.meta.total,15)+'</div>');
 for(const s of $$('td select'))s.onchange=async()=>{s.disabled=true;try{await admin(tab+'/'+s.name,'PATCH',{status:s.value});notify('Status updated')}catch(err){failure(err);await view()}finally{s.disabled=false}}
 }
}
const num='required type="number" min="1" max="1000000000000"';
const areaOptions=id=>locations(data.areas.filter(x=>x.city_id==id));
const fileInput=(name,label,value,video=false,required=false)=>'<div class="file"><label>'+label+'<input name="'+name+'" value="'+e(value)+'" placeholder="https://… or /media/…" '+(required?'required':'')+'></label>'+(data.local?'<label class="btn upload">'+icon('upload')+'Upload<input type="file" aria-label="Upload '+label+'" accept="'+(video?'video/mp4':'image/png,image/jpeg,image/webp')+'"></label>':'')+'</div>';
const multi=(k,label,v,attrs='')=>'<label>'+label+'<textarea name="'+k+'" rows="3" '+attrs+'>'+e(v)+'</textarea></label>';
const toggle=(name,label,value)=>'<label class="toggle"><input type="checkbox" name="'+name+'" '+(value?'checked':'')+'>'+label+'</label>';
function optionRow(u={}){
 const kind=$('[name=category]').value;
 const el=document.createElement('section');el.className='unit';el.dataset.key=u.id||'';
 el.innerHTML='<div class="between">'+toggle('active','Active option',u.active!==false)+(u.id?'<small>ID '+u.id+'</small>':button('remove','Remove','x','text'))+'</div><div class="grid">'+
 field('label','Option name',u.label,'required maxlength="100" placeholder="'+({apartment:'3 BHK',shop:'Shop G-01',plot:'150 sq yd',industrial:'2 acres'}[kind])+'"')+
 (kind==='apartment'?field('bhk','Bedrooms',u.bhk??2,'type="number" required min="1" max="20"'):kind==='shop'?field('floor_no','Floor (ground = 0)',u.floor_no??0,'type="number" required min="-5" max="200"')+field('unit_no','Shop number',u.unit_no,'required maxlength="100"'):'')+
 field('size_value','Area',u.size_value,'type="number" required min="0.01" step="any"')+select('size_unit','Measurement',['sq ft','sq yd','acre'].map(v=>[v,v]),u.size_unit||({plot:'sq yd',industrial:'acre'}[kind]||'sq ft'))+
 field('price','Exact price (₹)',u.price,num)+field('available','Available count',u.available??1,'required type="number" min="0" max="100000"')+'</div>'+fileInput('plan_url','Layout plan',u.plan_url,false,true);
 $('#units').append(el);
 const rm=el.querySelector('[data-action=remove]');if(rm){rm.removeAttribute('data-action');rm.onclick=()=>{el.remove();dirty=true;sync()}}
 sync();
}
function sync(){
 const f=$('#editor');if(!f)return;
 const get=k=>f.querySelector('[name='+k+']');
 const active=$$('.unit [name=active]:checked').length;
 if(!draft.id)get('category').disabled=!!$('.unit');
 $('#preview').innerHTML=img(get('photos').value.trim().split('\n')[0])+'<div class="inner"><span class="eyebrow">'+categories[get('category').value]+'</span><h2>'+e(get('name').value||'Project name')+'</h2><p>'+e(get('area_id').selectedOptions[0]?.textContent||'Choose area')+', '+e(get('city').selectedOptions[0]?.textContent)+'</p><h3>From '+price(+get('start_price').value)+'</h3><small>'+active+' active options</small></div>';
}
function editor(d){
 editing=true;dirty=false;draft=d;
 const c=data.areas.find(a=>a.id===d.area_id)?.city_id||city||data.cities[0]?.id;
 if(!c){tab='locations';notify('Create a city and area first.');return view()}
 frame(button('cancel','Projects','arrow-left','text')+head(d.id?'Edit project':'New project','Save a draft or publish with at least one active option.')+
 '<form id="editor"><div class="editing"><div class="stack"><section class="card"><h2>Project information</h2>'+field('name','Project name',d.name,'required maxlength="100"')+
 '<div class="grid">'+select('city','City',locations(data.cities),c)+select('area_id','Area',areaOptions(c),d.area_id,'required')+select('category','Property type',Object.entries(categories),d.category,d.id?'disabled':'')+select('stage','Status',cfg.stages.map(x=>[x,x]),d.stage)+'</div>'+
 field('start_price','Public starting price (₹)',d.start_price,num)+multi('description','Description',d.description,'required maxlength="3000"')+toggle('featured','Feature on home screen',d.featured)+'</section>'+
 '<section class="card"><h2>Gallery & highlights</h2><p>One URL per line. The first photo is the cover.</p>'+multi('photos','Photo links',d.photos.join('\n'),'required')+multi('videos','Video links',d.videos.join('\n'))+
 (data.local?'<label class="btn upload">'+icon('upload')+'Upload gallery files<input type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4"></label><small>JPG, PNG, WebP or MP4 · 30 MB per file. Uploads are public and saved immediately on this Mac.</small>':'')+
 multi('amenities','Amenities, one per line',d.amenities.join('\n'))+multi('perks','Perks, one per line',d.perks.join('\n'))+'</section>'+
 '<section class="card"><h2>Units & layouts</h2><p>Add each BHK, shop or land option separately. Inactive options stay hidden.</p><div id="units"></div>'+button('option','Add option','plus')+'</section></div>'+
 '<div class="stack sticky"><div id="preview" class="card flush"></div><div class="card actions"><h3>Visibility</h3><p>Publishing saves the project and all its options together.</p><p class="error"></p><button class="btn primary" value="live">'+icon('check')+(d.published?'Save & publish':'Publish project')+'</button><button class="btn" value="draft">'+(d.published?'Move to draft':'Save draft')+'</button>'+button('cancel','Cancel','','text')+'</div></div></div></form>');
 $('#editor').oninput=()=>{dirty=true;sync()};
 $('[name=city]').onchange=ev=>{$('[name=area_id]').innerHTML=opts(areaOptions(ev.target.value));sync()};
 d.units.forEach(optionRow);sync();
 $('#editor').onchange=async ev=>{
 const f=ev.target;if(f.type!=='file')return;
 const row=f.closest('.unit');uploading++;f.disabled=true;
 try{for(const file of f.files){
 if(file.size>30*1024*1024)throw Error('The maximum file size is 30 MB.');
 const result=await admin('portal/files','POST',file);
 if(row)row.querySelector('[name=plan_url]').value=result.url;
 else{const input=$('[name='+(file.type==='video/mp4'?'videos':'photos')+']');input.value=[input.value.trim(),result.url].filter(Boolean).join('\n')}
 dirty=true;sync();notify('Uploaded '+file.name)
 }}catch(err){failure(err)}finally{uploading--;f.disabled=false;f.value=''}
 };
}
function resetFilters(){page=1;search=city=status=category=''}
async function act(key,v,w){
 if(['nav','logout','cancel'].includes(key)&&editing){
 if(uploading)return notify('Wait for uploads to finish.');
 if(dirty&&!confirm('Discard unsaved changes?'))return;
 dirty=false
 }
 switch(key){
 case 'menu':$('aside').classList.toggle('open');break;
 case 'closemenu':$('aside').classList.remove('open');break;
 case 'nav':resetFilters();tab=v;await load();break;
 case 'logout':await api('logout','POST',{});session();login();break;
 case 'refresh':case 'cancel':await load();break;
 case 'prev':case 'next':page+=key==='prev'?-1:1;if(tab==='projects')table();else await view();break;
 case 'add':editor({photos:[],videos:[],amenities:[],perks:[],units:[],category:category||'apartment'});break;
 case 'edit':editor(await admin('portal/projects/'+v));break;
 case 'option':optionRow();dirty=true;$('.unit:last-child').scrollIntoView({block:'center'});break;
 case 'city':case 'area':{
 const isCity=key==='city',id=isCity?v:w,item=(isCity?data.cities:data.areas).find(x=>x.id==id);
 modal((item?'Rename ':'Add ')+key,'<form id="place" data-city="'+(isCity?'':v)+'" data-id="'+(id||'')+'">'+field('name','Name',item?.name,'required maxlength="100"')+'<button class="btn primary">Save</button></form>');break;
 }
 }
}
async function submit(f,x,mode){
 if(f.id==='login'){
 const r=await admin('login','POST',{email:x.email.trim(),password:x.password});
 session(r.token);await load();return
 }
 if(f.id==='place'){
 const {id,city}=f.dataset;
 await admin((city?'areas':'cities')+(id?'/'+id:''),id?'PUT':'POST',{name:x.name,...(city?{city_id:+city}:{})});
 dlg.close();await load();notify('Location saved');return
 }
 if(f.id==='settings'){
 await admin('config','PUT',{brand:x.brand,phone:x.phone||null,instagram:x.instagram||null,facebook:x.facebook||null});await load();notify('Business details updated');return
 }
 if(f.id!=='editor')return;
 if(uploading)throw Error('Wait for uploads to finish.');
 const published=mode==='live';
 if(!published&&draft.published&&!confirm('Hide this project from the customer view?'))return;
 const project={area_id:+x.area_id,name:x.name,category:$('[name=category]').value,stage:x.stage,start_price:+x.start_price,description:x.description,featured:!!x.featured,published};
 for(const key of ['photos','videos','amenities','perks'])project[key]=x[key].split('\n').map(s=>s.trim()).filter(Boolean);
 const units=$$('.unit').map(row=>{
 const u={};if(row.dataset.key)u.id=+row.dataset.key;
 for(const field of row.querySelectorAll('[name]'))u[field.name]=field.type==='number'?+field.value:field.type==='checkbox'?field.checked:field.value;
 return u
 });
 if(!project.area_id)throw Error('Add an area under Locations first.');
 if(published&&!units.some(u=>u.active))throw Error('Use Add option below to enter at least one active unit.');
 const saved=await admin('portal/projects'+(draft.id?'/'+draft.id:''),draft.id?'PUT':'POST',{project,units,revision:draft.revision});
 dirty=false;resetFilters();await load();
 modal(published?'Project published':'Draft saved','<p>'+e(saved.name)+(published?' is available in the customer catalogue.':' is hidden from customers.')+'</p>'+(published?'<a class="btn primary" target="_blank" rel="noopener" href="/homes/?project='+saved.id+'">View listing '+icon('external-link')+'</a>':''));
}
window.onbeforeunload=ev=>{if(dirty){ev.preventDefault();ev.returnValue=''}};
document.addEventListener('pointerdown',ev=>{if(!ev.target.closest('aside')&&!ev.target.closest('[data-action=menu]'))$('aside')?.classList.remove('open')});
load().catch(err=>{session();login();failure(err)})
