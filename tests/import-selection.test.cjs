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

