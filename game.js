(() => {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const nativeRandom = Math.random;
  const seedHash = value => {let h=2166136261;for(const char of String(value)){h^=char.charCodeAt(0);h=Math.imul(h,16777619);}return(h>>>0)||0x6d2b79f5;};
  const seededValue = holder => {let t=holder.value=(holder.value+0x6d2b79f5)>>>0;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};
  const gameRandom = () => {if(state?.seedState==null)return nativeRandom();let t=state.seedState=(state.seedState+0x6d2b79f5)>>>0;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};
  const rand = (a = 1, b = 0) => b + gameRandom() * (a - b);
  const normalizeSeed = value => String(value||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8);
  const randomSeed = () => Math.floor(nativeRandom()*0xffffffff).toString(36).toUpperCase().padStart(6,'0').slice(-6);
  const TAU = Math.PI * 2;
  const ENEMY_XP_RATE = .99;
  const LATE_LEVEL_XP_MULTIPLIER = 1.12;
  const ATTACK_FADE_ENTER = 55, ATTACK_FADE_EXIT = 40, ATTACK_OVERLOAD_ALPHA = .10;
  const AOE_VISUAL_ENTER_COUNT = 20, AOE_VISUAL_EXIT_COUNT = 14, AOE_VISUAL_BUDGET = 24, AOE_VISUAL_HARD_LIMIT = 28;
  const WEAPON_SLOT_LIMIT = 5, ITEM_SLOT_LIMIT = 8;
  const CONSUMABLE_BASE_CHANCE = .012, CONSUMABLE_CHANCE_CAP = .02;
  const BOSS_SINGLE_HIT_CAP = .42;
  const BOSS_DAMAGE_SOFT_CAP = .085, MINIBOSS_DAMAGE_SOFT_CAP = .12;
  const ENEMY_ELITE_SPAWN_RATE = .65;
  const SEISMIC_EDGE_DAMAGE_MULTIPLIER = .5;
  const VOID_PRESSURE_TICK_INTERVAL = .45;
  const SCREEN_SHAKE_SCALE = .4;
  const TELEMETRY_ENABLED = true;
  const BALANCE_REPORT_VERSION = 3, BALANCE_SAMPLE_INTERVAL = 5;
  const RENDER_SCALE_DEFAULT = 1, RENDER_SCALE_MIN = .5, RENDER_SCALE_MAX = 1, ATTACK_OPACITY_DEFAULT = 1, ATTACK_OPACITY_MIN = .1;
  let renderScale=RENDER_SCALE_DEFAULT,attackOpacity=ATTACK_OPACITY_DEFAULT;
  try{const storedRenderScale=localStorage.getItem('riftRenderScale'),savedRenderScale=Number(storedRenderScale);if(storedRenderScale!==null&&Number.isFinite(savedRenderScale))renderScale=clamp(savedRenderScale,RENDER_SCALE_MIN,RENDER_SCALE_MAX);}catch(_error){}
  try{const storedAttackOpacity=localStorage.getItem('riftAttackOpacity'),savedAttackOpacity=Number(storedAttackOpacity);if(storedAttackOpacity!==null&&Number.isFinite(savedAttackOpacity))attackOpacity=clamp(savedAttackOpacity,ATTACK_OPACITY_MIN,1);}catch(_error){}
  const RUN_PACES = {
    standard:{duration:1800,timelineScale:1,xpPace:1.05},
    rush:{duration:600,timelineScale:3,xpPace:3.25}
  };
  function xpNeedForLevel(level){
    if(level<=1)return 8;
    const regularNeed=current=>Math.floor((7+current**1.36*2.20)*(current>10?LATE_LEVEL_XP_MULTIPLIER:1)*(1+clamp((current-65)*.008,0,.30)));
    if(level<=100)return regularNeed(level);
    let need=regularNeed(100);for(let current=101;current<=level;current++)need=Math.floor(need*1.12);
    return need;
  }
  const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
  const formatTime = (seconds) => {
    seconds = Math.max(0, Math.floor(seconds));
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  };

  // Shared perspective for the arena, hit testing and floating damage.
  const canvas = $('#game');
  const combatTextLayer = $('#combatTextLayer');
  const abyss = createAbyssRenderer(canvas);
  function mat4Perspective(fovy, aspect, near, far) {
    const f=1/Math.tan(fovy/2),nf=1/(near-far);
    return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0]);
  }
  function mat4LookAt(e,c,u=[0,1,0]) {
    let z0=e[0]-c[0],z1=e[1]-c[1],z2=e[2]-c[2],l=Math.hypot(z0,z1,z2);z0/=l;z1/=l;z2/=l;
    let x0=u[1]*z2-u[2]*z1,x1=u[2]*z0-u[0]*z2,x2=u[0]*z1-u[1]*z0;l=Math.hypot(x0,x1,x2);x0/=l;x1/=l;x2/=l;
    const y0=z1*x2-z2*x1,y1=z2*x0-z0*x2,y2=z0*x1-z1*x0;
    return new Float32Array([x0,y0,z0,0,x1,y1,z1,0,x2,y2,z2,0,-(x0*e[0]+x1*e[1]+x2*e[2]),-(y0*e[0]+y1*e[1]+y2*e[2]),-(z0*e[0]+z1*e[1]+z2*e[2]),1]);
  }
  function mat4Multiply(a,b) {
    const o=new Float32Array(16);
    for(let i=0;i<4;i++)for(let j=0;j<4;j++)o[j*4+i]=a[i]*b[j*4]+a[4+i]*b[j*4+1]+a[8+i]*b[j*4+2]+a[12+i]*b[j*4+3];
    return o;
  }
  function resize() {
    const d=Math.min(devicePixelRatio||1,1.7)*renderScale,w=Math.max(2,Math.floor(innerWidth*d)),h=Math.max(2,Math.floor(innerHeight*d));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;canvas.dataset.renderResolution=`${w}x${h}`;}
  }
  function setRenderScale(value,persist=true){
    const numeric=Number(value),next=Number.isFinite(numeric)?numeric:RENDER_SCALE_DEFAULT;
    renderScale=Math.round(clamp(next,RENDER_SCALE_MIN,RENDER_SCALE_MAX)*20)/20;
    const percent=Math.round(renderScale*100),input=$('#renderScaleInput'),label=$('#renderScaleValue');
    if(input&&Number(input.value)!==percent)input.value=String(percent);if(label)label.textContent=`${percent}%`;
    canvas.dataset.renderScale=String(renderScale);if(persist)try{localStorage.setItem('riftRenderScale',String(renderScale));}catch(_error){}resize();
  }
  function setAttackOpacity(value,persist=true){
    const numeric=Number(value),next=Number.isFinite(numeric)?numeric:ATTACK_OPACITY_DEFAULT;attackOpacity=Math.round(clamp(next,ATTACK_OPACITY_MIN,1)*20)/20;
    const percent=Math.round(attackOpacity*100),input=$('#attackOpacityInput'),label=$('#attackOpacityValue');if(input&&Number(input.value)!==percent)input.value=String(percent);if(label)label.textContent=`${percent}%`;
    canvas.dataset.attackOpacitySetting=String(attackOpacity);if(persist)try{localStorage.setItem('riftAttackOpacity',String(attackOpacity));}catch(_error){}
  }

  // ---------- Data ----------
  const COLORS = {
    cyan:[.20,1,.83,1], violet:[.55,.28,1,1], amber:[1,.68,.22,1], red:[1,.035,.16,1],
    green:[.32,1,.58,1], white:[.92,.91,.82,1], ground:[.022,.035,.034,1], line:[.055,.20,.18,1],
    shadow:[.002,.006,.006,.48], pink:[1,.16,.52,1], brass:[.53,.31,.09,1], stone:[.045,.062,.058,1]
  };

  const phaseNotice=$('#phaseNotice');
  const lobbyReality={current:RiftRealities.themes[0],previous:null,changedAt:0};
  const omenLabel=$('#omenLabel');
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  function nextReality(origin){
    const r=state.reality;
    if(!r)return;
    if(!r.deck.length){
      r.deck=RiftRealities.themes.slice();
      for(let i=r.deck.length-1;i>0;i--){
        const j=Math.floor(seededValue(r.seed)*(i+1));
        [r.deck[i],r.deck[j]]=[r.deck[j],r.deck[i]];
      }
      const last=r.deck.length-1;
      if(r.deck[last]===r.current)[r.deck[0],r.deck[last]]=[r.deck[last],r.deck[0]];
    }
    r.previous=r.current;
    r.origin=origin?{x:origin.x,z:origin.z}:null;
    r.arrivals=[];
    r.current=r.deck.pop();
    r.changedAt=state.time;
    r.trail.push(r.current);
    const world=r.current, index=String(r.trail.length).padStart(2,'0');
    const zone=$('#arenaZoneHud');
    document.body.dataset.arenaTheme=canvas.dataset.arenaTheme=zone.dataset.zone=world.id;
    canvas.dataset.arenaThemeName=world.name;
    document.body.style.setProperty('--signal',world.accent);
    $('#arenaZoneName').textContent=world.name;
    $('#arenaSymbol').textContent=world.sigil;
    $('#arenaIndex').textContent='ЦИКЛ / '+index;
    const visited=RiftRealities.themes.length-r.deck.length;
    $('#arenaZoneTrail').textContent='▪ '.repeat(visited-1)+'█'+' ░'.repeat(r.deck.length);
    $('#phaseMessage').textContent=r.previous?'ПЕРЕХОД  //  '+r.previous.name+'  →  '+world.name:'КАНАЛ ОТКРЫТ  //  '+world.name;
    $('#phaseName').textContent=world.label.toUpperCase();
    $('#bossReality').textContent='> '+index+' / '+world.name+'  ·  '+world.label;
    $('#runRoute').textContent=r.trail.map(entry=>entry.name).join('  ›  ');
    $('#pauseReality').textContent=world.sigil+'  '+world.name+' / '+state.seedCode;
  }
  function startRealities(){
    // Separate stream: shuffling worlds cannot change rewards, enemy spawns or the map.
    state.reality={seed:{value:seedHash(state.seedCode+':realities')},deck:[],trail:[],current:null};
    nextReality();
  }
  const bloodEvents = [];
  function leaveBlood(enemy,angle,crit,source) {
    const y = 0;
    const mark = [enemy.x, y, enemy.z, enemy.size, enemy.nid, angle, crit, Boolean(enemy.boss||enemy.miniboss)];
    abyss.stain(state.time, ...mark, source);
    if(isCoopHost() && bloodEvents.length < 128) bloodEvents.push(mark);
  }

  const THREAT_NAMES=['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI','XVII','XVIII','XIX','XX','XXI','XXII','XXIII','XXIV','XXV','XXVI','XXVII','XXVIII','XXIX','XXX'];
  const threatLabel=tier=>THREAT_NAMES[tier]||`Ω-${Math.max(1,tier-29)}`;
  const HEROES = {
    vanguard:{name:'ВАНГАРД',color:COLORS.cyan,maxHp:130,speed:7.2,armor:15,damage:1.1,crit:.05,pierce:2,starter:'blaster'},
    engineer:{name:'ИНЖЕНЕР',color:COLORS.amber,maxHp:110,speed:6.8,armor:12,damage:1.05,crit:.05,pierce:1,duration:1.25,starter:'drone'},
    pyromancer:{name:'ПИРОМАНТ',color:COLORS.red,maxHp:96,speed:7.1,armor:3,damage:1.18,crit:.06,pierce:1,starter:'firetrail'},
    duelist:{name:'ДУЭЛЯНТ',color:COLORS.white,maxHp:104,speed:7.6,armor:6,damage:1.1,crit:.12,pierce:1,starter:'boomerang'},
    chronomancer:{name:'ХРОНОМАНТ',color:COLORS.cyan,maxHp:94,speed:7.2,armor:4,damage:.95,crit:.08,pierce:1,starter:'chrononeedles'},
    berserker:{name:'БЕРСЕРК',color:COLORS.red,maxHp:145,speed:7.4,armor:0,damage:1.1,crit:.08,pierce:1,starter:'saw'},
    guardian:{name:'СТРАЖ',color:COLORS.cyan,maxHp:165,speed:6.1,armor:28,damage:1,crit:.04,pierce:1,starter:'aura'},
    voidwalker:{name:'ПУСТОТНИК',color:COLORS.violet,maxHp:102,speed:7,armor:8,damage:1.1,crit:.06,pierce:1,projSpeed:.75,starter:'gravity'},
  };
  const HERO_BASE_DAMAGE_MULTIPLIER=1.15;
  const CODEX_HEROES = {
    vanguard:{icon:'◆',color:'#38f3ff',role:'СБАЛАНСИРОВАННЫЙ',summary:'Надёжный герой без ситуационных условий. Выдерживает ошибки и с самого начала прошивает дополнительную цель.',abilities:[['Усиленная база','130 HP, 15 брони и базовое пробитие 2 делают Вангарда самым ровным стартовым героем.'],['Без скрытых условий','У Вангарда нет отдельной активной способности или штрафа: все указанные характеристики работают постоянно.']],tags:['Выживаемость','Пробитие','Простой старт']},
    engineer:{icon:'⬡',color:'#ffbd3d',role:'ТЕХНИКА И ЗОНЫ',summary:'Усиливает автономное оружие, поддерживает дополнительный дрон и регулярно разворачивает временные турели.',abilities:[['Дополнительный дрон','Дроны-охотники всегда получают +1 дрон сверх количества от уровня оружия.'],['Автотурель','Первая турель появляется через 5 секунд, следующие — каждые 20 секунд. Турель существует 34 секунды; одновременно может быть не больше 2.'],['Огонь турели','Турель стреляет каждые 0,52 секунды. Базовый урон выстрела: 9 + 0,28 × уровень героя; урон дополнительно масштабируется глобальными бонусами.'],['Инженерный ресурс','Длительность всех подходящих атак, зон и временных эффектов изначально умножена на 1,25.']],tags:['Призывы','Автоматизация','Длительность']},
    pyromancer:{icon:'♨',color:'#ff3f68',role:'ЦЕПНОЕ ГОРЕНИЕ',summary:'Разгоняет огненный урон повторными попаданиями и превращает горящих врагов в цепочку взрывов.',abilities:[['Заряды огня','Каждое огненное попадание добавляет конкретному врагу 1 заряд, максимум 5. Каждый заряд после первого даёт +12% огненного урона: на 5 зарядах бонус составляет +48%.'],['Сброс зарядов','Если враг около 1,1 секунды не получает огненный урон, его заряды полностью исчезают. У каждого врага свой счётчик.'],['Цепное воспламенение','Убийство горящего врага с вероятностью 30% создаёт взрыв радиусом 3. Базовый урон: 18 + 0,25 × уровень героя. Взрывы не запускают новые взрывы напрямую.'],['Узкая специализация','Любой неогненный урон Пироманта умножается на 0,8. Огненными считаются Огненный след, Огнемёт и его горение, огонь от трупов и взрыв Пироманта.']],tags:['Огонь','Стаки','Цепные взрывы']},
    duelist:{icon:'⌖',color:'#dcefff',role:'РУЧНОЙ ФОКУС',summary:'Максимально раскрывается при ручном захвате опасной цели и получает короткую награду за завершённую дуэль.',abilities:[['Условия дуэли','Весь урон по цели, захваченной ЛКМ, умножается на 1,35. Пока цель не захвачена, весь исходящий урон умножается на 0,9.'],['Награда за убийство','Убийство захваченной цели даёт на 5 секунд ×1,25 скорости движения и +25 процентных пунктов к шансу крита.'],['Возврат в авторежим','После смерти захваченной цели прицел автоматически возвращается к обычному выбору целей. ПКМ отменяет захват вручную.']],tags:['Захват цели','Боссы','Криты']},
    chronomancer:{icon:'⌛',color:'#38f3ff',role:'КОНТРОЛЬ ВРЕМЕНИ',summary:'Периодически останавливает наступающую толпу и ускоряет собственные атаки рядом с замедленными врагами.',abilities:[['Хроносфера','Первая сфера срабатывает через 8 секунд, следующие — каждые 30 секунд. Радиус 9; обычные враги получают замедление 65% на 4 секунды.'],['Сопротивление боссов','Боссы и мини-боссы ослабляют любой контроль, поэтому фактический эффект Хроносферы на них заметно меньше.'],['Темп против замедленных','Если в радиусе 14 находится хотя бы один замедленный враг, итоговый темп атак умножается на 1,18.']],tags:['Замедление','Контроль толпы','Темп атак']},
    berserker:{icon:'✺',color:'#ff3f68',role:'СИЛА ЧЕРЕЗ БОЛЬ',summary:'Становится опаснее с потерей здоровья, но сам получает больше урона и вынужден сражаться на грани.',abilities:[['Ярость','За каждые полные 10% недостающего здоровья исходящий урон повышается на 6%, вплоть до +60%.'],['Безумный темп','Темп атак растёт плавно с потерей здоровья и достигает +40% около нулевого HP.'],['Кровавое восстановление','При 50% HP и ниже получает +0,15% вампиризма с общим пределом до 5% HP/с.'],['Открытая защита','Весь входящий сырой урон умножается на 1,15 до применения брони.']],tags:['Низкое HP','Урон','Самолечение']},
    guardian:{icon:'⬣',color:'#38f3ff',role:'ЩИТ И КОНТРВОЛНА',summary:'Самый стойкий герой: полностью поглощает отдельные попадания, имеет уменьшенные хитбоксы и отвечает контрволной.',abilities:[['Два щита','Начинает с 2 зарядами. Каждый заряд поглощает одно попадание. Восстанавливается по одному заряду за 6 секунд без урона.'],['Контрволна','Когда ломается последний заряд, наносит всем врагам в радиусе 5,2 базовый урон 22 + 0,30 × уровень героя.'],['Уменьшенный хитбокс','Радиус попадания вражеских снарядов уменьшен с 0,58 до 0,44; добавка к дистанции вражеской ближней атаки — с 0,42 до 0,30.'],['Цена защиты','Высокие 165 HP и 28 брони компенсируются скоростью 6,1 и множителем урона ×1.']],tags:['Щиты','Броня','Малый хитбокс']},
    voidwalker:{icon:'●',color:'#a56cff',role:'ВЛАСТЕЛИН ЗОН',summary:'Собирает врагов Гравитационным колодцем, разрывает их уникальным Давлением пустоты и ускоряет следующий колодец убийствами.',abilities:[['Давление пустоты','Только у Пустотника его собственный колодец наносит урон раз в 0,45 секунды. Базовый урон тика: 9 + 2,5 × уровень Гравитационного колодца. Эволюция умножает его на 1,45.'],['Власть гравитации','Весь урон по врагу, находящемуся внутри собственного Гравитационного колодца, умножается на 1,25. Этот бонус усиливает и Давление пустоты.'],['Коллапс','Каждое убийство внутри собственного колодца немедленно сокращает текущую перезарядку Гравитационного колодца на 0,32 секунды.'],['Тяжёлые снаряды','Глобальная скорость снарядов изначально умножена на 0,75. Для всех остальных героев Гравитационный колодец по-прежнему наносит 0 урона.']],tags:['Притягивание','Урон по площади','Сокращение перезарядки']},
  };
  const WEAPON_INFO = {
    blaster:{name:'Осколочный залп',icon:'✦',color:'cyan'},
    aura:{name:'Нулевая аура',icon:'◉',color:'violet'},
    orbit:{name:'Орбитальные клинки',icon:'⟲',color:'amber'},
    lightning:{name:'Цепь молний',icon:'ϟ',color:'cyan'},
    meteor:{name:'Метеоритный дождь',icon:'☄',color:'amber'},
    saw:{name:'Пила разрыва',icon:'✺',color:'green'},
    frost:{name:'Крио-импульс',icon:'❄',color:'cyan'},
    drone:{name:'Дроны-охотники',icon:'⬡',color:'amber'},
    gravity:{name:'Гравитационный колодец',icon:'●',color:'violet'},
    firetrail:{name:'Огненный след',icon:'♨',color:'cyan'},
    riftlance:{name:'Копьё Разлома',icon:'╾',color:'cyan'},
    boomerang:{name:'Призрачный бумеранг',icon:'☾',color:'violet'},
    prism:{name:'Кристальный призматор',icon:'◈',color:'cyan'},
    mines:{name:'Минный фабрикатор',icon:'⊙',color:'amber'},
    mortar:{name:'Ионный миномёт',icon:'◒',color:'amber'},
    chrononeedles:{name:'Хроно-иглы',icon:'⇶',color:'cyan'},
    seismic:{name:'Сейсмическое ядро',icon:'◎',color:'green'},
    nanoswarm:{name:'Нанорой',icon:'⁙',color:'green'},
    mirrordisc:{name:'Зеркальный диск',icon:'◐',color:'white'},
    resonance:{name:'Резонансный колокол',icon:'♢',color:'violet'},
    katana:{name:'Катана',icon:'刃',color:'violet'},
    flamethrower:{name:'Огнемёт',icon:'♨',color:'amber'}
  };
  const CODEX_WEAPONS = {
    blaster:{summary:'Автонаводящийся залп в ближайшую цель. Надёжное основное оружие с ростом числа снарядов и пробития.',stats:[['Урон','15 + 4 × L'],['Перезарядка','0,72 / (темп × (1 + 0,055 × L)) сек'],['Снаряды','бонус героя + ⌊L / 4⌋'],['Пробитие','бонус героя + ⌊L / 3⌋'],['Калибр','0,24 + 0,015 × L'],['Скорость','15 + 0,7 × L']],impacts:['Урон героя','Темп атак','Снаряды','Пробитие','Калибр','Скорость снарядов']},
    aura:{summary:'Периодический взрыв вокруг героя. Не требует цели и особенно силён против окружившей толпы.',stats:[['Урон','16 + 6 × L'],['Перезарядка','(1,48 − 0,05 × L) / темп сек'],['Радиус','3,10 + 0,48 × L'],['Тип','Зона вокруг героя']],impacts:['Урон героя','Темп атак','Размер атак','Стабилизатор Разлома']},
    orbit:{summary:'Вращающиеся клинки многократно задевают врагов рядом с героем.',stats:[['Урон касания','12 + 3,2 × L'],['Клинки','2 + ⌊L / 2⌋ + бонус снарядов'],['Эволюция','Ещё +3 клинка'],['Радиус орбиты','2,15 + 0,12 × L'],['Интервал по цели','0,21 сек ÷ √темпа (до ×1,6)']],impacts:['Урон героя','Снаряды','Размер атак','Темп атак']},
    lightning:{summary:'Молния перескакивает между ближайшими целями.',stats:[['Урон','21 + 7 × L'],['Начальные дуги','1 + бонус снарядов'],['Урон дополнительных дуг','55%'],['Цели каждой цепи','2 + L + бонус цепи'],['Дальность прыжка','5,50 + 0,25 × L'],['Перезарядка','(2,10 − 0,07 × L) / темп сек']],impacts:['Урон героя','Темп атак','Снаряды','Цепь молний']},
    meteor:{summary:'Обрушивает метеоры на самые плотные скопления врагов.',stats:[['Урон','40 + 11 × L'],['Основные метеоры','min(1 + ⌊L / 3⌋, 5)'],['Дополнительные метеоры','бонус снарядов · 50% урона'],['Радиус','2,20 + 0,28 × L'],['Перезарядка','(3,30 − 0,10 × L) / темп сек']],impacts:['Урон героя','Темп атак','Снаряды','Размер атак','Урон по площади','Стабилизатор Разлома']},
    saw:{summary:'Медленные пилы проходят сквозь длинные колонны врагов и существуют ограниченное время.',stats:[['Урон','26 + 8 × L'],['Пилы','1 + ⌊L / 4⌋ + бонус снарядов'],['Пробитие','7 + 2 × L + бонус героя'],['Длительность','2,80 + 0,12 × L сек'],['Калибр','0,52 + 0,045 × L'],['Перезарядка','(1,85 − 0,04 × L) / темп сек']],impacts:['Урон героя','Темп атак','Снаряды','Пробитие','Калибр','Скорость снарядов','Длительность']},
    frost:{summary:'Круговой импульс наносит урон и надолго замедляет всех задетых противников.',stats:[['Урон','20 + 6 × L'],['Радиус','4,00 + 0,48 × L'],['Замедление','min(38% + 3% × L, 62%)'],['Длительность','2,00 + 0,35 × L сек'],['Перезарядка','(2,80 − 0,08 × L) / темп сек']],impacts:['Урон героя','Темп атак','Размер атак','Длительность','Урон по замедленным','Стабилизатор Разлома']},
    drone:{summary:'Автономные дроны сопровождают героя и самостоятельно расстреливают ближайшие цели.',stats:[['Урон пули','14 + 3 × L'],['Дроны','1 + ⌊L / 3⌋'],['Пробитие','1 + ⌊L / 4⌋'],['Темп дрона','(0,78 − 0,035 × L) / темп сек'],['Скорость пули','19']],impacts:['Урон героя','Темп атак','Снаряды','Пробитие','Калибр']},
    gravity:{summary:'Стягивает врагов в одну точку; урон наносит только Пустотник.',stats:[['Урон','0 · Пустотник: 9 + 2,5 × L каждые 0,45 сек'],['Радиус','3,20 + 0,35 × L'],['Длительность','2,50 + 0,30 × L сек'],['Сила притяжения','3,50 + 0,70 × L'],['Перезарядка','(6,20 − 0,18 × L) / темп сек'],['Боссы','15% обычного притяжения']],impacts:['Темп атак','Размер атак','Длительность','Контроль толпы','Пассив Пустотника']},
    firetrail:{summary:'Во время движения оставляет за героем горящие зоны.',stats:[['Урон тика','10 + 3,8 × L'],['Интервал по цели','0,30 сек'],['Эхо','+35% урона за копию'],['Радиус','1,05 + 0,10 × L'],['Длительность','2,20 + 0,28 × L сек'],['Шаг создания','0,48 − 0,025 × L сек']],impacts:['Урон героя','Огненный урон','Темп зон','Размер атак','Длительность']},
    riftlance:{summary:'Длинный луч прошивает линию врагов перед героем.',stats:[['Урон','34 + 9 × (L − 1)'],['Лучей','1 + бонус снарядов'],['Урон дополнительных лучей','50%'],['Длина','30 + 0,70 × L'],['Ширина','0,34 + 0,035 × L'],['Лимит целей','8 + (L − 1) + пробитие'],['Перезарядка','(1,60 − 0,045 × L) / темп сек']],impacts:['Урон героя','Темп атак','Снаряды','Пробитие','Калибр']},
    boomerang:{summary:'Серп летит вперёд, а затем возвращается к герою и наносит повышенный обратный урон.',stats:[['Урон туда','21 + 4 × (L − 1)'],['Урон обратно','28 + 5 × (L − 1)'],['Серпы','1 + бонус снарядов'],['Пробитие','4 + L + бонус героя'],['Длительность','2,45 + 0,07 × L сек'],['Скорость','10 + 0,42 × L'],['Перезарядка','(1,30 − 0,035 × L) / темп сек']],impacts:['Урон героя','Темп атак','Снаряды','Пробитие','Калибр','Скорость снарядов','Длительность']},
    prism:{summary:'Непрерывный луч усиливается, пока бьёт одну цель.',stats:[['Урон тика','4 + 1,35 × L'],['Дополнительные лучи','бонус снарядов · 45% урона'],['Интервал тика','0,18 / темп сек'],['Максимальный разгон','×1,50'],['Дальность','27'],['Разгон за тик','5,5% + 0,8% × L']],impacts:['Урон героя','Темп атак','Снаряды','Метка преследования']},
    mines:{summary:'Оставляет рядом с героем мины, срабатывающие при приближении врагов.',stats:[['Урон','46 + 11 × (L − 1)'],['Мин за установку','1 + эхо'],['Радиус взрыва','2,20 + 0,08 × L'],['Радиус детонации','1,15 + 0,04 × L'],['Максимум мин','5 + ⌊L / 2⌋'],['Длительность','12 + 0,45 × L сек'],['Перезарядка','(1,30 − 0,035 × L) / темп сек']],impacts:['Урон героя','Темп атак','Размер атак','Длительность','Урон по площади']},
    mortar:{summary:'Обстреливает наиболее плотную группу врагов.',stats:[['Урон','50 + 10 × (L − 1)'],['Дополнительные попадания','бонус снарядов · 50% урона'],['Радиус','2,70 + 0,13 × L'],['Перезарядка','(2,40 − 0,08 × L) / темп сек'],['Бонус от плотности','до +35% темпа']],impacts:['Урон героя','Темп атак','Снаряды','Размер атак','Урон по площади','Стабилизатор Разлома']},
    chrononeedles:{summary:'Быстрые иглы накладывают суммирующееся замедление и могут выпускаться несколькими снарядами.',stats:[['Урон','13 + 2,2 × (L − 1)'],['Снаряды','min(бонус героя + ⌊(L − 1) / 3⌋, 12)'],['Пробитие','1 + ⌊L / 4⌋'],['Замедление','4% за иглу, максимум 40%'],['Длительность метки','1,70 + 0,14 × L сек'],['Перезарядка','(0,52 − 0,018 × L) / темп сек']],impacts:['Урон героя','Темп атак','Снаряды','Пробитие','Калибр','Скорость снарядов']},
    seismic:{summary:'Ударная волна расходится от героя, отталкивает обычных врагов и теряет урон с расстоянием.',stats:[['Урон в центре','34 + 7 × (L − 1)'],['Урон по расстоянию','×1,00 → ×0,50 у края'],['Радиус','6,20 + 0,35 × L'],['Длительность волны','0,72 сек'],['Урон боссам','×1,30'],['Сила отталкивания','0,70'],['Перезарядка','(2,05 − 0,055 × L) / темп сек']],impacts:['Урон героя','Темп атак','Размер атак','Урон боссам','Отталкивание','Стабилизатор Разлома']},
    nanoswarm:{summary:'Выпускает рой автономных жуков, которые находят цели и делают несколько атак до исчезновения.',stats:[['Урон укуса','9 + 1,8 × L'],['Жуки','3 + ⌊(L − 1) / 2⌋'],['Атак у жука','3 + ⌊L / 4⌋'],['Жизнь жука','4,20 сек'],['Перезарядка','(2,25 − 0,07 × L) / темп сек']],impacts:['Урон героя','Темп атак','Калибр','Призывы']},
    mirrordisc:{summary:'Диск ранит врагов рядом с героем и отражает часть вражеских снарядов.',stats:[['Урон касания','16 + 5 × L'],['Интервал по цели','0,38 сек'],['Отражённые снаряды','1 + бонус снарядов'],['Урон отражения','Урон врага + 12 + 3 × L'],['Пробитие отражения','2 + ⌊L / 3⌋'],['Интервал отражения','max(0,30; 1,25 − 0,10 × L) сек']],impacts:['Урон героя','Снаряды','Калибр','Защита от снарядов','Отражение']},
    resonance:{summary:'Каждый следующий импульс усиливается. Получение урона сбрасывает половину накопленного резонанса.',stats:[['Базовый урон','17 + 5 × (L − 1)'],['Бонус за заряд','+15%'],['Максимум зарядов','10'],['Радиус','4,40 + 0,32 × L'],['Перезарядка','(1,50 − 0,04 × L) / темп сек']],impacts:['Урон героя','Темп атак','Размер атак','Серия без получения урона','Стабилизатор Разлома']},
    katana:{summary:'Танец клинка. Два встречных взмаха и круговое рассечение. Катана выбирает самую плотную группу или захваченную цель в пределах удара. Пока врагов рядом нет, комбо сохраняется.',stats:[['Урон','42 + 12 × (L − 1)'],['Дальность','5,5 + 0,35 × (L − 1)'],['Угол взмаха','130° + 3° × (L − 1)'],['Каждый третий удар','360° · урон ×1,5'],['Перезарядка','(1,1 − 0,05 × (L − 1)) / темп сек'],['Преграды','Не проходит сквозь препятствия']],impacts:['Урон героя','Темп атак','Размер атак','Урон по площади','Критический удар','Эхо атак']},
    flamethrower:{summary:'Непрерывная струя поражает сектор перед героем и поджигает врагов.',stats:[['Урон струи','4 + 1,15 × (L − 1)'],['Интервал струи','(0,15 − 0,005 × L) / темп сек'],['Дальность','5,80 + 0,32 × L'],['Полуугол конуса','0,30 + 0,018 × L рад'],['Горение','3 + 0,85 × (L − 1) каждые 0,36 сек'],['Длительность горения','1,25 + 0,07 × L сек'],['Белый фосфор','+20% струе и горению за ранг'],['Преграды','Пламя не проходит сквозь препятствия']],impacts:['Урон героя','Темп атак','Размер атак','Огненный урон','Белый фосфор','Направление взгляда']}
  };
  const DAMAGE_SOURCE_NAMES={blaster:'Осколочный залп',aura:'Нулевая аура',orbit:'Орбитальные клинки',lightning:'Цепь молний',storm:'Вечная гроза',meteor:'Метеоритный дождь',saw:'Пила разрыва',frost:'Крио-импульс',drone:'Дроны-охотники',gravity:'Гравитационный колодец',voidPressure:'Давление пустоты',firetrail:'Огненный след',flamethrower:'Огнемёт',flamethrowerBurn:'Огнемёт · горение',riftlance:'Копьё Разлома',riftScar:'Прокол Реальности',boomerang:'Призрачный бумеранг',prism:'Кристальный призматор',mines:'Минный фабрикатор',mineLink:'Нулевая территория',mortar:'Ионный миномёт',chrononeedles:'Хроно-иглы',seismic:'Сейсмическое ядро',nanoswarm:'Нанорой',mirrorDisc:'Зеркальный диск',reflected:'Отражённый снаряд',resonance:'Резонансный колокол',katana:'Катана',engineerTurret:'Турели Инженера',necrominion:'Мертвецы Некроманта',pyroblast:'Взрыв Пироманта',guardianNova:'Волна Стража',mimic:'Эхо Мимика',mimicSpecial:'Украденная атака',discharge:'Разрядный конденсатор',shardburst:'Осколочный накопитель',unstableDuplicate:'Нестабильный дубликатор',corpseFire:'Пепел к пеплу',killnova:'Реактор бойни',critburst:'Критическая масса',thorns:'Ответный BONK',normal:'Прочий урон'};
  const DAMAGE_SOURCE_WEAPON={blaster:'blaster',aura:'aura',orbit:'orbit',lightning:'lightning',storm:'lightning',meteor:'meteor',saw:'saw',frost:'frost',drone:'drone',gravity:'gravity',voidPressure:'gravity',firetrail:'firetrail',flamethrower:'flamethrower',flamethrowerBurn:'flamethrower',riftlance:'riftlance',riftScar:'riftlance',boomerang:'boomerang',prism:'prism',mines:'mines',mineLink:'mines',mortar:'mortar',chrononeedles:'chrononeedles',seismic:'seismic',nanoswarm:'nanoswarm',mirrorDisc:'mirrordisc',reflected:'mirrordisc',resonance:'resonance',katana:'katana'};
  const PROJECTILE_DAMAGE_SOURCES=new Set(['blaster','meteor','saw','drone','riftlance','boomerang','prism','mortar','chrononeedles','nanoswarm']);

  const CONSUMABLES = {
    magnet:{name:'Магнитный импульс',icon:'∪',color:'#38f3ff',rgb:COLORS.cyan,duration:9,desc:'Весь опыт на карте летит к герою'},
    immortal:{name:'Абсолютный щит',icon:'⬢',color:'#ffbd3d',rgb:COLORS.amber,duration:7,desc:'Полное бессмертие'},
    speed:{name:'Хроно-ускоритель',icon:'»',color:'#58ff91',rgb:COLORS.green,duration:11,desc:'Скорость движения и атак ×1.7'},
    double:{name:'Красный резонатор',icon:'×2',color:'#a966ff',rgb:COLORS.violet,duration:12,desc:'Двойной урон'},
    heal:{name:'Ремонтный заряд',icon:'✚',color:'#8cffb0',rgb:COLORS.white,duration:0,desc:'Восстанавливает 35% здоровья'}
  };
  const CHALLENGES = {
    classic:{name:'КЛАССИЧЕСКИЙ РАЗЛОМ',desc:'Обычные правила · seed фиксирует ключевые события'},
    inferno:{name:'ОГНЕННЫЙ ОБЕТ',desc:'Только Огненный след · здоровье врагов ×0,72',health:.72,bossScale:.45},
    elite:{name:'ЭЛИТНЫЙ НАТИСК',desc:'Все враги элитные · поток ×0,65 · опыт ×1,5',spawn:.65,reward:1.5},
    ascended:{name:'ВОЗНЕСЁННЫЙ АРСЕНАЛ',desc:'Пять эволюций сразу · здоровье врагов ×5',health:5,damage:1.35,spawn:1.25,reward:1.2},
    bossrush:{name:'ПАРАД ТИТАНОВ',desc:'Шесть боссов и Пожиратель · больше босс-реликвий',bossRush:true,bossScale:.78,reward:1.2}
  };

  // Keep the existing ASCII+ identifier in exported runs and session data.
  const selectedGraphics='rtx';
  let selectedRunPace='standard',selectedChallenge='classic',selectedSeed='',selectedMap='normal',combatNumbersEnabled=true;
  try{const savedPace=localStorage.getItem('riftRunPace');if(RUN_PACES[savedPace])selectedRunPace=savedPace;}catch(_error){}
  try{const savedChallenge=localStorage.getItem('riftChallenge');if(CHALLENGES[savedChallenge])selectedChallenge=savedChallenge;selectedSeed=normalizeSeed(localStorage.getItem('riftSeed')||'');}catch(_error){}
  try{const savedMap=localStorage.getItem('riftMap');if(['normal','maze'].includes(savedMap))selectedMap=savedMap;}catch(_error){}
  try{combatNumbersEnabled=localStorage.getItem('riftCombatNumbers')!=='off';}catch(_error){}
  const CUSTOM_DEFAULTS={health:1,damage:1,speed:1,spawn:1,scaling:1,threatRate:1,elite:1,bossHealth:1,bossCopies:1,hordeSize:1,hordeInterval:1,rift:1};
  const CUSTOM_LIMITS={health:[.25,4],damage:[.25,3],speed:[.5,1.8],spawn:[.25,3],scaling:[.25,2.5],threatRate:[.5,2],elite:[0,3],bossHealth:[.25,5],bossCopies:[1,5],hordeSize:[.25,3],hordeInterval:[.5,2],rift:[0,2]};
  function sanitizeCustomSettings(raw={}){const clean={};for(const [key,value] of Object.entries(CUSTOM_DEFAULTS)){const range=CUSTOM_LIMITS[key],number=Number(raw[key]);clean[key]=clamp(Number.isFinite(number)?number:value,range[0],range[1]);if(key==='bossCopies')clean[key]=Math.round(clean[key]);}return clean;}
  let customSettings={...CUSTOM_DEFAULTS};
  try{customSettings=sanitizeCustomSettings(JSON.parse(localStorage.getItem('riftCustomDifficulty')||'{}'));}catch(_error){}
  let selectedHero='vanguard',selectedDifficulty='normal',menuPage='home';
  let state={mode:'menu'};
  let player={x:0,z:0,y:0};
  let coopActors=[],activeActorId='p1',remotePlayer=null,nextNetId=1;
  const coopNet={mode:'solo',socket:null,room:'',connected:false,peerReady:null,addresses:[],seq:0,snapshotClock:0,inputClock:0,lastSnapshot:0,lastSnapshotSeq:0,buildReady:false,buildDirty:false,totemKey:'',reconnectTimer:0,manualClose:false,guestConfig:null};
  let enemies=[],projectiles=[],enemyProjectiles=[],gems=[],particles=[],beams=[],zones=[],consumables=[],worldTotems=[],heroUnits=[],obstacles=[],obstacleGrid=new Map(),generatedObstacleCells=new Set(),obstacleGenerationX=Infinity,obstacleGenerationZ=Infinity,mazeFlowField=new Map(),mazeFlowKey='',activeStandards=[],playerAttacksFaded=false,aoeVisualCulling=false,visibleAoeTotal=0,visibleAoeCulled=0,nextZoneVisualId=1,lastViewProjection=null,combatTextBuckets=new Map(),combatTexts=[];
  const entityPools={enemy:[],projectile:[],enemyProjectile:[],particle:[],gem:[],consumable:[]},entityPoolLimits={enemy:1100,projectile:5000,enemyProjectile:600,particle:1800,gem:1800,consumable:80},combatTextNodePool=[];
  const visibleFrame={enemies:[],projectiles:[],enemyProjectiles:[],gems:[],particles:[],beams:[],zones:[],consumables:[],worldTotems:[],heroUnits:[]},visibleFrameLists=Object.values(visibleFrame);
  const visibleAoeCandidates=[],visibleAoeNear=[],visibleAoeKinds=new Set();
  const ENEMY_SPATIAL_CELL=6,ENEMY_SPATIAL_STALE_PAD=6,enemyCandidateScratch=Array.from({length:256},()=>[]),enemySpatialBucketPool=[];let enemySpatialGrid=new Map(),enemySpatialDirty=true,enemyCandidateScratchIndex=0;
  let keys={},touchMove={x:0,z:0},choiceKind='level',currentChoices=[],choiceActionMode='';
  let last=performance.now(),ambientTime=0,shake=0,uiTick=0,uiSlowTick=0,pendingLevels=0,pendingChests=0;
  function acquirePooled(type){const pool=entityPools[type],entity=pool?.pop()||{},hit=entity.hit instanceof Set?entity.hit:null;for(const key of Object.keys(entity))if(key!=='hit')delete entity[key];if(hit)hit.clear();return entity;}
  function recyclePooled(type,entity){const pool=entityPools[type];if(!pool||!entity||pool.length>=entityPoolLimits[type])return;if(entity.hit instanceof Set)entity.hit.clear();pool.push(entity);}
  function removePooledAt(list,index,type){const entity=list[index];list.splice(index,1);recyclePooled(type,entity);}
  function spawnPlayerProjectile(data){const entity=acquirePooled('projectile'),hit=entity.hit instanceof Set?entity.hit:new Set(),owner=actorById(data.owner),ownerBody=owner?.entity,nearOwner=ownerBody&&(Number(data.x)-ownerBody.x)**2+(Number(data.z)-ownerBody.z)**2<3.1**2;Object.assign(entity,data);
    const family=DAMAGE_SOURCE_WEAPON[data.weapon]||data.weapon;
    entity.evolved=Boolean(owner?.relics?.[evolutionIds[family]]);
    if(nearOwner&&Number.isFinite(Number(entity.y)))entity.y+=Number(ownerBody.y)||0;hit.clear();entity.hit=hit;projectiles.push(entity);return entity;}
  function spawnEnemyProjectile(data){const entity=acquirePooled('enemyProjectile');Object.assign(entity,data);enemyProjectiles.push(entity);return entity;}
  function enemySpatialKey(cx,cz){return((cx&65535)<<16)^(cz&65535);}
  function rebuildEnemySpatialGrid(){for(const bucket of enemySpatialGrid.values()){bucket.length=0;enemySpatialBucketPool.push(bucket);}enemySpatialGrid.clear();for(const enemy of enemies){if(enemy.dead)continue;const key=enemySpatialKey(Math.floor(enemy.x/ENEMY_SPATIAL_CELL),Math.floor(enemy.z/ENEMY_SPATIAL_CELL)),bucket=enemySpatialGrid.get(key);if(bucket)bucket.push(enemy);else{const next=enemySpatialBucketPool.pop()||[];next.push(enemy);enemySpatialGrid.set(key,next);}}enemySpatialDirty=false;}
  function enemyCandidates(x,z,range=Infinity){if(!Number.isFinite(range)||range>=46)return enemies;if(enemySpatialDirty)rebuildEnemySpatialGrid();const result=enemyCandidateScratch[enemyCandidateScratchIndex++%enemyCandidateScratch.length];result.length=0;const cellRange=Math.ceil((Math.max(0,range)+ENEMY_SPATIAL_STALE_PAD)/ENEMY_SPATIAL_CELL),cx=Math.floor(x/ENEMY_SPATIAL_CELL),cz=Math.floor(z/ENEMY_SPATIAL_CELL);for(let ox=-cellRange;ox<=cellRange;ox++)for(let oz=-cellRange;oz<=cellRange;oz++){const bucket=enemySpatialGrid.get(enemySpatialKey(cx+ox,cz+oz));if(bucket)result.push(...bucket);}return result;}
  function clipVisible(matrix,x,y,z,radius=0){const cx=matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12],cy=matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13],cz=matrix[2]*x+matrix[6]*y+matrix[10]*z+matrix[14],cw=matrix[3]*x+matrix[7]*y+matrix[11]*z+matrix[15];if(cw<=.001)return false;const margin=.08+Math.min(.62,Math.max(0,radius)*.035),nx=cx/cw,ny=cy/cw,nz=cz/cw;return nz>=-1.15&&nz<=1.15&&Math.abs(nx)<=1+margin&&Math.abs(ny)<=1+margin;}
  function aoeVisualCost(zone){return clamp(Math.max(.15,zone.radius||1)/3,.65,3.5);}
  function aoeVisualRank(zone){if(!Number.isFinite(zone._visualRank)){const id=nextZoneVisualId++,hash=Math.imul(id^(id>>>16),2246822507)>>>0;zone._visualId=id;zone._visualRank=hash/4294967296;}return zone._visualRank;}
  function selectVisibleAoe(){
    visibleAoeTotal=visibleAoeCandidates.length;visibleAoeCulled=0;if(!visibleAoeTotal){aoeVisualCulling=false;return;}
    let totalCost=0;for(const zone of visibleAoeCandidates)totalCost+=aoeVisualCost(zone);
    if(aoeVisualCulling){if(visibleAoeTotal<=AOE_VISUAL_EXIT_COUNT&&totalCost<=AOE_VISUAL_BUDGET*.8)aoeVisualCulling=false;}
    else if(visibleAoeTotal>AOE_VISUAL_ENTER_COUNT||totalCost>AOE_VISUAL_BUDGET*1.1)aoeVisualCulling=true;
    if(!aoeVisualCulling){visibleFrame.zones.push(...visibleAoeCandidates);return;}
    visibleAoeNear.length=0;visibleAoeKinds.clear();for(const zone of visibleAoeCandidates){aoeVisualRank(zone);zone._visualSelected=false;zone._visualProximity=Math.max(0,Math.hypot(zone.x-player.x,zone.z-player.z)-Math.max(.15,zone.radius||1));if(zone._visualProximity<=2.5)visibleAoeNear.push(zone);}visibleAoeCandidates.sort((a,b)=>a._visualRank-b._visualRank);visibleAoeNear.sort((a,b)=>a._visualProximity-b._visualProximity||a._visualRank-b._visualRank);
    let budget=AOE_VISUAL_BUDGET,rendered=0;
    for(const zone of visibleAoeNear){if(rendered>=6)break;const kind=zone.kind||'aoe';visibleAoeKinds.add(kind);zone._visualSelected=true;visibleFrame.zones.push(zone);budget-=aoeVisualCost(zone);rendered++;}
    for(const zone of visibleAoeCandidates){const kind=zone.kind||'aoe';if(zone._visualSelected||visibleAoeKinds.has(kind)||rendered>=AOE_VISUAL_HARD_LIMIT)continue;visibleAoeKinds.add(kind);zone._visualSelected=true;visibleFrame.zones.push(zone);budget-=aoeVisualCost(zone);rendered++;}
    for(const zone of visibleAoeCandidates){if(zone._visualSelected||rendered>=AOE_VISUAL_HARD_LIMIT)continue;const cost=aoeVisualCost(zone);if(cost>budget&&rendered>=6)continue;zone._visualSelected=true;visibleFrame.zones.push(zone);budget-=cost;rendered++;}
    visibleAoeCulled=Math.max(0,visibleAoeTotal-rendered);
  }
  function collectVisibleFrame(matrix,menu=false){
    for(const list of visibleFrameLists)list.length=0;visibleAoeCandidates.length=0;visibleAoeTotal=0;visibleAoeCulled=0;if(menu){aoeVisualCulling=false;return visibleFrame;}
    for(const enemy of enemies)if(!enemy.dead&&clipVisible(matrix,enemy.x,(Number(enemy.y)||0)+Math.max(.7,enemy.size),enemy.z,enemy.size*2.5))visibleFrame.enemies.push(enemy);
    for(const p of projectiles)if(clipVisible(matrix,p.x,p.y||.8,p.z,(p.size||.2)*4))visibleFrame.projectiles.push(p);
    for(const p of enemyProjectiles)if(clipVisible(matrix,p.x,p.y||.8,p.z,(p.size||.2)*4))visibleFrame.enemyProjectiles.push(p);
    for(const g of gems)if(clipVisible(matrix,g.x,.5,g.z,.6))visibleFrame.gems.push(g);
    for(const p of particles)if(clipVisible(matrix,p.x,p.y,p.z,(p.size||.1)*2))visibleFrame.particles.push(p);
    for(const z of zones)if(clipVisible(matrix,z.x,.1,z.z,z.radius||1)){if(String(z.kind).startsWith('enemy'))visibleFrame.zones.push(z);else visibleAoeCandidates.push(z);}selectVisibleAoe();
    for(const b of beams){const mx=(b.x1+b.x2)*.5,mz=(b.z1+b.z2)*.5;if(clipVisible(matrix,b.x1,1,b.z1,.5)||clipVisible(matrix,b.x2,1,b.z2,.5)||clipVisible(matrix,mx,1,mz,Math.hypot(b.x2-b.x1,b.z2-b.z1)*.5))visibleFrame.beams.push(b);}
    for(const c of consumables)if(clipVisible(matrix,c.x,.8,c.z,1.5))visibleFrame.consumables.push(c);
    for(const t of worldTotems)if(clipVisible(matrix,t.x,1.5,t.z,3.5))visibleFrame.worldTotems.push(t);
    for(const unit of heroUnits)if(clipVisible(matrix,unit.x,.8,unit.z,1.5))visibleFrame.heroUnits.push(unit);return visibleFrame;
  }
  const runPaceInfo=()=>RUN_PACES[state.runPace]||RUN_PACES.standard;
  const runDuration=()=>Number(state.runDuration)||runPaceInfo().duration;
  const runTimelineScale=()=>Number(state.timelineScale)||runPaceInfo().timelineScale;
  // Simulation time keeps advancing during encounters. Only the run schedule stops.
  const runTime=()=>state.runClock??state.time??0;
  const runTimelineTime=(time=runTime())=>state.endless
    ? (time-Math.max(0,(state.endlessStartedAt||0)-runDuration()))*runTimelineScale()
    : Math.min(1800,time*runTimelineScale());
  const pacedDelay=seconds=>seconds/runTimelineScale();
  canvas.dataset.cameraMode='overhead';

  const audio=createRiftAudio();

  function defaultStats(heroId=selectedHero,hardcoreMode=selectedDifficulty==='hardcore') {
    const h=HEROES[heroId]||HEROES.vanguard,hardcore=hardcoreMode,maxHp=hardcore?1:h.maxHp,baseDamage=h.damage*HERO_BASE_DAMAGE_MULTIPLIER;
    return {
      baseDamage,damageMult:baseDamage,fireRate:h.fireRate||1,speed:h.speed,maxHp,hp:maxHp,armor:h.armor,pickup:4,
      crit:h.crit,critMult:2,projectiles:1,pierce:h.pierce,projSize:1,projSpeed:h.projSpeed||1,projectileDamage:1,duration:h.duration||1,xpMult:1,regen:0,regenFraction:0,luck:0,
      echo:0,critExplosion:0,feedback:0,blood:0,bloodBonus:0,levelPower:0,levelPowerBonus:0,execute:0,thorns:0,lifesteal:0,killNova:0,killNovaProgress:0,
      shieldMax:0,shield:0,shieldClock:0,dropLuck:0,revives:0,corpseFire:0,desperation:0,chainBonus:0,bossSlayer:0,crowdPower:0,levelHeal:0,burnPower:0,
      inertiaFlywheel:0,hunterAnchor:0,thermoSiphon:0,thermoHealClock:0,dischargeCap:0,dischargeHits:0,cryoCapillary:0,emergencyTeleport:0,teleportCooldown:0,pocketForge:0,forgeWeapons:[],shardAccumulator:0,shardCharge:0,blackPowder:0,riftStabilizer:0,gildedLure:0,soulCollector:0,soulCharges:0,reversedClock:0,pursuitMark:0,pursuitTarget:0,pursuitTime:0,unstableDuplicator:0,bloodContract:0,cleanupProtocol:0,cleanupStacks:0,cleanupTimer:0,
      heroClock:heroId==='engineer'?5:heroId==='chronomancer'?8:0,mimicShotClock:.2,mimicSpecialClock:5,gamblerMilestone:0,level:1,xp:0,xpNeed:xpNeedForLevel(1),kills:0,damageDone:0,damageTaken:0,criticalHits:0,healingDone:0,damageBlocked:0,overkillPrevented:0,bestDps:0,lastDps:0,dpsWindow:0,dpsClock:1,recentDpsTotal:0,
      damageBySource:{},killsBySource:{},lifestealWindow:0,lifestealWindowClock:1,feedbackCutUsed:0,feedbackWindowClock:1,riftResonanceChoices:0,riftWeaponPower:{},riftLastWeapon:'',recentDamage:TELEMETRY_ENABLED?{}:null,damageHistory:TELEMETRY_ENABLED?[]:null,recentDpsBySource:TELEMETRY_ENABLED?{}:null,forge:{rerolls:3,banishes:3,holds:2,bloodTrades:0,banished:[],kept:''}
    };
  }
  const freshWeapons=()=>({blaster:1,aura:0,orbit:0,lightning:0,meteor:0,saw:0,frost:0,drone:0,gravity:0,firetrail:0,riftlance:0,boomerang:0,prism:0,mines:0,mortar:0,chrononeedles:0,seismic:0,nanoswarm:0,mirrordisc:0,resonance:0,katana:0,flamethrower:0});
  const freshCooldowns=()=>({blaster:.2,aura:1,lightning:2,meteor:3,saw:2,frost:3,drone:1,gravity:5,firetrail:.3,riftlance:1,boomerang:1,prism:.2,mines:1,mortar:2,chrononeedles:.4,seismic:1.5,nanoswarm:1,mirrordisc:.2,resonance:1,katana:.8,flamethrower:.2});
  const freshBuffs=()=>({magnet:0,immortal:0,speed:0,double:0,duelist:0});
  function makeRun() {
    const s=defaultStats(),custom=selectedDifficulty==='custom'?sanitizeCustomSettings(customSettings):{...CUSTOM_DEFAULTS},pace=RUN_PACES[selectedRunPace]||RUN_PACES.standard,challenge=CHALLENGES[selectedChallenge]||CHALLENGES.classic,seedCode=normalizeSeed(selectedSeed)||randomSeed(),seedHolder={value:seedHash(`${seedCode}:${selectedChallenge}`)},nextRandom=()=>seededValue(seedHolder),bossOrder=['breaker','worm','architect','swarmking','mirror'];
    for(let i=bossOrder.length-1;i>0;i--){const j=Math.floor(nextRandom()*(i+1));[bossOrder[i],bossOrder[j]]=[bossOrder[j],bossOrder[i]];}const initialHorde=(180+nextRandom()*120)*custom.hordeInterval/pace.timelineScale;
    selectedSeed=seedCode;const seedInput=$('#runSeedInput');if(seedInput)seedInput.value=seedCode;
    return {
      mode:'playing',time:0,runPace:selectedRunPace,runDuration:pace.duration,timelineScale:pace.timelineScale,xpPace:pace.xpPace,challenge:selectedChallenge,challengeName:challenge.name,seedCode,seedState:seedHolder.value,bossOrder,bossOrderIndex:0,spawnClock:0,overtime:false,endlessStartedAt:0,bossIndex:0,milestoneIndex:0,nextTotem:75/pace.timelineScale,nextHorde:initialHorde,hordeRemaining:0,hordeDuration:0,hordeSpawnRate:0,hordeSpawnBudget:0,hordes:0,threatTier:0,lateScaleAnnounced:false,lateHealthScale:1,lateDamageScale:1,adaptive:{health:1,damage:1,speed:1,targetHealth:1,targetDamage:1,expectedLevel:1,sampleClock:2},balance:TELEMETRY_ENABLED?{version:BALANCE_REPORT_VERSION,spawned:0,lastSpawned:0,sampleClock:BALANCE_SAMPLE_INTERVAL,sampleElapsed:0,samples:[],events:[],lastKills:0,lastDamageTaken:0,lastHealing:0,lastX:0,lastZ:0,stationaryTime:0,activeTime:0,fpsTotal:0,fpsFrames:0}:null,endless:false,endlessNextBoss:0,endlessNextTotem:0,endlessRecorded:false,stats:s,
      weapons:freshWeapons(),cooldowns:freshCooldowns(),relics:{},totems:{},
      difficulty:{spawn:custom.spawn*(challenge.spawn||1),health:custom.health*(challenge.health||1),damage:custom.damage*(challenge.damage||1),speed:custom.speed,bosses:custom.bossCopies,reward:challenge.reward||1,scaling:custom.scaling,threatRate:custom.threatRate,elite:custom.elite,bossHealth:custom.bossHealth,hordeSize:custom.hordeSize,hordeInterval:custom.hordeInterval,rift:custom.rift},
      buffs:freshBuffs(),
      hero:selectedHero,hardcore:selectedDifficulty==='hardcore',custom:selectedDifficulty==='custom',graphics:selectedGraphics,map:selectedMap,lastHit:0,invuln:0,screenPulse:0
    };
  }
  const OBSTACLE_CELL_SIZE=10,OBSTACLE_MAX_HALF=3.4,MAZE_CELLS=7,MAZE_CELL_SIZE=6.4,MAZE_CHUNK_SIZE=MAZE_CELLS*MAZE_CELL_SIZE,MAZE_WALL_HALF=.38;
  const obstacleCellKey=(x,z)=>`${Math.floor(x/OBSTACLE_CELL_SIZE)}:${Math.floor(z/OBSTACLE_CELL_SIZE)}`;
  function addObstacle(obstacle){
    obstacles.push(obstacle);const key=obstacleCellKey(obstacle.x,obstacle.z),bucket=obstacleGrid.get(key);if(bucket)bucket.push(obstacle);else obstacleGrid.set(key,[obstacle]);
  }
  function rebuildObstacleGrid(){
    obstacleGrid=new Map();for(const obstacle of obstacles){const key=obstacleCellKey(obstacle.x,obstacle.z),bucket=obstacleGrid.get(key);if(bucket)bucket.push(obstacle);else obstacleGrid.set(key,[obstacle]);}
  }
  // Rotated groups share one layout across realities. Keep a clear lane between
  // adjacent footprints even when both objects jitter towards the same edge.
  let landscape=null;
  const sceneryPlots=[
    ['t.t','.s.','t.t'], ['.w.','p.p','..t'], ['tt.','t..','.ts'],
    ['p.p','.a.','s.s'], ['.t.','..s','w..'], ['sps','...','t.t'],
    ['...','.a.','...'], ['.tp','...','ss.'], ['..w','p..','w.t']
  ];
  const sceneryForms={
    t:['tree',.94,.96,6.6], s:['stone',1.14,.86,2.4], p:['pillar',1,1,4.4],
    w:['wall',2.08,.88,2.9], a:['shrine',1.78,1.32,5.1]
  };
  function generateObstacleCell(gx,gz){
    const cell=gx+':'+gz;
    if(generatedObstacleCells.has(cell))return;
    generatedObstacleCells.add(cell);
    const px=Math.floor(gx/3),pz=Math.floor(gz/3);
    const plot={value:seedHash(state.seedCode+':plot:'+px+':'+pz)};
    const layout=sceneryPlots[Math.floor(seededValue(plot)*sceneryPlots.length)];
    let i=gx-px*3,j=gz-pz*3;
    for(let n=Math.floor(seededValue(plot)*4);n>0;n--)[i,j]=[2-j,i];
    const form=sceneryForms[layout[j][i]];
    if(!form)return;
    const holder={value:seedHash(state.seedCode+':scenery:'+cell)},next=()=>seededValue(holder);
    const [kind,width,depth,rise]=form,scale=.88+.22*next(),hx=width*scale,hz=depth*scale;
    const x=gx*OBSTACLE_CELL_SIZE+(next()*2-1)*(2.35-hx);
    const z=gz*OBSTACLE_CELL_SIZE+(next()*2-1)*(2.35-hz);
    if(Math.hypot(x,z)<9+Math.max(hx,hz)||landscape?.reserved(x,z,hx,hz))return;
    addObstacle({kind,x,z,hx,hz,height:rise*scale*(.86+.28*next()),variant:Math.floor(next()*3),seed:next()*TAU});
  }
  function mazeGate(kind,a,b){const holder={value:seedHash(`${state.seedCode}:maze-gate:${kind}:${a}:${b}`)};return Math.floor(seededValue(holder)*MAZE_CELLS);}
  function generateMazeChunk(chunkX,chunkZ){
    const chunk=`maze:${chunkX}:${chunkZ}`;if(generatedObstacleCells.has(chunk))return;generatedObstacleCells.add(chunk);const holder={value:seedHash(`${state.seedCode}:maze-chunk:${chunkX}:${chunkZ}`)},next=()=>seededValue(holder),visited=new Set(['0:0']),vertical=new Set(),horizontal=new Set(),stack=[[0,0]];
    for(let x=1;x<MAZE_CELLS;x++)for(let z=0;z<MAZE_CELLS;z++)vertical.add(`${x}:${z}`);for(let z=1;z<MAZE_CELLS;z++)for(let x=0;x<MAZE_CELLS;x++)horizontal.add(`${x}:${z}`);
    while(stack.length){const [x,z]=stack.at(-1),choices=[[x-1,z],[x+1,z],[x,z-1],[x,z+1]].filter(([nx,nz])=>nx>=0&&nx<MAZE_CELLS&&nz>=0&&nz<MAZE_CELLS&&!visited.has(`${nx}:${nz}`));if(!choices.length){stack.pop();continue;}const [nx,nz]=choices[Math.floor(next()*choices.length)];if(nx!==x)vertical.delete(`${Math.max(x,nx)}:${z}`);else horizontal.delete(`${x}:${Math.max(z,nz)}`);visited.add(`${nx}:${nz}`);stack.push([nx,nz]);}
    const originX=chunkX*MAZE_CHUNK_SIZE-MAZE_CHUNK_SIZE/2,originZ=chunkZ*MAZE_CHUNK_SIZE-MAZE_CHUNK_SIZE/2,wallLength=MAZE_CELL_SIZE/2+.06,make=(x,z,hx,hz)=>addObstacle({x,z,hx,hz,height:3.25+next()*.9,variant:Math.floor(next()*3),seed:next()*TAU,maze:true});
    for(const key of vertical){const [x,z]=key.split(':').map(Number);make(originX+x*MAZE_CELL_SIZE,originZ+(z+.5)*MAZE_CELL_SIZE,MAZE_WALL_HALF,wallLength);}
    for(const key of horizontal){const [x,z]=key.split(':').map(Number);make(originX+(x+.5)*MAZE_CELL_SIZE,originZ+z*MAZE_CELL_SIZE,wallLength,MAZE_WALL_HALF);}
    const leftGate=mazeGate('v',chunkX-1,chunkZ),topGate=mazeGate('h',chunkX,chunkZ-1);for(let z=0;z<MAZE_CELLS;z++)if(z!==leftGate)make(originX,originZ+(z+.5)*MAZE_CELL_SIZE,MAZE_WALL_HALF,wallLength);for(let x=0;x<MAZE_CELLS;x++)if(x!==topGate)make(originX+(x+.5)*MAZE_CELL_SIZE,originZ,wallLength,MAZE_WALL_HALF);
  }
  function ensureMapObstacles(x,z,force=false){
    if(state.finale?.arena)return;
    if(state.map!=='normal'&&state.map!=='maze')return;
    if(state.map==='normal'&&state.coop)return;
    if(state.map==='maze'){const centerX=Math.floor((x+MAZE_CHUNK_SIZE/2)/MAZE_CHUNK_SIZE),centerZ=Math.floor((z+MAZE_CHUNK_SIZE/2)/MAZE_CHUNK_SIZE);if(!force&&centerX===obstacleGenerationX&&centerZ===obstacleGenerationZ)return;for(let gx=centerX-2;gx<=centerX+2;gx++)for(let gz=centerZ-2;gz<=centerZ+2;gz++)generateMazeChunk(gx,gz);obstacleGenerationX=centerX;obstacleGenerationZ=centerZ;canvas.dataset.obstacles=String(obstacles.length);return;}const centerX=Math.floor(x/OBSTACLE_CELL_SIZE),centerZ=Math.floor(z/OBSTACLE_CELL_SIZE);if(!force&&Math.abs(centerX-obstacleGenerationX)<4&&Math.abs(centerZ-obstacleGenerationZ)<4)return;
    landscape?.walls(x,z,115,generatedObstacleCells,addObstacle);
    for(let gx=centerX-11;gx<=centerX+11;gx++)for(let gz=centerZ-11;gz<=centerZ+11;gz++)generateObstacleCell(gx,gz);obstacleGenerationX=centerX;obstacleGenerationZ=centerZ;canvas.dataset.obstacles=String(obstacles.length);
  }
  function generateMapObstacles(){
    landscape=!state.finale?.arena&&state.map==='normal'?RiftLandscape.plan(seedHash(state.seedCode+':landscape')):null;
    obstacles=[];obstacleGrid=new Map();generatedObstacleCells=new Set();obstacleGenerationX=Infinity;obstacleGenerationZ=Infinity;mazeFlowField=new Map();mazeFlowKey='';canvas.dataset.mazePathCells='0';if(state.map!=='normal'&&state.map!=='maze'){canvas.dataset.map=state.map||'normal';canvas.dataset.obstacles='0';canvas.dataset.obstacleSignature='';return;}
    ensureMapObstacles(0,0,true);canvas.dataset.map=state.map;canvas.dataset.obstacleSignature=obstacles.slice(0,12).map(obstacle=>`${obstacle.x.toFixed(2)},${obstacle.z.toFixed(2)},${obstacle.hx.toFixed(2)},${obstacle.hz.toFixed(2)}`).join('|');
  }
  function nearbyObstacles(x,z,radius=0){
    if(!obstacles.length)return[];const reach=radius+OBSTACLE_MAX_HALF,minX=Math.floor((x-reach)/OBSTACLE_CELL_SIZE),maxX=Math.floor((x+reach)/OBSTACLE_CELL_SIZE),minZ=Math.floor((z-reach)/OBSTACLE_CELL_SIZE),maxZ=Math.floor((z+reach)/OBSTACLE_CELL_SIZE),found=[];
    for(let gx=minX;gx<=maxX;gx++)for(let gz=minZ;gz<=maxZ;gz++){const bucket=obstacleGrid.get(`${gx}:${gz}`);if(bucket)found.push(...bucket);}return found;
  }
  function pointBlockedByObstacle(x,z,radius=0){
    return landscape?.waterBlocked(x,z,radius) ||
      nearbyObstacles(x,z,radius).some(obstacle=>Math.abs(x-obstacle.x)<obstacle.hx+radius&&Math.abs(z-obstacle.z)<obstacle.hz+radius);
  }
  function boxHitT(box,x,z,dx,dz,padding){
    const hx=box.hx+padding,hz=box.hz+padding;
    let near=0,far=1;
    if(Math.abs(dx)<1e-7){
      if(Math.abs(x-box.x)>hx)return Infinity;
    }else{
      const a=(box.x-x)/dx,b=hx/Math.abs(dx);
      near=Math.max(near,a-b);far=Math.min(far,a+b);
      if(near>far)return Infinity;
    }
    if(Math.abs(dz)<1e-7){
      if(Math.abs(z-box.z)>hz)return Infinity;
    }else{
      const a=(box.z-z)/dz,b=hz/Math.abs(dz);
      near=Math.max(near,a-b);far=Math.min(far,a+b);
    }
    return near<=far?near:Infinity;
  }
  function obstacleSegmentHitT(x1,z1,x2,z2,padding=0,hit=null){
    if(!obstacles.length)return Infinity;
    const dx=x2-x1,dz=z2-z1,reach=Math.hypot(dx,dz)/2+padding;
    let best=Infinity;
    for(const box of nearbyObstacles((x1+x2)/2,(z1+z2)/2,reach)){
      const t=boxHitT(box,x1,z1,dx,dz,padding);
      if(t<best){best=t;if(hit)hit.box=box;}
    }
    return best;
  }
  // The open map has isolated footprints. Route around the next one only,
  // retaining the chosen side while approaching a corner to avoid oscillation.
  function sceneryPursuitVector(e,target,radius,distance){
    const dx=target.x-e.x,dz=target.z-e.z,look=Math.min(1,4/distance);
    const pad=radius-.005,hit={};
    obstacleSegmentHitT(e.x,e.z,e.x+dx*look,e.z+dz*look,pad,hit);
    const b=hit.box;
    if(!b){e.detour=null;return null;}
    if(b.corner){e.detour=null;return RiftLandscape.detour(e,target,radius,b.corner);}
    const visible=(from,to)=>boxHitT(b,from.x,from.z,to.x-from.x,to.z-from.z,pad)===Infinity;
    const dist=(a,c)=>Math.hypot(a.x-c.x,a.z-c.z);
    // A hero hugging cover can stand closer than a large enemy's centre.
    // Aim for the same face at the enemy's clearance in that case.
    const gapX=Math.abs(target.x-b.x)-b.hx,gapZ=Math.abs(target.z-b.z)-b.hz;
    if(Math.max(gapX,gapZ)<pad){
      target=gapX>gapZ
        ?{x:b.x+Math.sign(target.x-b.x)*(b.hx+radius+.02),z:target.z}
        :{x:target.x,z:b.z+Math.sign(target.z-b.z)*(b.hz+radius+.02)};
      if(visible(e,target)){
        e.detour=null;
        const length=dist(e,target);
        return length<.1?null:{x:(target.x-e.x)/length,z:(target.z-e.z)/length};
      }
    }
    let next=e.detour;
    if(!next||next.box!==b||dist(e,next)<.1||!visible(e,next)){
      const corners=[];
      for(const i of [-1,1])for(const j of [-1,1]){
        corners.push({box:b,x:b.x+i*(b.hx+radius+.18),z:b.z+j*(b.hz+radius+.18)});
      }
      let best=Infinity;
      next=null;
      for(const a of corners){
        const len=dist(e,a);
        if(len<.1||!visible(e,a))continue;
        let remaining=Infinity;
        for(const c of corners){
          if((a.x===c.x||a.z===c.z)&&visible(c,target))remaining=Math.min(remaining,dist(a,c)+dist(c,target));
        }
        if(len+remaining<best){best=len+remaining;next=a;}
      }
      e.detour=next;
    }
    if(!next)return null;
    const length=dist(e,next);
    return {x:(next.x-e.x)/length,z:(next.z-e.z)/length};
  }
  function lineBlockedByObstacle(x1,z1,x2,z2,padding=0){return obstacleSegmentHitT(x1,z1,x2,z2,padding)<=1;}
  function pursuitVector(e,target,radius,distance){
    if(state.finale?.arena)return null;
    if(state.map==='maze')return mazePursuitVector(e,target,radius);
    const waypoint=landscape?.riverWaypoint(e,target,radius);
    if(!waypoint)return sceneryPursuitVector(e,target,radius,distance);
    const dx=waypoint.x-e.x,dz=waypoint.z-e.z,d=Math.hypot(dx,dz)||1;
    const direction=sceneryPursuitVector(e,waypoint,radius,d) || {x:dx/d,z:dz/d};
    direction.river=true;
    return direction;
  }
  function obstacleRayDistance(x,z,dx,dz,distance,padding=0){const t=obstacleSegmentHitT(x,z,x+dx*distance,z+dz*distance,padding);return Number.isFinite(t)?Math.max(0,distance*t):distance;}
  function moveWithObstacles(entity,dx,dz,radius=.5){
    if(state.finale?.arena){
      entity.x+=dx;entity.z+=dz;
      return confineToArena(entity,radius);
    }
    let clear=true;
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.32)),stepX=dx/steps,stepZ=dz/steps;
    for(let step=0;step<steps;step++){
      if(pointBlockedByObstacle(entity.x+stepX,entity.z,radius))clear=false;
      else entity.x+=stepX;
      if(pointBlockedByObstacle(entity.x,entity.z+stepZ,radius))clear=false;
      else entity.z+=stepZ;
    }
    return clear;
  }
  function resolveObstacleOverlaps(entity,radius=.5){
    if(state.finale?.arena){confineToArena(entity,radius);return;}
    if(landscape?.waterBlocked(entity.x,entity.z,radius))
      entity.x=landscape.dryBank(entity.x,entity.z,radius);
    if(!obstacles.length)return entity;
    for(let pass=0;pass<4;pass++){
      let moved=false;
      for(const obstacle of nearbyObstacles(entity.x,entity.z,radius)){
        const {x,z}=entity;
        const left=obstacle.x-obstacle.hx-radius,right=obstacle.x+obstacle.hx+radius;
        const top=obstacle.z-obstacle.hz-radius,bottom=obstacle.z+obstacle.hz+radius;
        if(x<=left||x>=right||z<=top||z>=bottom)continue;
        const choice=[[x-left,left-.01,z],[right-x,right+.01,z],[z-top,x,top-.01],[bottom-z,x,bottom+.01]]
          .sort((a,b)=>a[0]-b[0]).find(([,px,pz])=>!landscape?.waterBlocked(px,pz,radius));
        if(choice){entity.x=choice[1];entity.z=choice[2];moved=true;}
      }
      if(!moved)break;
    }
    return entity;
  }
  function openFloorPosition(x,z,radius=.4,maxDistance=12){
    if(landscape?.waterBlocked(x,z,radius)){
      const bank=landscape.dryBank(x,z,radius);
      if(Math.abs(bank-x)<=maxDistance&&!pointBlockedByObstacle(bank,z,radius))return {x:bank,z};
    }
    const blocked=(px,pz)=>pointBlockedByObstacle(px,pz,radius);if(!blocked(x,z))return{x,z};const angleOffset=(seedHash(`${state.seedCode}:open-floor:${x.toFixed(2)}:${z.toFixed(2)}`)%6283)/1000,step=Math.max(.55,radius*.55);for(let distance=step;distance<=maxDistance;distance+=step){const samples=Math.max(12,Math.ceil(TAU*distance/step));for(let i=0;i<samples;i++){const angle=angleOffset+i/samples*TAU,nx=x+Math.cos(angle)*distance,nz=z+Math.sin(angle)*distance;if(!blocked(nx,nz))return{x:nx,z:nz};}}const fallback={x,z};resolveObstacleOverlaps(fallback,radius);return fallback;
  }
  function placeOnOpenFloor(entity,x,z,radius=.4,maxDistance=12){const position=openFloorPosition(x,z,radius,maxDistance);entity.x=position.x;entity.z=position.z;if('y'in entity)entity.y=0;return entity;}
  // Teleports and burrowing may skip solid cover, but cannot skip a river.
  function relocate(entity,x,z,radius,stopAtBank=false){
    const end=stopAtBank?{x,z}:openFloorPosition(x,z,radius);
    if(landscape){
      const dx=end.x-entity.x,dz=end.z-entity.z,steps=Math.ceil(Math.hypot(dx,dz)/.32);
      for(let i=1;i<=steps;i++){
        const px=entity.x+dx*i/steps,pz=entity.z+dz*i/steps;
        if(landscape.waterBlocked(px,pz,radius)){
          // Leave a pursuing boss on its route to the bridge. Repeatedly
          // snapping it back to the nearest bank would undo that progress.
          if(!stopAtBank)return false;
          end.x=entity.x+dx*(i-1)/steps;
          end.z=entity.z+dz*(i-1)/steps;
          break;
        }
      }
    }
    entity.x=end.x;entity.z=end.z;
    resolveObstacleOverlaps(entity,radius);
    return true;
  }
  const mazeCellKey=(x,z)=>`${x}:${z}`;
  function rebuildMazeFlow(target=player){
    if(state.map!=='maze'){mazeFlowField=new Map();mazeFlowKey='';canvas.dataset.mazePathCells='0';return;}const targetX=Math.round(target.x/MAZE_CELL_SIZE),targetZ=Math.round(target.z/MAZE_CELL_SIZE),chunkX=Math.floor((target.x+MAZE_CHUNK_SIZE/2)/MAZE_CHUNK_SIZE),chunkZ=Math.floor((target.z+MAZE_CHUNK_SIZE/2)/MAZE_CHUNK_SIZE),key=`${targetX}:${targetZ}:${chunkX}:${chunkZ}:${generatedObstacleCells.size}`;if(key===mazeFlowKey)return;
    const minX=(chunkX-2)*MAZE_CELLS-3,maxX=(chunkX+2)*MAZE_CELLS+3,minZ=(chunkZ-2)*MAZE_CELLS-3,maxZ=(chunkZ+2)*MAZE_CELLS+3,flow=new Map(),queue=[[targetX,targetZ]];flow.set(mazeCellKey(targetX,targetZ),null);
    for(let index=0;index<queue.length;index++){const [x,z]=queue[index];for(const [nx,nz] of [[x-1,z],[x+1,z],[x,z-1],[x,z+1]]){if(nx<minX||nx>maxX||nz<minZ||nz>maxZ)continue;const neighborKey=mazeCellKey(nx,nz);if(flow.has(neighborKey)||lineBlockedByObstacle(x*MAZE_CELL_SIZE,z*MAZE_CELL_SIZE,nx*MAZE_CELL_SIZE,nz*MAZE_CELL_SIZE,.05))continue;flow.set(neighborKey,{x,z,key:mazeCellKey(x,z)});queue.push([nx,nz]);}}
    mazeFlowField=flow;mazeFlowKey=key;canvas.dataset.mazePathCells=String(flow.size);
  }
  function mazePursuitVector(entity,target,radius=.4){
    if(state.map!=='maze')return null;const directX=target.x-entity.x,directZ=target.z-entity.z,directDistance=Math.hypot(directX,directZ)||1;if(!lineBlockedByObstacle(entity.x,entity.z,target.x,target.z,Math.min(1.15,radius*.72)))return{x:directX/directDistance,z:directZ/directDistance};rebuildMazeFlow(target);const cellX=Math.round(entity.x/MAZE_CELL_SIZE),cellZ=Math.round(entity.z/MAZE_CELL_SIZE),next=mazeFlowField.get(mazeCellKey(cellX,cellZ));if(!next)return{x:directX/directDistance,z:directZ/directDistance};let waypoint=next,following=mazeFlowField.get(next.key);if(following&&!lineBlockedByObstacle(entity.x,entity.z,following.x*MAZE_CELL_SIZE,following.z*MAZE_CELL_SIZE,Math.min(1.15,radius*.68)))waypoint=following;const dx=waypoint.x*MAZE_CELL_SIZE-entity.x,dz=waypoint.z*MAZE_CELL_SIZE-entity.z,d=Math.hypot(dx,dz)||1;return{x:dx/d,z:dz/d};
  }
  function captureLocalActor(id='p1',name='Игрок 1'){
    return{id,name,entity:player,stats:state.stats,weapons:state.weapons,cooldowns:state.cooldowns,relics:state.relics,buffs:state.buffs,hero:state.hero,hardcore:state.hardcore,invuln:state.invuln||0,debugGod:false,pendingLevels,pendingChests,pendingTotems:0,pendingEndless:0,currentChoices,choiceKind,choice:null,input:{x:0,z:0},connected:true,local:true};
  }
  function createActor(id,name,hero='vanguard',hardcore=false){
    return{id,name,entity:{x:id==='p2'?1.4:-1.4,z:0,y:0,dir:0,moving:false},stats:defaultStats(hero,hardcore),weapons:freshWeapons(),cooldowns:freshCooldowns(),relics:{},buffs:freshBuffs(),hero,hardcore,invuln:0,debugGod:false,pendingLevels:0,pendingChests:0,pendingTotems:0,pendingEndless:0,currentChoices:[],choiceKind:'level',choice:null,input:{x:0,z:0},connected:true,local:false};
  }
  function applyChallengeLoadout(actor=null){
    withActor(actor,()=>{
      if(state.challenge==='inferno'){for(const id of Object.keys(state.weapons))state.weapons[id]=0;state.weapons.firetrail=1;state.cooldowns.firetrail=.1;}
      if(state.challenge==='ascended'){const arsenal=Object.keys(state.weapons).slice(0,WEAPON_SLOT_LIMIT);for(const id of Object.keys(state.weapons))state.weapons[id]=arsenal.includes(id)?8:0;for(const evolution of evolutionUpgrades)if(arsenal.includes(evolution.weapon))state.relics[evolution.id]=1;}
    });
  }

  function applyHeroLoadout(){
    const hero=HEROES[state.hero]||HEROES.vanguard;for(const id of Object.keys(state.weapons))state.weapons[id]=0;let starter=hero.starter;
    if(hero.randomStarter){const pool=Object.keys(state.weapons).filter(id=>id!=='gravity');starter=pool[Math.floor(gameRandom()*pool.length)];state.stats.forge.holds=0;}
    if(starter)state.weapons[starter]=1;
    if(state.hero==='guardian'){state.stats.shieldMax=2;state.stats.shield=2;state.stats.shieldClock=6;}
    if(state.hero==='cursed'){
      state.difficulty.health*=1.18;state.difficulty.damage*=1.1;state.heroCursedApplied=true;const pool=chestRelics.filter(relic=>(!relic.when||relic.when())&&!state.relics[relic.id]),relic=pool[Math.floor(gameRandom()*pool.length)];if(relic){relic.apply();state.relics[relic.id]=1;state.startingBossRelic=relic.name;}
    }
  }
  function actorById(id){return coopActors.find(actor=>actor.id===id)||coopActors[0]||null;}
  function liveActors(){return coopActors.filter(actor=>actor.connected&&actor.stats.hp>0);}
  function withActor(actor,fn){
    if(!actor)return fn();
    if(coopNet.mode==='solo'&&actor.local){const result=fn();actor.entity=player;actor.stats=state.stats;actor.weapons=state.weapons;actor.cooldowns=state.cooldowns;actor.relics=state.relics;actor.buffs=state.buffs;actor.hero=state.hero;actor.hardcore=state.hardcore;actor.invuln=state.invuln;actor.pendingLevels=pendingLevels;actor.pendingChests=pendingChests;actor.currentChoices=currentChoices;actor.choiceKind=choiceKind;return result;}
    const saved={player,stats:state.stats,weapons:state.weapons,cooldowns:state.cooldowns,relics:state.relics,buffs:state.buffs,hero:state.hero,hardcore:state.hardcore,invuln:state.invuln,pendingLevels,pendingChests,currentChoices,choiceKind,activeActorId};
    player=actor.entity;state.stats=actor.stats;state.weapons=actor.weapons;state.cooldowns=actor.cooldowns;state.relics=actor.relics;state.buffs=actor.buffs;state.hero=actor.hero;state.hardcore=actor.hardcore;state.invuln=actor.invuln||0;pendingLevels=actor.pendingLevels;pendingChests=actor.pendingChests;currentChoices=actor.currentChoices;choiceKind=actor.choiceKind;activeActorId=actor.id;
    let result;try{result=fn();}finally{actor.entity=player;actor.stats=state.stats;actor.weapons=state.weapons;actor.cooldowns=state.cooldowns;actor.relics=state.relics;actor.buffs=state.buffs;actor.hero=state.hero;actor.hardcore=state.hardcore;actor.invuln=state.invuln;actor.pendingLevels=pendingLevels;actor.pendingChests=pendingChests;actor.currentChoices=currentChoices;actor.choiceKind=choiceKind;player=saved.player;state.stats=saved.stats;state.weapons=saved.weapons;state.cooldowns=saved.cooldowns;state.relics=saved.relics;state.buffs=saved.buffs;state.hero=saved.hero;state.hardcore=saved.hardcore;state.invuln=saved.invuln;pendingLevels=saved.pendingLevels;pendingChests=saved.pendingChests;currentChoices=saved.currentChoices;choiceKind=saved.choiceKind;activeActorId=saved.activeActorId;}
    return result;
  }

  const upgrades = [
    {id:'blaster',name:'Осколочный залп',icon:'✦',type:'ОРУЖИЕ',rarity:'rare',max:8,when:()=>true,level:()=>state.weapons.blaster,desc:()=>state.weapons.blaster?'Больше урона и темпа. Каждый 4-й уровень даёт ещё снаряд.':'Открывает автонаводящийся осколочный залп.',apply:()=>state.weapons.blaster++},
    {id:'aura',name:'Нулевая аура',icon:'◉',type:'ОРУЖИЕ',rarity:'rare',max:8,when:()=>true,level:()=>state.weapons.aura,desc:()=>state.weapons.aura?'Аура становится шире, быстрее и болезненнее.':'Периодически стирает врагов рядом с героем.',apply:()=>state.weapons.aura++},
    {id:'orbit',name:'Орбитальные клинки',icon:'⟲',type:'ОРУЖИЕ',rarity:'rare',max:8,when:()=>true,level:()=>state.weapons.orbit,desc:()=>state.weapons.orbit?'Добавляет скорость, размер и новые клинки.':'Призывает два клинка, вращающихся вокруг героя.',apply:()=>state.weapons.orbit++},
    {id:'lightning',name:'Цепь молний',icon:'ϟ',type:'ОРУЖИЕ',rarity:'epic',max:8,when:()=>state.stats.level>=3,level:()=>state.weapons.lightning,desc:()=>state.weapons.lightning?'Цепь прыгает дальше, чаще и с большим уроном.':'Молния автоматически скачет между целями.',apply:()=>state.weapons.lightning++},
    {id:'meteor',name:'Метеоритный дождь',icon:'☄',type:'ОРУЖИЕ',rarity:'epic',max:8,when:()=>state.stats.level>=6,level:()=>state.weapons.meteor,desc:()=>state.weapons.meteor?'Больше метеоров, радиус и сила взрыва.':'Вызывает метеоры в самых плотных группах врагов.',apply:()=>state.weapons.meteor++},
    {id:'saw',name:'Пила разрыва',icon:'✺',type:'ОРУЖИЕ',rarity:'rare',max:8,when:()=>state.stats.level>=2,level:()=>state.weapons.saw,desc:()=>state.weapons.saw?'Пила становится огромнее, сильнее и пробивает больше тел.':'Запускает тяжёлый вращающийся диск сквозь всю толпу.',apply:()=>state.weapons.saw++},
    {id:'frost',name:'Крио-импульс',icon:'❄',type:'ОРУЖИЕ',rarity:'rare',max:8,when:()=>state.stats.level>=4,level:()=>state.weapons.frost,desc:()=>state.weapons.frost?'Увеличивает радиус, замедление и урон импульса.':'Замораживает и ранит всех врагов вокруг героя.',apply:()=>state.weapons.frost++},
    {id:'drone',name:'Дроны-охотники',icon:'⬡',type:'ОРУЖИЕ',rarity:'epic',max:8,when:()=>state.stats.level>=5,level:()=>state.weapons.drone,desc:()=>state.weapons.drone?'Добавляет дронов, скорострельность и мощность.':'Боевые дроны вращаются вокруг героя и сами расстреливают цели.',apply:()=>state.weapons.drone++},
    {id:'gravity',name:'Гравитационный колодец',icon:'●',type:'ОРУЖИЕ',rarity:'epic',max:8,when:()=>state.stats.level>=8,level:()=>state.weapons.gravity,desc:()=>state.hero==='voidwalker'?'Усиливает Давление пустоты, радиус и притяжение колодца.':state.weapons.gravity?'Колодец живёт дольше, становится шире и тянет сильнее.':'Стягивает врагов в одну точку. Урон доступен только Пустотнику.',apply:()=>state.weapons.gravity++},
    {id:'firetrail',name:'Огненный след',icon:'♨',type:'ОРУЖИЕ',rarity:'rare',max:8,when:()=>state.stats.level>=3,level:()=>state.weapons.firetrail,desc:()=>state.weapons.firetrail?'След горит дольше, становится шире и наносит больше урона.':'Оставляет за героем полосу огня, сжигающую преследующую толпу.',apply:()=>state.weapons.firetrail++},
    {id:'riftlance',name:'Копьё Разлома',icon:'╾',type:'ОРУЖИЕ',rarity:'epic',max:8,when:()=>state.stats.level>=4,level:()=>state.weapons.riftlance,desc:()=>state.weapons.riftlance?'Луч становится шире, сильнее и пробивает больше целей.':'Пронзает длинную линию врагов энергетическим копьём.',apply:()=>state.weapons.riftlance++},
    {id:'boomerang',name:'Призрачный бумеранг',icon:'☾',type:'ОРУЖИЕ',rarity:'rare',max:8,when:()=>state.stats.level>=3,level:()=>state.weapons.boomerang,desc:()=>state.weapons.boomerang?'Серп становится крупнее, быстрее и опаснее на обратном пути.':'Запускает серп, способный ударить одну цель на пути туда и обратно.',apply:()=>state.weapons.boomerang++},
    {id:'prism',name:'Кристальный призматор',icon:'◈',type:'ОРУЖИЕ',rarity:'epic',max:8,when:()=>state.stats.level>=6,level:()=>state.weapons.prism,desc:()=>state.weapons.prism?'Луч наносит больше урона и быстрее достигает полного резонанса.':'Удерживает луч на одной цели и усиливает его до +50%.',apply:()=>state.weapons.prism++},
    {id:'mines',name:'Минный фабрикатор',icon:'⊙',type:'ОРУЖИЕ',rarity:'rare',max:8,when:()=>state.stats.level>=4,level:()=>state.weapons.mines,desc:()=>state.weapons.mines?'Увеличивает запас мин, радиус и силу взрыва.':'Оставляет позади героя мины, срабатывающие только рядом с врагом.',apply:()=>state.weapons.mines++},
    {id:'mortar',name:'Ионный миномёт',icon:'◒',type:'ОРУЖИЕ',rarity:'epic',max:8,when:()=>state.stats.level>=7,level:()=>state.weapons.mortar,desc:()=>state.weapons.mortar?'Миномёт стреляет чаще, шире и больнее по плотным группам.':'Посылает навесной заряд в самую плотную группу врагов.',apply:()=>state.weapons.mortar++},
    {id:'chrononeedles',name:'Хроно-иглы',icon:'⇶',type:'ОРУЖИЕ',rarity:'rare',max:8,when:()=>state.stats.level>=3,level:()=>state.weapons.chrononeedles,desc:()=>state.weapons.chrononeedles?'Добавляет иглы, урон и длительность накопленного замедления.':'Быстрые иглы складывают на цели замедление до 40%.',apply:()=>state.weapons.chrononeedles++},
    {id:'seismic',name:'Сейсмическое ядро',icon:'◎',type:'ОРУЖИЕ',rarity:'epic',max:8,when:()=>state.stats.level>=6,level:()=>state.weapons.seismic,desc:()=>state.weapons.seismic?'Увеличивает урон, радиус и скорость волны.':'Выпускает вокруг героя отталкивающую ударную волну.',apply:()=>state.weapons.seismic++},
    {id:'nanoswarm',name:'Нанорой',icon:'⁙',type:'ОРУЖИЕ',rarity:'epic',max:8,when:()=>state.stats.level>=8,level:()=>state.weapons.nanoswarm,desc:()=>state.weapons.nanoswarm?'Добавляет жуков, атаки каждого жука и урон.':'Выпускает автономных жуков, предпочитающих опасные специальные цели.',apply:()=>state.weapons.nanoswarm++},
    {id:'mirrordisc',name:'Зеркальный диск',icon:'◐',type:'ОРУЖИЕ',rarity:'epic',max:8,when:()=>state.stats.level>=7,level:()=>state.weapons.mirrordisc,desc:()=>state.weapons.mirrordisc?'Усиливает контактный урон и ускоряет отражение.':'Ранит ближайших врагов и отражает часть вражеских снарядов.',apply:()=>state.weapons.mirrordisc++},
    {id:'resonance',name:'Резонансный колокол',icon:'♢',type:'ОРУЖИЕ',rarity:'rare',max:8,when:()=>state.stats.level>=5,level:()=>state.weapons.resonance,desc:()=>state.weapons.resonance?'Импульс становится шире и сильнее; серия растёт до десяти зарядов.':'Каждый импульс усиливает следующий, а получение урона сбрасывает половину зарядов.',apply:()=>state.weapons.resonance++},
    {id:'katana',name:'Катана',icon:'刃',type:'ОРУЖИЕ',rarity:'epic',max:8,when:()=>state.stats.level>=6,level:()=>state.weapons.katana,desc:()=> 'Танец клинка. Два взмаха по группе врагов или выбранной цели. Третий удар рассекает всех вокруг с уроном ×1,5.',apply:()=>state.weapons.katana++},
    {id:'flamethrower',name:'Огнемёт',icon:'♨',type:'ОРУЖИЕ',rarity:'epic',max:8,when:()=>state.stats.level>=5,level:()=>state.weapons.flamethrower,desc:()=>state.weapons.flamethrower?'Струя становится длиннее, шире, сильнее и оставляет более опасное горение.':'Непрерывно поливает огнём сектор по направлению взгляда и поджигает врагов.',apply:()=>state.weapons.flamethrower++},
    {id:'power',name:'Неприличная сила',icon:'⚔',type:'ХАРАКТЕРИСТИКА',rarity:'common',max:10,desc:()=>'+20% базового урона героя за ранг. Бонус складывается аддитивно.',apply:()=>state.stats.damageMult+=state.stats.baseDamage*.20},
    {id:'haste',name:'Перегрузка',icon:'»',type:'ХАРАКТЕРИСТИКА',rarity:'common',max:10,desc:()=>'+10% базового темпа автоматических атак. Ранги складываются.',apply:()=>state.stats.fireRate*=(1+(upCount("haste")+1)*.10)/(1+upCount("haste")*.10)},
    {id:'multishot',name:'Двойная ставка',icon:'Ψ',type:'ХАРАКТЕРИСТИКА',rarity:'epic',max:3,desc:()=>'+1 снаряд поддерживаемому оружию и +1 Орбитальный клинок.',apply:()=>state.stats.projectiles++},
    {id:'crit',name:'Заточка вероятности',icon:'◇',type:'ХАРАКТЕРИСТИКА',rarity:'common',max:8,desc:()=>'+8% шанс критического удара и +12% крит-урона.',apply:()=>{state.stats.crit+=.08;state.stats.critMult+=.12}},
    {id:'pierce',name:'Законы не преграда',icon:'➤',type:'ХАРАКТЕРИСТИКА',rarity:'rare',max:6,desc:()=>'+1 пробитие для каждого снаряда.',apply:()=>state.stats.pierce++},
    {id:'vitality',name:'Запасное сердце',icon:'♥',type:'ВЫЖИВАНИЕ',rarity:'common',max:8,when:()=>!state.hardcore,desc:()=>'+30 максимального здоровья и немедленно лечит 30.',apply:()=>{if(!state.hardcore){state.stats.maxHp+=30;healPlayer(30)}}},
    {id:'armor',name:'Чугунная кожа',icon:'⬢',type:'ВЫЖИВАНИЕ',rarity:'common',max:7,desc:()=>'+8 брони. Урон уменьшается с убывающей отдачей.',apply:()=>state.stats.armor+=8},
    {id:'regen',name:'Наноремонт',icon:'✚',type:'ВЫЖИВАНИЕ',rarity:'rare',max:6,desc:()=>'+0,5 HP и 0,4% максимального HP в секунду.',apply:()=>{state.stats.regen+=.5;state.stats.regenFraction+=.004}},
    {id:'speed',name:'Ноги вне закона',icon:'➟',type:'ХАРАКТЕРИСТИКА',rarity:'common',max:7,desc:()=>'+7% скорости движения.',apply:()=>state.stats.speed*=1.07},
    {id:'magnet',name:'Жадный магнит',icon:'∪',type:'ХАРАКТЕРИСТИКА',rarity:'common',max:7,desc:()=>'+16% радиуса сбора опыта и +4% опыта.',apply:()=>{state.stats.pickup*=1.16;state.stats.xpMult+=.04}},
    {id:'size',name:'Некомпенсируемый калибр',icon:'●',type:'ХАРАКТЕРИСТИКА',rarity:'rare',max:6,desc:()=>'+10% размера снарядов и зон поражения.',apply:()=>state.stats.projSize*=1.10},
    {id:'velocity',name:'Гиперствол',icon:'↠',type:'ХАРАКТЕРИСТИКА',rarity:'common',max:8,desc:()=>'+18% скорости и +7% урона летящих снарядов.',apply:()=>{state.stats.projSpeed*=1.18;state.stats.projectileDamage*=1.07}},
    {id:'duration',name:'Растяжитель секунды',icon:'⌛',type:'ХАРАКТЕРИСТИКА',rarity:'rare',max:6,desc:()=>'+9% длительности зон, расходников и особых атак.',apply:()=>state.stats.duration*=1.09},
    {id:'lifesteal',name:'Вампирский контур',icon:'♢',type:'ВЫЖИВАНИЕ',rarity:'epic',max:5,desc:()=>'+0,1% вампиризма. От атак по площади действует 40% эффекта, от копий урона 25%. Предел до 5% HP/с.',apply:()=>state.stats.lifesteal+=.001},
    {id:'shield',name:'Перезапускаемый щит',icon:'▣',type:'ВЫЖИВАНИЕ',rarity:'rare',max:4,desc:()=>'+1 заряд щита. Восстанавливает заряд за 6 секунд без урона.',apply:()=>{state.stats.shieldMax++;state.stats.shield=state.stats.shieldMax}},
    {id:'scavenger',name:'Карманный мародёр',icon:'♧',type:'РЕЛИКВИЯ',rarity:'rare',max:6,desc:()=>'+10% к базовому шансу расходников и +4% опыта.',apply:()=>{state.stats.dropLuck+=.1;state.stats.xpMult+=.04}},
    {id:'killNova',name:'Реактор бойни',icon:'⊛',type:'РЕЛИКВИЯ',rarity:'epic',max:5,desc:()=> 'Каждая серия из убийств вызывает бесплатный взрыв вокруг героя. Следующие ранги сокращают серию и усиливают взрыв.',apply:()=>state.stats.killNova++},
    {id:'corpseFire',name:'Пепел к пеплу',icon:'♨',type:'РЕЛИКВИЯ',rarity:'epic',max:5,desc:()=>'+10% шанс за ранг оставить горящую лужу на месте убитого врага.',apply:()=>state.stats.corpseFire++},
    {id:'desperation',name:'Красная зона',icon:'▼',type:'ХАРАКТЕРИСТИКА',rarity:'rare',max:5,desc:()=>'+12% урона за ранг при полностью потерянном здоровье; эффект плавный.',apply:()=>state.stats.desperation++},
    {id:'chainBonus',name:'Разветвитель дуги',icon:'ϟ+',type:'РЕЛИКВИЯ',rarity:'epic',max:5,desc:()=>'+1 прыжок цепной молнии за ранг.',apply:()=>state.stats.chainBonus++},
    {id:'bossSlayer',name:'Калибратор титанов',icon:'♛',type:'РЕЛИКВИЯ',rarity:'rare',max:5,desc:()=>'+15% урона боссам за ранг.',apply:()=>state.stats.bossSlayer++},
    {id:'crowdPower',name:'Давление толпы',icon:'☷',type:'ЛОМАЕТ ИГРУ',rarity:'legendary',max:5,desc:()=>'+10% урона за ранг, когда на арене больше 100 живых врагов.',apply:()=>state.stats.crowdPower++},
    {id:'levelHeal',name:'Эволюционный ремонт',icon:'↟',type:'ВЫЖИВАНИЕ',rarity:'common',max:5,desc:()=> 'Каждый новый уровень восстанавливает 5 HP и 5% максимального HP за ранг.',apply:()=>state.stats.levelHeal++},
    {id:'burnPower',name:'Белый фосфор',icon:'△',type:'ХАРАКТЕРИСТИКА',rarity:'rare',max:6,desc:()=>'+20% урона Огненного следа, Огнемёта и огня от трупов.',apply:()=>state.stats.burnPower++},
    {id:'revive',name:'Запасная реальность',icon:'Ⅱ',type:'РЕЛИКВИЯ',rarity:'legendary',max:2,desc:()=> 'Один раз отменяет смерть, лечит 60% здоровья и даёт бессмертие.',apply:()=>state.stats.revives++},
    {id:'execute',name:'Последний аргумент',icon:'☠',type:'РЕЛИКВИЯ',rarity:'epic',max:4,desc:()=>'+8% порог мгновенной казни обычного врага. На боссов не действует.',apply:()=>state.stats.execute+=.08},
    {id:'thorns',name:'Ответный BONK',icon:'♜',type:'РЕЛИКВИЯ',rarity:'rare',max:5,desc:()=>'В ответ на удар наносит 30 + 2 за уровень героя + 10% максимального HP за ранг.',apply:()=>state.stats.thorns++},
    {id:'echo',name:'Двигатель эха',icon:'∞',type:'ЛОМАЕТ ИГРУ',rarity:'legendary',max:5,desc:()=>'+10% шанс повторить атаку оружия.',apply:()=>state.stats.echo+=.10},
    {id:'criticalMass',name:'Критическая масса',icon:'✹',type:'ЛОМАЕТ ИГРУ',rarity:'legendary',max:4,desc:()=> 'Криты вызывают взрыв: 7% + 3% за ранг от нанесённого урона.',apply:()=>state.stats.critExplosion++},
    {id:'feedback',name:'Петля обратной связи',icon:'↻',type:'ЛОМАЕТ ИГРУ',rarity:'legendary',max:5,desc:()=> 'Убийства сокращают текущие перезарядки. Эффект ограничен за секунду.',apply:()=>state.stats.feedback++},
    {id:'blood',name:'Кровавая батарея',icon:'♦',type:'ЛОМАЕТ ИГРУ',rarity:'legendary',max:4,desc:()=> 'Каждые 200 убийств: +1,5% базового урона и 4 HP лечения за ранг. Предел +25% за ранг.',apply:()=>state.stats.blood++},
    {id:'levelPower',name:'Корона экспоненты',icon:'♛',type:'ЛОМАЕТ ИГРУ',rarity:'legendary',max:3,desc:()=> 'Каждые 5 новых уровней дают +2% базового урона за ранг.',apply:()=>state.stats.levelPower++},
    {id:'glassReactor',name:'Стеклянный реактор',icon:'◊',type:'РИСК',rarity:'epic',max:5,when:()=>!state.hardcore,desc:()=>'+28% базового урона, но −8% максимального здоровья за ранг.',apply:()=>{state.stats.damageMult+=state.stats.baseDamage*.28;state.stats.maxHp=Math.max(1,state.stats.maxHp*.92);state.stats.hp=Math.min(state.stats.hp,state.stats.maxHp)}},
    {id:'inertiaFlywheel',name:'Инерционный маховик',icon:'⟳',type:'ХАРАКТЕРИСТИКА',rarity:'rare',max:5,desc:()=>'+12% темпа атак за ранг после разгона в движении; стоя бонус быстро исчезает.',apply:()=>state.stats.inertiaFlywheel++},
    {id:'hunterAnchor',name:'Якорь охотника',icon:'⚓',type:'ХАРАКТЕРИСТИКА',rarity:'rare',max:4,desc:()=> 'После 2 секунд неподвижности: +8% урона и +6% размера атак за ранг.',apply:()=>state.stats.hunterAnchor++},
    {id:'thermoSiphon',name:'Термосифон',icon:'♨+',type:'РЕЛИКВИЯ',rarity:'epic',max:4,desc:()=> '+5% урона от других атак по горящим врагам и 0,8% максимального HP за их убийство за ранг. Лечение — раз в секунду.',apply:()=>state.stats.thermoSiphon++},
    {id:'dischargeCap',name:'Разрядный конденсатор',icon:'ϟ◫',type:'РЕЛИКВИЯ',rarity:'epic',max:6,desc:()=> 'Каждое 25-е попадание вызывает дополнительную цепную молнию; ранг уменьшает порог на 2, минимум 15.',apply:()=>state.stats.dischargeCap++},
    {id:'cryoCapillary',name:'Криокапилляр',icon:'❄+',type:'ХАРАКТЕРИСТИКА',rarity:'rare',max:4,desc:()=>'+4% урона за ранг по замедленным врагам; на боссах эффект вдвое слабее.',apply:()=>state.stats.cryoCapillary++},
    {id:'emergencyTeleport',name:'Аварийный телепорт',icon:'⌁',type:'ВЫЖИВАНИЕ',rarity:'legendary',max:4,desc:()=> 'Ниже 20% HP переносит героя от опасности. Перезарядка 45 секунд, −5 секунд за следующий ранг.',apply:()=>state.stats.emergencyTeleport++},
    {id:'pocketForge',name:'Карманная кузница',icon:'⚒',type:'РЕЛИКВИЯ',rarity:'epic',max:3,desc:()=> 'На каждом 5-м уровне временно повышает случайное оружие на 1 уровень за ранг.',apply:()=>state.stats.pocketForge++},
    {id:'shardAccumulator',name:'Осколочный накопитель',icon:'✧',type:'РЕЛИКВИЯ',rarity:'epic',max:4,desc:()=> 'Неизрасходованное пробитие копится. Каждые 20 единиц выпускают круговой залп; ранг усиливает его.',apply:()=>state.stats.shardAccumulator++},
    {id:'blackPowder',name:'Чёрный порох',icon:'✹',type:'ХАРАКТЕРИСТИКА',rarity:'rare',max:4,desc:()=>'+15% урона по площади, но −6% радиуса зон за ранг.',apply:()=>state.stats.blackPowder++},
    {id:'riftStabilizer',name:'Стабилизатор Разлома',icon:'⌛+',type:'ХАРАКТЕРИСТИКА',rarity:'rare',max:5,desc:()=>'+8% длительности зон; мгновенные зоны оставляют поле с 30% урона. Перезарядка зон +5% за ранг.',apply:()=>state.stats.riftStabilizer++},
    {id:'gildedLure',name:'Позолоченная приманка',icon:'♧',type:'РИСК',rarity:'legendary',max:1,desc:()=>'Шанс расходников повышается до максимальных 2%; элиты получают +8% здоровья.',apply:()=>{state.stats.dropLuck+=1/CONSUMABLE_BASE_CHANCE/100;state.stats.gildedLure=1}},
    {id:'soulCollector',name:'Сборщик душ',icon:'♛◌',type:'РЕЛИКВИЯ',rarity:'epic',max:3,desc:()=> 'Элиты дают заряды душ. Каждый заряд: +0,5% урона боссам, максимум 30; убийство босса сбрасывает запас.',apply:()=>state.stats.soulCollector++},
    {id:'reversedClock',name:'Перевёрнутые часы',icon:'↶',type:'ХАРАКТЕРИСТИКА',rarity:'rare',max:4,desc:()=> 'Временные расходники действуют на 8% дольше, но их сила уменьшается на 3% за ранг.',apply:()=>state.stats.reversedClock++},
    {id:'pursuitMark',name:'Метка преследования',icon:'⌖',type:'ХАРАКТЕРИСТИКА',rarity:'epic',max:3,desc:()=> 'Непрерывный урон одной цели разгоняется до +20%. Ранги ускоряют разгон; смена цели сбрасывает бонус.',apply:()=>state.stats.pursuitMark++},
    {id:'unstableDuplicator',name:'Нестабильный дубликатор',icon:'Ⅱ?',type:'ЛОМАЕТ ИГРУ',rarity:'legendary',max:5,desc:()=>'+4% шанс за ранг повторить попадание с 60% урона.',apply:()=>state.stats.unstableDuplicator++},
    {id:'bloodContract',name:'Кровавый контракт',icon:'♥◇',type:'РИСК',rarity:'legendary',max:1,desc:()=> 'При полном HP: +10% урона. Ниже 50% HP вместо этого: +12% скорости движения.',apply:()=>state.stats.bloodContract=1},
    {id:'cleanupProtocol',name:'Протокол зачистки',icon:'☷✓',type:'РЕЛИКВИЯ',rarity:'epic',max:4,desc:()=> 'Убийство специального врага даёт +2% темпа атак за ранг на 4 секунды, до 5 зарядов.',apply:()=>state.stats.cleanupProtocol++}
  ];

  const chestRelics = [
    {id:'bossRiftHeart',name:'Сердце Разлома',icon:'♥',type:'РЕЛИКВИЯ БОССА',rarity:'boss',max:1,when:()=>!state.hardcore,desc:()=>'+40 максимального здоровья, полное лечение и +1 здоровья в секунду.',apply:()=>{state.stats.maxHp+=40;healPlayer(state.stats.maxHp);state.stats.regen+=1}},
    {id:'bossBlackMirror',name:'Чёрное зеркало',icon:'◇',type:'РЕЛИКВИЯ БОССА',rarity:'boss',max:1,desc:()=>'+14% шанс повторить атаку оружия.',apply:()=>state.stats.echo+=.14},
    {id:'bossWarArchive',name:'Архив войны',icon:'Ψ',type:'РЕЛИКВИЯ БОССА',rarity:'boss',max:1,desc:()=>'+1 снаряд, +1 пробитие и +10% скорости снарядов.',apply:()=>{state.stats.projectiles++;state.stats.pierce++;state.stats.projSpeed*=1.1}},
    {id:'bossVoidFang',name:'Клык пустоты',icon:'☠',type:'РЕЛИКВИЯ БОССА',rarity:'boss',max:1,desc:()=>'+0,2% вампиризма и казнь обычных врагов ниже 7% HP. Общий предел лечения до 5% HP/с.',apply:()=>{state.stats.lifesteal+=.002;state.stats.execute+=.07}},
    {id:'bossChronocore',name:'Хроноядро',icon:'⌛',type:'РЕЛИКВИЯ БОССА',rarity:'boss',max:1,desc:()=>'+18% темпа атак и +8% скорости движения.',apply:()=>{state.stats.fireRate*=1.18;state.stats.speed*=1.08}},
    {id:'bossGiantLens',name:'Линза исполина',icon:'●',type:'РЕЛИКВИЯ БОССА',rarity:'boss',max:1,desc:()=>'+15% размера атак и +15% длительности зон.',apply:()=>{state.stats.projSize*=1.15;state.stats.duration*=1.15}},
    {id:'bossPhoenix',name:'Пепельный феникс',icon:'Ⅱ',type:'РЕЛИКВИЯ БОССА',rarity:'boss',max:1,desc:()=>'+1 возрождение и +1 здоровья в секунду.',apply:()=>{state.stats.revives++;state.stats.regen+=1}},
    {id:'bossTitanSeal',name:'Печать титана',icon:'♛',type:'РЕЛИКВИЯ БОССА',rarity:'boss',max:1,desc:()=>'+20% базового урона и +15% урона боссам.',apply:()=>{state.stats.damageMult+=state.stats.baseDamage*.20;state.stats.bossSlayer++}},
    {id:'bossAbyssMagnet',name:'Голодная сингулярность',icon:'∪',type:'РЕЛИКВИЯ БОССА',rarity:'boss',max:1,desc:()=> 'Радиус сбора ×1,6, +15% опыта и +10% выпадения расходников.',apply:()=>{state.stats.pickup*=1.6;state.stats.xpMult+=.15;state.stats.dropLuck+=.10}},
    {id:'bossIronOath',name:'Железная клятва',icon:'▣',type:'РЕЛИКВИЯ БОССА',rarity:'boss',max:1,desc:()=>'+25 брони и один восстанавливаемый заряд щита.',apply:()=>{state.stats.armor+=25;state.stats.shieldMax++;state.stats.shield=state.stats.shieldMax}},
    {id:'bossBloodMoon',name:'Кровавая луна',icon:'✹',type:'РЕЛИКВИЯ БОССА',rarity:'boss',max:1,desc:()=>'+12% шанса крита и +35% критического урона.',apply:()=>{state.stats.crit+=.12;state.stats.critMult+=.35}},
    {id:'bossSwarmCrown',name:'Корона легиона',icon:'☷',type:'РЕЛИКВИЯ БОССА',rarity:'boss',max:1,desc:()=>'+20% урона при большой толпе и +10% выпадения расходников.',apply:()=>{state.stats.crowdPower+=2;state.stats.dropLuck+=.10}}
  ];
  const devourerRelic={
    id:'bossDevourerHeart',name:'Сердце Пожирателя',icon:'◈',type:'РЕЛИКВИЯ ПОЖИРАТЕЛЯ',rarity:'boss',max:1,
    desc:()=>'+10% базового урона и +10 брони в Бесконечном Разломе.',
    apply:()=>{if(state.endless){state.stats.damageMult+=state.stats.baseDamage*.10;state.stats.armor+=10;}}
  };
  const bossRelics=[...chestRelics,devourerRelic];

  const evolutionUpgrades = [
    {id:'evoBlaster',weapon:'blaster',requires:'multishot',name:'ОМЕГА-ЗАЛП',icon:'✦✦',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Осколочный залп получает ещё два снаряда, увеличенный калибр, +3 пробития и +45% урона.'},
    {id:'evoAura',weapon:'aura',requires:'size',name:'ГОРИЗОНТ СОБЫТИЙ',icon:'◉',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Нулевая аура становится значительно шире, сильнее и срабатывает на 55% чаще.'},
    {id:'evoOrbit',weapon:'orbit',requires:'duration',name:'КОРОНА МЯСОРУБКИ',icon:'⟲',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Три дополнительных клинка вращаются дальше и быстрее, нанося на 70% больше урона.'},
    {id:'evoLightning',weapon:'lightning',requires:'chainBonus',name:'ВЕЧНАЯ ГРОЗА',icon:'ϟ',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Цепная молния оставляет длительные грозовые зоны, непрерывно поражающие толпу.'},
    {id:'evoMeteor',weapon:'meteor',requires:'criticalMass',name:'АПОКАЛИПСИС',icon:'☄',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Дополнительная цель, крупные взрывы и +50% урона каждого метеорита.'},
    {id:'evoSaw',weapon:'saw',requires:'pierce',name:'МЯСОРУБКА РАЗЛОМА',icon:'✺',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Пилы становятся крупнее, живут дольше, получают +24 пробития и один дополнительный диск.'},
    {id:'evoFrost',weapon:'frost',requires:'duration',name:'АБСОЛЮТНЫЙ НОЛЬ',icon:'❄',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Крио-импульс покрывает большую область, наносит больше урона и замедляет на 72%.'},
    {id:'evoDrone',weapon:'drone',requires:'haste',name:'РОЙ СИНГУЛЯРНОСТИ',icon:'⬡',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Количество дронов увеличивается примерно в полтора раза, а боеприпасы становятся сильнее и пробивают цели.'},
    {id:'evoGravity',weapon:'gravity',requires:'size',name:'ЧЁРНОЕ СОЛНЦЕ',icon:'●',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Колодец превращается в огромное чёрное солнце с усиленной в 1,8 раза тягой. Сам по себе урона не наносит.'},
    {id:'evoFiretrail',weapon:'firetrail',requires:'burnPower',name:'ОГНЕННЫЙ ШТОРМ',icon:'♨',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Три широких огненных следа живут дольше и сжигают преследующую армию.'},
    {id:'evoRiftlance',weapon:'riftlance',requires:'shardAccumulator',name:'ПРОКОЛ РЕАЛЬНОСТИ',icon:'╾∞',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Копьё оставляет вдоль луча длительные повреждающие разломы.'},
    {id:'evoBoomerang',weapon:'boomerang',requires:'inertiaFlywheel',name:'ЖНЕЦ ОРБИТЫ',icon:'☾☾',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Три огромных серпа расходятся веером и возвращаются с повышенной силой.'},
    {id:'evoPrism',weapon:'prism',requires:'pursuitMark',name:'СВЕРХНОВАЯ ПРИЗМА',icon:'◈ϟ',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Основной луч раскалывается ещё на три соседние цели.'},
    {id:'evoMines',weapon:'mines',requires:'blackPowder',name:'НУЛЕВАЯ ТЕРРИТОРИЯ',icon:'⊙―⊙',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Активные мины соединяются линиями, режущими проходящих врагов.'},
    {id:'evoMortar',weapon:'mortar',requires:'riftStabilizer',name:'ОРБИТАЛЬНАЯ АРТИЛЛЕРИЯ',icon:'◒×4',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Каждый залп превращается в серию из четырёх ионных попаданий.'},
    {id:'evoChrononeedles',weapon:'chrononeedles',requires:'cryoCapillary',name:'ОСТАНОВКА ВРЕМЕНИ',icon:'⇶⌛',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Максимум накопленных игл ненадолго почти полностью останавливает цель.'},
    {id:'evoSeismic',weapon:'seismic',requires:'hunterAnchor',name:'ПЛАНЕТАРНЫЙ РАСКОЛ',icon:'◎◎◎',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'После первой волны расходятся ещё два последовательных кольца.'},
    {id:'evoNanoswarm',weapon:'nanoswarm',requires:'cleanupProtocol',name:'СЕРЫЙ МОР',icon:'⁙∞',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Убивший цель нанорой может создать нового жука; численность имеет безопасный предел.'},
    {id:'evoMirrorDisc',weapon:'mirrordisc',requires:'emergencyTeleport',name:'АБСОЛЮТНОЕ ЗЕРКАЛО',icon:'◐Ψ',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Каждый отражённый снаряд разделяется на три дружественных.'},
    {id:'evoResonance',weapon:'resonance',requires:'bloodContract',name:'ПОСЛЕДНИЙ ЗВОН',icon:'♢X',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Десятый импульс создаёт дополнительную огромную ударную волну.'},
    {id:'evoKatana',weapon:'katana',requires:'crit',name:'МУРАМАСА РАЗЛОМА',icon:'刃✦',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Через 0,15 с призрачный клинок повторяет каждый взмах на том же месте с 60% урона. Третий удар оставляет кольцо разрезов.'},
    {id:'evoFlamethrower',weapon:'flamethrower',requires:'burnPower',name:'ГЕЕННА',icon:'♨△',type:'ЭВОЛЮЦИЯ',rarity:'evolved',max:1,desc:()=> 'Огнемёт выпускает расширенную бело-золотую струю: прямой урон, дальность, ширина и горение значительно усиливаются.'}
  ].map(evolution=>({...evolution,when:()=>state.weapons[evolution.weapon]>=8&&upCount(evolution.requires)>0&&!upCount(evolution.id),apply:()=>{}}));

  function applyRiftResonanceCost(){
    const health=1.005,speed=1.001;state.difficulty.health*=health;state.difficulty.speed*=speed;state.stats.riftResonanceChoices=(state.stats.riftResonanceChoices||0)+1;
    for(const enemy of enemies){if(enemy.dead)continue;enemy.hp*=health;enemy.maxHp*=health;enemy.speed*=speed;}
    updateUI(true);
  }
  function applyRandomWeaponResonance(){
    const candidates=equippedWeaponIds().filter(id=>id!=='gravity'||state.hero==='voidwalker'),id=candidates[Math.floor(gameRandom()*candidates.length)];
    if(id){const bonuses=state.stats.riftWeaponPower||(state.stats.riftWeaponPower={});bonuses[id]=(bonuses[id]||0)+.015;state.stats.riftLastWeapon=id;}
    applyRiftResonanceCost();
  }
  const riftResonanceUpgrades = [
    {id:'riftPower',name:'Отголосок силы',icon:'✦',type:'РЕЗОНАНС РАЗЛОМА',rarity:'rift',max:9999,desc:()=>'+1,5% базового урона. Цена резонанса: враги получают +0,5% здоровья и +0,1% скорости.',preview:[['БАЗОВЫЙ УРОН','+1,5%'],['ЗДОРОВЬЕ ВРАГОВ','+0,5%'],['СКОРОСТЬ ВРАГОВ','+0,1%']],apply:()=>{state.stats.damageMult+=state.stats.baseDamage*.015;applyRiftResonanceCost()}},
    {id:'riftHaste',name:'Пульс Разлома',icon:'ϟ',type:'РЕЗОНАНС РАЗЛОМА',rarity:'rift',max:9999,desc:()=>'+1% темпа атак. Цена резонанса: враги получают +0,5% здоровья и +0,1% скорости.',preview:[['ТЕМП АТАК','+1%'],['ЗДОРОВЬЕ ВРАГОВ','+0,5%'],['СКОРОСТЬ ВРАГОВ','+0,1%']],apply:()=>{state.stats.fireRate*=1.01;applyRiftResonanceCost()}},
    {id:'riftSize',name:'Раздвижение граней',icon:'●',type:'РЕЗОНАНС РАЗЛОМА',rarity:'rift',max:9999,desc:()=>'+1,5% размера атак. Цена резонанса: враги получают +0,5% здоровья и +0,1% скорости.',preview:[['РАЗМЕР АТАК','+1,5%'],['ЗДОРОВЬЕ ВРАГОВ','+0,5%'],['СКОРОСТЬ ВРАГОВ','+0,1%']],apply:()=>{state.stats.projSize*=1.015;applyRiftResonanceCost()}},
    {id:'riftDuration',name:'Застывшее эхо',icon:'⌛',type:'РЕЗОНАНС РАЗЛОМА',rarity:'rift',max:9999,desc:()=>'+1% длительности эффектов. Цена резонанса: враги получают +0,5% здоровья и +0,1% скорости.',preview:[['ДЛИТЕЛЬНОСТЬ','+1%'],['ЗДОРОВЬЕ ВРАГОВ','+0,5%'],['СКОРОСТЬ ВРАГОВ','+0,1%']],apply:()=>{state.stats.duration*=1.01;applyRiftResonanceCost()}},
    {id:'riftVitality',name:'Упрямая материя',icon:'♥',type:'РЕЗОНАНС РАЗЛОМА',rarity:'rift',max:9999,when:()=>!state.hardcore,desc:()=>'+1% максимального здоровья и +0,5 брони. Цена резонанса: враги получают +0,5% здоровья и +0,1% скорости.',preview:[['МАКСИМАЛЬНОЕ HP','+1%'],['БРОНЯ','+0,5'],['ЗДОРОВЬЕ ВРАГОВ','+0,5%'],['СКОРОСТЬ ВРАГОВ','+0,1%']],apply:()=>{const ratio=state.stats.hp/Math.max(1,state.stats.maxHp);state.stats.maxHp*=1.01;state.stats.hp=state.stats.maxHp*ratio;state.stats.armor+=.5;applyRiftResonanceCost()}},
    {id:'riftWeapon',name:'Эхо арсенала',icon:'◈',type:'РЕЗОНАНС РАЗЛОМА',rarity:'rift',max:9999,desc:()=>'+1,5% урона случайного экипированного оружия. Цена резонанса: враги получают +0,5% здоровья и +0,1% скорости.',preview:[['СЛУЧАЙНОЕ ОРУЖИЕ','+1,5% урона'],['ЗДОРОВЬЕ ВРАГОВ','+0,5%'],['СКОРОСТЬ ВРАГОВ','+0,1%']],apply:applyRandomWeaponResonance}
  ];

  const CODEX_EVOLUTION_STATS = {
    evoBlaster:['+2 снаряда','Урон ×1,45','+3 пробития','Калибр ×1,40'],
    evoAura:['Частота ×1,55','Радиус ×1,45','Урон ×1,45'],
    evoOrbit:['+3 клинка','Радиус орбиты ×1,15','Скорость ×1,18','Урон ×1,70','Базовый интервал 0,16 сек'],
    evoLightning:['+3 прыжка','Урон молнии ×1,35','Грозовая зона: радиус 2,5','Зона живёт 4 сек','Тик зоны каждые 0,34 сек'],
    evoMeteor:['+1 метеор','Радиус ×1,40','Урон ×1,50'],
    evoSaw:['+1 пила','Урон ×1,45','+24 пробития','Калибр ×1,35','Длительность ×1,35'],
    evoFrost:['Радиус ×1,40','Урон ×1,45','Длительность ×1,45','Замедление 72%'],
    evoDrone:['Количество дронов примерно ×1,50','Урон ×1,35','+2 пробития','Калибр ×1,20'],
    evoGravity:['Давление Пустотника ×1,45','Длительность ×1,35','Радиус ×1,45','Притяжение ×1,80'],
    evoFiretrail:['3 параллельных следа','Длительность ×1,40','Радиус ×1,35','Урон ×1,75'],
    evoRiftlance:['6 разломов вдоль луча','Разлом живёт 1,8 сек','Радиус 0,85 + 0,035 × L','Урон тика 4,5 + 1,5 × L','Тик каждые 0,34 сек'],
    evoBoomerang:['3 серпа веером','Обратный урон ×1,25','Калибр ×1,18'],
    evoPrism:['3 дополнительные цели','Боковые лучи: 45% урона'],
    evoMines:['+2 к максимуму мин','Связи наносят 24% урона мины','Тик связей каждые 0,42 сек'],
    evoMortar:['4 попадания в серии','Каждое попадание: 55% урона'],
    evoChrononeedles:['Срабатывает на 10 зарядах','Замедление цели 96%','Длительность остановки 0,75 сек'],
    evoSeismic:['3 последовательных кольца','Урон колец: 100% / 82% / 64%'],
    evoNanoswarm:['35% шанс создать жука после убийства','Безопасный предел роя: 20 жуков'],
    evoMirrorDisc:['Каждое отражение делится на 3','Урон отражения ×1,25','Перезарядка отражения ×0,65'],
    evoResonance:['Срабатывает на 10-м импульсе','Дополнительный радиус ×1,50','Дополнительный урон ×3,20','После срабатывания заряды сбрасываются'],
    evoKatana:['Повтор через 0,15 с · 60% урона взмаха','Дальность ×1,18','Ширина дуги ×1,25','Каждый третий удар · двойное кольцо 360°'],
    evoFlamethrower:['Прямой урон ×1,35','Дальность ×1,18','Ширина струи ×1,20','Урон горения ×1,60','Бело-золотое пламя']
  };
  const CODEX_ITEM_IMPACTS = {
    power:['Базовый урон'],haste:['Темп атак'],multishot:['Снаряды'],crit:['Шанс крита','Критический урон'],pierce:['Пробитие'],vitality:['Максимальное HP','Лечение'],armor:['Броня'],regen:['Регенерация'],speed:['Скорость движения'],magnet:['Радиус сбора','Опыт'],size:['Калибр','Радиус зон'],velocity:['Скорость снарядов','Урон'],duration:['Длительность зон'],lifesteal:['Вампиризм'],shield:['Заряды щита'],scavenger:['Расходники'],killNova:['Убийства','Урон по площади'],corpseFire:['Убийства','Горение'],desperation:['Потерянное HP','Урон'],chainBonus:['Цепь молний'],bossSlayer:['Урон боссам'],crowdPower:['Размер толпы','Урон'],levelHeal:['Лечение при уровне'],burnPower:['Огненный урон'],revive:['Возрождение'],execute:['Казнь обычных врагов'],thorns:['Ответный урон'],echo:['Дублирование атак'],criticalMass:['Криты','Взрыв по площади'],feedback:['Убийства','Перезарядка'],blood:['Убийства','Базовый урон','Лечение'],levelPower:['Контрольные уровни','Базовый урон'],glassReactor:['Урон','Максимальное HP'],inertiaFlywheel:['Движение','Темп атак'],hunterAnchor:['Неподвижность','Урон','Калибр'],thermoSiphon:['Горение','Урон','Лечение'],dischargeCap:['Попадания','Цепная молния'],cryoCapillary:['Замедление','Урон'],emergencyTeleport:['Выживание','Телепортация'],pocketForge:['Контрольные уровни','Уровень оружия'],shardAccumulator:['Пробитие','Круговой залп'],blackPowder:['Урон по площади','Радиус зон'],riftStabilizer:['Длительность зон','Частота зон'],gildedLure:['Расходники','Здоровье элит'],soulCollector:['Элиты','Урон боссам'],reversedClock:['Расходники','Длительность','Сила эффекта'],pursuitMark:['Одна цель','Урон'],unstableDuplicator:['Повтор попадания','Урон'],bloodContract:['Текущее HP','Урон','Скорость движения'],cleanupProtocol:['Особые враги','Темп атак'],
    bossRiftHeart:['Максимальное HP','Лечение','Регенерация'],bossBlackMirror:['Дублирование атак'],bossWarArchive:['Снаряды','Пробитие','Скорость снарядов'],bossVoidFang:['Вампиризм','Казнь'],bossChronocore:['Темп атак','Скорость движения'],bossGiantLens:['Калибр','Длительность зон'],bossPhoenix:['Возрождение','Регенерация'],bossTitanSeal:['Базовый урон','Урон боссам'],bossAbyssMagnet:['Радиус сбора','Опыт','Расходники'],bossIronOath:['Броня','Щиты'],bossBloodMoon:['Шанс крита','Критический урон'],bossSwarmCrown:['Размер толпы','Урон','Расходники'],bossDevourerHeart:['Базовый урон','Броня']
  };
  const CODEX_ITEM_NOTES = {
    power:'Добавка считается от базового урона героя, а не от уже разогнанного текущего значения.',
    multishot:'Обычные снаряды и клинки получают полноценную копию. Дополнительные метеоры, заряды миномёта и лучи копья наносят 50% урона, лучи призмы 45%, молнии 55%.',
    pierce:'Увеличивает число целей, проходимых снарядом; урон не меняется.',
    velocity:'Усиливает летящие снаряды, но не влияет на зоны, ауры и контактные атаки.',
    duration:'Влияет на зоны, расходники и особые атаки, включая Огненный след.',
    blood:'Прогресс выдаётся за каждые 200 убийств. Прибавка урона считается от базового урона героя.',
    levelPower:'Бонус считается только по достигнутым контрольным уровням — один раз за каждые 5 уровней.',
    execute:'Казнь не действует на боссов.',
    echo:'Повторяет атаку. У Огненного следа копия расширяет полосу и добавляет 35% урона. Диск усиливает касание.',
    burnPower:'Усиливает Огненный след, огонь от трупов, струю и горение Огнемёта.',
    riftStabilizer:'Мгновенные зоны оставляют поле, которое один раз поражает вошедших врагов. Крио-импульс также дольше замедляет.',
    gildedLure:'Глобальный итоговый шанс расходников всё равно ограничен пределом 2%.',
    bossBlackMirror:'Складывается с шансом Двигателя эха.',
    bossVoidFang:'Казнь действует только на обычных и специальных врагов, но не на боссов.',
    bossAbyssMagnet:'Глобальный итоговый шанс расходников ограничен пределом 2%.',
    bossSwarmCrown:'Глобальный итоговый шанс расходников ограничен пределом 2%.'
  };

  const endlessTotems = [
    {id:'endlessLegion',name:'Тотем бесконечного легиона',icon:'☷∞',type:'ФИНАЛЬНЫЙ ТОТЕМ',rarity:'cursed',max:9,desc:()=>'+24% врагов, +15% здоровья и +8% урона.',xpPoints:15,apply:()=>applyDifficulty({spawn:1.24,health:1.15,damage:1.08})},
    {id:'endlessVelocity',name:'Тотем сверхсветовой охоты',icon:'➟∞',type:'ФИНАЛЬНЫЙ ТОТЕМ',rarity:'cursed',max:9,desc:()=>'+12% скорости и +15% урона врагов.',xpPoints:16,apply:()=>applyDifficulty({speed:1.12,damage:1.15})},
    {id:'endlessTitans',name:'Тотем царства титанов',icon:'♛∞',type:'ФИНАЛЬНЫЙ ТОТЕМ',rarity:'cursed',max:6,desc:()=>'+1 копия будущих боссов и +10% их здоровья.',xpPoints:22,apply:()=>{state.difficulty.bosses++;state.difficulty.bossHealth*=1.1}},
    {id:'endlessCollapse',name:'Тотем коллапса реальности',icon:'✹∞',type:'ФИНАЛЬНЫЙ ТОТЕМ',rarity:'cursed',max:6,desc:()=>'+12% к числу, здоровью, урону и скорости врагов.',xpPoints:20,apply:()=>applyDifficulty({spawn:1.12,health:1.12,damage:1.12,speed:1.12})}
  ];

  const totemUpgrades = [
    {id:'hordeTotem',name:'Тотем легиона',icon:'☷',type:'ТОТЕМ СЛОЖНОСТИ',rarity:'cursed',max:6,desc:()=>'+18% врагов и +5% их здоровья.',xpPoints:5,apply:()=>applyDifficulty({spawn:1.18,health:1.05})},
    {id:'ironTotem',name:'Тотем исполинов',icon:'♥',type:'ТОТЕМ СЛОЖНОСТИ',rarity:'cursed',max:6,desc:()=>'+18% здоровья врагов.',xpPoints:13,apply:()=>applyDifficulty({health:1.18})},
    {id:'wrathTotem',name:'Тотем ярости',icon:'⚔',type:'ТОТЕМ СЛОЖНОСТИ',rarity:'cursed',max:6,desc:()=>'+15% урона и +4% скорости врагов.',xpPoints:10,apply:()=>applyDifficulty({damage:1.15,speed:1.04})},
    {id:'twinTotem',name:'Тотем двойной бездны',icon:'♛♛',type:'ТОТЕМ БОССОВ',rarity:'cursed',max:3,desc:()=>'+1 копия будущих боссов и стражей, кроме Пожирателя. За каждую копию +25% опыта за бой. Только копии боссов дают +25 п. п. к шансу второго сундука.',xpPoints:9,apply:()=>{state.difficulty.bosses++}},
    {id:'stormTotem',name:'Тотем красной бури',icon:'✹',type:'ТОТЕМ СЛОЖНОСТИ',rarity:'cursed',max:6,desc:()=>'+10% врагов, +12% здоровья и +10% урона.',xpPoints:14,apply:()=>applyDifficulty({spawn:1.10,health:1.12,damage:1.10})},
    {id:'hasteTotem',name:'Тотем охоты',icon:'➟',type:'ТОТЕМ СЛОЖНОСТИ',rarity:'cursed',max:6,desc:()=>'+9% скорости и +8% количества врагов.',xpPoints:9,apply:()=>applyDifficulty({speed:1.09,spawn:1.08})}
  ];
  const upCount = id => state.relics[id]||0;
  // Narrow upgrades should only enter the level-up pool after the build has a
  // real way to use them. Universal stats deliberately have no rule here.
  const ITEM_UNLOCK_RULES = {
    multishot:{weapons:['blaster','orbit','lightning','meteor','saw','riftlance','boomerang','prism','mortar','chrononeedles','mirrordisc']},
    velocity:{weapons:['blaster','meteor','saw','drone','riftlance','boomerang','prism','mortar','chrononeedles','nanoswarm']},
    pierce:{weapons:['blaster','saw','riftlance','boomerang']},
    chainBonus:{weapons:['lightning']},
    burnPower:{weapons:['firetrail','flamethrower'],items:['corpseFire']},
    thermoSiphon:{weapons:['firetrail','flamethrower'],items:['corpseFire']},
    cryoCapillary:{weapons:['frost','chrononeedles']},
    shardAccumulator:{weapons:['blaster','saw','drone','riftlance','boomerang','chrononeedles','nanoswarm']},
    blackPowder:{weapons:['aura','katana','meteor','frost','firetrail','flamethrower','mines','mortar','seismic','resonance'],items:['corpseFire','killNova','criticalMass'],evolutions:['evoLightning','evoRiftlance']},
    riftStabilizer:{weapons:['aura','meteor','frost','gravity','firetrail','mines','mortar','seismic','resonance'],evolutions:['evoLightning','evoRiftlance']}
  };
  function itemUnlockRuleActive(rule,extraSource){
    return (rule.weapons||[]).some(id=>(state.weapons?.[id]||0)>0||(extraSource?.kind==='weapon'&&extraSource.id===id))||
      (rule.items||[]).some(id=>upCount(id)>0||(extraSource?.kind==='item'&&extraSource.id===id))||
      (rule.evolutions||[]).some(id=>upCount(id)>0||(extraSource?.kind==='evolution'&&extraSource.id===id));
  }
  function itemUnlockedForBuild(item,extraSource){
    if(state.hardcore&&['regen','lifesteal','levelHeal','armor','thorns','desperation'].includes(item.id))return false;
    if(state.hero==='mimic'&&item.id==='multishot')return true;
    const rule=ITEM_UNLOCK_RULES[item.id];
    return !rule||upCount(item.id)>0||itemUnlockRuleActive(rule,extraSource);
  }
  function itemsUnlockedByChoice(choice){
    const kind=Object.prototype.hasOwnProperty.call(state.weapons||{},choice.id)?'weapon':evolutionUpgrades.some(item=>item.id===choice.id)?'evolution':'item';
    if((kind==='weapon'&&(state.weapons[choice.id]||0)>0)||(kind!=='weapon'&&upCount(choice.id)>0))return [];
    const extraSource={kind,id:choice.id};
    return upgrades.filter(item=>ITEM_UNLOCK_RULES[item.id]&&!itemUnlockedForBuild(item)&&itemUnlockedForBuild(item,extraSource));
  }
  function evolutionHintsForChoice(choice){
    if(!choice||choice.type==='ЭВОЛЮЦИЯ')return[];
    return evolutionUpgrades.flatMap(evolution=>{
      if(upCount(evolution.id))return[];const choosingRequiredItem=evolution.requires===choice.id,choosingWeapon=evolution.weapon===choice.id;if(!choosingRequiredItem&&!choosingWeapon)return[];
      const weaponLevel=Number(state.weapons?.[evolution.weapon]||0),projectedWeaponLevel=choosingWeapon?Math.min(8,Math.max(1,weaponLevel+1)):weaponLevel,requiredItem=upgrades.find(item=>item.id===evolution.requires),hasCounterpart=choosingRequiredItem?weaponLevel>0:upCount(evolution.requires)>0;if(!hasCounterpart)return[];
      return[{evolution,weapon:WEAPON_INFO[evolution.weapon],weaponLevel:projectedWeaponLevel,requiredItem,ready:projectedWeaponLevel>=8}];
    });
  }
  function itemUnlockRequirementText(item){
    if(state.hardcore&&['regen','lifesteal','levelHeal','armor','thorns','desperation'].includes(item.id))return false;
    if(state.hero==='mimic'&&item.id==='multishot')return true;
    const rule=ITEM_UNLOCK_RULES[item.id];if(!rule)return '';
    const names=[...(rule.weapons||[]).map(id=>WEAPON_INFO[id]?.name||id),...(rule.items||[]).map(id=>upgrades.find(entry=>entry.id===id)?.name||id),...(rule.evolutions||[]).map(id=>evolutionUpgrades.find(entry=>entry.id===id)?.name||id)];
    return names.join(' или ');
  }
  const allRelics=()=>[...upgrades,...bossRelics,...evolutionUpgrades,...riftResonanceUpgrades];
  const relicInfo=id=>allRelics().find(item=>item.id===id);
  const evolutionIds=Object.fromEntries(evolutionUpgrades.map(u=>[u.weapon,u.id]));
  const hasEvolution=weapon=>Boolean(state.relics[evolutionIds[weapon]]);
  const equippedWeaponIds=()=>Object.entries(state.weapons||{}).filter(([,level])=>level>0).map(([id])=>id);
  const equippedItemIds=()=>upgrades.filter(item=>item.type!=='ОРУЖИЕ'&&upCount(item.id)>0).map(item=>item.id);
  function hasUpgradeSlot(item){
    if(item.type==='ОРУЖИЕ')return Boolean(state.weapons[item.id])||equippedWeaponIds().length<WEAPON_SLOT_LIMIT;
    if(!upgrades.includes(item)||item.type==='ЭВОЛЮЦИЯ')return true;
    return upCount(item.id)>0||equippedItemIds().length<ITEM_SLOT_LIMIT;
  }
  const choicePool=kind=>kind==='totem'?totemUpgrades:kind==='endless'?endlessTotems:kind==='boss'||kind==='chest'?chestRelics:upgrades;
  const findChoiceItem=(id,kind)=>(kind==='level'?[...upgrades,...evolutionUpgrades,...riftResonanceUpgrades]:choicePool(kind)).find(item=>item.id===id);
  const rarityStyle = {
    common:{color:'#a6b2c3',glow:'rgba(150,170,200,.12)',label:'ОБЫЧНОЕ'},
    rare:{color:'#38f3ff',glow:'rgba(56,243,255,.14)',label:'РЕДКОЕ'},
    epic:{color:'#a56cff',glow:'rgba(165,108,255,.16)',label:'ЭПИЧЕСКОЕ'},
    legendary:{color:'#ffbd3d',glow:'rgba(255,189,61,.18)',label:'АБСУРДНОЕ'},
    cursed:{color:'#ff3f68',glow:'rgba(255,63,104,.22)',label:'ПРОКЛЯТОЕ'},
    boss:{color:'#ff5ca8',glow:'rgba(255,55,150,.24)',label:'БОСС-РЕЛИКВИЯ'},
    evolved:{color:'#63ffb0',glow:'rgba(70,255,165,.24)',label:'ЭВОЛЮЦИЯ'},
    rift:{color:'#ff8df4',glow:'rgba(255,80,220,.25)',label:'ПОЗДНЕЕ УСИЛЕНИЕ'}
  };

  // ---------- Run and UI ----------

  // Apply the permanent part of the build once, when leaving the fire.
  // Keep the live stats object, run counters, cooldowns and totem difficulty.
  function equipConstellation(inBattle=false){
    const sk=state.skills,b=sk.build,s=state.stats,relics=state.relics;
    const base=defaultStats(state.hero,state.hardcore),fraction=s.hp/s.maxHp;
    const oldShield=s.shieldMax;
    if(state.hero==='guardian')base.shieldMax=2;
    for(const id of Object.keys(state.weapons))state.weapons[id]=b.weapons.includes(id)?b.ranks[id]:0;
    if(!state.weapons.katana)player.katanaStep=0;
    for(const u of upgrades)delete relics[u.id];
    for(const e of evolutionUpgrades){
      if(state.weapons[e.weapon]&&b.owned.includes(e.id))relics[e.id]=1;
      else delete relics[e.id];
    }
    // Replay the same item formulas in a fresh stat block, without re-triggering heals.
    try{
      state.stats=base;state.rebuildingGear=true;
      for(const u of upgrades){
        if(!b.items.includes(u.id))continue;
        for(let i=1;i<=b.ranks[u.id];i++){u.apply();relics[u.id]=i;}
      }
      for(const u of bossRelics)if(relics[u.id])u.apply();
    }finally{state.stats=s;state.rebuildingGear=false;}
    const bonuses=RiftCamp.bonuses(sk);
    for(const [key,value] of Object.entries(bonuses)){
      if(key==='power')base.damageMult+=base.baseDamage*value;
      else if(['maxHp','speed','fireRate','pickup','duration','projSize'].includes(key))base[key]*=1+value;
      else base[key]+=value;
    }
    const fields='damageMult fireRate speed maxHp armor pickup crit critMult projectiles pierce projSize projSpeed projectileDamage duration xpMult regen regenFraction echo critExplosion feedback blood levelPower execute thorns lifesteal killNova shieldMax dropLuck revives corpseFire desperation chainBonus bossSlayer crowdPower levelHeal burnPower inertiaFlywheel hunterAnchor thermoSiphon dischargeCap cryoCapillary emergencyTeleport pocketForge shardAccumulator blackPowder riftStabilizer gildedLure soulCollector reversedClock pursuitMark unstableDuplicator bloodContract cleanupProtocol';
    for(const key of fields.split(' '))s[key]=base[key];
    s.maxHp=state.hardcore?1:s.maxHp;
    s.hp=s.maxHp*fraction;
    s.shield=Math.min(s.shieldMax,s.shield+Math.max(0,s.shieldMax-oldShield));
    s.revives=Math.max(0,(relics.revive||0)-sk.spentLives)+(relics.bossPhoenix&&!sk.phoenixSpent?1:0);
    // Preserve accumulated bonuses in the pack without applying them there.
    if(s.blood){s.bloodBonus=sk.storedBlood??s.bloodBonus;delete sk.storedBlood;}
    else{sk.storedBlood??=s.bloodBonus;s.bloodBonus=0;}
    if(s.levelPower){s.levelPowerBonus=sk.storedPower??s.levelPowerBonus;delete sk.storedPower;}
    else{sk.storedPower??=s.levelPowerBonus;s.levelPowerBonus=0;}
    if(!s.soulCollector)s.soulCharges=0;
    if(!s.cleanupProtocol)s.cleanupStacks=0;
    if(!s.pocketForge)s.forgeWeapons=[];
    const events=state.balance?.events;
    if(events){
      events.push({type:inBattle?'skills':'camp',time:state.time,cycle:sk.cycle,earned:inBattle?0:sk.earned,points:b.points,owned:[...b.owned],weapons:[...b.weapons],items:[...b.items],ranks:{...b.ranks}});
      for(const id of b.owned){
        if(sk.nodes.get(id).kind==='evo'&&!events.some(e=>e.evolution&&e.id===id))
          events.push({type:'choice',time:state.time,level:s.level,kind:inBattle?'skills':'camp',id,rank:1,evolution:true});
      }
    }
  }

  function grantGearXp(sk,xp){
    if(xp<=0)return;
    const b=sk.build;
    for(const list of [b.weapons,b.items]){
      for(const id of list){
        const {u,kind}=sk.nodes.get(id);
        if(b.ranks[id]>=u.max)continue;
        let remaining=(sk.gearXp[id]||0)+xp;
        while(b.ranks[id]<u.max){
          const cost=RiftCamp.rankCost(b.ranks[id]);
          if(remaining+1e-8<cost)break;
          remaining=Math.max(0,remaining-cost);
          // Item formulas read the old rank from relics before incrementing it.
          u.apply();
          const rank=++b.ranks[id];
          if(kind==='item')state.relics[id]=rank;
          (sk.rankChanges??=new Set()).add(id);
          state.balance?.events.push({type:'choice',kind:'auto',time:state.time,level:state.stats.level,id,rank});
        }
        sk.gearXp[id]=b.ranks[id]<u.max?remaining:0;
      }
    }
  }
  function showGearRanks(sk){
    if(!sk.rankChanges?.size)return;
    const ids=[...sk.rankChanges];
    sk.rankChanges.clear();
    const labels=ids.slice(0,2).map(id=>sk.nodes.get(id).u.name+' · '+sk.build.ranks[id]);
    sk.lastRank={text:labels.join('  /  ')+(ids.length>2?'  +'+(ids.length-2):''),until:state.time+2.2};
    updateSlots();
  }
  function stopWalking(){keys={};resetFloatingStick();player.moving=false;}
  function showConstellation(resume,jump){
    RiftCamp.show(state,{
      icon:CODEX_HEROES[state.hero].icon,name:HEROES[state.hero].name,
      stop:stopWalking,go:leaveCamp,quit:returnMenu,codex:openCodex,resume,jump,
      chime:()=>audio.tone(620,.12,'triangle',.04)
    });
  }
  function openBattleSkills(jump){
    if(state.mode!=='playing'||!state.skills||isCoop()||state.needsCamp||state.restPending)return;
    state.mode='skills';
    $('#hud').classList.add('hidden');
    showConstellation(resumeBattle,jump);
  }
  function resumeBattle(){
    if(state.mode!=='skills')return;
    const changed=RiftCamp.hide(true);
    if(changed)equipConstellation(true);
    state.mode='playing';
    $('#hud').classList.remove('hidden');
    updateSlots();updateUI(true);
  }
  $('#battleSkills').addEventListener('click',()=>openBattleSkills());
  $('#weaponSlots').addEventListener('click',event=>{
    const id=event.target.closest('[data-evolution]')?.dataset.evolution;
    if(id)openBattleSkills(id);
  });
  function enterCamp(first=false){
    const sk=state.skills;
    if(!first)RiftCamp.award(sk,state.stats.level,state.endless,CHALLENGES[state.challenge]?.bossRush);
    audio.enterCamp(state.endless?null:sk.cycle,runTime());
    state.mode='camp';
    const camp={radius:5.6,since:ambientTime,ash:state.campAsh||[],from:{x:player.x,z:player.z}};
    state.campAsh=null;
    abyss.rest();
    placeOnOpenFloor(camp,player.x,player.z-2.15,.42,2);
    if(dist2(player,camp)>16){camp.x=player.x;camp.z=player.z;}
    state.camp=camp;
    $('#hud').classList.add('hidden');
    showConstellation();
  }
  function leaveCamp(){
    if(state.mode!=='camp'||RiftCamp.editing())return;
    const origin=state.camp,sk=state.skills;
    RiftCamp.hide(true);
    equipConstellation();
    const encounter=nextEncounterTime();
    RiftCamp.beginCycle(sk,runTime(),state.endless||encounter<runDuration()?encounter:Infinity);
    state.mode='playing';state.camp=null;
    state.invuln=Math.max(state.invuln,1.15);
    state.embers={x:origin.x,z:origin.z,radius:origin.radius,at:state.time,from:campView(origin)};
    if(sk.cycle===1){
      // Reveal the first world without consuming a second entry in the deck.
      Object.assign(state.reality,{previous:state.reality.current,origin,changedAt:state.time});
      for(let i=0;i<9;i++){
        const e=spawnEnemy(i%4===0?'runner':'grunt'),a=i/9*TAU,d=10+(i%3)*2;
        placeEnemy(e,player.x+Math.cos(a)*d,player.z+Math.sin(a)*d);
      }
    }else nextReality(origin);
    $('#hud').classList.remove('hidden');
    updateSlots();updateUI(true);audio.tone(110,.7,'triangle',.06);
  }
  function walkAtCamp(dt){
    if(RiftCamp.editing()||!codexModal.classList.contains('hidden')||!devConsole.classList.contains('hidden'))return;
    const {x,z}=currentInput();
    player.moving=!!(x||z);
    if(!player.moving)return;
    player.dir=player.moveDir=Math.atan2(z,x);
    moveWithObstacles(player,x*6*dt,z*6*dt,.52);
    ensureMapObstacles(player.x,player.z);
    if(dist2(player,state.camp)>=state.camp.radius**2)leaveCamp();
  }
  function finishEncounter(){
    state.needsCamp=false;
    state.campAsh=enemies.filter(e=>!e.dead&&dist2(e,player)<18**2).slice(0,120).map(e=>[e.x,e.z]);
    clearBattlefield();
    state.restPending=state.endless||runTime()<runDuration()||state.bossIndex<scheduledBossTimes().length||state.milestoneIndex<guardianTimes.length;
  }
  function clearBattlefield(){
    const xp=gems.reduce((sum,g)=>sum+g.value,0);
    if(xp)gainXP(xp);
    enemies=[];activeStandards=[];projectiles=[];enemyProjectiles=[];gems=[];particles=[];
    beams=[];zones=[];heroUnits=[];consumables=[];enemySpatialDirty=true;
    state.hordeRemaining=state.hordeDuration=state.hordeSpawnBudget=state.hordeSpawnRate=0;
    state.spawnClock=0;shake=0;clearCombatTexts();clearLocalTarget(false);
    state.reality.arrivals=[];state.reality.ritual=null;
    stopWalking();
  }

  const FINAL_NAME='ПОЖИРАТЕЛЬ РЕАЛЬНОСТЕЙ';
  const finalPhases=['Наследие Бездны','Раскол мира','Тень героя','Последний огонь'];
  function confineToArena(entity,radius){
    const distance=Math.hypot(entity.x,entity.z),limit=state.finale.radius-radius;
    if(distance<=limit)return true;
    entity.x*=limit/distance;entity.z*=limit/distance;
    return false;
  }
  function enterFinalArena(f){
    f.arena=true;f.returnX=player.x;f.returnZ=player.z;
    clearBattlefield();
    worldTotems=[];state.embers=null;state.campAsh=null;
    generateMapObstacles();
    abyss.reset();
    Object.assign(player,{x:0,z:8,dir:-Math.PI/2,moveDir:-Math.PI/2,stationaryTime:0});
    $('#arenaZoneName').textContent='Последний круг';
    $('#arenaSymbol').textContent='◉';
    $('#arenaIndex').textContent='ФИНАЛ';
    $('#arenaZoneTrail').textContent='◇ ── ◆ ── ◇';
    $('#bossReality').textContent='> ПОСЛЕДНИЙ КРУГ';
    $('#pauseReality').textContent='◉  Последний круг / '+state.seedCode;
    $('#runRoute').textContent=state.reality.trail.map(entry=>entry.name).concat('Последний круг').join('  ›  ');
    document.body.style.setProperty('--signal','#ff8568');
  }
  function spawnDevourer(f){
    const boss=configureBoss(spawnEnemy('titan',true),'breaker');
    const encounter={id:(state.encounterIndex||0)+1,total:1,remaining:1};
    state.encounterIndex=encounter.id;
    Object.assign(boss,{bossKind:'devourer',bossName:FINAL_NAME,stage:0,encounter,
      x:0,z:f.spawnZ,bossSpecialClock:4,bossDashClock:9,bossAttack:6,
      bossPhaseInvuln:.8,bossHealthMultiplier:1,hp:boss.bossBudget,maxHp:boss.bossBudget});
    f.born=state.time;
    state.overtime=true;
    state.balance?.events.push({type:'boss_spawn',encounter:encounter.id,time:state.time,nid:boss.nid,
      kind:boss.bossKind,name:FINAL_NAME,copy:1,maxHp:Math.round(boss.maxHp),budget:Math.round(boss.bossBudget),healthMultiplier:1});
    burst(0,f.spawnZ,COLORS.amber,42,2);
    shake=reducedMotion.matches?0:1.55;
    audio.arrive('devourer',state.time);
    updateUI(true);
  }
  function updateFinale(){
    if(state.endless||state.overtime)return false;
    const left=runDuration()-runTime();
    if(left>15||state.bossIndex<scheduledBossTimes().length||state.milestoneIndex<guardianTimes.length||encounterBusy())return false;
    if(!state.finale){
      state.finale={radius:18,spawnZ:-4,stage:0,arena:false,name:FINAL_NAME,size:ENEMY_TYPES.titan.size*2.45};
      state.reality.ritual=null;
    }
    const f=state.finale;
    f.left=left;
    if(left>5)return false;
    if(!f.arena)enterFinalArena(f);
    if(left>0){updateUI(false);return true;}
    spawnDevourer(f);
    return false;
  }

  function startGame() {
    audio.reset();
    RiftCamp.hide();
    if(!HEROES[selectedHero])selectedHero="vanguard";
    if(isCoop())closeCoop();
    resetFloatingStick();
    audio.init();
    state=makeRun();player={x:0,z:0,y:0};enemies=[];activeStandards=[];projectiles=[];enemyProjectiles=[];gems=[];particles=[];beams=[];zones=[];consumables=[];worldTotems=[];heroUnits=[];clearCombatTexts();generateMapObstacles();
    pendingLevels=0;pendingChests=0;shake=0;uiTick=uiSlowTick=0;nextNetId=1;remotePlayer=null;applyHeroLoadout();applyChallengeLoadout();coopActors=[captureLocalActor('p1','Игрок 1')];abyss.reset();bloodEvents.length=0;
    startRealities();
    $('#menu').classList.remove('active');
    $('#hud').classList.remove('hidden');
    $('#endScreen').classList.add('hidden');$('#pauseScreen').classList.add('hidden');$('#choiceScreen').classList.add('hidden');$('#buildInspector').classList.add('hidden');
    state.runClock=0;
    state.skills=RiftCamp.create(state,upgrades,evolutionUpgrades,WEAPON_SLOT_LIMIT,ITEM_SLOT_LIMIT);
    enterCamp(true);
  }
  function returnMenu() {
    audio.reset();
    RiftCamp.hide();
    if(isCoop())closeCoop();
    resetFloatingStick();
    document.body.style.removeProperty('--signal');
    delete document.body.dataset.arenaTheme;delete canvas.dataset.arenaTheme;delete canvas.dataset.arenaThemeName;
    state={mode:'menu'};landscape=null;abyss.reset();bloodEvents.length=0;enemies=[];activeStandards=[];projectiles=[];enemyProjectiles=[];gems=[];particles=[];beams=[];zones=[];consumables=[];worldTotems=[];heroUnits=[];clearCombatTexts();obstacles=[];obstacleGrid=new Map();generatedObstacleCells=new Set();obstacleGenerationX=Infinity;obstacleGenerationZ=Infinity;mazeFlowField=new Map();mazeFlowKey='';canvas.dataset.mazePathCells='0';
    coopActors=[];remotePlayer=null;$('#coopChoicePanel').classList.add('hidden');$('#coopPeerHud').classList.add('hidden');
    document.body.classList.remove('target-lock-active');$('#targetLockHud').classList.add('hidden');canvas.dataset.targetMode='auto';canvas.dataset.targetNid='';$('#buildInspector').classList.add('hidden');
    $('#hud').classList.add('hidden');$$('.overlay').forEach(e=>e.classList.add('hidden'));$('#menu').classList.add('active');
    showMenuPage('home','back');loadBest();
  }
  function readEndlessRecords(){try{const value=JSON.parse(localStorage.getItem('riftEndlessRecords')||'[]');return Array.isArray(value)?value:[];}catch(_error){return[];}}
  function saveEndlessRecord(stats){if(!state.endless||state.endlessRecorded)return;state.endlessRecorded=true;const records=readEndlessRecords();records.push({time:Math.floor(runTime()-(state.endlessStartedAt||runDuration())+runDuration()),kills:stats.kills||0,level:stats.level||1,hero:state.hero||selectedHero,runPace:state.runPace||'standard',challenge:state.challenge||'classic',seedCode:state.seedCode||'',date:new Date().toISOString().slice(0,10)});records.sort((a,b)=>b.time-a.time||b.kills-a.kills);try{localStorage.setItem('riftEndlessRecords',JSON.stringify(records.slice(0,10)));}catch(_error){}}
  function renderEndlessRecords(){const records=readEndlessRecords().slice(0,5);$('#endlessRecords').innerHTML=records.length?records.map((record,index)=>`<div><b>${index+1}</b><span>${formatTime(record.time)}</span><small>${record.runPace==='rush'?'УСКОРЕННЫЙ · ':''}${String(record.hero||'hero').toUpperCase()} · ${record.seedCode?`SEED ${record.seedCode} · `:''}ур. ${record.level} · ${Number(record.kills||0).toLocaleString('ru-RU')} убийств</small></div>`).join(''):`<p>Переживи ${Math.round(runDuration()/60)} минут и войди в Бесконечный Разлом.</p>`;}
  function average(values){const clean=values.filter(Number.isFinite);return clean.length?clean.reduce((sum,value)=>sum+value,0)/clean.length:0;}
  function balanceReportData(stats=state.stats){
    const samples=[...(state.balance?.samples||[])],events=[...(state.balance?.events||[])],last=samples.at(-1)||{},peakDps=samples.reduce((best,sample)=>sample.dps>(best.dps||0)?sample:best,{}),peakEnemies=samples.reduce((best,sample)=>sample.enemyCount>(best.enemyCount||0)?sample:best,{}),bossKills=events.filter(event=>event.type==='boss_kill'||event.type==='miniboss_kill'),lateSamples=samples.slice(Math.floor(samples.length*.5)),dominance=samples.find((sample,index)=>index>=2&&samples.slice(index-2,index+1).every(point=>point.killRatio>=.85&&point.nearRatio<=.08)),finalExpected=Number(last.expectedLevel??expectedPlayerLevel()),levelDelta=Number(((stats.level||1)-finalExpected).toFixed(1)),avgKillRatio=lateSamples.reduce((sum,p)=>sum+p.intervalKills,0)/Math.max(1,lateSamples.reduce((sum,p)=>sum+p.spawned,0)),avgNearRatio=average(lateSamples.map(sample=>sample.nearRatio)),stationaryShare=Number((last.stationaryShare??state.balance?.stationaryTime/Math.max(.1,state.balance?.activeTime||1)??0).toFixed(3)),avgIncoming=average(samples.map(sample=>sample.incomingDps)),minFps=samples.length?Math.min(...samples.map(sample=>sample.fps||999)):0,avgBossTtk=average(bossKills.map(event=>event.ttk));
    const firstEvolution=events.find(event=>event.evolution);
    const findings=[
      {label:'УРОВЕНЬ К ФИНАЛУ',value:`${stats.level} / ${Math.round(finalExpected)}`,detail:`отклонение ${levelDelta>=0?'+':''}${levelDelta}`},
      {label:'ПИК DPS',value:shortNumber(peakDps.dps||stats.bestDps||0),detail:peakDps.time==null?'нет данных':formatTime(peakDps.time)},
      {label:'ПИК ВРАГОВ',value:String(peakEnemies.enemyCount||0),detail:peakEnemies.time==null?'нет данных':formatTime(peakEnemies.time)},
      {label:'УБИЙСТВА / СПАВН',value:`${Math.round(avgKillRatio*100)}%`,detail:'среднее во второй половине'},
      {label:'ВРАГИ В 8 М',value:`${Math.round(avgNearRatio*100)}%`,detail:'доля добравшихся близко'},
      {label:'БЕЗ ДВИЖЕНИЯ',value:`${Math.round(stationaryShare*100)}%`,detail:dominance?`доминирование с ${formatTime(dominance.time)}`:'явной точки доминирования нет'},
      {label:'ВХОДЯЩИЙ УРОН',value:`${avgIncoming.toFixed(1)}/с`,detail:`получено ${Math.round(stats.damageTaken||0).toLocaleString('ru-RU')}`},
      {label:'ПЕРВАЯ ЭВОЛЮЦИЯ',value:firstEvolution?formatTime(firstEvolution.time):state.challenge==='ascended'?'00:00':'—',detail:firstEvolution?evolutionUpgrades.find(u=>u.id===firstEvolution.id)?.name||firstEvolution.id:'за забег'},
      {label:'ЛЕЧЕНИЕ',value:`${Math.round(stats.healingDone||0)} HP`,detail:'все источники'},
      {label:'ВАМПИРИЗМ',value:`${Math.round(stats.lifestealHealing||0)} HP`,detail:'фактическое лечение с учётом предела'},
      {label:'СРЕДНИЙ БОЙ',value:bossKills.length?`${avgBossTtk.toFixed(1)} с`:'—',detail:'боссы и стражи'},
      {label:'БОССЫ',value:String(bossKills.length),detail:bossKills.length?`средний TTK ${avgBossTtk.toFixed(1)} с`:'убийств нет'}
    ];
    return{schema:'rift-balance-report',version:BALANCE_REPORT_VERSION,generatedAt:new Date().toISOString(),run:{seed:state.seedCode,hero:state.hero,heroName:HEROES[state.hero]?.name||state.hero,pace:state.runPace,duration:Number(state.time.toFixed(2)),won:Boolean(state.runWon),endless:Boolean(state.endless),challenge:state.challenge,challengeName:state.challengeName,map:state.map,hardcore:Boolean(state.hardcore),custom:Boolean(state.custom),graphics:state.graphics},difficulty:{...state.difficulty},summary:{level:stats.level,expectedLevel:Number(finalExpected.toFixed(2)),levelDelta,kills:stats.kills,damageDone:Math.round(stats.damageDone||0),damageTaken:Math.round(stats.damageTaken||0),healingDone:Math.round(stats.healingDone||0),lifestealHealing:Math.round(stats.lifestealHealing||0),damageBlocked:Math.round(stats.damageBlocked||0),bestDps:Math.round(stats.bestDps||0),criticalHits:stats.criticalHits||0,peakDps:Math.round(peakDps.dps||0),peakDpsTime:peakDps.time??0,peakEnemies:peakEnemies.enemyCount||0,peakEnemiesTime:peakEnemies.time??0,averageLateKillRatio:Number(avgKillRatio.toFixed(3)),averageLateNearRatio:Number(avgNearRatio.toFixed(3)),stationaryShare,dominanceTime:dominance?.time??null,averageIncomingDps:Number(avgIncoming.toFixed(3)),minimumSampledFps:Number(minFps.toFixed(1)),bossKills:bossKills.length,averageBossTtk:Number(avgBossTtk.toFixed(2))},build:{weapons:Object.entries(state.weapons).filter(([,level])=>level>0).map(([id,level])=>({id,name:WEAPON_INFO[id]?.name||id,level,evolution:evolutionUpgrades.find(item=>item.weapon===id&&state.relics[item.id])?.name||null})),items:Object.entries(state.relics).filter(([id,value])=>value&&upgrades.some(item=>item.id===id&&item.type!=='ОРУЖИЕ')).map(([id,rank])=>({id,name:relicInfo(id)?.name||id,rank})),bossRelics:Object.entries(state.relics).filter(([id,value])=>value&&bossRelics.some(item=>item.id===id)).map(([id,rank])=>({id,name:relicInfo(id)?.name||id,rank})),evolutions:evolutionUpgrades.filter(item=>state.relics[item.id]).map(item=>({id:item.id,name:item.name,weapon:item.weapon})),totems:Object.entries(state.totems).filter(([,rank])=>rank>0).map(([id,rank])=>({id,rank}))},damageBySource:{...(stats.damageBySource||{})},killsBySource:{...(stats.killsBySource||{})},findings,samples,events};
  }
  function reportLine(ctx,points,x,y,width,height,maxValue,color,valueOf){if(points.length<2||maxValue<=0)return;const firstTime=points[0].time||0,lastTime=points.at(-1).time||firstTime+1,timeSpan=Math.max(.001,lastTime-firstTime);ctx.beginPath();for(let index=0;index<points.length;index++){const point=points[index],px=x+clamp(((point.time||0)-firstTime)/timeSpan,0,1)*width,py=y+height-clamp(valueOf(point)/maxValue,0,1)*height;if(index===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);}ctx.strokeStyle=color;ctx.lineWidth=3;ctx.shadowColor=color;ctx.shadowBlur=8;ctx.stroke();ctx.shadowBlur=0;}
  function reportChart(ctx,samples,rect,title,series){
    const {x,y,w,h}=rect;ctx.fillStyle='rgba(255,255,255,.025)';ctx.fillRect(x,y,w,h);ctx.strokeStyle='rgba(255,255,255,.08)';ctx.strokeRect(x+.5,y+.5,w-1,h-1);ctx.font='700 15px Arial';ctx.fillStyle='#aeb9cb';ctx.fillText(title,x+14,y+23);const plot={x:x+14,y:y+34,w:w-28,h:h-54};for(let grid=0;grid<=4;grid++){const gy=plot.y+plot.h*grid/4;ctx.strokeStyle='rgba(255,255,255,.045)';ctx.beginPath();ctx.moveTo(plot.x,gy);ctx.lineTo(plot.x+plot.w,gy);ctx.stroke();}
    const maxValue=Math.max(1,...samples.flatMap(sample=>series.map(item=>item.value(sample))));for(const item of series)reportLine(ctx,samples,plot.x,plot.y,plot.w,plot.h,maxValue,item.color,item.value);let legendX=x+w-14;ctx.font='12px Arial';for(let index=series.length-1;index>=0;index--){const item=series[index],label=`● ${item.label}`;const size=ctx.measureText(label).width;legendX-=size;ctx.fillStyle=item.color;ctx.fillText(label,legendX,y+22);legendX-=16;}ctx.fillStyle='#5f6b7e';ctx.font='11px Consolas';ctx.fillText('00:00',plot.x,y+h-7);ctx.textAlign='right';ctx.fillText(formatTime(samples.at(-1)?.time||0),plot.x+plot.w,y+h-7);ctx.textAlign='left';
  }
  function drawBalanceReport(report){
    const canvas=$('#balanceReportCanvas'),ctx=canvas.getContext('2d'),samples=report.samples.length?report.samples:[{time:0,level:report.summary.level,expectedLevel:report.summary.expectedLevel,dps:0,killsPerSecond:0,spawnRate:0,adaptiveHealth:1,nearRatio:0}];ctx.clearRect(0,0,canvas.width,canvas.height);const gradient=ctx.createLinearGradient(0,0,canvas.width,canvas.height);gradient.addColorStop(0,'#09131f');gradient.addColorStop(.55,'#070a12');gradient.addColorStop(1,'#100817');ctx.fillStyle=gradient;ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#38f3ff';ctx.font='900 18px Arial';ctx.fillText('ЛАБОРАТОРИЯ БАЛАНСА // RIFT REPORT',30,34);ctx.fillStyle='#f4f7ff';ctx.font='900 32px Arial';ctx.fillText(`${report.run.heroName} · ${report.run.pace==='rush'?'УСКОРЕННЫЙ':'ОБЫЧНЫЙ'} РЕЖИМ`,30,70);ctx.fillStyle='#738096';ctx.font='14px Consolas';ctx.fillText(`SEED ${report.run.seed} · ${formatTime(report.run.duration)} · УРОВЕНЬ ${report.summary.level} · ${report.summary.kills.toLocaleString('ru-RU')} УБИЙСТВ`,30,96);
    const chips=[['ПИК DPS',shortNumber(report.summary.peakDps)],['ПИК ВРАГОВ',String(report.summary.peakEnemies)],['БЕЗ ДВИЖЕНИЯ',`${Math.round(report.summary.stationaryShare*100)}%`],['БОССЫ',`${report.summary.bossKills} · ${report.summary.averageBossTtk.toFixed(1)}с`]];chips.forEach(([label,value],index)=>{const x=30+index*286;ctx.fillStyle='rgba(255,255,255,.035)';ctx.fillRect(x,115,268,58);ctx.fillStyle='#657188';ctx.font='11px Arial';ctx.fillText(label,x+12,136);ctx.fillStyle=index===0?'#38f3ff':index===1?'#ff687f':'#ffbd3d';ctx.font='900 19px Arial';ctx.fillText(value,x+12,161);});
    reportChart(ctx,samples,{x:30,y:192,w:1140,h:135},'УРОВЕНЬ: ФАКТИЧЕСКИЙ И ОЖИДАЕМЫЙ',[{label:'ФАКТ',color:'#38f3ff',value:sample=>sample.level||0},{label:'ОЖИДАНИЕ',color:'#a56cff',value:sample=>sample.expectedLevel||0}]);
    reportChart(ctx,samples,{x:30,y:340,w:1140,h:135},'DPS · ЛОГАРИФМИЧЕСКАЯ ШКАЛА',[{label:'DPS',color:'#38f3ff',value:sample=>Math.log10(1+(sample.dps||0))},{label:'ВХОДЯЩИЙ УРОН',color:'#ff5f78',value:sample=>Math.log10(1+(sample.incomingDps||0))},{label:'ЛЕЧЕНИЕ',color:'#63ffb0',value:sample=>Math.log10(1+(sample.healingPerSecond||0))},{label:'ВАМПИРИЗМ',color:'#ce91ff',value:sample=>Math.log10(1+(sample.lifestealPerSecond||0))}]);
    reportChart(ctx,samples,{x:30,y:488,w:1140,h:135},'ПОТОК: УБИЙСТВА И СПАВН В СЕКУНДУ',[{label:'УБИЙСТВА/С',color:'#63ffb0',value:sample=>sample.killsPerSecond||0},{label:'СПАВН/С',color:'#ffbd3d',value:sample=>sample.spawnRate||0}]);
    reportChart(ctx,samples,{x:30,y:636,w:1140,h:135},'ДАВЛЕНИЕ: АДАПТИВНОЕ HP И ВРАГИ РЯДОМ',[{label:'АДАПТАЦИЯ HP',color:'#a56cff',value:sample=>(sample.adaptiveHealth||1)*100},{label:'ВРАГИ В 8 М',color:'#ff687f',value:sample=>(sample.nearRatio||0)*100}]);canvas.dataset.samples=String(report.samples.length);canvas.dataset.schema=report.schema;
  }
  function renderBalanceLab(stats){if(!TELEMETRY_ENABLED||!state.balance)return;const report=balanceReportData(stats);state.balance.report=report;drawBalanceReport(report);$('#balanceFindings').innerHTML=report.findings.map(item=>`<div class="balance-finding" title="${item.detail}"><span>${item.label}</span><b>${item.value}</b></div>`).join('');}
  function balanceFilename(extension){return`rift-balance-${String(state.seedCode||'run').toLowerCase()}-${Math.floor(state.time)}s.${extension}`;}
  function downloadBlob(blob,filename){const url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download=filename;document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function downloadBalanceJson(){if(!TELEMETRY_ENABLED)return;const report=state.balance?.report||balanceReportData();downloadBlob(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),balanceFilename('json'));}
  function downloadBalancePng(){if(!TELEMETRY_ENABLED)return;const canvas=$('#balanceReportCanvas');canvas.toBlob(blob=>{if(blob)downloadBlob(blob,balanceFilename('png'));},'image/png');}
  function renderRunDetails(stats){const detailStats=$('.end-detail-stats'),balanceLab=$('#balanceLab');$('#endDpsStat').classList.toggle('hidden',!TELEMETRY_ENABLED);detailStats.classList.toggle('telemetry-disabled',!TELEMETRY_ENABLED);balanceLab.classList.toggle('hidden',!TELEMETRY_ENABLED);if(TELEMETRY_ENABLED){stats.bestDps=Math.max(stats.bestDps||0,stats.dpsWindow||0);$('#endBestDps').textContent=Math.floor(stats.bestDps).toLocaleString('ru-RU');}$('#endCrits').textContent=Number(stats.criticalHits||0).toLocaleString('ru-RU');$('#endHealing').textContent=Math.floor(stats.healingDone||0).toLocaleString('ru-RU');$('#endBlocked').textContent=Math.floor(stats.damageBlocked||0).toLocaleString('ru-RU');const rows=Object.entries(stats.damageBySource||{}).filter(([,damage])=>damage>0).sort((a,b)=>b[1]-a[1]).slice(0,24),total=Math.max(1,rows.reduce((sum,[,damage])=>sum+damage,0));$('#damageBreakdown').innerHTML=rows.length?rows.map(([source,damage])=>`<div><span>${DAMAGE_SOURCE_NAMES[source]||source}</span><b>${Math.floor(damage).toLocaleString('ru-RU')}</b><i style="--share:${Math.max(.02,damage/total)}"></i><small>${Number(stats.killsBySource?.[source]||0).toLocaleString('ru-RU')} убийств</small></div>`).join(''):'<p>Урон ещё не был нанесён.</p>';renderEndlessRecords();if(TELEMETRY_ENABLED)renderBalanceLab(stats);}
  function endGame(win=false,fromNetwork=false) {
    if(state.mode==='end')return;
    if(state.mode==='camp'||state.mode==='skills'){RiftCamp.hide();state.camp=null;}
    resetFloatingStick();
    if(state.balance?.sampleElapsed>0){state.balance.sampleClock=0;updateBalanceTelemetry(0);}
    state.mode='end';state.runWon=win;document.body.classList.remove('target-lock-active');$('#targetLockHud').classList.add('hidden');canvas.dataset.targetMode='auto';canvas.dataset.targetNid='';$('#buildInspector').classList.add('hidden');
    $('#coopChoicePanel').classList.add('hidden');$('#coopChoicePanel').classList.remove('waiting');$('#choiceScreen').classList.add('hidden');
    if(coopNet.mode==='host'&&!fromNetwork){const packet={type:'game-over',win,time:state.time,runPace:state.runPace,runDuration:runDuration(),timelineScale:runTimelineScale(),xpPace:state.xpPace};sendCoop(packet);setTimeout(()=>sendCoop(packet),180);setTimeout(()=>sendCoop(packet),650);}
    const displayActor=coopActors.find(actor=>actor.local)||coopActors[0],displayStats=displayActor?.stats||state.stats,displayWeapons=displayActor?.weapons||state.weapons,displayRelics=displayActor?.relics||state.relics;
    if(state.endless)saveEndlessRecord(displayStats);
    const bestKey=state.runPace==='rush'?'riftBestRush':'riftBest',best=Math.max(Number(localStorage.getItem(bestKey)||0),runTime());localStorage.setItem(bestKey,best);
    $('#endKicker').textContent=state.endless?'БЕСКОНЕЧНЫЙ РАЗЛОМ':win?`${Math.round(runDuration()/60)} МИНУТ ВЫЖИВАНИЯ`:'ЗАБЕГ ОКОНЧЕН';
    $('#endTitle').textContent=state.endless?(win?'РАЗЛОМ ПОДЧИНИЛСЯ':'БЕСКОНЕЧНОСТЬ ОКАЗАЛАСЬ СИЛЬНЕЕ'):win?'ТЫ СЛОМАЛ БЕЗДНУ':'БЕЗДНА ПОГЛОТИЛА ТЕБЯ';
    const resultText=state.endless?`Ты продержался в Разломе ещё ${formatTime(Math.max(0,runTime()-(state.endlessStartedAt||runDuration())))}.`:win&&displayRelics[devourerRelic.id]?`«${devourerRelic.name}» · ${devourerRelic.desc()}`:win?'Баланс уничтожен. Теперь можно войти туда, где баланса не существует.':'Но следующий билд будет ещё безумнее.';$('#endSubtitle').textContent=`${resultText} ${state.challengeName||''} · SEED ${state.seedCode||'—'}`;
    $('#endTime').textContent=formatTime(runTime());$('#endKills').textContent=displayStats.kills.toLocaleString('ru-RU');
    $('#endLevel').textContent=displayStats.level;$('#endDamage').textContent=Math.floor(displayStats.damageDone).toLocaleString('ru-RU');
    renderRunDetails(displayStats);$('#buildSummary').innerHTML=Object.entries(displayWeapons).filter(([,v])=>v).map(([id,v])=>{const evolution=evolutionUpgrades.find(item=>item.weapon===id&&displayRelics[item.id]);return slotHTML(evolution?.icon||WEAPON_INFO[id].icon,evolution?'EVO':v,`weapon${evolution?' evolved':''}`)}).join('')+
      Object.entries(displayRelics).filter(([,v])=>v).slice(-10).map(([id,v])=>slotHTML(relicInfo(id)?.icon||'◆',v,'relic')).join('');
    const canContinue=win&&!state.endless&&runTime()>=runDuration();$('#continueEndlessBtn').classList.toggle('hidden',!canContinue);$('#continueEndlessBtn').disabled=coopNet.mode==='guest';$('#continueEndlessBtn').textContent=coopNet.mode==='guest'?'ХОСТ РЕШАЕТ, ПРОДОЛЖАТЬ ЛИ':'ВОЙТИ В БЕСКОНЕЧНЫЙ РАЗЛОМ';
    $('#endScreen').classList.remove('hidden');audio.tone(win?660:90,.7,win?'square':'sawtooth',.055);
  }
  function enterEndless(fromNetwork=false){
    if(state.finale){
      const {returnX,returnZ,arena}=state.finale;
      state.finale=null;
      if(arena){
        if(state.mode!=='end')clearBattlefield();
        const world=state.reality.current;
        document.body.style.setProperty('--signal',world.accent);
        $('#arenaZoneName').textContent=world.name;
        $('#arenaSymbol').textContent=world.sigil;
        $('#pauseReality').textContent=world.sigil+'  '+world.name+' / '+state.seedCode;
        generateMapObstacles();
        ensureMapObstacles(returnX,returnZ,true);
        placeOnOpenFloor(player,returnX,returnZ,.52);
        abyss.reset();
      }
    }
    if(state.endless)return;state.endless=true;state.overtime=false;state.spawnClock=0;state.endlessStartedAt=runTime();state.nextHorde=runTime()+pacedDelay(105);state.endlessNextBoss=runTime()+pacedDelay(45);state.endlessNextTotem=runTime()+pacedDelay(2);state.runWon=false;state.mode=coopNet.mode==='guest'?'remote':'playing';$('#endScreen').classList.add('hidden');$('#continueEndlessBtn').classList.add('hidden');
    if(coopNet.mode!=='guest'){if(coopNet.mode==='host'&&!fromNetwork){sendCoop({type:'event',event:'continue-endless',time:state.time});sendRunState();sendSnapshot(true);}}
    if(state.skills){enterCamp();return;}
    toast('<b>БЕСКОНЕЧНЫЙ РАЗЛОМ</b> · угроза ускоряется без ограничений','#63ffb0');audio.tone(52,.9,'sawtooth',.075);updateUI(true);
  }
  function updateEndless(){
    if(!state.endless)return;if(runTime()>=state.endlessNextBoss&&!encounterBusy()){spawnBoss();state.endlessNextBoss+=pacedDelay(180);}
    if(runTime()>=state.endlessNextTotem){if(isCoopHost()){for(const actor of liveActors()){actor.pendingEndless=(actor.pendingEndless||0)+1;if(!actor.choice)withActor(actor,()=>openCompactChoice('endless'));}}else if(!isCoop()&&state.mode==='playing')openChoice('endless');state.endlessNextTotem+=pacedDelay(240);}
  }
  function pauseToggle() {
    if(isCoop()){toast('<b>КООПЕРАТИВ</b> · общая пауза отключена, забег продолжается','#38f3ff');return;}
    if(state.mode==='playing'){resetFloatingStick();state.mode='paused';$('#pauseScreen').classList.remove('hidden');}
    else if(state.mode==='paused'){state.mode='playing';$('#pauseScreen').classList.add('hidden');audio.init();}
  }
  function loadBest(){const rush=selectedRunPace==='rush',key=rush?'riftBestRush':'riftBest';$('#bestTime').textContent=`Рекорд${rush?' 10 мин':''}: ${formatTime(Number(localStorage.getItem(key)||0))}`;}
  function slotHTML(icon,lvl,kind,name='',id='',available=null){
    const meter=state.skills?.build.ranks[id]?`<i class="gear-track" data-gear-xp="${id}"></i>`:'';
    const contents=`<span class="icon">${icon}</span><span class="lvl">${lvl}</span>${meter}`;
    if(available){
      const label=`${name} → ${available.name} · ${available.cost} ✧`;
      return `<button type="button" class="slot weapon evo-ready" data-evolution="${available.id}" aria-label="Открыть эволюцию ${label}" title="${label}">${contents}</button>`;
    }
    return `<div class="slot ${kind}">${contents}${name?`<span class="tip">${name} · ур. ${lvl}</span>`:''}</div>`;
  }
  function evolutionAlerts(){
    const sk=state.skills;
    if(!sk)return [];
    const available=RiftCamp.availableEvolutions(sk);
    if(state.mode==='playing'&&!state.needsCamp&&!state.restPending){
      const fresh=available.filter(n=>!sk.announcedEvolutions?.has(n.id));
      sk.announcedEvolutions=new Set(available.map(n=>n.id));
      if(fresh.length){
        const lines=fresh.map(n=>`${WEAPON_INFO[n.u.weapon].name} → ${n.name} · ${n.cost} ✧`);
        toast(`<b>✦ ЭВОЛЮЦИЯ ДОСТУПНА</b><br>${lines.join('<br>')}<br>[E] Открыть древо`,'#ffd479');
      }
    }
    return available;
  }
  function updateWeaponXp(){
    if(!state.skills)return;
    for(const meter of $$('#weaponSlots [data-gear-xp]')){
      const {percent}=RiftCamp.progress(state.skills,meter.dataset.gearXp);
      meter.style.setProperty('--xp',percent+'%');
    }
  }
  function emptySlotHTML(kind,name){return `<div class="slot ${kind} empty"><span class="icon">·</span><span class="tip">${name}</span></div>`;}
  function updateSlots() {
    if(!state.weapons)return;
    const weaponLimit=WEAPON_SLOT_LIMIT,weapons=Object.entries(state.weapons).filter(([,v])=>v).slice(0,weaponLimit),items=equippedItemIds().slice(0,ITEM_SLOT_LIMIT).map(id=>[id,upCount(id)]);
    const available=evolutionAlerts();
    $('#weaponSlots').innerHTML=weapons.map(([id,v])=>{
      const evolution=evolutionUpgrades.find(item=>item.weapon===id&&state.relics[item.id]);
      return slotHTML(evolution?.icon||WEAPON_INFO[id].icon,evolution?'EVO':v,`weapon${evolution?' evolved':''}`,
        evolution?.name||WEAPON_INFO[id].name,id,!evolution&&available.find(n=>n.u.weapon===id));
    }).join('')+Array.from({length:weaponLimit-weapons.length},()=>emptySlotHTML('weapon','Свободный слот оружия')).join('');
    updateWeaponXp();
    $('#itemSlots').innerHTML=items.map(([id,v])=>{const item=relicInfo(id);return slotHTML(item.icon,v,'item',item.name)}).join('')+Array.from({length:ITEM_SLOT_LIMIT-items.length},()=>emptySlotHTML('item','Свободный слот предмета')).join('');
    $('#relicSlots').innerHTML=Object.entries(state.relics).filter(([id,v])=>{const item=relicInfo(id);return v&&item&&item.type==='РЕЛИКВИЯ БОССА'}).slice(-7).map(([id,v])=>{const item=relicInfo(id);return slotHTML(item.icon,v,'relic',item.name)}).join('');
    const activeTotems=Object.entries(state.totems).filter(([,v])=>v);
    $('#totemSlots').innerHTML=activeTotems.slice(-8).map(([id,v])=>{const t=[...totemUpgrades,...endlessTotems].find(x=>x.id===id);return t?`<span class="totem-pip" title="${t.name} ×${v}">${t.icon}</span>`:''}).join('');
  }
  function toast(text,accent='var(--cyan)') {
    const e=document.createElement('div');e.className='toast';e.style.borderColor=accent;e.innerHTML=text;$('#toastStack').append(e);setTimeout(()=>e.remove(),3400);
  }
  function setHudText(selector,value){const element=$(selector),next=String(value);if(element&&element.textContent!==next)element.textContent=next;}
  function setHudStyle(selector,property,value){const element=$(selector),next=String(value);if(element&&element.style[property]!==next)element.style[property]=next;}
  function updateUI(force=false) {
    if(!state.stats)return;const s=state.stats,slow=force||uiSlowTick<=0;
    const skillButton=$('#battleSkills'),sk=state.skills;
    skillButton.hidden=!sk;
    if(sk){
      skillButton.classList.toggle('available',sk.build.points>0);
      setHudText('#battlePoints','✧ '+sk.build.points);
      setHudText('#pointTimer',Number.isFinite(sk.nextPoint)?'+1 · '+formatTime(Math.max(0,Math.ceil(sk.nextPoint-runTime()))):'');
    }
    const rank=state.skills?.lastRank;
    setHudText('#rankNotice',rank&&rank.until>state.time?'↑ '+rank.text:'');
    setHudText('#entityName',HEROES[state.hero]?.name||'ГЕРОЙ');
    setHudText('#shieldText',s.shieldMax?'[ '+s.shield+'/'+s.shieldMax+' ]':'');
    $('#hud').classList.toggle('hp-critical',s.hp/s.maxHp<=.25);
    setHudText('#hpText',`${Math.ceil(s.hp)} / ${Math.ceil(s.maxHp)}`);setHudStyle('#hpBar','width',`${clamp(s.hp/s.maxHp*100,0,100)}%`);
    setHudText('#levelText',`LV ${s.level}`);setHudText('#xpText',`${Math.floor(s.xp)} / ${s.xpNeed}`);setHudStyle('#xpBar','width',`${clamp(s.xp/s.xpNeed*100,0,100)}%`);setHudText('#timer',formatTime(runTime()));
    setHudText('#hordeTimer',state.overtime||state.finale?.arena?'—':state.hordeRemaining>0?(state.hordeDuration>0?`ВХОД · ${Math.max(1,Math.ceil(state.hordeDuration))}с`:'ВХОДИТ'):formatTime(Math.max(0,state.nextHorde-runTime())));
    const activeBuffs=Object.entries(state.buffs).filter(([id,time])=>time>0&&CONSUMABLES[id]);
    const buffBar=$('#buffBar'),buffKey=activeBuffs.map(([id])=>id).join('|');if(buffBar.dataset.key!==buffKey){buffBar.dataset.key=buffKey;buffBar.innerHTML=activeBuffs.map(([id])=>{const c=CONSUMABLES[id];return `<div class="buff-chip" data-buff-id="${id}" style="--buff:${c.color}"><span class="buff-icon">${c.icon}</span><div><b></b><small>${c.name}</small><span class="buff-time"></span></div></div>`}).join('');}
    for(const [id,time] of activeBuffs){const chip=buffBar.querySelector(`[data-buff-id="${id}"]`),max=timedBuffDuration(CONSUMABLES[id].duration);if(chip){const label=`${time.toFixed(1)}с`,bar=`scaleX(${clamp(time/max,0,1)})`,text=chip.querySelector('b'),progress=chip.querySelector('.buff-time');if(text.textContent!==label)text.textContent=label;if(progress.style.transform!==bar)progress.style.transform=bar;}}
    const boss=enemies.find(e=>(e.boss||e.miniboss)&&!e.dead),bossWrap=$('#bossWrap');
    bossWrap.classList.toggle('hidden',!boss);
    bossWrap.classList.toggle('devourer',boss?.bossKind==='devourer');
    if(boss){
      const group=boss.encounter;
      const copied=boss.bossKind==='mirror'&&boss.copiedWeapon?` · ${WEAPON_INFO[boss.copiedWeapon]?.name||boss.copiedWeapon}`:'';
      const name=boss.miniboss?'СТРАЖ ПОЗДНЕГО РАЗЛОМА':(boss.bossName||BOSS_ARCHETYPES[boss.bossKind]?.name||'РАЗРЫВАТЕЛЬ БЕЗДНЫ')+copied;
      const remaining=group?`[ ${'■'.repeat(group.remaining)}${'·'.repeat(group.total-group.remaining)} ]  ЦЕЛЕЙ ${group.remaining}/${group.total}`:'';
      setHudText('.boss-name',name);
      setHudText('#encounterCount',boss.bossKind==='devourer'?['I','II','III','IV'][boss.stage]+' / '+finalPhases[boss.stage].toUpperCase():remaining);
      setHudStyle('#bossBar','width',`${clamp(boss.hp/boss.maxHp*100,0,100)}%`);
    }
    $('#timer').classList.toggle('halted',!!boss&&!!state.skills);
    updateTargetLockHud();
    if(isCoop())updatePeerHud();
    if(!slow)return;
    updateWeaponXp();
    const threatName=threatLabel(state.threatTier),paceLabel=state.runPace==='rush'?'⚡ 10 МИН · ':'';setHudText('#threat',state.endless?`${paceLabel}∞ РАЗЛОМ · ${threatName}`:state.hardcore?`${paceLabel}☠ ХАРДКОР · ${threatName}`:state.custom?`${paceLabel}⚙ КАСТОМ · ${threatName}`:`${paceLabel}УГРОЗА ${threatName}`);
    setHudText('#damageStat',`×${(s.damageMult+s.bloodBonus+(s.levelPowerBonus||0)).toFixed(2)}`);setHudText('#rateStat',`${s.fireRate.toFixed(1)}×`);setHudText('#killStat',s.kills.toLocaleString('ru-RU'));
    const d=state.difficulty,tier=state.threatTier,late=post15Scales(),growth=enemyGrowth(runTime(),tier),adaptive=state.adaptive||{health:1,damage:1,speed:1,expectedLevel:1},enemyHealth=growth.health*d.health*late.health*(adaptive.health||1),enemyDamage=growth.damage*d.damage*late.damage*(adaptive.damage||1),enemySpeed=growth.speed*d.speed*late.speed*(adaptive.speed||1),spawnRate=regularSpawnRate(growth,late);
    setHudText('#threatBadge',threatName);setHudText('#totemCount',Object.values(state.totems).reduce((a,v)=>a+v,0));setHudText('#spawnDifficulty',`${spawnRate.toFixed(1)}/с`);setHudText('#healthDifficulty',`×${enemyHealth.toFixed(2)}`);setHudText('#damageDifficulty',`×${enemyDamage.toFixed(2)}`);setHudText('#speedDifficulty',`×${enemySpeed.toFixed(2)}`);setHudText('#bossDifficulty',`×${d.bosses}`);
    const adaptiveHealth=Math.round(((adaptive.health||1)-1)*100);
    const adaptiveDamage=Math.round(((adaptive.damage||1)-1)*100);
    const adaptiveLabel=adaptiveHealth<0?`ПОДДЕРЖКА ${adaptiveHealth}% HP · ${adaptiveDamage}% УР`:'НЕЙТРАЛЬНО';
    setHudText('#adaptiveDifficulty',adaptiveLabel);setHudText('#expectedLevel',`ОЖИД. УР. ${Math.round(adaptive.expectedLevel||1)}`);
    if(!$('#buildInspector').classList.contains('hidden'))updateBuildInspector();
  }

  function shortNumber(value){const number=Math.max(0,Number(value)||0),units=['','K','M','B','T','Q'];if(number<1000)return Math.floor(number).toLocaleString('ru-RU');const tier=Math.min(units.length-1,Math.floor(Math.log10(number)/3)),scaled=number/1000**tier;return`${scaled>=100?scaled.toFixed(0):scaled>=10?scaled.toFixed(1):scaled.toFixed(2)}${units[tier]}`;}
  let buildInspectorResumeMode='',buildInspectorRestorePauseScreen=false,buildReturnFocus=null,inspectorInventorySelected='';
  const inspectorInventoryEntries=new Map();
  const inspectorEsc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  function inspectorDescription(item){try{return item?.desc?.()||item?.summary||'';}catch(_error){return item?.summary||'';}}
  function inspectorInventoryData(actor){
    const weapons=actor?.weapons||state.weapons||{},relics=actor?.relics||state.relics||{},stats=actor?.stats||state.stats||{};
    const weaponEntries=Object.entries(weapons).filter(([,level])=>Number(level)>0).map(([id,level])=>{
      const item=upgrades.find(entry=>entry.id===id&&entry.type==='ОРУЖИЕ'),evolution=evolutionUpgrades.find(entry=>entry.weapon===id&&relics[entry.id]);
      return{key:`weapon:${id}`,kind:'weapon',id,level:Number(level),item,evolution,resonanceBonus:Number(stats.riftWeaponPower?.[id]||0),name:evolution?.name||item?.name||WEAPON_INFO[id]?.name||id,icon:evolution?.icon||item?.icon||WEAPON_INFO[id]?.icon||'◆',rarity:evolution?'evolved':item?.rarity||'common'};
    });
    const itemEntries=upgrades.filter(item=>item.type!=='ОРУЖИЕ'&&Number(relics[item.id])>0).map(item=>({key:`item:${item.id}`,kind:'item',id:item.id,level:Number(relics[item.id]),item,name:item.name,icon:item.icon,rarity:item.rarity||'common'}));
    const evolutionEntries=evolutionUpgrades.filter(item=>Number(relics[item.id])>0).map(item=>({key:`evolution:${item.id}`,kind:'evolution',id:item.id,level:1,item,name:item.name,icon:item.icon,rarity:'evolved'}));
    const bossEntries=bossRelics.filter(item=>Number(relics[item.id])>0).map(item=>({key:`boss:${item.id}`,kind:'boss',id:item.id,level:1,item,name:item.name,icon:item.icon,rarity:item.rarity||'boss'}));
    const resonanceEntries=riftResonanceUpgrades.filter(item=>Number(relics[item.id])>0).map(item=>({key:`resonance:${item.id}`,kind:'resonance',id:item.id,level:Number(relics[item.id]),item,name:item.name,icon:item.icon,rarity:'rift'}));
    const totems=[...totemUpgrades,...endlessTotems].filter(item=>state.totems?.[item.id]).map(item=>({
      key:'totem:'+item.id,kind:'totem',id:item.id,level:state.totems[item.id],item,name:item.name,icon:item.icon,rarity:item.rarity
    }));
    return{weaponEntries,itemEntries,specialEntries:[...evolutionEntries,...bossEntries,...resonanceEntries,...totems]};
  }
  function inspectorInventoryCard(entry){
    const rarity=rarityStyle[entry.rarity]||rarityStyle.common,caption=entry.kind==='weapon'?(entry.evolution?'ЭВОЛЮЦИЯ':'ОРУЖИЕ'):entry.kind==='evolution'?'ЭВОЛЮЦИЯ':entry.kind==='boss'?'БОСС-РЕЛИКВИЯ':entry.kind==='resonance'?'РЕЗОНАНС РАЗЛОМА':entry.item?.type||'ПРЕДМЕТ',rank=entry.kind==='weapon'?(entry.evolution?'EVO':`УР. ${entry.level}`):entry.kind==='evolution'||entry.kind==='boss'?'1 РАНГ':`РАНГ ${entry.level}`;
    return`<button class="build-inventory-card" type="button" data-inventory-key="${inspectorEsc(entry.key)}" style="--inventory-color:${rarity.color};--inventory-glow:${rarity.glow}"><span class="build-inventory-icon">${inspectorEsc(entry.icon)}</span><span class="build-inventory-copy"><b>${inspectorEsc(entry.name)}</b><small>${inspectorEsc(caption)}</small></span><span class="build-inventory-rank">${inspectorEsc(rank)}</span></button>`;
  }
  function inspectorDetailStats(rows){return`<div class="build-detail-stats">${rows.map(([label,value])=>`<div class="build-detail-stat"><span>${inspectorEsc(label)}</span><b>${inspectorEsc(value)}</b></div>`).join('')}</div>`;}
  function inspectorDetailTags(tags){return tags.length?`<div class="build-detail-tags">${tags.map(tag=>`<span class="build-detail-tag">${inspectorEsc(tag)}</span>`).join('')}</div>`:'';}
  function inspectorFormulaCurrent(label,formula,level){
    const calculated=codexFormulaValue(formula,label,level);if(calculated)return formatCodexPreview(calculated);
    const bonus=/снаряд/i.test(label)?state.stats.projectiles:/пробит/i.test(label)?state.stats.pierce:0;
    return String(formula).replaceAll('L',String(level)).replace(/бонус снарядов/gi,String(extraProjectileCount())).replace(/бонус героя/gi,String(bonus)).replace(/темп/gi,Number(state.stats.fireRate||1).toFixed(2));
  }
  function inspectorInventoryDetailHTML(entry){
    const progress=state.skills?.build.ranks[entry.id]?RiftCamp.progressHTML(state.skills,entry.id,entry.level):'';
    const rarity=rarityStyle[entry.rarity]||rarityStyle.common,item=entry.item||{},hero=(kicker,title,icon)=>`<div class="build-detail-hero"><span>${inspectorEsc(icon)}</span><div><small>${inspectorEsc(kicker)}</small><b>${inspectorEsc(title)}</b></div></div>${progress}`;
    if(entry.kind==='weapon'){
      const data=CODEX_WEAPONS[entry.id]||{summary:inspectorDescription(item),stats:[],impacts:[]},stats=data.stats.map(([label,formula])=>[label,inspectorFormulaCurrent(label,formula,entry.level)]),evolutionChanges=entry.evolution?CODEX_EVOLUTION_STATS[entry.evolution.id]||[]:[],kicker=entry.evolution?`ЭВОЛЮЦИЯ · УРОВЕНЬ ОРУЖИЯ ${entry.level}`:`${rarity.label} · ОРУЖИЕ · УРОВЕНЬ ${entry.level}`;if(entry.resonanceBonus>0)stats.push(['Резонанс Разлома',`+${(entry.resonanceBonus*100).toLocaleString('ru-RU',{maximumFractionDigits:1})}% урона`]);
      return hero(kicker,entry.name,entry.icon)+`<p class="build-detail-description">${inspectorEsc(data.summary)}</p><section class="build-detail-section"><h5>ТЕКУЩИЕ ХАРАКТЕРИСТИКИ</h5>${inspectorDetailStats(stats)}</section><section class="build-detail-section"><h5>УСИЛИВАЕТСЯ ОТ</h5>${inspectorDetailTags(data.impacts||[])}</section>${evolutionChanges.length?`<section class="build-detail-section"><h5>АКТИВНАЯ ЭВОЛЮЦИЯ</h5>${inspectorDetailStats(evolutionChanges.map((value,index)=>[`Модификатор ${index+1}`,value]))}</section>`:''}<p class="build-detail-note">Формулы уже рассчитаны для текущего уровня оружия. Глобальная сила урона, крит и ситуационные множители применяются поверх этих значений.</p>`;
    }
    if(entry.kind==='evolution'){
      const weapon=upgrades.find(candidate=>candidate.id===item.weapon),required=upgrades.find(candidate=>candidate.id===item.requires),changes=CODEX_EVOLUTION_STATS[item.id]||[];
      return hero('ЭВОЛЮЦИЯ · СТРОГО 1 РАНГ',item.name,item.icon)+`<p class="build-detail-description">${inspectorEsc(inspectorDescription(item))}</p><section class="build-detail-section"><h5>УСЛОВИЕ</h5>${inspectorDetailStats([['Базовое оружие',`${weapon?.name||item.weapon} · ур. 8`],['Требуемый предмет',required?.name||item.requires]])}</section><section class="build-detail-section"><h5>АКТИВНЫЕ ИЗМЕНЕНИЯ</h5>${inspectorDetailStats(changes.map((value,index)=>[`Модификатор ${index+1}`,value]))}</section>`;
    }
    if(entry.kind==='totem'){
      return hero('ТОТЕМ · СТУПЕНЬ '+entry.level+'/'+item.max,item.name,item.icon)+
        '<p class="build-detail-description">'+inspectorEsc(item.desc())+'</p>'+
        inspectorDetailStats([['Базовый бонус опыта за ранг','+'+item.xpPoints+'%'],['Общий бонус всех тотемов','+'+codexNumber(totemBonus(state.totemPoints||0))+'%']]);
    }
    const isBoss=entry.kind==='boss',isResonance=entry.kind==='resonance',impacts=isResonance?(item.preview||[]).map(([label])=>label):CODEX_ITEM_IMPACTS[item.id]||['Особый эффект'],note=CODEX_ITEM_NOTES[item.id],evolutions=evolutionUpgrades.filter(evolution=>evolution.requires===item.id),slot=isBoss?'Отдельный слот реликвии':isResonance?'Не занимает слот':`1 слот предмета из ${ITEM_SLOT_LIMIT}`,maxRank=isResonance?'Без предела':String(item.max||1);
    return hero(`${rarity.label} · ${item.type||'ПРЕДМЕТ'} · РАНГ ${entry.level}${isResonance?'':`/${item.max||1}`}`,item.name,entry.icon)+`<p class="build-detail-description">${inspectorEsc(inspectorDescription(item))}</p><section class="build-detail-section"><h5>ХАРАКТЕРИСТИКИ</h5>${inspectorDetailStats([['Текущий ранг',String(entry.level)],['Максимальный ранг',maxRank],['Редкость',rarity.label],['Слот',slot]])}</section><section class="build-detail-section"><h5>ВЛИЯЕТ НА</h5>${inspectorDetailTags(impacts)}</section>${note?`<p class="build-detail-note">${inspectorEsc(note)}</p>`:''}${isResonance?'<p class="build-detail-note">Каждый ранг также усиливает всех текущих и будущих врагов: +0,5% здоровья и +0,1% скорости.</p>':''}${evolutions.length?`<p class="build-detail-note">Компонент эволюции: ${inspectorEsc(evolutions.map(evolution=>evolution.name).join(', '))}.</p>`:''}`;
  }
  function selectInspectorInventory(key){
    const entry=inspectorInventoryEntries.get(key);if(!entry)return;inspectorInventorySelected=key;
    $$('.build-inventory-card').forEach(card=>card.classList.toggle('selected',card.dataset.inventoryKey===key));
    const detail=$('#inspectorInventoryDetail'),rarity=rarityStyle[entry.rarity]||rarityStyle.common;detail.style.setProperty('--inventory-color',rarity.color);detail.innerHTML=inspectorInventoryDetailHTML(entry)+'<button type="button" id="inspectInCodex">СТАТЬЯ В ЭНЦИКЛОПЕДИИ ↗</button>';
    detail.scrollTop=0;
  }
  function renderBuildInventory(actor){
    const {weaponEntries,itemEntries,specialEntries}=inspectorInventoryData(actor),allEntries=[...weaponEntries,...itemEntries,...specialEntries];inspectorInventoryEntries.clear();for(const entry of allEntries)inspectorInventoryEntries.set(entry.key,entry);
    $('#inspectorWeaponCount').textContent=`${weaponEntries.length} / ${WEAPON_SLOT_LIMIT}`;$('#inspectorItemCount').textContent=`${itemEntries.length} / ${ITEM_SLOT_LIMIT}`;
    const empty=label=>`<div class="build-inventory-empty">${label}</div>`;$('#inspectorWeaponList').innerHTML=weaponEntries.length?weaponEntries.map(inspectorInventoryCard).join(''):empty('ОРУЖИЯ ПОКА НЕТ');$('#inspectorItemList').innerHTML=itemEntries.length?itemEntries.map(inspectorInventoryCard).join(''):empty('ПРЕДМЕТОВ ПОКА НЕТ');$('#inspectorSpecialList').innerHTML=specialEntries.map(inspectorInventoryCard).join('');$('#inspectorSpecialGroup').classList.toggle('hidden',!specialEntries.length);
    $$('.build-inventory-card').forEach(card=>{const select=()=>selectInspectorInventory(card.dataset.inventoryKey);card.addEventListener('mouseenter',select);card.addEventListener('focus',select);card.addEventListener('click',event=>{event.preventDefault();select();});});
    if(!inspectorInventoryEntries.has(inspectorInventorySelected))inspectorInventorySelected=(itemEntries[0]||weaponEntries[0]||specialEntries[0])?.key||'';
    if(inspectorInventorySelected)selectInspectorInventory(inspectorInventorySelected);else{$('#inspectorInventoryDetail').style.removeProperty('--inventory-color');$('#inspectorInventoryDetail').innerHTML='<div class="build-inventory-placeholder">В текущем билде пока нет снаряжения.</div>';}
  }
  function updateBuildInspector(){
    const actor=coopActors.find(item=>item.local)||coopActors[0],s=actor?.stats||state.stats;if(!s)return;const buffs=actor?.buffs||state.buffs||{},base=s.damageMult+s.bloodBonus+(s.levelPowerBonus||0),missing=1-s.hp/Math.max(1,s.maxHp),desperation=1+missing*s.desperation*.12,crowd=enemies.length>100?1+s.crowdPower*.10:1,double=buffs.double>0?2:1,normal=base*desperation*crowd*double,boss=normal*(1+s.bossSlayer*.15),row=(label,detail,value,color='var(--cyan)')=>`<div class="formula-row" style="--formula:${color}"><span>${label}</span><code>${detail}</code><b>${value}</b></div>`;
    $('#buildVitals').textContent=`${HEROES[state.hero]?.name||'ГЕРОЙ'}   //   HP ${Math.ceil(s.hp)}/${Math.ceil(s.maxHp)}   ·   БРОНЯ ${Math.round(s.armor)}`;
    $('#buildBonus').textContent=`ОПЫТ ОТ ТОТЕМОВ  +${codexNumber(totemBonus(state.totemPoints||0))}%`;
    $('#inspectorRun').textContent=`${state.challengeName||CHALLENGES[state.challenge]?.name||'КЛАССИЧЕСКИЙ РАЗЛОМ'} · SEED ${state.seedCode||'—'} · УРОВЕНЬ ${s.level}`;
    $('#buildFormula').innerHTML=row('Основной урон',`база ${s.baseDamage.toFixed(2)} + Неприличная сила + прочее`,`×${s.damageMult.toFixed(2)}`)+row('Кровавая батарея',`ранг ${s.blood} · ${Math.round((s.bloodBonus||0)/s.baseDamage*100)}% базы`,`+${(s.bloodBonus||0).toFixed(2)}`,'#ff6f8b')+row('Корона экспоненты',`ранг ${s.levelPower} · ${Math.round((s.levelPowerBonus||0)/s.baseDamage*100)}% базы`,`+${(s.levelPowerBonus||0).toFixed(2)}`,'#a56cff')+row('АДДИТИВНЫЙ ПУЛ','сумма трёх строк выше',`×${base.toFixed(2)}`)+row('Красная зона',`${Math.round(missing*100)}% HP потеряно`,`×${desperation.toFixed(2)}`,'#a56cff')+row('Контроль толпы',`${enemies.length} врагов · порог 101`,`×${crowd.toFixed(2)}`,'#63ffb0')+row('Двойной урон',buffs.double>0?`${buffs.double.toFixed(1)} сек`:'неактивен',`×${double.toFixed(2)}`,'#ff6f8b')+row('ИТОГ · обычный','произведение выше',`×${normal.toFixed(2)}`,'#38f3ff')+row('ИТОГ · босс',`Убийца боссов ×${(1+s.bossSlayer*.15).toFixed(2)}`,`×${boss.toFixed(2)}`,'#ff3f68');
    const live=TELEMETRY_ENABLED?[['DPS · 1 СЕК',s.lastDps],['DPS · 10 СЕК',s.recentDpsTotal],['ЛУЧШИЙ DPS',s.bestDps],['КРИТ',`${Math.round(s.crit*100)}% · ×${s.critMult.toFixed(2)}`],['УРОН ВСЕГО',s.damageDone],['СНЯТО ОВЕРКИЛЛА',s.overkillPrevented],['РЕГЕНЕРАЦИЯ',`${healthRegen(s).toFixed(1)} HP/с`],['ПРЕДЕЛ ВАМПИРИЗМА',`${lifestealLimit(s).toFixed(1)} HP/с`]]:[['УРОН ВСЕГО',s.damageDone],['КРИТЫ',s.criticalHits||0],['ШАНС КРИТА',`${Math.round(s.crit*100)}%`],['КРИТ-УРОН',`×${s.critMult.toFixed(2)}`]];$('#buildLiveStats').innerHTML=live.map(([label,value])=>`<div><small>${label}</small><b>${typeof value==='string'?value:shortNumber(value)}</b></div>`).join('');$('#weaponTelemetryPanel').classList.toggle('hidden',!TELEMETRY_ENABLED);
    if(TELEMETRY_ENABLED){const rows=Object.entries(s.recentDpsBySource||{}).filter(([,dps])=>dps>0).sort((a,b)=>b[1]-a[1]),maximum=Math.max(1,...rows.map(([,dps])=>dps));$('#inspectorWeapons').innerHTML=rows.length?rows.map(([source,dps])=>`<div class="weapon-dps-row"><span>${DAMAGE_SOURCE_NAMES[source]||source}</span><b>${shortNumber(dps)} DPS</b><small>${shortNumber(s.damageBySource?.[source]||0)} всего · ${Number(s.killsBySource?.[source]||0).toLocaleString('ru-RU')} убийств</small><i style="--dps-share:${Math.max(.02,dps/maximum)}"></i></div>`).join(''):'<div class="weapon-dps-row"><span>Телеметрия появится после нанесения урона</span><b>0 DPS</b><small>Окно обновляется раз в секунду</small><i style="--dps-share:0"></i></div>';}
    renderBuildInventory(actor);
  }
  function setBuildPage(page){
    $('#buildEquipment').hidden=page!=='equipment';
    $('#buildStats').hidden=page!=='stats';
    for(const button of $$('[data-build-page]'))button.setAttribute('aria-pressed',String(button.dataset.buildPage===page));
    $('.build-content').scrollTop=0;
  }
  function toggleBuildInspector(force){
    const inspector=$('#buildInspector'),pause=$('#pauseScreen'),choice=$('#choiceScreen');
    const show=force??inspector.classList.contains('hidden');
    if(show){
      if(!state.stats||!['playing','paused','choice'].includes(state.mode))return;
      // Do not reopen a just-consumed hand during the delay before the next one.
      const choosing=state.mode==='choice';
      if(choosing&&choice.classList.contains('hidden'))return;
      buildInspectorResumeMode=state.mode;
      buildReturnFocus=document.activeElement;
      buildInspectorRestorePauseScreen=!pause.classList.contains('hidden');
      resetFloatingStick();
      if(state.mode==='playing')state.mode='paused';
      pause.classList.add('hidden');
      choice.inert=choosing;
      inspector.classList.remove('hidden');
      $('#buildStatus').textContent=choosing?'[ SYS / BUILD ]  ВЫБОР УЛУЧШЕНИЯ':'[ SYS / BUILD ]  ПАУЗА';
      $('#buildFooter').textContent=choosing?'TAB / ESC · К ВЫБОРУ':'TAB / ESC · НАЗАД';
      renderOfferLinks($('#buildOffers'));
      setBuildPage('equipment');
      updateBuildInspector();
      $('#buildCodex').focus({preventScroll:true});
      return;
    }
    inspector.classList.add('hidden');
    choice.inert=false;
    if(buildInspectorResumeMode==='playing'&&state.mode==='paused'){state.mode='playing';audio.init();}
    else if(buildInspectorRestorePauseScreen&&state.mode==='paused')pause.classList.remove('hidden');
    if(buildReturnFocus?.isConnected)buildReturnFocus.focus({preventScroll:true});
    buildReturnFocus=null;buildInspectorResumeMode='';buildInspectorRestorePauseScreen=false;
  }

  function weightedChoice(pool) {
    let weighted=[];
    for(const u of pool){let w=u.rarity==='common'?8:u.rarity==='rare'?5:u.rarity==='epic'?2.5:1;if(state.hero==='gambler')w*=u.rarity==='common'?.55:u.rarity==='rare'?1.15:u.rarity==='epic'?1.65:2.2;for(let i=0;i<Math.ceil(w+state.stats.luck);i++)weighted.push(u);}
    return weighted[Math.floor(gameRandom()*weighted.length)];
  }
  function forgeState(){return state.stats.forge||(state.stats.forge={rerolls:3,banishes:3,holds:2,bloodTrades:0,banished:[],kept:''});}
  const isTotemChoice=kind=>kind==='totem'||kind==='endless';
  function choiceLevel(u,kind){return isTotemChoice(kind)?(state.totems[u.id]||0):(u.level?u.level():upCount(u.id));}
  function choiceAvailable(item){
    return !item.when||item.when()||Boolean(item.type==='ОРУЖИЕ'&&state.weapons[item.id]);
  }
  function getChoices(kind,options={}) {
    const forge=forgeState(),excluded=new Set(options.exclude||[]),banished=new Set(forge.banished||[]);let pool=choicePool(kind).filter(u=>{
      const lvl=choiceLevel(u,kind);return lvl<(u.max||99)&&choiceAvailable(u)&&!excluded.has(u.id)&&(kind!=='level'||!banished.has(u.id)&&hasUpgradeSlot(u)&&itemUnlockedForBuild(u));
    });
    if(kind==='level'){
      if(state.challenge==='inferno')pool=pool.filter(u=>u.type!=='ОРУЖИЕ'||u.id==='firetrail');
      pool=pool.filter(u=>state.stats.level>=8||u.rarity!=='legendary');
      pool.push(...evolutionUpgrades.filter(u=>(state.challenge!=='inferno'||u.weapon==='firetrail')&&(!u.when||u.when())&&!excluded.has(u.id)&&!banished.has(u.id)));
      const ordinaryRemains=upgrades.some(u=>choiceLevel(u,kind)<(u.max||99)&&choiceAvailable(u)&&!banished.has(u.id)&&hasUpgradeSlot(u)&&itemUnlockedForBuild(u)&&(state.challenge!=='inferno'||u.type!=='ОРУЖИЕ'||u.id==='firetrail')&&(state.stats.level>=8||u.rarity!=='legendary'))||evolutionUpgrades.some(u=>(state.challenge!=='inferno'||u.weapon==='firetrail')&&(!u.when||u.when())&&!banished.has(u.id));
      if(!pool.length&&!ordinaryRemains)pool=riftResonanceUpgrades.filter(u=>choiceLevel(u,kind)<(u.max||9999)&&(!u.when||u.when())&&!excluded.has(u.id)&&!banished.has(u.id));
    }
    const out=[];
    if(kind==='level'&&options.consumeKept!==false&&forge.kept){const held=pool.find(u=>u.id===forge.kept);forge.kept='';if(held){out.push(held);pool=pool.filter(u=>u.id!==held.id);}}
    if(kind==='level'){const evolution=pool.find(u=>u.type==='ЭВОЛЮЦИЯ');if(evolution&&!out.some(u=>u.id===evolution.id)){out.push(evolution);pool=pool.filter(u=>u.id!==evolution.id);}}
    if(kind==='level'&&out.length<2&&!out.some(item=>item.type==='ЭВОЛЮЦИЯ')){
      const ready=pool.filter(item=>!upCount(item.id)&&evolutionUpgrades.some(evo=>evo.requires===item.id&&state.weapons[evo.weapon]>=5&&!banished.has(evo.id)&&!upCount(evo.id)));
      const owned=pool.filter(item=>item.type==='ОРУЖИЕ'&&state.weapons[item.id]>0);
      const focus=ready.length&&gameRandom()<.5?ready:owned.length&&gameRandom()<.6?owned:[];
      if(focus.length){
        const pick=weightedChoice(focus);
        out.push(pick);pool=pool.filter(item=>item!==pick);
      }
    }
    const targetCount=kind==='boss'&&state.hero==='cursed'?4:3;while(out.length<targetCount&&pool.length){const u=weightedChoice(pool);if(!u)break;out.push(u);pool=pool.filter(x=>x.id!==u.id);}
    return out;
  }
  // Totems grant percentage points. Keep the challenge multiplier separate.
  function totemBonus(points){
    return Math.min(20,points)+Math.max(0,points-20)*.5;
  }
  function applyChoiceItem(u,kind){
    if(kind==='level'&&!hasUpgradeSlot(u))return false;
    if(isTotemChoice(kind)){
      state.totems[u.id]=(state.totems[u.id]||0)+1;
      state.totemPoints=(state.totemPoints||0)+u.xpPoints;
      state.difficulty.reward=(CHALLENGES[state.challenge]?.reward||1)*(1+totemBonus(state.totemPoints)/100);
    }
    u.apply();
    if(!isTotemChoice(kind))state.relics[u.id]=(state.relics[u.id]||0)+1;
    return true;
  }
  function pickedChoiceMessage(u,kind){if(isTotemChoice(kind))return`<b>${u.name}</b> · опыт от тотемов +${codexNumber(totemBonus(state.totemPoints))}%`;if(u.id==='riftWeapon'&&state.stats.riftLastWeapon){const weapon=WEAPON_INFO[state.stats.riftLastWeapon];return`<b>${u.name}</b> · ${weapon?.name||state.stats.riftLastWeapon} получает +1,5% урона`;}return`<b>${u.name}</b> усилено`;}
  const CHOICE_STAT_META={
    damageMult:['СИЛА УРОНА','number'],fireRate:['ТЕМП АТАК','mult'],projectiles:['СНАРЯДЫ','int'],crit:['ШАНС КРИТА','percent'],critMult:['КРИТ-УРОН','mult'],pierce:['ПРОБИТИЕ','int'],maxHp:['МАКСИМАЛЬНОЕ HP','int'],hp:['ТЕКУЩЕЕ HP','int'],armor:['БРОНЯ','number'],regen:['РЕГЕНЕРАЦИЯ','number'],speed:['СКОРОСТЬ ДВИЖЕНИЯ','mult'],pickup:['РАДИУС СБОРА','mult'],xpMult:['ПОЛУЧАЕМЫЙ ОПЫТ','mult'],projSize:['РАЗМЕР АТАК','mult'],projSpeed:['СКОРОСТЬ СНАРЯДОВ','mult'],projectileDamage:['УРОН СНАРЯДОВ','mult'],duration:['ДЛИТЕЛЬНОСТЬ','mult'],lifesteal:['ВАМПИРИЗМ','percent'],shieldMax:['ЗАРЯДЫ ЩИТА','int'],dropLuck:['ШАНС РАСХОДНИКОВ','percent'],killNova:['РЕАКТОР БОЙНИ','rank'],corpseFire:['ОГНЕННЫЕ ЛУЖИ','rank'],desperation:['УРОН ПРИ НИЗКОМ HP','rank'],chainBonus:['ПРЫЖКИ МОЛНИИ','rank'],bossSlayer:['УРОН БОССАМ','rank'],crowdPower:['ДАВЛЕНИЕ ТОЛПЫ','rank'],levelHeal:['ЛЕЧЕНИЕ ЗА УРОВЕНЬ','rank'],burnPower:['ОГНЕННЫЙ УРОН','rank'],revives:['ВОЗРОЖДЕНИЯ','int'],execute:['ПОРОГ КАЗНИ','percent'],thorns:['ОТВЕТНЫЙ УРОН','rank'],echo:['ШАНС ЭХА','percent'],critExplosion:['КРИТИЧЕСКАЯ МАССА','rank'],feedback:['ПЕТЛЯ ОБРАТНОЙ СВЯЗИ','rank'],blood:['КРОВАВАЯ БАТАРЕЯ','rank'],levelPower:['КОРОНА ЭКСПОНЕНТЫ','rank'],inertiaFlywheel:['ИНЕРЦИОННЫЙ МАХОВИК','rank'],hunterAnchor:['ЯКОРЬ ОХОТНИКА','rank'],thermoSiphon:['ТЕРМОСИФОН','rank'],dischargeCap:['РАЗРЯДНЫЙ КОНДЕНСАТОР','rank'],cryoCapillary:['КРИОКАПИЛЛЯР','rank'],emergencyTeleport:['АВАРИЙНЫЙ ТЕЛЕПОРТ','rank'],pocketForge:['КАРМАННАЯ КУЗНИЦА','rank'],shardAccumulator:['ПРОБИТИЕ','КРУГОВОЙ ЗАЛП','rank'],blackPowder:['УРОН ПО ПЛОЩАДИ','РАДИУС ЗОН','rank'],riftStabilizer:['ДЛИТЕЛЬНОСТЬ ЗОН','ЧАСТОТА ЗОН','rank'],gildedLure:['РАСХОДНИКИ','ЗДОРОВЬЕ ЭЛИТ','rank'],soulCollector:['ЭЛИТЫ','УРОН БОССАМ','rank'],reversedClock:['РАСХОДНИКИ','ДЛИТЕЛЬНОСТЬ','СИЛА ЭФФЕКТА','rank'],pursuitMark:['ОДНА ЦЕЛЬ','УРОН','rank'],unstableDuplicator:['ПОВТОР ПОПАДАНИЯ','УРОН','rank'],bloodContract:['ТЕКУЩЕЕ HP','УРОН','СКОРОСТЬ ДВИЖЕНИЯ','rank'],cleanupProtocol:['ОСОБЫЕ ВРАГИ','ТЕМП АТАК','rank']
  };
  function choiceStatValue(field,value){const type=CHOICE_STAT_META[field]?.[1]||'number';if(type==='percent')return`${(value*100).toFixed(Math.abs(value*100)>=10?0:2)}%`;if(type==='mult')return`×${value.toFixed(2)}`;if(type==='int')return String(Math.round(value));if(type==='rank')return`ранг ${Math.round(value)}`;return Number(value).toFixed(Math.abs(value)>=10?0:2);}
  function choiceStatsSnapshot(){const snapshot={};for(const field of Object.keys(CHOICE_STAT_META))if(Number.isFinite(Number(state.stats[field])))snapshot[field]=Number(state.stats[field]);snapshot.regen=healthRegen(state.stats);snapshot.dropLuck=Math.min(CONSUMABLE_CHANCE_CAP,CONSUMABLE_BASE_CHANCE*(1+state.stats.dropLuck));return snapshot;}
  function simulatedChoiceRows(u){
    const saved={stats:state.stats,weapons:state.weapons,cooldowns:state.cooldowns,relics:state.relics,difficulty:state.difficulty,buffs:state.buffs},before=choiceStatsSnapshot();let after={};try{state.stats=structuredClone(saved.stats);state.weapons={...saved.weapons};state.cooldowns={...saved.cooldowns};state.relics={...saved.relics};state.difficulty={...saved.difficulty};state.buffs={...saved.buffs};u.apply();after=choiceStatsSnapshot();}catch(_error){after={};}finally{state.stats=saved.stats;state.weapons=saved.weapons;state.cooldowns=saved.cooldowns;state.relics=saved.relics;state.difficulty=saved.difficulty;state.buffs=saved.buffs;}
    return Object.entries(CHOICE_STAT_META).filter(([field])=>Number.isFinite(before[field])&&Number.isFinite(after[field])&&Math.abs(after[field]-before[field])>1e-8).slice(0,5).map(([field,[label]])=>({label,before:choiceStatValue(field,before[field]),after:choiceStatValue(field,after[field])}));
  }
  function codexFormulaValue(formula,label,level){
    if(!formula||/урона врага|до |за |максимум|бонус от/.test(formula.toLocaleLowerCase('ru')))return null;const bonus=/снаряд/i.test(label)?state.stats.projectiles:/пробит/i.test(label)?state.stats.pierce:0,percent=formula.includes('%'),seconds=formula.includes('сек');let expression=formula.replaceAll('L',String(level)).replace(/бонус снарядов/gi,String(extraProjectileCount())).replace(/бонус героя/gi,String(bonus)).replace(/темп/gi,String(state.stats.fireRate)).replace(/(\d),(\d)/g,'$1.$2').replaceAll('×','*').replaceAll('−','-').replaceAll(';',',').replaceAll('%','').replace(/сек/gi,'').trim();
    for(let pass=0;pass<3;pass++)expression=expression.replace(/⌊([^⌊⌋]+)⌋/g,'Math.floor($1)');expression=expression.replace(/\bmin\(/gi,'Math.min(').replace(/\bmax\(/gi,'Math.max(');const safe=expression.replace(/Math\.(?:floor|min|max)/g,'');if(!/^[0-9+\-*/().,\s]+$/.test(safe))return null;try{const value=Function(`"use strict";return (${expression})`)();if(!Number.isFinite(value))return null;return{value,unit:percent?'%':seconds?' с':''};}catch(_error){return null;}
  }
  function formatCodexPreview(value){if(!value)return'';const number=value.value;return`${number.toFixed(Math.abs(number)>=100?0:Math.abs(number)>=10?1:2)}${value.unit}`;}
  function weaponChoiceRows(u){
    const current=state.weapons[u.id]||0,next=Math.min(u.max||8,current+1),rows=[{label:'УРОВЕНЬ ОРУЖИЯ',before:current?String(current):'нет',after:String(next)}],stats=CODEX_WEAPONS[u.id]?.stats||[];for(const [label,formula] of stats){const before=current?codexFormulaValue(formula,label,current):null,after=codexFormulaValue(formula,label,next);if(!after||current&&before&&Math.abs(after.value-before.value)<1e-8)continue;rows.push({label:label.toLocaleUpperCase('ru'),before:current&&before?formatCodexPreview(before):'—',after:formatCodexPreview(after)});if(rows.length>=5)break;}if(rows.length===1)for(const impact of (CODEX_WEAPONS[u.id]?.impacts||[]).slice(0,4))rows.push({label:impact.toLocaleUpperCase('ru'),before:'—',after:'улучшится'});return rows;
  }
  function choicePreviewHTML(u,kind){
    if(isTotemChoice(kind)){
      const points=state.totemPoints||0;
      return `<div class="choice-preview"><strong>ОПЫТ ОТ ТОТЕМОВ</strong><div class="choice-preview-row"><span>Суммарный бонус</span><b>+${codexNumber(totemBonus(points))}% → <i>+${codexNumber(totemBonus(points+u.xpPoints))}%</i></b></div></div>`;
    }
    if(u.type==='ЭВОЛЮЦИЯ'){const effects=(CODEX_EVOLUTION_STATS[u.id]||[]).slice(0,5);return effects.length?`<div class="choice-preview"><strong>ПОСЛЕ ВЫБОРА</strong>${effects.map(effect=>`<div class="choice-preview-note">• ${effect}</div>`).join('')}</div>`:'';}if(u.type==='РЕЗОНАНС РАЗЛОМА')return`<div class="choice-preview"><strong>РЕЗОНАНС И ЦЕНА</strong>${(u.preview||[]).map(([label,value])=>`<div class="choice-preview-row"><span>${label}</span><b><i>${value}</i></b></div>`).join('')}</div>`;let rows=u.type==='ОРУЖИЕ'?weaponChoiceRows(u):simulatedChoiceRows(u);if(!rows.length)rows=(CODEX_ITEM_IMPACTS[u.id]||[]).slice(0,4).map(label=>({label:label.toLocaleUpperCase('ru'),before:'текущий ранг',after:'усилится'}));return rows.length?`<div class="choice-preview"><strong>ХАРАКТЕРИСТИКИ ПОСЛЕ ВЫБОРА</strong>${rows.map(row=>`<div class="choice-preview-row"><span>${row.label}</span><b>${row.before} → <i>${row.after}</i></b></div>`).join('')}</div>`:'';
  }
  const weaponPrints={
    blaster:"       .-»\n[▤]══╬══=»\n       '-»",
    aura:"   .─┬─.\n ((  @  ))\n   '─┴─'",
    orbit:"   /─╮ ✦\n ◀(  @  )▶\n ✦ ╰─/",
    lightning:" o──┐   o\n   ╱└─╱\n  o   └─o",
    meteor:"   ╱ ╱ ╱\n  ╱╱ ╱\n (●)",
    saw:"  ╱╲╱╲\n ≪ (○) ≫\n  ╲╱╲╱",
    frost:"  ╲ ║ ╱\n ═══✳═══\n  ╱ ║ ╲",
    drone:" ╤═╤ ╤═╤\n  ╰[◉]╯\n  ╱   ╲",
    gravity:"  ╭───╮\n→ ((●)) ←\n  ╰───╯",
    firetrail:"     (\n  ) ( )\n ((ψ)ψ))",
    riftlance:"       ╱╲\n──══╬═══►\n       ╲╱",
    boomerang:"     ◢╱\n  ◢██╱\n     ◥╲",
    prism:"     ╱ ╱→\n────△───→\n     ╲ ╲→",
    mines:"    │\n  ╭─┴─╮\n══╧═●═╧══",
    mortar:"    ···.\n  ╱     •\n ╧═╧    ×",
    chrononeedles:" ───┄►\n   ═══┄►\n ───┄►",
    seismic:"   ⌁ ⌁\n─╲╱╲│╱╲╱─\n   ⌁ ⌁",
    nanoswarm:" ‹×›   ×\n   ‹×›\n ×   ‹×›",
    mirrordisc:"  ╲ ┃ ╱\n   ↘┃↗\n    ◊",
    resonance:"   ╭╩╮\n ))│ │((\n  ═╧●╧═",
    katana:"       ◢╱\n   ╱╱╱╱\n═╬╱",
    flamethrower:"     .-≈ψ\n[▤]═≡≈≋ψψ\n     '-≈ψ"
  };
  function choicePrint(item){
    const glyph=weaponPrints[item.weapon||item.id];
    const art=glyph||['╭───┬───╮','│   '+item.icon+'   │','╰───┴───╯'].join('\n');
    return '<span class="choice-print" aria-hidden="true">'+inspectorEsc(art)+'</span>';
  }
  function renderSoloChoiceCards(){
    $('#choiceCards').classList.toggle('four-choices',currentChoices.length===4);
    $('.choice-hint').textContent='[ '+currentChoices.map((_,i)=>i+1).join(' / ')+' ]  ВЫБРАТЬ';
    $('#choiceCards').innerHTML=currentChoices.map((u,i)=>{const r=rarityStyle[u.rarity],lvl=choiceLevel(u,choiceKind),unlocks=choiceKind==='level'?itemsUnlockedByChoice(u):[],evolutionHints=choiceKind==='level'?evolutionHintsForChoice(u):[];return `<button class="choice-card${unlocks.length?' has-unlocks':''}${evolutionHints.length?' has-evolution-hint':''}" data-index="${i}" data-tier="${u.rarity}" style="--rarity:${r.color};--glow:${r.glow}"><span class="choice-num">[0${i+1}]</span>${choicePrint(u)}<span class="choice-type">${r.label} · ${u.type}</span><h3>${u.name}</h3><p>${u.desc()}</p>${evolutionHints.length?`<div class="choice-evolutions"><b>РЕЦЕПТ ЭВОЛЮЦИИ</b>${evolutionHints.map(hint=>`<span><i>${hint.weapon?.icon||'◆'}</i><strong>${hint.weapon?.name||hint.evolution.weapon} · ур. ${hint.weaponLevel}/8</strong><em>→ ${hint.evolution.name}${hint.ready?' · ГОТОВО':''}</em></span>`).join('')}</div>`:''}${unlocks.length?`<div class="choice-unlocks"><b>РАЗБЛОКИРУЕТ ПРЕДМЕТЫ</b><span>${unlocks.map(item=>item.name).join(' · ')}</span></div>`:''}${choicePreviewHTML(u,choiceKind)}<span class="level-up">${isTotemChoice(choiceKind)?(lvl?`СТУПЕНЬ ${lvl} → ${lvl+1}`:'АКТИВИРОВАТЬ'):(lvl?`УРОВЕНЬ ${lvl} → ${lvl+1}`:'НОВОЕ ОТКРЫТИЕ')}</span></button>`;}).join('');
    $$('.choice-card').forEach(card=>card.addEventListener('click',()=>pickChoice(Number(card.dataset.index))));
  }
  function updateSoloChoiceActions(){
    const panel=$('#choiceActions'),forge=forgeState(),enabled=choiceKind==='level';panel.classList.toggle('hidden',!enabled);panel.dataset.mode=choiceActionMode;
    if(!enabled)return;const reroll=panel.querySelector('[data-choice-action="reroll"]'),banish=panel.querySelector('[data-choice-action="banish"]'),hold=panel.querySelector('[data-choice-action="hold"]'),blood=panel.querySelector('[data-choice-action="blood"]');
    reroll.textContent=`ПЕРЕБРОС · ${forge.rerolls}`;reroll.disabled=forge.rerolls<=0;banish.textContent=choiceActionMode==='banish'?'ВЫБЕРИ КАРТУ ДЛЯ ИЗГНАНИЯ':`ИЗГНАТЬ · ${forge.banishes}`;banish.disabled=forge.banishes<=0;hold.textContent=choiceActionMode==='hold'?'ВЫБЕРИ КАРТУ ДЛЯ СОХРАНЕНИЯ':`СОХРАНИТЬ · ${forge.holds}`;hold.disabled=forge.holds<=0;const cost=Math.max(1,Math.ceil(state.stats.maxHp*.2));blood.textContent=`ЕЩЁ ВЫБОР ЗА ${cost} HP`;blood.disabled=state.hardcore||forge.bloodTrades>=3||state.stats.hp<=cost;
  }
  function openChoice(kind='level', chained=false) {
    // A chained level-up is opened while the simulation deliberately remains
    // frozen. Previously we briefly switched back to `playing` between cards;
    // nearby XP could then add new levels faster than the queue was consumed.
    if(state.mode!=='playing'&&!(chained&&state.mode==='choice'))return;
    if(!chained&&RiftRealities.transitionActive(state.reality,state.time)){
      // Levels and chests already have counters. A collected totem needs
      // its own entry because it has already been removed from the map.
      if(kind==='totem'||kind==='endless')(state.deferredChoices??=[]).push(kind);
      return;
    }
    choiceKind=kind==='chest'?'boss':kind;choiceActionMode='';state.mode='choice';currentChoices=getChoices(choiceKind,{consumeKept:true});
    if(!currentChoices.length){
      if(choiceKind==='level')pendingLevels=0;
      if(choiceKind==='boss'){
        pendingChests=0;
        if(pendingLevels>0)return openChoice('level',true);
      }
      state.mode='playing';$('#choiceScreen').classList.add('hidden');return;
    }
    $('#bossReality').hidden=choiceKind!=='boss';
    const boss=choiceKind==='boss',endless=choiceKind==='endless',resonance=choiceKind==='level'&&currentChoices.every(u=>u.type==='РЕЗОНАНС РАЗЛОМА');$('#choiceKicker').textContent=choiceKind==='totem'?'ПРОБУЖДЕНИЕ ТОТЕМА':endless?'БЕСКОНЕЧНЫЙ РАЗЛОМ':boss?(pendingChests>1?'ПОБЕДА  //  СУНДУКОВ '+pendingChests:'СЕРДЦЕ ПОВЕРЖЕННОГО БОССА'):resonance?'ОБЫЧНЫЕ УЛУЧШЕНИЯ ИСЧЕРПАНЫ':pendingLevels>1?`ЕЩЁ ВЫБОРОВ: ${pendingLevels}`:`УРОВЕНЬ ${state.stats.level}`;
    $('#choiceTitle').textContent=choiceKind==='totem'?'ВЫБЕРИ СВОЁ ПРОКЛЯТИЕ':endless?'ПРИМИ ФИНАЛЬНЫЙ ТОТЕМ':boss?'ВЫБЕРИ УНИКАЛЬНУЮ РЕЛИКВИЮ':resonance?'РЕЗОНАНС РАЗЛОМА':'ВЫБЕРИ УСИЛЕНИЕ';
    $('#choiceSubtitle').textContent=isTotemChoice(choiceKind)?'Бонусы опыта от тотемов складываются. Часть сверх 20% делится пополам.':boss?'Эти реликвии невозможно получить при обычном повышении уровня.':resonance?'Каждый выбор усиливает билд, но одновременно повышает здоровье и скорость врагов.':`Оружие ${equippedWeaponIds().length}/${WEAPON_SLOT_LIMIT} · предметы ${equippedItemIds().length}/${ITEM_SLOT_LIMIT}. Повторный выбор повышает ранг.`;
    renderSoloChoiceCards();updateSoloChoiceActions();$('#choiceScreen').classList.remove('hidden');audio.tone(boss?760:540,.18,'triangle',.04);
  }
  function soloChoiceAction(action){
    if(state.mode!=='choice'||$('#choiceScreen').inert||choiceKind!=='level')return;const forge=forgeState();
    if(action==='reroll'&&forge.rerolls>0){forge.rerolls--;choiceActionMode='';const old=currentChoices.map(u=>u.id),next=getChoices('level',{consumeKept:false,exclude:old});currentChoices=next.length?next:getChoices('level',{consumeKept:false});renderSoloChoiceCards();updateSoloChoiceActions();audio.tone(330,.1,'triangle',.025);return;}
    if(action==='banish'&&forge.banishes>0){choiceActionMode=choiceActionMode==='banish'?'':'banish';updateSoloChoiceActions();return;}
    if(action==='hold'&&forge.holds>0){choiceActionMode=choiceActionMode==='hold'?'':'hold';updateSoloChoiceActions();return;}
    if(action==='blood'){const cost=Math.max(1,Math.ceil(state.stats.maxHp*.2));if(state.hardcore||forge.bloodTrades>=3||state.stats.hp<=cost)return;state.stats.hp-=cost;state.stats.damageTaken+=cost;forge.bloodTrades++;pendingLevels++;updateSoloChoiceActions();updateUI(true);toast(`<b>КРОВАВАЯ ПЕРЕКОВКА</b> · ещё один выбор за ${cost} HP`,'#ff3f68');}
  }
  function pickChoice(i) {
    if(state.mode!=='choice'||$('#choiceScreen').inert||$('#choiceScreen').classList.contains('hidden')||!currentChoices[i])return;const u=currentChoices[i];
    if(choiceKind==='level'&&choiceActionMode){const forge=forgeState();if(['ЭВОЛЮЦИЯ','РЕЗОНАНС РАЗЛОМА'].includes(u.type)&&choiceActionMode==='banish'){toast(u.type==='ЭВОЛЮЦИЯ'?'Эволюцию нельзя изгнать — она уже заслужена':'Резонанс нельзя изгнать — это бесконечная поздняя ветка','#63ffb0');choiceActionMode='';updateSoloChoiceActions();return;}if(choiceActionMode==='banish'&&forge.banishes>0){forge.banishes--;if(!forge.banished.includes(u.id))forge.banished.push(u.id);toast(`<b>${u.name}</b> изгнано до конца забега`,'#ff708b');}else if(choiceActionMode==='hold'&&forge.holds>0){forge.holds--;forge.kept=u.id;toast(`<b>${u.name}</b> сохранено до следующего уровня`,'#63ffb0');}choiceActionMode='';currentChoices=getChoices('level',{consumeKept:false,exclude:[u.id]});renderSoloChoiceCards();updateSoloChoiceActions();return;}
    const pickedKind=choiceKind;if(!applyChoiceItem(u,pickedKind)){toast('Свободных слотов для нового усиления нет','#ff708b');currentChoices=getChoices(pickedKind,{consumeKept:false,exclude:[u.id]});renderSoloChoiceCards();return;}
    $('#choiceScreen').classList.add('hidden');updateSlots();toast(pickedChoiceMessage(u,pickedKind),rarityStyle[u.rarity].color);audio.tone(isTotemChoice(pickedKind)?105:460+i*90,.16,isTotemChoice(pickedKind)?'sawtooth':'square',.04);
    state.balance?.events.push({type:'choice',time:Number(state.time.toFixed(2)),level:state.stats.level,kind:pickedKind,id:u.id,rank:choiceLevel(u,pickedKind),evolution:u.type==='ЭВОЛЮЦИЯ'});
    if(pickedKind==='level'&&pendingLevels>0)pendingLevels--;
    if(pickedKind==='boss'&&pendingChests>0)pendingChests--;
    if(pendingChests>0)setTimeout(()=>openChoice('boss',true),90);
    else if(pendingLevels>0)setTimeout(()=>openChoice('level',true),90);
    else{pendingLevels=0;pendingChests=0;state.mode='playing';}
  }
  function isCoop(){return coopNet.mode==='host'||coopNet.mode==='guest';}
  function isCoopHost(){return coopNet.mode==='host';}
  function choiceData(u,kind){
    const r=rarityStyle[u.rarity],lvl=choiceLevel(u,kind);
    return{id:u.id,name:u.name,icon:u.icon,type:u.type,rarity:u.rarity,rarityLabel:r.label,color:r.color,desc:u.desc(),levelText:isTotemChoice(kind)?(lvl?`СТУПЕНЬ ${lvl} → ${lvl+1}`:'АКТИВИРОВАТЬ'):(lvl?`УРОВЕНЬ ${lvl} → ${lvl+1}`:'НОВОЕ ОТКРЫТИЕ')};
  }
  function compactChoiceMeta(){const forge=forgeState();return{forge:{...forge,banished:[...(forge.banished||[])]},hp:state.stats.hp,maxHp:state.stats.maxHp,hardcore:state.hardcore};}
  function renderCompactChoice(kind,choices,remote=false,mode='',meta=null){
    
    const boss=kind==='boss'||kind==='chest',endless=kind==='endless';$('#coopChoiceKicker').textContent=kind==='totem'?'ПРОБУЖДЕНИЕ ТОТЕМА':endless?'БЕСКОНЕЧНЫЙ РАЗЛОМ':boss?'РЕЛИКВИЯ БОССА':'НОВЫЙ УРОВЕНЬ';
    $('#coopChoicePanel strong').textContent=kind==='totem'?'ВЫБЕРИ ПРОКЛЯТИЕ':endless?'ФИНАЛЬНЫЙ ТОТЕМ':boss?'ВЫБЕРИ УНИКАЛЬНУЮ РЕЛИКВИЮ':mode==='banish'?'ВЫБЕРИ, ЧТО ИЗГНАТЬ':mode==='hold'?'ВЫБЕРИ, ЧТО СОХРАНИТЬ':'ВЫБЕРИ УСИЛЕНИЕ';
    $('#coopChoiceCards').innerHTML=choices.map((u,i)=>`<button class="coop-choice-card" data-index="${i}" style="--rarity:${u.color}"><kbd>${i+1}</kbd><span>${u.icon}</span><div><b>${u.name}</b><small>${u.desc}</small><em>${u.levelText}</em></div></button>`).join('');
    $$('.coop-choice-card').forEach(card=>card.addEventListener('click',()=>remote?sendGuestChoice(Number(card.dataset.index)):pickCompactChoice(Number(card.dataset.index))));
    const actions=$('#coopChoiceActions');actions.classList.toggle('hidden',kind!=='level');if(kind==='level'){const forge=meta?.forge||forgeState(),maxHp=meta?.maxHp??state.stats.maxHp,hp=meta?.hp??state.stats.hp,hardcore=meta?.hardcore??state.hardcore,cost=Math.max(1,Math.ceil(maxHp*.2));actions.querySelector('[data-choice-action="reroll"]').textContent=`↻ ${forge.rerolls}`;actions.querySelector('[data-choice-action="banish"]').textContent=mode==='banish'?'ИЗГНАНИЕ…':`⊘ ${forge.banishes}`;actions.querySelector('[data-choice-action="hold"]').textContent=mode==='hold'?'СОХРАНЕНИЕ…':`▣ ${forge.holds}`;actions.querySelector('[data-choice-action="blood"]').textContent=`♥−${cost}`;actions.querySelector('[data-choice-action="reroll"]').disabled=forge.rerolls<=0;actions.querySelector('[data-choice-action="banish"]').disabled=forge.banishes<=0;actions.querySelector('[data-choice-action="hold"]').disabled=forge.holds<=0;actions.querySelector('[data-choice-action="blood"]').disabled=hardcore||forge.bloodTrades>=3||hp<=cost;}
    $('#coopChoicePanel').classList.remove('hidden');audio.tone(boss?720:540,.12,'triangle',.025);
  }
  function openCompactChoice(kind='level'){
    const actor=actorById(activeActorId);if(state.mode!=='playing'||!actor||actor.choice)return;
    kind=kind==='chest'?'boss':kind;choiceKind=kind;currentChoices=getChoices(kind,{consumeKept:true});
    if(!currentChoices.length){if(kind==='level')pendingLevels=0;if(kind==='boss')pendingChests=0;if(kind==='totem')actor.pendingTotems=0;if(kind==='endless')actor.pendingEndless=0;return;}
    const choices=currentChoices.map(u=>choiceData(u,kind));actor.choice={kind,ids:choices.map(u=>u.id),mode:''};
    if(actor.local)renderCompactChoice(kind,choices);else sendCoop({type:'choice-offer',actorId:actor.id,kind,choices,mode:'',meta:compactChoiceMeta()});
  }
  function requestChoice(kind='level'){
    if(!isCoopHost()){openChoice(kind);return;}
    const actor=actorById(activeActorId);if(!actor)return;
    if(kind==='totem')actor.pendingTotems=(actor.pendingTotems||0)+1;
    if(!actor.choice)openCompactChoice(kind);
  }
  function applyCompactChoice(actor,index){
    if(!actor?.choice)return;let picked=null,pickedKind=actor.choice.kind,reforged=false;
    withActor(actor,()=>{
      const u=findChoiceItem(actor.choice.ids[index],pickedKind);if(!u)return;const forge=forgeState();
      if(pickedKind==='level'&&actor.choice.mode){if(['ЭВОЛЮЦИЯ','РЕЗОНАНС РАЗЛОМА'].includes(u.type)&&actor.choice.mode==='banish'){actor.choice.mode='';reforged=true;return;}if(actor.choice.mode==='banish'&&forge.banishes>0){forge.banishes--;if(!forge.banished.includes(u.id))forge.banished.push(u.id);}else if(actor.choice.mode==='hold'&&forge.holds>0){forge.holds--;forge.kept=u.id;}actor.choice.mode='';actor.choice.ids=getChoices('level',{consumeKept:false,exclude:[u.id]}).map(item=>item.id);reforged=true;return;}
      if(!applyChoiceItem(u,pickedKind))return;picked=u;if(pickedKind==='totem')actor.pendingTotems=Math.max(0,(actor.pendingTotems||0)-1);if(pickedKind==='endless')actor.pendingEndless=Math.max(0,(actor.pendingEndless||0)-1);
      if(pickedKind==='level')pendingLevels=Math.max(0,pendingLevels-1);if(pickedKind==='boss')pendingChests=Math.max(0,pendingChests-1);
      actor.choice=null;currentChoices=[];
    });
    if(reforged){resendActorChoice(actor);return;}
    if(!picked)return;
    if(actor.local){$('#coopChoicePanel').classList.add('hidden');$('#coopChoicePanel').classList.remove('waiting');updateSlots();toast(pickedChoiceMessage(picked,pickedKind),rarityStyle[picked.rarity].color);}else sendCoop({type:'event',event:'choice-picked',actorId:actor.id});
    audio.tone(isTotemChoice(pickedKind)?105:460+index*90,.12,isTotemChoice(pickedKind)?'sawtooth':'square',.025);
    const next=actor.pendingEndless>0?'endless':actor.pendingTotems>0?'totem':actor.pendingChests>0?'boss':actor.pendingLevels>0?'level':'';
    if(next)setTimeout(()=>withActor(actor,()=>openCompactChoice(next)),70);
  }
  function compactChoiceAction(actor,action){
    if(!actor?.choice||actor.choice.kind!=='level')return;withActor(actor,()=>{const forge=forgeState();if(action==='reroll'&&forge.rerolls>0){forge.rerolls--;const old=actor.choice.ids,choices=getChoices('level',{consumeKept:false,exclude:old});actor.choice.ids=(choices.length?choices:getChoices('level',{consumeKept:false})).map(u=>u.id);actor.choice.mode='';}else if(action==='banish'&&forge.banishes>0)actor.choice.mode=actor.choice.mode==='banish'?'':'banish';else if(action==='hold'&&forge.holds>0)actor.choice.mode=actor.choice.mode==='hold'?'':'hold';else if(action==='blood'){const cost=Math.max(1,Math.ceil(state.stats.maxHp*.2));if(state.hardcore||forge.bloodTrades>=3||state.stats.hp<=cost)return;state.stats.hp-=cost;state.stats.damageTaken+=cost;forge.bloodTrades++;pendingLevels++;}});resendActorChoice(actor);
  }
  function pickCompactChoice(index){if(!isCoopHost())return;const actor=coopActors.find(item=>item.local);applyCompactChoice(actor,index);}
  function sendGuestChoice(index){
    if(coopNet.mode!=='guest'||$('#coopChoicePanel').classList.contains('hidden'))return;sendCoop({type:'choice',index});$$('.coop-choice-card').forEach(card=>card.disabled=true);$('#coopChoicePanel').classList.add('hidden');$('#coopChoicePanel').classList.add('waiting');
  }
  function resendActorChoice(actor){if(!actor?.choice)return;withActor(actor,()=>{const choices=actor.choice.ids.map(id=>findChoiceItem(id,actor.choice.kind)).filter(Boolean).map(item=>choiceData(item,actor.choice.kind));if(actor.local)renderCompactChoice(actor.choice.kind,choices,false,actor.choice.mode||'');else sendCoop({type:'choice-offer',actorId:actor.id,kind:actor.choice.kind,choices,mode:actor.choice.mode||'',meta:compactChoiceMeta()});});}
  $('#choiceActions').addEventListener('click',event=>{const button=event.target.closest('[data-choice-action]');if(button)soloChoiceAction(button.dataset.choiceAction);});
  $('#coopChoiceActions').addEventListener('click',event=>{const button=event.target.closest('[data-choice-action]');if(!button)return;const action=button.dataset.choiceAction;if(coopNet.mode==='guest')sendCoop({type:'choice-action',action});else compactChoiceAction(coopActors.find(actor=>actor.local),action);});

  // ---------- Enemies, attacks and progression ----------
  const ENEMY_TYPES = {
    grunt:{hp:22,speed:2.45,damage:10,size:.85,color:[.85,.12,.28,1],xp:1},
    runner:{hp:15,speed:4.2,damage:8,size:.62,color:[1,.42,.12,1],xp:1},
    brute:{hp:95,speed:1.55,damage:9.5,size:1.32,color:[.55,.12,.78,1],xp:4},
    swarm:{hp:9,speed:3.25,damage:6,size:.43,color:[.95,.18,.58,1],xp:1},
    titan:{hp:290,speed:1.25,damage:15,size:1.75,color:[.2,.75,.66,1],xp:12},
    charger:{hp:30,speed:2.7,damage:16,size:.76,color:[1,.3,.08,1],xp:2},
    shooter:{hp:38,speed:2.05,damage:13,size:.76,color:[.42,.2,1,1],xp:2},
    warden:{hp:135,speed:1.42,damage:21,size:1.25,color:[.14,.55,.92,1],xp:5},
    splitter:{hp:54,speed:2.15,damage:13,size:.96,color:[.92,.16,.68,1],xp:3},
    burrower:{hp:58,speed:3.15,damage:18,size:.82,color:[.95,.34,.08,1],xp:3},
    phaser:{hp:52,speed:3.45,damage:15,size:.78,color:[.58,.24,1,1],xp:3},
    standard:{hp:112,speed:1.85,damage:13,size:1.08,color:[1,.63,.08,1],xp:5},
    absorber:{hp:148,speed:1.62,damage:20,size:1.22,color:[.12,.58,.9,1],xp:6}
  };
  const ENEMY_NAMES={grunt:'РЯДОВОЙ РАЗЛОМА',runner:'БЕГУН',brute:'ГРОМИЛА',swarm:'ТВАРЬ РОЯ',titan:'ТИТАН',charger:'ТАРАН',shooter:'СТРЕЛОК',warden:'ЗНАМЕНОСЕЦ',splitter:'ДЕЛИТЕЛЬ',burrower:'ПОДКОПЩИК',phaser:'ФАЗОВЫЙ ОХОТНИК',standard:'ЗНАМЕНОСЕЦ',absorber:'ПОГЛОТИТЕЛЬ'};
  const BOSS_ARCHETYPES = {
    breaker:{name:'РАЗРЫВАТЕЛЬ БЕЗДНЫ',type:'titan',color:[1,.15,.5,1],health:1,speed:1,size:1,canDash:true,canWave:true,canVolley:true},
    worm:{name:'ЧЕРВЬ БЕЗДНЫ',type:'burrower',color:[1,.38,.06,1],health:.92,speed:1.18,size:1.18,canDash:false,canWave:false,canVolley:false},
    architect:{name:'АРХИТЕКТОР РАЗЛОМА',type:'warden',color:[.22,.58,1,1],health:1.12,speed:.88,size:1.08,canDash:false,canWave:false,canVolley:true},
    swarmking:{name:'КОРОЛЬ РОЯ',type:'splitter',color:[1,.12,.72,1],health:.96,speed:1.08,size:1.12,canDash:false,canWave:true,canVolley:false},
    mirror:{name:'ЗЕРКАЛЬНЫЙ ТИТАН',type:'phaser',color:[.72,.35,1,1],health:1.04,speed:1.12,size:1.15,canDash:true,canWave:false,canVolley:false}
  };
  const ELITE_AFFIXES = [
    {id:'armored',name:'БРОНИРОВАННЫЙ',color:[.45,.72,1,1]},
    {id:'relentless',name:'НЕУДЕРЖИМЫЙ',color:[1,.58,.09,1]},
    {id:'vampiric',name:'ВАМПИРИЧЕСКИЙ',color:[1,.08,.23,1]},
    {id:'volatile',name:'ВЗРЫВАЮЩИЙСЯ',color:[.58,.25,1,1]}
  ];
  const VOLATILE_AFFIX_CHANCE=.25*.35,NON_VOLATILE_ELITE_AFFIXES=ELITE_AFFIXES.filter(affix=>affix.id!=='volatile'),VOLATILE_ELITE_AFFIX=ELITE_AFFIXES.find(affix=>affix.id==='volatile');
  function pickEliteAffix(){const roll=gameRandom();if(roll<VOLATILE_AFFIX_CHANCE)return VOLATILE_ELITE_AFFIX;return NON_VOLATILE_ELITE_AFFIXES[Math.min(NON_VOLATILE_ELITE_AFFIXES.length-1,Math.floor((roll-VOLATILE_AFFIX_CHANCE)/(1-VOLATILE_AFFIX_CHANCE)*NON_VOLATILE_ELITE_AFFIXES.length))];}
  const NET_ENEMY_TYPES=Object.keys(ENEMY_TYPES),NET_AFFIXES=ELITE_AFFIXES.map(affix=>affix.id),NET_BOSS_KINDS=Object.keys(BOSS_ARCHETYPES);
  const NET_COLORS=[COLORS.cyan,COLORS.violet,COLORS.amber,COLORS.green,COLORS.white,COLORS.red,COLORS.pink];
  const NET_FX_WEAPONS=['',...Object.keys(WEAPON_INFO),'riftScar','corpseFire','reflected'];
  const NET_PROJECTILE_KINDS=['','saw','drone','boomerang','needle','nanite','reflected','shard'],NET_ZONE_KINDS=['pulse','frost','meteor','gravity','firetrail','blast','storm','riftScar','mine','mortar','seismic','katana','enemyWarning','enemyBlast','enemyTrap','flamethrower'];
  const netRound=value=>Math.round((Number(value)||0)*100)/100;
  function netColorIndex(color){let direct=NET_COLORS.indexOf(color);if(direct>=0)return direct;let best=0,distance=Infinity;for(let i=0;i<NET_COLORS.length;i++){const candidate=NET_COLORS[i],score=(candidate[0]-(color?.[0]||0))**2+(candidate[1]-(color?.[1]||0))**2+(candidate[2]-(color?.[2]||0))**2;if(score<distance){distance=score;best=i;}}return best;}
  function netVisible(items,origin,limit,range=54,priority=()=>false){const range2=range*range,important=[],near=[];for(const item of items){if(priority(item)){important.push(item);continue;}const distance=dist2(item,origin);if(distance<range2)near.push([distance,item]);}near.sort((a,b)=>a[0]-b[0]);return important.concat(near.slice(0,Math.max(0,limit-important.length)).map(entry=>entry[1])).slice(0,limit);}
  function packEnemy(e){const flags=(e.elite?1:0)|(e.boss?2:0)|(e.miniboss?4:0)|(e.absorbActive?8:0);return[e.nid,netRound(e.x),netRound(e.z),Math.max(0,NET_ENEMY_TYPES.indexOf(e.type)),netRound(e.size),flags,Math.max(0,NET_AFFIXES.indexOf(e.affix)+1),Math.max(0,Math.round(e.hp)),Math.max(1,Math.round(e.maxHp)),e.shieldHits||0,netRound(e.chargeWindup),netRound(Math.min(.06,e.hit||0)),netRound(e.burrowWindup),netRound(e.bossDashWindup),netRound(e.bossWaveWindup),e.bossKind?Math.max(0,NET_BOSS_KINDS.indexOf(e.bossKind)+1):0,e.copiedWeapon?Math.max(0,Object.keys(WEAPON_INFO).indexOf(e.copiedWeapon)+1):0];}
  function unpackEnemy(row){const type=NET_ENEMY_TYPES[row[3]]||'grunt',flags=row[5]||0,affix=row[6]?NET_AFFIXES[row[6]-1]:'',affixInfo=ELITE_AFFIXES.find(item=>item.id===affix),bossKind=row[15]?NET_BOSS_KINDS[row[15]-1]:'',bossInfo=BOSS_ARCHETYPES[bossKind],copiedWeapon=row[16]?Object.keys(WEAPON_INFO)[row[16]-1]:'';return{nid:row[0],x:row[1],z:row[2],type,size:row[4],elite:Boolean(flags&1),boss:Boolean(flags&2),miniboss:Boolean(flags&4),absorbActive:Boolean(flags&8),affix,affixColor:affixInfo?.color||COLORS.white,bossKind,bossName:bossInfo?.name||'',copiedWeapon,color:flags&2?(bossInfo?.color||COLORS.pink):flags&4?(type==='warden'?[.18,.6,1,1]:[.92,.16,.68,1]):ENEMY_TYPES[type].color,hp:row[7],maxHp:row[8],shieldHits:row[9]||0,chargeWindup:row[10]||0,hit:row[11]||0,burrowWindup:row[12]||0,bossDashWindup:row[13]||0,bossWaveWindup:row[14]||0,seed:(row[0]%997)/37,dead:false};}
  const packProjectile=p=>[netRound(p.x),netRound(p.z),netRound(p.y),netRound(p.vx),netRound(p.vz),netRound(p.size),netColorIndex(p.color),Math.max(0,NET_PROJECTILE_KINDS.indexOf(p.kind||'')),netRound(p.spin),netRound(p.vy),p.aim3d?1:0,NET_FX_WEAPONS.indexOf(p.weapon),p.evolved?1:0,p.returning?1:0];
  const unpackProjectile=row=>({x:row[0],z:row[1],y:row[2],vx:row[3],vz:row[4],size:row[5],color:NET_COLORS[row[6]]||COLORS.cyan,kind:NET_PROJECTILE_KINDS[row[7]]||'',spin:row[8]||0,vy:row[9]||0,aim3d:Boolean(row[10]),weapon:NET_FX_WEAPONS[row[11]],evolved:!!row[12],returning:!!row[13],hit:new Set()});
  const packZone=zone=>[netRound(zone.x),netRound(zone.z),netRound(zone.radius),netRound(zone.life),netRound(zone.max),netColorIndex(zone.color),Math.max(0,NET_ZONE_KINDS.indexOf(zone.kind)),NET_FX_WEAPONS.indexOf(zone.weapon),zone.evolved?1:0,netRound(zone.dir),netRound(zone.width),netRound(zone.arm),netRound(zone.delay),netRound(zone.halfArc),zone.stabilized?1:0];
  const unpackZone=row=>({x:row[0],z:row[1],radius:row[2],life:row[3],max:row[4],color:NET_COLORS[row[5]]||COLORS.cyan,kind:NET_ZONE_KINDS[row[6]]||'pulse',weapon:NET_FX_WEAPONS[row[7]],evolved:!!row[8],dir:row[9],width:row[10],arm:row[11],delay:row[12],halfArc:row[13],stabilized:!!row[14]});
  function lateGamePhase(time=runTime()) { const t=runTimelineTime(time);return t>=1200?2:t>=600?1:0; }
  // Anchors are five timeline minutes apart. Rush shares the milestones, not the spawn clock.
  const WAVE_CURVE = {
    health:[1,2.25,4.4,7.5,11.5,16,21],
    damage:[1,1.14,1.34,1.55,1.77,2,2.24],
    spawn:[2,4,7,10,13,16,18],
    level:[1,17,34,52,68,81,92],
    boss:[1000,7500,26000,70000,155000,325000,470000],
    campBoss:[1000,4900,21000,55000,127000,265000,375000],
    // Five-minute marks on the standard timeline, shared with accelerated runs.
    bossHealthBonus:[.10,.10,.10,.25,.25,.10,.10]
  };
  function curveValue(values,t){
    const step=clamp(t/300,0,6),index=Math.min(5,Math.floor(step));
    return lerp(values[index],values[index+1],step-index);
  }
  function enemyTimeSpeed(time=runTime()){
    const t=runTimelineTime(time);
    return 1+(Math.min(t,1800)/7200+Math.max(0,t-1800)/5400)*(state.difficulty?.scaling??1);
  }
  function enemyGrowth(time=runTime(),tier=state.threatTier){
    const t=runTimelineTime(time),power=state.difficulty?.scaling??1,age=Math.max(0,t-1800);
    const health=curveValue(WAVE_CURVE.health,t)*(1+tier*.009)*(1+age/420)**1.45;
    const damage=curveValue(WAVE_CURVE.damage,t)*(1+tier*.004)*(1+age/900);
    const spawn=curveValue(WAVE_CURVE.spawn,t)+Math.min(14,age/60);
    return {health:1+(health-1)*power,damage:1+(damage-1)*power,
      speed:(1+tier*.008*power)*enemyTimeSpeed(time),spawn:2+(spawn-2)*power};
  }
  function post15Scales(time=runTime()){
    const ramp=clamp((runTimelineTime(time)-600)/1200,0,1)*(state.difficulty?.rift??1);
    return {health:1+.22*ramp,damage:1+.14*ramp,spawn:1+.12*ramp,speed:1+.08*ramp};
  }
  function encounterBusy(){
    return state.skills&&(state.needsCamp||enemies.some(e=>!e.dead&&(e.boss||e.miniboss)));
  }
  function regularSpawnRate(growth,late){
    if(state.overtime||state.finale?.arena)return 0;
    const rate=Math.max(.1,growth.spawn*state.difficulty.spawn*late.spawn);
    return encounterBusy()?rate*.25:rate;
  }
  function scheduledBossTimes(){return CHALLENGES[state.challenge]?.bossRush?[180,480,780,1080,1380,1680]:[300,900,1500];}
  // Keep the warning in game seconds even when the run timeline is accelerated.
  const guardianTimes=[600,1200];
  function nextEncounterTime(){
    if(state.endless)return state.endlessNextBoss;
    return pacedDelay(Math.min(scheduledBossTimes()[state.bossIndex]??Infinity,guardianTimes[state.milestoneIndex]??Infinity));
  }
  function approachingEncounter(){
    if(!state.reality||state.overtime||state.finale)return null;
    const boss=state.endless?state.endlessNextBoss:pacedDelay(scheduledBossTimes()[state.bossIndex]??Infinity);
    const guard=state.endless?Infinity:pacedDelay(guardianTimes[state.milestoneIndex]??Infinity);
    const left=Math.min(guard,boss)-runTime();
    if(!(left>0&&left<=16)||encounterBusy())return null;
    return {left,guardian:guard<boss,strength:1-left/16};
  }
  function markArrival(e){
    const r=state.reality;
    if(!r)return;
    r.arrivals=r.arrivals.filter(p=>state.time-p.at<3);
    r.arrivals.push({x:e.x,z:e.z,at:state.time,guardian:!!e.miniboss});
  }
  function bossHealthBudget(){
    const t=runTimelineTime(),d=state.difficulty,age=Math.max(0,t-1800),challenge=CHALLENGES[state.challenge];
    const bonus=state.skills?curveValue(WAVE_CURVE.bossHealthBonus,t):0;
    const curve=state.skills&&state.challenge!=='ascended'?WAVE_CURVE.campBoss:WAVE_CURVE.boss;
    const base=curveValue(curve,t)*(1+age/480)**1.4;
    const late=clamp((t-600)/1200,0,1);
    return (1000+(base-1000)*(d.scaling??1))*d.health*(d.bossHealth??1)
      *(1+late*((d.rift??1)-1)*.18)*(state.runPace==='rush' ? .62 : 1)*(challenge?.bossScale??1)*(1+bonus);
  }
  function bossActionTempo(time=runTime()){return 1+clamp((runTimelineTime(time)-300)/1200,0,1)*.28;}
  function expectedPlayerLevel(time=runTime()){
    const t=runTimelineTime(time),level=curveValue(WAVE_CURVE.level,t);
    return 1+(level-1)*Math.pow(clamp(state.difficulty?.reward??1,.5,4),.20)+Math.max(0,t-1800)/120;
  }
  function updateAdaptiveScaling(dt){
    const a=state.adaptive;if(!a||!state.stats)return;
    a.sampleClock-=dt;
    if(a.sampleClock<=0){
      a.sampleClock+=2;
      a.expectedLevel=expectedPlayerLevel();
      const behind=clamp((a.expectedLevel-state.stats.level-2)/Math.max(6,a.expectedLevel*.22),0,1);
      const enabled=!state.custom&&!state.hardcore&&!state.endless&&!state.overtime&&state.challenge==='classic'&&!isCoop();
      const near=enabled&&behind>0?enemies.filter(e=>!e.dead&&dist2(player,e)<8**2).length:0;
      const relief=behind*clamp((near-3)/12,0,1);
      a.targetHealth=1-.15*relief;
      a.targetDamage=1-.08*relief;
    }
    const response=1-Math.exp(-dt/10);
    a.health=lerp(a.health,a.targetHealth,response);
    a.damage=lerp(a.damage,a.targetDamage,response);
  }
  function updateBalanceTelemetry(dt){
    const balance=state.balance,s=state.stats;if(!TELEMETRY_ENABLED||!balance||!s)return;balance.activeTime+=dt;if(!player.moving)balance.stationaryTime+=dt;if(dt>0){balance.fpsTotal+=dt;balance.fpsFrames++;}balance.sampleClock-=dt;balance.sampleElapsed+=dt;if(balance.sampleClock>0)return;
    const elapsed=Math.max(.1,balance.sampleElapsed),living=enemies.filter(enemy=>!enemy.dead),near=living.filter(enemy=>dist2(player,enemy)<=8**2).length,contact=living.filter(enemy=>dist2(player,enemy)<=3.2**2).length,ranged=living.filter(enemy=>enemy.type==='shooter').length,elite=living.filter(enemy=>enemy.elite||enemy.boss||enemy.miniboss).length,kills=s.kills||0,damageTaken=s.damageTaken||0,healing=s.healingDone||0,killsPerSecond=Math.max(0,kills-balance.lastKills)/elapsed,incomingDps=Math.max(0,damageTaken-balance.lastDamageTaken)/elapsed,healingPerSecond=Math.max(0,healing-balance.lastHealing)/elapsed,spawned=balance.spawned-balance.lastSpawned,spawnRate=spawned/elapsed;
    balance.samples.push({time:Number(state.time.toFixed(2)),level:s.level,expectedLevel:Number(expectedPlayerLevel().toFixed(2)),levelDelta:Number((s.level-expectedPlayerLevel()).toFixed(2)),dps:Math.round(s.recentDpsTotal||s.lastDps||0),kills,killsPerSecond:Number(killsPerSecond.toFixed(3)),spawned,intervalKills:kills-balance.lastKills,spawnRate:Number(spawnRate.toFixed(3)),killRatio:spawned?Number(((kills-balance.lastKills)/spawned).toFixed(3)):null,enemyCount:living.length,nearEnemies:near,contactEnemies:contact,nearRatio:Number((near/Math.max(1,living.length)).toFixed(3)),rangedEnemies:ranged,eliteEnemies:elite,incomingDps:Number(incomingDps.toFixed(3)),healingPerSecond:Number(healingPerSecond.toFixed(3)),hpRatio:Number((s.hp/Math.max(1,s.maxHp)).toFixed(3)),adaptiveHealth:Number((state.adaptive?.health||1).toFixed(4)),adaptiveDamage:Number((state.adaptive?.damage||1).toFixed(4)),adaptiveSpeed:Number((state.adaptive?.speed||1).toFixed(4)),overtime:state.overtime,lifestealPerSecond:Number((((s.lifestealHealing||0)-(balance.lastLifesteal||0))/elapsed).toFixed(3)),threatTier:state.threatTier,horde:state.hordeRemaining>0||state.hordeDuration>0,bosses:living.filter(enemy=>enemy.boss||enemy.miniboss).length,projectileLoad:projectiles.length+zones.length,stationaryShare:Number((balance.stationaryTime/Math.max(.1,balance.activeTime)).toFixed(3)),fps:Number((balance.fpsFrames/Math.max(.001,balance.fpsTotal)).toFixed(1))});
    while(balance.samples.length>5000)balance.samples.shift();balance.lastKills=kills;balance.lastSpawned=balance.spawned;balance.lastDamageTaken=damageTaken;balance.lastHealing=healing;balance.lastLifesteal=s.lifestealHealing||0;balance.lastX=player.x;balance.lastZ=player.z;balance.sampleClock+=BALANCE_SAMPLE_INTERVAL;balance.sampleElapsed=0;balance.fpsTotal=0;balance.fpsFrames=0;
  }
  function pickEnemyType() {
    const t=runTimelineTime(),phase=lateGamePhase(),antiStatic=t>=360&&(player.stationaryTime||0)>=2.5,pool=[['grunt',phase===2?24:36],['runner',t>100?(phase===2?18:22):0],['brute',t>300?(phase===2?15.3:12.75):0],['swarm',t>480?(phase===2?10:14):0],['titan',t>720?(phase===2?8.5:5.95):0]];
    if(t>=600)pool.push(['charger',phase===2?16:8]);
    if(t>=660)pool.push(['shooter',phase===2?3.4125:1.70625]);
    if(t>=720)pool.push(['warden',phase===2?14:6]);
    if(t>=780)pool.push(['splitter',phase===2?13.6:5.95]);
    if(t>=360)pool.push(['burrower',(phase===2?12:6)*(antiStatic?1.6:1)]);
    if(t>=420)pool.push(['phaser',(phase===2?11:6)*(antiStatic?1.5:1)]);
    if(t>=450)pool.push(['standard',(phase===2?4:2)*(antiStatic?1.4:1)]);
    if(t>=480)pool.push(['absorber',(phase===2?8:4)*(antiStatic?1.35:1)]);
    let roll=gameRandom()*pool.reduce((sum,[,weight])=>sum+weight,0);
    for(const [type,weight] of pool){roll-=weight;if(roll<=0)return type;}
    return'grunt';
  }
  function spawnFocus(){const actors=liveActors();if(!actors.length)return player;return actors[Math.floor(gameRandom()*actors.length)].entity;}
  function closestActor(point){let best=null,bestD=Infinity;for(const actor of liveActors()){const d=dist2(point,actor.entity);if(d<bestD){bestD=d;best=actor;}}return best;}
  function spawnEnemy(type=pickEnemyType(),boss=false,allowElite=true) {
    const a=gameRandom()*TAU,d=type==='burrower'?rand(13,9):rand(35,26),base=ENEMY_TYPES[type];
    const late=post15Scales(),growth=enemyGrowth(),scaling=growth.health*late.health;
    const phase=lateGamePhase(),timeline=runTimelineTime(),adaptive=state.adaptive||{health:1,damage:1,speed:1,eliteBonus:0},lateElite=curveValue([0,.012,.03,.055,.085,.115,.145],timeline),eliteChance=Math.min(.4,lateElite*(state.difficulty.elite??1)*ENEMY_ELITE_SPAWN_RATE);
    const elite=!boss&&allowElite&&(state.challenge==='elite'||gameRandom()<eliteChance),affix=elite?pickEliteAffix():null;
    const difficulty=state.difficulty;
    let hp=base.hp*scaling*(elite?(state.challenge==='elite'?2:3):1)*difficulty.health*(boss?1:adaptive.health||1),size=base.size*(elite?1.38:1)*(boss?2.45:1);
    if(affix?.id==='armored')hp*=1.35;if(elite&&(state.stats?.gildedLure||coopActors.some(actor=>actor.connected&&actor.stats?.gildedLure)))hp*=1.08;
    const focus=spawnFocus(),scalingPower=difficulty.scaling??1,e=acquirePooled('enemy');Object.assign(e,{nid:nextNetId++,spawnedAt:state.time,x:focus.x+Math.cos(a)*d,z:focus.z+Math.sin(a)*d,y:0,type,hp,maxHp:hp,speed:base.speed*(boss ? .936 : 1)*difficulty.speed*(1+state.threatTier*.008*scalingPower)*(affix?.id==='relentless'?1.15:1)*(adaptive.speed||1),damage:base.damage*growth.damage*(elite?1.45:1)*(boss?1.42:1)*difficulty.damage*late.damage*(boss?1:adaptive.damage||1),size,xp:boss?120+timeline*.15:base.xp*(elite?(state.challenge==='elite'?2:4):1),color:boss?COLORS.pink:base.color,elite,affix:affix?.id||'',affixName:affix?.name||'',affixColor:affix?.color||COLORS.white,boss,miniboss:false,dead:false,hit:0,orbitHit:0,slow:0,shieldHits:type==='warden'?(phase===2?3:2):0,rangedAttack:type==='shooter'?rand(3.8,2.4):0,chargeClock:type==='charger'?rand(5,2.8):0,chargeWindup:0,chargeTime:0,burrowWindup:type==='burrower'?1.25:0,absorbActive:type==='absorber',absorbClock:type==='absorber'?rand(4.2,3):0,bossAttack:boss?rand(7,4.8):0,bossShots:0,bossDashClock:boss?rand(10,8):0,bossDashWindup:0,bossDashTime:0,bossWaveClock:boss?rand(13,10):0,bossWaveWindup:0,bossSummonMask:0,bossPhaseInvuln:0,seed:gameRandom()*10});
    placeOnOpenFloor(e,e.x,e.z,Math.max(.3,e.size*.52));enemies.push(e);if(state.balance)state.balance.spawned++;enemySpatialDirty=true;if(e.burrowWindup>0){e.burrowWarning={x:e.x,z:e.z,radius:2.15,life:e.burrowWindup,max:e.burrowWindup,color:COLORS.red,kind:'enemyWarning'};zones.push(e.burrowWarning);}return e;
  }
  function placeEnemy(e,x,z){placeOnOpenFloor(e,x,z,Math.max(.3,e.size*.52));enemySpatialDirty=true;if(e.burrowWarning){e.burrowWarning.x=e.x;e.burrowWarning.z=e.z;}return e;}
  function configureBoss(boss,kind){
    const info=BOSS_ARCHETYPES[kind]||BOSS_ARCHETYPES.breaker,base=ENEMY_TYPES[boss.type],budget=bossHealthBudget(),damageScale=24/base.damage;
    boss.hp=budget*info.health;boss.maxHp=boss.hp;boss.damage*=damageScale;boss.speed*=info.speed;boss.size*=info.size;boss.color=info.color;boss.bossKind=kind;boss.bossName=info.name;boss.bossCanDash=info.canDash;boss.bossCanWave=info.canWave;boss.bossCanVolley=info.canVolley;boss.bossSpecialClock=rand(10,7);boss.bossBudget=budget;boss.copiedWeapon='';placeOnOpenFloor(boss,boss.x,boss.z,Math.max(.3,boss.size*.52));return boss;
  }
  // A spawn wave owns its counter. Overlapping waves finish independently.
  function newEncounter(){
    const total=state.difficulty.bosses;
    state.encounterIndex=(state.encounterIndex||0)+1;
    return {id:state.encounterIndex,total,remaining:total};
  }
  function encounterReward(total){
    const bonus=(total-1)*.25;
    return {xp:1+bonus,secondChest:Math.min(1,bonus)};
  }
  function spawnBoss(forcedKind='',healthMultiplier=1) {
    const order=state.bossOrder?.length?state.bossOrder:NET_BOSS_KINDS,kind=BOSS_ARCHETYPES[forcedKind]?forcedKind:order[state.bossOrderIndex++%order.length]||'breaker',info=BOSS_ARCHETYPES[kind],encounter=newEncounter();let first=null;
    for(let i=0;i<encounter.total;i++){const b=configureBoss(spawnEnemy(info.type,true),kind);b.encounter=encounter;markArrival(b);b.hp*=healthMultiplier;b.maxHp*=healthMultiplier;b.bossHealthMultiplier=healthMultiplier;state.balance?.events.push({type:'boss_spawn',encounter:encounter.id,time:Number(state.time.toFixed(2)),nid:b.nid,kind,name:info.name,copy:i+1,maxHp:Math.round(b.maxHp),budget:Math.round(b.bossBudget),healthMultiplier});if(!first)first=b;}
    const count=state.difficulty.bosses;toast(`<b>${count>1?count+'× ':''}${info.name}</b> вошёл в реальность`,'#ff3f68');shake=1.2;
    if(state.skills)audio.arrive('boss',state.time,!state.endless&&state.bossIndex===0&&state.skills.cycle===1);
    else audio.tone(kind==='worm'?52:kind==='architect'?105:70,.7,'sawtooth',.07,'warning');
    return first;
  }
  function spawnMiniBoss(stage) {
    const encounter=newEncounter(),count=encounter.total,type=stage===0?'warden':'titan';let first=null;
    for(let i=0;i<count;i++){
      const e=spawnEnemy(type,false,false),boost=stage===0?.34:.46;
      e.encounter=encounter;e.miniboss=true;e.elite=true;e.affix=stage===0?'armored':'relentless';e.affixName=stage===0?'БРОНИРОВАННЫЙ':'НЕУДЕРЖИМЫЙ';e.affixColor=stage===0?[.45,.72,1,1]:COLORS.amber;
      const budget=bossHealthBudget();e.hp=budget*boost;e.maxHp=e.hp;e.damage*=1.35/(state.adaptive?.damage||1);e.speed*=1.06;e.size*=1.85;e.xp=stage===0?90:180;e.color=stage===0?[.18,.6,1,1]:[.92,.16,.68,1];e.shieldHits=stage===0?5:2;e.bossAttack=rand(6.8,4.8);e.bossDashClock=rand(12,9);e.bossDashWindup=0;e.bossDashTime=0;e.bossWaveClock=rand(15,12);e.bossWaveWindup=0;e.bossSummonMask=0;e.bossPhaseInvuln=0;e.bossBudget=budget;
      const focus=spawnFocus(),a=gameRandom()*TAU,d=rand(27,22);placeEnemy(e,focus.x+Math.cos(a)*d,focus.z+Math.sin(a)*d);markArrival(e);state.balance?.events.push({type:'miniboss_spawn',encounter:encounter.id,time:Number(state.time.toFixed(2)),nid:e.nid,stage:stage+1,copy:i+1,maxHp:Math.round(e.maxHp),budget:Math.round(budget)});if(!first)first=e;
    }
    if(state.skills)audio.arrive('guardian',state.time);
    shake=1.35;audio.tone(stage===0?78:62,.8,'sawtooth',.075,'warning');return first;
  }
  function fireBossVolley(boss) {
    if(boss.dead)return;const count=boss.miniboss?3:state.threatTier>=10?5:3,aim=Math.atan2(player.z-boss.z,player.x-boss.x),speed=6.5+state.threatTier*.08;
    boss.bossShots++;
    beams.push({x1:boss.x,z1:boss.z,x2:player.x,z2:player.z,life:.22,max:.22,color:COLORS.red});
    for(let i=0;i<count;i++){
      const a=aim+(i-(count-1)/2)*.2;
      spawnEnemyProjectile({x:boss.x,z:boss.z,y:(Number(boss.y)||0)+1.1+boss.size*.35,vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,life:5.5,damage:boss.damage*.42,bossDamage:true,size:.34,color:i===(count-1)/2?COLORS.pink:COLORS.red,spin:Math.random()*TAU});
    }
    burst(boss.x,boss.z,COLORS.red,7,.6);audio.tone(145,.16,'sawtooth',.025,'warning');
  }
  function fireBossRadial(boss,count=12,damage=.34) {
    if(boss.dead)return;const speed=6.2+state.threatTier*.07;
    for(let i=0;i<count;i++){const a=i/count*TAU+boss.seed;spawnEnemyProjectile({x:boss.x,z:boss.z,y:(Number(boss.y)||0)+1+boss.size*.3,vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,life:5,damage:boss.damage*damage,bossDamage:true,size:.29,color:COLORS.red,spin:nativeRandom()*TAU});}
    burst(boss.x,boss.z,COLORS.red,12,.9);audio.tone(92,.22,'sawtooth',.035,'warning');
  }
  function spawnArchitectTraps(boss,target) {
    const count=state.threatTier>=12?5:4;
    for(let i=0;i<count;i++){const a=i/count*TAU+boss.seed,d=i===0?0:rand(4.6,2.1);zones.push({x:target.entity.x+Math.cos(a)*d,z:target.entity.z+Math.sin(a)*d,radius:1.75,life:1.05,max:1.05,color:COLORS.red,kind:'enemyTrap',damage:boss.damage*.72,source:boss.nid});}
    toast('<b>АРХИТЕКТОР</b> · ловушки разлома','#ff3f68');audio.tone(170,.24,'square',.025,'warning');
  }
  function summonSwarmPulse(boss) {
    const count=state.threatTier>=12?12:9;
    for(let i=0;i<count;i++){const minion=spawnEnemy(i%4===0?'runner':'swarm',false,false),a=i/count*TAU+boss.seed,d=rand(5.8,3.2);placeEnemy(minion,boss.x+Math.cos(a)*d,boss.z+Math.sin(a)*d);minion.speed*=1.18;minion.damage*=1.12;}
    burst(boss.x,boss.z,boss.color,18,1.1);audio.tone(125,.32,'sawtooth',.035,'warning');
  }
  function fireMirrorAttack(boss,target) {
    const ranked=Object.entries(target.weapons||{}).filter(([,level])=>level>0).sort((a,b)=>b[1]-a[1]),weapon=ranked[0]?.[0]||'blaster';boss.copiedWeapon=weapon;
    if(['aura','orbit','frost','gravity','firetrail'].includes(weapon)){const count=weapon==='firetrail'?5:3;for(let i=0;i<count;i++){const a=i/count*TAU+boss.seed,d=i?rand(4.5,2.3):0;zones.push({x:target.entity.x+Math.cos(a)*d,z:target.entity.z+Math.sin(a)*d,radius:weapon==='gravity'?2.4:1.8,life:1.15,max:1.15,color:COLORS.red,kind:'enemyTrap',damage:boss.damage*(weapon==='gravity'?.8:.62),source:boss.nid});}}
    else fireBossRadial(boss,weapon==='lightning'?16:weapon==='meteor'?10:12,weapon==='saw'?.42:.34);
    toast(`<b>ЗЕРКАЛО</b> · скопировано: ${WEAPON_INFO[weapon]?.name||weapon}`,'#b96cff');
  }
  function updateBossSpecial(boss,target,dt) {
    if(boss.playerShadow){
      boss.shadowClock-=dt;
      if(boss.shadowClock<=0){fireMirrorAttack(boss,target);boss.shadowClock=5;}
      return false;
    }
    if(!boss.boss||!boss.bossKind||boss.burrowWindup>0)return false;boss.bossSpecialClock=(boss.bossSpecialClock??8)-dt*bossActionTempo();if(boss.bossSpecialClock>0)return false;
    if(boss.bossKind==='devourer'){
      if(boss.bossDashTime>0||boss.bossWaveWindup>0||boss.bossDashWindup>0){boss.bossSpecialClock=.4;return false;}
      const turn=boss.castIndex||0;
      boss.castIndex=turn+1;
      if(!boss.stage){
        if(turn%2)fireBossRadial(boss,14,.34);
        else spawnArchitectTraps(boss,target);
      }else if(boss.stage===2)fireBossRadial(boss,12,.32);
      else{
        // The fracture crosses the player's current position. Its direction is fixed at cast time.
        const a=Math.atan2(target.entity.z-boss.z,target.entity.x-boss.x);
        const axes=boss.stage===3?[a,a+Math.PI/2]:[a];
        for(const axis of axes)for(let i=-6;i<=6;i++){
          if(!i&&axis!==a)continue;
          const x=target.entity.x+Math.cos(axis)*i*2.7,z=target.entity.z+Math.sin(axis)*i*2.7;
          if(Math.hypot(x,z)>state.finale.radius)continue;
          zones.push({x,z,radius:1.55,life:1.35,max:1.35,kind:'enemyTrap',source:boss.nid,
            damage:boss.damage*.55,color:COLORS.red,fracture:true});
        }
        audio.tone(138,.4,'sawtooth',.04,'warning');
      }
      boss.bossSpecialClock=boss.stage===3?5:6.5;
      return false;
    }
    if(boss.bossKind==='worm'){
      const a=gameRandom()*TAU,d=rand(5.8,3.5);
      if(!relocate(boss,target.entity.x+Math.cos(a)*d,target.entity.z+Math.sin(a)*d,Math.max(.3,boss.size*.52))){
        boss.bossSpecialClock=2;
        return false;
      }
      boss.burrowWindup=1.2;boss.bossBurrowAttack=true;boss.burrowWarning={x:boss.x,z:boss.z,radius:2.6,life:1.2,max:1.2,color:COLORS.red,kind:'enemyWarning'};zones.push(boss.burrowWarning);boss.bossSpecialClock=rand(8.5,6.8);return true;
    }
    if(boss.bossKind==='architect')spawnArchitectTraps(boss,target);
    else if(boss.bossKind==='swarmking')summonSwarmPulse(boss);
    else if(boss.bossKind==='mirror')fireMirrorAttack(boss,target);
    boss.bossSpecialClock=boss.bossKind==='swarmking'?rand(9.5,7.5):rand(10.5,8);return false;
  }
  function fireEnemyShot(e) {
    const aim=Math.atan2(player.z-e.z,player.x-e.x),count=lateGamePhase()===2?2:1,speed=7.2+state.threatTier*.06;
    for(let i=0;i<count;i++){
      const a=aim+(i-(count-1)/2)*.16;
      spawnEnemyProjectile({x:e.x+Math.cos(a)*(e.size+.25),z:e.z+Math.sin(a)*(e.size+.25),y:(Number(e.y)||0)+.85+e.size*.4,vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,life:5,damage:e.damage*.58,size:.25,color:COLORS.red,spin:Math.random()*TAU});
    }
    beams.push({x1:e.x,z1:e.z,x2:player.x,z2:player.z,life:.12,max:.12,color:COLORS.red});
  }
  function summonBossReinforcements(boss,phase) {
    const swarm=boss.bossKind==='swarmking',lateExtra=Math.floor(clamp((runTimelineTime()-600)/900,0,1)*4),count=(phase===1?6:8)+(swarm?6:0)+lateExtra,types=swarm?['swarm','swarm','runner','splitter']:boss.bossKind==='architect'?['warden','absorber','shooter']:runTimelineTime()>=480?['runner','charger','phaser','burrower','warden']:['runner','brute','charger'];
    for(let i=0;i<count;i++){
      const minion=spawnEnemy(types[i%types.length],false,false),affix=pickEliteAffix(),a=i/count*TAU+boss.seed,d=rand(7,4);
      placeEnemy(minion,boss.x+Math.cos(a)*d,boss.z+Math.sin(a)*d);minion.elite=true;minion.affix=affix.id;minion.affixName=affix.name;minion.affixColor=affix.color;minion.hp*=2.2;minion.maxHp=minion.hp;minion.damage*=1.25;minion.size*=1.12;minion.xp*=4;
    }
    burst(boss.x,boss.z,COLORS.red,22,1.25);toast(`<b>ФАЗА БОССА ${phase}</b> · элитная свита вошла в бой`,'#ff3f68');shake=1.05;audio.tone(72,.55,'sawtooth',.055,'warning');
  }
  function triggerBossPhase(boss,phase){
    if(boss.bossKind==='devourer'){
      if(boss.dead||phase!==boss.stage+1||phase>3)return false;
      const f=state.finale;
      f.stage=boss.stage=phase;f.changedAt=state.time;
      boss.bossPhaseInvuln=1.1;boss.bossSpecialClock=2.3;
      boss.bossCanDash=phase===3;
      boss.bossCanWave=phase!==2;
      boss.bossDashTime=boss.bossDashWindup=boss.bossWaveWindup=0;
      boss.bossDashClock=6;boss.bossWaveClock=5;boss.bossAttack=4;
      if(phase===2){
        const echo=spawnEnemy('phaser',false,false);
        const a=Math.atan2(player.z,player.x);
        placeEnemy(echo,-10*Math.cos(a),-10*Math.sin(a));
        Object.assign(echo,{playerShadow:true,shadowClock:1.6,hp:boss.maxHp*.06,maxHp:boss.maxHp*.06,
          size:1.12,damage:boss.damage*.7,speed:boss.speed*1.35});
        burst(echo.x,echo.z,COLORS.violet,18,1.3);
      }
      if(phase===3){
        for(const e of enemies)if(e.playerShadow&&!e.dead){e.dead=true;clearTargetLocksForEnemy(e);}
        enemyProjectiles=[];for(const z of zones)if(z.kind?.startsWith('enemy')){z.exploded=true;z.life=0;}
      }
      audio.tone(90-phase*14,.9,'sawtooth',.065,'warning');
      toast('<b>'+finalPhases[phase].toUpperCase()+'</b> · '+[0,75,50,25][phase]+'%','#ff9768');
      return true;
    }
    const bit=phase===1?1:2;if(boss.dead||(boss.bossSummonMask&bit))return false;boss.bossSummonMask|=bit;boss.bossPhaseInvuln=rand(1,.7);summonBossReinforcements(boss,phase);return true;
  }
  function fireBossShockwave(boss) {
    const radius=7.2;zones.push({x:boss.x,z:boss.z,radius,life:.36,max:.36,color:COLORS.red,kind:'enemyBlast'});
    for(const actor of liveActors()){
      const dx=actor.entity.x-boss.x,dz=actor.entity.z-boss.z,d=Math.hypot(dx,dz)||1;if(d>radius)continue;
      withActor(actor,()=>hurtPlayer(boss.damage*.62,boss));moveWithObstacles(actor.entity,dx/d*3.4,dz/d*3.4,.52);
    }
    burst(boss.x,boss.z,COLORS.red,28,1.45);shake=1.25;audio.tone(58,.42,'sawtooth',.07,'warning');
  }
  function applyDifficulty(mults) {
    const d=state.difficulty;
    for(const key of ['spawn','health','damage','speed'])if(mults[key])d[key]*=mults[key];
    for(const e of enemies){
      if(e.dead)continue;
      if(mults.health){e.hp*=mults.health;e.maxHp*=mults.health;}
      if(mults.damage)e.damage*=mults.damage;
      if(mults.speed)e.speed*=mults.speed;
    }
    shake=.9;updateUI(true);
  }
  function burst(x,z,color,count=5,power=1) {
    const visualRand=(a=1,b=0)=>b+nativeRandom()*(a-b);for(let i=0;i<count;i++){const a=nativeRandom()*TAU,s=visualRand(5,1.5)*power,p=acquirePooled('particle');p.x=x;p.z=z;p.y=visualRand(1.3,.2);p.vx=Math.cos(a)*s;p.vz=Math.sin(a)*s;p.vy=visualRand(5,1);p.life=visualRand(.65,.25);p.max=.65;p.size=visualRand(.25,.08)*power;p.color=color;particles.push(p);}
  }
  const compactCombatNumber=new Intl.NumberFormat('ru-RU',{notation:'compact',maximumFractionDigits:1});
  function acquireCombatTextNode(){let node=combatTextNodePool.pop();if(!node){node=document.createElement('span');node.append(document.createElement('b'),document.createElement('small'));}return node;}
  function releaseCombatTextEntry(entry){const node=entry?.node;if(!node)return;node.remove();node.className='combat-text';node.removeAttribute('style');if(combatTextNodePool.length<32)combatTextNodePool.push(node);}
  function clearCombatTexts(){for(const entry of combatTexts)releaseCombatTextEntry(entry);combatTexts.length=0;combatTextBuckets.clear();}
  function combatTextLabel(type,amount,critical=false){const value=compactCombatNumber.format(Math.max(0,Math.round(amount)));if(type==='heal')return`+${value}`;if(type==='incoming')return`−${value}`;if(type==='blocked')return`◆ ${value}`;return critical?`✦ ${value}`:value;}
  function spawnCombatText(bucket){
    if(!combatNumbersEnabled||!combatTextLayer||state.mode==='menu')return;const priority=bucket.priority||1,maxVisible=28;
    if(combatTexts.length>=maxVisible){let weakest=0;for(let i=1;i<combatTexts.length;i++)if(combatTexts[i].priority<combatTexts[weakest].priority||combatTexts[i].priority===combatTexts[weakest].priority&&combatTexts[i].age>combatTexts[weakest].age)weakest=i;if(combatTexts[weakest].priority>priority)return;releaseCombatTextEntry(combatTexts[weakest]);combatTexts.splice(weakest,1);}
    const node=acquireCombatTextNode(),value=node.children[0],detail=node.children[1];node.className=`combat-text ${bucket.type}${bucket.critical?' critical':''}`;value.textContent=combatTextLabel(bucket.type,bucket.amount,bucket.critical);if(bucket.hits>1||bucket.type==='blocked'){detail.textContent=bucket.type==='blocked'?'БЛОК':`×${bucket.hits}`;detail.style.display='';}else{detail.textContent='';detail.style.display='none';}combatTextLayer.append(node);
    combatTexts.push({node,x:bucket.x,z:bucket.z,y:bucket.y,type:bucket.type,critical:bucket.critical,priority,age:0,life:bucket.critical?1.05:bucket.type==='incoming'?.92:.78,drift:(nativeRandom()-.5)*18});
  }
  function queueCombatText(type,x,z,y,amount,key,critical=false,priority=1){
    if(!combatNumbersEnabled||!Number.isFinite(amount)||amount<.05||state.mode==='menu')return;const bucketKey=`${type}:${key}`,existing=combatTextBuckets.get(bucketKey);
    if(existing){existing.amount+=amount;existing.hits++;existing.x=lerp(existing.x,x,.3);existing.z=lerp(existing.z,z,.3);existing.y=Math.max(existing.y,y);existing.critical=existing.critical||critical;existing.priority=Math.max(existing.priority,priority);return;}
    if(combatTextBuckets.size>=80)combatTextBuckets.delete(combatTextBuckets.keys().next().value);
    combatTextBuckets.set(bucketKey,{type,x,z,y,amount,hits:1,critical,priority,delay:type==='heal'?.24:critical?.075:.14});
  }
  function queueEnemyDamageText(enemy,amount,critical){
    if(!enemy||dist2(enemy,player)>30**2)return;const important=critical||enemy.boss||enemy.miniboss,key=important?enemy.nid:`${Math.round(enemy.x/2.6)}:${Math.round(enemy.z/2.6)}`;queueCombatText('damage',enemy.x,enemy.z,(enemy.y||0)+Math.max(.9,enemy.size*2.05),amount,key,critical,critical?4:enemy.boss||enemy.miniboss?3:1);
  }
  function updateCombatTexts(dt){if(!combatNumbersEnabled)return;for(const [key,bucket] of combatTextBuckets){bucket.delay-=dt;if(bucket.delay<=0){combatTextBuckets.delete(key);spawnCombatText(bucket);}}for(let i=combatTexts.length-1;i>=0;i--){const entry=combatTexts[i];entry.age+=dt;if(entry.age>=entry.life){releaseCombatTextEntry(entry);combatTexts.splice(i,1);}}}
  function renderCombatTexts(){
    if(!combatNumbersEnabled||!combatTextLayer)return;for(const entry of combatTexts){const point=projectTargetPoint(entry.x,entry.y,entry.z);if(!point){entry.node.style.opacity='0';continue;}const progress=clamp(entry.age/entry.life,0,1),fadeIn=clamp(progress/.12,0,1),fadeOut=1-clamp((progress-.68)/.32,0,1),scale=entry.critical?1.08+.5*Math.sin(Math.min(1,progress*4)*Math.PI):1+(1-progress)*.08;entry.node.style.left=`${point.x}px`;entry.node.style.top=`${point.y}px`;entry.node.style.opacity=String(fadeIn*fadeOut);entry.node.style.transform=`translate(-50%,-50%) translate(${entry.drift*progress}px,${-44*progress}px) scale(${scale})`;entry.node.style.zIndex=String(Math.round(1000-point.depth*100));}
  }
  function lifestealRate(s){return s.lifesteal+(state.hero==='berserker'&&s.hp<=s.maxHp*.5 ? .0015 : 0);}
  function lifestealLimit(s,rate=lifestealRate(s)){return rate>0?s.maxHp*Math.min(.05,.012+rate*4.75):0;}
  function healthRegen(s){return s.regen+s.maxHp*(s.regenFraction||0);}
  function healPlayer(amount){const s=state.stats,before=s.hp;s.hp=Math.min(s.maxHp,s.hp+Math.max(0,amount));if(state.rebuildingGear)return 0;const healed=Math.max(0,s.hp-before);s.healingDone=(s.healingDone||0)+healed;if(healed>.05)queueCombatText('heal',player.x,player.z,1.95,healed,activeActorId||'player',false,2);return healed;}
  function gainXP(amount) {
    const s=state.stats,sk=state.skills,previousLevel=s.level;
    // Scale each fragment by the current level's XP requirement. A large
    // pickup may cross several thresholds with different denominators.
    let start=s.xp/s.xpNeed;
    s.xp+=amount*s.xpMult;
    while(s.xp>=s.xpNeed){
      s.xp-=s.xpNeed;s.level++;s.xpNeed=xpNeedForLevel(s.level);
      if(sk)grantGearXp(sk,100*(1-start));
      else pendingLevels++;
      start=0;
      s.forgeWeapons=[];if(s.pocketForge&&s.level%5===0){const pool=Object.keys(state.weapons).filter(id=>state.weapons[id]>0);for(let i=pool.length-1;i>0;i--){const j=Math.floor(gameRandom()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}s.forgeWeapons=pool.slice(0,Math.min(s.pocketForge,pool.length));if(s.forgeWeapons.length)toast(`<b>КАРМАННАЯ КУЗНИЦА</b> · ${s.forgeWeapons.map(id=>WEAPON_INFO[id].name).join(', ')} +1 уровень`,'#ffbd3d');}if(s.levelPower&&s.level%5===0)s.levelPowerBonus=(s.levelPowerBonus||0)+s.baseDamage*s.levelPower*.02;if(state.hero==='gambler'&&s.level%8===0&&s.gamblerMilestone<12)applyGamblerMilestone();if(s.levelHeal)healPlayer((5+s.maxHp*.05)*s.levelHeal);}
    if(sk){
      grantGearXp(sk,100*(s.xp/s.xpNeed-start));
      showGearRanks(sk);
      if(s.level>previousLevel)audio.play('level');
    }
    if(pendingLevels>0&&state.mode==='playing'){
      if(isCoopHost())requestChoice('level');
      else if(!pendingChests)openChoice('level');
    }
  }
  function applyGamblerMilestone(){
    const s=state.stats,blessings=[()=>{s.damageMult+=s.baseDamage*.12;return'+12% базового урона'},()=>{s.fireRate*=1.1;return'+10% темпа атак'},()=>{s.crit+=.08;return'+8% критического шанса'},()=>{s.projectiles++;return'+1 снаряд'}],curses=[()=>{if(!state.hardcore){s.maxHp=Math.max(20,s.maxHp*.94);s.hp=Math.min(s.hp,s.maxHp);}return'−6% максимального HP'},()=>{s.armor=Math.max(-20,s.armor-6);return'−6 брони'},()=>{s.speed*=.95;return'−5% скорости'},()=>{s.pickup*=.85;return'−15% радиуса сбора'}],blessing=blessings[Math.floor(gameRandom()*blessings.length)](),curse=curses[Math.floor(gameRandom()*curses.length)]();s.gamblerMilestone=(s.gamblerMilestone||0)+1;toast(`<b>БРОСОК АЗАРТНИКА</b> · ${blessing}<br><small>${curse}</small>`,'#ffbd3d');
  }
  function dropGem(e,xpScale=1) {
    let value=e.xp*xpScale*ENEMY_XP_RATE*state.difficulty.reward*(state.xpPace||1);if(gameRandom()<.035)value*=5;
    const gem=acquirePooled('gem');placeOnOpenFloor(gem,e.x,e.z,.22,4);gem.y=.35;gem.value=value;gem.vx=rand(2,-2);gem.vz=rand(2,-2);gem.color=value>=5?COLORS.amber:COLORS.cyan;gem.life=60;gems.push(gem);
  }
  function dropConsumable(e) {
    const s=state.stats,baseChance=Math.min(CONSUMABLE_CHANCE_CAP,CONSUMABLE_BASE_CHANCE*(1+s.dropLuck));
    const chance=e.boss||e.miniboss?CONSUMABLE_CHANCE_CAP:Math.min(CONSUMABLE_CHANCE_CAP,baseChance*(e.elite?1.5:1));
    if(gameRandom()>chance)return;
    const roll=gameRandom();let type=roll<.32?'magnet':roll<.55?'speed':roll<.75?'double':roll<.88?'heal':'immortal';
    const consumable=acquirePooled('consumable'),x=e.x+rand(.8,-.8),z=e.z+rand(.8,-.8);placeOnOpenFloor(consumable,x,z,.36,5);consumable.y=.55;consumable.type=type;consumable.life=28;consumable.seed=Math.random()*TAU;consumables.push(consumable);
  }
  function activateConsumable(type) {
    const c=CONSUMABLES[type],s=state.stats;
    if(type==='heal')healPlayer(s.maxHp*.35);
    else state.buffs[type]=Math.max(state.buffs[type]||0,timedBuffDuration(c.duration));
    if(type==='magnet')for(const g of gems){g.life=Math.max(g.life,5);}
    toast(`<b>${c.name}</b> — ${c.desc}`,c.color);burst(player.x,player.z,type==='double'?COLORS.violet:type==='immortal'?COLORS.amber:COLORS.cyan,16,1.2);
    if(type==='heal')audio.play('heal');
    else if(type==='immortal')audio.play('shield');
    else audio.tone(610,.2,'triangle',.045);
  }
  function killProcCoefficient(source){if(source==='flamethrower')return .35;if(NON_RECURSIVE_SOURCES.has(source))return 0;if(['firetrail','storm','voidPressure','mines','mortar','seismic'].includes(source))return .35;return 1;}
  function killEnemy(e,source='unknown',angle=0,crit=false) {
    if(e.dead)return;const wasLocked=player.lockedTargetNid===e.nid;e.dead=true;leaveBlood(e,angle,crit,source);clearTargetLocksForEnemy(e);const s=state.stats,procCoefficient=killProcCoefficient(source);s.kills++;s.killsBySource=s.killsBySource||{};s.killsBySource[source]=(s.killsBySource[source]||0)+1;
    // Capture completion before kill procs can recursively kill another copy.
    const fight=e.encounter;
    const finished=(e.boss||e.miniboss)&&(!fight||--fight.remaining===0);
    const reward=finished?encounterReward(fight?.total||1):null;
    if(!fight||finished)dropGem(e,reward?.xp??1);
    dropConsumable(e);burst(e.x,e.z,e.boss||e.miniboss?COLORS.amber:e.elite?COLORS.violet:COLORS.white,e.boss||e.miniboss?32:e.elite?16:5,e.boss||e.miniboss?2:1);
    if(finished){if(state.skills)state.needsCamp=true;else nextReality(e);}
    if((e.boss||e.miniboss)&&state.balance)state.balance.events.push({type:e.boss?'boss_kill':'miniboss_kill',encounter:fight?.id,remaining:fight?.remaining,time:Number(state.time.toFixed(2)),nid:e.nid,kind:e.bossKind||e.type,name:e.bossName||e.type,ttk:Number(Math.max(0,state.time-(e.spawnedAt??state.time)).toFixed(2)),source});
    if(state.hero==='duelist'&&wasLocked){state.buffs.duelist=Math.max(state.buffs.duelist,5);toast('<b>ДУЭЛЬ ЗАВЕРШЕНА</b> · скорость и критический шанс усилены','#dcefff');}
    if(state.hero==='necromancer'&&s.kills%35===0){heroUnits.push({kind:'minion',owner:activeActorId,x:e.x,z:e.z,life:30,max:30,attackClock:.2,seed:gameRandom()*TAU});s.heroActivations=(s.heroActivations||0)+1;while(heroUnits.filter(unit=>unit.kind==='minion'&&unit.owner===activeActorId).length>8)heroUnits.splice(heroUnits.findIndex(unit=>unit.kind==='minion'&&unit.owner===activeActorId),1);burst(e.x,e.z,COLORS.violet,9,.65);}
    if(state.hero==='pyromancer'&&e.burnTime>0&&source!=='pyroblast'&&gameRandom()<.30){const radius=3;zones.push({owner:activeActorId,x:e.x,z:e.z,radius,life:.38,max:.38,color:COLORS.amber,kind:'pulse'});for(const other of enemyCandidates(e.x,e.z,radius))if(!other.dead&&dist2(e,other)<radius*radius)damageEnemy(other,18+(s.level*.25),'pyroblast',false);}
    if(state.hero==='voidwalker'&&zones.some(zone=>zone.owner===activeActorId&&zone.kind==='gravity'&&dist2(zone,e)<zone.radius*zone.radius))state.cooldowns.gravity=Math.max(0,state.cooldowns.gravity-.32);
    if(e.type==='splitter'&&!e.summoned){const count=e.elite?5:3;for(let i=0;i<count;i++){const child=spawnEnemy('swarm',false,false),a=i/count*TAU+gameRandom()*.35;placeEnemy(child,e.x+Math.cos(a)*(e.size+.4),e.z+Math.sin(a)*(e.size+.4));child.summoned=true;child.xp=.5;}burst(e.x,e.z,COLORS.violet,10,.8);}
    if(e.affix==='volatile'&&!e.miniboss){const count=8;for(let i=0;i<count;i++){const a=i/count*TAU,offset=e.size+.45;spawnEnemyProjectile({x:e.x+Math.cos(a)*offset,z:e.z+Math.sin(a)*offset,y:.55,vx:Math.cos(a)*6.4,vz:Math.sin(a)*6.4,life:3.5,damage:e.damage*.38,size:.23,color:COLORS.red,spin:Math.random()*TAU});}burst(e.x,e.z,COLORS.red,18,1.25);}
    if(s.feedback&&procCoefficient>0){const limit=.3+s.feedback*.12,available=Math.max(0,limit-(s.feedbackCutUsed||0)),cut=Math.min(.012*s.feedback*procCoefficient,available);if(cut>0){s.feedbackCutUsed=(s.feedbackCutUsed||0)+cut;for(const k in state.cooldowns)state.cooldowns[k]=Math.max(0,state.cooldowns[k]-cut);}}
    if(s.blood&&s.kills%200===0){healPlayer(4*s.blood);s.bloodBonus=Math.min(s.baseDamage*.25*s.blood,s.bloodBonus+s.baseDamage*.015*s.blood);toast(`<b>КРОВАВАЯ БАТАРЕЯ</b> · базовый урон +${Math.round(s.bloodBonus/s.baseDamage*100)}%`,'#ff3f68');}
    if(s.thermoSiphon&&e.burnTime>0&&s.thermoHealClock<=0){healPlayer(s.maxHp*.008*s.thermoSiphon);s.thermoHealClock=1;}
    if(s.soulCollector&&e.elite&&!e.boss&&!e.miniboss)s.soulCharges=Math.min(30,(s.soulCharges||0)+s.soulCollector);
    const special=e.elite||e.miniboss||e.boss||!['grunt','runner','brute','swarm'].includes(e.type);if(s.cleanupProtocol&&special){s.cleanupStacks=Math.min(5,(s.cleanupStacks||0)+1);s.cleanupTimer=4;}
    if(source==='nanoswarm'&&hasEvolution('nanoswarm')&&projectiles.filter(p=>p.owner===activeActorId&&p.kind==='nanite').length<20&&gameRandom()<.35)spawnNanite(e.x,e.z,activeActorId,9+weaponLevel('nanoswarm')*1.8,3+Math.floor(weaponLevel('nanoswarm')/4),true);
    const novaThreshold=Math.max(12,30-s.killNova*3);if(s.killNova)s.killNovaProgress=(s.killNovaProgress||0)+procCoefficient;
    if(s.killNova&&s.killNovaProgress>=novaThreshold){s.killNovaProgress-=novaThreshold;
      const radius=areaRadius(4+s.killNova*.7);zones.push({owner:activeActorId,x:player.x,z:player.z,radius,life:.38,max:.38,color:COLORS.green,kind:'pulse'});
      for(const other of enemyCandidates(player.x,player.z,radius))if(!other.dead&&dist2(player,other)<radius*radius)damageEnemy(other,18+s.killNova*11,'killnova',false);
    }
    if(s.corpseFire&&procCoefficient>0&&gameRandom()<Math.min(.7,s.corpseFire*.10*procCoefficient)){
      const duration=zoneDuration(1.8+s.corpseFire*.25);zones.push({owner:activeActorId,x:e.x,z:e.z,radius:areaRadius(1.15+s.corpseFire*.08),life:duration,max:duration,color:COLORS.cyan,kind:'firetrail',weapon:'corpseFire',damage:(5+s.corpseFire*2.5)*(1+s.burnPower*.20),tick:0});
    }
    if(e.elite&&!e.boss&&!e.miniboss&&state.challenge!=='elite'&&gameRandom()<.35){const gem=acquirePooled('gem');placeOnOpenFloor(gem,e.x,e.z,.22,4);gem.y=.4;gem.value=6*state.xpPace*state.difficulty.reward;gem.vx=0;gem.vz=0;gem.color=COLORS.violet;gem.life=60;gems.push(gem);}
    if(e.boss||e.miniboss)s.soulCharges=0;
    if(finished){
      let chests=0;
      if(state.skills&&e.miniboss){
        state.skills.guardianBonus+=2;
      }else if(state.skills&&e.bossKind==='devourer'){
        // The next gear rebuild happens when leaving the first endless camp.
        state.relics[devourerRelic.id]=1;
      }else{
        chests=reward.secondChest>0&&gameRandom()<reward.secondChest?2:1;
      }
      state.balance?.events.push({type:'encounter_clear',time:Number(state.time.toFixed(2)),encounter:fight?.id,total:fight?.total||1,xpScale:reward.xp,chests});
      if(isCoopHost()){for(const actor of liveActors()){withActor(actor,()=>healPlayer(state.stats.maxHp*.35));actor.pendingChests++;setTimeout(()=>{if(state.mode==='playing'&&!actor.choice)withActor(actor,()=>openCompactChoice('boss'))},260);}}
      else{healPlayer(s.maxHp*.35);pendingChests+=chests;}
    }
  }
  function damageEnemy(e,amount,source='normal',canCrit=true,preScaled=false,impact=null) {
    const bossLike=e.boss||e.miniboss;if(e.dead||e.burrowWindup>0||bossLike&&e.bossPhaseInvuln>0)return 0;const s=state.stats,fireSource=['firetrail','flamethrower','flamethrowerBurn','corpseFire','pyroblast'].includes(source);let crit=canCrit&&gameRandom()<s.crit+(state.buffs.duelist>0?.25:0)+(riftwalkerActive()?.25:0);
    const missing=1-s.hp/s.maxHp,crowd=enemies.length>100?1+s.crowdPower*.10:1,bossMult=bossLike?1+s.bossSlayer*.15:1;
    let dmg=preScaled?amount:amount*(s.damageMult+s.bloodBonus+(s.levelPowerBonus||0))*(1+missing*s.desperation*.12)*crowd*bossMult*doubleBuffMultiplier();if(!preScaled&&PROJECTILE_DAMAGE_SOURCES.has(source))dmg*=s.projectileDamage||1;const weaponFamily=DAMAGE_SOURCE_WEAPON[source];if(weaponFamily)dmg*=1+(s.riftWeaponPower?.[weaponFamily]||0);
    if(!preScaled){if(state.hero==='berserker')dmg*=1+Math.floor(missing*10)*.06;if(state.hero==='duelist')dmg*=player.lockedTargetNid===e.nid?1.35:.9;if(state.hero==='pyromancer'){if(fireSource){e.pyroBurnStacks=Math.min(5,(e.pyroBurnStacks||0)+1);e.burnTime=Math.max(e.burnTime||0,1.1);dmg*=1+(e.pyroBurnStacks-1)*.12;}else dmg*=.8;}if(state.hero==='voidwalker'&&zones.some(zone=>zone.owner===activeActorId&&zone.kind==='gravity'&&dist2(zone,e)<zone.radius*zone.radius))dmg*=1.25;if(riftwalkerActive())dmg*=1.18;}
    if(!preScaled){if(anchorActive())dmg*=1+s.hunterAnchor*.08;if(s.bloodContract&&s.hp>=s.maxHp-.01)dmg*=1.1;if(AREA_DAMAGE_SOURCES.has(source)&&s.blackPowder)dmg*=1+s.blackPowder*.15;if(e.slow>0&&s.cryoCapillary)dmg*=1+s.cryoCapillary*.04*(bossLike?.5:1);if(e.burnTime>0&&s.thermoSiphon&&!['firetrail','flamethrower','flamethrowerBurn','corpseFire'].includes(source))dmg*=1+s.thermoSiphon*.05;if(bossLike&&s.soulCharges)dmg*=1+s.soulCharges*.005;
      if(s.pursuitMark&&!NON_RECURSIVE_SOURCES.has(source)){if(s.pursuitTarget!==e.nid){s.pursuitTarget=e.nid;s.pursuitTime=0;}dmg*=1+Math.min(.2,(s.pursuitTime||0)*.04*s.pursuitMark);}}
    if(crit)dmg*=s.critMult;
    if(s.execute&&!bossLike&&e.hp/e.maxHp<=s.execute)dmg=e.hp+1;
    if(!bossLike&&e.type==='phaser'){const target=closestActor(e);if(target&&dist2(e,target.entity)>5.5**2)dmg*=.55;}
    if(!bossLike&&e.type!=='standard'&&activeStandards.some(standard=>!standard.dead&&dist2(e,standard)<8.2**2))dmg*=.72;
    if(e.affix==='armored')dmg*=.62;
    if(e.shieldHits>0&&dmg>e.maxHp*.08){e.shieldHits--;dmg=Math.min(dmg,e.maxHp*.08);burst(e.x,e.z,[.45,.72,1,1],7,.65);}if(bossLike){const softCap=e.maxHp*(e.boss?BOSS_DAMAGE_SOFT_CAP:MINIBOSS_DAMAGE_SOFT_CAP);if(dmg>softCap)dmg=softCap*(2-Math.exp(1-dmg/softCap));}
    let phase=0;
    if(e.bossKind==='devourer'){
      const gate=e.maxHp*(3-e.stage)/4;
      if(e.stage<3&&e.hp-dmg<=gate){dmg=Math.max(0,e.hp-gate);phase=e.stage+1;}
    }else if(bossLike){const first=e.maxHp*.7,second=e.maxHp*.35;if(!(e.bossSummonMask&1)&&e.hp>first&&e.hp-dmg<=first){dmg=Math.min(dmg,e.hp-first);phase=1;}else if(e.bossSummonMask&1&&!(e.bossSummonMask&2)&&e.hp>second&&e.hp-dmg<=second){dmg=Math.min(dmg,e.hp-second);phase=2;}}
    const dealt=Math.min(dmg,Math.max(0,e.hp));e.hp-=dealt;e.hit=.09;s.damageDone+=dealt;s.damageBySource=s.damageBySource||{};s.damageBySource[source]=(s.damageBySource[source]||0)+dealt;if(TELEMETRY_ENABLED){s.overkillPrevented=(s.overkillPrevented||0)+Math.max(0,dmg-dealt);s.recentDamage=s.recentDamage||{};s.recentDamage[source]=(s.recentDamage[source]||0)+dealt;s.dpsWindow=(s.dpsWindow||0)+dealt;}if(crit)s.criticalHits=(s.criticalHits||0)+1;queueEnemyDamageText(e,dealt,crit);if(phase)triggerBossPhase(e,phase);
    if(crit&&s.critExplosion&&source!=='critburst'){
      burst(e.x,e.z,COLORS.amber,4,.7);const radius=areaRadius(2+s.critExplosion*.35),share=.07+.03*s.critExplosion;
      for(const other of enemyCandidates(e.x,e.z,radius))if(other!==e&&!other.dead&&dist2(e,other)<radius*radius)damageEnemy(other,dealt*share,'critburst',false,true);
    }
    if(dealt>0&&s.dischargeCap&&!NON_RECURSIVE_SOURCES.has(source)){s.dischargeHits=(s.dischargeHits||0)+1;const threshold=Math.max(15,27-s.dischargeCap*2);if(s.dischargeHits>=threshold){s.dischargeHits-=threshold;let from=e;for(const other of nearestEnemies(e.x,e.z,7,3,[e])){damageEnemy(other,dealt*.28,'discharge',false,true);beams.push({x1:from.x,z1:from.z,x2:other.x,z2:other.z,life:.12,max:.12,color:COLORS.cyan,kind:'lightning'});from=other;}}}
    if(dealt>0&&s.unstableDuplicator&&!NON_RECURSIVE_SOURCES.has(source)&&gameRandom()<Math.min(.4,s.unstableDuplicator*.04)&&e.hp>0)damageEnemy(e,dealt*.60,'unstableDuplicate',false,true);
    const drain=lifestealRate(s);
    if(drain>0&&dealt>0&&s.hp>0&&s.hp<s.maxHp){
      const cap=lifestealLimit(s,drain);
      const efficiency=preScaled?.25:AREA_DAMAGE_SOURCES.has(source)?.4:1;
      const available=Math.max(0,cap-s.lifestealWindow);
      const healed=healPlayer(Math.min(dealt*drain*efficiency,available));
      s.lifestealWindow+=healed;
      s.lifestealHealing=(s.lifestealHealing||0)+healed;
    }
    if(!e.dead&&(e.hp<=0||dealt>0)){
      const origin=impact||player;
      const angle=Number.isFinite(origin.vx)&&Number.isFinite(origin.vz)
        ?Math.atan2(origin.vz,origin.vx):Math.atan2(e.z-origin.z,e.x-origin.x);
      if(e.hp<=0)killEnemy(e,source,angle,crit);
      else if(dist2(e,player)<40**2)abyss.hit(state.time,e,angle,crit,weaponFamily);
    }
    return dealt;
  }
  function hurtPlayer(raw,e,bossDamage=false) {
    if(state.needsCamp&&!enemies.some(e=>!e.dead&&(e.boss||e.miniboss)))return;
    if(actorById(activeActorId)?.debugGod||state.invuln>0||state.buffs.immortal>0||state.mode!=='playing')return;const s=state.stats;
    if(s.shield>0){audio.play('shield');s.shield--;s.shieldClock=6;s.damageBlocked=(s.damageBlocked||0)+raw;queueCombatText('blocked',player.x,player.z,2.05,raw,activeActorId||'player',false,4);state.invuln=.35;toast(`<b>ЩИТ ПОГЛОТИЛ УДАР</b> · зарядов ${s.shield}/${s.shieldMax}`,'#38f3ff');burst(player.x,player.z,COLORS.cyan,8,.7);if(state.hero==='guardian'&&s.shield===0){const radius=5.2;zones.push({owner:activeActorId,x:player.x,z:player.z,radius,life:.48,max:.48,color:COLORS.cyan,kind:'pulse'});for(const enemy of enemyCandidates(player.x,player.z,radius))if(!enemy.dead&&dist2(player,enemy)<radius*radius)damageEnemy(enemy,22+s.level*.3,'guardianNova',false);toast('<b>КОНТРВОЛНА СТРАЖА</b> · щит разрушен','#38f3ff');}return;}
    if(s.shieldMax)s.shieldClock=6;
    if(state.hero==='berserker')raw*=1.15;
    const mitigated=raw*100/(100+s.armor),bossHit=bossDamage||Boolean(e&&(e.boss||e.miniboss));
    const damage=!state.hardcore&&bossHit?Math.min(mitigated,s.maxHp*BOSS_SINGLE_HIT_CAP):mitigated;
    if(actorById(activeActorId)?.local)abyss.hurt(state.time);const armorBlocked=Math.max(0,raw-damage);s.hp-=damage;s.damageTaken+=damage;s.damageBlocked=(s.damageBlocked||0)+armorBlocked;queueCombatText('incoming',player.x,player.z,2.08,damage,activeActorId||'player',false,5);if(armorBlocked>=Math.max(1,raw*.15))queueCombatText('blocked',player.x,player.z,1.72,armorBlocked,`${activeActorId||'player'}:armor`,false,3);s.resonanceStacks=Math.floor((s.resonanceStacks||0)/2);state.invuln=.45;shake=Math.min(1.1,shake+.5);$('#damageFlash').style.opacity='.75';setTimeout(()=>$('#damageFlash').style.opacity='0',80);audio.play('hit');
    if(s.emergencyTeleport&&s.hp>0&&s.hp<=s.maxHp*.2&&s.teleportCooldown<=0){const away=e?Math.atan2(player.z-e.z,player.x-e.x):gameRandom()*TAU,distance=5.5+s.emergencyTeleport*.7;burst(player.x,player.z,COLORS.violet,10,.8);relocate(player,player.x+Math.cos(away)*distance,player.z+Math.sin(away)*distance,.52,true);s.teleportCooldown=Math.max(25,45-(s.emergencyTeleport-1)*5);state.invuln=Math.max(state.invuln,.8);burst(player.x,player.z,COLORS.cyan,10,.8);toast('<b>АВАРИЙНЫЙ ТЕЛЕПОРТ</b> · критическая угроза','#38f3ff');}
    if(s.thorns&&e&&s.hp>0)damageEnemy(e,s.thorns*(30+s.level*2+s.maxHp*.1),'thorns',false);
    if(s.hp<=0&&s.revives>0){s.revives--;if(state.skills){
      if(state.skills.spentLives<(state.relics.revive||0))state.skills.spentLives++;
      else state.skills.phoenixSpent=true;
    }s.hp=0;healPlayer(s.maxHp*.6);state.buffs.immortal=4;toast('<b>ЗАПАСНАЯ РЕАЛЬНОСТЬ</b> отменила смерть','#ffbd3d');shake=1.4;}
    else if(s.hp<=0){s.hp=0;endGame(false);}
  }
  function nearestEnemies(x,z,range=99,count=1,exclude=[]) {
    return enemyCandidates(x,z,range).filter(e=>!e.dead&&!exclude.includes(e)&&((e.x-x)**2+(e.z-z)**2)<range*range&&!lineBlockedByObstacle(x,z,e.x,e.z,.08)).sort((a,b)=>((a.x-x)**2+(a.z-z)**2)-((b.x-x)**2+(b.z-z)**2)).slice(0,count);
  }
  function localCombatActor(){return coopActors.find(actor=>actor.local)||coopActors[0]||null}
  function enemyDisplayName(enemy){if(!enemy)return'ПРОТИВНИК';if(enemy.playerShadow)return'ТЕНЬ ГЕРОЯ';if(enemy.boss)return enemy.bossName||BOSS_ARCHETYPES[enemy.bossKind]?.name||'БОСС РАЗЛОМА';if(enemy.miniboss)return'СТРАЖ ПОЗДНЕГО РАЗЛОМА';const base=ENEMY_NAMES[enemy.type]||String(enemy.type||'ПРОТИВНИК').toUpperCase();return enemy.elite&&enemy.affixName?`${enemy.affixName} · ${base}`:base}
  function lockedEnemyForActor(actor=actorById(activeActorId),origin=player,range=Infinity){
    const entity=actor?.entity||player,nid=Math.max(0,Math.floor(Number(entity?.lockedTargetNid)||0));if(!nid)return null;const target=enemies.find(enemy=>enemy.nid===nid&&!enemy.dead);if(!target){entity.lockedTargetNid=0;return null}return dist2(target,origin)<range*range?target:null;
  }
  function actorHasTargetLock(actor=actorById(activeActorId)){return Boolean(Math.max(0,Math.floor(Number((actor?.entity||player)?.lockedTargetNid)||0)))}
  function aimedEnemy(x,z,range=99,actor=actorById(activeActorId)){
    if(actorHasTargetLock(actor)){const target=lockedEnemyForActor(actor,{x,z},range);return target&&!lineBlockedByObstacle(x,z,target.x,target.z,.08)?target:null;}
    return nearestEnemies(x,z,range,1)[0]||null;
  }
  function aimedEnemies(x,z,range=99,count=1,actor=actorById(activeActorId)){
    if(actorHasTargetLock(actor)){const target=lockedEnemyForActor(actor,{x,z},range);return target&&!lineBlockedByObstacle(x,z,target.x,target.z,.08)?Array.from({length:count},()=>target):[]}
    return nearestEnemies(x,z,range,count);
  }
  function updateTargetLockHud(){
    const actor=localCombatActor(),entity=actor?.entity||player,target=['playing','paused','remote','choice'].includes(state.mode)?lockedEnemyForActor(actor,entity,Infinity):null,hud=$('#targetLockHud'),active=Boolean(target);hud.classList.toggle('hidden',!active);document.body.classList.toggle('target-lock-active',active);canvas.dataset.targetMode=active?'locked':'auto';canvas.dataset.targetNid=active?String(target.nid):'';
    if(!target)return;$('#targetLockName').textContent=enemyDisplayName(target);$('#targetLockHp').textContent=`${Math.ceil(target.hp).toLocaleString('ru-RU')} / ${Math.ceil(target.maxHp).toLocaleString('ru-RU')} HP · ПКМ — АВТОРЕЖИМ`;$('#targetLockBar').style.transform=`scaleX(${clamp(target.hp/Math.max(1,target.maxHp),0,1)})`;
  }
  function notifyTargetMode(target){if(target){toast(`<b>ЗАХВАТ ЦЕЛИ</b> · ${enemyDisplayName(target)}<br><small>Направленные атаки сфокусированы · ПКМ — авторежим</small>`,'#38f3ff');audio.init();audio.tone(690,.09,'square',.024)}else{toast('<b>АВТОНАВЕДЕНИЕ</b> · выбрана ближайшая подходящая цель','#a56cff');audio.init();audio.tone(310,.08,'triangle',.02)}}
  function setLocalTarget(target){const actor=localCombatActor(),entity=actor?.entity||player;if(!target||target.dead)return;entity.lockedTargetNid=target.nid;entity.prismTarget=0;entity.prismLock=0;if(coopNet.mode==='guest')sendCoop({type:'target',targetNid:target.nid});notifyTargetMode(target);updateTargetLockHud()}
  function clearLocalTarget(notify=true){const actor=localCombatActor(),entity=actor?.entity||player,had=Boolean(entity?.lockedTargetNid);if(entity){entity.lockedTargetNid=0;entity.prismTarget=0;entity.prismLock=0}if(coopNet.mode==='guest')sendCoop({type:'target',targetNid:0});if(had&&notify)notifyTargetMode(null);updateTargetLockHud()}
  function clearTargetLocksForEnemy(enemy){for(const actor of coopActors){if(actor.entity?.lockedTargetNid!==enemy.nid)continue;actor.entity.lockedTargetNid=0;actor.entity.prismTarget=0;actor.entity.prismLock=0;if(actor.local)toast(`<b>ЦЕЛЬ УНИЧТОЖЕНА</b> · автоприцел восстановлен`,'#63ffb0')}if(!coopActors.length&&player.lockedTargetNid===enemy.nid){player.lockedTargetNid=0;player.prismTarget=0;player.prismLock=0}updateTargetLockHud()}
  function projectTargetPoint(x,y,z){const m=lastViewProjection;if(!m)return null;const cx=m[0]*x+m[4]*y+m[8]*z+m[12],cy=m[1]*x+m[5]*y+m[9]*z+m[13],cz=m[2]*x+m[6]*y+m[10]*z+m[14],cw=m[3]*x+m[7]*y+m[11]*z+m[15];if(cw<=.001)return null;const nx=cx/cw,ny=cy/cw,nz=cz/cw;if(nz< -1||nz>1||Math.abs(nx)>1.15||Math.abs(ny)>1.15)return null;const rect=canvas.getBoundingClientRect();return{x:rect.left+(nx*.5+.5)*rect.width,y:rect.top+(1-(ny*.5+.5))*rect.height,depth:nz}}
  function enemyAtScreen(clientX,clientY){let best=null,bestScore=Infinity,origin=(localCombatActor()?.entity||player);for(const enemy of enemies){if(enemy.dead||lineBlockedByObstacle(origin.x,origin.z,enemy.x,enemy.z,.08))continue;const center=projectTargetPoint(enemy.x,(enemy.y||0)+Math.max(.55,enemy.size*.9),enemy.z),top=projectTargetPoint(enemy.x,(enemy.y||0)+Math.max(1.1,enemy.size*2.05),enemy.z);if(!center)continue;const visualHeight=top?Math.abs(center.y-top.y):0,radius=clamp(visualHeight*1.1+7,16,82),dx=clientX-center.x,dy=clientY-center.y,d2=dx*dx+dy*dy;if(d2>radius*radius)continue;const score=d2/(radius*radius)+center.depth*.025;if(score<bestScore){best=enemy;bestScore=score}}return best}
  function echoCopies() {
    // Echo is read at attack time, so weapons unlocked after the relic inherit
    // it immediately. Values above 100% guarantee copies and roll the remainder.
    const power=Math.max(0,state.stats.echo),guaranteed=Math.floor(power),fraction=power-guaranteed;
    return guaranteed+(gameRandom()<fraction?1:0);
  }
  const AREA_DAMAGE_SOURCES=new Set(['aura','meteor','frost','firetrail','flamethrower','flamethrowerBurn','storm','voidPressure','corpseFire','killnova','critburst','riftScar','mines','mineLink','mortar','seismic','resonance','katana','pyroblast','guardianNova','mimicSpecial']);
  const NON_RECURSIVE_SOURCES=new Set(['critburst','killnova','corpseFire','flamethrower','flamethrowerBurn','thorns','discharge','shardburst','unstableDuplicate','mineLink','riftScar','pyroblast','guardianNova']);
  function weaponLevel(id){return(state.weapons[id]||0)+((state.stats.forgeWeapons||[]).includes(id)?1:0);}
  function anchorActive(){return Boolean(state.stats.hunterAnchor&&player.stationaryTime>=2);}
  function riftwalkerActive(){if(state.hero!=='riftwalker')return false;if(state.map==='normal'||!obstacles.length)return Boolean(player.moving&&(player.inertiaCharge||0)>.8);return nearbyObstacles(player.x,player.z,2.4).some(obstacle=>Math.abs(player.x-obstacle.x)<obstacle.hx+2.1&&Math.abs(player.z-obstacle.z)<obstacle.hz+2.1);}
  function attackSize(){return state.stats.projSize*(anchorActive()?1+state.stats.hunterAnchor*.08:1);}
  function projectileSize(base){return base*attackSize();}
  function areaRadius(base){return base*attackSize()*Math.pow(.94,state.stats.blackPowder||0);}
  function zoneDuration(base){return base*state.stats.duration*Math.pow(1.08,state.stats.riftStabilizer||0);}
  function zoneCooldown(base){return base*(1+(state.stats.riftStabilizer||0)*.05);}
  function spawnStabilizedField({owner=activeActorId,x,z,radius,baseLife,damage,source,color,initialHits=[],slowDuration=0,slowPower=0}){
    if(!(state.stats.riftStabilizer||0))return;const life=zoneDuration(baseLife);zones.push({owner,weapon:source,x,z,radius,life,max:life,color,kind:'pulse',evolved:hasEvolution(source),stabilized:true,damage:damage*.3,source,hit:new Set(initialHits),slowDuration,slowPower});
  }
  function timedBuffStrength(){return Math.max(.6,1-(state.stats.reversedClock||0)*.03);}
  function timedBuffDuration(base){return base*state.stats.duration*Math.pow(1.08,state.stats.reversedClock||0);}
  function speedBuffMultiplier(){return(state.buffs.speed>0?1+.7*timedBuffStrength():1)*(state.buffs.duelist>0?1.25:1)*(riftwalkerActive()?1.12:1);}
  function doubleBuffMultiplier(){return state.buffs.double>0?1+timedBuffStrength():1;}
  function attackRateExtras(){const flywheel=1+(state.stats.inertiaFlywheel||0)*.12*(player.inertiaCharge||0),cleanup=1+(state.stats.cleanupStacks||0)*(state.stats.cleanupProtocol||0)*.02,missing=1-state.stats.hp/Math.max(1,state.stats.maxHp),berserk=state.hero==='berserker'?1+missing*.4:1,chrono=state.hero==='chronomancer'&&enemyCandidates(player.x,player.z,14).some(enemy=>!enemy.dead&&enemy.slow>0&&dist2(enemy,player)<14**2)?1.18:1;return flywheel*cleanup*berserk*chrono;}
  function densestEnemy(range=30){
    if(actorHasTargetLock()){const target=lockedEnemyForActor(actorById(activeActorId),player,range);if(!target)return{target:null,count:0};const count=enemyCandidates(target.x,target.z,4.5).reduce((total,enemy)=>total+(!enemy.dead&&dist2(target,enemy)<4.5**2?1:0),0);return{target,count}}
    const candidates=nearestEnemies(player.x,player.z,range,50);let best=null,bestCount=0;for(const candidate of candidates){let count=0;for(const e of candidates)if(!e.dead&&dist2(candidate,e)<4.5**2)count++;if(count>bestCount){best=candidate;bestCount=count;}}return{target:best,count:bestCount};
  }
  function distanceToSegmentSquared(point,a,b){const dx=b.x-a.x,dz=b.z-a.z,length=dx*dx+dz*dz;if(!length)return dist2(point,a);const t=clamp(((point.x-a.x)*dx+(point.z-a.z)*dz)/length,0,1),x=a.x+dx*t,z=a.z+dz*t;return(point.x-x)**2+(point.z-z)**2;}
  function spawnShardBurst(){
    const rank=state.stats.shardAccumulator;if(!rank)return;const count=8+rank*2,damage=8+rank*5,speed=14*state.stats.projSpeed;for(let i=0;i<count;i++){const a=i/count*TAU;spawnPlayerProjectile({owner:activeActorId,weapon:'shardburst',x:player.x,z:player.z,y:.85,vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,life:1.45,damage,pierce:1+Math.floor(rank/2),size:projectileSize(.16),color:COLORS.white,kind:'shard',noAccumulator:true});}burst(player.x,player.z,COLORS.white,10,.75);
  }
  function storeSparePierce(p){const owner=actorById(p.owner);if(!owner||p.noAccumulator||!owner.stats.shardAccumulator||!(p.pierce>0))return;withActor(owner,()=>{state.stats.shardCharge=(state.stats.shardCharge||0)+Math.min(4,p.pierce);while(state.stats.shardCharge>=20){state.stats.shardCharge-=20;spawnShardBurst();}});}
  function extraProjectileCount(){return Math.max(0,Math.floor(Number(state.stats.projectiles)||1)-1);}
  function fireBlaster() {
    const target=aimedEnemy(player.x,player.z,25);if(!target)return;
    const level=weaponLevel('blaster'),evolved=hasEvolution('blaster'),total=state.stats.projectiles+Math.floor(level/4)+(evolved?2:0),base=Math.atan2(target.z-player.z,target.x-player.x),copies=1+echoCopies();
    for(let copy=0;copy<copies;copy++)for(let i=0;i<total;i++){
      const spread=(i-(total-1)/2)*.105+(copy?rand(.045,-.045):0),a=base+spread,speed=(15+level*.7)*state.stats.projSpeed;
      spawnPlayerProjectile({owner:activeActorId,weapon:'blaster',x:player.x,z:player.z,y:1.05,vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,vy:0,life:2.2,damage:(15+level*4)*(evolved?1.45:1),pierce:state.stats.pierce+Math.floor(level/3)+(evolved?3:0),size:projectileSize((.24+level*.015)*(evolved?1.4:1)),color:evolved?COLORS.green:copy?COLORS.violet:COLORS.cyan});
    }
    burst(player.x,player.z,COLORS.cyan,2,.35);audio.tone(390+level*22,.035,'square',.012,'combat');
  }
  function fireAura() {
    const l=weaponLevel('aura');if(!l)return;const evolved=hasEvolution('aura'),radius=areaRadius((3.1+l*.48)*(evolved?1.45:1)),copies=1+echoCopies(),damage=(16+l*6)*(evolved?1.45:1);
    for(let copy=0;copy<copies;copy++){
      const fieldRadius=radius*(1+copy*.025),color=copy?COLORS.cyan:COLORS.violet,initialHits=[];zones.push({owner:activeActorId,weapon:'aura',evolved,x:player.x,z:player.z,radius:fieldRadius,life:.35+copy*.04,max:.35+copy*.04,color,kind:'pulse'});
      for(const e of enemyCandidates(player.x,player.z,fieldRadius))if(!e.dead&&dist2(player,e)<fieldRadius*fieldRadius){initialHits.push(e.nid);damageEnemy(e,damage,'aura');}
      spawnStabilizedField({x:player.x,z:player.z,radius:fieldRadius,baseLife:.7,damage,source:'aura',color,initialHits});
    }
    audio.tone(180+l*15,.13,'sine',.018,'combat');
  }
  function fireLightning() {
    const l=weaponLevel('lightning');if(!l)return;const evolved=hasEvolution('lightning'),copies=1+echoCopies(),startCount=1+extraProjectileCount();
    const beamCount=beams.length;
    for(let copy=0;copy<copies;copy++){
      const starts=aimedEnemies(player.x,player.z,22,startCount);for(let startIndex=0;startIndex<starts.length;startIndex++){
        let current=starts[startIndex],from={x:player.x,z:player.z};const hit=[],damageScale=startIndex===0?1:.55;
        for(let i=0;current&&i<2+l+state.stats.chainBonus+(evolved?3:0);i++){damageEnemy(current,(21+l*7)*(evolved?1.35:1)*damageScale,'lightning',true,false,from);beams.push({x1:from.x,z1:from.z,x2:current.x,z2:current.z,life:.13+copy*.025,max:.13+copy*.025,color:copy?COLORS.amber:startIndex?COLORS.green:i?COLORS.violet:COLORS.cyan,kind:'lightning',evolved});hit.push(current);from=current;current=nearestEnemies(from.x,from.z,5.5+l*.25,1,hit)[0];}
        if(evolved&&startIndex===0&&hit.length){const anchor=hit[Math.floor(hit.length/2)],duration=zoneDuration(4);zones.push({owner:activeActorId,weapon:'lightning',evolved,x:anchor.x,z:anchor.z,radius:areaRadius(2.5),life:duration,max:duration,color:COLORS.cyan,kind:'storm',damage:8+l*2.5,tick:0});}
      }
    }
    if(beams.length>beamCount)audio.play('lightning');
  }
  function fireMeteor() {
    const l=weaponLevel('meteor');if(!l)return;const evolved=hasEvolution('meteor'),locked=actorHasTargetLock(),baseCount=Math.min(1+Math.floor(l/3)+(evolved?1:0),5),extra=extraProjectileCount(),targets=aimedEnemies(player.x,player.z,28,baseCount+extra),copies=1+echoCopies();
    for(let copy=0;copy<copies;copy++)for(let index=0;index<targets.length;index++){const t=targets[index],delay=(evolved?.62:.85)+copy*.08+index*.018,spread=locked?.30:.85,extraDamage=index>=baseCount?.5:1;zones.push({owner:activeActorId,weapon:'meteor',evolved,x:t.x+rand(spread,-spread),z:t.z+rand(spread,-spread),radius:areaRadius((2.2+l*.28)*(evolved?1.4:1)),life:delay,max:delay,color:index>=baseCount?COLORS.white:copy?COLORS.white:COLORS.amber,kind:'meteor',damage:(40+l*11)*(evolved?1.5:1)*extraDamage});}
  }
  function fireSaw() {
    const l=weaponLevel('saw'),target=aimedEnemy(player.x,player.z,30);if(!l||!target)return;
    const evolved=hasEvolution('saw'),count=1+Math.floor(l/4)+(evolved?1:0)+extraProjectileCount(),base=Math.atan2(target.z-player.z,target.x-player.x),copies=1+echoCopies();
    for(let copy=0;copy<copies;copy++)for(let i=0;i<count;i++){const a=base+(i-(count-1)/2)*.2+(copy?rand(.08,-.08):0),speed=(9+l*.35)*state.stats.projSpeed;
      spawnPlayerProjectile({owner:activeActorId,weapon:'saw',x:player.x,z:player.z,y:.8,vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,life:(2.8+l*.12)*state.stats.duration*(evolved?1.35:1),damage:(26+l*8)*(evolved?1.45:1),pierce:7+l*2+state.stats.pierce+(evolved?24:0),size:projectileSize((.52+l*.045)*(evolved?1.35:1)),color:copy?COLORS.violet:COLORS.green,kind:'saw',spin:0});
    }
    audio.tone(245,.12,'sawtooth',.018,'combat');
  }
  function fireFrost() {
    const l=weaponLevel('frost');if(!l)return;const evolved=hasEvolution('frost'),radius=areaRadius((4+l*.48)*(evolved?1.4:1)),copies=1+echoCopies(),damage=(20+l*6)*(evolved?1.45:1),slowDuration=zoneDuration((2+l*.35)*(evolved?1.45:1)),slowPower=evolved?.72:clamp(.38+l*.03,.38,.62);
    for(let copy=0;copy<copies;copy++){
      const fieldRadius=radius*(1+copy*.03),color=copy?COLORS.violet:COLORS.cyan,initialHits=[];zones.push({owner:activeActorId,weapon:'frost',evolved,x:player.x,z:player.z,radius:fieldRadius,life:.5+copy*.04,max:.5+copy*.04,color,kind:'frost'});
      for(const e of enemyCandidates(player.x,player.z,fieldRadius))if(!e.dead&&dist2(player,e)<fieldRadius*fieldRadius){initialHits.push(e.nid);damageEnemy(e,damage,'frost');e.slow=Math.max(e.slow,slowDuration);e.slowPower=Math.max(e.slowPower||0,slowPower);}
      spawnStabilizedField({x:player.x,z:player.z,radius:fieldRadius,baseLife:1,damage,source:'frost',color,initialHits,slowDuration,slowPower});
    }
    audio.tone(520,.24,'sine',.025,'combat');
  }
  function fireDrones() {
    const l=weaponLevel('drone');if(!l)return;const evolved=hasEvolution('drone'),baseCount=1+Math.floor(l/3)+(state.hero==='engineer'?1:0),count=baseCount+(evolved?Math.ceil(baseCount*.5):0),now=state.time*2.2,copies=1+echoCopies();
    for(let copy=0;copy<copies;copy++)for(let i=0;i<count;i++){const a=now+i/count*TAU,origin={x:player.x+Math.cos(a)*1.7,z:player.z+Math.sin(a)*1.7},target=aimedEnemy(origin.x,origin.z,25);if(!target)continue;
      const aim=Math.atan2(target.z-origin.z,target.x-origin.x),speed=19*state.stats.projSpeed;
      spawnPlayerProjectile({owner:activeActorId,weapon:'drone',x:origin.x,z:origin.z,y:1.35,vx:Math.cos(aim+copy*.025)*speed,vz:Math.sin(aim+copy*.025)*speed,life:1.7,damage:(14+l*3)*(evolved?1.35:1),pierce:1+Math.floor(l/4)+(evolved?2:0),size:projectileSize(.15*(evolved?1.2:1)),color:copy?COLORS.violet:COLORS.amber,kind:'drone'});
    }
    audio.tone(680,.025,'square',.009,'combat');
  }
  function fireGravity() {
    const l=weaponLevel('gravity'),target=aimedEnemy(player.x,player.z,27);if(!l||!target)return;
    const evolved=hasEvolution('gravity'),duration=zoneDuration((2.5+l*.3)*(evolved?1.35:1)),copies=1+echoCopies();
    for(let copy=0;copy<copies;copy++)zones.push({owner:activeActorId,weapon:'gravity',evolved,x:target.x+copy*1.1,z:target.z-copy*.8,radius:areaRadius((3.2+l*.35)*(evolved?1.45:1)),life:duration,max:duration,color:evolved?COLORS.amber:copy?COLORS.cyan:COLORS.violet,kind:'gravity',tick:copy*.04});
    audio.tone(95,.45,'sine',.035,'combat');
  }
  function fireFiretrail() {
    const l=weaponLevel('firetrail');if(!l||!player.moving)return;const evolved=hasEvolution('firetrail'),copies=1+echoCopies(),lanes=copies+(evolved?2:0),dir=player.moveDir??player.dir??0,duration=zoneDuration((2.2+l*.28)*(evolved?1.4:1));
    for(let copy=0;copy<lanes;copy++){
      const side=(copy-(lanes-1)/2)*(evolved?1.05:.8),x=player.x-Math.cos(dir)*.9+Math.cos(dir+Math.PI/2)*side,z=player.z-Math.sin(dir)*.9+Math.sin(dir+Math.PI/2)*side;
      zones.push({owner:activeActorId,weapon:'firetrail',evolved,x,z,radius:areaRadius((1.05+l*.1)*(evolved?1.35:1)),life:duration,max:duration,color:evolved?COLORS.amber:copy?COLORS.violet:COLORS.cyan,kind:'firetrail',damage:(10+l*3.8)*(1+state.stats.burnPower*.20)*(evolved?1.75:1)*(1+.35*(copies-1)),tick:copy*.04});
    }
  }

  function fireRiftLance() {
    const l=weaponLevel('riftlance'),target=aimedEnemy(player.x,player.z,34);if(!l||!target)return;const evolved=hasEvolution('riftlance'),copies=1+echoCopies(),shots=1+extraProjectileCount(),length=30+l*.7,width=projectileSize(.34+l*.035),limit=8+l-1+state.stats.pierce,locked=actorHasTargetLock(),aim=Math.atan2(target.z-player.z,target.x-player.x);
    for(let copy=0;copy<copies;copy++)for(let shot=0;shot<shots;shot++){const fan=locked||shot===0?0:(shot%2?1:-1)*Math.ceil(shot/2)*.075,base=aim+fan+(copy?rand(.045,-.045):0),dx=Math.cos(base),dz=Math.sin(base),beamLength=obstacleRayDistance(player.x,player.z,dx,dz,length,width*.35),end={x:player.x+dx*beamLength,z:player.z+dz*beamLength},hits=[],damageScale=shot===0?1:.5;
      for(const e of enemyCandidates(player.x+dx*beamLength*.5,player.z+dz*beamLength*.5,beamLength*.5+width+4)){if(e.dead)continue;const rx=e.x-player.x,rz=e.z-player.z,forward=rx*dx+rz*dz,side=Math.abs(rx*dz-rz*dx);if(forward>0&&forward<beamLength&&side<width+e.size)hits.push([forward,e]);}
      hits.sort((a,b)=>a[0]-b[0]);for(const [,e] of hits.slice(0,limit))damageEnemy(e,(34+(l-1)*9)*damageScale,'riftlance');beams.push({x1:player.x,z1:player.z,x2:end.x,z2:end.z,life:.16,max:.16,color:shot?COLORS.white:copy?COLORS.violet:COLORS.cyan,kind:'rift',evolved});
      if(evolved&&shot===0&&beamLength>1){const duration=zoneDuration(1.8);for(let i=1;i<=6;i++)zones.push({owner:activeActorId,weapon:'riftScar',evolved,x:player.x+dx*beamLength*i/7,z:player.z+dz*beamLength*i/7,radius:areaRadius(.85+l*.035),life:duration,max:duration,color:COLORS.cyan,kind:'riftScar',damage:4.5+l*1.5,tick:i*.035});}
    }audio.tone(310,.11,'sawtooth',.02,'combat');
  }
  function fireBoomerang() {
    const l=weaponLevel('boomerang'),target=aimedEnemy(player.x,player.z,30);if(!l||!target)return;const evolved=hasEvolution('boomerang'),count=(evolved?3:1)+extraProjectileCount(),copies=1+echoCopies(),base=Math.atan2(target.z-player.z,target.x-player.x),speed=(10+l*.42)*state.stats.projSpeed;
    for(let copy=0;copy<copies;copy++)for(let i=0;i<count;i++){const a=base+(i-(count-1)/2)*.34+(copy?rand(.07,-.07):0),life=(2.45+l*.07)*state.stats.duration;spawnPlayerProjectile({owner:activeActorId,weapon:'boomerang',x:player.x,z:player.z,y:.9,vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,life,returnAt:life*.52,returning:false,damage:21+(l-1)*4,returnDamage:(28+(l-1)*5)*(evolved?1.25:1),pierce:4+l+state.stats.pierce,size:projectileSize((.42+l*.025)*(evolved?1.18:1)),color:copy?COLORS.cyan:COLORS.violet,kind:'boomerang',spin:0});}audio.tone(270,.09,'triangle',.016,'combat');
  }
  function firePrism() {
    const l=weaponLevel('prism');if(!l)return;let target;if(actorHasTargetLock()){target=lockedEnemyForActor(actorById(activeActorId),player,27);if(!target||lineBlockedByObstacle(player.x,player.z,target.x,target.z,.08))return;if(player.prismTarget!==target.nid){player.prismTarget=target.nid;player.prismLock=0}}else{target=enemies.find(e=>e.nid===player.prismTarget&&!e.dead&&dist2(e,player)<27**2&&!lineBlockedByObstacle(player.x,player.z,e.x,e.z,.08));if(!target){target=nearestEnemies(player.x,player.z,27,1)[0];player.prismTarget=target?.nid||0;player.prismLock=0;}}if(!target)return;
    player.prismLock=Math.min(1,(player.prismLock||0)+.055+.008*l);const ramp=1+player.prismLock*.5,copies=1+echoCopies(),baseDamage=(4+l*1.35)*ramp,extra=extraProjectileCount(),evolved=hasEvolution('prism');for(let copy=0;copy<copies;copy++){damageEnemy(target,baseDamage,'prism');beams.push({x1:player.x,z1:player.z,x2:target.x,z2:target.z,life:.105,max:.105,color:copy?COLORS.violet:COLORS.cyan,kind:'prism',evolved});const evolutionTargets=evolved?nearestEnemies(target.x,target.z,7,3,[target]):[],extraTargets=extra?nearestEnemies(target.x,target.z,7,extra,[target,...evolutionTargets]):[];for(const other of evolutionTargets){damageEnemy(other,baseDamage*.45,'prism');beams.push({x1:target.x,z1:target.z,x2:other.x,z2:other.z,life:.1,max:.1,color:COLORS.white,kind:'prism',evolved});}for(const other of extraTargets){damageEnemy(other,baseDamage*.45,'prism');beams.push({x1:player.x,z1:player.z,x2:other.x,z2:other.z,life:.1,max:.1,color:COLORS.green,kind:'prism',evolved});}}
  }
  function fireMines() {
    const l=weaponLevel('mines');if(!l)return;const evolved=hasEvolution('mines'),copies=1+echoCopies(),dir=player.moveDir??player.dir??0,maxCount=5+Math.floor(l/2)+(evolved?2:0);for(let copy=0;copy<copies;copy++){const side=(copy-(copies-1)/2)*.34,duration=zoneDuration(12+l*.45),mine={owner:activeActorId,weapon:'mines',evolved,x:player.x-Math.cos(dir)*1.1+Math.cos(dir+Math.PI/2)*side,z:player.z-Math.sin(dir)*1.1+Math.sin(dir+Math.PI/2)*side,radius:areaRadius(2.2+l*.08),triggerRadius:1.15+l*.04,life:duration,max:duration,color:copy?COLORS.white:evolved?COLORS.cyan:COLORS.amber,kind:'mine',damage:46+(l-1)*11,arm:.22,linkTick:0,seed:gameRandom()*TAU};zones.push(mine);}const owned=zones.filter(z=>z.kind==='mine'&&z.owner===activeActorId);while(owned.length>maxCount){const old=owned.shift(),index=zones.indexOf(old);if(index>=0)zones.splice(index,1);}}
  function fireMortar() {
    const l=weaponLevel('mortar'),cluster=densestEnemy(32);if(!l||!cluster.target)return 0;const evolved=hasEvolution('mortar'),baseShots=evolved?4:1,shots=baseShots+extraProjectileCount(),copies=1+echoCopies();for(let copy=0;copy<copies;copy++)for(let i=0;i<shots;i++){const delay=.74+i*.15+copy*.05,spread=i?1.8:1,extraDamage=i>=baseShots?.5:1;zones.push({owner:activeActorId,weapon:'mortar',evolved,x:cluster.target.x+rand(spread,-spread),z:cluster.target.z+rand(spread,-spread),radius:areaRadius((2.7+l*.13)*(evolved?1.12:1)),life:delay,max:delay,color:i>=baseShots?COLORS.white:copy?COLORS.white:COLORS.amber,kind:'mortar',damage:(50+(l-1)*10)*(evolved?.55:1)*extraDamage});}return cluster.count;
  }
  function fireChronoNeedles() {
    const l=weaponLevel('chrononeedles'),target=aimedEnemy(player.x,player.z,29);if(!l||!target)return;const count=Math.min(12,state.stats.projectiles+Math.floor((l-1)/3)),base=Math.atan2(target.z-player.z,target.x-player.x),speed=(22+l*.6)*state.stats.projSpeed,copies=1+echoCopies();for(let copy=0;copy<copies;copy++)for(let i=0;i<count;i++){const a=base+(i-(count-1)/2)*.065+(copy?rand(.035,-.035):0);spawnPlayerProjectile({owner:activeActorId,weapon:'chrononeedles',x:player.x,z:player.z,y:.95,vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,life:1.5,damage:13+(l-1)*2.2,pierce:1+Math.floor(l/4),size:projectileSize(.105+l*.004),color:copy?COLORS.violet:COLORS.cyan,kind:'needle',chronoSlow:1.7+l*.14,chronoFreeze:hasEvolution('chrononeedles')});}
  }
  function fireSeismic() {
    const l=weaponLevel('seismic'),evolved=hasEvolution('seismic'),rings=evolved?3:1,copies=1+echoCopies();for(let copy=0;copy<copies;copy++)for(let i=0;i<rings;i++){const duration=.72+i*.06;zones.push({owner:activeActorId,weapon:'seismic',evolved,x:player.x,z:player.z,radius:areaRadius(6.2+l*.35+i*.5),life:duration,max:duration,color:copy?COLORS.cyan:i?COLORS.amber:COLORS.green,kind:'seismic',damage:(34+(l-1)*7)*(i===0?1:i===1?.82:.64),delay:i*.22+copy*.04,hit:new Set()});}audio.tone(105,.18,'sine',.025,'combat');
  }
  function naniteTarget(origin,excluded=new Set(),ownerId=activeActorId) {const actor=actorById(ownerId);if(actorHasTargetLock(actor)){const target=lockedEnemyForActor(actor,origin,32);return target&&!excluded.has(target)&&!excluded.has(target.nid)&&!lineBlockedByObstacle(origin.x,origin.z,target.x,target.z,.08)?target:null}const pool=enemyCandidates(origin.x,origin.z,32).filter(e=>!e.dead&&!excluded.has(e)&&!excluded.has(e.nid)&&dist2(e,origin)<32**2&&!lineBlockedByObstacle(origin.x,origin.z,e.x,e.z,.08));pool.sort((a,b)=>{const ap=(a.boss||a.miniboss||a.elite||['shooter','standard','absorber','warden'].includes(a.type))?0:1,bp=(b.boss||b.miniboss||b.elite||['shooter','standard','absorber','warden'].includes(b.type))?0:1;return ap-bp||dist2(a,origin)-dist2(b,origin)});return pool[0];}
  function spawnNanite(x,z,owner=activeActorId,damage=10,attacks=3,evolved=false){const target=naniteTarget({x,z},new Set(),owner);if(!target)return;const a=Math.atan2(target.z-z,target.x-x),speed=13;spawnPlayerProjectile({owner,weapon:'nanoswarm',x,z,y:.72,vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,life:4.2,damage,pierce:attacks,attacksLeft:attacks,size:.16,color:evolved?COLORS.green:COLORS.cyan,kind:'nanite',targetNid:target.nid,homingSpeed:speed,evolvedNanite:evolved});}
  function fireNanoswarm() {const l=weaponLevel('nanoswarm');if(!l)return;const count=3+Math.floor((l-1)/2),attacks=3+Math.floor(l/4),copies=1+echoCopies(),evolved=hasEvolution('nanoswarm');for(let copy=0;copy<copies;copy++)for(let i=0;i<count;i++){const a=i/count*TAU+copy*.18;spawnNanite(player.x+Math.cos(a)*.7,player.z+Math.sin(a)*.7,activeActorId,9+l*1.8,attacks,evolved);}}
  function updateMirrorDisc(dt) {
    const l=weaponLevel('mirrordisc');if(!l)return;const dir=player.dir||0,x=player.x+Math.cos(dir)*1.25,z=player.z+Math.sin(dir)*1.25,evolved=hasEvolution('mirrordisc');state.stats.mirrorReflectCooldown=Math.max(0,(state.stats.mirrorReflectCooldown||0)-dt);
    for(const e of enemyCandidates(x,z,4.5+projectileSize(.62)))if(!e.dead&&(e.mirrorHit||0)<=0&&(e.x-x)**2+(e.z-z)**2<(e.size+projectileSize(.62))**2){damageEnemy(e,(16+l*5)*(1+echoCopies()),'mirrorDisc');e.mirrorHit=.38;}
    if(state.stats.mirrorReflectCooldown>0)return;for(let i=enemyProjectiles.length-1;i>=0;i--){const p=enemyProjectiles[i];if((p.x-x)**2+(p.z-z)**2>(.8+p.size)**2)continue;const reflectedDamage=p.damage,reflectedSize=p.size,reflectedVx=p.vx,reflectedVz=p.vz;removePooledAt(enemyProjectiles,i,'enemyProjectile');const locked=actorHasTargetLock()?lockedEnemyForActor(actorById(activeActorId),{x,z},40):null,base=locked?Math.atan2(locked.z-z,locked.x-x):Math.atan2(-reflectedVz,-reflectedVx),count=(evolved?3:1)+extraProjectileCount(),speed=Math.max(9,Math.hypot(reflectedVx,reflectedVz)*1.25);for(let j=0;j<count;j++){const a=base+(j-(count-1)/2)*.22;spawnPlayerProjectile({owner:activeActorId,weapon:'reflected',x,z,y:.85,vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,life:3,damage:(reflectedDamage+12+l*3)*(evolved?1.25:1),pierce:2+Math.floor(l/3),size:projectileSize(Math.max(.16,reflectedSize*.85)),color:COLORS.white,kind:'reflected',preScaled:true,noAccumulator:true});}state.stats.mirrorReflectCooldown=Math.max(.3,(1.25-l*.1)*(evolved?.65:1));burst(x,z,COLORS.white,7,.55);break;}
  }
  function fireResonance() {
    const l=weaponLevel('resonance'),evolved=hasEvolution('resonance'),copies=1+echoCopies();state.stats.resonanceStacks=Math.min(10,(state.stats.resonanceStacks||0)+1);const stacks=state.stats.resonanceStacks,radius=areaRadius(4.4+l*.32),damage=(17+(l-1)*5)*(1+stacks*.15);for(let copy=0;copy<copies;copy++){const fieldRadius=radius*(1+copy*.025),color=copy?COLORS.cyan:COLORS.violet,initialHits=[];zones.push({owner:activeActorId,weapon:'resonance',evolved,x:player.x,z:player.z,radius:fieldRadius,life:.46,max:.46,color,kind:'pulse'});for(const e of enemyCandidates(player.x,player.z,fieldRadius))if(!e.dead&&dist2(player,e)<fieldRadius*fieldRadius){initialHits.push(e.nid);damageEnemy(e,damage,'resonance');}spawnStabilizedField({x:player.x,z:player.z,radius:fieldRadius,baseLife:.8,damage,source:'resonance',color,initialHits});}if(evolved&&stacks===10){const finalRadius=radius*1.5,finalDamage=damage*3.2,initialHits=[];zones.push({owner:activeActorId,weapon:'resonance',evolved,x:player.x,z:player.z,radius:finalRadius,life:.7,max:.7,color:COLORS.white,kind:'pulse'});for(const e of enemyCandidates(player.x,player.z,finalRadius))if(!e.dead&&dist2(player,e)<finalRadius*finalRadius){initialHits.push(e.nid);damageEnemy(e,finalDamage,'resonance');}spawnStabilizedField({x:player.x,z:player.z,radius:finalRadius,baseLife:1,damage:finalDamage,source:'resonance',color:COLORS.white,initialHits});state.stats.resonanceStacks=0;}audio.tone(190+stacks*30,.14,'sine',.018,'combat');
  }
  function katanaTargets({x,z,radius,halfArc}){
    const targets=[];
    for(const enemy of enemyCandidates(x,z,radius+4)){
      if(enemy.dead||enemy.burrowWindup>0||enemy.bossPhaseInvuln>0)continue;
      const dx=enemy.x-x,dz=enemy.z-z,distance=Math.hypot(dx,dz);
      if(distance>radius+enemy.size||lineBlockedByObstacle(x,z,enemy.x,enemy.z,.12))continue;
      const padding=Math.asin(Math.min(.8,enemy.size/Math.max(.001,distance)));
      targets.push({enemy,angle:Math.atan2(dz,dx),width:Math.min(Math.PI,halfArc+padding)});
    }
    return targets;
  }
  function katanaAim(targets){
    const locked=targets.find(t=>t.enemy.nid===player.lockedTargetNid);
    if(locked)return locked.angle;
    // Sweep the intervals of aim angles that hit each enemy, including the wrap at 2π.
    const edges=[];
    let count=0;
    for(const {angle,width} of targets){
      if(width>=Math.PI)continue;
      const start=(angle-width+TAU)%TAU,end=start+2*width;
      if(end>=TAU)count++;
      edges.push([start,1],[end%TAU,-1]);
    }
    edges.sort((a,b)=>a[0]-b[0]);
    let aim=targets[0].angle,best=0,span=0;
    for(let i=0;i<edges.length;i++){
      const [a,delta]=edges[i],next=edges[i+1]?.[0]??edges[0][0]+TAU;
      count+=delta;
      if(next>a&&(count>best||count===best&&next-a>span)){
        best=count;span=next-a;aim=a+span/2;
      }
    }
    return aim;
  }
  function katanaStrike(cut,targets){
    for(const {enemy,angle,width} of targets){
      if(!enemy.dead&&Math.cos(angle-cut.dir)>=Math.cos(width))
        damageEnemy(enemy,cut.damage,'katana',true,false,cut);
    }
  }
  function fireKatana(level){
    const evolved=hasEvolution('katana'),step=player.katanaStep||0,finisher=step===2;
    const radius=areaRadius((5.5+.35*(level-1))*(evolved?1.18:1));
    const halfArc=finisher?Math.PI:(130+3*(level-1))*Math.PI/360*(evolved?1.25:1);
    const damage=(42+12*(level-1))*(finisher?1.5:1);
    const origin={x:player.x,z:player.z,radius,halfArc};
    const targets=katanaTargets(origin);
    if(!targets.length)return false;
    const aim=katanaAim(targets),copies=1+echoCopies();
    player.katanaStep=(step+1)%3;
    for(let copy=0;copy<copies;copy++){
      const dir=aim+Math.ceil(copy/2)*(copy%2 ? .045 : -.045),life=finisher ? .42 : .32;
      const cut={...origin,owner:activeActorId,weapon:'katana',kind:'katana',dir,damage,step,
        evolved,copy,life,max:life,color:evolved?COLORS.violet:COLORS.red};
      katanaStrike(cut,targets);
      zones.push(cut);
      if(evolved)zones.push({...cut,spectral:true,strikeAt:state.time+.15,damage:damage*.6});
    }
    audio.play('slash');
    return true;
  }
  function igniteEnemy(enemy,damage,duration,owner=activeActorId){
    if(enemy.dead)return;enemy.burnTime=Math.max(enemy.burnTime||0,duration);enemy.flamethrowerBurnTime=Math.max(enemy.flamethrowerBurnTime||0,duration);if(damage>=(enemy.flamethrowerBurnDamage||0)){enemy.flamethrowerBurnDamage=damage;enemy.flamethrowerBurnOwner=owner;}if(!Number.isFinite(enemy.flamethrowerBurnTick))enemy.flamethrowerBurnTick=.36;
  }
  function fireFlamethrower() {
    const l=weaponLevel('flamethrower');if(!l)return;const evolved=hasEvolution('flamethrower'),baseRange=areaRadius((5.8+l*.32)*(evolved?1.18:1)),halfAngle=(.30+l*.018)*(evolved?1.20:1),aim=Number.isFinite(player.dir)?player.dir:Number.isFinite(player.moveDir)?player.moveDir:0,fireScale=1+(state.stats.burnPower||0)*.20,directDamage=(4+(l-1)*1.15)*(evolved?1.35:1)*fireScale,burnDamage=(3+(l-1)*.85)*(evolved?1.60:1)*fireScale,burnDuration=1.25+l*.07,copies=1+echoCopies();
    for(let copy=0;copy<copies;copy++){const offset=copy?Math.ceil(copy/2)*(copy%2?.055:-.055):0,dir=aim+offset,forwardX=Math.cos(dir),forwardZ=Math.sin(dir),visualRange=obstacleRayDistance(player.x,player.z,forwardX,forwardZ,baseRange,.16),visualWidth=Math.max(1.05,visualRange*Math.tan(halfAngle)*2);for(const enemy of enemyCandidates(player.x,player.z,baseRange+4)){if(enemy.dead)continue;const dx=enemy.x-player.x,dz=enemy.z-player.z,distance=Math.hypot(dx,dz),forward=dx*forwardX+dz*forwardZ,lateral=Math.abs(dx*forwardZ-dz*forwardX),coneWidth=.24+Math.max(0,forward)*Math.tan(halfAngle);if(distance>baseRange+enemy.size||forward< -enemy.size*.35||lateral>coneWidth+enemy.size||lineBlockedByObstacle(player.x,player.z,enemy.x,enemy.z,.12))continue;enemy.burnTime=Math.max(enemy.burnTime||0,burnDuration);damageEnemy(enemy,directDamage,'flamethrower',false);if(!enemy.dead)igniteEnemy(enemy,burnDamage,burnDuration,activeActorId);}const life=.18+copy*.008;zones.push({owner:activeActorId,weapon:'flamethrower',x:player.x+forwardX*visualRange*.5,z:player.z+forwardZ*visualRange*.5,radius:visualRange,length:visualRange,width:visualWidth,life,max:life,color:evolved?COLORS.white:COLORS.amber,kind:'flamethrower',dir,evolved,seed:gameRandom()*TAU});}
    if((player.flamethrowerSoundClock||0)<=state.time){player.flamethrowerSoundClock=state.time+.27;audio.tone(evolved?185:145,.12,'sawtooth',.018,'combat');}
  }

  function spawnHeroProjectile(origin,target,weapon,damage,count=1,color=COLORS.white,speed=16){
    if(!target)return;const base=Math.atan2(target.z-origin.z,target.x-origin.x);for(let i=0;i<count;i++){const a=base+(i-(count-1)/2)*.13;spawnPlayerProjectile({owner:activeActorId,weapon,x:origin.x,z:origin.z,y:.8,vx:Math.cos(a)*speed*state.stats.projSpeed,vz:Math.sin(a)*speed*state.stats.projSpeed,life:2.2,damage,pierce:Math.max(1,Math.floor(state.stats.pierce/2)),size:projectileSize(.17),color,kind:'heroShot'});}
  }
  function updateHeroMechanics(dt){
    const s=state.stats;
    if(state.hero==='engineer'){s.heroClock-=dt;if(s.heroClock<=0){const a=gameRandom()*TAU,unit={kind:'turret',owner:activeActorId,x:player.x+Math.cos(a)*1.8,z:player.z+Math.sin(a)*1.8,life:34,max:34,attackClock:.15,seed:a};resolveObstacleOverlaps(unit,.42);heroUnits.push(unit);s.heroActivations=(s.heroActivations||0)+1;const owned=heroUnits.filter(item=>item.kind==='turret'&&item.owner===activeActorId);while(owned.length>2){const old=owned.shift(),index=heroUnits.indexOf(old);if(index>=0)heroUnits.splice(index,1);}s.heroClock=20;toast('<b>АВТОТУРЕЛЬ</b> · активна 34 секунды','#ffbd3d');}}
    if(state.hero==='chronomancer'){s.heroClock-=dt;if(s.heroClock<=0){const radius=9;zones.push({owner:activeActorId,x:player.x,z:player.z,radius,life:.7,max:.7,color:COLORS.cyan,kind:'frost'});for(const enemy of enemyCandidates(player.x,player.z,radius))if(!enemy.dead&&dist2(player,enemy)<radius*radius){enemy.slow=Math.max(enemy.slow,4);enemy.slowPower=Math.max(enemy.slowPower||0,.65);}s.heroClock=30;s.heroActivations=(s.heroActivations||0)+1;toast('<b>ХРОНОСФЕРА</b> · время вокруг замедлено','#38f3ff');}}
    if(state.hero==='mimic'){
      s.mimicShotClock-=dt;if(s.mimicShotClock<=0){const target=aimedEnemy(player.x,player.z,27);if(target)spawnHeroProjectile(player,target,'mimic',19+s.level*.40,Math.min(6,state.stats.projectiles),COLORS.white,17);s.mimicShotClock=.82/(state.stats.fireRate*attackRateExtras());}
      s.mimicSpecialClock-=dt;if(s.mimicSpecialClock<=0){const target=enemyCandidates(player.x,player.z,30).filter(enemy=>!enemy.dead&&(enemy.elite||enemy.boss||enemy.miniboss)&&dist2(player,enemy)<30**2&&!lineBlockedByObstacle(player.x,player.z,enemy.x,enemy.z,.08)).sort((a,b)=>(b.boss+b.miniboss)-(a.boss+a.miniboss)||dist2(a,player)-dist2(b,player))[0];if(target){const count=(target.boss||target.miniboss?6:3)+extraProjectileCount();spawnHeroProjectile(player,target,'mimicSpecial',31+s.level*.65,count,target.boss||target.miniboss?COLORS.amber:target.affixColor||COLORS.violet,14);const copied=enemyDisplayName(target);s.heroActivations=(s.heroActivations||0)+1;if(s.mimicCopied!==copied){s.mimicCopied=copied;toast(`<b>МИМИК СКОПИРОВАЛ АТАКУ</b> · ${copied}`,'#dcefff');}}s.mimicSpecialClock=11;}
    }
  }
  function moveMinion(unit,target,d,step){
    const v=landscape&&pursuitVector(unit,target,.32,d);
    moveWithObstacles(unit,(v?.x??(target.x-unit.x)/d)*step,(v?.z??(target.z-unit.z)/d)*step,.32);
  }
  function updateHeroUnits(dt){
    for(let i=heroUnits.length-1;i>=0;i--){const unit=heroUnits[i],owner=actorById(unit.owner);unit.life-=dt;if(unit.life<=0||!owner){heroUnits.splice(i,1);continue;}unit.attackClock-=dt;
      if(unit.kind==='turret'){const target=nearestEnemies(unit.x,unit.z,26,1)[0];if(target&&unit.attackClock<=0){withActor(owner,()=>spawnHeroProjectile(unit,target,'engineerTurret',9+state.stats.level*.28,1,COLORS.amber,20));unit.attackClock=.52;}}
      else if(unit.kind==='minion'){const target=nearestEnemies(unit.x,unit.z,24,1)[0];if(target){const dx=target.x-unit.x,dz=target.z-unit.z,d=Math.hypot(dx,dz)||1;if(d>1.45)moveMinion(unit,target,d,5.2*dt);else if(unit.attackClock<=0){withActor(owner,()=>damageEnemy(target,7+state.stats.level*.28,'necrominion'));unit.attackClock=.68;burst(target.x,target.z,COLORS.violet,2,.25);}}else{const dx=owner.entity.x-unit.x,dz=owner.entity.z-unit.z,d=Math.hypot(dx,dz)||1;if(d>4)moveMinion(unit,owner.entity,d,4*dt);}}
    }
  }

  function updateWeapons(dt) {
    for(const k in state.cooldowns)state.cooldowns[k]-=dt;
    const rate=state.stats.fireRate*speedBuffMultiplier()*attackRateExtras();
    if(state.weapons.blaster&&state.cooldowns.blaster<=0){fireBlaster();state.cooldowns.blaster=.72/(rate*(1+weaponLevel('blaster')*.055));}
    if(state.weapons.aura&&state.cooldowns.aura<=0){fireAura();state.cooldowns.aura=zoneCooldown(1.48-weaponLevel('aura')*.05)/(rate*(hasEvolution('aura')?1.55:1));}
    if(state.weapons.lightning&&state.cooldowns.lightning<=0){fireLightning();state.cooldowns.lightning=(2.1-weaponLevel('lightning')*.07)/rate;}
    if(state.weapons.meteor&&state.cooldowns.meteor<=0){fireMeteor();state.cooldowns.meteor=zoneCooldown(3.3-weaponLevel('meteor')*.10)/rate;}
    if(state.weapons.saw&&state.cooldowns.saw<=0){fireSaw();state.cooldowns.saw=(1.85-weaponLevel('saw')*.04)/rate;}
    if(state.weapons.frost&&state.cooldowns.frost<=0){fireFrost();state.cooldowns.frost=zoneCooldown(2.8-weaponLevel('frost')*.08)/rate;}
    if(state.weapons.drone&&state.cooldowns.drone<=0){fireDrones();state.cooldowns.drone=(.78-weaponLevel('drone')*.035)/rate;}
    if(state.weapons.gravity&&state.cooldowns.gravity<=0){fireGravity();state.cooldowns.gravity=zoneCooldown(6.2-weaponLevel('gravity')*.18)/rate;}
    if(state.weapons.firetrail&&state.cooldowns.firetrail<=0){fireFiretrail();state.cooldowns.firetrail=zoneCooldown(.48-weaponLevel('firetrail')*.025)/rate;}
    if(state.weapons.riftlance&&state.cooldowns.riftlance<=0){fireRiftLance();state.cooldowns.riftlance=(1.6-weaponLevel('riftlance')*.045)/rate;}
    if(state.weapons.boomerang&&state.cooldowns.boomerang<=0){fireBoomerang();state.cooldowns.boomerang=(1.3-weaponLevel('boomerang')*.035)/rate;}
    if(state.weapons.prism&&state.cooldowns.prism<=0){firePrism();state.cooldowns.prism=.18/rate;}
    if(state.weapons.mines&&state.cooldowns.mines<=0){fireMines();state.cooldowns.mines=zoneCooldown(1.3-weaponLevel('mines')*.035)/rate;}
    if(state.weapons.mortar&&state.cooldowns.mortar<=0){const density=fireMortar()||0;state.cooldowns.mortar=zoneCooldown(2.4-weaponLevel('mortar')*.08)/(rate*(1+Math.min(.35,density*.015)));}
    if(state.weapons.chrononeedles&&state.cooldowns.chrononeedles<=0){fireChronoNeedles();state.cooldowns.chrononeedles=(.52-weaponLevel('chrononeedles')*.018)/rate;}
    if(state.weapons.seismic&&state.cooldowns.seismic<=0){fireSeismic();state.cooldowns.seismic=zoneCooldown(2.05-weaponLevel('seismic')*.055)/rate;}
    if(state.weapons.nanoswarm&&state.cooldowns.nanoswarm<=0){fireNanoswarm();state.cooldowns.nanoswarm=(2.25-weaponLevel('nanoswarm')*.07)/rate;}
    if(state.weapons.resonance&&state.cooldowns.resonance<=0){fireResonance();state.cooldowns.resonance=zoneCooldown(1.5-weaponLevel('resonance')*.04)/rate;}
    if(state.weapons.katana&&state.cooldowns.katana<=0){
      const level=weaponLevel('katana');
      if(fireKatana(level))state.cooldowns.katana=(1.1-.05*(level-1))/rate;
    }
    if(state.weapons.flamethrower&&state.cooldowns.flamethrower<=0){fireFlamethrower();state.cooldowns.flamethrower=(.15-weaponLevel('flamethrower')*.005)/rate;}
    if(state.weapons.mirrordisc)updateMirrorDisc(dt);
    const l=weaponLevel('orbit');
    if(l){const evolved=hasEvolution('orbit'),count=2+Math.floor(l/2)+extraProjectileCount()+(evolved?3:0),r=(2.15+l*.12)*(evolved?1.15:1),now=state.time*(1.7+l*.09)*(evolved?1.18:1);
      for(let i=0;i<count;i++){const a=now+i/count*TAU,x=player.x+Math.cos(a)*r,z=player.z+Math.sin(a)*r;
        for(const e of enemyCandidates(x,z,4.5+projectileSize(.55)))if(!e.dead&&e.orbitHit<=0&&(e.x-x)**2+(e.z-z)**2<(e.size+projectileSize(.55))**2){const evolved=hasEvolution('orbit'),copies=1+echoCopies();for(let copy=0;copy<copies;copy++)damageEnemy(e,(12+l*3.2)*(evolved?1.7:1),'orbit');if(copies>1)burst(x,z,COLORS.violet,3,.35);e.orbitHit=(evolved?.16:.21)/Math.min(1.6,Math.sqrt(rate));}
      }
    }
  }
  function absorberBlocksProjectile(e,p) {
    if(e.type!=='absorber'||!e.absorbActive)return false;const target=closestActor(e),velocity=Math.hypot(p.vx,p.vz)||1;if(!target)return false;
    const dx=target.entity.x-e.x,dz=target.entity.z-e.z,d=Math.hypot(dx,dz)||1;
    return(-p.vx/velocity)*(dx/d)+(-p.vz/velocity)*(dz/d)>.15;
  }
  function updateProjectiles(dt) {
    for(let i=projectiles.length-1;i>=0;i--){const p=projectiles[i],owner=actorById(p.owner);
      if(p.kind==='nanite'&&p.naniteRehitClock>0){p.naniteRehitClock-=dt;if(p.naniteRehitClock<=0){p.hit.delete(p.naniteRehitNid);p.naniteRehitNid=0;}}
      if(p.kind==='boomerang'&&!p.returning&&p.life<=p.returnAt){p.returning=true;p.hit.clear();p.damage=p.returnDamage;p.color=COLORS.white;}
      if(p.kind==='boomerang'&&p.returning&&owner){const dx=owner.entity.x-p.x,dz=owner.entity.z-p.z,d=Math.hypot(dx,dz)||1,speed=Math.max(9,Math.hypot(p.vx,p.vz));p.vx=dx/d*speed;p.vz=dz/d*speed;}
      if(p.kind==='nanite'){let target=enemies.find(e=>e.nid===p.targetNid&&!e.dead&&!p.hit.has(e.nid));if(!target){target=naniteTarget(p,p.hit,p.owner);p.targetNid=target?.nid||0;}if(target){const dx=target.x-p.x,dz=target.z-p.z,d=Math.hypot(dx,dz)||1,speed=p.homingSpeed||13;p.vx=lerp(p.vx,dx/d*speed,Math.min(1,dt*8));p.vz=lerp(p.vz,dz/d*speed,Math.min(1,dt*8));}}
      const previousX=p.x,previousZ=p.z;p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=(p.vy||0)*dt;p.life-=dt;if(['saw','boomerang'].includes(p.kind))p.spin=(p.spin||0)+dt*18;
      const obstacleHit=lineBlockedByObstacle(previousX,previousZ,p.x,p.z,Math.min(.45,p.size*.5));let remove=p.life<=0||p.y<-.5||p.y>32||obstacleHit||(p.kind==='boomerang'&&p.returning&&owner&&dist2(p,owner.entity)<.65**2);if(obstacleHit)burst(p.x,p.z,p.color,4,.38);
      if(!remove)for(const e of enemyCandidates(p.x,p.z,(p.size||.2)+5)){if(e.dead||p.hit.has(e.nid))continue;const rr=e.size+p.size,dy=p.aim3d?(p.y-Math.max(.7,e.size*.9))*.55:0;if((e.x-p.x)**2+(e.z-p.z)**2+dy*dy<rr*rr){p.hit.add(e.nid);if(absorberBlocksProjectile(e,p)){burst(p.x,p.z,COLORS.cyan,7,.45);remove=true;break;}withActor(owner,()=>damageEnemy(e,p.damage,p.weapon||'blaster',true,Boolean(p.preScaled),p));if(p.chronoSlow){e.chronoStacks=Math.min(10,(e.chronoStacks||0)+1);e.needleTime=p.chronoSlow;e.slow=Math.max(e.slow,p.chronoSlow);if(p.chronoFreeze&&e.chronoStacks>=10){e.freezeTime=.75;e.chronoStacks=0;burst(e.x,e.z,COLORS.white,7,.55);}}p.pierce--;if(p.kind==='nanite'){p.attacksLeft=Math.max(0,(p.attacksLeft||1)-1);if(owner?.entity?.lockedTargetNid===e.nid&&p.attacksLeft>0){p.naniteRehitNid=e.nid;p.naniteRehitClock=.32;}}if(abyss.settings.hits)burst(p.x,p.z,p.color,2,.25);if(p.pierce<=0||(p.kind==='nanite'&&p.attacksLeft<=0)){remove=true;break;}}}
      if(remove){storeSparePierce(p);removePooledAt(projectiles,i,'projectile');}
    }
  }
  function updateEnemyProjectiles(dt) {
    for(let i=enemyProjectiles.length-1;i>=0;i--){const p=enemyProjectiles[i],previousX=p.x,previousZ=p.z;p.x+=p.vx*dt;p.z+=p.vz*dt;p.life-=dt;p.spin+=dt*5;
      if(lineBlockedByObstacle(previousX,previousZ,p.x,p.z,Math.min(.4,p.size*.55))){burst(p.x,p.z,p.color,4,.35);removePooledAt(enemyProjectiles,i,'enemyProjectile');continue;}
      const target=liveActors().find(actor=>{const rr=(actor.hero==='guardian'?.44:.58)+p.size;return(p.x-actor.entity.x)**2+(p.z-actor.entity.z)**2<rr*rr});
      if(target){withActor(target,()=>hurtPlayer(p.damage,null,p.bossDamage));burst(p.x,p.z,p.color,4,.35);removePooledAt(enemyProjectiles,i,'enemyProjectile');}
      else if(p.life<=0||!liveActors().some(actor=>dist2(p,actor.entity)<60*60))removePooledAt(enemyProjectiles,i,'enemyProjectile');
    }
  }
  function soundExplosion(zone){
    const distance=Math.sqrt(dist2(player,zone));
    if(distance<32)audio.play('explosion',clamp(1-(distance-6)/32,.25,1));
  }
  function updateZones(dt) {
    for(let i=zones.length-1;i>=0;i--){const z=zones[i];if((z.delay||0)>0){z.delay-=dt;continue;}
      if(z.kind==='katana'&&z.strikeAt){
        if(state.time<z.strikeAt)continue;
        z.strikeAt=0;
        withActor(actorById(z.owner),()=>katanaStrike(z,katanaTargets(z)));
      }
      z.life-=dt;
      if(z.kind==='pulse'&&z.stabilized&&z.life>0){z.hit=z.hit instanceof Set?z.hit:new Set();withActor(actorById(z.owner),()=>{for(const e of enemyCandidates(z.x,z.z,z.radius)){if(e.dead||z.hit.has(e.nid)||dist2(z,e)>=z.radius*z.radius)continue;z.hit.add(e.nid);damageEnemy(e,z.damage,z.source||z.weapon||'normal',true,false,z);if(!e.dead&&z.slowDuration>0){e.slow=Math.max(e.slow,z.slowDuration);e.slowPower=Math.max(e.slowPower||0,z.slowPower||0);}}});}
      if(z.kind==='gravity'){
        const owner=actorById(z.owner);for(const e of enemyCandidates(z.x,z.z,z.radius)){if(e.dead||dist2(z,e)>=z.radius*z.radius)continue;const dx=z.x-e.x,dz=z.z-e.z,d=Math.hypot(dx,dz)||1,pullResistance=(e.boss||e.miniboss) ? .15 : e.affix==='relentless' ? .18 : 1,pull=(3.5+(owner?.weapons.gravity||0)*.7)*dt*pullResistance*(owner?.relics.evoGravity?1.8:1);moveWithObstacles(e,dx/d*pull,dz/d*pull,Math.max(.3,e.size*.52));}enemySpatialDirty=true;
        if(owner?.hero==='voidwalker'){z.tick=(z.tick??0)-dt;if(z.tick<=0){withActor(owner,()=>{const damage=(9+weaponLevel('gravity')*2.5)*(hasEvolution('gravity')?1.45:1),ownerKey=owner.id||'p1';for(const enemy of enemyCandidates(z.x,z.z,z.radius)){if(enemy.dead||dist2(z,enemy)>=z.radius*z.radius)continue;const nextHits=enemy.voidPressureNextHits||(enemy.voidPressureNextHits={});if((nextHits[ownerKey]||0)>state.time)continue;nextHits[ownerKey]=state.time+VOID_PRESSURE_TICK_INTERVAL;damageEnemy(enemy,damage,'voidPressure',false)}});z.tick=VOID_PRESSURE_TICK_INTERVAL;}}
      }
      if(z.kind==='firetrail'){
        z.tick-=dt;if(z.tick<=0){withActor(actorById(z.owner),()=>{for(const e of enemyCandidates(z.x,z.z,z.radius))if(!e.dead&&dist2(z,e)<z.radius*z.radius){const key=z.weapon==='corpseFire'?'corpseFireNext':'firetrailNext';
            if((e[key]||0)>state.time)continue;
            e[key]=state.time+.3;
            e.burnTime=Math.max(e.burnTime||0,.65);damageEnemy(e,z.damage,z.weapon||'firetrail',false,false,z)}});z.tick=.3;}
      }
      if(z.kind==='storm'){
        z.tick-=dt;if(z.tick<=0){withActor(actorById(z.owner),()=>{for(const e of enemyCandidates(z.x,z.z,z.radius))if(!e.dead&&dist2(z,e)<z.radius*z.radius&&!(e.stormNext>state.time)){e.stormNext=state.time+.34;damageEnemy(e,z.damage,'storm',false,false,z)}});z.tick=.34;}
      }
      if(z.kind==='riftScar'){z.tick-=dt;if(z.tick<=0){withActor(actorById(z.owner),()=>{for(const e of enemyCandidates(z.x,z.z,z.radius))if(!e.dead&&dist2(z,e)<z.radius*z.radius&&!(e.scarNext>state.time)){e.scarNext=state.time+.34;damageEnemy(e,z.damage,'riftScar',false)}});z.tick=.34;}}
      if(z.kind==='mine'){
        z.arm-=dt;if(z.arm<=0&&enemyCandidates(z.x,z.z,z.triggerRadius).some(e=>!e.dead&&dist2(z,e)<z.triggerRadius*z.triggerRadius)){withActor(actorById(z.owner),()=>{for(const e of enemyCandidates(z.x,z.z,z.radius))if(!e.dead&&dist2(z,e)<z.radius*z.radius)damageEnemy(e,z.damage,'mines',true,false,z)});burst(z.x,z.z,z.color,15,1.1);soundExplosion(z);z.kind='blast';z.life=.28;z.max=.28;}
        else if(z.arm<=0&&actorById(z.owner)?.relics.evoMines){z.linkTick-=dt;if(z.linkTick<=0){const other=zones.filter(other=>other!==z&&other.kind==='mine'&&other.owner===z.owner&&other.arm<=0&&other.seed>z.seed&&!lineBlockedByObstacle(z.x,z.z,other.x,other.z,.08)).sort((a,b)=>dist2(z,a)-dist2(z,b))[0];if(other&&dist2(z,other)<12**2){beams.push({x1:z.x,z1:z.z,x2:other.x,z2:other.z,life:.16,max:.16,color:COLORS.cyan,kind:'mineLink',evolved:true});const mx=(z.x+other.x)*.5,mz=(z.z+other.z)*.5,range=Math.hypot(other.x-z.x,other.z-z.z)*.5+4;withActor(actorById(z.owner),()=>{for(const e of enemyCandidates(mx,mz,range))if(!e.dead&&distanceToSegmentSquared(e,z,other)<(.38+e.size*.35)**2)damageEnemy(e,z.damage*.24,'mineLink',false)});}z.linkTick=.42;}}
      }
      if(z.kind==='seismic'){const progress=1-z.life/z.max,current=z.radius*clamp(progress,0,1),band=.75;for(const e of enemyCandidates(z.x,z.z,Math.min(z.radius,current+band+5))){if(e.dead||z.hit.has(e.nid))continue;const distance=Math.sqrt(dist2(z,e));if(Math.abs(distance-current)>band+e.size*.35)continue;z.hit.add(e.nid);const distanceRatio=clamp(distance/Math.max(.001,z.radius),0,1),radialDamage=lerp(1,SEISMIC_EDGE_DAMAGE_MULTIPLIER,distanceRatio);withActor(actorById(z.owner),()=>damageEnemy(e,z.damage*radialDamage*((e.boss||e.miniboss)?1.3:1),'seismic'));if(!(e.boss||e.miniboss)){const dx=e.x-z.x,dz=e.z-z.z,d=distance||1;moveWithObstacles(e,dx/d*.7,dz/d*.7,Math.max(.3,e.size*.52));}}if(z.life<=0&&!z.stabilizedReleased){z.stabilizedReleased=true;withActor(actorById(z.owner),()=>spawnStabilizedField({owner:z.owner,x:z.x,z:z.z,radius:z.radius,baseLife:.9,damage:z.damage,source:'seismic',color:z.color,initialHits:z.hit}));}}
      if(z.kind==='enemyTrap'&&z.life<=0&&!z.exploded){z.exploded=true;for(const actor of liveActors())if(dist2(z,actor.entity)<z.radius*z.radius)withActor(actor,()=>hurtPlayer(z.damage||12,enemies.find(enemy=>enemy.nid===z.source)));burst(z.x,z.z,COLORS.red,12,.85);shake=Math.min(1.1,shake+.18);audio.tone(115,.18,'sawtooth',.03,'combat');z.life=.3;z.max=.3;z.kind='enemyBlast';}
      if(z.kind==='meteor'&&z.life<=0&&!z.exploded){z.exploded=true;abyss.crater(state.time,z);withActor(actorById(z.owner),()=>{const initialHits=[];for(const e of enemyCandidates(z.x,z.z,z.radius))if(!e.dead&&dist2(z,e)<z.radius*z.radius){initialHits.push(e.nid);damageEnemy(e,z.damage,z.weapon||'meteor',true,false,z);}spawnStabilizedField({owner:z.owner,x:z.x,z:z.z,radius:z.radius,baseLife:1.2,damage:z.damage,source:z.weapon||'meteor',color:z.color,initialHits});});burst(z.x,z.z,z.color,18,1.4);shake=Math.min(1.2,shake+.35);soundExplosion(z);z.life=.28;z.max=.28;z.kind='blast';}
      if(z.kind==='mortar'&&z.life<=0&&!z.exploded){z.exploded=true;withActor(actorById(z.owner),()=>{const initialHits=[];for(const e of enemyCandidates(z.x,z.z,z.radius))if(!e.dead&&dist2(z,e)<z.radius*z.radius){initialHits.push(e.nid);damageEnemy(e,z.damage,'mortar',true,false,z);}spawnStabilizedField({owner:z.owner,x:z.x,z:z.z,radius:z.radius,baseLife:1,damage:z.damage,source:'mortar',color:z.color,initialHits});});burst(z.x,z.z,z.color,16,1.2);soundExplosion(z);z.max=.28;z.kind='blast';}
      else if(z.life<=0)zones.splice(i,1);
    }
    for(let i=beams.length-1;i>=0;i--){beams[i].life-=dt;if(beams[i].life<=0)beams.splice(i,1);}
  }
  function resolveEnemyCrowding(dt) {
    if(enemies.length<2)return;
    const cellSize=2.6,grid=new Map(),live=[];
    for(const enemy of enemies){
      if(enemy.dead)continue;live.push(enemy);
      const cx=Math.floor(enemy.x/cellSize),cz=Math.floor(enemy.z/cellSize),key=`${cx}:${cz}`,bucket=grid.get(key);
      if(bucket)bucket.push(enemy);else grid.set(key,[enemy]);
    }
    const smallCorrection=Math.min(.82,dt*42),normalCorrection=Math.min(.54,dt*22),maxChecks=32,neighborOffsets=[[0,0],[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
    for(const enemy of live){
      const cx=Math.floor(enemy.x/cellSize),cz=Math.floor(enemy.z/cellSize);let checks=0;
      neighborCells:for(const [ox,oz] of neighborOffsets){
        const bucket=grid.get(`${cx+ox}:${cz+oz}`);if(!bucket)continue;
        const start=Math.abs((enemy.nid||0)*17+ox*7+oz*13)%bucket.length;
        for(let index=0;index<bucket.length;index++){
          const other=bucket[(start+index)%bucket.length];if(other===enemy)continue;if(checks++>=maxChecks)break neighborCells;
          const bothSmall=Math.max(enemy.size,other.size)<.8,minDistance=bothSmall?Math.max(.82,(enemy.size+other.size)*.9):Math.max(.56,(enemy.size+other.size)*.64),dx=other.x-enemy.x,dz=other.z-enemy.z,d2=dx*dx+dz*dz;if(d2>=minDistance*minDistance)continue;
          let nx,nz,distance;if(d2<.000001){const low=Math.min(enemy.nid||0,other.nid||0),high=Math.max(enemy.nid||0,other.nid||0),angle=((low*92821+high*68917)%6283)/1000,direction=(enemy.nid||0)<(other.nid||0)?1:-1;nx=Math.cos(angle)*direction;nz=Math.sin(angle)*direction;distance=0;}else{distance=Math.sqrt(d2);nx=dx/distance;nz=dz/distance;}
          const enemyMass=Math.max(.08,enemy.size*enemy.size)*(enemy.boss||enemy.miniboss?7:enemy.chargeTime>0?5:1),otherMass=Math.max(.08,other.size*other.size)*(other.boss||other.miniboss?7:other.chargeTime>0?5:1),enemyInverse=1/enemyMass,otherInverse=1/otherMass,inverseTotal=enemyInverse+otherInverse,correction=(minDistance-distance)*(bothSmall?smallCorrection:normalCorrection),enemyShare=enemyInverse/inverseTotal,otherShare=otherInverse/inverseTotal;
          const ex=enemy.x-nx*correction*enemyShare,ez=enemy.z-nz*correction*enemyShare;
          const ox2=other.x+nx*correction*otherShare,oz2=other.z+nz*correction*otherShare;
          if(!landscape?.waterBlocked(ex,ez,Math.max(.3,enemy.size*.52))){enemy.x=ex;enemy.z=ez;}
          if(!landscape?.waterBlocked(ox2,oz2,Math.max(.3,other.size*.52))){other.x=ox2;other.z=oz2;}
        }
      }
    }
  }
  function updateEnemies(dt) {
    const timeSpeed=enemyTimeSpeed(),lateScale=post15Scales();if(state.map==='maze'&&!state.finale?.arena)rebuildMazeFlow(player);activeStandards=enemies.filter(enemy=>!enemy.dead&&enemy.type==='standard'&&enemy.burrowWindup<=0);
    for(const e of enemies){if(e.dead)continue;e.hit=Math.max(0,e.hit-dt);e.orbitHit=Math.max(0,e.orbitHit-dt);e.mirrorHit=Math.max(0,(e.mirrorHit||0)-dt);e.slow=Math.max(0,e.slow-dt);
      if(e.needleTime>0){e.needleTime=Math.max(0,e.needleTime-dt);if(!e.needleTime)e.chronoStacks=0;}
      if(e.freezeTime>0)e.freezeTime=Math.max(0,e.freezeTime-dt);
      if(e.slow<=0)e.slowPower=0;
      e.burnTime=Math.max(0,(e.burnTime||0)-dt);e.flamethrowerBurnTime=Math.max(0,(e.flamethrowerBurnTime||0)-dt);if(e.flamethrowerBurnTime>0){e.burnTime=Math.max(e.burnTime,Math.min(.65,e.flamethrowerBurnTime));e.flamethrowerBurnTick=(e.flamethrowerBurnTick??.36)-dt;if(e.flamethrowerBurnTick<=0){const owner=actorById(e.flamethrowerBurnOwner);if(owner)withActor(owner,()=>damageEnemy(e,e.flamethrowerBurnDamage||0,'flamethrowerBurn',false));e.flamethrowerBurnTick+=.36;}}else{e.flamethrowerBurnDamage=0;e.flamethrowerBurnOwner='';e.flamethrowerBurnTick=.36;}if(e.dead)continue;if(e.burnTime<=0)e.pyroBurnStacks=0;e.bossPhaseInvuln=Math.max(0,(e.bossPhaseInvuln||0)-dt);
      if(e.burrowWindup>0){e.burrowWindup-=dt;if(e.burrowWindup<=0){e.burrowWindup=0;burst(e.x,e.z,COLORS.red,13,.8);if(e.bossBurrowAttack){fireBossRadial(e,14,.38);e.bossBurrowAttack=false;}audio.tone(105,.16,'sawtooth',.025,'combat');}continue;}
      if(e.type==='absorber'){e.absorbClock-=dt;if(e.absorbClock<=0){e.absorbActive=!e.absorbActive;e.absorbClock=e.absorbActive?rand(4.2,3.2):rand(3,2.2);burst(e.x,e.z,e.absorbActive?COLORS.cyan:COLORS.violet,6,.45);}}
      const target=closestActor(e);if(!target)continue;if(updateBossSpecial(e,target,dt))continue;const targetPlayer=target.entity;let dx=targetPlayer.x-e.x,dz=targetPlayer.z-e.z,d=Math.hypot(dx,dz)||1;
      const bossLike=e.boss||e.miniboss,controlScale=bossLike?Math.min(e.affix==='relentless'?.2:1,.35):(e.affix==='relentless'?.2:1),slowPower=Math.max(e.slowPower||0,(e.chronoStacks||0)*.04,e.freezeTime>0?.96:0)*controlScale,slow=e.slow>0?1-slowPower:1,standardBoost=!bossLike&&e.type!=='standard'&&enemyCandidates(e.x,e.z,8.2).some(standard=>standard.type==='standard'&&!standard.dead&&standard.burrowWindup<=0&&dist2(e,standard)<8.2**2),speed=e.speed*slow*timeSpeed*lateScale.speed*(standardBoost?1.28:1),radius=Math.max(.3,e.size*.52),pursuit=pursuitVector(e,targetPlayer,radius,d),moveX=pursuit?.x??dx/d,moveZ=pursuit?.z??dz/d,clearPath=!(bossLike||e.type==='charger'||e.type==='shooter')||!pursuit?.river&&!lineBlockedByObstacle(e.x,e.z,targetPlayer.x,targetPlayer.z,Math.min(1.15,radius*.72));let contactMult=1;
      if(bossLike&&e.bossWaveWindup>0){/* Босс замирает на коротком читаемом замахе. */}
      else if(bossLike&&e.bossDashTime>0){if(!moveWithObstacles(e,e.bossDashVx*dt,e.bossDashVz*dt,Math.max(.3,e.size*.52)))e.bossDashTime=0;else e.bossDashTime-=dt;contactMult=1.3;}
      else if(bossLike&&e.bossDashWindup>0){e.bossDashWindup-=dt;if(e.bossDashWindup<=0){const al=Math.hypot(dx,dz)||1;e.bossDashVx=dx/al*speed*7;e.bossDashVz=dz/al*speed*7;e.bossDashTime=.72;}}
      else if(bossLike){moveWithObstacles(e,moveX*speed*dt,moveZ*speed*dt,radius);if(e.miniboss||e.bossCanDash){e.bossDashClock-=dt*bossActionTempo();if(e.bossDashClock<=0&&d>4&&d<25&&clearPath){e.bossDashWindup=.55;e.bossDashClock=e.miniboss?rand(13,10):rand(10,8);beams.push({x1:e.x,z1:e.z,x2:targetPlayer.x,z2:targetPlayer.z,life:.55,max:.55,color:COLORS.red});}}}
      else if(e.type==='charger'){
        if(e.chargeTime>0){if(!moveWithObstacles(e,e.chargeVx*dt,e.chargeVz*dt,Math.max(.3,e.size*.52)))e.chargeTime=0;else e.chargeTime-=dt;contactMult=1.45;}
        else if(e.chargeWindup>0){e.chargeWindup-=dt;if(e.chargeWindup<=0){const ax=targetPlayer.x-e.x,az=targetPlayer.z-e.z,al=Math.hypot(ax,az)||1;e.chargeVx=ax/al*speed*3.5;e.chargeVz=az/al*speed*3.5;e.chargeTime=.68;}}
        else{moveWithObstacles(e,moveX*speed*dt,moveZ*speed*dt,radius);e.chargeClock-=dt;if(e.chargeClock<=0&&d>4&&d<21&&clearPath){e.chargeWindup=.38;e.chargeClock=rand(6.2,4.1);beams.push({x1:e.x,z1:e.z,x2:targetPlayer.x,z2:targetPlayer.z,life:.38,max:.38,color:COLORS.red});}}
      }else if(e.type==='shooter'){
        const move=clearPath?(d>14?1:d<8?-.72:0):1,strafe=clearPath?Math.sin(state.time*1.7+e.seed)*.2:0;moveWithObstacles(e,(moveX*move-moveZ*strafe)*speed*dt,(moveZ*move+moveX*strafe)*speed*dt,radius);
        e.rangedAttack-=dt;if(e.rangedAttack<=0&&d<26&&!lineBlockedByObstacle(e.x,e.z,targetPlayer.x,targetPlayer.z,.08)){withActor(target,()=>fireEnemyShot(e));e.rangedAttack=rand(4.4,3);}
      }else{moveWithObstacles(e,moveX*speed*dt,moveZ*speed*dt,radius);}
      if(bossLike){
        if(e.bossKind!=='devourer'){
          const hpRatio=e.hp/e.maxHp;if(hpRatio<=.7&&!(e.bossSummonMask&1))triggerBossPhase(e,1);else if(hpRatio<=.35&&!(e.bossSummonMask&2))triggerBossPhase(e,2);
        }
        if(e.bossWaveWindup>0){e.bossWaveWindup-=dt;if(e.bossWaveWindup<=0){e.bossWaveWindup=0;fireBossShockwave(e);}}
        else if(e.miniboss||e.bossCanWave){e.bossWaveClock-=dt*bossActionTempo();if(e.bossWaveClock<=0&&d<7.8&&e.bossDashTime<=0&&e.bossDashWindup<=0){e.bossWaveWindup=.78;e.bossWaveClock=e.miniboss?rand(17,14):rand(14,11);zones.push({x:e.x,z:e.z,radius:7.2,life:.78,max:.78,color:COLORS.red,kind:'enemyWarning'});}}
        if((e.miniboss||e.bossCanVolley)&&e.bossWaveWindup<=0&&e.bossDashWindup<=0&&e.bossDashTime<=0){e.bossAttack-=dt*bossActionTempo();if(e.bossAttack<=0&&!lineBlockedByObstacle(e.x,e.z,targetPlayer.x,targetPlayer.z,.12)){withActor(target,()=>fireBossVolley(e));e.bossAttack=e.miniboss?rand(7.8,5.6):rand(8.5,5.8);}}
      }
      dx=targetPlayer.x-e.x;dz=targetPlayer.z-e.z;d=Math.hypot(dx,dz)||1;
      const meleeRange=e.size*.56+(target.hero==='guardian'?.3:.42);
      if(d<meleeRange&&Math.abs((Number(e.y)||0)-(Number(targetPlayer.y)||0))<Math.max(1.05,e.size*.9)){withActor(target,()=>{const canVampire=e.affix==='vampiric'&&state.invuln<=0&&state.buffs.immortal<=0;hurtPlayer(e.damage*contactMult,e);if(canVampire)e.hp=Math.min(e.maxHp,e.hp+e.maxHp*.12)});}
    }
    resolveEnemyCrowding(dt);for(const enemy of enemies)if(!enemy.dead){if(state.finale?.arena||landscape||obstacles.length)resolveObstacleOverlaps(enemy,Math.max(.3,enemy.size*.52));}
    const survivors=liveActors();
    for(let i=enemies.length-1;i>=0;i--){
      const e=enemies[i];
      if(e.dead){removePooledAt(enemies,i,'enemy');continue;}
      if(!survivors.length||survivors.some(actor=>dist2(e,actor.entity)<75**2))continue;
      if(!e.boss&&!e.miniboss){removePooledAt(enemies,i,'enemy');continue;}
      const focus=closestActor(e).entity,angle=Math.atan2(e.z-focus.z,e.x-focus.x);
      if(e.retryRelocateAt>state.time)continue;
      if(!relocate(e,focus.x+Math.cos(angle)*28,focus.z+Math.sin(angle)*28,Math.max(.3,e.size*.52))){
        e.retryRelocateAt=state.time+1;
        continue;
      }
      e.bossDashWindup=e.bossDashTime=e.bossWaveWindup=0;
    }
    enemySpatialDirty=true;
    const rate=regularSpawnRate(enemyGrowth(),lateScale);
    if(!rate)return;
    state.spawnClock-=dt;
    const cap=Math.min(900,Math.floor(520*state.difficulty.spawn));
    const timeline=runTimelineTime();
    if(state.spawnClock<=0){
      const waves=Math.min(24,1+Math.floor(-state.spawnClock*rate));
      state.spawnClock+=waves/rate;
      const count=Math.min(waves,Math.max(0,cap-enemies.length));
      for(let i=0;i<count;i++)spawnEnemy();
    }
    const bossTimes=scheduledBossTimes();if(state.bossIndex<bossTimes.length&&timeline>=bossTimes[state.bossIndex]&&!encounterBusy()){spawnBoss();state.bossIndex++;}
  }
  function updateGems(dt) {
    for(let i=gems.length-1;i>=0;i--){const g=gems[i];g.life-=dt;g.vx*=Math.pow(.02,dt);g.vz*=Math.pow(.02,dt);g.x+=g.vx*dt;g.z+=g.vz*dt;
      const target=closestActor(g);if(!target){if(g.life<=0)removePooledAt(gems,i,'gem');continue;}const dx=target.entity.x-g.x,dz=target.entity.z-g.z,d=Math.hypot(dx,dz),pickup=target.buffs.magnet>0?120*Math.max(.6,1-(target.stats.reversedClock||0)*.03):target.stats.pickup;
      if(d<pickup){const speed=(target.buffs.magnet>0?32:9)+(pickup-d)*.7;const step=Math.min(d,speed*dt);g.x+=dx/(d||1)*step;g.z+=dz/(d||1)*step;}
      if(d<.75){withActor(target,()=>gainXP(g.value));audio.gem(g.value);removePooledAt(gems,i,'gem');}else if(g.life<=0)removePooledAt(gems,i,'gem');
    }
  }
  function updateConsumables(dt) {
    for(let i=consumables.length-1;i>=0;i--){const c=consumables[i];c.life-=dt;const target=closestActor(c);if(!target){if(c.life<=0)removePooledAt(consumables,i,'consumable');continue;}const dx=target.entity.x-c.x,dz=target.entity.z-c.z,d=Math.hypot(dx,dz);
      if(d<3){c.x+=dx/(d||1)*5*dt;c.z+=dz/(d||1)*5*dt;}
      if(d<1){withActor(target,()=>activateConsumable(c.type));removePooledAt(consumables,i,'consumable');}else if(c.life<=0)removePooledAt(consumables,i,'consumable');
    }
  }
  function spawnWorldTotem() {
    const focus=spawnFocus(),a=gameRandom()*TAU,d=rand(17,12),totem={life:95,seed:gameRandom()*TAU};placeOnOpenFloor(totem,focus.x+Math.cos(a)*d,focus.z+Math.sin(a)*d,.72,10);worldTotems.push(totem);
    toast('<b>ТОТЕМ СЛОЖНОСТИ</b> пробудился неподалёку','#ff3f68');audio.tone(82,.5,'sawtooth',.04,'warning');
  }
  function updateWorldTotems(dt) {
    if(!state.overtime&&runTime()>=state.nextTotem){if(!worldTotems.length)spawnWorldTotem();state.nextTotem+=pacedDelay(240);}
    for(let i=worldTotems.length-1;i>=0;i--){const t=worldTotems[i];t.life-=dt;
      const target=closestActor(t);if(!target)continue;
      if(dist2(t,target.entity)>52*52){const a=gameRandom()*TAU;placeOnOpenFloor(t,target.entity.x+Math.cos(a)*16,target.entity.z+Math.sin(a)*16,.72,10);}
      if(dist2(t,target.entity)<1.8*1.8){worldTotems.splice(i,1);withActor(target,()=>requestChoice('totem'));break;}
      if(t.life<=0){worldTotems.splice(i,1);toast('Тотем сложности погас, не найдя носителя','#778196');}
    }
  }
  function updateThreat() {
    const now=runTime(),t=runTimelineTime(now),base=t<600?t/90:t<1200?600/90+(t-600)/60:t<1800?600/90+600/60+(t-1200)/40:600/90+600/60+600/40+(t-1800)/25,progress=base*(state.difficulty.threatRate??1);
    const nextTier=Math.min(state.endless?99:29,Math.floor(progress));
    if(nextTier<=state.threatTier)return;
    const oldTier=state.threatTier,oldGrowth=enemyGrowth(now,oldTier),newGrowth=enemyGrowth(now,nextTier),damageScale=newGrowth.damage/oldGrowth.damage,speedScale=(1+nextTier*.008*(state.difficulty.scaling??1))/(1+oldTier*.008*(state.difficulty.scaling??1));
    state.threatTier=nextTier;
    for(const e of enemies){if(e.dead)continue;e.damage*=damageScale;e.speed*=speedScale;}
    toast(`<b>УГРОЗА ${threatLabel(nextTier)}</b> · враги эволюционировали`,'#ff3f68');shake=Math.min(1.1,shake+.55);audio.tone(Math.max(42,92-nextTier*2),.5,'sawtooth',.045,'warning');
  }
  function updateLateScale() {
    if(runTimelineTime()<600)return;
    const target=post15Scales(),damageRatio=target.damage/state.lateDamageScale;
    if(Math.abs(damageRatio-1)>.000001)for(const e of enemies){if(e.dead)continue;e.damage*=damageRatio;}
    state.lateHealthScale=target.health;state.lateDamageScale=target.damage;
    if(!state.lateScaleAnnounced){state.lateScaleAnnounced=true;if((state.difficulty.rift??1)>0){toast('<b>КРИТИЧЕСКИЙ РАЗЛОМ</b> · поздний скейлинг ускоряется до самого финала','#ff3f68');shake=1.15;audio.tone(64,.7,'sawtooth',.065,'warning');}updateUI(true);}
  }
  function triggerHorde(milestone=0) {
    const base=milestone===1?145:milestone===2?225:65+state.threatTier*6;
    const amount=Math.floor(Math.min(milestone?360:290,base*Math.sqrt(state.difficulty.spawn))*(state.difficulty.hordeSize??1)*(state.runPace==='rush'?.55:1));
    state.balance?.events.push({type:'horde',time:Number(state.time.toFixed(2)),amount,milestone});
    queueHorde(amount);state.hordes++;state.nextHorde=runTime()+pacedDelay(rand(300,180)*(state.difficulty.hordeInterval??1));
    $('#hordeCount').textContent=`${amount} ВРАГОВ В ПУТИ`;
    const banner=$('#hordeBanner');banner.classList.add('hidden');void banner.offsetWidth;banner.classList.remove('hidden');setTimeout(()=>banner.classList.add('hidden'),3600);
    toast(milestone?`<b>РУБЕЖ ${formatTime(pacedDelay(milestone===1?600:1200))}</b> · Страж и ${amount} врагов вошли в Разлом`:`<b>ОРДА №${state.hordes}</b> · ${amount} врагов окружают арену`,'#ff3f68');shake=1.25;audio.tone(58,.9,'sawtooth',.075,'warning');
  }
  function updateMilestones() {
    const times=guardianTimes,timeline=runTimelineTime();
    while(state.milestoneIndex<times.length&&timeline>=times[state.milestoneIndex]&&!encounterBusy()){const stage=state.milestoneIndex;spawnMiniBoss(stage);triggerHorde(stage+1);state.milestoneIndex++;}
  }
  function queueHorde(amount,duration=state.runPace==='rush'?11:14) {
    amount=Math.max(0,Math.floor(amount));if(!amount)return;
    state.hordeRemaining=(state.hordeRemaining||0)+amount;state.hordeDuration=Math.max(1,duration+(state.hordeDuration||0));state.hordeSpawnRate=state.hordeRemaining/state.hordeDuration;state.hordeSpawnBudget=0;
  }
  function updateHordes(dt) {
    if(state.hordeRemaining<=0&&runTime()>=state.nextHorde){
      const timeline=runTimelineTime();
      const closeToBoss=state.endless?state.endlessNextBoss-runTime()<20:
        [...scheduledBossTimes(),600,1200].some(mark=>Math.abs(mark-timeline)<(state.runPace==='rush'?75:45));
      if(!closeToBoss)triggerHorde();
    }
    if(state.hordeRemaining<=0)return;
    state.hordeDuration=Math.max(0,(state.hordeDuration||0)-dt);state.hordeSpawnBudget=(state.hordeSpawnBudget||0)+(state.hordeSpawnRate||state.hordeRemaining/10)*dt;
    if(state.hordeDuration<=0)state.hordeSpawnBudget=Math.max(state.hordeSpawnBudget,state.hordeRemaining);
    const room=Math.max(0,950-enemies.length),ready=Math.floor(state.hordeSpawnBudget),batch=Math.min(24,ready,state.hordeRemaining,room);
    if(batch<=0){state.hordeSpawnBudget=Math.min(state.hordeSpawnBudget,Math.max(4,(state.hordeSpawnRate||1)*1.5));return;}
    for(let i=0;i<batch;i++){
      const late=runTimelineTime()>=600,roll=gameRandom(),type=late?(roll<.30?'swarm':roll<.55?'runner':pickEnemyType()):(roll<.48?'swarm':gameRandom()<.38?'runner':pickEnemyType()),e=spawnEnemy(type),focus=spawnFocus(),a=gameRandom()*TAU,d=rand(30,21);
      placeEnemy(e,focus.x+Math.cos(a)*d,focus.z+Math.sin(a)*d);
    }
    state.hordeRemaining-=batch;state.hordeSpawnBudget=Math.max(0,state.hordeSpawnBudget-batch);
    if(state.hordeRemaining===0){state.hordeDuration=0;state.hordeSpawnRate=0;state.hordeSpawnBudget=0;toast('<b>ОРДА ПОЛНОСТЬЮ ВОШЛА</b> · держи позицию','#ffbd3d');}
  }
  function updateParticles(dt) {
    for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt;p.vy-=9*dt;if(p.y<.05){p.y=.05;p.vy*=-.25;}if(p.life<=0)removePooledAt(particles,i,'particle');}
  }
  function updatePlayer(dt,input=null) {
    const movement=input||currentInput();let {x,z}=movement;
    const l=Math.hypot(x,z),moving=l>0,contractSpeed=state.stats.bloodContract&&state.stats.hp<state.stats.maxHp*.5?1.12:1,moveBuff=speedBuffMultiplier()*contractSpeed;player.moving=moving;if(l>0){x/=Math.max(1,l);z/=Math.max(1,l);moveWithObstacles(player,x*state.stats.speed*moveBuff*dt,z*state.stats.speed*moveBuff*dt,.52);player.moveDir=Math.atan2(z,x);}ensureMapObstacles(player.x,player.z);
    player.stationaryTime=player.moving?0:Math.min(10,(player.stationaryTime||0)+dt);player.inertiaCharge=clamp((player.inertiaCharge||0)+(player.moving?dt/1.2:-dt/1.5),0,1);
    if(player.moving)player.dir=player.moveDir;
    if(state.hardcore){state.stats.maxHp=1;state.stats.hp=Math.min(1,state.stats.hp);}
    state.invuln=Math.max(0,state.invuln-dt);state.stats.teleportCooldown=Math.max(0,(state.stats.teleportCooldown||0)-dt);state.stats.thermoHealClock=Math.max(0,(state.stats.thermoHealClock||0)-dt);state.stats.lifestealWindowClock=(state.stats.lifestealWindowClock??1)-dt;if(state.stats.lifestealWindowClock<=0){state.stats.lifestealWindow=0;state.stats.lifestealWindowClock+=1;}state.stats.feedbackWindowClock=(state.stats.feedbackWindowClock??1)-dt;if(state.stats.feedbackWindowClock<=0){state.stats.feedbackCutUsed=0;state.stats.feedbackWindowClock+=1;}if(state.stats.cleanupTimer>0){state.stats.cleanupTimer-=dt;if(state.stats.cleanupTimer<=0)state.stats.cleanupStacks=0;}const pursuit=enemies.find(e=>e.nid===state.stats.pursuitTarget&&!e.dead);if(pursuit)state.stats.pursuitTime=Math.min(10,(state.stats.pursuitTime||0)+dt);else{state.stats.pursuitTarget=0;state.stats.pursuitTime=0;}if(state.stats.regen>0&&state.stats.hp<state.stats.maxHp)healPlayer(healthRegen(state.stats)*dt);if(TELEMETRY_ENABLED){state.stats.dpsClock=(state.stats.dpsClock??1)-dt;if(state.stats.dpsClock<=0){const bucket=state.stats.recentDamage||{},history=state.stats.damageHistory||[];state.stats.lastDps=state.stats.dpsWindow||0;state.stats.bestDps=Math.max(state.stats.bestDps||0,state.stats.lastDps);history.push(bucket);while(history.length>10)history.shift();const recent={};for(const second of history)for(const [source,damage] of Object.entries(second))recent[source]=(recent[source]||0)+damage;const seconds=Math.max(1,history.length);for(const source of Object.keys(recent))recent[source]/=seconds;state.stats.damageHistory=history;state.stats.recentDamage={};state.stats.recentDpsBySource=recent;state.stats.recentDpsTotal=Object.values(recent).reduce((sum,damage)=>sum+damage,0);state.stats.dpsWindow=0;state.stats.dpsClock+=1;}}
    for(const id of Object.keys(state.buffs))state.buffs[id]=Math.max(0,state.buffs[id]-dt);
    if(state.stats.shield<state.stats.shieldMax){state.stats.shieldClock-=dt;if(state.stats.shieldClock<=0){state.stats.shield++;state.stats.shieldClock=6;toast(`<b>ЩИТ ВОССТАНОВЛЕН</b> · ${state.stats.shield}/${state.stats.shieldMax}`,'#38f3ff');}}
  }
  function update(dt) {
    if(state.needsCamp&&!enemies.some(e=>!e.dead&&(e.boss||e.miniboss)))finishEncounter();
    if(!isCoop()&&!RiftRealities.transitionActive(state.reality,state.time)){
      const next=pendingChests>0?'boss':pendingLevels>0?'level':state.deferredChoices?.shift();
      if(next){openChoice(next);return;}
      if(state.restPending){state.restPending=false;enterCamp();return;}
    }
    state.time+=dt;
    if(state.skills){
      if(!encounterBusy()){
        const next=nextEncounterTime();
        const limit=state.endless?Infinity:runDuration();
        state.runClock=Math.min(limit,next>runTime()?next:Infinity,runTime()+dt);
      }
      if(updateFinale())return;
    }
    if(state.skills&&RiftCamp.advance(state.skills,runTime())){
      state.balance?.events.push({type:'skill_point',time:state.time,cycle:state.skills.cycle,points:state.skills.build.points});
      toast('<b>+1 ✧</b> · [E] Созвездие Бездны','#ffca76');
      updateSlots();
    }
    if(state.reality){
      const omen=approachingEncounter();
      // Remember the scheduled instant independently of the HUD countdown.
      // All copies of an encounter share a single closing ritual.
      if(omen&&omen.left<1&&!(state.reality.ritual?.at>state.time)){
        state.reality.ritual={at:state.time+omen.left,guardian:omen.guardian};
      }
      const speed=omen?clamp((omen.left-1)/4,0,1):1;
      state.reality.drift=(state.reality.drift||0)+dt*speed;
    }
    if(!state.endless&&runTime()>=runDuration()&&state.bossIndex>=scheduledBossTimes().length&&state.milestoneIndex>=2){
      if(!enemies.some(e=>!e.dead&&(e.boss||e.miniboss))){
        // Let the final transition finish before showing rewards or results.
        if(!isCoop()&&(pendingChests>0||pendingLevels>0||state.deferredChoices?.length))return;
        if(!state.skills&&!state.overtime)state.time=runDuration();
        endGame(true);return;
      }
      if(!state.overtime){
        state.overtime=true;
        state.balance?.events.push({type:'overtime',time:Number(state.time.toFixed(2))});
        state.hordeRemaining=state.hordeDuration=state.hordeSpawnBudget=state.hordeSpawnRate=0;
        toast('<b>ПОСЛЕДНИЙ БОЙ</b> · добей боссов и стражей для победы','#ffbd3d');
      }
    }
    updateThreat();updateLateScale();updateAdaptiveScaling(dt);
    if(!state.overtime){updateMilestones();updateEndless();updateHordes(dt);}
    rebuildEnemySpatialGrid();
    for(const actor of liveActors())withActor(actor,()=>{updatePlayer(dt,actor.local?null:actor.input);updateWeapons(dt);updateHeroMechanics(dt)});
    updateHeroUnits(dt);updateProjectiles(dt);updateEnemyProjectiles(dt);updateZones(dt);updateEnemies(dt);updateGems(dt);updateConsumables(dt);updateWorldTotems(dt);updateParticles(dt);updateCombatTexts(dt);if(TELEMETRY_ENABLED&&state.mode!=='end')updateBalanceTelemetry(dt);
    if(isCoopHost()){const guest=actorById('p2');if(guest?.lastInput&&performance.now()-guest.lastInput>650)guest.input={x:0,z:0};coopNet.snapshotClock-=dt;if(coopNet.snapshotClock<=0){sendSnapshot();const pressure=enemies.length+projectiles.length*.65+zones.length*.8+gems.length*.12;coopNet.snapshotClock=pressure>850?.22:pressure>600?.18:pressure>350?.145:.11;}}
    uiTick-=dt;uiSlowTick-=dt;if(uiTick<=0){const refreshSlow=uiSlowTick<=0;updateUI(refreshSlow);uiTick=.05;if(refreshSlow)uiSlowTick=.2;}
  }

  // ---------- Rendering ----------
  const fireReturnSeconds=1.15;
  function cameraEase(t){
    const u=clamp(t,0,1);
    return u*u*(3-2*u);
  }
  function campView(site){
    // The arrival starts from a snapshot so walking cannot drag the camera.
    const u=reducedMotion.matches?1:cameraEase((ambientTime-site.since)/.95);
    return {x:lerp(site.from.x,site.x,u),z:lerp(site.from.z,site.z,u),weight:u};
  }
  function arenaView(){
    if(state.mode==='menu')return {x:0,z:0,weight:0};
    if(state.camp)return campView(state.camp);
    if(state.finale?.arena){
      const f=state.finale;
      const follow=f.born===undefined?0:reducedMotion.matches?1:cameraEase((state.time-f.born)/1.4);
      return {x:player.x*follow*.8,z:player.z*follow*.8,weight:0};
    }
    const embers=state.embers;
    if(embers){
      const u=reducedMotion.matches?1:cameraEase((state.time-embers.at)/fireReturnSeconds);
      if(u<1){
        const from=embers.from;
        return {x:lerp(from.x,player.x,u),z:lerp(from.z,player.z,u),weight:from.weight*(1-u),fade:1-u};
      }
      state.embers=null;
    }
    return {x:player.x,z:player.z,weight:0};
  }
  function render(time,omen) {
    resize();
    const menu=state.mode==='menu',focus=arenaView();
    const reality=state.reality||lobbyReality;
    const warning=state.finale?.left>0?'ЗАТМЕНИЕ · '+Math.ceil(state.finale.left)+' с':omen?(omen.guardian?'СТРАЖ':'БОСС')+' · '+Math.ceil(omen.left)+' с':'';
    if(omenLabel.textContent!==warning)omenLabel.textContent=warning;
    const revealDelay=reality.previous&&!reducedMotion.matches?1.65:0;
    const sinceReveal=state.time-reality.changedAt-revealDelay;
    const showPhase=Boolean(state.reality)&&state.mode==='playing'&&sinceReveal>=0&&sinceReveal<2.75;
    const hidePhase=!showPhase;
    if(phaseNotice.hidden!==hidePhase)phaseNotice.hidden=hidePhase;
    canvas.dataset.hero=menu?selectedHero:(state.hero||'vanguard');canvas.dataset.weaponLimit=String(WEAPON_SLOT_LIMIT);canvas.dataset.heroUnits=String(heroUnits.length);canvas.dataset.heroActivations=String(state.stats?.heroActivations||0);canvas.dataset.mimicCopied=state.stats?.mimicCopied||'';canvas.dataset.adaptiveHealth=String(state.adaptive?.health||1);canvas.dataset.adaptiveTargetHealth=String(state.adaptive?.targetHealth||1);canvas.dataset.adaptiveDamage=String(state.adaptive?.damage||1);canvas.dataset.adaptiveSpeed=String(state.adaptive?.speed||1);canvas.dataset.expectedLevel=String(state.adaptive?.expectedLevel||1);canvas.dataset.adaptivePressure=String(state.adaptive?.pressure||0);canvas.dataset.adaptiveDominant=String(Boolean(state.adaptive?.dominant));
    // Zoom through the lens so floor, sprites and the exit ring scale together.
    const aspect=canvas.width/canvas.height;
    const zoom=lerp(1,clamp(aspect*1.94,1,2.24),focus.weight);
    const fov=state.finale?.arena ? 1.02 : zoom===1 ? .82 : 2*Math.atan(Math.tan(.41)/zoom);
    const eye=[focus.x,24,focus.z+20],lookTarget=[focus.x,0,focus.z];
    if(!menu&&shake>0){const amount=shake*SCREEN_SHAKE_SCALE*abyss.settings.shake/100;eye[0]+=rand(amount,-amount);eye[1]+=rand(amount*.4,-amount*.4);eye[2]+=rand(amount,-amount);shake=Math.max(0,shake-.055);}
    const vp=mat4Multiply(mat4Perspective(fov,aspect,.1,110),mat4LookAt(eye,lookTarget));
    lastViewProjection=vp;
    const frame=collectVisibleFrame(vp,menu);
    const renderActors=menu?[]:coopActors.filter(actor=>actor.connected&&actor.stats.hp>0);
    const {projectiles:frameProjectiles,beams:frameBeams}=frame;
      const persistentAttackCount=visibleAoeTotal,beamAttackCount=frameBeams.filter(beam=>beam.color!==COLORS.red).length,attachedAttackCount=renderActors.reduce((sum,actor)=>sum+(actor.weapons.orbit?2+Math.floor(actor.weapons.orbit/2)+(actor.relics?.evoOrbit?4:0):0)+(actor.weapons.drone?1+Math.floor(actor.weapons.drone/3):0),0),attackVisualLoad=frameProjectiles.length+persistentAttackCount+beamAttackCount+attachedAttackCount;
      if(playerAttacksFaded?attackVisualLoad<ATTACK_FADE_EXIT:attackVisualLoad>=ATTACK_FADE_ENTER)playerAttacksFaded=!playerAttacksFaded;
      const playerAttackAlpha=(playerAttacksFaded?ATTACK_OVERLOAD_ALPHA:1)*attackOpacity;
    abyss.draw({
      vp,focus,frame,menu,reality,omen,finale:state.finale,actors:renderActors,
      camp:state.camp,embers:state.embers,ambientTime,
      landscape:menu||state.coop?null:landscape,
      obstacles:menu?[]:nearbyObstacles(focus.x,focus.z,Math.max(50,23*canvas.width/canvas.height)),
      seconds:menu?time*.001:state.time, attackAlpha:playerAttackAlpha,
      target:player.lockedTargetNid, consumables:CONSUMABLES, colors:COLORS
    });
    renderCombatTexts();
  }

  function loop(now) {
    const dt=Math.min(.05,(now-last)/1000||0);last=now;ambientTime+=dt;
    if(state.mode==='playing')update(dt);else if(state.mode==='camp')walkAtCamp(dt);else if(state.mode==='remote')updateGuest(dt);else if(state.mode==='menu')player={x:0,z:0,y:0};
    const omen=state.mode==='menu'?null:approachingEncounter();
    if(state.skills)audio.scene(state.mode,runTime(),state.time,omen,state.finale,dt);
    audio.update();
    render(now,omen);requestAnimationFrame(loop);
  }

  // ---------- Input ----------
  const customModal=$('#customDifficultyModal');
  function syncDifficultyButtons(){ $$('.difficulty-option').forEach(option=>option.classList.toggle('selected',option.dataset.difficulty===selectedDifficulty)); }
  function selectDifficulty(mode,sound=true){selectedDifficulty=['normal','hardcore','custom'].includes(mode)?mode:'normal';syncDifficultyButtons();syncMenuSummary();if(sound){audio.init();audio.tone(selectedDifficulty==='hardcore'?115:selectedDifficulty==='custom'?570:330,.1,'triangle',.025);}}
  function renderCustomForm(settings){
    const clean=sanitizeCustomSettings(settings);
    $$('[data-custom]').forEach(input=>{const key=input.dataset.custom;input.value=key==='bossCopies'?clean[key]:Math.round(clean[key]*100);});
    updateCustomOutputs();
  }
  function updateCustomOutputs(){ $$('[data-custom]').forEach(input=>{const key=input.dataset.custom,output=$(`[data-output="${key}"]`);output.textContent=key==='bossCopies'?`×${input.value}`:`${input.value}%`;}); }
  function readCustomForm(){const raw={};$$('[data-custom]').forEach(input=>{const key=input.dataset.custom;raw[key]=key==='bossCopies'?Number(input.value):Number(input.value)/100;});return sanitizeCustomSettings(raw);}
  function openCustomDifficulty(){renderCustomForm(customSettings);customModal.classList.remove('hidden');setTimeout(()=>customModal.querySelector('input')?.focus(),0);audio.init();audio.tone(510,.12,'triangle',.025);}
  function closeCustomDifficulty(){customModal.classList.add('hidden');}
  function applyCustomDifficulty(){customSettings=readCustomForm();try{localStorage.setItem('riftCustomDifficulty',JSON.stringify(customSettings));}catch(_error){}selectDifficulty('custom');closeCustomDifficulty();toast('<b>КАСТОМНАЯ СЛОЖНОСТЬ</b> сохранена для следующего забега','#ffbd3d');}
  $$('[data-custom]').forEach(input=>input.addEventListener('input',updateCustomOutputs));
  $('#customResetBtn').addEventListener('click',()=>{renderCustomForm(CUSTOM_DEFAULTS);audio.init();audio.tone(260,.08,'triangle',.02);});
  $('#customCancelBtn').addEventListener('click',closeCustomDifficulty);$('#customCloseBtn').addEventListener('click',closeCustomDifficulty);$('#customApplyBtn').addEventListener('click',applyCustomDifficulty);
  customModal.addEventListener('click',e=>{if(e.target===customModal)closeCustomDifficulty();});

  // ---------- Rift codex ----------
  const codexModal=$('#codexModal'),codexList=$('#codexList'),codexDetail=$('#codexDetail'),codexSearch=$('#codexSearch');
  let codexTab='weapons',codexSelectedId='',codexReturnFocus=null;
  const codexEsc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  function codexEntries(tab=codexTab){
    if(tab==='heroes')return Object.entries(CODEX_HEROES).map(([id,data])=>({id,name:HEROES[id].name,type:'ГЕРОЙ',max:1,...data,codexColor:data.color}));
    if(tab==='weapons')return upgrades.filter(item=>item.type==='ОРУЖИЕ');
    if(tab==='items')return [...upgrades.filter(item=>item.type!=='ОРУЖИЕ'),...bossRelics,...totemUpgrades,...endlessTotems];
    return evolutionUpgrades;
  }
  function codexDescription(item){try{return item.desc?.()||''}catch(_error){return ''}}
  function codexRarity(item){return item.type==='ГЕРОЙ'?{label:item.role||'ГЕРОЙ',color:item.codexColor||'#38f3ff'}:rarityStyle[item.rarity]||rarityStyle.common}
  function codexRequiredItem(evolution){return upgrades.find(item=>item.id===evolution.requires)}
  function codexWeaponItem(id){return upgrades.find(item=>item.id===id&&item.type==='ОРУЖИЕ')}
  const codexNumber=value=>Number(value).toLocaleString('ru-RU',{maximumFractionDigits:2});
  const codexMultiplier=value=>`×${codexNumber(value)}`;
  function codexHeroStats(item){
    const hero=HEROES[item.id],starter=hero.randomStarter?'Случайное атакующее оружие (21 вариант)':hero.starter?`${WEAPON_INFO[hero.starter]?.name||hero.starter} · уровень 1`:'Собственная автоатака · слот не занимает';
    return [['Начальная ветка',RiftCamp.branch(item.id)],['Стартовое оружие',starter],['Здоровье',`${hero.maxHp} HP`],['Глобальный урон',codexMultiplier(hero.damage*HERO_BASE_DAMAGE_MULTIPLIER)],['Скорость движения',codexNumber(hero.speed)],['Броня',String(hero.armor)],['Шанс крита',`${Math.round(hero.crit*100)}%`],['Множитель крита','×2'],['Базовые снаряды','1'],['Базовое пробитие',String(hero.pierce)],['Темп атак',codexMultiplier(hero.fireRate||1)],['Размер атак','×1'],['Скорость снарядов',codexMultiplier(hero.projSpeed||1)],['Длительность эффектов',codexMultiplier(hero.duration||1)],['Радиус сбора','4'],['Слоты билда',`${WEAPON_SLOT_LIMIT} оружий · ${ITEM_SLOT_LIMIT} предметов`]];
  }
  function codexSearchText(item,tab){
    const weapon=CODEX_WEAPONS[item.id],evolutionStats=CODEX_EVOLUTION_STATS[item.id]||[],required=tab==='evolutions'?codexRequiredItem(item):null,base=tab==='evolutions'?codexWeaponItem(item.weapon):null,impacts=CODEX_ITEM_IMPACTS[item.id]||[];
    return [item.name,item.type,codexRarity(item).label,item.summary,codexDescription(item),...(item.abilities||[]).flat(),...(item.tags||[]),...(item.preview||[]).flat(),...(tab==='heroes'?codexHeroStats(item).flat():[]),weapon?.summary,...(weapon?.stats||[]).flat(),...(weapon?.impacts||[]),...evolutionStats,...impacts,CODEX_ITEM_NOTES[item.id],required?.name,base?.name].filter(Boolean).join(' ').toLocaleLowerCase('ru');
  }
  function codexLink(tab,id,icon,name,caption){return `<button class="codex-link" type="button" data-codex-open-tab="${tab}" data-codex-open-id="${id}"><span>${codexEsc(icon)}</span><span><b>${codexEsc(name)}</b><small>${codexEsc(caption)}</small></span><i>→</i></button>`}
  function renderOfferLinks(container){
    const show=state.mode==='choice'&&!$('#choiceScreen').classList.contains('hidden');
    container.hidden=!show;
    container.innerHTML=show?'<span>СЕЙЧАС НА ВЫБОР</span>'+currentChoices.map((item,i)=>
      `<button type="button" data-offer="${i}">${inspectorEsc(item.icon)} ${inspectorEsc(item.name)} ↗</button>`).join(''):'';
  }
  function articleTab(item){
    return item.type==='ОРУЖИЕ'?'weapons':item.type==='ЭВОЛЮЦИЯ'?'evolutions':'items';
  }
  function articleStatus(item){
    if(!['paused','choice'].includes(state.mode))return '';
    if(item.type==='ГЕРОЙ')return item.id===state.hero?' · В ИГРЕ':'';
    const rank=item.xpPoints?state.totems[item.id]:item.type==='ОРУЖИЕ'?state.weapons[item.id]:state.relics[item.id];
    const offered=state.mode==='choice'&&currentChoices.some(entry=>entry.id===item.id);
    return (rank?' · В БИЛДЕ '+rank:'')+(offered?' · НА ВЫБОР':'');
  }
  function codexHero(item,lead){
    const rarity=codexRarity(item);
    return `<div class="codex-detail-hero"><div class="codex-detail-icon">${weaponPrints[item.weapon||item.id]?choicePrint(item):codexEsc(item.icon)}</div><div><span class="codex-detail-kicker">${codexEsc(rarity.label)} · ${codexEsc(item.type)}${codexEsc(articleStatus(item))}</span><h3>${codexEsc(item.name)}</h3><p class="codex-detail-lead">${codexEsc(lead)}</p></div></div>`;
  }
  function codexStats(stats){return `<div class="codex-stat-grid">${stats.map(([label,value])=>`<div class="codex-stat"><span>${codexEsc(label)}</span><b>${codexEsc(value)}</b></div>`).join('')}</div>`}
  function codexTags(tags){return `<div class="codex-tags">${tags.map(tag=>`<span class="codex-tag">${codexEsc(tag)}</span>`).join('')}</div>`}
  function codexAbilities(abilities){return `<div class="codex-ability-list">${abilities.map(([name,effect])=>`<div class="codex-ability"><b>${codexEsc(name)}</b><p>${codexEsc(effect)}</p></div>`).join('')}</div>`}
  function renderCodexCharacter(item){
    const hero=HEROES[item.id],starter=hero.starter&&codexWeaponItem(hero.starter);
    codexDetail.style.setProperty('--codex-color',item.codexColor);
    codexDetail.innerHTML=codexHero(item,item.summary)+
      `<section class="codex-section"><h4>ВСЕ БАЗОВЫЕ ХАРАКТЕРИСТИКИ</h4>${codexStats(codexHeroStats(item))}</section>`+
      `<section class="codex-section"><h4>ВОЗМОЖНОСТИ И ОГРАНИЧЕНИЯ</h4>${codexAbilities(item.abilities)}</section>`+
      `<section class="codex-section"><h4>СТИЛЬ ИГРЫ</h4>${codexTags(item.tags)}</section>`+
      (starter?`<section class="codex-section"><h4>СТАРТОВОЕ СНАРЯЖЕНИЕ</h4><div class="codex-links">${codexLink('weapons',starter.id,starter.icon,starter.name,'Стартует на 1-м уровне')}</div></section>`:'')+
      `<p class="codex-note">Характеристики указаны для обычной сложности на старте забега, до предметов, тотемов и временных усилений. В режиме «Хардкор» максимальное здоровье любого героя принудительно становится равно 1 HP.</p>`;
  }
  function renderCodexWeapon(item){
    const data=CODEX_WEAPONS[item.id]||{summary:codexDescription(item),stats:[],impacts:[]},evolution=evolutionUpgrades.find(entry=>entry.weapon===item.id),required=evolution&&codexRequiredItem(evolution),rarity=codexRarity(item);
    codexDetail.style.setProperty('--codex-color',rarity.color);
    codexDetail.innerHTML=codexHero(item,data.summary)+
      `<section class="codex-section"><h4>ХАРАКТЕРИСТИКИ ПО УРОВНЮ</h4>${codexStats(data.stats)}</section>`+
      `<section class="codex-section"><h4>ЧТО УСИЛИВАЕТ ОРУЖИЕ</h4>${codexTags(data.impacts)}</section>`+
      `<p class="codex-note"><b>L</b> — текущий уровень оружия от 1 до ${item.max}. Итоговый урон дополнительно умножается на урон героя, критические попадания и активные ситуационные бонусы. Формулы показывают базовые параметры до этих глобальных модификаторов.</p>`+
      (evolution?`<section class="codex-section"><h4>ЭВОЛЮЦИЯ</h4><div class="codex-links">${codexLink('evolutions',evolution.id,evolution.icon,evolution.name,`8-й уровень + ${required?.name||'нужный предмет'}`)}</div></section>`:'');
  }
  function renderCodexItem(item){
    const rarity=codexRarity(item),isBoss=bossRelics.includes(item),isResonance=riftResonanceUpgrades.includes(item),impacts=item.xpPoints?['Сложность','Опыт']:isResonance?(item.preview||[]).map(([label])=>label):CODEX_ITEM_IMPACTS[item.id]||['Особый эффект'],note=item.xpPoints?'Бонусы опыта тотемов складываются. Часть сверх 20% делится пополам.':CODEX_ITEM_NOTES[item.id],evolutions=evolutionUpgrades.filter(entry=>entry.requires===item.id),unlockRequirement=itemUnlockRequirementText(item),rules=[['Максимальный ранг',isResonance?'Без предела':String(item.max)],['Редкость',rarity.label],['Слот',isBoss?'Отдельная босс-реликвия':isResonance?'Не занимает слот':`1 слот предмета из ${ITEM_SLOT_LIMIT}`],['Рост ранга',isResonance||item.xpPoints?'За выбор':item.max===1?'Один ранг':'Автоматически в бою']];
    if(item.xpPoints){
      rules[2]=['Слот','Не занимает слот'];
      rules.push(['Базовый бонус опыта за ранг','+'+item.xpPoints+'%']);
    }
    if(isResonance)rules.push(['Появляется после','Исчерпания обычных улучшений и эволюций']);
    if(unlockRequirement)rules.push(['Сочетается с',unlockRequirement]);
    codexDetail.style.setProperty('--codex-color',rarity.color);
    codexDetail.innerHTML=codexHero(item,codexDescription(item))+
      `<section class="codex-section"><h4>ПРАВИЛА ПРЕДМЕТА</h4>${codexStats(rules)}</section>`+
      `<section class="codex-section"><h4>ВЛИЯЕТ НА ХАРАКТЕРИСТИКИ</h4>${codexTags(impacts)}</section>`+
      (note?`<p class="codex-note">${codexEsc(note)}</p>`:'')+
      (evolutions.length?`<section class="codex-section"><h4>ИСПОЛЬЗУЕТСЯ В ЭВОЛЮЦИИ</h4><div class="codex-links">${evolutions.map(evolution=>codexLink('evolutions',evolution.id,evolution.icon,evolution.name,WEAPON_INFO[evolution.weapon]?.name||'Оружие')).join('')}</div></section>`:'');
  }
  function renderCodexEvolution(item){
    const rarity=codexRarity(item),weapon=codexWeaponItem(item.weapon),required=codexRequiredItem(item),changes=CODEX_EVOLUTION_STATS[item.id]||[];
    codexDetail.style.setProperty('--codex-color',rarity.color);
    codexDetail.innerHTML=codexHero(item,codexDescription(item))+
      `<section class="codex-section"><h4>УСЛОВИЕ ЭВОЛЮЦИИ</h4><div class="codex-effect"><b>${codexEsc(weapon?.name||item.weapon)}</b> должен достигнуть 8-го уровня, а <b>${codexEsc(required?.name||item.requires)}</b> — быть изучен. Потрать 3 очка на узел эволюции у костра. Предмет можно снять.</div></section>`+
      `<section class="codex-section"><h4>ИЗМЕНЕНИЯ ОРУЖИЯ</h4>${codexStats(changes.map((value,index)=>[`Модификатор ${String(index+1).padStart(2,'0')}`,value]))}</section>`+
      `<section class="codex-section"><h4>СВЯЗАННЫЕ ЗАПИСИ</h4><div class="codex-links">${codexLink('weapons',weapon.id,weapon.icon,weapon.name,'Базовое оружие')}${codexLink('items',required.id,required.icon,required.name,'Требуемый предмет')}</div></section>`;
  }
  function renderCodexDetail(item){
    for(const button of $$('#codexOffers button')){
      button.setAttribute('aria-pressed',String(currentChoices[Number(button.dataset.offer)]?.id===item?.id));
    }
    if(!item){codexDetail.style.removeProperty('--codex-color');codexDetail.innerHTML='<div class="codex-detail-placeholder">Ничего не найдено. Измените поисковый запрос.</div>';return}
    if(codexTab==='heroes')renderCodexCharacter(item);else if(codexTab==='weapons')renderCodexWeapon(item);else if(codexTab==='items')renderCodexItem(item);else renderCodexEvolution(item);
  }
  function renderCodex(){
    const query=codexSearch.value.trim().toLocaleLowerCase('ru'),all=codexEntries(),visible=query?all.filter(item=>codexSearchText(item,codexTab).includes(query)):all;
    if(!visible.some(item=>item.id===codexSelectedId))codexSelectedId=visible[0]?.id||'';
    $$('.codex-tab').forEach(tab=>{const selected=tab.dataset.codexTab===codexTab;tab.classList.toggle('selected',selected);tab.setAttribute('aria-selected',String(selected));});
    codexList.innerHTML=visible.length?visible.map(item=>{const rarity=codexRarity(item),selected=item.id===codexSelectedId,subtitle=codexTab==='heroes'?item.role:codexTab==='evolutions'?`${WEAPON_INFO[item.weapon]?.name||item.weapon} · ${rarity.label}`:`${item.type} · ${rarity.label}`,rank=codexTab==='heroes'?'ГЕРОЙ':item.max===1?'1 РАНГ':`MAX ${item.max}`;return `<button class="codex-entry${selected?' selected':''}" type="button" data-codex-id="${item.id}" style="--codex-color:${rarity.color}" aria-current="${selected?'true':'false'}"><span class="codex-entry-icon">${codexEsc(item.icon)}</span><span class="codex-entry-copy"><b>${codexEsc(item.name)}</b><small>${codexEsc(subtitle)}</small></span><span class="codex-entry-rank">${rank}</span></button>`}).join(''):'<div class="codex-empty">По этому запросу записей нет.<br>Попробуйте другое название или характеристику.</div>';
    renderCodexDetail(visible.find(item=>item.id===codexSelectedId));
  }
  function syncCodexCounts(){
    const heroes=codexEntries('heroes').length,weapons=codexEntries('weapons').length,items=codexEntries('items').length,evolutions=codexEntries('evolutions').length;
    $('#codexHeroesCount').textContent=heroes;$('#codexWeaponsCount').textContent=weapons;$('#codexItemsCount').textContent=items;$('#codexEvolutionsCount').textContent=evolutions;$('#codexSummary').textContent=`${heroes} героев · ${weapons} оружий · ${items} предметов · ${evolutions} эволюций`;
  }
  function revealCodexEntry(){
    codexDetail.scrollTop=0;
    codexList.querySelector('[aria-current="true"]')?.scrollIntoView({block:'nearest'});
  }
  function openCodex(tab='weapons',id='',returnFocus=document.activeElement){
    codexReturnFocus=returnFocus;
    codexTab=['heroes','weapons','items','evolutions'].includes(tab)?tab:'weapons';
    codexSelectedId=id;codexSearch.value='';
    const fromBuild=!$('#buildInspector').classList.contains('hidden');
    $('#buildInspector').inert=fromBuild;
    $('#choiceScreen').inert=state.mode==='choice';
    $('#codexCloseBtn').textContent=fromBuild?'[ESC] К БИЛДУ':state.mode==='choice'?'[ESC] К ВЫБОРУ':'[ESC] НАЗАД';
    renderOfferLinks($('#codexOffers'));
    syncCodexCounts();renderCodex();
    codexModal.classList.remove('hidden');
    codexList.scrollTop=0;revealCodexEntry();
    if(matchMedia('(pointer: fine)').matches)codexSearch.focus({preventScroll:true});
    else $('#codexCloseBtn').focus({preventScroll:true});
    audio.init();audio.tone(540,.1,'triangle',.022);
  }
  function closeCodex(){
    codexModal.classList.add('hidden');
    $('#buildInspector').inert=false;
    $('#choiceScreen').inert=state.mode==='choice'&&!$('#buildInspector').classList.contains('hidden');
    if(codexReturnFocus?.isConnected)codexReturnFocus.focus({preventScroll:true});
    codexReturnFocus=null;
  }
  function openUpgradeArticle(item,trigger){
    if(!item)return;
    openCodex(articleTab(item),item.id,trigger);
  }
  function openChoiceArticle(){
    if($('#choiceScreen').classList.contains('hidden'))return;
    const card=$('#choiceCards .choice-card:is(:hover,:focus)');
    openUpgradeArticle(currentChoices[Number(card?.dataset.index||0)],card||$('#choiceCodex'));
  }
  $('#choiceBuild').addEventListener('click',()=>toggleBuildInspector(true));
  $('#choiceCodex').addEventListener('click',openChoiceArticle);
  $('#buildCodex').addEventListener('click',()=>openCodex('items','',$('#buildCodex')));
  for(const button of $$('[data-build-page]'))button.addEventListener('click',()=>setBuildPage(button.dataset.buildPage));
  $('#buildOffers').addEventListener('click',event=>{
    const button=event.target.closest('[data-offer]');
    if(button)openUpgradeArticle(currentChoices[Number(button.dataset.offer)],button);
  });
  $('#codexOffers').addEventListener('click',event=>{
    const button=event.target.closest('[data-offer]');
    if(!button)return;
    const item=currentChoices[Number(button.dataset.offer)];
    if(!item)return;
    codexTab=articleTab(item);codexSelectedId=item.id;codexSearch.value='';
    renderCodex();revealCodexEntry();
  });
  $('#inspectorInventoryDetail').addEventListener('click',event=>{
    const button=event.target.closest('#inspectInCodex'),entry=inspectorInventoryEntries.get(inspectorInventorySelected);
    if(button&&entry)openUpgradeArticle(entry.evolution||entry.item,button);
  });
  $$('.codex-tab').forEach(tab=>tab.addEventListener('click',()=>{
    codexTab=tab.dataset.codexTab;codexSelectedId='';codexSearch.value='';
    renderCodex();codexList.scrollTop=0;revealCodexEntry();
  }));
  codexSearch.addEventListener('input',()=>{renderCodex();codexList.scrollTop=0;codexDetail.scrollTop=0;});
  codexList.addEventListener('click',event=>{
    const entry=event.target.closest('[data-codex-id]');if(!entry)return;
    codexSelectedId=entry.dataset.codexId;
    for(const row of codexList.querySelectorAll('[data-codex-id]')){
      row.classList.toggle('selected',row===entry);
      row.setAttribute('aria-current',String(row===entry));
    }
    renderCodexDetail(codexEntries().find(item=>item.id===codexSelectedId));
    revealCodexEntry();
  });
  codexDetail.addEventListener('click',event=>{
    const link=event.target.closest('[data-codex-open-tab]');if(!link)return;
    codexTab=link.dataset.codexOpenTab;codexSelectedId=link.dataset.codexOpenId;
    codexSearch.value='';renderCodex();revealCodexEntry();
    codexList.querySelector('[aria-current="true"]')?.focus({preventScroll:true});
  });
  function codexKeys(e){
    if(e.code==='Escape'){
      e.preventDefault();
      if(!e.repeat)closeCodex();
    }else if(e.code==='Tab'){
      const controls=Array.from(codexModal.querySelectorAll('button:not(:disabled),input')).filter(x=>x.getClientRects().length);
      const first=controls[0],last=controls.at(-1);
      if(e.shiftKey&&e.target===first){e.preventDefault();last?.focus();}
      if(!e.shiftKey&&e.target===last){e.preventDefault();first?.focus();}
    }else if((e.target===codexSearch||codexList.contains(e.target))&&['ArrowUp','ArrowDown'].includes(e.code)){
      e.preventDefault();
      const active=codexList.querySelector('[aria-current="true"]');
      const next=e.code==='ArrowUp'?active?.previousElementSibling:active?.nextElementSibling;
      if(next){next.click();if(e.target!==codexSearch)next.focus({preventScroll:true});}
    }
  }
  $('#codexBtn').addEventListener('click',event=>openCodex('weapons','',event.currentTarget));$('#codexBtnPause').addEventListener('click',event=>openCodex('weapons','',event.currentTarget));$('#codexCloseBtn').addEventListener('click',closeCodex);codexModal.addEventListener('click',event=>{if(event.target===codexModal)closeCodex()});

  // ---------- LAN co-op ----------
  const coopModal=$('#coopModal');
  function coopStatus(text,error=false){const el=$('#coopStatus');el.textContent=text;el.classList.toggle('error',error);}
  function playerName(fallback='Игрок'){return ($('#coopName').value.trim()||fallback).slice(0,24);}
  function sendCoop(message){const socket=coopNet.socket;if(socket&&socket.readyState===WebSocket.OPEN)try{socket.send(JSON.stringify(message));}catch(_error){}}
  function websocketUrl(){return location.protocol==='http:'||location.protocol==='https:'?`${location.protocol==='https:'?'wss':'ws'}://${location.host}/ws`:'';}
  function closeCoop(reset=true){
    coopNet.manualClose=true;clearTimeout(coopNet.reconnectTimer);if(coopNet.socket)try{coopNet.socket.close();}catch(_error){}
    coopNet.socket=null;coopNet.connected=false;if(reset){coopNet.mode='solo';coopNet.room='';coopNet.peerReady=null;coopNet.guestConfig=null;}
  }
  function resetLobby(){
    $('#coopActions').classList.remove('hidden');$('#coopLobby').classList.add('hidden');$('#coopStartBtn').disabled=true;coopStatus(websocketUrl()?'Выберите: создать комнату или подключиться по коду':'Откройте игру через COOP.bat, чтобы запустить локальный сервер',!websocketUrl());
  }
  function openCoopModal(){coopModal.classList.remove('hidden');resetLobby();setTimeout(()=>$('#coopName').focus(),0);audio.init();audio.tone(470,.1,'triangle',.025);}
  function closeCoopModal(){if(state.mode==='menu')closeCoop();coopModal.classList.add('hidden');}
  function updateLobby(role,message){
    $('#coopActions').classList.add('hidden');$('#coopLobby').classList.remove('hidden');$('#coopRoomCode').textContent=coopNet.room||'----';
    if(role==='host'){
      const address=(message.addresses||[]).find(item=>!item.includes('127.0.0.1'))||location.href;$('#coopAddress').textContent=`Второй компьютер: ${address}`;
      $('#coopPlayers').innerHTML='';const host=document.createElement('span'),guest=document.createElement('span');host.textContent=`1. ${playerName('Хост')} (хост)`;guest.textContent='2. Ожидание игрока…';guest.className='waiting';$('#coopPlayers').append(host,guest);$('#coopStartBtn').classList.remove('hidden');
    }else{
      $('#coopAddress').textContent='Подключено. Хост запустит забег, когда будет готов.';$('#coopPlayers').innerHTML='';const host=document.createElement('span'),guest=document.createElement('span');host.textContent=`1. ${message.hostName||'Хост'} (хост)`;guest.textContent=`2. ${playerName('Игрок 2')} (вы)`;$('#coopPlayers').append(host,guest);$('#coopStartBtn').classList.add('hidden');
    }
  }
  function connectCoop(role,room='',reconnect=false){
    const url=websocketUrl();if(!url){coopStatus('Сначала запустите COOP.bat и откройте адрес http://localhost:8787',true);return;}
    if(coopNet.socket&&coopNet.socket.readyState<2){coopNet.manualClose=true;coopNet.socket.close();}
    coopNet.mode=role;coopNet.room=room;coopNet.manualClose=false;coopStatus(reconnect?'Переподключение…':'Подключение к серверу…');
    const socket=new WebSocket(url);coopNet.socket=socket;
    socket.addEventListener('open',()=>{coopNet.connected=true;sendCoop({type:'hello',role,room:coopNet.room,name:playerName(role==='host'?'Хост':'Игрок 2'),version:'17'});});
    socket.addEventListener('message',event=>{let message;try{message=JSON.parse(event.data);}catch(_error){return;}handleCoopMessage(message);});
    socket.addEventListener('close',()=>{
      if(coopNet.socket!==socket)return;coopNet.connected=false;
      if(!coopNet.manualClose&&role==='guest'&&coopNet.room){coopStatus('Связь потеряна — переподключение…',true);clearTimeout(coopNet.reconnectTimer);coopNet.reconnectTimer=setTimeout(()=>connectCoop('guest',coopNet.room,true),1800);}
      else if(!coopNet.manualClose){coopStatus(role==='host'?'Сервер отключён. Забег продолжится без второго игрока.':'Связь с хостом потеряна',true);}
    });
    socket.addEventListener('error',()=>coopStatus('Не удалось подключиться. Проверьте COOP.bat и брандмауэр.',true));
  }
  function handleCoopMessage(message){
    if(message.type==='error'){coopStatus(message.message||'Ошибка подключения',true);return;}
    if(message.type==='room'){
      coopNet.room=message.room;updateLobby(message.role,message);coopStatus(message.role==='host'?'Комната создана. Ждём второго игрока.':'Готово. Ожидаем запуска хостом.');
      if(message.role==='guest')sendCoop({type:'ready',name:playerName('Игрок 2'),hero:selectedHero,graphics:selectedGraphics});return;
    }
    if(message.type==='peer'){
      if(coopNet.mode==='host'&&message.status==='guest-joined'){coopStatus(`${message.name||'Игрок 2'} подключился — получаем настройки…`);}
      if(message.status==='guest-left'){
        const actor=actorById('p2');if(actor){actor.connected=false;actor.input={x:0,z:0};}$('#coopStartBtn').disabled=true;coopStatus('Второй игрок отключился. Можно дождаться переподключения.',true);updatePeerHud();
      }
      if(message.status==='host-left')coopStatus('Хост завершил комнату',true);return;
    }
    if(coopNet.mode==='host'){
      if(message.type==='ready'){
        coopNet.peerReady={name:String(message.name||'Игрок 2').slice(0,24),hero:HEROES[message.hero]?message.hero:'vanguard'};
        const entries=$('#coopPlayers').children;if(entries[1]){entries[1].textContent=`2. ${coopNet.peerReady.name}`;entries[1].className='ready';}$('#coopStartBtn').disabled=false;coopStatus('Оба игрока готовы. Можно начинать.');
        const actor=actorById('p2');if(state.mode==='playing'&&actor){actor.connected=true;actor.name=coopNet.peerReady.name;sendRunState();sendSnapshot(true);resendActorChoice(actor);}return;
      }
      if(message.type==='input'){const actor=actorById('p2');if(actor){actor.input={x:clamp(Number(message.x)||0,-1,1),z:clamp(Number(message.z)||0,-1,1)};const targetNid=Math.max(0,Math.floor(Number(message.targetNid)||0));actor.entity.lockedTargetNid=targetNid&&enemies.some(enemy=>enemy.nid===targetNid&&!enemy.dead)?targetNid:0;actor.lastInput=performance.now();actor.lastInputSeq=Math.max(actor.lastInputSeq||0,Number(message.seq)||0);}return;}
      if(message.type==='target'){const actor=actorById('p2');if(actor){const targetNid=Math.max(0,Math.floor(Number(message.targetNid)||0));actor.entity.lockedTargetNid=targetNid&&enemies.some(enemy=>enemy.nid===targetNid&&!enemy.dead)?targetNid:0;actor.entity.prismTarget=0;actor.entity.prismLock=0;}return;}
      if(message.type==='choice'){applyCompactChoice(actorById('p2'),clamp(Math.floor(Number(message.index)||0),0,2));return;}
      if(message.type==='choice-action'){compactChoiceAction(actorById('p2'),String(message.action||''));return;}
      if(message.type==='debug'){const actor=actorById('p2'),result=executeDebugCommand(String(message.line||''),actor);if(!$('#devConsole').classList.contains('hidden'))consoleLine(`[ГОСТЬ] ${message.line}`,'command');sendCoop({type:'event',event:'debug-result',actorId:'p2',ok:result.ok,text:result.text});return;}
      if(message.type==='request-sync'){if(state.mode==='end')sendCoop({type:'game-over',win:Boolean(state.runWon),time:state.time,runPace:state.runPace,runDuration:runDuration(),timelineScale:runTimelineScale(),xpPace:state.xpPace});else{sendRunState();sendSnapshot(true);}return;}
    }else if(coopNet.mode==='guest'){
      if(message.type==='run-state'){startRemoteRun(message);return;}
      if(message.type==='snapshot'){applySnapshot(message);return;}
      if(message.type==='choice-offer'){if(message.actorId==='p2'){renderCompactChoice(message.kind,message.choices,true,message.mode||'',message.meta||null);$('#coopChoicePanel').classList.remove('waiting');}return;}
      if(message.type==='event'&&message.event==='choice-picked'&&message.actorId==='p2'){$('#coopChoicePanel').classList.add('hidden');$('#coopChoicePanel').classList.remove('waiting');coopNet.buildDirty=true;return;}
      if(message.type==='event'&&message.event==='continue-endless'){state.time=Number(message.time)||state.time;enterEndless(true);return;}
      if(message.type==='event'&&message.event==='debug-result'&&message.actorId==='p2'){consoleLine(message.text,message.ok?'ok':'error');coopNet.buildDirty=true;return;}
      if(message.type==='game-over'){showRemoteEnd(Boolean(message.win),message);return;}
    }
  }
  function startCoopHost(){
    if(coopNet.mode!=='host'||!coopNet.peerReady)return;audio.init();state=makeRun();state.coop=true;player={x:-1.3,z:0,y:0,dir:0,moving:false};enemies=[];activeStandards=[];projectiles=[];enemyProjectiles=[];gems=[];particles=[];beams=[];zones=[];consumables=[];worldTotems=[];pendingLevels=0;pendingChests=0;shake=0;uiTick=uiSlowTick=0;nextNetId=1;abyss.reset();bloodEvents.length=0;
    const host=captureLocalActor('p1',playerName('Хост')),guest=createActor('p2',coopNet.peerReady.name,coopNet.peerReady.hero,state.hardcore);host.entity=player;host.local=true;guest.local=false;coopActors=[host,guest];remotePlayer=guest.entity;
    for(const actor of coopActors)applyChallengeLoadout(actor);
    document.body.classList.toggle('rtx-mode',state.graphics==='rtx');$('#menu').classList.remove('active');coopModal.classList.add('hidden');$('#hud').classList.remove('hidden');$('#endScreen').classList.add('hidden');$('#pauseScreen').classList.add('hidden');$('#choiceScreen').classList.add('hidden');$('#coopPeerHud').classList.remove('hidden');
    for(let i=0;i<12;i++){const e=spawnEnemy(i%4===0?'runner':'grunt'),focus=spawnFocus(),a=i/12*TAU,d=10+(i%3)*2;e.x=focus.x+Math.cos(a)*d;e.z=focus.z+Math.sin(a)*d;}
    updateSlots();updateUI(true);updatePeerHud();sendRunState();sendSnapshot(true);toast(`<b>${state.challengeName}</b> · SEED ${state.seedCode}`,'#ffbd3d');audio.tone(440,.15,'sawtooth',.04);
  }
  function sendRunState(){sendCoop({type:'run-state',difficulty:state.difficulty,hardcore:state.hardcore,custom:state.custom,totems:state.totems,time:state.time,runPace:state.runPace,runDuration:runDuration(),timelineScale:runTimelineScale(),xpPace:state.xpPace,challenge:state.challenge,challengeName:state.challengeName,seedCode:state.seedCode,bossOrder:state.bossOrder,endless:Boolean(state.endless),endlessNextBoss:state.endlessNextBoss,endlessNextTotem:state.endlessNextTotem});}
  function actorWire(actor){const stats={...actor.stats};delete stats.damageHistory;delete stats.recentDamage;return{id:actor.id,name:actor.name,hero:actor.hero,hardcore:actor.hardcore,connected:actor.connected,invuln:actor.invuln||0,debugGod:Boolean(actor.debugGod),inputAck:actor.lastInputSeq||0,entity:{x:netRound(actor.entity.x),z:netRound(actor.entity.z),dir:netRound(actor.entity.dir),moving:Boolean(actor.entity.moving),lockedTargetNid:Math.max(0,Math.floor(Number(actor.entity.lockedTargetNid)||0))},stats,weapons:{...actor.weapons},relics:{...actor.relics},buffs:{...actor.buffs}};}
  function sendSnapshot(force=false){
    const socket=coopNet.socket;if(coopNet.mode!=='host'||!coopNet.connected||!socket||socket.readyState!==WebSocket.OPEN||socket.bufferedAmount>384*1024)return;const guest=actorById('p2');if(!guest)return;
    const enemyLimit=enemies.length>700?320:enemies.length>400?380:460,visibleEnemies=netVisible(enemies.filter(e=>!e.dead),guest.entity,enemyLimit,52,e=>e.boss||e.miniboss||e.nid===guest.entity.lockedTargetNid),visibleProjectiles=netVisible(projectiles,guest.entity,200,48),visibleEnemyProjectiles=netVisible(enemyProjectiles,guest.entity,120,50),visibleGems=netVisible(gems,guest.entity,160,46),visibleZones=netVisible(zones,guest.entity,100,48),visibleConsumables=netVisible(consumables,guest.entity,32,50),visibleTotems=netVisible(worldTotems,guest.entity,12,58);
    const snapshot={type:'snapshot',net:2,seq:++coopNet.seq,time:netRound(state.time),runPace:state.runPace,runDuration:runDuration(),timelineScale:runTimelineScale(),xpPace:state.xpPace,challenge:state.challenge,challengeName:state.challengeName,seedCode:state.seedCode,threatTier:state.threatTier,nextHorde:netRound(state.nextHorde),hordeRemaining:state.hordeRemaining,hordeDuration:netRound(state.hordeDuration),hordes:state.hordes,totems:state.totems,difficulty:state.difficulty,endless:Boolean(state.endless),endlessNextBoss:state.endlessNextBoss,endlessNextTotem:state.endlessNextTotem,actors:coopActors.map(actorWire),
      enemies:visibleEnemies.map(packEnemy),projectiles:visibleProjectiles.map(packProjectile),enemyProjectiles:visibleEnemyProjectiles.map(packProjectile),
      gems:visibleGems.map(g=>[netRound(g.x),netRound(g.z),netColorIndex(g.color)]),zones:visibleZones.map(packZone),consumables:visibleConsumables.map(c=>[netRound(c.x),netRound(c.z),c.type,netRound(c.seed)]),worldTotems:visibleTotems.map(t=>[netRound(t.x),netRound(t.z),netRound(t.seed)]),beams:netVisible(beams.map(beam=>({...beam,x:(beam.x1+beam.x2)/2,z:(beam.z1+beam.z2)/2})),guest.entity,60,52).map(b=>[netRound(b.x1),netRound(b.z1),netRound(b.x2),netRound(b.z2),netRound(b.life),netRound(b.max),netColorIndex(b.color),b.kind||"",b.evolved?1:0])};
    snapshot.stains=bloodEvents.splice(0);sendCoop(snapshot);if(force)coopNet.snapshotClock=.12;
  }
  function startRemoteRun(message){
    const shell=makeRun(),pace=RUN_PACES[message.runPace]||RUN_PACES.standard,challenge=CHALLENGES[message.challenge]?message.challenge:'classic';state={...shell,mode:'remote',coop:true,time:Number(message.time)||0,runPace:RUN_PACES[message.runPace]?message.runPace:'standard',runDuration:Number(message.runDuration)||pace.duration,timelineScale:Number(message.timelineScale)||pace.timelineScale,xpPace:Number(message.xpPace)||pace.xpPace,challenge,challengeName:message.challengeName||CHALLENGES[challenge].name,seedCode:normalizeSeed(message.seedCode)||shell.seedCode,bossOrder:Array.isArray(message.bossOrder)?message.bossOrder:shell.bossOrder,difficulty:message.difficulty||shell.difficulty,hardcore:Boolean(message.hardcore),custom:Boolean(message.custom),totems:message.totems||{},endless:Boolean(message.endless),endlessNextBoss:Number(message.endlessNextBoss)||0,endlessNextTotem:Number(message.endlessNextTotem)||0};enemies=[];activeStandards=[];projectiles=[];enemyProjectiles=[];gems=[];particles=[];beams=[];zones=[];consumables=[];worldTotems=[];coopActors=[];nextNetId=1;coopNet.lastSnapshotSeq=0;coopNet.buildReady=false;coopNet.buildDirty=false;coopNet.totemKey='';abyss.reset();bloodEvents.length=0;
    document.body.classList.toggle('rtx-mode',selectedGraphics==='rtx');$('#menu').classList.remove('active');coopModal.classList.add('hidden');$('#hud').classList.remove('hidden');$('#endScreen').classList.add('hidden');$('#pauseScreen').classList.add('hidden');$('#choiceScreen').classList.add('hidden');$('#coopPeerHud').classList.remove('hidden');coopStatus('Забег запущен');
  }
  function applySnapshot(snapshot){
    if(coopNet.mode!=='guest'||!['remote','end'].includes(state.mode))return;const previousLocalTarget=actorById('p2')?.entity?.lockedTargetNid||0,sequence=Number(snapshot.seq)||0;if(sequence&&sequence<=coopNet.lastSnapshotSeq)return;coopNet.lastSnapshotSeq=sequence;coopNet.lastSnapshot=performance.now();if(state.mode==='end')return;state.time=Number(snapshot.time)||state.time;if(RUN_PACES[snapshot.runPace])state.runPace=snapshot.runPace;state.runDuration=Number(snapshot.runDuration)||state.runDuration;state.timelineScale=Number(snapshot.timelineScale)||state.timelineScale;state.xpPace=Number(snapshot.xpPace)||state.xpPace;if(CHALLENGES[snapshot.challenge])state.challenge=snapshot.challenge;state.challengeName=snapshot.challengeName||CHALLENGES[state.challenge]?.name||state.challengeName;state.seedCode=normalizeSeed(snapshot.seedCode)||state.seedCode;state.threatTier=snapshot.threatTier||0;state.nextHorde=snapshot.nextHorde||0;state.hordeRemaining=snapshot.hordeRemaining||0;state.hordeDuration=Number(snapshot.hordeDuration)||0;state.hordes=snapshot.hordes||0;state.totems=snapshot.totems||{};state.difficulty=snapshot.difficulty||state.difficulty;state.endless=Boolean(snapshot.endless);state.endlessNextBoss=Number(snapshot.endlessNextBoss)||0;state.endlessNextTotem=Number(snapshot.endlessNextTotem)||0;
    const previous=new Map(coopActors.map(actor=>[actor.id,actor]));coopActors=(snapshot.actors||[]).map(data=>{const actor=previous.get(data.id)||createActor(data.id,data.name,data.hero,data.hardcore);actor.name=data.name;actor.hero=data.hero;actor.hardcore=data.hardcore;actor.connected=data.connected;actor.invuln=data.invuln||0;actor.debugGod=Boolean(data.debugGod);actor.lastInputAck=data.inputAck||0;actor.stats=data.stats;actor.weapons=data.weapons;actor.relics=data.relics;actor.buffs=data.buffs;actor.local=data.id==='p2';actor.entity.tx=data.entity.x;actor.entity.tz=data.entity.z;actor.entity.dir=data.entity.dir;actor.entity.moving=data.entity.moving;actor.entity.lockedTargetNid=Math.max(0,Math.floor(Number(data.entity.lockedTargetNid)||0));if(!previous.has(data.id)){actor.entity.x=data.entity.x;actor.entity.z=data.entity.z;}return actor;});
    const local=actorById('p2');if(local){player=local.entity;state.stats=local.stats;state.weapons=local.weapons;state.relics=local.relics;state.buffs=local.buffs;state.hero=local.hero;state.hardcore=local.hardcore;if(previousLocalTarget&&!local.entity.lockedTargetNid)toast('<b>ЦЕЛЬ УНИЧТОЖЕНА</b> · автоприцел восстановлен','#63ffb0');}remotePlayer=actorById('p1')?.entity||null;
    for(const mark of snapshot.stains||[])abyss.stain(state.time,...mark);
    const compact=snapshot.net===2,enemyData=(snapshot.enemies||[]).map(data=>compact?unpackEnemy(data):data),oldEnemies=new Map(enemies.map(e=>[e.nid,e]));enemies=enemyData.map(data=>{const previousEnemy=oldEnemies.get(data.nid),e=previousEnemy||{x:data.x,z:data.z},oldX=e.x,oldZ=e.z;Object.assign(e,data,{tx:data.x,tz:data.z,dead:false});if(previousEnemy){e.x=oldX;e.z=oldZ;if(data.hit>0)abyss.hit(state.time,e,Math.atan2(e.z-player.z,e.x-player.x),false);}return e;});
    if(compact){projectiles=(snapshot.projectiles||[]).map(unpackProjectile);enemyProjectiles=(snapshot.enemyProjectiles||[]).map(unpackProjectile);gems=(snapshot.gems||[]).map(g=>({x:g[0],z:g[1],color:NET_COLORS[g[2]]||COLORS.cyan}));zones=(snapshot.zones||[]).map(unpackZone);consumables=(snapshot.consumables||[]).map(c=>({x:c[0],z:c[1],type:c[2],seed:c[3]}));worldTotems=(snapshot.worldTotems||[]).map(t=>({x:t[0],z:t[1],seed:t[2]}));beams=(snapshot.beams||[]).map(b=>({x1:b[0],z1:b[1],x2:b[2],z2:b[3],life:b[4],max:b[5],color:NET_COLORS[b[6]]||COLORS.cyan,kind:b[7],evolved:!!b[8]}));}else{projectiles=(snapshot.projectiles||[]).map(p=>({...p,hit:new Set()}));enemyProjectiles=(snapshot.enemyProjectiles||[]).map(p=>({...p}));gems=(snapshot.gems||[]).map(g=>({...g}));zones=(snapshot.zones||[]).map(z=>({...z}));consumables=(snapshot.consumables||[]).map(c=>({...c}));worldTotems=(snapshot.worldTotems||[]).map(t=>({...t}));beams=(snapshot.beams||[]).map(b=>({...b}));}
    const totemKey=Object.entries(state.totems).sort(([a],[b])=>a.localeCompare(b)).map(([id,level])=>`${id}:${level}`).join('|');if(!coopNet.buildReady||coopNet.buildDirty||totemKey!==coopNet.totemKey){coopNet.buildReady=true;coopNet.buildDirty=false;coopNet.totemKey=totemKey;updateSlots();}updatePeerHud();
  }
  function currentInput(){let x=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+touchMove.x,z=(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0)+touchMove.z,l=Math.hypot(x,z);if(l>1){x/=l;z/=l;}return{x,z};}
  function updateGuest(dt){
    const local=actorById('p2'),input=currentInput(),inputAmount=Math.hypot(input.x,input.z),blend=1-Math.exp(-10*dt);if(local?.stats.hp>0){const buffStrength=Math.max(.6,1-(local.stats.reversedClock||0)*.03),speed=local.stats.speed*(local.buffs.speed>0?1+.7*buffStrength:1)*(local.stats.bloodContract&&local.stats.hp<local.stats.maxHp*.5?1.12:1);local.entity.x+=input.x*speed*dt;local.entity.z+=input.z*speed*dt;if(inputAmount>.05){local.entity.moveDir=Math.atan2(input.z,input.x);local.entity.moving=true;}else local.entity.moving=false;local.entity.dir=local.entity.moveDir??local.entity.dir;}
    for(const actor of coopActors){if(Number.isFinite(actor.entity.tx)){let strength=blend;if(actor.local){const error=Math.hypot(actor.entity.tx-actor.entity.x,actor.entity.tz-actor.entity.z);strength=inputAmount>.05?(error>6?blend*.045:0):blend*.48;}actor.entity.x+=(actor.entity.tx-actor.entity.x)*strength;actor.entity.z+=(actor.entity.tz-actor.entity.z)*strength;}}
    for(const e of enemies){e.x+=(e.tx-e.x)*blend;e.z+=(e.tz-e.z)*blend;e.hit=Math.max(0,(e.hit||0)-dt);}for(const p of projectiles){p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=(p.vy||0)*dt;if(p.kind==='saw')p.spin=(p.spin||0)+dt*18;}for(const p of enemyProjectiles){p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=(p.vy||0)*dt;p.spin=(p.spin||0)+dt*5;}
    coopNet.inputClock-=dt;if(coopNet.inputClock<=0){sendCoop({type:'input',x:input.x,z:input.z,targetNid:Math.max(0,Math.floor(Number(local?.entity.lockedTargetNid)||0)),seq:++coopNet.seq});coopNet.inputClock=.05;}uiTick-=dt;uiSlowTick-=dt;if(uiTick<=0){const refreshSlow=uiSlowTick<=0;updateUI(refreshSlow);uiTick=.05;if(refreshSlow)uiSlowTick=.2;}
    if(performance.now()-coopNet.lastSnapshot>4500)coopStatus('Нет данных от хоста — пытаемся восстановить связь…',true);
  }
  function updatePeerHud(){
    if(!isCoop()){$('#coopPeerHud').classList.add('hidden');return;}const peer=actorById(coopNet.mode==='guest'?'p1':'p2');if(!peer)return;$('#coopPeerHud').classList.remove('hidden');$('#coopPeerName').textContent=peer.connected?peer.name:`${peer.name} · ОТКЛЮЧЕН`;$('#coopPeerHp').textContent=`${Math.ceil(peer.stats.hp)} / ${Math.ceil(peer.stats.maxHp)}`;$('#coopPeerHpBar').style.width=`${clamp(peer.stats.hp/peer.stats.maxHp*100,0,100)}%`;$('#coopPeerLevel').textContent=`УРОВЕНЬ ${peer.stats.level}`;
  }
  function showRemoteEnd(win,message={}){if(state.mode==='end')return;state.time=Number(message.time)||state.time;if(RUN_PACES[message.runPace])state.runPace=message.runPace;state.runDuration=Number(message.runDuration)||state.runDuration;state.timelineScale=Number(message.timelineScale)||state.timelineScale;state.xpPace=Number(message.xpPace)||state.xpPace;endGame(win,true);}

  // ---------- Test console ----------
  const devConsole=$('#devConsole'),devInput=$('#devConsoleInput'),devLog=$('#devConsoleLog'),devHistory=[];let devHistoryIndex=0,devWelcomed=false;
  const DEBUG_HELP=`КОМАНДЫ ТЕСТИРОВАНИЯ
help                         справка
god [on|off]                 бессмертие выбранного игрока
time <сек|15m|15:00>         установить время забега
level <значение> [choices]   установить уровень; choices добавит выборы
xp <количество>              выдать опыт
gear <test|broken|reset>     тестовый, сломанный или чистый билд
weapon <id|all> <уровень>    установить уровень оружия
hero <id>                    переключить героя и сбросить его билд
herocheck                    принудительно проверить способность героя
item <id> [ранги]            выдать предмет/улучшение
unlock <id>                  проверить доступность предмета в прокачке
evolve <оружие|all>          выдать условия и эволюционировать оружие
bossrelic <id|all>           выдать уникальную реликвию босса
choice <level|boss|totem>    открыть нужный тестовый выбор
endless                      сразу войти в Бесконечный Разлом
heal                         полностью вылечить
spawn <тип> [количество]     создать врагов
boss [тип] [количество]      создать боссов · breaker/worm/architect/swarmking/mirror
bossattack                   немедленно запустить особую атаку босса
bossphase <1|2> [near]       включить фазу босса; near ставит его рядом
horde [количество]           запустить орду
threat <0-27>                установить уровень угрозы
mapcheck                     проверить стены, спавн и маршруты Лабиринта
enemies clear                удалить врагов и вражеские снаряды
status                       текущие параметры
kill | win                   завершить забег поражением или победой
weapons | items | enemies    показать доступные идентификаторы
clear                        очистить консоль`;
  function consoleLine(text,type='info'){const line=document.createElement('div');line.className=`dev-console-line ${type}`;line.textContent=String(text);devLog.append(line);while(devLog.children.length>220)devLog.firstElementChild.remove();devLog.scrollTop=devLog.scrollHeight;}
  function toggleDevConsole(force){const open=force??devConsole.classList.contains('hidden');devConsole.classList.toggle('hidden',!open);keys={};resetFloatingStick();if(open){if(!devWelcomed){consoleLine('Тестовая консоль активна. Введите help для списка команд.','ok');devWelcomed=true;}setTimeout(()=>devInput.focus(),0);}else{devInput.blur();}}
  function debugTokens(line){return(line.match(/"[^"]*"|'[^']*'|\S+/g)||[]).map(token=>token.replace(/^("|')|("|')$/g,''));}
  function debugTime(value){const raw=String(value||'').trim().toLowerCase();if(/^\d{1,3}:\d{1,2}$/.test(raw)){const [minutes,seconds]=raw.split(':').map(Number);return minutes*60+seconds;}if(raw.endsWith('m'))return Number(raw.slice(0,-1))*60;if(raw.endsWith('s'))return Number(raw.slice(0,-1));return Number(raw);}
  function debugToggle(value,current){const word=String(value||'toggle').toLowerCase();if(['on','1','true','да','вкл'].includes(word))return true;if(['off','0','false','нет','выкл'].includes(word))return false;return!current;}
  function resetDebugBuild(mode,actor){
    const old=state.stats,replacement=defaultStats(state.hero,state.hardcore),level=Math.max(1,old.level||1);replacement.level=level;replacement.xp=0;replacement.xpNeed=xpNeedForLevel(level);replacement.kills=old.kills||0;replacement.damageDone=old.damageDone||0;replacement.damageTaken=old.damageTaken||0;state.stats=replacement;state.weapons=freshWeapons();state.cooldowns=freshCooldowns();state.relics={};state.buffs=freshBuffs();pendingLevels=0;pendingChests=0;if(actor){actor.pendingTotems=0;actor.choice=null;}currentChoices=[];$('#coopChoicePanel').classList.add('hidden');$('#choiceScreen').classList.add('hidden');
    if(mode==='test'||mode==='broken'){
      const broken=mode==='broken',weaponLevel=broken?8:3,arsenal=Object.keys(state.weapons).slice(0,WEAPON_SLOT_LIMIT);for(const id of Object.keys(state.weapons))state.weapons[id]=arsenal.includes(id)?(id==='blaster'?(broken?8:5):weaponLevel):0;
      const s=state.stats;s.damageMult=s.baseDamage*(broken?18:3.2);s.fireRate=broken?8:2.6;s.projectiles=broken?8:3;s.pierce=broken?14:4;s.projSize=broken?2.5:1.45;s.projSpeed=broken?2.2:1.35;s.projectileDamage=broken?2:1.25;s.duration=broken?3:1.55;s.crit=broken?1:.42;s.critMult=broken?5:2.7;s.pickup=broken?80:10;s.xpMult=broken?4:1.5;s.echo=broken?2.5:.44;s.critExplosion=broken?4:1;s.chainBonus=broken?5:1;s.bossSlayer=broken?5:1;s.burnPower=broken?6:2;s.armor=broken?90:24;s.regen=broken?12:2.4;if(!state.hardcore){s.maxHp=broken?1200:260;s.hp=s.maxHp;}state.relics=broken?{power:10,haste:10,multishot:5,echo:5,criticalMass:4}:{power:5,haste:4,multishot:2,echo:2,criticalMass:1};
    }
  }
  function executeDebugCommand(line,actorOverride=null){
    const tokens=debugTokens(line);if(!tokens.length)return{ok:false,text:'Пустая команда'};let command=tokens[0].toLowerCase();const alias={помощь:'help',бог:'god',бессмертие:'god',время:'time',уровень:'level',опыт:'xp',билд:'gear',снаряжение:'gear',оружие:'weapon',герой:'hero',предмет:'item',доступ:'unlock',лечение:'heal',хил:'heal',враг:'spawn',босс:'boss',орда:'horde',угроза:'threat',карта:'mapcheck',статус:'status',смерть:'kill',победа:'win'};command=alias[command]||command;
    if(command==='help'||command==='?')return{ok:true,text:DEBUG_HELP};
    if(!state.stats||state.mode==='menu')return{ok:false,text:'Сначала запустите забег'};
    const actor=actorOverride||coopActors.find(item=>item.local)||coopActors[0],number=(index,fallback=0)=>Number.isFinite(Number(tokens[index]))?Number(tokens[index]):fallback;let text='Готово';
    try{withActor(actor,()=>{
      const s=state.stats;
      if(command==='god'){actor.debugGod=debugToggle(tokens[1],Boolean(actor.debugGod));text=`Бессмертие ${actor.name}: ${actor.debugGod?'ВКЛ':'ВЫКЛ'}`;}
      else if(command==='time'){
        const value=debugTime(tokens[1]);
        if(!Number.isFinite(value)||value<0)throw Error('Пример: time 05:00, time 5m или time 300');
        const next=clamp(value,0,state.endless?359999:runDuration());
        if(!state.skills)state.time=next;
        else{
          if(state.finale?.arena)throw Error('В Последнем круге время забега зафиксировано');
          state.runClock=next;
          if(!state.endless){
            // Seeking to an encounter skips earlier fights, but keeps the one at the cursor.
            state.bossIndex=scheduledBossTimes().filter(at=>pacedDelay(at)<next).length;
            state.milestoneIndex=guardianTimes.filter(at=>pacedDelay(at)<next).length;
            state.reality.ritual=null;
            state.finale=null;
          }
        }
        text=`Время установлено: ${formatTime(runTime())}`;
      }
      else if(command==='level'||command==='lvl'){const target=Math.floor(clamp(number(1,NaN),1,999));if(!Number.isFinite(target))throw Error('Пример: level 30');const gained=Math.max(0,target-s.level);s.level=target;s.xp=0;s.xpNeed=xpNeedForLevel(s.level);if(tokens[2]?.toLowerCase()==='choices'&&gained){pendingLevels+=gained;if(state.mode==='playing'){if(isCoopHost())requestChoice('level');else openChoice('level');}}text=`Уровень ${actor.name}: ${target}${tokens[2]==='choices'?` · выборов ${gained}`:''}`;}
      else if(command==='xp'){const amount=number(1,NaN);if(!Number.isFinite(amount)||amount<=0)throw Error('Пример: xp 1000');gainXP(amount);text=`Выдано опыта: ${amount}`;}
      else if(command==='gear'){const mode=(tokens[1]||'test').toLowerCase();if(!['test','broken','reset'].includes(mode))throw Error('Допустимо: gear test, gear broken, gear reset');resetDebugBuild(mode,actor);text=mode==='reset'?'Билд сброшен':mode==='broken'?'Выдан максимально сломанный билд':'Выдан тестовый билд';}
      else if(command==='weapon'){const id=(tokens[1]||'').toLowerCase(),level=Math.floor(clamp(number(2,1),0,99)),limit=WEAPON_SLOT_LIMIT;if(id==='all'){const arsenal=Object.keys(state.weapons).slice(0,limit);for(const key of Object.keys(state.weapons))state.weapons[key]=level>0&&arsenal.includes(key)?level:0;text=`Заполнены ${limit} слотов оружия: уровень ${level}`;}else{if(!(id in state.weapons))throw Error(`Неизвестное оружие. Доступно: ${Object.keys(state.weapons).join(', ')}`);if(level>0&&!state.weapons[id]&&equippedWeaponIds().length>=limit)throw Error(`Все ${limit} слотов оружия заняты`);state.weapons[id]=level;text=`${id}: уровень ${level}`;}}
      else if(command==='hero'){const id=(tokens[1]||'').toLowerCase();if(!HEROES[id])throw Error(`Доступно: ${Object.keys(HEROES).join(', ')}`);if(state.heroCursedApplied){state.difficulty.health/=1.18;state.difficulty.damage/=1.1;state.heroCursedApplied=false;}state.hero=id;actor.hero=id;state.stats=defaultStats(id,state.hardcore);state.weapons=freshWeapons();state.cooldowns=freshCooldowns();state.relics={};state.buffs=freshBuffs();heroUnits=heroUnits.filter(unit=>unit.owner!==activeActorId);pendingLevels=0;pendingChests=0;currentChoices=[];applyHeroLoadout();
        if(state.skills){
          const {cycle}=state.skills;
          state.skills=null;
          applyChallengeLoadout();
          state.skills=RiftCamp.create(state,upgrades,evolutionUpgrades,WEAPON_SLOT_LIMIT,ITEM_SLOT_LIMIT);
          state.skills.cycle=cycle;
          if(state.mode==='camp')enterCamp(true);
          else equipConstellation();
        }
        text=`Герой переключён: ${HEROES[id].name} · старт ${equippedWeaponIds().map(weapon=>WEAPON_INFO[weapon].name).join(', ')||'собственная атака'}`;}
      else if(command==='herocheck'){const before=s.heroActivations||0;if(state.hero==='engineer'||state.hero==='chronomancer'){s.heroClock=0;updateHeroMechanics(0);}else if(state.hero==='necromancer'){s.kills=34;const target=spawnEnemy('grunt',false,false);placeEnemy(target,player.x+3,player.z);target.hp=1;target.maxHp=1;damageEnemy(target,2,'normal',false,true);}else if(state.hero==='voidwalker'){const target=spawnEnemy('grunt',false,false),hp=target.hp;placeEnemy(target,player.x+3,player.z);zones.push({owner:activeActorId,weapon:'gravity',evolved:hasEvolution('gravity'),x:target.x,z:target.z,radius:4,life:2,max:2,color:COLORS.violet,kind:'gravity',tick:0});updateZones(0);if(target.hp<hp)s.heroActivations=(s.heroActivations||0)+1;}else if(state.hero==='mimic'){const target=spawnEnemy('warden',false,false);target.elite=true;placeEnemy(target,player.x+7,player.z);s.mimicSpecialClock=0;updateHeroMechanics(0);}else{s.heroActivations=(s.heroActivations||0)+1;}const activated=(s.heroActivations||0)>before;if(!activated)throw Error(`Пассив ${HEROES[state.hero].name} не сработал`);text=`${HEROES[state.hero].name} · способность OK · активаций ${s.heroActivations}`;}
      else if(command==='item'){const id=tokens[1],count=Math.floor(clamp(number(2,1),1,99)),upgrade=upgrades.find(item=>item.id===id);if(!upgrade)throw Error('Неизвестный id. Введите items');if(!hasUpgradeSlot(upgrade))throw Error(upgrade.type==='ОРУЖИЕ'?`Все ${WEAPON_SLOT_LIMIT} слотов оружия заняты`:`Все ${ITEM_SLOT_LIMIT} слотов предметов заняты`);let granted=0;for(let i=0;i<count;i++){const level=upgrade.level?upgrade.level():upCount(upgrade.id);if(level>=(upgrade.max||99)||upgrade.when&&!upgrade.when())break;upgrade.apply();state.relics[upgrade.id]=(state.relics[upgrade.id]||0)+1;granted++;}text=`${upgrade.name}: выдано рангов ${granted}`;}
      else if(command==='unlock'){const id=tokens[1]||'',upgrade=upgrades.find(item=>item.id===id&&ITEM_UNLOCK_RULES[item.id]);if(!upgrade)throw Error(`Предмет с условием не найден. Доступно: ${Object.keys(ITEM_UNLOCK_RULES).join(', ')}`);const available=itemUnlockedForBuild(upgrade);text=`${upgrade.name}: ${available?'ДОСТУПЕН':'ЗАБЛОКИРОВАН'} · требуется ${itemUnlockRequirementText(upgrade)}`;}
      else if(command==='evolve'){const id=(tokens[1]||'').toLowerCase(),requested=id==='all'?evolutionUpgrades:evolutionUpgrades.filter(item=>item.weapon===id);if(!requested.length)throw Error('Пример: evolve firetrail или evolve all');const targets=requested.filter(evolution=>state.weapons[evolution.weapon]>0||(equippedWeaponIds().length<WEAPON_SLOT_LIMIT&&id!=='all'));for(const evolution of targets){state.weapons[evolution.weapon]=Math.max(8,state.weapons[evolution.weapon]||0);const requirement=upgrades.find(item=>item.id===evolution.requires);if(!upCount(evolution.requires)&&requirement){if(!hasUpgradeSlot(requirement))throw Error(`Для ${evolution.name} нужен предмет ${requirement.name}, но все слоты заняты`);requirement.apply();state.relics[requirement.id]=1;}state.relics[evolution.id]=1;}text=id==='all'?`Эволюционировано оружий: ${targets.length}`:`Эволюционировано: ${targets[0]?.name||'нет свободного слота'}`;}
      else if(command==='bossrelic'){const id=tokens[1]||'',targets=id==='all'?chestRelics:chestRelics.filter(item=>item.id===id);if(!targets.length)throw Error(`Доступно: ${chestRelics.map(item=>item.id).join(', ')}`);let granted=0;for(const relic of targets){if(upCount(relic.id)>=1||relic.when&&!relic.when())continue;relic.apply();state.relics[relic.id]=1;granted++;}text=id==='all'?`Выданы уникальные реликвии: ${granted}`:granted?`Выдано: ${targets[0].name}`:`${targets[0].name} уже получена`;}
      else if(command==='choice'){const kind=(tokens[1]||'level').toLowerCase();if(!['level','boss','totem','endless'].includes(kind))throw Error('Допустимо: choice level, choice boss, choice totem, choice endless');if(kind==='level')pendingLevels++;if(kind==='boss')pendingChests++;if(isCoopHost())requestChoice(kind);else openChoice(kind);text=`Открыт выбор: ${kind}`;}
      else if(command==='endless'){if(!state.endless){if(state.skills)state.runClock=Math.max(runDuration(),runTime());else state.time=Math.max(runDuration(),state.time);enterEndless();}text='Бесконечный Разлом активирован';}
      else if(command==='heal'){s.hp=s.maxHp;text=`Здоровье восстановлено: ${Math.ceil(s.hp)}/${Math.ceil(s.maxHp)}`;}
      else if(command==='spawn'){const type=(tokens[1]||'grunt').toLowerCase(),count=Math.floor(clamp(number(2,1),1,500));if(!ENEMY_TYPES[type])throw Error(`Неизвестный тип. Доступно: ${Object.keys(ENEMY_TYPES).join(', ')}`);for(let i=0;i<count;i++){const enemy=spawnEnemy(type),angle=i/count*TAU,distance=rand(14,7);placeEnemy(enemy,player.x+Math.cos(angle)*distance,player.z+Math.sin(angle)*distance);}text=`Создано врагов ${type}: ${count}`;}
      else if(command==='boss'){const requested=(tokens[1]||'').toLowerCase(),kind=BOSS_ARCHETYPES[requested]?requested:'',count=Math.floor(clamp(number(kind?2:1,1),1,20));if(requested&&!kind&&!Number.isFinite(Number(requested)))throw Error(`Доступно: ${Object.keys(BOSS_ARCHETYPES).join(', ')}`);for(let i=0;i<count;i++)spawnBoss(kind);text=`Создано боссов: ${count}${kind?` · ${BOSS_ARCHETYPES[kind].name}`:''}`;}
      else if(command==='bossattack'){const bosses=enemies.filter(enemy=>(enemy.boss||enemy.miniboss)&&!enemy.dead);if(!bosses.length)throw Error('Сначала создайте босса: boss <тип>');for(const boss of bosses){boss.bossSpecialClock=0;boss.bossAttack=0;boss.bossWaveClock=0;}text=`Особая атака запущена · боссов ${bosses.length}`;}
      else if(command==='bossphase'){
        const boss=enemies.find(enemy=>(enemy.boss||enemy.miniboss)&&!enemy.dead)||spawnBoss();
        const final=boss.bossKind==='devourer',phase=Math.floor(clamp(number(1,1),1,final?4:2));
        if(final){
          if(phase<=boss.stage)throw Error('Эта фаза уже пройдена');
          for(let step=boss.stage+1;step<phase;step++)triggerBossPhase(boss,step);
          boss.hp=Math.min(boss.hp,boss.maxHp*(5-phase)/4);
        }else{
          boss.hp=Math.min(boss.hp,boss.maxHp*(phase===1?.7:.35));
          if(phase===2)boss.bossSummonMask|=1;
          triggerBossPhase(boss,phase);
        }
        if(tokens[2]?.toLowerCase()==='near')placeEnemy(boss,player.x+5,player.z);
        text=`Босс переведён в фазу ${phase}`;
      }
      else if(command==='horde'){const count=Math.floor(clamp(number(1,250),1,2000)),duration=pacedDelay(10);queueHorde(count,duration);text=`Орда добавлена: ${count} врагов · вход в течение ${duration.toFixed(1)} секунд`;}
      else if(command==='threat'){const target=Math.floor(clamp(number(1,NaN),0,state.endless?99:29));if(!Number.isFinite(target))throw Error('Пример: threat 20');const old=state.threatTier,oldGrowth=enemyGrowth(runTime(),old),nextGrowth=enemyGrowth(runTime(),target),damageRatio=nextGrowth.damage/oldGrowth.damage;state.threatTier=target;for(const enemy of enemies)enemy.damage*=damageRatio;text=`Угроза установлена: ${threatLabel(target)}`;}
      else if(command==='mapcheck'){if(!obstacles.length){text='В этой области нет укрытий';return;}const obstacle=obstacles[0],probe={x:obstacle.x-obstacle.hx-1,z:obstacle.z},pointOk=pointBlockedByObstacle(obstacle.x,obstacle.z,.2),lineOk=lineBlockedByObstacle(obstacle.x-obstacle.hx-2,obstacle.z,obstacle.x+obstacle.hx+2,obstacle.z,.08),before=obstacles.length;moveWithObstacles(probe,obstacle.hx*2+2,0,.4);const movementOk=probe.x<obstacle.x-obstacle.hx+.05,pathOk=state.map!=='maze'||mazeFlowField.size>500;ensureMapObstacles(player.x+180,player.z,true);const expansionOk=obstacles.length>before,spawnOk=enemies.every(enemy=>enemy.dead||!pointBlockedByObstacle(enemy.x,enemy.z,Math.max(.3,enemy.size*.52)))&&gems.every(gem=>!pointBlockedByObstacle(gem.x,gem.z,.22))&&consumables.every(item=>!pointBlockedByObstacle(item.x,item.z,.36))&&worldTotems.every(totem=>!pointBlockedByObstacle(totem.x,totem.z,.72));if(!pointOk||!lineOk||!movementOk||!expansionOk||!spawnOk||!pathOk)throw Error(`Ошибка карты · точка ${pointOk} · линия ${lineOk} · движение ${movementOk} · расширение ${expansionOk} · спавн ${spawnOk} · маршруты ${pathOk}`);text=`Карта ${state.map==='maze'?'ЛАБИРИНТ':'ОБЫЧНАЯ'} · объектов ${obstacles.length} · движение OK · линии огня OK · расширение OK · спавн OK${state.map==='maze'?' · маршруты OK':''}`;}
      else if(command==='enemies'&&tokens[1]?.toLowerCase()==='clear'){const count=enemies.length;enemies=[];activeStandards=[];enemyProjectiles=[];text=`Удалено врагов: ${count}`;}
      else if(command==='status')text=`${actor.name} · ${HEROES[state.hero]?.name||state.hero} · HP ${Math.ceil(s.hp)}/${Math.ceil(s.maxHp)} · уровень ${s.level} · ожид. ${Math.round(state.adaptive?.expectedLevel||1)} · адаптация HP ×${(state.adaptive?.health||1).toFixed(2)} / урон ×${(state.adaptive?.damage||1).toFixed(2)} · время ${formatTime(runTime())}/${formatTime(runDuration())} · ${state.runPace==='rush'?'УСКОРЕННЫЙ':'СТАНДАРТ'} · карта ${state.map==='maze'?'ЛАБИРИНТ':'ОБЫЧНАЯ'} · угроза ${threatLabel(state.threatTier)}${state.endless?' · РАЗЛОМ':''} · врагов ${enemies.length} · спутников ${heroUnits.length} · god ${actor.debugGod?'ON':'OFF'}`;
      else if(command==='kill'){s.revives=0;s.hp=0;endGame(false);text='Забег завершён поражением';}
      else if(command==='win'){endGame(true);text='Забег завершён победой';}
      else if(command==='weapons')text=Object.keys(state.weapons).join(', ');
      else if(command==='items')text=upgrades.map(item=>item.id).join(', ');
      else if(command==='enemies')text=Object.keys(ENEMY_TYPES).join(', ');
      else throw Error(`Неизвестная команда: ${command}. Введите help`);
    });if(actor?.local){updateSlots();updateUI(true);}return{ok:true,text};}catch(error){return{ok:false,text:error.message||String(error)};
    }
  }
  function submitDevCommand(raw){const line=raw.trim();if(!line)return;consoleLine(line,'command');devHistory.push(line);if(devHistory.length>80)devHistory.shift();devHistoryIndex=devHistory.length;if(line.toLowerCase()==='clear'){devLog.innerHTML='';return;}if(coopNet.mode==='guest'&&!['help','?'].includes(line.toLowerCase())){sendCoop({type:'debug',line});consoleLine('Команда отправлена хосту…','info');return;}const actor=coopActors.find(item=>item.local)||coopActors[0],result=executeDebugCommand(line,actor);consoleLine(result.text,result.ok?'ok':'error');}
  $('#devConsoleForm').addEventListener('submit',event=>{event.preventDefault();const value=devInput.value;devInput.value='';submitDevCommand(value);});
  devInput.addEventListener('keydown',event=>{if(event.code==='ArrowUp'){event.preventDefault();devHistoryIndex=Math.max(0,devHistoryIndex-1);devInput.value=devHistory[devHistoryIndex]||'';devInput.setSelectionRange(devInput.value.length,devInput.value.length);}else if(event.code==='ArrowDown'){event.preventDefault();devHistoryIndex=Math.min(devHistory.length,devHistoryIndex+1);devInput.value=devHistory[devHistoryIndex]||'';}});
  $('#coopBtn')?.addEventListener('click',openCoopModal);$('#coopCloseBtn').addEventListener('click',closeCoopModal);coopModal.addEventListener('click',event=>{if(event.target===coopModal)closeCoopModal();});
  $('#coopHostBtn').addEventListener('click',()=>connectCoop('host'));$('#coopJoinBtn').addEventListener('click',()=>{const room=$('#coopRoomInput').value.trim().toUpperCase();if(room.length<4){coopStatus('Введите код комнаты',true);return;}connectCoop('guest',room);});$('#coopStartBtn').addEventListener('click',startCoopHost);
  addEventListener('keydown',e=>{
    if(e.code==='Backquote'){e.preventDefault();toggleDevConsole();return;}
    if(!devConsole.classList.contains('hidden')){if(e.code==='Escape'){e.preventDefault();toggleDevConsole(false);}return;}
    if(!codexModal.classList.contains('hidden')){codexKeys(e);return;}
    if(state.mode==='skills'){RiftCamp.key(e);return;}
    if(state.mode==='camp'&&(RiftCamp.key(e)||(e.repeat&&!keys[e.code])))return;
    if(e.code==='KeyE'&&state.mode==='playing'&&state.skills&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
      e.preventDefault();if(!e.repeat)openBattleSkills();return;
    }
    if(!customModal.classList.contains('hidden')){if(e.code==='Escape')closeCustomDifficulty();return;}
    if(!coopModal.classList.contains('hidden')){if(e.code==='Escape')closeCoopModal();return;}
    if(e.code==='Escape'&&state.mode==='menu'&&menuPage!=='home'){e.preventDefault();menuBack();return;}
    if(['menu','paused'].includes(state.mode)&&e.target.closest?.('.vfx-settings,.pause-fx,.pause-render-scale')&&e.code!=='Escape')return;
    const inspecting=!$('#buildInspector').classList.contains('hidden');
    if(e.code==='Tab'&&(inspecting||['playing','paused','choice'].includes(state.mode))){
      e.preventDefault();if(!e.repeat)toggleBuildInspector();return;
    }
    if(inspecting){
      if(e.code==='Escape'){e.preventDefault();if(!e.repeat)toggleBuildInspector(false);}
      else if(e.code==='KeyC'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();if(!e.repeat)$('#buildCodex').click();}
      else if(['ArrowLeft','ArrowRight'].includes(e.code)){
        e.preventDefault();setBuildPage(e.code==='ArrowLeft'?'equipment':'stats');
      }
      return;
    }
    if(state.mode==='choice'&&e.code==='KeyC'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
      e.preventDefault();if(!e.repeat)openChoiceArticle();return;
    }
    keys[e.code]=true;
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
    if(e.code==='Enter'&&state.mode==='menu'){e.preventDefault();handleMenuEnter();return;}
    if(e.code==='Escape'&&(state.mode==='playing'||state.mode==='paused'||state.mode==='remote'))pauseToggle();
    if(isCoop()&&['Digit1','Digit2','Digit3','Numpad1','Numpad2','Numpad3'].includes(e.code)){const index=Number(e.code.at(-1))-1;if(coopNet.mode==='guest')sendGuestChoice(index);else pickCompactChoice(index);}
    if(state.mode==='choice'&&!e.repeat&&['Digit1','Digit2','Digit3','Digit4','Numpad1','Numpad2','Numpad3','Numpad4'].includes(e.code))pickChoice(Number(e.code.at(-1))-1);
  });
  addEventListener('keyup',e=>keys[e.code]=false);
  canvas.addEventListener('pointerdown',event=>{if(event.pointerType==='touch'||event.button!==0||!['playing','remote'].includes(state.mode))return;const target=enemyAtScreen(event.clientX,event.clientY);if(target){event.preventDefault();setLocalTarget(target)}});
  canvas.addEventListener('contextmenu',event=>{if(!['playing','remote'].includes(state.mode))return;event.preventDefault();clearLocalTarget(true)});
  addEventListener('blur',()=>{keys={};resetFloatingStick();if(state.mode==='playing'&&!isCoop())pauseToggle();});
  const MENU_PARENTS={mode:'home',map:'mode',hero:'map',run:'hero',settings:'home'};
  function syncMenuSummary(){
    const difficultyNames={normal:'ОБЫЧНАЯ',hardcore:'ХАРДКОР',custom:'КАСТОМНАЯ'},mapNames={normal:'ОБЫЧНАЯ',maze:'ЛАБИРИНТ'};
    if($('#menuSummaryHero'))$('#menuSummaryHero').textContent=HEROES[selectedHero]?.name||selectedHero.toUpperCase();
    if($('#menuSummaryPace'))$('#menuSummaryPace').textContent=selectedRunPace==='rush'?'10 МИНУТ':'30 МИНУТ';
    if($('#menuSummaryDifficulty'))$('#menuSummaryDifficulty').textContent=difficultyNames[selectedDifficulty]||selectedDifficulty.toUpperCase();
    if($('#menuSummaryMap'))$('#menuSummaryMap').textContent=mapNames[selectedMap]||'ОБЫЧНАЯ';
  }
  function showMenuPage(page,direction='forward',sound=true){
    const target=$(`[data-menu-page="${page}"]`);if(!target)return;menuPage=page;const shell=$('#menuShell');shell.dataset.menuDirection=direction;
    $$('.menu-page').forEach(section=>{const active=section===target;section.classList.toggle('active',active);section.setAttribute('aria-hidden',String(!active));});
    syncMenuSummary();if(sound){audio.init();audio.tone(direction==='back'?250:430,.075,'triangle',.018);}setTimeout(()=>target.querySelector('button:not([disabled]),select,input')?.focus(),40);
  }
  function menuBack(){showMenuPage(MENU_PARENTS[menuPage]||'home','back');}
  function handleMenuEnter(){
    if(menuPage==='home'){showMenuPage('mode');return;}if(menuPage==='mode'){showMenuPage('map');return;}if(menuPage==='map'){showMenuPage('hero');return;}if(menuPage==='hero'){showMenuPage('run');return;}if(menuPage==='settings'){showMenuPage('home','back');return;}
    selectedSeed=normalizeSeed($('#runSeedInput').value)||selectedSeed;persistChallenge();startGame();
  }
  $$('[data-menu-go]').forEach(button=>button.addEventListener('click',()=>showMenuPage(button.dataset.menuGo)));
  $$('[data-menu-back]').forEach(button=>button.addEventListener('click',menuBack));
  for(const card of $$('.hero-card')){
    const branch=RiftCamp.branch(card.dataset.hero);
    card.querySelector('.hero-copy small').textContent='✧ '+branch;
  }
  $$('.hero-card').forEach(card=>card.addEventListener('click',()=>{selectedHero=card.dataset.hero;$$('.hero-card').forEach(c=>c.classList.toggle('selected',c===card));syncMenuSummary();audio.init();audio.tone(300,.05,'triangle',.02);if(card.dataset.menuNext)setTimeout(()=>showMenuPage(card.dataset.menuNext),90);}));
  $$('.difficulty-option').forEach(option=>option.addEventListener('click',()=>option.dataset.difficulty==='custom'?openCustomDifficulty():selectDifficulty(option.dataset.difficulty)));
  function selectRunPace(mode,sound=true){selectedRunPace=RUN_PACES[mode]?mode:'standard';$$('.pace-option').forEach(option=>option.classList.toggle('selected',option.dataset.pace===selectedRunPace));try{localStorage.setItem('riftRunPace',selectedRunPace)}catch(_error){}loadBest();if(sound){audio.init();audio.tone(selectedRunPace==='rush'?690:360,.12,'triangle',.028);}}
  $$('.pace-option').forEach(option=>option.addEventListener('click',()=>{selectRunPace(option.dataset.pace);syncMenuSummary();if(option.dataset.menuNext)setTimeout(()=>showMenuPage(option.dataset.menuNext),90);}));
  function selectMap(mode,sound=true){selectedMap=mode==='maze'?'maze':'normal';$$('.map-option').forEach(option=>option.classList.toggle('selected',option.dataset.map===selectedMap));try{localStorage.setItem('riftMap',selectedMap)}catch(_error){}syncMenuSummary();if(sound){audio.init();audio.tone(selectedMap==='maze'?620:350,.11,'triangle',.025);}}
  $$('.map-option').forEach(option=>option.addEventListener('click',()=>{selectMap(option.dataset.map);if(option.dataset.menuNext)setTimeout(()=>showMenuPage(option.dataset.menuNext),90);}));
  function persistChallenge(){try{localStorage.setItem('riftChallenge',selectedChallenge);localStorage.setItem('riftSeed',selectedSeed);}catch(_error){}}
  function syncChallengeMenu(){if(!CHALLENGES[selectedChallenge])selectedChallenge='classic';if(!selectedSeed)selectedSeed=randomSeed();$('#challengeSelect').value=selectedChallenge;$('#runSeedInput').value=selectedSeed;$('#challengeDesc').textContent=CHALLENGES[selectedChallenge].desc;persistChallenge();}
  $('#challengeSelect').addEventListener('change',event=>{selectedChallenge=CHALLENGES[event.target.value]?event.target.value:'classic';syncChallengeMenu();audio.init();audio.tone(selectedChallenge==='bossrush'?95:470,.13,'triangle',.026);});
  $('#runSeedInput').addEventListener('input',event=>{const cursor=event.target.selectionStart;event.target.value=normalizeSeed(event.target.value);event.target.setSelectionRange(cursor,cursor);});
  $('#runSeedInput').addEventListener('change',event=>{selectedSeed=normalizeSeed(event.target.value)||randomSeed();syncChallengeMenu();});
  $('#randomSeedBtn').addEventListener('click',()=>{selectedSeed=randomSeed();syncChallengeMenu();audio.init();audio.tone(620,.08,'square',.02);});
  function selectCombatNumbers(mode,sound=true){combatNumbersEnabled=mode!=='off';$$('.combat-numbers-option').forEach(option=>{const selected=option.dataset.combatNumbers===(combatNumbersEnabled?'on':'off');option.classList.toggle('selected',selected);option.setAttribute('aria-pressed',String(selected));});if(combatTextLayer)combatTextLayer.dataset.enabled=String(combatNumbersEnabled);canvas.dataset.combatNumbers=combatNumbersEnabled?'on':'off';if(!combatNumbersEnabled)clearCombatTexts();try{localStorage.setItem('riftCombatNumbers',combatNumbersEnabled?'on':'off')}catch(_error){}if(sound){audio.init();audio.tone(combatNumbersEnabled?560:240,.09,'triangle',.022);}}
  $$('.combat-numbers-option').forEach(option=>option.addEventListener('click',()=>selectCombatNumbers(option.dataset.combatNumbers)));
  $('#renderScaleInput').addEventListener('input',event=>setRenderScale(Number(event.currentTarget.value)/100));
  $('#attackOpacityInput').addEventListener('input',event=>setAttackOpacity(Number(event.currentTarget.value)/100));
  $('#startBtn').addEventListener('click',()=>{selectedSeed=normalizeSeed($('#runSeedInput').value)||selectedSeed;persistChallenge();startGame();});$('#resumeBtn').addEventListener('click',pauseToggle);$('#continueEndlessBtn').addEventListener('click',()=>enterEndless());$('#restartBtn').addEventListener('click',startGame);$('#restartBtnPause').addEventListener('click',startGame);$('#menuBtnPause').addEventListener('click',returnMenu);$('#menuBtnEnd').addEventListener('click',returnMenu);$('#buildInspectorClose').addEventListener('click',()=>toggleBuildInspector(false));$('#downloadBalancePng').addEventListener('click',downloadBalancePng);$('#downloadBalanceJson').addEventListener('click',downloadBalanceJson);

  const stick=$('#mobileStick'),nub=stick.firstElementChild,FLOATING_STICK_RADIUS=42,FLOATING_STICK_DEAD_ZONE=4;
  let floatingStickPointer=null,floatingStickX=0,floatingStickY=0;
  function syncFloatingStickDebug(active){canvas.dataset.mobileStickActive=String(active);canvas.dataset.mobileInputX=touchMove.x.toFixed(3);canvas.dataset.mobileInputZ=touchMove.z.toFixed(3);}
  function floatingStickBlockedTarget(target){return Boolean(target?.closest?.('button,a,input,select,textarea,label,[role="button"],[contenteditable="true"],.overlay,.menu,.dev-console,.build-inspector,.coop-choice-panel'))}
  function startFloatingStick(event){
    if(event.pointerType!=='touch'||floatingStickPointer!==null||RiftCamp.editing()||!['playing','remote','camp'].includes(state.mode)||floatingStickBlockedTarget(event.target))return;
    floatingStickPointer=event.pointerId;floatingStickX=event.clientX;floatingStickY=event.clientY;touchMove={x:0,z:0};document.body.classList.add('touch-input');stick.style.left=`${floatingStickX}px`;stick.style.top=`${floatingStickY}px`;stick.classList.add('active');nub.style.transform='translate(0px,0px)';syncFloatingStickDebug(true);event.preventDefault();
  }
  function moveFloatingStick(event){
    if(event.pointerId!==floatingStickPointer)return;const dx=event.clientX-floatingStickX,dy=event.clientY-floatingStickY,distance=Math.hypot(dx,dy),nx=distance?dx/distance:0,ny=distance?dy/distance:0,knobDistance=Math.min(FLOATING_STICK_RADIUS,distance),strength=clamp((distance-FLOATING_STICK_DEAD_ZONE)/(FLOATING_STICK_RADIUS-FLOATING_STICK_DEAD_ZONE),0,1);touchMove={x:nx*strength,z:ny*strength};nub.style.transform=`translate(${(nx*knobDistance).toFixed(1)}px,${(ny*knobDistance).toFixed(1)}px)`;syncFloatingStickDebug(true);event.preventDefault();
  }
  function resetFloatingStick(event){
    if(event&&floatingStickPointer!==null&&event.pointerId!==floatingStickPointer)return;floatingStickPointer=null;touchMove={x:0,z:0};stick.classList.remove('active');nub.style.transform='translate(0px,0px)';syncFloatingStickDebug(false);
  }
  addEventListener('pointerdown',startFloatingStick,{passive:false});addEventListener('pointermove',moveFloatingStick,{passive:false});addEventListener('pointerup',resetFloatingStick,{passive:false});addEventListener('pointercancel',resetFloatingStick,{passive:false});syncFloatingStickDebug(false);

  canvas.dataset.telemetry=TELEMETRY_ENABLED?'on':'off';setRenderScale(renderScale,false);setAttackOpacity(attackOpacity,false);syncChallengeMenu();selectRunPace(selectedRunPace,false);selectMap(selectedMap,false);selectCombatNumbers(combatNumbersEnabled?'on':'off',false);syncMenuSummary();showMenuPage('home','forward',false);loadBest();requestAnimationFrame(loop);
})();
