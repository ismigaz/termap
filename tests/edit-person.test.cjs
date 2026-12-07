const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/geometry.js'),'utf8'),ctx);
const person=(id,name,lat=1,lng=1)=>({id,name,lat,lng,groups:['publicador']});
const polygon={id:'t',name:'Territorio',color:'#126754',rings:[[[0,0],[0,2],[2,2],[2,0]]]};
const data={schema:2,points:[person('a','Ana'),person('b','Beto'),person('c','Ciro',4,4)],polygons:[polygon]};
test('Renombrar y mover una persona compartida conserva ID, compañeros y territorios',()=>{
 const before=JSON.stringify(data),result=ctx.updatePersonDetails(data,'a',{name:'  Ana Pérez  ',lat:3,lng:3,groups:['anciano','precursor']});
 assert.equal(result.points[0].id,'a');assert.equal(result.points[0].name,'Ana Pérez');assert.equal(result.points[0].lat,3);assert.equal(result.points[1].lat,1);assert.equal(result.points[1].name,'Beto');
 assert.equal(result.polygons.length,1);assert.equal(JSON.stringify(data),before);
 assert.equal(result.points.filter(p=>ctx.containsPoint(p,polygon.rings)).length,1);
 assert.equal(ctx.groupPeopleByLocation(result.points).length,3);
});
test('Mover a una ubicación existente agrupa personas, sin fusionar ni perder registros',()=>{
 const result=ctx.updatePersonDetails(data,'a',{name:'Ana',lat:4,lng:4,groups:['publicador']});
 const locations=ctx.groupPeopleByLocation(result.points);assert.equal(locations.length,2);assert.equal(locations.find(p=>p.lat===4).people.length,2);assert.equal(result.points.length,3);
 assert(ctx.makeKml(result,{polygonIds:['t'],groups:['publicador'],insideOnly:false}).xml.includes('Ana'));
});
test('Errores de nombre, grupos, ubicación o ID no modifican los datos guardados',()=>{
 const before=JSON.stringify(data),valid={name:'Ana',lat:1,lng:1,groups:['publicador']};
 for(const changes of [{name:'   '},{name:'a'.repeat(301)},{lat:91},{lng:181},{lat:NaN},{groups:[]},{groups:['inválido']}])assert.throws(()=>ctx.updatePersonDetails(data,'a',{...valid,...changes}));
 assert.throws(()=>ctx.updatePersonDetails(data,'missing',valid));assert.equal(JSON.stringify(data),before);
});
test('Guardar grupos sin mover mantiene la precisión original y admite copias antiguas',()=>{
 const old={schema:1,points:[{id:'x',name:'X',lat:7.9123456789,lng:-72.5123456789,group:'siervo'}],polygons:[]};
 const result=ctx.updatePersonDetails(old,'x',{name:'Nombre editado',groups:['siervo'],lat:old.points[0].lat,lng:old.points[0].lng});
 assert.equal(result.points[0].lat,old.points[0].lat);assert.equal(result.points[0].lng,old.points[0].lng);assert.equal(result.points[0].group,undefined);assert.equal(result.schema,2);
 assert.equal(ctx.validateState(JSON.parse(JSON.stringify(result))).points[0].name,'Nombre editado');
});
