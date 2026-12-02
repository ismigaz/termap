'use strict';
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const assert=require('node:assert/strict');
const create=runInNewContext(readFileSync(join(__dirname,'../src/retention.js'),'utf8')+'\ncreateTermapRetention');
const DATA='termap-data-v2',ACTIVITY='termap-last-activity-v1',DAYS=15*24*60*60*1000;
function fixture(saved={}){const data=new Map(Object.entries(saved));let clock=1700000000000;const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};return {data,storage,retention:create(storage,()=>clock),advance:ms=>clock+=ms,now:()=>clock};}
{
 const f=fixture({[DATA]:'{"schema":2,"points":[],"polygons":[]}','territorios-norte':'conservar','fiddo-personas-territorios-v1':'conservar'});
 assert.equal(f.retention.load().expired,false);assert.equal(Number(f.data.get(ACTIVITY)),f.now());
 f.advance(DAYS-1);assert.equal(f.retention.isExpired(),false);f.advance(1);assert.equal(f.retention.isExpired(),true);
 const loaded=f.retention.load();assert.equal(loaded.raw,null);assert.equal(loaded.expired,true);assert(!f.data.has(DATA));assert(!f.data.has(ACTIVITY));assert.equal(f.data.get('territorios-norte'),'conservar');assert.equal(f.data.get('fiddo-personas-territorios-v1'),'conservar');
}
{
 const f=fixture({[DATA]:'datos'});f.retention.load();f.advance(DAYS-1);f.retention.touch();f.advance(DAYS-1);assert.equal(f.retention.isExpired(),false);f.advance(1);assert.equal(f.retention.isExpired(),true);
}
{
 const f=fixture({[DATA]:'datos'});f.retention.load();f.advance(DAYS-1);f.retention.load();f.advance(2);assert.equal(f.retention.isExpired(),false,'Abrir datos vigentes renueva el plazo');
}
{
 const f=fixture({[DATA]:'datos'});f.retention.load();f.advance(DAYS);assert.equal(f.retention.save({points:['dato vencido']}),false,'Una escritura diferida no debe restaurar datos vencidos');assert(!f.data.has(DATA));
}
{
 const f=fixture({[DATA]:'datos'});f.retention.load();for(let i=0;i<30;i++){f.advance(DAYS/30);f.retention.isExpired();}assert.equal(f.retention.isExpired(),true,'Las comprobaciones automáticas no renuevan el plazo');
}
{
 const f=fixture({[DATA]:'datos'});f.retention.load();const other=create(f.storage,f.now);f.advance(DAYS-1);other.touch();f.advance(2);assert.equal(f.retention.isExpired(),false,'La actividad de otra pestaña mantiene vigente la copia compartida');
}
console.log('OK: límite de 15 días, renovación por uso, inactividad real, migración, escritura vencida y claves ajenas.');
