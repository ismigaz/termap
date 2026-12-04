const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/geometry.js'),'utf8'),ctx);
const box=(id,hidden=false,pointsHidden=false)=>({id,name:id,color:'#126754',hidden,pointsHidden,rings:[[[0,0],[0,2],[2,2],[2,0]]]});
const person={id:'a',name:'Persona',lat:1,lng:1,groups:['publicador']};
test('Todo oculta ambos desde cualquier estado parcial y solo muestra ambos desde ocultación completa',()=>{
 for(const [hidden,pointsHidden] of [[false,false],[false,true],[true,false],[true,true]]){
  const t=box('a',hidden,pointsHidden);ctx.setTerritoryVisibility(t,'all');
  assert.equal(t.hidden,!(hidden&&pointsHidden));assert.equal(t.pointsHidden,t.hidden);
  ctx.setTerritoryVisibility(t,'all');assert.equal(t.hidden,hidden&&pointsHidden);assert.equal(t.pointsHidden,t.hidden);
 }
});
test('Territorio y Personas son independientes; ocultar un polígono conserva sus puntos',()=>{
 const t=box('a');ctx.setTerritoryVisibility(t,'polygon');assert.equal(t.hidden,true);assert.equal(t.pointsHidden,false);assert.equal(ctx.pointVisibleInTerritories(person,[t]),true);
 ctx.setTerritoryVisibility(t,'points');assert.equal(t.hidden,true);assert.equal(t.pointsHidden,true);assert.equal(ctx.pointVisibleInTerritories(person,[t]),false);
 ctx.setTerritoryVisibility(t,'polygon');assert.equal(t.hidden,false);assert.equal(t.pointsHidden,true);
});
test('Intersecciones y bordes: un territorio que oculte personas basta; huecos y puntos externos se conservan',()=>{
 const a=box('a'),b=box('b',false,true);assert.equal(ctx.pointVisibleInTerritories(person,[a,b]),false);
 assert.equal(ctx.pointVisibleInTerritories({...person,lng:0},[a,b]),false);
 assert.equal(ctx.pointVisibleInTerritories({...person,lng:3},[a,b]),true);
 b.rings.push([[.5,.5],[.5,1.5],[1.5,1.5],[1.5,.5]]);assert.equal(ctx.pointVisibleInTerritories(person,[a,b]),true);
});
test('Copias antiguas siguen visibles; estados nuevos sobreviven JSON y la validación rechaza valores inválidos',()=>{
 const old=box('a');delete old.pointsHidden;const data={schema:2,points:[person],polygons:[old]};
 assert.equal(ctx.pointVisibleInTerritories(person,ctx.validateState(data).polygons),true);
 old.pointsHidden=true;const restored=ctx.validateState(JSON.parse(JSON.stringify(data)));assert.equal(restored.polygons[0].pointsHidden,true);
 assert.equal(restored.points.length,1);assert.equal(ctx.pointVisibleInTerritories(restored.points[0],restored.polygons),false);
 old.pointsHidden='true';assert.throws(()=>ctx.validateState(data));
});
test('Importar conserva la visibilidad y no confunde copias distintas que solo cambian Personas',()=>{
 const current={schema:2,points:[person],polygons:[box('a')]};const incoming={schema:2,polygons:[box('a',false,true)]};
 const replaced=ctx.applySelectiveImport(current,incoming,{polygons:true,mode:'replace'});assert.equal(replaced.polygons[0].pointsHidden,true);assert.equal(replaced.points.length,1);
 const included=ctx.applySelectiveImport(current,incoming,{polygons:true,mode:'include'});assert.equal(included.polygons.length,2);assert.equal(included.polygons[0].pointsHidden,false);assert.equal(included.polygons[1].pointsHidden,true);
 assert.equal(ctx.applySelectiveImport(included,incoming,{polygons:true,mode:'include'}).polygons.length,2);
});
