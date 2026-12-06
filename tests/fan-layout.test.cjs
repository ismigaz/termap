const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/geometry.js'),'utf8'),ctx);
const plan=ctx.planSpiderFanPositions;
function separated(points){for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++)assert(Math.hypot(points[i].x-points[j].x,points[i].y-points[j].y)>=47);}
test('El abanico separa puntos y conserva las posiciones dentro de una vista con espacio',()=>{
 const center={x:200,y:200},size={x:400,y:400};const points=plan(12,center,size);
 assert.equal(points.length,12);separated(points);for(const p of points){assert(p.x>=22&&p.x<=378&&p.y>=22&&p.y<=378);assert(Math.hypot(p.x-center.x,p.y-center.y)>=56);}
 assert.deepEqual(center,{x:200,y:200});
});
test('Prefiere huecos libres entre marcadores y agrupaciones existentes',()=>{
 const obstacle={left:235,top:120,right:350,bottom:280};const points=plan(8,{x:200,y:200},{x:400,y:400},[obstacle]);
 assert.equal(points.length,8);separated(points);for(const p of points)assert(!(p.x+16>obstacle.left-8&&p.x-16<obstacle.right+8&&p.y+16>obstacle.top-8&&p.y-16<obstacle.bottom+8));
});
test('Cerca de esquinas y en móvil, busca espacio dentro del mapa',()=>{
 for(const center of [{x:10,y:10},{x:310,y:350}]){
  const points=plan(8,center,{x:320,y:360});separated(points);
  for(const p of points)assert(p.x>=22&&p.x<=298&&p.y>=22&&p.y<=338);
 }
});
test('Vistas saturadas o pequeñas no pierden puntos ni producen coordenadas inválidas',()=>{
 const points=plan(80,{x:30,y:30},{x:60,y:60},[{left:0,top:0,right:60,bottom:60}]);
 assert.equal(points.length,80);assert(points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));assert.equal(plan(0,{x:0,y:0},{x:0,y:0}).length,0);
});
