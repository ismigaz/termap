'use strict';
const $=id=>document.getElementById(id),KEY='termap-data-v2';
let state,selected='all',layers=new Map(),markers=new Map(),editing=false,drawing=false,undoState=null,saveTimer,toastTimer,dirty=false,restorationMessage='',placingPoint=false,pointDraft=null,editingPointId=null;
const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let pendingImport=null,selectingPeople=false,peopleListCollapsed=false;
const selectedPointIds=new Set();
let retention,hintTimer,saveStatusTimer;
let labelsVisible=true;
const TERRITORY_LABELS_KEY='termap-territory-labels-visible';
let territoryLabelsVisible=true;
try{territoryLabelsVisible=localStorage.getItem(TERRITORY_LABELS_KEY)!=='false';}catch(e){/* La vista sigue disponible si el almacenamiento está bloqueado. */}
let pointPreview=null,pickingPointLocation=false;
try{retention=createTermapRetention(localStorage);const loaded=retention.load();state=validateState(loaded.raw?JSON.parse(loaded.raw):SEED);if(loaded.expired)restorationMessage='Los datos de Termap se eliminaron tras 15 días sin actividad. Importa una copia para continuar.';}catch(e){state=validateState(SEED);restorationMessage='No se pudo recuperar la copia guardada. Puedes importar una copia para recuperar tus datos.';}
const map=L.map('map',{zoomControl:false,zoomSnap:0.125,zoomDelta:0.125,wheelPxPerZoomLevel:480}).setView([7.91,-72.49],14);
L.control.zoom({position:'bottomright'}).addTo(map);
const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);

const CompactScale=L.Control.Scale.extend({
 _updateMetric(maxMeters){
  const meters=this._getRoundNum(maxMeters),label=meters<1000?meters+' m':(meters/1000)+' km';
  this._mScale.style.width=(Math.round(this.options.maxWidth*meters/maxMeters))+'px';
  this._mScale.innerHTML='<span class="scale-label">'+label+'</span><span class="scale-rail" aria-hidden="true"></span>';
  this._mScale.setAttribute('aria-label','Escala: '+label);
 }
});
const distanceScale=new CompactScale({position:'bottomright',metric:true,imperial:false,maxWidth:100}).addTo(map);
const credits=L.DomUtil.create('div','map-credits',map.getContainer());
credits.append(map.attributionControl.getContainer(),distanceScale.getContainer());
L.DomEvent.disableClickPropagation(credits);

let tileWarned=false;tiles.on('tileerror',()=>{if(!tileWarned){tileWarned=true;notify('No se pudo cargar parte del fondo. Los puntos y el editor siguen disponibles.');}});
map.createPane('peoplePane');map.getPane('peoplePane').style.zIndex=610;
map.pm.setLang('es');

function areaClusterIcon(cluster){
 cluster.options.pmIgnore=true;cluster.options.snapIgnore=true;
 const children=cluster.getAllChildMarkers(),count=children.reduce((total,marker)=>total+(marker.options.personCount||0),0);
 const label=count+' personas en '+children.length+' ubicaciones cercanas. Toca para acercar o desplegar.';
 const size=count<10?26:count<100?30:Math.max(36,String(count).length*8+12);
 return L.divIcon({className:'area-cluster',html:'<span role="img" aria-label="'+escapeHTML(label)+'">'+count+'</span>',iconSize:[size,size],iconAnchor:[size/2,size/2]});
}
const pointClusters=new Map();
let activeFanGroup=null;
function closePointFan(){
 if(activeFanGroup){const group=activeFanGroup;activeFanGroup=null;group.unspiderfy();}
 
}
function fanShapePositions(group,count,center){
 if(activeFanGroup&&activeFanGroup!==group)closePointFan();
 activeFanGroup=group;
 const container=map.getContainer(),rect=container.getBoundingClientRect();
 const origin=map.layerPointToContainerPoint(center),size=map.getSize();
 const obstacles=[...container.querySelectorAll('.leaflet-marker-icon')].map(node=>node.getBoundingClientRect()).filter(r=>r.width&&r.height).map(r=>({left:r.left-rect.left,top:r.top-rect.top,right:r.right-rect.left,bottom:r.bottom-rect.top})).filter(r=>!(origin.x>=r.left&&origin.x<=r.right&&origin.y>=r.top&&origin.y<=r.bottom));
 return planSpiderFanPositions(count,origin,size,obstacles).map(p=>map.containerPointToLayerPoint(L.point(p.x,p.y)));
}
function createPointClusterGroup(){
 const group=L.markerClusterGroup({
 clusterPane:'peoplePane',maxClusterRadius:zoom=>zoom<16?48:32,
 showCoverageOnHover:false,zoomToBoundsOnClick:true,spiderfyOnMaxZoom:true,
 spiderfyDistanceMultiplier:1.5,animate:!window.matchMedia('(prefers-reduced-motion: reduce)').matches,
 spiderfyShapePositions:(count,center)=>fanShapePositions(group,count,center),
 spiderLegPolylineOptions:{weight:1.5,color:'#344d59',opacity:.65,pmIgnore:true,snapIgnore:true},
 iconCreateFunction:areaClusterIcon
 }).addTo(map);
 group.on('unspiderfied',()=>{if(activeFanGroup===group){activeFanGroup=null;}});
 return group;
}

