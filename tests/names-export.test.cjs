const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/geometry.js'),'utf8'),ctx);
const person=(id,name,groups,lat=1,lng=1)=>({id,name,groups,lat,lng});
const box=(id,name,west=0,east=2)=>({id,name,color:'#126754',rings:[[[0,west],[0,east],[2,east],[2,west]]]});
const groups=['anciano','siervo','precursor','publicador'];
test('Texto agrupa por territorio y grupo, ordena nombres y conserva a quienes están fuera',()=>{
 const people=[person('b','Bruno',['publicador']),person('a','Ana',['anciano']),person('c','Ciro',['siervo'],1,4)];
 const result=ctx.makeNamesText(people,[box('n','Norte')],groups);
 assert.equal(result,'Personas: 3\n\nNorte · 2 personas\n\nAncianos (1)\n- Ana\n\nPublicadores (1)\n- Bruno\n\nSin territorio · 1 persona\n\nMinisteriales (1)\n- Ciro');
 assert.equal(people[0].name,'Bruno');
});
test('Comparte los filtros de la lista: búsqueda con tildes y grupos desmarcados',()=>{
 const people=[person('a','Ángel',['anciano','publicador']),person('b','Angelina',['publicador']),person('c','ÁNGEL NORTE',['anciano'])];
 const shown=ctx.filterPeopleByNameAndGroups(people,['anciano'],' aNGeL ');
 assert.deepEqual(Array.from(shown,p=>p.id),['a','c']);
 const result=ctx.makeNamesText(shown,[box('n','Norte')],['anciano']);
 assert(result.includes('Ancianos (2)'));assert(!result.includes('Publicadores'));assert(!result.includes('Angelina'));
 assert.equal(ctx.makeNamesText(people,[],[]),'');assert.equal(ctx.filterPeopleByNameAndGroups(people,groups,'inexistente').length,0);
});
test('Grupos múltiples e intersecciones repiten secciones pero el total cuenta cada persona una vez',()=>{
 const people=[person('a','Ana',['anciano','precursor']),person('b','Ana',['publicador'])];
 const result=ctx.makeNamesText(people,[box('n','Norte'),box('b','Bosque',.5,3)],groups);
 assert(result.startsWith('Personas: 2\n'));assert(result.includes('Norte · 2 personas'));assert(result.includes('Bosque · 2 personas'));
 assert.equal(result.match(/- Ana/g).length,6);assert(!result.includes('Sin territorio'));
 const single=ctx.makeNamesText(people,[box('n','Norte')],groups);assert(!single.includes('Bosque'));assert.equal(single.match(/- Ana/g).length,3);
});
test('Lista sin territorio, listas vacías y visibilidad del mapa conservan el alcance previsto',()=>{
 const t={...box('n','Norte'),hidden:true,pointsHidden:true};
 const p=person('a','Ana',['anciano']);assert(ctx.makeNamesText([p],[t],groups).includes('Norte · 1 persona'));
 const outside=ctx.makeNamesText([person('b','Beto',['precursor'],3,3)],[],groups);
 assert(outside.includes('Sin territorio · 1 persona'));assert(!outside.includes('Norte'));
 assert.equal(ctx.makeNamesText([],[],groups),'');
});
test('Orden alfabético estable sin mutar personas, y nombres con saltos no rompen las viñetas',()=>{
 const people=[person('z','Zulema',['publicador']),person('a','Ana\nPérez',['publicador'])];
 const result=ctx.makeNamesText(people,[box('n','Norte')],groups);
 assert(result.indexOf('- Ana Pérez')<result.indexOf('- Zulema'));assert.equal(people[1].name,'Ana\nPérez');
});
