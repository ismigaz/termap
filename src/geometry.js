const GROUPS=[
 {id:'anciano',label:'Anciano',plural:'Ancianos',color:'#0288d1',filter:'elders',kml:'kmlElders'},
 {id:'siervo',label:'Ministerial',plural:'Ministeriales',color:'#9c27b0',filter:'servants',kml:'kmlServants'},
 {id:'precursor',label:'Precursor',plural:'Precursores',color:'#ea580c',filter:'pioneers',kml:'kmlPioneers'},
 {id:'publicador',label:'Publicador',plural:'Publicadores',color:'#15803d',filter:'publishers',kml:'kmlPublishers'}
];
function personGroups(p){return Array.isArray(p.groups)?p.groups:[p.group];}
function groupLabels(p){return GROUPS.filter(g=>personGroups(p).includes(g.id)).map(g=>g.label).join(' · ');}
function groupColor(p){return GROUPS.find(g=>personGroups(p).includes(g.id))?.color||'#64748b';}
// Coordenas en [latitud, longitud]. El borde pertenece al territorio.
function ringPosition(point, ring) {
  const y=point.lat,x=point.lng; let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [ay,ax]=ring[j], [by,bx]=ring[i],dx=bx-ax,dy=by-ay;
    const cross=(x-ax)*dy-(y-ay)*dx;
    if(Math.abs(cross)<=1e-10*Math.max(1,Math.abs(dx),Math.abs(dy)) && x>=Math.min(ax,bx)-1e-10 && x<=Math.max(ax,bx)+1e-10 && y>=Math.min(ay,by)-1e-10 && y<=Math.max(ay,by)+1e-10) return 0;
    if((ay>y)!==(by>y) && x<(bx-ax)*(y-ay)/(by-ay)+ax) inside=!inside;
  }
  return inside?1:-1;
}
function containsPoint(point,rings){
  if(ringPosition(point,rings[0])<0)return false;
  return !rings.slice(1).some(r=>ringPosition(point,r)===1);
}
function validateState(data){
  if(!data||![1,2].includes(data.schema)||!Array.isArray(data.points)||!Array.isArray(data.polygons)||data.points.length>20000||data.polygons.length>1000)throw Error('La copia no tiene un formato compatible.');
  const ids=new Set();
  const text=(x,max)=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
  const coord=(lat,lng)=>Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180;
  for(const p of data.points){
    const groups=personGroups(p);
    if(!text(p.id,100)||ids.has(p.id)||!text(p.name,300)||!coord(p.lat,p.lng)||!Array.isArray(groups)||!groups.length||groups.length>4||new Set(groups).size!==groups.length||groups.some(id=>!GROUPS.some(g=>g.id===id)))throw Error('La copia contiene puntos o grupos inválidos.');
    ids.add(p.id);
  }
  ids.clear();
  for(const t of data.polygons){
    if((t.hidden!==undefined&&typeof t.hidden!=='boolean')||(t.pointsHidden!==undefined&&typeof t.pointsHidden!=='boolean'))throw Error('La visibilidad del territorio no es válida.');
    if(!text(t.id,100)||ids.has(t.id)||!text(t.name,80)||!/^#[0-9a-f]{6}$/i.test(t.color)||!Array.isArray(t.rings)||!t.rings.length)throw Error('La copia contiene territorios inválidos.');
    for(const r of t.rings){if(!Array.isArray(r)||r.length<3||r.length>10000||r.some(c=>!Array.isArray(c)||c.length!==2||!coord(c[0],c[1]))||new Set(r.map(c=>c.join(','))).size<3)throw Error('La copia contiene límites inválidos.');}
    ids.add(t.id);
  }
  const normalized=JSON.parse(JSON.stringify(data));normalized.schema=2;for(const p of normalized.points){p.groups=personGroups(p);delete p.group;}return normalized;
}
// Medidas esféricas sobre la superficie, sin elevación del terreno.
function polygonMeasurements(rings){
 const radius=6371008.8,rad=Math.PI/180;
 const ringArea=ring=>{let sum=0;for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];let delta=(b[1]-a[1])*rad;delta=((delta+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;sum+=delta*(Math.sin(a[0]*rad)+Math.sin(b[0]*rad));}return Math.abs(sum)*radius*radius/2;};
 let perimeter=0;for(const ring of rings)for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];const dlat=(b[0]-a[0])*rad,dlng=(b[1]-a[1])*rad;const h=Math.sin(dlat/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(dlng/2)**2;perimeter+=2*radius*Math.atan2(Math.sqrt(Math.min(1,h)),Math.sqrt(Math.max(0,1-h)));}
 return {areaKm2:Math.max(0,ringArea(rings[0])-rings.slice(1).reduce((sum,r)=>sum+ringArea(r),0))/1e6,perimeterM:perimeter};
}
function xmlEscape(value){return String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));}
function makeKml(data,options){
 const territories=data.polygons.filter(t=>options.polygonIds.includes(t.id));
 const points=data.points.filter(p=>personGroups(p).some(g=>options.groups.includes(g))&&(!options.insideOnly||territories.some(t=>containsPoint(p,t.rings))));
 const kmlColor=(hex,alpha)=>alpha+hex.slice(5,7)+hex.slice(3,5)+hex.slice(1,3);
 const coordinates=(ring,hole)=>{const r=ring.map(c=>c.slice());if(r[0][0]===r[r.length-1][0]&&r[0][1]===r[r.length-1][1])r.pop();const signed=r.reduce((sum,a,i)=>{const b=r[(i+1)%r.length];return sum+a[1]*b[0]-b[1]*a[0];},0);if((!hole&&signed<0)||(hole&&signed>0))r.reverse();r.push(r[0]);return r.map(c=>`${c[1]},${c[0]},0`).join(' ');};
 const polygons=territories.map(t=>{const m=polygonMeasurements(t.rings);return `<Placemark><name>${xmlEscape(t.name)}</name><description>${xmlEscape(`Área aproximada: ${m.areaKm2.toFixed(4)} km². Perímetro aproximado: ${m.perimeterM.toFixed(1)} m.`)}</description><Style><LineStyle><color>${kmlColor(t.color,'ff')}</color><width>2</width></LineStyle><PolyStyle><color>${kmlColor(t.color,'33')}</color></PolyStyle></Style><Polygon><tessellate>1</tessellate><altitudeMode>clampToGround</altitudeMode>${t.rings.map((r,i)=>`<${i?'inner':'outer'}BoundaryIs><LinearRing><coordinates>${coordinates(r,!!i)}</coordinates></LinearRing></${i?'inner':'outer'}BoundaryIs>`).join('')}</Polygon></Placemark>`;}).join('');
 const pointPlacemarks=points.map(p=>{const selected=GROUPS.filter(g=>options.groups.includes(g.id)&&personGroups(p).includes(g.id));return `<Placemark><name>${xmlEscape(p.name)}</name><description>${xmlEscape(selected.map(g=>g.label).join(' · '))}</description><Style><IconStyle><color>${kmlColor(selected[0].color,'ff')}</color><scale>1</scale><Icon><href>https://maps.google.com/mapfiles/kml/shapes/placemark_circle.png</href></Icon></IconStyle></Style><Point><coordinates>${p.lng},${p.lat},0</coordinates></Point></Placemark>`;}).join('');
 const folders=points.length?`<Folder><name>Personas</name>${pointPlacemarks}</Folder>`:'';
 return {xml:`<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Territorios</name><Folder><name>Territorios</name>${polygons}</Folder>${folders}</Document></kml>`,polygonCount:territories.length,pointCount:points.length};
}