function notify(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,5500);}
function setSaveStatus(kind,message){
 const node=$('saveState');
 clearTimeout(saveStatusTimer);node.classList.remove('fade-after-delay','is-faded');
 void node.offsetWidth;
 if(kind==='saved'){node.classList.add('fade-after-delay');saveStatusTimer=setTimeout(()=>{node.classList.remove('fade-after-delay');node.classList.add('is-faded');},3350);}
 node.dataset.state=kind;node.title=message;node.setAttribute('aria-label',message);
 node.innerHTML=kind==='saved'?'<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg>':kind==='saving'?'<span aria-hidden="true">…</span>':'<span aria-hidden="true">!</span>';
}
function saveNow(){clearTimeout(saveTimer);try{if(!retention)throw Error('Almacenamiento no disponible');if(!retention.save(state)){resetExpiredData();return;}dirty=false;setSaveStatus('saved','Guardado en este navegador');}catch(e){dirty=true;setSaveStatus('error','Sin guardar · exporta una copia');notify('No se pudo guardar en el navegador. Usa «Exportar copia» para conservar los cambios.');}}
function changed(){dirty=true;setSaveStatus('saving','Guardando…');clearTimeout(saveTimer);saveTimer=setTimeout(saveNow,250);}
window.addEventListener('beforeunload',e=>{if(dirty)saveNow();if(dirty){e.preventDefault();e.returnValue='';}});
function members(t){return state.points.filter(p=>containsPoint(p,t.rings));}
function counts(points){return Object.fromEntries(GROUPS.map(g=>[g.id,points.filter(p=>personGroups(p).includes(g.id)).length]));}
function countHTML(points){const n=counts(points);return GROUPS.map(g=>`<span><i class="dot" style="background:${g.color}"></i>${n[g.id]} ${g.plural.toLowerCase()}</span>`).join('');}
function markerBackground(p,filtered=false){const colors=GROUPS.filter(g=>personGroups(p).includes(g.id)&&(!filtered||$(g.filter).checked)).map(g=>g.color);return !colors.length?'#64748b':colors.length===1?colors[0]:`conic-gradient(${colors.map((c,i)=>`${c} ${i*100/colors.length}% ${(i+1)*100/colors.length}%`).join(',')})`;}
function personDot(p){return `<i class="dot multi-dot" style="background:${markerBackground(p,true)}"></i>`;}
function locationIcon(people,filtered=false){
 const groups=locationGroups(people),count=people.length,size=count>99?32:count>9?28:count>1?24:18;
 const label=count===1?people[0].name+': '+groupLabels(people[0]):count+' personas: '+people.map(p=>p.name+' ('+groupLabels(p)+')').join(', ');
 return L.divIcon({className:'person-map-icon'+(count>1?' shared-location':''),html:`<span style="background:${markerBackground({groups},filtered)};width:${size}px;height:${size}px" role="img" aria-label="${escapeHTML(label)}">${count>1?'<b>'+count+'</b>':''}</span>`,iconSize:[size,size],iconAnchor:[size/2,size/2],popupAnchor:[0,-size/2]});
}
function matchesFilters(p){return GROUPS.some(g=>personGroups(p).includes(g.id)&&$(g.filter).checked);}
function setHint(message,autoHide=false){
 const node=$('hint');clearTimeout(hintTimer);node.classList.remove('fade-after-delay');node.textContent=message;node.hidden=!message;
 if(message&&autoHide){void node.offsetWidth;node.classList.add('fade-after-delay');hintTimer=setTimeout(()=>{node.hidden=true;node.classList.remove('fade-after-delay');},3350);}
}
function focusTerritory(layer){map.invalidateSize();const bounds=layer.getBounds();const padding=innerWidth<900?[18,65]:[24,30];const fitZoom=map.getBoundsZoom(bounds,false,L.point(padding[0]*2,padding[1]*2));map.setView(bounds.getCenter(),Math.min(18,fitZoom+0.5),{animate:true});}
function territory(){return state.polygons.find(t=>t.id===selected);}
function selectedPeople(){const t=territory();return t?members(t):selected==='outside'?state.points.filter(p=>!state.polygons.some(t=>containsPoint(p,t.rings))):state.points;}
function measurementsHTML(t){const m=polygonMeasurements(t.rings);return `<span>Área: <strong>${m.areaKm2.toLocaleString('es-CO',{minimumFractionDigits:3,maximumFractionDigits:3})} km²</strong></span><span>Perímetro: <strong>${m.perimeterM.toLocaleString('es-CO',{maximumFractionDigits:0})} m</strong></span>`;}
function territoryVisibilityIcon(part,hidden){
 const paths=part==='points'
  ?'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>'
  :part==='polygon'
   ?'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'
   :'<path d="m12 3 10 5-10 5L2 8l10-5Z"/><path d="m2 12 10 5 10-5M2 16l10 5 10-5"/>';
 return '<svg viewBox="0 0 24 24" aria-hidden="true">'+paths+(hidden?'<path d="m3 3 18 18"/>':'')+'</svg>';
}
function territoryVisibilityControls(t){
 const bothVisible=!t.hidden&&!t.pointsHidden,bothHidden=!!t.hidden&&!!t.pointsHidden;
 return '<div class="territory-visibility" role="group" aria-label="Visibilidad de '+escapeHTML(t.name)+'">'+[
  {part:'all',label:'Todo',hidden:!bothVisible,pressed:bothVisible?'true':bothHidden?'false':'mixed',action:bothHidden?'Mostrar territorio y personas':'Ocultar territorio y personas'},
  {part:'polygon',label:'Territorio',hidden:!!t.hidden,pressed:String(!t.hidden),action:t.hidden?'Mostrar territorio':'Ocultar territorio'},
  {part:'points',label:'Personas',hidden:!!t.pointsHidden,pressed:String(!t.pointsHidden),action:t.pointsHidden?'Mostrar puntos de personas':'Ocultar puntos de personas'}
 ].map(control=>'<button class="visibility-toggle" data-visibility="'+escapeHTML(t.id)+'" data-visibility-part="'+control.part+'" aria-label="'+control.action+' de '+escapeHTML(t.name)+'" title="'+control.action+'" aria-pressed="'+control.pressed+'">'+territoryVisibilityIcon(control.part,control.hidden)+'<span>'+control.label+'</span></button>').join('')+'</div>';
}
function renderCards(){
  $('total').textContent=state.points.length+' personas';
  $('allPeople').textContent='Todas las personas · '+state.points.length;
  $('allPeople').setAttribute('aria-pressed',String(selected==='all'));
  $('outside').setAttribute('aria-pressed',String(selected==='outside'));
  $('cards').innerHTML=state.polygons.length?state.polygons.map(t=>{const ps=members(t);return `<div class="territory-row ${t.hidden?'is-hidden':''}"><button class="card ${selected===t.id?'active':''}" style="--territory:${t.color}" data-id="${escapeHTML(t.id)}" aria-pressed="${selected===t.id}"><div class="cardhead"><strong>${escapeHTML(t.name)}</strong><b>${ps.length}</b></div><div class="counts">${countHTML(ps)}</div><div class="measurements">${measurementsHTML(t)}</div></button>${territoryVisibilityControls(t)}</div>`;}).join(''):'<p class="empty">No hay territorios. Importa tu copia para comenzar o dibuja un territorio nuevo.</p>';
  const unassigned=state.points.filter(p=>!state.polygons.some(t=>containsPoint(p,t.rings))).length;
  $('outside').textContent=`Sin territorio: ${unassigned} · ver personas`;
  const overlaps=state.points.filter(p=>state.polygons.filter(t=>containsPoint(p,t.rings)).length>1).length;
  $('overlaps').hidden=!overlaps;$('overlaps').textContent=`${overlaps} persona${overlaps===1?' está':'s están'} en más de un territorio. Se cuenta en cada uno.`;
}
$('collapsePeople').onclick=()=>{
 peopleListCollapsed=!peopleListCollapsed;
 $('peopleListPanel').hidden=peopleListCollapsed;
 const button=$('collapsePeople'),label=(peopleListCollapsed?'Mostrar':'Ocultar')+' lista de personas';
 button.setAttribute('aria-expanded',String(!peopleListCollapsed));button.setAttribute('aria-label',label);button.title=label;
};
function currentListPeople(){
 return filterPeopleByNameAndGroups(selectedPeople(),GROUPS.filter(g=>$(g.filter).checked).map(g=>g.id),$('search').value);
}
function renderPeople(){
  const ps=selectedPeople(),shown=currentListPeople();
  $('exportNames').disabled=!shown.length;
  const visibleIds=new Set(shown.map(p=>p.id));for(const id of selectedPointIds)if(!visibleIds.has(id))selectedPointIds.delete(id);
  $('detailCount').textContent=`${shown.length} de ${ps.length}`;
  $('people').innerHTML=shown.map(p=>`<div class="person-row">${selectingPeople?`<label class="person-select"><input type="checkbox" data-select-point="${escapeHTML(p.id)}" aria-label="Seleccionar ${escapeHTML(p.name)}" ${selectedPointIds.has(p.id)?'checked':'' }></label>`:''}<button class="person" data-person="${escapeHTML(p.id)}">${personDot(p)}<span>${escapeHTML(p.name)}<small>${escapeHTML(groupLabels(p))}</small></span></button><button class="point-manage" data-manage-point="${escapeHTML(p.id)}" aria-label="Editar ${escapeHTML(p.name)}" title="Editar nombre, grupos o ubicación">Editar</button></div>`).join('')||'<p class="empty">No hay personas que coincidan.</p>';
  updateSelectionControls();
}
function repaint(){renderCards();renderPeople();const selectedTerritory=territory();$('territoryMeasures').hidden=!selectedTerritory;$('territoryMeasures').innerHTML=selectedTerritory?measurementsHTML(selectedTerritory):'';$('edit').disabled=!!territory()?.hidden;for(const t of state.polygons){const l=layers.get(t.id);if(l){l.setStyle({color:t.color,fillColor:t.color,weight:selected===t.id?4:2,fillOpacity:selected===t.id?.18:.08});l.setTooltipContent(escapeHTML(t.name)+' · '+members(t).length);}}}
function endEdit(){if(editing){editing=false;const t=territory();if(t)layers.get(t.id).pm.disable();document.body.classList.remove('editing');$('edit').textContent='Editar límites';setHint('');saveNow();}}
function select(id,fit=false){if(placingPoint){notify('Toca el mapa para ubicar el nuevo punto o vuelve a tocar «Añadir punto».');return;}if(drawing){notify('Termina o cancela el dibujo antes de cambiar de territorio.');return;}endEdit();selected=id;undoState=null;$('undo').disabled=true;const t=territory();$('editTools').hidden=!t;$('detailTitle').textContent=t?t.name:id==='outside'?'Sin territorio':'Todas las personas';if(t){$('territoryName').value=t.name;$('territoryColor').value=t.color;if(fit)focusTerritory(layers.get(id));}repaint();}
function addTerritory(t){
 const layer=L.polygon(t.rings,{color:t.color,fillOpacity:.08});layers.set(t.id,layer);if(!t.hidden)layer.addTo(map);
 layer.bindTooltip(escapeHTML(t.name),{permanent:true,direction:'center',className:'territory-label',interactive:false});
 layer.on('click',()=>{if(!drawing&&!editing&&!placingPoint)select(t.id);});
 layer.on('pm:change',()=>{t.rings=layer.getLatLngs().map(r=>r.map(c=>[c.lat,c.lng]));rebuildPointMarkers();repaint();changed();});
 return layer;
}
function locationSummary(people){return people.length===1?escapeHTML(people[0].name):people.length+' personas';}
function locationDetails(people){return '<div class="location-tooltip">'+people.map(p=>`<div><strong>${escapeHTML(p.name)}</strong><small>${escapeHTML(groupLabels(p))}</small></div>`).join('')+'</div>';}
function locationPopup(people){
 if(!people.length)return '';
 return `<section class="location-popup"><strong>${people.length===1?'Persona en esta ubicación':people.length+' personas en esta ubicación'}</strong>${people.map(p=>{const territories=state.polygons.filter(t=>containsPoint(p,t.rings)).map(t=>t.name).join(' · ')||'Sin territorio';return `<div class="location-person"><div class="location-person-info"><strong>${escapeHTML(p.name)}</strong><small>${escapeHTML(groupLabels(p))}</small><small>${escapeHTML(territories)}</small></div><button data-manage-point="${escapeHTML(p.id)}" aria-label="Editar ${escapeHTML(p.name)}">Editar</button></div>`;}).join('')}<div class="actions location-actions"><button data-duplicate-point="${escapeHTML(people[0].id)}">Duplicar punto</button></div></section>`;
}
function rebuildPointMarkers(){
 closePointFan();map.closePopup();for(const group of pointClusters.values()){group.clearLayers();map.removeLayer(group);}pointClusters.clear();markers.clear();
 const buckets=new Map();
 for(const location of groupPeopleByLocation(state.points)){
  if(!pointVisibleInTerritories(location,state.polygons))continue;
  const visible=location.people.filter(matchesFilters);if(!visible.length)continue;const shown=visible;
  const clusterKey=pointTerritoryKey(location,state.polygons);
  const marker=L.marker([location.lat,location.lng],{icon:locationIcon(shown,true),personCount:visible.length,clusterKey,pane:'peoplePane',pmIgnore:true,snapIgnore:true,draggable:false,keyboard:true,title:shown.map(p=>p.name+': '+groupLabels(p)).join('; '),bubblingMouseEvents:false});
  marker.bindTooltip(labelsVisible?locationSummary(shown):locationDetails(shown),{permanent:labelsVisible,direction:'right',offset:[12,0],className:'person-label',interactive:false});
  marker.on('mouseover',()=>marker.setTooltipContent(locationDetails(shown)));
  marker.on('mouseout',()=>{if(labelsVisible)marker.setTooltipContent(locationSummary(shown));});
  marker.bindPopup(()=>locationPopup(shown),{maxWidth:340});
  marker.on('click',()=>{if(placingPoint)finishPointLocation({lat:location.lat,lng:location.lng});});
  for(const p of location.people)markers.set(p.id,marker);
  if(!buckets.has(clusterKey))buckets.set(clusterKey,[]);buckets.get(clusterKey).push(marker);
 }
 for(const [key,locationMarkers]of buckets){const group=createPointClusterGroup();pointClusters.set(key,group);group.addLayers(locationMarkers);}
}
function buildMap(){for(const l of layers.values())map.removeLayer(l);layers.clear();for(const t of state.polygons)addTerritory(t);applyPointFilters();}
function fitMainConcentration(){const coords=initialMapCoordinates(state);if(coords.length)map.fitBounds(coords,{padding:[35,110],maxZoom:16});}
function applyPointFilters(){rebuildPointMarkers();renderPeople();}
function stopDraw(){map.pm.disableDraw();drawing=false;$('draw').setAttribute('aria-pressed','false');setHint('');document.body.classList.remove('editing');}
$('draw').onclick=()=>{
 if(pickingPointLocation){cancelPointLocation();return;}
 if(drawing){stopDraw();return;}
 if(placingPoint)stopPointPlacement();endEdit();map.closePopup();drawing=true;
 $('draw').setAttribute('aria-pressed','true');document.body.classList.add('editing');
 setHint('Marca al menos 3 esquinas y toca la primera para cerrar. Toca otra vez el botón de polígono para cancelar.',true);
 map.pm.enableDraw('Polygon',{snappable:false,allowSelfIntersection:false,pathOptions:{color:'#126754',fillOpacity:.15}});
};
map.on('pm:create',e=>{const rings=e.layer.getLatLngs().map(r=>r.map(c=>[c.lat,c.lng]));map.removeLayer(e.layer);stopDraw();const t={id:crypto.randomUUID?crypto.randomUUID():'t'+Date.now(),name:'Territorio nuevo '+(state.polygons.length+1),color:'#126754',rings};state.polygons.push(t);addTerritory(t);rebuildPointMarkers();select(t.id);changed();notify('Territorio creado. Puedes cambiar su nombre y editar los límites.');});
function toggleVisibility(id,part){
 if(placingPoint){notify('Termina de añadir el punto o vuelve a tocar «Añadir punto».');return;}
 if(drawing){notify('Termina o cancela el dibujo antes de cambiar la visibilidad.');return;}
 const t=state.polygons.find(t=>t.id===id);if(!t)return;
 if(t.id===selected)endEdit();
 setTerritoryVisibility(t,part);const layer=layers.get(t.id);
 if(t.hidden)map.removeLayer(layer);else if(!map.hasLayer(layer))layer.addTo(map);
 rebuildPointMarkers();repaint();changed();
}
$('cards').onclick=e=>{const visibility=e.target.closest('[data-visibility]');if(visibility){toggleVisibility(visibility.dataset.visibility,visibility.dataset.visibilityPart);return;}const b=e.target.closest('[data-id]');if(b)select(b.dataset.id,true);};
$('outside').onclick=()=>select('outside');
$('allPeople').onclick=()=>select('all');
function focusPerson(id){
 const person=state.points.find(p=>p.id===id),marker=markers.get(id);if(!person)return;
 if(!pointVisibleInTerritories(person,state.polygons)){notify('Este punto está oculto. Activa «Personas» en los territorios que lo contienen para verlo en el mapa.');return;}
 if(!marker)return;
 map.setView([person.lat,person.lng],Math.max(map.getZoom(),17));
 const group=pointClusters.get(marker.options.clusterKey);if(group)group.zoomToShowLayer(marker,()=>marker.openPopup());
 if(innerWidth<900)$('map').scrollIntoView({behavior:'smooth',block:'center'});
}
$('people').onclick=e=>{const manage=e.target.closest('[data-manage-point]');if(manage){openPointEditor(manage.dataset.managePoint);return;}const b=e.target.closest('[data-person]');if(b)focusPerson(b.dataset.person);};
$('edit').onclick=()=>{const t=territory();if(!t||drawing||placingPoint||t.hidden)return;if(editing){endEdit();return;}undoState=structuredClone(t.rings);$('undo').disabled=false;editing=true;document.body.classList.add('editing');$('edit').textContent='Listo: terminar edición';setHint('Arrastra las esquinas. Toca los puntos intermedios para añadir vértices. La lista se actualiza al moverlos.');layers.get(t.id).pm.enable({allowSelfIntersection:false,snappable:false,removeLayerBelowMinVertexCount:false});if(innerWidth<900)$('map').scrollIntoView({behavior:'smooth',block:'center'});};
$('undo').onclick=()=>{const t=territory();if(!t||!undoState)return;endEdit();t.rings=structuredClone(undoState);layers.get(t.id).setLatLngs(t.rings);undoState=null;$('undo').disabled=true;rebuildPointMarkers();repaint();changed();notify('Se restauraron los límites anteriores a esta edición.');};
$('territoryName').onchange=()=>{const t=territory();if(!t)return;const name=$('territoryName').value.trim();if(!name){$('territoryName').value=t.name;notify('Escribe un nombre para el territorio.');return;}t.name=name;$('detailTitle').textContent=name;repaint();changed();};
$('territoryColor').oninput=()=>{const t=territory();if(t){t.color=$('territoryColor').value;repaint();changed();}};
function confirmAction(title,text,action){$('confirmTitle').textContent=title;$('confirmText').textContent=text;$('confirmDialog').showModal();$('confirmYes').onclick=()=>{$('confirmDialog').close();action();};}
$('confirmNo').onclick=()=>$('confirmDialog').close();
$('remove').onclick=()=>{const t=territory();if(!t)return;confirmAction('Eliminar territorio',`¿Eliminar «${t.name}»? Las personas se conservarán en el mapa.`,()=>{endEdit();map.removeLayer(layers.get(t.id));layers.delete(t.id);state.polygons=state.polygons.filter(x=>x.id!==t.id);rebuildPointMarkers();select('all');changed();notify('Territorio eliminado.');});};
$('search').oninput=renderPeople;for(const g of GROUPS)$(g.filter).onchange=applyPointFilters;
$('labels').onclick=()=>{
 labelsVisible=!labelsVisible;const button=$('labels'),label=labelsVisible?'Ocultar nombres de personas':'Mostrar nombres de personas';
 button.setAttribute('aria-pressed',String(labelsVisible));button.setAttribute('aria-label',label);button.title=label;
 button.innerHTML=labelsVisible?"<svg class=\"icon\" aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></svg>":"<svg class=\"icon\" aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A11 11 0 0 1 12 5c5.5 0 9 7 9 7a17 17 0 0 1-2.7 3.4M6.2 6.2A18 18 0 0 0 3 12s3.5 7 9 7a10 10 0 0 0 5.2-1.5\"/></svg>";
 rebuildPointMarkers();
};

