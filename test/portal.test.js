import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, unlinkSync } from 'node:fs';
import { open, settings, migrate } from '../src/db.js';
import { createApp } from '../src/app.js';
import { seed } from '../scripts/seed.js';
import { passwordHash } from '../src/shared.js';

test('Portal add, publish, edit, hide and media', async t => {
 const config=settings({NODE_ENV:'test'}),db=await open(config,'memory://');
 await migrate(db);
 await seed(db);
 const credentials={email:'admin@sample.test',password:'local-test-password'};
 await db.query("INSERT INTO people(role,email,password_hash) VALUES('admin',$1,$2)",[credentials.email,await passwordHash(credentials.password)]);
 const server=createApp(db,config).listen(0,'127.0.0.1');
 t.after(async()=>{server.close();await db.close()});
 await new Promise(ok=>server.once('listening',ok));
 const url='http://127.0.0.1:'+server.address().port;
 async function call(path,method='GET',body,token,status=200){
  const r=await fetch(url+'/api/v1/'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
  const x=await r.json();assert.equal(r.status,status,JSON.stringify(x));return x.data;
 }
 for(const route of ['/admin/','/homes/','/portal-assets/admin.js','/portal-assets/common.js','/portal-assets/main.css']){
  const r=await fetch(url+route);assert.equal(r.status,200);assert.ok((await r.text()).length>100);
 }
 const token=(await call('admin/login','POST',credentials)).token;
 await call('admin/portal/catalogue','GET',undefined,null,401);
 let catalogue=await call('admin/portal/catalogue','GET',undefined,token);
 assert.equal(catalogue.projects.length,96);
 let upload=await fetch(url+'/api/v1/admin/portal/files',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'image/jpeg'},body:readFileSync('media/p0.jpg')});
 assert.equal(upload.status,201,await upload.clone().text());
 let path=(await upload.json()).data.url;
 t.after(()=>unlinkSync('.'+path));
 assert.equal((await fetch(url+path)).status,200);
 const project={area_id:1,name:'Portal QA Residence',category:'apartment',stage:'New launch',description:'QA description',featured:false,published:true,start_price:9100000,photos:[path],videos:[],amenities:['Pool'],perks:['Parking']};
 const unit={label:'3 BHK',bhk:3,size_value:1680,size_unit:'sq ft',plan_url:'/media/p0.jpg',price:9200000,available:7,active:true};
 await call('admin/portal/projects','POST',{project,units:[]},token,422);
 await call('admin/portal/projects','POST',{project,units:[unit,{...unit,label:'4 BHK',price:-1}]},token,422);
 assert.equal((await call('admin/portal/catalogue','GET',undefined,token)).projects.length,96);
 let newProject=await call('admin/portal/projects','POST',{project,units:[unit]},token,201);
 const id=newProject.id;
 let pub=await call('projects/'+id);
 assert.equal(pub.name,project.name);
 assert.equal(pub.photos[0],path);
 assert.equal(pub.units[0].label,unit.label);
 assert.equal('price' in pub.units[0],false);
 const list=await call('projects?q=Portal%20QA');
 assert.equal(list[0].id,id);
 const guest=(await call('sessions/guest','POST',{},null,201)).token;
 const otp=await call('otp/request','POST',{unit_id:pub.units[0].id,name:'Example',city:'Mohali',mobile:'9000000500',consent:true},guest,201);
 const buyer=(await call('otp/verify','POST',{challenge_id:otp.challenge_id,code:otp.demo_code},guest)).token;
 const details=await call('units/'+pub.units[0].id+'/details','GET',undefined,buyer);
 assert.equal(details.price,9200000);
 await call('enquiries','POST',{unit_id:pub.units[0].id},buyer,201);
 const item=await call('admin/portal/projects/'+id,'GET',undefined,token);
 const edited={project:{...project,published:false},units:[{id:item.units[0].id,...unit}],revision:item.revision};
 await call('admin/portal/projects/'+id,'PUT',{...edited,revision:'old'},token,409);
 const hidden=await call('admin/portal/projects/'+id,'PUT',edited,token);
 await call('projects/'+id,'GET',undefined,null,404);
 await call('admin/portal/projects/'+id,'PUT',{...edited,project,revision:hidden.revision},token);
 assert.equal((await call('projects/'+id)).name,project.name);
 assert.equal((await db.one('SELECT count(*)::int AS n FROM projects')).n,97);
 assert.equal((await db.one('SELECT count(*)::int AS n FROM enquiries')).n,1);
});
