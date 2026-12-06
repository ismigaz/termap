const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'../src/app.js'),'utf8');
function fixture(){
 const elements=new Map(['elders','servants','pioneers','publishers'].map(id=>[id,{checked:true}]));
 const groups=[];const makeGroup=()=>({layers:[],clearLayers(){this.layers=[];},addLayers(layers){this.layers.push(...layers);},addTo(){return this;},on(){return this;},zoomToShowLayer(marker,callback){this.revealed=marker;callback();}});
 const map={getContainer(){return {classList:{remove(){}}};},removeLayer(group){groups.splice(groups.indexOf(group),1);},closePopup(){},setView(coords,zoom){this.view={coords,zoom};},getZoom(){return 14;}};
 const L={divIcon:options=>({options}),markerClusterGroup:options=>{const group=makeGroup();group.options=options;groups.push(group);return group;},marker:(coords,options)=>({coords,options,bindTooltip(){return this;},setTooltipContent(){},on(){return this;},bindPopup(){return this;},openPopup(){this.popupOpened=true;}})};
 const points=[{id:'a',name:'A',lat:7.9,lng:-72.5,groups:['anciano','publicador']},{id:'b',name:'B',lat:7.9,lng:-72.5,groups:['publicador']},{id:'c',name:'C',lat:7.90001,lng:-72.5,groups:['precursor']}];
 const original=JSON.stringify(points),ctx=vm.createContext({L,map,window:{matchMedia:()=>({matches:true})},innerWidth:1000,$:id=>elements.get(id),state:{schema:2,points,polygons:[]},markers:new Map(),labelsVisible:true,escapeHTML:s=>String(s)});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/geometry.js'),'utf8'),ctx);
 vm.runInContext(app.slice(app.indexOf('function areaClusterIcon('),app.indexOf('function notify(')),ctx);
 vm.runInContext(app.slice(app.indexOf('function markerBackground('),app.indexOf('function setHint(')),ctx);
 vm.runInContext(app.slice(app.indexOf('function locationSummary('),app.indexOf('function buildMap(')),ctx);
 vm.runInContext(app.slice(app.indexOf('function focusPerson('),app.indexOf("$('people').onclick")),ctx);
 return {ctx,get group(){return groups[0]||{layers:[]};},groups,map,elements,points,original};
}
test('Agrupa por ubicación exacta y cuenta personas; las opciones permiten zoom y abanico',()=>{
 const f=fixture();vm.runInContext('rebuildPointMarkers()',f.ctx);
 assert.equal(f.group.layers.length,2);assert.deepEqual(f.group.layers.map(m=>m.options.personCount),[2,1]);
 const cluster={options:{},getAllChildMarkers:()=>f.group.layers};const icon=f.group.options.iconCreateFunction(cluster);
 assert.match(icon.options.html,/>3<\/span>/);assert.match(icon.options.html,/3 personas en 2 ubicaciones/);assert.equal(cluster.options.pmIgnore,true);
 assert.equal(f.group.options.spiderfyOnMaxZoom,true);assert.equal(f.group.options.zoomToBoundsOnClick,true);assert.equal(f.group.options.showCoverageOnHover,false);
 assert.equal(JSON.stringify(f.points),f.original);
});
test('Los filtros recalculan total y colores sin duplicar capas ni alterar coordenadas',()=>{
 const f=fixture();vm.runInContext('rebuildPointMarkers()',f.ctx);f.elements.get('publishers').checked=false;vm.runInContext('rebuildPointMarkers()',f.ctx);
 assert.equal(f.group.layers.length,2);assert.deepEqual(f.group.layers.map(m=>m.options.personCount),[1,1]);assert(!f.group.layers[0].options.icon.options.html.includes('#15803d'));
 for(const e of f.elements.values())e.checked=false;vm.runInContext('rebuildPointMarkers()',f.ctx);assert.equal(f.group.layers.length,0);assert.equal(f.ctx.markers.size,0);assert.equal(JSON.stringify(f.points),f.original);
});
test('La lista revela el marcador mediante la agrupación y abre su ficha',()=>{
 const f=fixture();vm.runInContext("rebuildPointMarkers();focusPerson('b')",f.ctx);assert.equal(f.group.revealed,f.ctx.markers.get('b'));assert.equal(f.group.revealed.popupOpened,true);assert.equal(f.map.view.zoom,17);assert.deepEqual(Array.from(f.map.view.coords),[7.9,-72.5]);
});