function updateTerritoryLabels(){
 $('map').classList.toggle('territory-names-hidden',!territoryLabelsVisible);
 const button=$('territoryLabels'),label=(territoryLabelsVisible?'Ocultar':'Mostrar')+' nombres de territorios';
 button.setAttribute('aria-pressed',String(territoryLabelsVisible));button.setAttribute('aria-label',label);button.title=label;
 button.innerHTML='<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m20.59 13.41-7.18 7.18a2 2 0 0 1-2.82 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82Z"/><path d="M7 7h.01"/>OFF</svg>'.replace('OFF',territoryLabelsVisible?'':'<path d="m3 3 18 18"/>');
}
$('territoryLabels').onclick=()=>{
 territoryLabelsVisible=!territoryLabelsVisible;updateTerritoryLabels();
 try{localStorage.setItem(TERRITORY_LABELS_KEY,String(territoryLabelsVisible));}
 catch(e){notify('La vista se actualizó, pero no se pudo guardar esta preferencia en el navegador.');}
};
updateTerritoryLabels();

$('exportNames').onclick=()=>{
 if(drawing||placingPoint){notify('Termina o cancela la acción sobre el mapa primero.');return;}
 endEdit();
 const people=currentListPeople(),t=territory();
 const polygons=t?[t]:selected==='outside'?[]:state.polygons;
 const groups=GROUPS.filter(g=>$(g.filter).checked).map(g=>g.id);
 const text=makeNamesText(people,polygons,groups);
 if(!text){notify('No hay personas en la lista actual para exportar.');return;}
 $('namesText').value=text;
 $('namesScope').textContent=(t?t.name:selected==='outside'?'Sin territorio':'Todas las personas')+' · '+people.length+' persona(s). Se aplican la búsqueda y los filtros de grupos actuales.';
 $('namesDialog').showModal();
};
$('closeNames').onclick=()=>$('namesDialog').close();
$('copyNames').onclick=async()=>{
 const text=$('namesText').value;
 try{await navigator.clipboard.writeText(text);notify('Nombres copiados.');}
 catch(e){$('namesText').focus();$('namesText').select();notify('No se pudo copiar automáticamente. El texto está seleccionado para que lo copies.');}
};
$('downloadNames').onclick=()=>{
 const blob=new Blob(['\ufeff'+$('namesText').value],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download='termap-nombres-'+new Date().toISOString().slice(0,10)+'.txt';link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);notify('Lista de nombres descargada.');
};

