// The graph belongs to a run. Combat purchases commit on resume, camp edits on departure.
const RiftCamp=(()=>{
  const branches=[
    ['berserker','Кровь','#f27770','saw katana resonance','pierce crit bloodContract blood lifesteal desperation execute','Кровавый пир','+0,1% вампиризма и +12% базового урона',{lifesteal:.001,power:.12}],
    ['pyromancer','Пламя','#ff9957','firetrail flamethrower meteor','burnPower criticalMass thermoSiphon corpseFire killNova blackPowder','Живые угли','+40% к урону огня и +12% к размеру',{burnPower:2,projSize:.12}],
    ['chronomancer','Мороз','#87dcff','chrononeedles frost mirrordisc','cryoCapillary duration emergencyTeleport reversedClock shield feedback','Вечная зима','+24% к длительности и +10% к темпу',{duration:.24,fireRate:.1}],
    ['voidwalker','Пустота','#bd98ff','gravity riftlance prism','size shardAccumulator pursuitMark soulCollector glassReactor unstableDuplicator','Бездонное око','+24% к размеру и +15% к длительности',{projSize:.24,duration:.15}],
    ['vanguard','Арсенал','#ffd982','blaster mortar mines','multishot riftStabilizer power pocketForge velocity armor bossSlayer','Залп легиона','+1 снаряд и +1 пробитие',{projectiles:1,pierce:1}],
    ['guardian','Жизнь','#93dc96','aura seismic','vitality hunterAnchor regen thorns revive levelHeal magnet','Несокрушимый','+15% к здоровью и +18 брони',{maxHp:.15,armor:18}],
    ['duelist','Охота','#68e3ce','boomerang orbit','inertiaFlywheel speed scavenger crowdPower gildedLure echo','Приговор','+12% к шансу крита и +40% к силе крита',{crit:.12,critMult:.4}],
    ['engineer','Буря','#94a4ff','drone lightning nanoswarm','haste chainBonus cleanupProtocol dischargeCap levelPower','Грозовой хор','+20% к темпу и +10% к эху атак',{fireRate:.2,echo:.1}]
  ];
  const small=[
    ['Сила','+2% базового урона',{power:.02},'✧'],
    ['Пульс','+2% к максимуму HP',{maxHp:.02},'♡'],
    ['Ритм','+2% к темпу атак',{fireRate:.02},'»'],
    ['Дозор','+2 брони',{armor:2},'⌂'],
    ['Размах','+3% к размеру',{projSize:.03},'○'],
    ['Ветер','+2% к скорости бега',{speed:.02},'↗'],
    ['Точность','+1% к шансу крита',{crit:.01},'✦'],
    ['Притяжение','+6% к радиусу сбора',{pickup:.06},'∴']
  ];
  function create(run,upgrades,evolutions,weaponCap,itemCap){
    const nodes=new Map(),edges=[],links=new Map(),defs=new Map(upgrades.map(u=>[u.id,u]));
    const connect=(a,b)=>{
      links.get(a).push(b);links.get(b).push(a);edges.push([a,b]);
    };
    const start=branches.findIndex(b=>b[0]===run.hero),home='hub'+start;
    const bridges=[],flanks=[],starts=[],exits=[];
    branches.forEach(([hero,title,color,arms,items,key,desc,effect],i)=>{
      const base=i*Math.PI/4-Math.PI/2,hub='hub'+i;
      let serial=0;
      function add(id,r,angle,kind,cost,name,icon,info={},parents=[]){
        const x=Math.round(Math.cos(base+angle)*r),y=Math.round(Math.sin(base+angle)*r);
        nodes.set(id,{id,x,y,kind,cost,name,icon,title,color,...info});
        links.set(id,[]);
        parents.forEach(parent=>connect(parent,id));
        return id;
      }
      function passive(r,a,parents,large=false){
        let number=(serial+i)%small.length;
        if(number===1&&run.hardcore)number=0;
        const [name,detail,stats,icon]=small[number];
        return add('p'+i+'-'+serial++,r,a,'passive',large?2:1,large?'Печать · '+name:name,icon,
          {desc:large?detail.replace(/\d+/,n=>Number(n)*3):detail,effect:stats,factor:large?3:1},parents);
      }
      function gear(id,r,a,parents){
        const u=defs.get(id),weapon=u.type==='ОРУЖИЕ';
        return add(id,r,a,weapon?'weapon':'item',weapon?3:2,u.name,u.icon,{u},parents);
      }
      add(hub,184,0,'hub',1,title,'✥',{desc:'+2% базового урона · открывает пути ветки',effect:{power:.02}});
      bridges.push(passive(181,Math.PI/8,[hub]));
      const roots=[-.25,0,.25].map(a=>passive(267,a,[hub]));
      starts.push(roots[1]);
      const weapons=arms.split(' ');
      [0,-1,1].forEach((side,j)=>{
        const id=weapons[j],angle=side*.25;
        if(!id){passive(352,angle,[roots[side+1]],true);return;}
        gear(id,352,angle,[roots[side+1]]);
        const u=evolutions.find(e=>e.weapon===id);
        add(u.id,427,angle,'evo',3,u.name,u.icon,{u},[id]);
      });
      const fork=[-1,1].map(side=>passive(398,.125*side,[roots[1],roots[1+side]]));
      const ids=items.split(' ');
      const middle=[-.303,-.11,.11,.303].map((a,j)=>gear(ids[j],511,a,[fork[Math.floor(j/2)]]));
      const outer=[-1,0,1].map((side,j)=>passive(608,side*.213,[middle[j],middle[j+1]],true));
      [-1,0,1].forEach((side,j)=>{
        const id=ids[4+j];
        if(id)gear(id,687,side*.213,[outer[j]]);
        else passive(687,side*.213,[outer[j]]);
      });
      const tips=[-1,1].map(side=>passive(736,side*.105,[outer[1+side],outer[1]]));
      add('key'+i,815,0,'key',4,key,'✵',{desc,effect},tips);
      flanks.push(passive(572,-.341,[middle[0]]));
      connect(flanks[i],outer[0]);
      exits.push(passive(572,.341,[middle[3]],true));
    });
    for(let i=0;i<8;i++){
      const other=(i+1)%8;
      connect(bridges[i],'hub'+other);
      connect(exits[i],flanks[other]);
      // Each diameter is independent. The hero at the intersection isn't a node.
      if(i<4){
        const a='hub'+i,d='hub'+(i+4);
        connect(a,d);
        nodes.get(a).opposite=d;
        nodes.get(d).opposite=a;
      }
    }
    const weapons=Object.keys(run.weapons).filter(id=>run.weapons[id]);
    const initial=[home,...weapons,...evolutions.filter(e=>run.relics[e.id]).map(e=>e.id)];
    const build={owned:initial,ranks:Object.fromEntries(weapons.map(id=>[id,run.weapons[id]])),
      weapons,items:[],points:5};
    if(weapons.includes(branches[start][3].split(' ')[0]))build.owned.push(starts[start]);
    const evolutionNodes=[...nodes.values()].filter(n=>n.kind==='evo');
    return {nodes,edges,links,home,build,weaponCap,itemCap,evolutionNodes,cycle:1,earned:5,guardianBonus:0,gearXp:{},spentLives:0,lastLevel:1};
  }
  function evolutionBlock(n,build){
    if((build.ranks[n.u.weapon]||0)<8)return 'Нужен 8-й ранг оружия';
    if(!build.owned.includes(n.u.requires))return 'Сначала изучи предмет';
    return '';
  }
  function availableEvolutions(sk,build=sk.build){
    return sk.evolutionNodes.filter(n=>build.points>=n.cost&&!build.owned.includes(n.id)
      &&build.owned.includes(n.u.weapon)&&!evolutionBlock(n,build));
  }
  // Only live gear earns XP. The editor stages equipment changes without
  // copying, spending or resetting the progress of items in the pack.
  function rankCost(rank){
    return 100+50*(rank-1);
  }
  function progress(sk,id,rank=sk.build.ranks[id]){
    const max=sk.nodes.get(id).u.max;
    if(rank>=max)return {percent:100,label:'Максимальный ранг'};
    const xp=sk.gearXp[id]||0,need=rankCost(rank);
    return {percent:100*xp/need,label:Math.floor(xp)+' / '+need+' XP'};
  }
  function progressHTML(sk,id,rank){
    const {percent,label}=progress(sk,id,rank);
    return `<div class="gear-progress"><b>${label}</b><i class="gear-track" style="--xp:${percent}%"></i></div>`;
  }
  // Pay part of the next rest's guaranteed award during play. A final fight
  // with no further rest has no points to advance.
  function beginCycle(sk,start,encounter){
    sk.guardianBonus=0;
    sk.paid=0;
    sk.interval=(encounter-start)/5;
    sk.nextPoint=sk.interval>0?start+sk.interval:Infinity;
  }
  function advance(sk,time){
    if(!(time>=sk.nextPoint))return false;
    sk.build.points++;
    sk.paid++;
    sk.nextPoint=sk.paid<4?sk.nextPoint+sk.interval:Infinity;
    return true;
  }
  function award(sk,level,endless,bossRush){
    const index=sk.cycle++;
    const base=endless?6:bossRush?5:Math.min(13,3+2*index);
    const target=bossRush?8:Math.min(18,9+index*2);
    sk.earned=base+Math.min(2,Math.floor(2*(level-sk.lastLevel)/target))-(sk.paid||0)+sk.guardianBonus;
    sk.lastLevel=level;
    sk.build.points+=sk.earned;
  }
  function bonuses(sk){
    const total={};
    for(const id of sk.build.owned){
      const node=sk.nodes.get(id);
      for(const [key,value] of Object.entries(node.effect||{}))total[key]=(total[key]||0)+value*(node.factor||1);
    }
    return total;
  }

  const $=s=>document.querySelector(s),sky=$('#sky'),panel=$('#constellation'),search=$('#starSearch');
  const kinds={passive:'Пассивный',hub:'Исток',evo:'Эволюция',key:'Дар',item:'Предмет',weapon:'Оружие'};
  const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const clone=b=>({...b,owned:[...b.owned],weapons:[...b.weapons],items:[...b.items],ranks:{...b.ranks}});
  let run,sk,b,selected,hooks,history,view,results=[],pointer=null;
  const canFight=weapons=>weapons.some(id=>id!=='gravity'||run.hero==='voidwalker');
  const node=id=>sk.nodes.get(id),owned=id=>b.owned.includes(id),ready=id=>sk.links.get(id).some(owned);
  function forbid(n){
    if(n.kind==='weapon'&&run.challenge==='inferno'&&n.id!=='firetrail')return 'Только Огненный след';
    if(run.hardcore&&['vitality','glassReactor'].includes(n.id))return 'Недоступно в хардкоре';
    if(n.kind==='evo')return evolutionBlock(n,b);
    return '';
  }
  // Weighted route to the closest learned node, excluding inaccessible shortcuts.
  function path(target){
    const costs=new Map(b.owned.map(id=>[id,0])),pending=new Set(b.owned),prev=new Map();
    while(pending.size){
      let id;
      for(const key of pending)if(id===undefined||costs.get(key)<costs.get(id))id=key;
      if(id===target)break;
      pending.delete(id);
      for(const next of sk.links.get(id)){
        const n=node(next),cost=costs.get(id)+n.cost;
        if(next!==target&&forbid(n)||cost>=(costs.get(next)??Infinity))continue;
        costs.set(next,cost);prev.set(next,id);pending.add(next);
      }
    }
    const route=[];
    for(let id=target;id&&costs.has(id);id=prev.get(id))route.unshift(id);
    return {route,cost:costs.get(target)};
  }
  function position(){
    const w=sky.clientWidth/view.zoom,h=sky.clientHeight/view.zoom;
    sky.setAttribute('viewBox',`${view.x-w/2} ${view.y-h/2} ${w} ${h}`);
  }
  function focus(id,all=false){
    const n=node(id);
    view={x:all?0:n.x,y:all?0:n.y,zoom:all?Math.min(sky.clientWidth,sky.clientHeight)/1840:Math.min(1.35,Math.max(.69,sky.clientWidth/840))};
    position();
  }
  function zoom(scale,x=0,y=0){
    const z=view.zoom;
    view.zoom=Math.min(3,Math.max(.14,z*scale));
    view.x+=x*(1/z-1/view.zoom);view.y+=y*(1/z-1/view.zoom);position();
  }
  function gearButton(id){
    const {percent,label}=progress(sk,id,b.ranks[id]);
    return `<button title="${esc(node(id).name)} · ${label}" data-jump="${id}">${esc(node(id).icon)}<sub>${b.ranks[id]}</sub><i class="gear-track" style="--xp:${percent}%"></i></button>`;
  }
  let previewId=null;
  function highlight(route){
    for(const el of sky.querySelectorAll('.route,.path'))el.classList.remove('route','path');
    route.forEach((id,i)=>{
      sky.querySelector(`[data-star="${id}"]`).classList.add('path');
      if(!i)return;
      const prev=route[i-1];
      sky.querySelector(`[data-edge="${prev} ${id}"],[data-edge="${id} ${prev}"]`).classList.add('route');
    });
  }
  function draw(){
    const n=node(selected),{route,cost}=path(selected);
    const available=availableEvolutions(sk,b);
    $('#campEvolutions').innerHTML=available.length?
      '<small>✦ Можно эволюционировать</small>'+available.map(e=>
        `<button data-jump="${e.id}">${esc(node(e.u.weapon).name)} → ${esc(e.name)} · ${e.cost} ✧</button>`
      ).join(''):'';
    let html=[115,184,353,511,685,815,855].map(r=>`<circle class="orbit" r="${r}"/>`).join('');
    for(const [a,d] of sk.edges){
      const p=node(a),q=node(d),lit=owned(a)&&owned(d);
      html+=`<line data-edge="${a} ${d}" class="${p.opposite===d?'diameter ':''}${lit?'lit':''}" x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"/>`;
    }
    html+=`<g class="star-core"><circle r="91"/><circle r="82"/><text y="-15" font-size="54">${hooks.icon}</text><text y="25">${hooks.name}</text><text y="48" font-size="12">ЦИКЛ ${sk.cycle}</text></g>`;
    for(const p of sk.nodes.values()){
      const id=p.id,r=({hub:24,key:29,evo:21,weapon:24,item:20})[p.kind]||(p.cost===1?13:17);
      const cls=[owned(id)?'lit':ready(id)&&!forbid(p)?'ready':'',id===selected?'chosen':'',results.includes(id)?'match':''].join(' ');
      html+=`<g transform="translate(${p.x},${p.y})" data-star="${id}" class="star ${cls}" style="--ink:${p.color}">
        <title>${esc(p.name)} · ${owned(id)?'изучено':p.cost+' очк.'}</title>
        ${['evo','key'].includes(p.kind)?`<rect x="${-r*.9}" y="${-r*.9}" width="${r*1.8}" height="${r*1.8}" transform="rotate(45)"/>`:''}
        <circle r="${r}"/><text font-size="${p.icon.length>1?r*.79:r*1.15}">${esc(p.icon)}</text>
        ${id===selected||results.includes(id)?`<circle class="halo" r="${r+8}"/>`:''}
        ${p.kind==='hub'?`<text class="branch" y="${p.y<0?35:-35}">${p.name.toUpperCase()}</text>`:''}</g>`;
    }
    sky.innerHTML=html;
    previewId=null;
    highlight(route);
    const known=owned(selected),rank=b.ranks[selected],weapon=n.kind==='weapon',pool=weapon?b.weapons:b.items;
    const active=pool.includes(selected),full=pool.length>=(weapon?sk.weaponCap:sk.itemCap);
    let action='';
    if(!known){
      const reason=forbid(n)||(!ready(selected)?'Сначала изучи соседний узел':b.points<n.cost?'Мало очков':'');
      action=`<button id="learn" ${reason?'disabled':''}>${reason||'Изучить'} · ${n.cost} ✧</button>`;
      if(route.length>2)action+=`<button data-jump="${route[1]}">К началу пути · всего ${cost} ✧</button>`;
    }else if(rank&&hooks.resume){
      action='<p>'+(active?'Экипировано':'В запасе')+' · смена снаряжения у костра</p>';
    }else if(rank){
      action=`<button id="wear" ${active&&weapon&&!canFight(pool.filter(id=>id!==selected))?'disabled':''}>${active?'Снять':full?'Выбери замену ↓':'Экипировать'}</button>`;
      if(!active&&full)action+=pool.map(id=>`<button ${weapon&&!canFight(pool.map(old=>old===id?selected:old))?'disabled':''} data-replace="${id}">Вместо ${esc(node(id).name)}</button>`).join('');
    }
    if(n.opposite&&known)action+=`<button data-jump="${n.opposite}">Через центр ↔ ${node(n.opposite).name} · ${owned(n.opposite)?'✓':'1 ✧'}</button>`;
    const nextEvolution=weapon&&[...sk.nodes.values()].find(p=>p.u?.weapon===selected);
    const evolution=n.kind==='evo'?`<div class="requires">${[n.u.weapon,n.u.requires].map(id=>`<button data-jump="${id}">${id===n.u.weapon?(b.ranks[id]||0)+'/8':owned(id)?'✓':'○'} ${esc(node(id).name)}</button>`).join('')}</div>`:nextEvolution?`<button data-jump="${nextEvolution.id}">✧ ${esc(nextEvolution.name)} ↗</button>`:'';
    $('#starInfo').innerHTML=`<small style="color:${n.color}">${n.title} / ${kinds[n.kind]} ${known?' · ✓':''}</small>
      <h2>${esc(n.icon)} ${esc(n.name)} ${rank?rank+'/'+n.u.max:''}</h2>
      ${rank?progressHTML(sk,selected,rank):''}<p>${esc(n.desc||n.u.desc())}</p>${evolution}${action}`;
    if(n.id==='gravity'&&run.hero!=='voidwalker')$('#starInfo').insertAdjacentHTML('beforeend','<p>Колодец стягивает врагов. Для урона оставь ещё одно оружие.</p>');
    $('#campGear').innerHTML=[['Оружие',b.weapons,sk.weaponCap],['Предметы',b.items,sk.itemCap]].map(([label,list,cap])=>
      `<small>${label} ${list.length}/${cap}</small><div>${list.map(gearButton).join('')}${'<span>+</span>'.repeat(cap-list.length)}</div>`).join('')+
      `<small>В запасе</small><div>${Object.keys(b.ranks).filter(id=>!b.weapons.includes(id)&&!b.items.includes(id)).map(gearButton).join('')||'—'}</div>`;
    $('#souls').textContent=`${b.points} ✧ очк.`;
    $('#campUndo').disabled=!history.length;
    hint();
  }
  function hint(){
    $('#starHint').textContent=search.value?`Найдено ${results.length} · Enter ↓`:'Тяни карту · колесо для масштаба · золотой путь изучен';
  }
  function select(id,center=false){
    selected=id;if(center)focus(id);draw();
    panel.querySelector('aside').scrollTop=0;
  }
  panel.addEventListener('click',event=>{
    if(panel.hidden)return;
    const button=event.target.closest('button');
    if(!button||button.disabled)return;
    const {jump,replace}=button.dataset;
    if(jump)return select(jump,true);
    const n=node(selected),list=n.kind==='weapon'?b.weapons:b.items,cap=n.kind==='weapon'?sk.weaponCap:sk.itemCap;
    if(button.id==='campUndo'&&history.length){b=history.pop();draw();return;}
    if(button.id==='learn'&&!owned(selected)&&ready(selected)&&!forbid(n)&&b.points>=n.cost){
      history.push(clone(b));b.points-=n.cost;b.owned.push(selected);
      if(['weapon','item'].includes(n.kind)){
        b.ranks[selected]=1;
        if(list.length<cap)list.push(selected);
      }
    }else if(!hooks.resume&&(replace||button.id==='wear')&&b.ranks[selected]){
      const index=list.indexOf(selected);
      if(index<0&&!replace&&list.length>=cap)return;
      history.push(clone(b));
      if(index>=0)list.splice(index,1);
      else if(replace)list[list.indexOf(replace)]=selected;
      else list.push(selected);
    }else return;
    hooks.chime();draw();
  });

  sky.addEventListener('pointerdown',e=>{
    if(pointer)return;
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY,star:e.target.closest('[data-star]')?.dataset.star};
    sky.setPointerCapture(e.pointerId);
  });
  function preview(id){
    if(id===previewId||!sk)return;
    previewId=id;
    const {route,cost}=path(id||selected);
    highlight(route);
    if(!id)return hint();
    const status=owned(id)?'изучено':forbid(node(id))||(!route.length?'Нет пути':`весь путь · ${cost} ✧`);
    $('#starHint').textContent=`${node(id).name} · ${status}`;
  }
  sky.addEventListener('pointerleave',()=>preview(null));
  sky.addEventListener('pointermove',e=>{
    if(!pointer){
      preview(e.target.closest('[data-star]')?.dataset.star||null);
      return;
    }
    if(pointer.id!==e.pointerId)return;
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
    if(pointer.star&&Math.hypot(dx,dy)<5)return;
    pointer.star=null;pointer.x=e.clientX;pointer.y=e.clientY;
    preview(null);
    view.x-=dx/view.zoom;view.y-=dy/view.zoom;position();
  });
  sky.onpointerup=e=>{
    if(pointer?.id!==e.pointerId)return;
    if(pointer.star)select(pointer.star);
    pointer=null;
  };
  sky.onlostpointercapture=()=>pointer=null;
  sky.addEventListener('wheel',e=>{
    e.preventDefault();
    const rect=sky.getBoundingClientRect();
    zoom(e.deltaY<0?1.18:1/1.18,e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2);
  },{passive:false});
  new ResizeObserver(()=>{if(!panel.hidden&&view)position();}).observe(sky);
  $('#starHome').onclick=()=>select(sk.home,true);
  $('#starAll').onclick=()=>focus(sk.home,true);
  $('#inward').onclick=()=>zoom(1.3);
  $('#outward').onclick=()=>zoom(1/1.3);
  search.oninput=()=>{
    const query=search.value.toLowerCase().trim();
    results=query?[...sk.nodes.values()].filter(n=>(n.name+' '+kinds[n.kind]).toLowerCase().includes(query)).map(n=>n.id):[];
    if(results.length)select(results[0],true);else draw();
  };
  $('#starNext').onclick=()=>{if(results.length)select(results[(results.indexOf(selected)+1)%results.length],true);};
  function toggle(){
    if(hooks.resume&&!panel.hidden){hooks.resume();return;}
    hooks.stop();
    panel.hidden=!panel.hidden;
    $('#ember').hidden=!panel.hidden;
    const reward=sk.guardianBonus?`+${sk.earned-sk.guardianBonus} за цикл · +${sk.guardianBonus} за стражей`:`+${sk.earned}`;
    $('#campCycle').textContent=`ЦИКЛ ${sk.cycle}  /  ${hooks.name}  ·  ${b.points} ✧  (${reward})`;
    if(!panel.hidden){
      if(!view)focus(selected);else position();
      draw();$('#campClose').focus({preventScroll:true});
      if(hooks.jump)panel.querySelector('aside').scrollTop=0;
    }else{
      const count=availableEvolutions(sk,b).length;
      $('#campOpen').textContent=count?`[ E ] Эволюции · ${count}`:'[ E ] Созвездие Бездны';
      document.activeElement.blur();
    }
  }
  $('#campOpen').onclick=$('#campClose').onclick=toggle;
  $('#campCodex').onclick=()=>hooks.codex(({item:'items',weapon:'weapons',evo:'evolutions'})[node(selected).kind]||'heroes',node(selected).u?selected:run.hero);
  $('#campGo').onclick=()=>hooks.go();
  $('#campQuit').onclick=()=>{
    if($('#campQuit').textContent==='Завершить забег?')hooks.quit();
    else $('#campQuit').textContent='Завершить забег?';
  };
  function key(e){
    if(e.target===search&&e.code!=='Escape'){
      if(e.code==='Enter')$('#starNext').click();
      return true;
    }
    if(e.code==='KeyE'||e.code==='Tab'||e.code==='Escape'){
      e.preventDefault();if(!e.repeat)toggle();return true;
    }
    if(e.code==='KeyC'&&!panel.hidden&&!e.repeat)$('#campCodex').click();
    return !panel.hidden;
  }
  function show(state,callbacks){
    run=state;sk=state.skills;b=clone(sk.build);hooks=callbacks;
    history=[];results=[];selected=hooks.jump||sk.cursor||sk.home;view=hooks.jump?null:sk.viewport||null;search.value='';
    $('#campQuit').textContent='В меню';
    $('#campClose').textContent=hooks.resume?'В бой [Esc]':'К огню [Esc]';
    $('#campMode').textContent=hooks.resume?'Пауза · При возврате в бой покупки вступят в силу. Новые вещи займут свободные слоты.':'Снаряжение можно менять до выхода из круга света.';
    $('#camp').hidden=false;panel.hidden=!!hooks.resume;toggle();
  }
  function hide(commit=false){
    const changed=commit&&history.length>0;
    if(commit){sk.build=b;sk.viewport=view;sk.cursor=selected;}
    $('#camp').hidden=panel.hidden=true;
    sky.replaceChildren();pointer=null;run=sk=hooks=b=history=null;
    return changed;
  }
  return {create,rankCost,progress,progressHTML,availableEvolutions,beginCycle,advance,award,bonuses,show,hide,key,editing:()=>!panel.hidden,
    branch:hero=>branches.find(b=>b[0]===hero)?.[1]};

})();