function groupPeopleByLocation(points){
 const locations=new Map();
 for(const person of points){
  // Solo se agrupan coordenadas iguales: no se juntan casas cercanas.
  const key=String(person.lat)+','+String(person.lng);
  if(!locations.has(key))locations.set(key,{lat:person.lat,lng:person.lng,people:[]});
  locations.get(key).people.push(person);
 }
 return [...locations.values()];
}
function locationGroups(people){return GROUPS.filter(group=>people.some(person=>personGroups(person).includes(group.id))).map(group=>group.id);}

function pointVisibleInTerritories(point,polygons){
 return !polygons.some(t=>t.pointsHidden&&containsPoint(point,t.rings));
}
function setTerritoryVisibility(territory,part){
 if(part==='all'){
  const hide=!(territory.hidden&&territory.pointsHidden);
  territory.hidden=hide;territory.pointsHidden=hide;
 }else if(part==='polygon')territory.hidden=!territory.hidden;
 else if(part==='points')territory.pointsHidden=!territory.pointsHidden;
 else throw Error('Control de visibilidad no válido.');
}
// Una ubicación puede pertenecer a varios territorios, incluso en sus bordes.
function pointTerritoryKey(point,polygons){
 return JSON.stringify(polygons.filter(t=>containsPoint(point,t.rings)).map(t=>t.id).sort());
}
function includeImportedRecords(current,incoming,type){
 const output=current.slice(),byId=new Map(current.map(item=>[item.id,item]));
 const fingerprint=item=>type==='points'
  ?JSON.stringify([item.name,item.lat,item.lng,[...personGroups(item)].sort()])
  :JSON.stringify([item.name,item.color.toLowerCase(),item.rings,!!item.hidden,!!item.pointsHidden]);
 for(const item of incoming){
  const existing=byId.get(item.id);
  if(existing&&fingerprint(existing)===fingerprint(item))continue;
  let id=item.id;
  if(existing){
   const prefix=item.id.slice(0,80);let n=1;
   do{id=prefix+'-import-'+n++;}while(byId.has(id));
  }
  // También evita repetir una versión conflictiva que ya se incluyó antes.
  if(existing&&output.some(record=>record.id.startsWith(item.id.slice(0,80)+'-import-')&&fingerprint(record)===fingerprint(item)))continue;
  const record={...item,id};output.push(record);byId.set(id,record);
 }
 return output;
}
function applySelectiveImport(current,incoming,options){
 if(!options.points&&!options.polygons)throw Error('Selecciona qué deseas importar.');
 if(!incoming||![1,2].includes(incoming.schema))throw Error('La copia no tiene un formato compatible.');
 const mode=options.mode||'replace';if(!['replace','include'].includes(mode))throw Error('Elige Reemplazar o Incluir.');
 const imported=validateState({schema:incoming.schema,points:options.points?incoming.points:[],polygons:options.polygons?incoming.polygons:[]});
 const choose=type=>!options[type]?current[type]:mode==='include'?includeImportedRecords(current[type],imported[type],type):imported[type];
 return validateState({schema:2,points:choose('points'),polygons:choose('polygons')});
}
function removePeopleByIds(data,ids){
 return {...data,points:data.points.filter(person=>!ids.has(person.id))};
}


