import express from 'express';
import { fileURLToPath } from 'node:url';
import { writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import {z} from 'zod';
import {allow,reply,found,check,id,digest} from '../shared.js';
import {project,readUnit,saveProject,saveUnit} from '../inventory.js';
const web=fileURLToPath(new URL('web/',import.meta.url));
const form=z.strictObject({project,units:z.array(z.record(z.string(),z.unknown())).max(250),revision:z.string().optional()});
async function read(db,key,lock=false){
 const q=lock?' FOR UPDATE':'';
 const data=found(await db.one('SELECT *,start_price::float8 AS start_price FROM projects WHERE id=$1'+q,[key]));
 data.units=await db.all('SELECT *,price::float8 AS price FROM units WHERE project_id=$1 ORDER BY id'+q,[key]);
 data.revision=digest(JSON.stringify(data));
 return data;
}
async function store(db,body,key){
 const x=form.parse(body);
 return db.tx(async tx=>{
 const old=key?await read(tx,key,true):null;
 if(old){
 check(old.revision===x.revision,409,'STALE','Another edit was saved. Reload this project before changing it.');
 check(old.category===x.project.category,409,'CATEGORY','Category cannot change on an existing project.');
 }
 const seen=new Set(),names=new Set(),numbers=new Set();
 const units=x.units.map(row=>{
  const {id:unitId,...values}=row;
  const data=readUnit(x.project.category,values);
  if(unitId!=null){
   check(old?.units.some(u=>u.id===unitId)&&!seen.has(unitId),422,'BAD_UNIT','An option does not belong to this project.');
   seen.add(unitId);
  }
  const name=data.label.toLowerCase();
  check(!names.has(name),422,'DUPLICATE_LABEL','Give each unit a unique name.');
  names.add(name);
  if(x.project.category==='shop'&&data.active){
   const pair=data.floor_no+':'+data.unit_no.toLowerCase();
   check(!numbers.has(pair),422,'SHOP_NUMBER','Shop numbers must be unique on each floor.');
   numbers.add(pair);
  }
  return {unitId,data};
 });
 check(!old||seen.size===old.units.length,422,'MISSING_UNIT','Disable old options instead of deleting them.');
 check(!x.project.published||units.some(u=>u.data.active),422,'NO_ACTIVE','Add an active option before publishing.');
 const row=await saveProject(tx,x.project,key);
 // Temporary unique labels permit exchanging two names inside this transaction.
 for(const {unitId,data} of units){
 if(unitId&&old.units.find(u=>u.id===unitId).label!==data.label)await tx.query('UPDATE units SET label=$1 WHERE id=$2',[randomUUID(),unitId]);
 }
 for(const {unitId,data} of units)await saveUnit(tx,row.id,data,unitId);
 return read(tx,row.id);
 });
}
export function installPortal(app,api,db,config){
 const csp=(req,res,next)=>{
  res.set('Content-Security-Policy',"default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' https: data:; media-src 'self' https:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'");
  res.set('Referrer-Policy','no-referrer');next();
 };
 app.use('/portal-assets',csp,express.static(web,{index:false,redirect:false}));
 for(const [route,html] of [['/admin','admin.html'],['/homes','homes.html']])app.get(route,csp,(req,res)=>res.sendFile(web+html));
 const staff=allow(db,'admin');
 api.get('/admin/portal/catalogue',staff,async(req,res)=>{
 const cities=await db.all('SELECT id,name FROM cities ORDER BY name');
 const areas=await db.all('SELECT id,city_id,name FROM areas ORDER BY name');
 const projects=await db.all(`SELECT p.id,p.name,p.category,p.stage,p.start_price::float8 AS start_price,
  p.photos->>0 AS cover,p.published,p.featured,p.area_id,a.city_id,a.name AS area,c.name AS city,p.updated_at,
  (SELECT count(*)::int FROM units u WHERE u.active AND u.project_id=p.id) AS options
  FROM projects p JOIN areas a ON a.id=p.area_id JOIN cities c ON c.id=a.city_id ORDER BY p.updated_at DESC,p.id DESC`);
 reply(res,{cities,areas,projects,local:!config.live});
 });
 api.get('/admin/portal/projects/:id',staff,async(req,res)=>reply(res,await read(db,id.parse(req.params.id))));
 api.post('/admin/portal/projects',staff,async(req,res)=>reply(res,await store(db,req.body),'Created',201));
 api.put('/admin/portal/projects/:id',staff,async(req,res)=>reply(res,await store(db,req.body,id.parse(req.params.id)),'Saved'));
 if(!config.live){
 api.post('/admin/portal/files',staff,express.raw({type:['image/jpeg','image/png','image/webp','video/mp4'],limit:'30mb'}),async(req,res)=>{
 const b=req.body;
 check(Buffer.isBuffer(b)&&b.length>16,422,'FORMAT','Choose a JPG, PNG, WebP or MP4 file.');
 const ext=b.subarray(0,3).equals(Buffer.from([255,216,255]))?'jpg':b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'?'png':b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'?'webp':b.toString('ascii',4,8)==='ftyp'&&req.is('video/mp4')?'mp4':null;
 check(ext,422,'FORMAT','Unsupported media file.');
 const name='upload-'+randomUUID()+'.'+ext;
 await writeFile('media/'+name,b,{flag:'wx'});
 reply(res,{url:'/media/'+name},'Uploaded',201);
 });
 }
}