$('export').onclick=()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='termap-copia-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notify('Copia exportada con puntos y territorios.');};
$('import').onclick=()=>{if(placingPoint){notify('Termina de añadir el punto o vuelve a tocar «Añadir punto».');return;}if(drawing){notify('Termina o cancela el dibujo primero.');return;}$('file').click();};
$('file').onchange=async()=>{
 const f=$('file').files[0];$('file').value='';if(!f)return;
 try{
  if(f.size>12*1024*1024)throw Error('La copia supera el límite de 12 MB.');
  const data=JSON.parse(await f.text());
  if(!data||![1,2].includes(data.schema)||(!Array.isArray(data.points)&&!Array.isArray(data.polygons)))throw Error('La copia no tiene un formato compatible.');
  pendingImport=data;$('importModeReplace').checked=true;$('importModeInclude').checked=false;
  for(const [id,key] of [['importPoints','points'],['importPolygons','polygons']]){
   $(id).disabled=!Array.isArray(data[key]);$(id).checked=!$(id).disabled;
   $(id+'Count').textContent=Array.isArray(data[key])?data[key].length:'No incluidos';
  }
  $('importError').textContent='';updateImportSummary();$('importDialog').showModal();
 }catch(e){pendingImport=null;notify(e.message||'No se pudo leer la copia.');}
};
function selectedImportOptions(){return {points:$('importPoints').checked,polygons:$('importPolygons').checked,mode:$('importModeInclude').checked?'include':'replace'};}
function updateImportSummary(){
 const options=selectedImportOptions(),{points,polygons,mode}=options;
 $('applyImport').disabled=!points&&!polygons;$('applyImport').textContent=mode==='include'?'Incluir selección':'Reemplazar selección';
 $('importModeHint').textContent=mode==='include'?'Lo existente se conserva. Los registros idénticos con el mismo ID se omiten; si el ID coincide pero los datos son distintos, se añade una copia con un ID nuevo.':'Lo marcado reemplaza esos datos en este navegador. Lo no marcado se conserva. Exporta una copia antes si deseas conservar los datos que reemplazarás.';
 if(!points&&!polygons){$('importSummary').textContent='Selecciona qué deseas importar.';return;}
 try{
  const next=applySelectiveImport(state,pendingImport,options);
  $('importSummary').textContent=mode==='include'
   ?'Se incluirán '+(next.points.length-state.points.length)+' personas y '+(next.polygons.length-state.polygons.length)+' territorios. No se reemplaza lo que ya tienes.'
   :points&&polygons?'Se reemplazarán las personas y los territorios actuales.':points?'Se reemplazarán las personas. Tus territorios se conservarán.':'Se reemplazarán los territorios. Tus personas se conservarán.';
 }catch(error){$('applyImport').disabled=true;$('importSummary').textContent='No se puede importar esta selección.';$('importError').textContent=error.message||'Revisa la copia.';}
}
$('importForm').onchange=()=>{$('importError').textContent='';updateImportSummary();};
$('closeImport').onclick=()=>$('importDialog').close();
$('importDialog').addEventListener('close',()=>{pendingImport=null;});
$('importForm').onsubmit=e=>{
 e.preventDefault();if(!pendingImport)return;
 try{
  const imported=applySelectiveImport(state,pendingImport,selectedImportOptions());
  endEdit();state=imported;selectedPointIds.clear();selectingPeople=false;
  $('importDialog').close();buildMap();select('all');fitMainConcentration();changed();notify('Datos seleccionados importados.');
 }catch(e){$('importError').textContent=e.message||'No se pudo importar la copia.';}
};

