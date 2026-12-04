const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/geometry.js'),'utf8'),ctx);
const point=(id,name)=>({id,name,lat:7.9,lng:-72.5,groups:['publicador']});
const polygon=(id,name)=>({id,name,color:'#126754',rings:[[[7,-73],[8,-73],[8,-72]]]});
const old={schema:2,points:[point('a','A'),point('b','B')],polygons:[polygon('old','Original')]};
test('Importar solo personas conserva territorios, importa grupos antiguos y admite copia parcial',()=>{
 const result=ctx.applySelectiveImport(old,{schema:1,points:[{id:'c',name:'C',lat:7.9,lng:-72.5,group:'anciano'}]},{points:true,polygons:false});
 assert.equal(result.polygons[0].name,'Original');assert.equal(result.points.length,1);assert.equal(result.points[0].groups[0],'anciano');assert.equal(old.points.length,2);
});
test('Importar solo polígonos conserva personas e ignora información no seleccionada',()=>{
 const result=ctx.applySelectiveImport(old,{schema:2,polygons:[polygon('new','Nuevo')],points:'inválido'},{points:false,polygons:true});
 assert.equal(result.points.length,2);assert.equal(result.polygons[0].id,'new');
});
test('Importar ambos reemplaza ambos; listas vacías permiten vaciar solo lo seleccionado',()=>{
 const result=ctx.applySelectiveImport(old,{schema:2,points:[],polygons:[]},{points:true,polygons:true});assert.equal(result.points.length,0);assert.equal(result.polygons.length,0);
 assert.equal(ctx.applySelectiveImport(old,{schema:2,points:[]},{points:true}).polygons.length,1);
});
test('No permite importar sin selección o datos seleccionados inválidos',()=>{
 assert.throws(()=>ctx.applySelectiveImport(old,{schema:2},{}));
 assert.throws(()=>ctx.applySelectiveImport(old,{schema:2,points:[point('x','')]},{points:true}));
 assert.throws(()=>ctx.applySelectiveImport(old,{schema:2},{polygons:true}));
});
test('Borrado múltiple conserva compañeros de ubicación, polígonos y original',()=>{
 const result=ctx.removePeopleByIds(old,new Set(['a','id-inexistente']));
 assert.equal(result.points.length,1);assert.equal(result.points[0].id,'b');assert.equal(result.polygons.length,1);assert.equal(old.points.length,2);
});


test('Incluir conserva datos existentes y respeta la selección de categorías',()=>{
 const incoming={schema:2,points:[point('c','C')],polygons:[polygon('new','Nuevo')]};
 const people=ctx.applySelectiveImport(old,incoming,{points:true,mode:'include'});
 assert.equal(people.points.length,3);assert.equal(people.polygons.length,1);
 const territories=ctx.applySelectiveImport(old,incoming,{polygons:true,mode:'include'});
 assert.equal(territories.points.length,2);assert.equal(territories.polygons.length,2);
 const both=ctx.applySelectiveImport(old,incoming,{points:true,polygons:true,mode:'include'});
 assert.equal(both.points.length,3);assert.equal(both.polygons.length,2);
 assert.equal(old.points.length,2);assert.equal(old.polygons.length,1);
});
test('Incluir omite copias idénticas, conserva conflictos y no repite el mismo conflicto',()=>{
 const incoming={schema:2,points:[point('a','A'),point('b','B cambiado'),point('c','A')],polygons:[polygon('old','Original cambiado')]};
 const options={points:true,polygons:true,mode:'include'};
 const merged=ctx.applySelectiveImport(old,incoming,options);
 assert.equal(merged.points.length,4);assert.equal(merged.points.find(p=>p.id==='b').name,'B');
 assert.equal(merged.points.find(p=>p.name==='B cambiado').id,'b-import-1');
 assert.equal(merged.polygons.length,2);assert.equal(merged.polygons[0].name,'Original');
 const repeated=ctx.applySelectiveImport(merged,incoming,options);
 assert.equal(repeated.points.length,4);assert.equal(repeated.polygons.length,2);
 assert.equal(new Set(merged.points.map(p=>p.id)).size,4);
});
test('Incluir admite esquema antiguo y rechaza modos o resultados inválidos sin mutar el original',()=>{
 const result=ctx.applySelectiveImport(old,{schema:1,points:[{id:'c',name:'C',lat:7.9,lng:-72.5,group:'siervo'}]},{points:true,mode:'include'});
 assert.equal(result.points[2].groups[0],'siervo');
 assert.throws(()=>ctx.applySelectiveImport(old,{schema:2,points:[]},{points:true,mode:'other'}));
 const full={schema:2,points:Array.from({length:20000},(_,i)=>point('p'+i,'P'+i)),polygons:[]};
 assert.throws(()=>ctx.applySelectiveImport(full,{schema:2,points:[point('extra','Extra')]},{points:true,mode:'include'}));
 assert.equal(full.points.length,20000);
});
