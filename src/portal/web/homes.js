let cfg,cities,areas=[],city='',area='',kind='',q='',budget='',bhk='',stage='',saved=[],p,unit,mode='browse',timer,seq=0,role,challenge,lastForm,offset=1,lastResults='';
const linkId=new URLSearchParams(location.search).get('project');
const cOpts=rows=>rows.map(x=>[x.id,x.name]);
const combo=(key,items,value,label)=>select(key,'',[['',label],...items],value,'aria-label="'+label+'"');
const saveButton=id=>button('save:'+id,'','heart','round floating '+(saved.includes(id)?'liked':''),'aria-label="Save or unsave"');
const card=x=>'<article class="card flush listing">'+saveButton(x.id)+'<a href="/homes/?project='+x.id+'">'+img(x.cover)+'<div class="inner"><span class="eyebrow">'+categories[x.category]+'</span><h2>'+e(x.name)+'</h2><p>'+e(x.area)+', '+e(x.city)+'</p><div class="between"><b>From '+price(x.start_price)+'</b>'+icon('arrow-right')+'</div></div></a></article>';
async function refresh(){
 const current=++seq;
 if(mode!=='browse')return;
 const query=new URLSearchParams({sort:'newest',page:offset,limit:12});
 for(const [k,v] of Object.entries({city_id:city,area_id:area,category:kind,q,max_price:budget,bhk,stage}))if(v)query.set(k,v);
 const r=await api('projects?'+query,'GET',undefined,true);
 if(current!==seq||mode!=='browse')return;
 const signature=JSON.stringify(r.data)+JSON.stringify(r.meta)+JSON.stringify(saved);
 if(signature===lastResults&&$('#results').children.length)return;
 lastResults=signature;
 $('#results').innerHTML='<div class="between"><h2>'+r.meta.total+' projects</h2>'+button('reset','Clear filters','','text')+'</div><div class="locations">'+r.data.map(card).join('')+'</div><div class="row">'+(offset>1?button('prev','Previous','chevron-left'):'')+(r.meta.has_more?button('next','More projects','arrow-right'):'')+'</div>'
}
function renderHeader(){
 root.innerHTML='<header class="between">'+logo+'<div class="row">'+button('saved','Saved','heart','text')+button('requests','Enquiries','messages-square','text')+button('contact','Contact','phone','text')+(token?button('logout','','log-out','round','title="Sign out"'):'')+'</div></header><main></main>';
}
function browse(){
 mode='browse';renderHeader();
 $('main').innerHTML=headline()+'<div class="card tools"><div class="search">'+icon('search')+'<input id="q" value="'+e(q)+'" placeholder="Search city, area or project" aria-label="Search"></div>'+
 combo('city',cOpts(cities),city,'All cities')+combo('area',cOpts(areas),area,'All areas')+combo('kind',Object.entries(categories),kind,'All types')+combo('budget',cfg.budgets.map(n=>[n,'Up to '+price(n)]),budget,'Budget')+combo('bhk',cfg.bhk.map(n=>[n,n+' BHK']),bhk,'Bedrooms')+combo('stage',cfg.stages.map(n=>[n,n]),stage,'Project stage')+'</div><div id="results"></div>';
 $('#q').oninput=ev=>{q=ev.target.value;offset=1;clearTimeout(timer);timer=setTimeout(()=>refresh().catch(failure),300)};
 for(const s of $$('select'))s.onchange=async()=>{
 try{
 const v=s.value;offset=1;
 if(s.name==='city'){city=v;area='';areas=city?await api('cities/'+city+'/areas'):[];return browse()}
 if(s.name==='area')area=v;
 if(s.name==='kind'){kind=v;if(v!=='apartment'){bhk='';$('[name=bhk]').value=''}}
 if(s.name==='bhk'){bhk=v;if(v){kind='apartment';$('[name=kind]').value=kind}}
 if(s.name==='budget')budget=v;if(s.name==='stage')stage=v;
 await refresh()
 }catch(err){failure(err)}
 };
 return refresh()
}
function headline(){return '<span class="eyebrow">Aalishaan Ghar · Discover</span><h1>A place to call your own.</h1>'}
async function detail(id,quiet=false){
 const r=await api('projects/'+id);
 if(quiet&&(mode!=='detail'||JSON.stringify(r)===JSON.stringify(p)))return;
 mode='detail';p=r;unit=p.units.find(x=>x.id===unit?.id)||p.units[0];renderHeader();
 $('main').innerHTML='<a class="text" href="/homes/">'+icon('arrow-left')+' All projects</a><div class="property"><div><div class="hero">'+img(p.photos[0])+saveButton(p.id)+'</div><div class="thumbs">'+p.photos.map((url,i)=>button('photo:'+i,img(url),'','thumbnail','aria-label="Photo '+(i+1)+'"')).join('')+'</div><div class="stack">'+p.videos.map(url=>'<video preload="none" controls src="'+media(url)+'"></video>').join('')+'</div></div><div><span class="eyebrow">'+categories[p.category]+' · '+e(p.stage)+'</span><h1>'+e(p.name)+'</h1><p>'+e(p.area)+', '+e(p.city)+'</p><h2>From '+price(p.start_price)+'</h2><p>'+e(p.description)+'</p><div id="choice"></div><h3>Amenities & perks</h3><div class="wrap">'+[...p.amenities,...p.perks].map(x=>'<span class="pill">'+e(x)+'</span>').join('')+'</div></div></div>';
 options()
}
function options(){
 const shops=p.category==='shop';
 $('#choice').innerHTML=(shops?select('floor','Floor',[...new Set(p.units.map(u=>u.floor_no))].map(n=>[n,n===0?'Ground floor':'Floor '+n]),unit.floor_no):'')+
 select('unit','Choose an option',p.units.filter(u=>!shops||u.floor_no===unit.floor_no).map(u=>[u.id,u.label+' · '+u.size_value+' '+u.size_unit]),unit.id)+
 button('plan','Layout plan','scan','text')+button('unlock',role==='buyer'?'View full details':'Unlock full details','lock-keyhole','btn primary');
 if(shops)$('[name=floor]').onchange=ev=>{unit=p.units.find(u=>u.floor_no==ev.target.value);options()};
 $('[name=unit]').onchange=ev=>{unit=p.units.find(u=>u.id==ev.target.value);options()};
}
async function guest(){
 if(!token){const x=await api('sessions/guest','POST',{});session(x.token);role='guest';topKeep()}
}
function topKeep(){const main=$('main');renderHeader();$('main').replaceWith(main)}
function verifyForm(){
 modal('Get full details','<form id="lead">'+field('name','Your name')+field('city','Home city')+field('mobile','Mobile number (+91)','','type="tel" required pattern="[6-9][0-9]{9}" placeholder="10 digits"')+'<label class="toggle"><input type="checkbox" required>I agree to verify my number and share my details with '+e(cfg.brand)+'.</label><button class="btn primary">Request code</button></form>')
}
async function privateView(){
 if(!unit)return act('requests');
 const x=await api('units/'+unit.id+'/details');
 modal('Full details','<p>'+e(p.name)+' · '+e(unit.label)+'</p><h2>'+price(x.price)+' · '+x.available+' available</h2>'+x.payment_schedule.map(s=>'<div class="line between"><span>'+e(s.name)+' · '+s.percent+'%</span><b>₹'+s.amount.toLocaleString('en-IN')+'</b></div>').join('')+button('callback','Request a callback','phone','btn primary'))
}
async function act(key,v){
 switch(key){
 case 'photo':$('.hero img').src=p.photos[v];break;
 case 'prev':case 'next':offset+=key==='prev'?-1:1;await refresh();window.scrollTo(0,0);break;
 case 'reset':city=area=kind=q=budget=bhk=stage='';areas=[];offset=1;await browse();break;
 case 'save':await guest();const yes=saved.includes(+v);await api('saved/'+v,yes?'DELETE':'PUT');saved=yes?saved.filter(n=>n!==+v):[...saved,+v];$$('[data-action="save:'+v+'"]').forEach(b=>b.classList.toggle('liked',!yes));notify(yes?'Removed':'Project saved');break;
 case 'saved':{
 const rows=token?await api('saved'):[];
 modal('Saved projects',rows.map(x=>'<a class="between line" href="/homes/?project='+x.id+'">'+e(x.name)+icon('arrow-right')+'</a>').join('')||'<p>Use the heart to save a home.</p>');break}
 case 'plan':modal(unit.label,'<a href="'+media(unit.plan_url)+'" target="_blank" rel="noopener">'+img(unit.plan_url,'plan')+'</a>');break;
 case 'unlock':if(role!=='buyer'){await guest();verifyForm()}else await privateView();break;
 case 'callback':await api('enquiries','POST',{unit_id:unit.id});dlg.close();notify('Request saved for the team');break;
 case 'requests':{
 if(role!=='buyer'){await guest();verifyForm();break}
 const rows=await api('enquiries');modal('My enquiries',rows.map(x=>'<div class="line">'+e(x.project)+' · '+e(x.label)+'<small>'+e(x.status)+'</small></div>').join('')||'<p>No callbacks yet.</p>');break}
 case 'contact':modal(cfg.brand,[['phone','Call '+cfg.phone],['instagram','Instagram'],['facebook','Facebook']].filter(([k])=>cfg[k]).map(([k,name])=>'<a class="line text" rel="noopener" target="_blank" href="'+(k==='phone'?'tel:':'')+e(cfg[k])+'">'+e(name)+icon('arrow-right')+'</a>').join('')||'<p>Contact details have not been added.</p>');break;
 case 'logout':if(token)await api('logout','POST',{});session();location.reload();break;
 case 'resend':await request();break;
 }
}
async function request(){
 const r=await api('otp/request','POST',lastForm);challenge=r.challenge_id;
 modal('Verify number','<form id="verify">'+(r.demo_code?'<p>Local demo code · '+e(r.demo_code)+'</p>':'')+field('code','Six-digit code','','required inputmode="numeric" pattern="[0-9]{6}"')+'<button class="btn primary">Verify number</button>'+button('resend','Resend after 60 seconds','','text')+'</form>')
}
async function submit(f,x){
 if(f.id==='lead'){lastForm={...x,consent:true,unit_id:unit?.id};await request()}
 if(f.id==='verify'){
 const user=await api('otp/verify','POST',{challenge_id:challenge,code:x.code});
 session(user.token);role='buyer';lastForm=null;dlg.close();await privateView()
 }
}
async function init(){
 if(token){role=(await api('me')).role;saved=(await api('saved')).map(x=>x.id)}
 [cfg,cities]=await Promise.all([api('config'),api('cities')]);
 if(linkId&&/^\d+$/.test(linkId))await detail(linkId);else await browse()
}
async function poll(){
 if(document.hidden||dlg.open||document.querySelector('video:not([paused])')&&$$('video').some(x=>!x.paused))return;
 try{
 if(mode==='browse'){
 const fresh=await api('cities');
 if(JSON.stringify(cities)!==JSON.stringify(fresh)){cities=fresh;if(city)areas=await api('cities/'+city+'/areas');if(mode==='browse')await browse()}
 else await refresh()
 }else if(p)await detail(p.id,true)
 }catch(err){if(err.message.includes('unavailable')){renderHeader();$('main').innerHTML='<p>This listing is unavailable.</p><a class="text" href="/homes/">Browse projects</a>'}else failure(err)}
}
init().catch(err=>{renderHeader();$('main').innerHTML='<a class="text" href="/homes/">Browse all projects</a>';failure(err)});
setInterval(poll,15000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});