function stopPointPlacement(){if(pointPreview){map.removeLayer(pointPreview);pointPreview=null;}placingPoint=false;$('addPoint').setAttribute('aria-pressed','false');map.getContainer().classList.remove('placing-point');document.body.classList.remove('editing');setHint('');}
$('addPoint').onclick=()=>{
 if(pickingPointLocation){cancelPointLocation();return;}
 if(placingPoint){stopPointPlacement();return;}
 if(drawing)stopDraw();endEdit();map.closePopup();placingPoint=true;
 pointPreview=L.circleMarker(map.getCenter(),{radius:8,className:'placing-preview',color:'#fff',weight:2,opacity:0,fillColor:'#fff',fillOpacity:0,interactive:false,pane:'peoplePane',pmIgnore:true,snapIgnore:true}).addTo(map);
 $('addPoint').setAttribute('aria-pressed','true');map.getContainer().classList.add('placing-point');document.body.classList.add('editing');
 setHint('Toca el mapa para ubicar a la persona. Toca otra vez el botón del pin para cancelar.',true);
 if(innerWidth<900)$('map').scrollIntoView({behavior:'smooth',block:'center'});
};

map.on('mousemove',e=>{
 if(!placingPoint||!pointPreview)return;
 pointPreview.setLatLng(e.latlng).setStyle({opacity:.85,fillOpacity:.5});
});
map.getContainer().addEventListener('pointerleave',()=>{
 if(pointPreview)pointPreview.setStyle({opacity:0,fillOpacity:0});
});