function filterPeopleByNameAndGroups(people,groups,search=''){
 const normalize=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const query=normalize(search.trim());
 return people.filter(p=>personGroups(p).some(id=>groups.includes(id))&&normalize(p.name).includes(query)).sort((a,b)=>a.name.localeCompare(b.name,'es'));
}
function makeNamesText(people,polygons,groups){
 const eligible=filterPeopleByNameAndGroups(people,groups);
 if(!eligible.length)return '';
 const sections=polygons.map(t=>({name:t.name,people:eligible.filter(p=>containsPoint(p,t.rings))}));
 const outside=eligible.filter(p=>!polygons.some(t=>containsPoint(p,t.rings)));
 if(outside.length)sections.push({name:'Sin territorio',people:outside});
 const personCount=count=>count+' persona'+(count===1?'':'s');
 const lines=['Personas: '+eligible.length];
 for(const section of sections){
  if(!section.people.length)continue;
  lines.push('',section.name+' · '+personCount(section.people.length));
  for(const group of GROUPS){
   if(!groups.includes(group.id))continue;
   const members=section.people.filter(p=>personGroups(p).includes(group.id));
   if(members.length)lines.push('',group.plural+' ('+members.length+')',...members.map(p=>'- '+p.name.replace(/[\r\n\t]+/g,' ')));
  }
 }
 return lines.join('\n');
}

