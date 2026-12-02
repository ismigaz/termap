const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ctx=vm.createContext({});
vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../src/geometry.js'),'utf8'),ctx);
const plain=x=>JSON.parse(JSON.stringify(x));
const points=[
 {id:'a',name:'Persona A',lat:7.9,lng:-72.5,groups:['anciano','precursor']},
 {id:'b',name:'Persona B',lat:7.9,lng:-72.5,groups:['siervo']},
 {id:'c',name:'Persona C',lat:7.900001,lng:-72.5,groups:['publicador']}
];
test('Agrupa coordenadas iguales sin unir casas cercanas y conserva todas las categorías',()=>{
 const locations=ctx.groupPeopleByLocation(points);
 assert.equal(locations.length,2);
 assert.equal(locations[0].people.length,2);
 assert.deepEqual(plain(ctx.locationGroups(locations[0].people)),['anciano','siervo','precursor']);
 assert.equal(ctx.groupPeopleByLocation(points.filter(p=>p.id!=='a'))[0].people[0].id,'b');
});
test('La copia y el KML conservan cada persona aunque comparta ubicación',()=>{
 const copy=ctx.validateState(JSON.parse(JSON.stringify({schema:2,points,polygons:[]})));
 assert.equal(copy.points.length,3);
 assert.equal(ctx.groupPeopleByLocation(copy.points)[0].people.length,2);
 const kml=ctx.makeKml(copy,{polygonIds:[],groups:['anciano','siervo','precursor','publicador'],insideOnly:false});
 assert.equal(kml.pointCount,3);
 assert.equal((kml.xml.match(/<Point>/g)||[]).length,3);
 assert.equal((kml.xml.match(/-72.5,7.9,0/g)||[]).length,2);
});