function resumePointDialog(){
 map.closePopup();
 $('cancelPointLocation').hidden=true;
 $('pointLocation').textContent=`Ubicación: ${pointDraft.lat.toFixed(6)}, ${pointDraft.lng.toFixed(6)}`;
 $('pointDialog').showModal();$('pickPointLocation').focus();
}
function cancelPointLocation(){
 if(!pickingPointLocation)return;
 pickingPointLocation=false;stopPointPlacement();resumePointDialog();
}
$('cancelPointLocation').onclick=cancelPointLocation;
$('pickPointLocation').onclick=()=>{
 if(!pointDraft)return;
 $('pointDialog').close();closePointFan();map.closePopup();pickingPointLocation=true;placingPoint=true;
 $('cancelPointLocation').hidden=false;$('addPoint').setAttribute('aria-pressed','true');
 map.getContainer().classList.add('placing-point');document.body.classList.add('editing');
 map.invalidateSize();map.setView([pointDraft.lat,pointDraft.lng],Math.max(map.getZoom(),17));
 pointPreview=L.circleMarker(pointDraft,{radius:8,className:'placing-preview',color:'#fff',weight:2,opacity:.85,fillColor:'#fff',fillOpacity:.5,interactive:false,pane:'peoplePane',pmIgnore:true,snapIgnore:true}).addTo(map);
 setHint('Toca el nuevo lugar. «Cancelar ubicación» o Esc vuelve al formulario sin mover el punto. Guarda al terminar.',true);
 if(innerWidth<900)$('map').scrollIntoView({behavior:'smooth',block:'center'});
};
function finishPointLocation(latlng){
 if(!placingPoint)return;
 const coords=map.wrapLatLng(latlng);pointDraft={lat:coords.lat,lng:coords.lng};
 const wasPicking=pickingPointLocation;pickingPointLocation=false;stopPointPlacement();
 if(wasPicking)resumePointDialog();else showPointDialog(null);
}
map.on('click',e=>finishPointLocation(e.latlng));
function openPointEditor(id){if(drawing||placingPoint){notify('Termina o cancela la acción sobre el mapa primero.');return;}const p=state.points.find(p=>p.id===id);if(!p)return;endEdit();map.closePopup();showPointDialog(p);}
function showPointDialog(p){
 editingPointId=p?p.id:null;$('pointForm').reset();$('pointTitle').textContent=p?'Editar persona':'Añadir punto';
 $('pointNameField').hidden=false;$('pointName').required=true;$('pointName').disabled=false;$('pointName').value=p?p.name:'';$('pointName').setCustomValidity('');
 $('pointIdentity').hidden=true;
 for(const g of GROUPS)$('pointGroup-'+g.id).checked=p?personGroups(p).includes(g.id):g.id==='publicador';
 $('pointGroupError').textContent='';const coords=p||pointDraft;pointDraft={lat:coords.lat,lng:coords.lng};
 $('pointLocation').textContent=`Ubicación: ${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`;
 $('pointEditNote').hidden=!p;$('deletePoint').hidden=!p;$('duplicatePoint').hidden=!p;$('pointDialog').showModal();
}
$('closePoint').onclick=()=>$('pointDialog').close();
$('pointForm').onsubmit=e=>{
 e.preventDefault();const name=$('pointName').value.trim(),groups=GROUPS.filter(g=>$('pointGroup-'+g.id).checked).map(g=>g.id);
 if(!name){$('pointName').setCustomValidity('Escribe el nombre de la persona.');$('pointName').reportValidity();return;}
 if(!groups.length){$('pointGroupError').textContent='Selecciona al menos un grupo.';return;}
 if(!pointDraft){$('pointGroupError').textContent='Elige una ubicación en el mapa.';return;}
 const wasEditing=!!editingPointId;
 try{
  const details={name,groups,lat:pointDraft.lat,lng:pointDraft.lng};
  if(wasEditing)state=updatePersonDetails(state,editingPointId,details);
  else{
   if(state.points.length>=20000){notify('Se alcanzó el límite de puntos.');return;}
   const person={id:crypto.randomUUID?crypto.randomUUID():'p'+Date.now(),...details};
   state=validateState({...state,points:[...state.points,person]});
   for(const g of GROUPS)if(groups.includes(g.id))$(g.filter).checked=true;
  }
 }catch(error){$('pointGroupError').textContent=error.message||'No se pudo guardar la persona.';return;}
 $('pointDialog').close();pointDraft=null;applyPointFilters();repaint();changed();notify(wasEditing?'Nombre, grupos y ubicación actualizados.':'Punto añadido.');
};
$('pointForm').addEventListener('keydown',e=>{
 if(e.isComposing||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return;
 const shortcutGroups={'1':'anciano','2':'siervo','3':'precursor','4':'publicador'};
 if(shortcutGroups[e.key]&&e.target.closest('#pointGroups input[type="checkbox"]')){
  e.preventDefault();const checkbox=$('pointGroup-'+shortcutGroups[e.key]);
  checkbox.checked=!checkbox.checked;checkbox.dispatchEvent(new Event('change',{bubbles:true}));
  $('pointGroupError').textContent='';return;
 }
 if(e.key!=='Enter'||e.target.closest('button,textarea,a'))return;
 e.preventDefault();$('pointForm').requestSubmit();
});
$('pointName').oninput=()=>$('pointName').setCustomValidity('');
$('deletePoint').onclick=()=>{const p=state.points.find(p=>p.id===editingPointId);if(!p)return;$('pointDialog').close();confirmAction('Eliminar punto',`¿Eliminar a «${p.name}» del mapa? Se actualizarán los conteos de los territorios.`,()=>{state.points=state.points.filter(x=>x.id!==p.id);applyPointFilters();repaint();changed();notify('Punto eliminado.');});};
function duplicatePoint(id){
 if(drawing||placingPoint){notify('Termina o cancela la acción sobre el mapa primero.');return;}
 const source=state.points.find(p=>p.id===id);if(!source)return;
 if(state.points.length>=20000){notify('Se alcanzó el límite de puntos.');return;}
 endEdit();map.closePopup();$('pointDialog').close();
 pointDraft={lat:source.lat,lng:source.lng};showPointDialog(null);
 $('pointTitle').textContent='Añadir persona en la misma ubicación';
 $('pointName').focus();
}
$('duplicatePoint').onclick=()=>duplicatePoint(editingPointId);
$('map').addEventListener('click',e=>{
 const duplicate=e.target.closest('[data-duplicate-point]');if(duplicate){e.stopPropagation();duplicatePoint(duplicate.dataset.duplicatePoint);return;}
 const button=e.target.closest('[data-manage-point]');if(button){e.stopPropagation();openPointEditor(button.dataset.managePoint);}
},true);
function selectedKmlOptions(){return {polygonIds:[...$('kmlTerritories').querySelectorAll('input:checked')].map(input=>input.value),groups:GROUPS.filter(g=>$(g.kml).checked).map(g=>g.id),insideOnly:$('kmlInsideOnly').checked};}
function updateKmlSummary(){const result=makeKml(state,selectedKmlOptions());$('kmlSummary').textContent=`Se exportarán ${result.polygonCount} territorios y ${result.pointCount} puntos.`;$('downloadKml').disabled=!result.polygonCount&&!result.pointCount;}
$('exportKml').onclick=()=>{if(drawing||placingPoint){notify('Termina o cancela la acción sobre el mapa primero.');return;}endEdit();$('kmlTerritories').innerHTML=state.polygons.map(t=>`<label><input type="checkbox" value="${escapeHTML(t.id)}" ${t.hidden?'':'checked'}> ${escapeHTML(t.name)}</label>`).join('')||'<p>No hay territorios.</p>';for(const g of GROUPS)$(g.kml).checked=false;$('kmlInsideOnly').checked=true;updateKmlSummary();$('kmlDialog').showModal();};
$('kmlForm').onchange=updateKmlSummary;
$('closeKml').onclick=()=>$('kmlDialog').close();
$('kmlForm').onsubmit=e=>{e.preventDefault();const result=makeKml(state,selectedKmlOptions());if(!result.polygonCount&&!result.pointCount)return;const url=URL.createObjectURL(new Blob([result.xml],{type:'application/vnd.google-earth.kml+xml;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='termap-'+new Date().toISOString().slice(0,10)+'.kml';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('kmlDialog').close();notify('KML exportado: '+result.polygonCount+' territorios y '+result.pointCount+' puntos.');};

function resetExpiredData(){
  clearTimeout(saveTimer);dirty=false;
  if(editing){const t=territory();if(t)layers.get(t.id)?.pm.disable();editing=false;$('edit').textContent='Editar límites';}
  pickingPointLocation=false;$('cancelPointLocation').hidden=true;
  if(drawing)stopDraw();if(placingPoint)stopPointPlacement();
  for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
  map.closePopup();pointDraft=null;editingPointId=null;undoState=null;
  pendingImport=null;selectedPointIds.clear();selectingPeople=false;state=validateState(SEED);selected='all';$('search').value='';$('undo').disabled=true;
  buildMap();select('all');setHint('');
  setSaveStatus('error','Datos eliminados por inactividad');
  notify('Los datos de Termap se eliminaron tras 15 días sin actividad. Importa una copia para continuar.');
}
function checkExpiration(){
  if(!retention)return false;
  try{if(!retention.isExpired())return false;retention.clear();resetExpiredData();return true;}
  catch(e){setSaveStatus('error','No se pudo comprobar el plazo');return false;}
}
function noteActivity(event){
  if(document.visibilityState==='hidden'||!event.isTrusted)return;
  if(checkExpiration()){event.preventDefault();event.stopImmediatePropagation();return;}
  try{retention?.touch();}catch(e){setSaveStatus('error','No se pudo guardar la actividad');}
}
for(const eventName of ['pointerdown','keydown','input','change','wheel'])document.addEventListener(eventName,noteActivity,{capture:true,passive:false});
setInterval(checkExpiration,60000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkExpiration();});
window.addEventListener('pageshow',event=>{if(event.persisted)checkExpiration();});
window.addEventListener('storage',event=>{
  if(event.key===TERRITORY_LABELS_KEY||event.key===null){territoryLabelsVisible=event.key===null||event.newValue!=='false';updateTerritoryLabels();}
  if((event.key===KEY&&event.newValue===null)||(event.key===null&&!localStorage.getItem(KEY)))resetExpiredData();
  else if(event.key===retention?.activityKey)checkExpiration();
});

document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(pickingPointLocation){e.preventDefault();cancelPointLocation();}else if(placingPoint)stopPointPlacement();else if(drawing)stopDraw();else endEdit();}});
buildMap();select('all');fitMainConcentration();if(!restorationMessage)saveNow();if(restorationMessage){setSaveStatus('error','Revisa la recuperación');notify(restorationMessage);}

function updateSelectionControls(){
 $('selectionTools').hidden=!selectingPeople;
 $('toggleSelection').textContent=selectingPeople?'Cancelar selección':'Seleccionar personas';
 $('toggleSelection').setAttribute('aria-pressed',String(selectingPeople));
 $('selectionCount').textContent=selectedPointIds.size+' seleccionadas';
 $('deleteSelected').disabled=!selectedPointIds.size;
 const inputs=[...$('people').querySelectorAll('[data-select-point]')];
 $('selectVisible').disabled=!inputs.length;
 $('selectVisible').textContent=inputs.length&&inputs.every(input=>input.checked)?'Desmarcar visibles':'Seleccionar visibles';
}
$('toggleSelection').onclick=()=>{
 selectingPeople=!selectingPeople;selectedPointIds.clear();renderPeople();
 if(selectingPeople){
  const firstCheckbox=$('people').querySelector('[data-select-point]');
  if(firstCheckbox)firstCheckbox.scrollIntoView({block:'nearest',inline:'nearest'});
  else notify('No hay personas en esta lista. Revisa el territorio, la búsqueda y los filtros.');
 }
};
$('people').addEventListener('change',e=>{
 const input=e.target.closest('[data-select-point]');if(!input)return;
 if(input.checked)selectedPointIds.add(input.dataset.selectPoint);else selectedPointIds.delete(input.dataset.selectPoint);
 updateSelectionControls();
});
$('selectVisible').onclick=()=>{
 const inputs=[...$('people').querySelectorAll('[data-select-point]')],all=inputs.every(input=>input.checked);
 for(const input of inputs){input.checked=!all;if(all)selectedPointIds.delete(input.dataset.selectPoint);else selectedPointIds.add(input.dataset.selectPoint);}
 updateSelectionControls();
};
$('deleteSelected').onclick=()=>{
 if(drawing||placingPoint){notify('Termina o cancela la acción sobre el mapa primero.');return;}
 const people=state.points.filter(p=>selectedPointIds.has(p.id));if(!people.length)return;
 const ids=new Set(people.map(p=>p.id));
 const names=people.slice(0,8).map(p=>p.name).join(', ')+(people.length>8?' y '+(people.length-8)+' más':'');
 confirmAction('Eliminar personas seleccionadas',`¿Eliminar ${people.length} persona(s)? ${names}. Se eliminarán del mapa y de todos los territorios. Esta acción no se puede deshacer.`,()=>{
  endEdit();state=removePeopleByIds(state,ids);selectedPointIds.clear();applyPointFilters();repaint();changed();notify(people.length+' persona(s) eliminada(s).');
 });
};


function renderMarkerExamples(){
 const examples=[
  {people:[{name:'Ejemplo',groups:['anciano']}],text:'Una persona de un grupo: punto de un solo color.'},
  {people:[{name:'Ejemplo',groups:['anciano','precursor']}],text:'Una persona de varios grupos: punto dividido en colores, sin número.'},
  {people:[{name:'Ejemplo 1',groups:['anciano']},{name:'Ejemplo 2',groups:['anciano']}],text:'Dos personas en la misma ubicación y del mismo grupo: punto algo mayor con un 2 blanco.'},
  {people:[{name:'Ejemplo 1',groups:['anciano']},{name:'Ejemplo 2',groups:['precursor','publicador']}],text:'Dos personas en la misma ubicación con varios grupos: número blanco sobre los colores combinados.'}
 ];
 $('markerExamples').innerHTML=examples.map(example=>{
  const icon=locationIcon(example.people);
  return '<div class="symbol-row"><span class="symbol-sample" aria-hidden="true"><span class="'+icon.options.className+'">'+icon.options.html+'</span></span><p>'+example.text+'</p></div>';
 }).join('');
}
renderMarkerExamples();

function renderTerritoryVisibilityExamples(){
 const examples=[
  ['all','Todo: oculta el territorio y sus puntos; si ambos están ocultos, los muestra. Ámbar indica visibilidad parcial: al tocar, oculta ambos.'],
  ['polygon','Territorio: el ojo muestra u oculta únicamente el polígono y su nombre.'],
  ['points','Personas: el pin muestra u oculta los puntos dentro del territorio.']
 ];
 $('territoryVisibilityExamples').innerHTML=examples.map(([part,text])=>'<div class="symbol-row"><span class="symbol-sample visibility-example" aria-hidden="true">'+territoryVisibilityIcon(part,false)+territoryVisibilityIcon(part,true)+'</span><p>'+text+' Verde indica visible; rojo, oculto.</p></div>').join('');
}
renderTerritoryVisibilityExamples();