// Posiciones visuales en píxeles; nunca modifica coordenadas geográficas.
function planSpiderFanPositions(count,center,size,obstacles=[]){
 if(count<=0)return [];
 const gap=48,pad=22,candidates=[];
 const left=Math.min(pad,size.x/2),right=Math.max(left,size.x-pad);
 const top=Math.min(pad,size.y/2),bottom=Math.max(top,size.y-pad);
 const penalty=p=>obstacles.reduce((sum,box)=>sum+(p.x+16>box.left-8&&p.x-16<box.right+8&&p.y+16>box.top-8&&p.y-16<box.bottom+8?1:0),0);
 const maxRadius=Math.hypot(size.x,size.y)+gap;
 for(let radius=60;radius<=maxRadius;radius+=gap){
  const slots=Math.max(8,Math.floor(2*Math.PI*radius/gap));
  for(let i=0;i<slots;i++){
   const angle=2*Math.PI*i/slots-Math.PI/2;
   const point={x:center.x+Math.cos(angle)*radius,y:center.y+Math.sin(angle)*radius};
   if(point.x<left||point.x>right||point.y<top||point.y>bottom)continue;
   candidates.push({...point,score:penalty(point)*100000+radius});
  }
 }
 // También cubre los bordes cuando el origen del abanico queda fuera de vista.
 for(let y=top;y<=bottom;y+=gap)for(let x=left;x<=right;x+=gap){
  const point={x,y};if(Math.hypot(x-center.x,y-center.y)<56)continue;candidates.push({...point,score:penalty(point)*100000+Math.hypot(x-center.x,y-center.y)+1});
 }
 candidates.sort((a,b)=>a.score-b.score);
 const result=[];
 for(const candidate of candidates){
  if(result.every(p=>Math.hypot(p.x-candidate.x,p.y-candidate.y)>=gap-1))result.push({x:candidate.x,y:candidate.y});
  if(result.length===count)return result;
 }
 // En una vista saturada, mantiene todos los puntos accesibles sin perderlos.
 while(result.length<count){
  const i=result.length,angle=i*2.399963229728653,radius=60+gap*Math.sqrt(i);
  result.push({x:center.x+Math.cos(angle)*radius,y:center.y+Math.sin(angle)*radius});
 }
 return result;
}

function mainConcentration(people,radiusM=5000){
 if(!people.length)return [];
 const earthRadius=6371008.8,rad=Math.PI/180,cell=2*earthRadius*Math.sin(radiusM/(2*earthRadius));
 const locations=groupPeopleByLocation(people).map(location=>{
  const lat=location.lat*rad,lng=location.lng*rad;
  const x=earthRadius*Math.cos(lat)*Math.cos(lng),y=earthRadius*Math.cos(lat)*Math.sin(lng),z=earthRadius*Math.sin(lat);
  return {...location,x,y,z,bx:Math.floor(x/cell),by:Math.floor(y/cell),bz:Math.floor(z/cell)};
 });
 const key=(x,y,z)=>x+','+y+','+z,buckets=new Map(),visited=new Set();
 locations.forEach((p,i)=>{const k=key(p.bx,p.by,p.bz);if(!buckets.has(k))buckets.set(k,new Set());buckets.get(k).add(i);});
 let largest=[],largestCount=0;
 for(let seed=0;seed<locations.length;seed++){
  if(visited.has(seed))continue;
  const queue=[seed];let count=0;visited.add(seed);
  const first=locations[seed];buckets.get(key(first.bx,first.by,first.bz)).delete(seed);
  for(let cursor=0;cursor<queue.length;cursor++){
   const point=locations[queue[cursor]];count+=point.people.length;
   for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){
    const bucket=buckets.get(key(point.bx+dx,point.by+dy,point.bz+dz));if(!bucket)continue;
    for(const index of bucket){
     const candidate=locations[index];
     if(Math.hypot(point.x-candidate.x,point.y-candidate.y,point.z-candidate.z)<=cell){visited.add(index);bucket.delete(index);queue.push(index);}
    }
   }
  }
  if(count>largestCount){largestCount=count;largest=queue;}
 }
 return largest.flatMap(index=>locations[index].people);
}
function initialMapCoordinates(data){
 const visiblePeople=data.points.filter(p=>pointVisibleInTerritories(p,data.polygons));
 const main=mainConcentration(visiblePeople),visibleTerritories=data.polygons.filter(t=>!t.hidden);
 if(main.length>=2){
  const localTerritories=visibleTerritories.filter(t=>main.some(p=>containsPoint(p,t.rings)));
  return [...main.map(p=>[p.lat,p.lng]),...localTerritories.flatMap(t=>t.rings.flat())];
 }
 if(visibleTerritories.length)return visibleTerritories.flatMap(t=>t.rings.flat());
 return visiblePeople.map(p=>[p.lat,p.lng]);
}

function updatePersonDetails(data,id,details){
 const person=data.points.find(p=>p.id===id);
 if(!person)throw Error('No se encontró la persona que deseas editar.');
 const updated={...person,name:details.name.trim(),groups:[...details.groups],lat:details.lat,lng:details.lng};
 delete updated.group;
 return validateState({...data,points:data.points.map(p=>p.id===id?updated:p)});
}
