const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/geometry.js'),'utf8'),ctx);
const person=(id,lat,lng)=>({id,name:id,groups:['publicador'],lat,lng});
const box=(id,lat,lng)=>({id,name:id,color:'#126754',rings:[[[lat-.02,lng-.02],[lat+.02,lng-.02],[lat+.02,lng+.02],[lat-.02,lng+.02]]]});
test('Abre en la concentración de Cúcuta y no incluye puntos en Florida o Argentina',()=>{
 const people=[person('florida',26,-80),...Array.from({length:33},(_,i)=>person('c'+i,7.9+i*.0001,-72.5)),person('argentina',-34,-58)];
 const before=JSON.stringify(people),coords=ctx.initialMapCoordinates({points:people,polygons:[box('local',7.9,-72.5),box('remoto',26,-80)]});
 assert(coords.length>=33);assert(coords.every(p=>p[0]>7&&p[0]<9&&p[1]<-72&&p[1]>-73));assert.equal(JSON.stringify(people),before);
});
test('Cuenta personas en coordenadas compartidas y conecta barrios adyacentes',()=>{
 const people=[person('a',0,0),person('b',0,0),person('c',0,.03),person('d',0,.06),person('e',40,40),person('f',40,40)];
 assert.deepEqual(Array.from(ctx.mainConcentration(people),p=>p.id),['a','b','c','d']);
});
test('Los puntos ocultos por territorio no fuerzan el encuadre inicial',()=>{
 const t={...box('oculto',7.9,-72.5),pointsHidden:true,hidden:true};
 const points=[person('a',7.9,-72.5),person('b',7.9,-72.5),person('c',10,10),person('d',10.001,10)];
 assert(ctx.initialMapCoordinates({points,polygons:[t]}).every(p=>p[0]>=10));
});
test('Respeta alternativas sin concentración, sin personas y sin datos',()=>{
 const t=box('t',7.9,-72.5),points=[person('a',26,-80),person('b',-34,-58)];
 assert.equal(ctx.initialMapCoordinates({points,polygons:[t]}).length,4);
 assert.equal(ctx.initialMapCoordinates({points:[],polygons:[t]}).length,4);
 assert.equal(ctx.initialMapCoordinates({points,polygons:[]}).length,2);
 assert.equal(ctx.initialMapCoordinates({points:[],polygons:[]}).length,0);
});
test('El antimeridiano no separa ubicaciones vecinas y una copia grande sigue funcionando',()=>{
 assert.equal(ctx.mainConcentration([person('a',0,179.99),person('b',0,-179.99),person('c',0,0)]).length,2);
 const people=Array.from({length:20000},(_,i)=>person('p'+i,7.9,-72.5));assert.equal(ctx.mainConcentration(people).length,20000);
});