const box=(id,south,west,north,east)=>({id,name:id,color:'#126754',rings:[[[south,west],[south,east],[north,east],[north,west]]]});
test('Separa territorios vecinos, intersecciones y ubicaciones sin territorio sin duplicar personas',()=>{
 const f=fixture();f.ctx.state.polygons=[box('oeste',7.8,-72.6,8,-72.5),box('este',7.8,-72.5,8,-72.4)];
 f.ctx.state.points=[{...f.points[0],lng:-72.51},{...f.points[1],lng:-72.49},{...f.points[2],lng:-72.5},{...f.points[0],id:'d',lng:-72.7}];
 vm.runInContext('rebuildPointMarkers()',f.ctx);assert.equal(f.groups.length,4);
 assert.equal(f.groups.flatMap(g=>g.layers).reduce((n,m)=>n+m.options.personCount,0),4);
 assert.equal(f.ctx.markers.size,4);
 const keys=f.groups.flatMap(g=>g.layers).map(m=>m.options.clusterKey);
 assert(keys.includes('["este","oeste"]'));assert(keys.includes('[]'));
 f.ctx.state.polygons[0].hidden=true;vm.runInContext('rebuildPointMarkers()',f.ctx);assert.equal(f.groups.length,4);
 f.ctx.state.polygons=[];vm.runInContext('rebuildPointMarkers()',f.ctx);assert.equal(f.groups.length,1);assert.equal(f.group.layers.length,4);
});
test('Un polígono dentro de otro conserva conjuntos distintos de pertenencia',()=>{
 const f=fixture();f.ctx.state.polygons=[box('grande',7,-73,9,-72),box('pequeño',7.899,-72.501,7.901,-72.499)];
 f.ctx.state.points[2].lat=7.91;vm.runInContext('rebuildPointMarkers()',f.ctx);
 assert.equal(f.groups.length,2);assert.deepEqual(f.groups.map(g=>g.layers[0].options.personCount),[2,1]);
});

test('Ocultar personas elimina sus marcadores y agrupaciones, y mostrarlas restaura filtros y colores',()=>{
 const f=fixture();f.ctx.state.polygons=[box('norte',7.8,-72.6,8,-72.4)];
 vm.runInContext('rebuildPointMarkers()',f.ctx);assert.equal(f.groups.length,1);assert.equal(f.ctx.markers.size,3);
 f.ctx.state.polygons[0].hidden=true;vm.runInContext('rebuildPointMarkers()',f.ctx);assert.equal(f.ctx.markers.size,3);
 f.ctx.state.polygons[0].pointsHidden=true;vm.runInContext('rebuildPointMarkers()',f.ctx);assert.equal(f.groups.length,0);assert.equal(f.ctx.markers.size,0);
 f.ctx.state.polygons[0].pointsHidden=false;f.elements.get('publishers').checked=false;vm.runInContext('rebuildPointMarkers()',f.ctx);
 assert.equal(f.groups.length,1);assert.equal(f.group.layers.length,2);assert.deepEqual(f.group.layers.map(m=>m.options.personCount),[1,1]);
 assert.equal(JSON.stringify(f.points),f.original);
});
test('Ocultar un territorio no elimina los puntos externos ni duplica los compartidos',()=>{
 const f=fixture();f.ctx.state.polygons=[{...box('norte',7.8,-72.6,8,-72.4),pointsHidden:true}];
 f.ctx.state.points.push({...f.points[0],id:'externo',lat:8.1});
 vm.runInContext('rebuildPointMarkers()',f.ctx);assert.equal(f.groups.length,1);assert.equal(f.group.layers.length,1);assert.equal(f.group.layers[0].options.personCount,1);assert(f.ctx.markers.has('externo'));
});
