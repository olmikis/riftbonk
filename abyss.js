// Shared by the settings screen and pause menu. All values are local to this browser.
function abyssPreferences() {
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fields=[
    ['bloom','Свечение · Bloom',true],
    ['gain','Яркость свечения',55,5,100,5,'%','bloom'],
    ['crt','Экран CRT',false],['scan','Строки развёртки',false],
    ['fringe','Сдвиг цвета при уроне',false],['glitch','Помехи при гибели босса',!reduced],
    ['shake','Тряска камеры',reduced?0:100,0,100,5,'%'],
    ['hits','Искры попаданий',true],
    ['blood','Кровь',true],['amount','Количество крови',100,10,150,10,'%','blood'],
    ['lifetime','Следы крови',75,15,180,5,' с','blood']
  ];
  const key='riftAbyssFx1', settings={}, controls=[];
  let saved;
  try {saved=JSON.parse(localStorage.getItem(key));}catch{}
  for(const [id,,initial,min,max] of fields){
    const value=saved?.[id];
    settings[id]=typeof initial==='boolean' ? (typeof value==='boolean'?value:initial)
      : Number.isFinite(value)?Math.min(max,Math.max(min,value)):initial;
  }
  function sync(persist=true){
    for(const {input,output,field} of controls){
      const id=field[0],unit=field[6],depends=field[7];
      input.disabled=Boolean(depends&&!settings[depends]);
      if(output){input.value=settings[id];output.textContent=settings[id]+unit;}
      else input.checked=settings[id];
    }
    document.body.classList.toggle('fx-crt',settings.crt);
    document.body.classList.toggle('fx-scanlines',settings.scan);
    if(persist)try{localStorage.setItem(key,JSON.stringify(settings));}catch{}
  }
  for(const panel of document.querySelectorAll('.vfx-settings')){
    const title=document.createElement('h3');
    title.textContent='ЭФФЕКТЫ // ASCII ABYSS';panel.append(title);
    for(const field of fields){
      const [id,name,initial,min,max,step]=field;
      const label=document.createElement('label'),input=document.createElement('input');
      const output=typeof initial==='number'?document.createElement('output'):null;
      input.type=output?'range':'checkbox';
      if(output)Object.assign(input,{min,max,step});
      input.setAttribute('aria-label',name);
      input.addEventListener('input',()=>{
        settings[id]=output?input.valueAsNumber:input.checked;sync();
      });
      label.append(name,input);
      if(output)label.append(output);
      controls.push({field,input,output});panel.append(label);
    }
    const reset=document.createElement('button');reset.type='button';reset.textContent='Сбросить эффекты';
    reset.onclick=()=>{for(const [id,,value] of fields)settings[id]=value;sync();};
    panel.append(reset);
  }
  sync(false);
  return settings;
}

// ASCII ABYSS. Project the world onto the same view used by targeting.
// Rasterize type and silhouettes once, rather than drawing letters per monster per frame.
function createAbyssRenderer(canvas) {
  'use strict';
  const ctx = canvas.getContext('2d', {alpha:false});
  const TAU=Math.PI*2, white='#fffdf7', red='#ff302d', blue='#3ceafa', gold='#ffce77';
  const clamp=v=>Math.max(0,Math.min(1,v));
  // Independent visual noise: rendering and blood never advance the run's seed.
  function noise(i) {
    let h=Math.imul(i^(i>>>16),0x45d9f3b);
    h=Math.imul(h^(h>>>16),0x45d9f3b);
    return ((h^(h>>>16))>>>0)/4294967296;
  }
  function bitmap(w,h,paint) {
    const image=document.createElement('canvas');
    image.width=w; image.height=h;
    paint(image.getContext('2d'),w,h);
    return image;
  }
  // Bright-pass bloom at quarter resolution. No pixel readbacks or HUD blur.
  const fx=abyssPreferences();
  const bright=document.createElement('canvas'), halo=document.createElement('canvas');
  const source=bright.getContext('2d'), blur=halo.getContext('2d');
  let splitUntil=0,glitchUntil=0;
  function post(){
    const split=fx.fringe&&splitUntil>t;
    if(fx.bloom||split){
      const bw=Math.max(1,w>>2),bh=Math.max(1,h>>2);
      if(bright.width!==bw||bright.height!==bh){
        bright.width=halo.width=bw;bright.height=halo.height=bh;
      }
      source.save();
      source.filter='contrast(135%) brightness(165%)';
      source.drawImage(canvas,0,0,bw,bh);
      source.restore();
      ctx.save();ctx.globalCompositeOperation='lighter';
      if(fx.bloom){
        blur.clearRect(0,0,bw,bh);
        if('filter' in blur){
          blur.filter='blur('+Math.max(1.4,bh/115)+'px)';
          blur.drawImage(bright,0,0);blur.filter='none';
        }else{
          blur.globalAlpha=.18;
          for(let i=0;i<8;i++)blur.drawImage(bright,Math.cos(i*TAU/8)*2,Math.sin(i*TAU/8)*2);
          blur.globalAlpha=1;
        }
        ctx.globalAlpha=fx.gain/100;
        ctx.drawImage(halo,0,0,w,h);
      }
      if(split){
        const f=clamp((splitUntil-t)/.18);
        for(const side of [-1,1]){
          blur.drawImage(bright,0,0);
          blur.globalCompositeOperation='multiply';
          blur.fillStyle=side<0?'#ff0000':'#00ffff';blur.fillRect(0,0,bw,bh);
          blur.globalCompositeOperation='source-over';
          ctx.globalAlpha=f*.65;ctx.drawImage(halo,side*f*w*.005,0,w,h);
        }
      }
      ctx.restore();
    }
    if(fx.glitch&&glitchUntil>t){
      const tick=Math.floor(t*24),strength=clamp((glitchUntil-t)/.36);
      for(let i=0;i<7;i++){
        const y=Math.floor(noise(i+tick)*h),dy=2+Math.floor(noise(i*13+tick)*h*.024);
        ctx.drawImage(canvas,0,y,w,dy,(noise(tick*9+i)-.5)*w*.038*strength,y,w,dy);
      }
    }
  }

  function texture(color,letters,opacity=1) {
    return bitmap(192,192,c=>{
      c.font='bold 12px Consolas,monospace'; c.fillStyle=color;
      for(let i=0;i<384;i++) {
        c.globalAlpha=(.48+.52*noise(i+18))*opacity;
        c.fillText(letters[Math.floor(noise(i+53)*letters.length)],(i%24)*8,Math.floor(i/24)*12+10);
      }
    });
  }
  function shape(c,d,fill,outline,width=3) {
    const path=new Path2D(d);
    if(fill){c.fillStyle=fill;c.fill(path);}
    if(outline){c.lineWidth=width;c.strokeStyle=outline;c.stroke(path);}
  }
  const weave=texture(white,'#0R%/1X+#@@&'), scarlet=texture(red,'R@Y7&/0#%M/3');
  const wall=ctx.createPattern(texture('#93959f','/1+?:.;:|xi'),'repeat');
  const ground=ctx.createPattern(texture('#858591',' .:..  / . + .',.6),'repeat');
  const cloak=Array.from({length:4},(_,i)=>bitmap(220,150,c=>{
    const ink=c.createPattern(weave,'repeat'), wave=[0,9,0,-9][i], walk=[-7,0,7,0][i];
    c.lineJoin='round';
    shape(c,'M133 57 Q86 '+(97+wave)+' 42 '+(81+wave)+' L6 '+(98+wave)+' 48 93 22 114 62 99 48 119 109 99 128 85Z',ink);
    shape(c,'M128 82 L156 83 160 111 '+(176+walk)+' 136 '+(155+walk)+' 136 141 108 '+(122-walk)+' 138 '+(99-walk)+' 138 117 116Z','#080909',white,5);
    shape(c,'M122 54 L153 55 165 103 128 97 100 117Z',ink,white,3);
    shape(c,'M124 56 L103 77 112 89 135 65 M148 61 L175 66 190 53 202 60 179 82 149 75Z',ink,white,4);
    shape(c,'M108 54 L126 14 144 7 164 24 170 52 155 65 128 61Z',ink,white,5);
    shape(c,'M129 51 L149 22 163 39 157 55 140 58Z','#000',white,2);
    shape(c,'M145 42 L160 39 153 46Z',white);
    shape(c,'M120 86 L158 89',null,'#000',6);
    shape(c,'M137 84 L141 79 146 86 140 92Z',white);
  }));
  function makeBoss(kind,phase) {
    return bitmap(480,360,c=>{
      const ink=c.createPattern(scarlet,'repeat');
      c.translate(240,174);
      if(kind==='devourer'){
        // A broken halo, six script-covered wings and an empty crown.
        const bone=c.createPattern(weave,'repeat'),ash='#100912',fire='#ffbe77';
        c.strokeStyle=fire;c.lineWidth=2;
        for(const radius of [108,118]){
          c.beginPath();c.arc(0,-12,radius,.16,TAU-.16);c.stroke();
        }
        for(const side of [-1,1]){
          c.save();c.scale(side,1);
          for(let j=0;j<3;j++){
            c.save();c.rotate((j-1)*.49+phase*.045);
            shape(c,'M16 20 Q105 -99 224 -66 L183 -40 207 -43 119 23 156 15 68 66Z',ash,'#c64443',3);
            shape(c,'M37 18 Q106 -72 202 -62 L91 2 131 -9 63 47Z',ink);
            shape(c,'M68 4 L157 -43 88 -17Z',bone);
            c.restore();
          }
          shape(c,'M6 38 Q58 86 82 164 L42 120 46 171 0 116Z',ink,red,2);
          shape(c,'M18 -60 Q89 -52 127 -145 Q124 -44 47 0Z',ash,fire,3);
          shape(c,'M25 -55 L92 -88 58 -41Z',bone);
          c.restore();
        }
        shape(c,'M-63 -66 L-77 -144 -31 -101 0 -169 31 -101 77 -144 63 -66 0 -38Z',ink,fire,4);
        shape(c,'M0 -84 L74 -28 43 58 0 126 -43 58 -74 -28Z',ash,fire,3);
        shape(c,'M0 -65 L59 -23 0 94 -59 -23Z',bone);
        shape(c,'M-78 -17 Q0 -88 78 -17 Q0 63 -78 -17Z','#0a0308',red,6);
        shape(c,'M-55 -17 Q0 -53 55 -17 Q0 26 -55 -17Z',fire);
        shape(c,'M0 -44 Q-22 -15 0 14 Q22 -15 0 -44Z',ash);
        c.textAlign='center';c.font='bold 22px monospace';c.fillStyle=fire;
        c.fillText('†',0,62);
        return;
      }
      const long=kind==='worm', spiky=kind==='breaker', crown=kind==='swarmking';
      for(const side of [-1,1]){
        c.save(); c.scale(side,1);
        for(let j=0;j<3;j++){
          c.save(); c.rotate((j-1)*.51+.06*phase);
          c.translate(60,0); c.scale(long?.68:1,spiky?1.35:1);
          shape(c,'M0 0L57 -39 109 -38 153 -4 164 53 137 104 142 43 121 12 91 -9 53 -10 13 18Z',ink,red,2);
          shape(c,'M51 -22L103 -23 128 -6 110 -32Z',red);
          c.restore();
        }
        if(spiky||crown)shape(c,'M12 -57L58 -143 65 -90 117 -119 79 -34Z',ink,red);
        c.restore();
      }
      shape(c,'M0 -128L95 0 0 148 -95 0Z','#030000',red,4);
      shape(c,'M0 -116L86 0 0 134 -86 0Z',ink);
      shape(c,'M-116 0L0 -51 116 0 0 51Z','#040000');
      shape(c,'M-75 0 Q0 -63 75 0 Q0 63 -75 0Z',red);
      shape(c,'M0 -32 Q-24 0 0 32 Q24 0 0 -32Z','#080000');
      if(kind==='mirror'||long)for(const y of [-67,69]) {
        c.save();c.translate(0,y);c.scale(.42,.42);
        shape(c,'M-75 0 Q0 -63 75 0 Q0 63 -75 0Z','#000',white,6);
        shape(c,'M0 -30L11 0 0 30 -11 0Z',white);c.restore();
      }
      c.font='bold 23px monospace';c.fillStyle=red;c.textAlign='center';
      c.fillText('[  /  /  /  ]',0,-139);
    });
  }
  const bosses=new Map();
  function bossArt(kind,t) {
    const phase=Math.round(Math.sin(t*3)),key=kind+phase;
    if(!bosses.has(key))bosses.set(key,makeBoss(kind,phase));
    return bosses.get(key);
  }
  const faces={
    grunt:'(o⨀o)',runner:'»x«',brute:'[##]',swarm:'><',titan:'[Ω]',charger:'>>>',
    shooter:'{+}',warden:'[!]',splitter:'8:8',burrower:'{W}',phaser:'/?/',standard:'†',absorber:'(Ø)'
  };
  function imp(type,flash,step) {
    return bitmap(100,92,c=>{
      const color=flash?white:red, glyph=faces[type]||'(o)';
      c.lineJoin='round';
      const bulky=['brute','titan','warden','absorber'].includes(type);
      const wings=['runner','swarm','phaser','shooter'].includes(type);
      for(const side of [-1,1]){
        c.save();c.translate(50,0);c.scale(side,1);
        shape(c,'M3 59L21 57 31 '+(81+side*step)+' 19 '+(81+side*step)+' 6 68Z',color);
        if(wings)shape(c,'M9 40L48 '+(12+step)+' 35 42 45 41 18 65Z',color);
        else shape(c,'M16 40 Q39 49 45 68 L33 61 29 70 11 53Z',color);
        if(bulky)shape(c,'M20 28L45 17 43 56 24 67Z',color);
        else shape(c,'M11 28 Q37 24 21 2 Q48 22 22 37Z',color);
        c.restore();
      }
      shape(c,bulky?'M17 18H83V61H17Z':'M12 40Q50 4 88 40L76 60 50 68 24 60Z','#060000',color,6);
      c.textAlign='center';c.font='bold 28px Consolas,monospace';c.fillStyle=color;
      c.fillText(glyph,50,53,69);
      if(type==='standard')shape(c,'M44 22V0H74L65 9 74 16H51V22Z',color);
    });
  }
  const imps=new Map();
  function impArt(type,hit,step) {
    const key=type+(hit?'*':'')+step;
    if(!imps.has(key))imps.set(key,imp(type,hit,step));
    return imps.get(key);
  }
  const splashes=Array.from({length:16},(_,i)=>bitmap(144,144,c=>{
    c.font='bold 10px monospace';
    for(let j=0;j<148;j++){
      const seed=i*1000+j*3, a=noise(seed+1)*TAU;
      const r=(j<117?34:69)*Math.pow(noise(seed+2),.73);
      const x=72+Math.cos(a)*r, y=72+Math.sin(a)*r;
      c.fillStyle=['#630912','#940a12','#b21019','#560409'][Math.floor(noise(seed+3)*4)];
      if(j%3===0)c.fillText('+#@%:.'[j%6+(i%3)],x-3,y+3);
      else c.fillRect(x,y,2+6*(1-r/70),2+4*(1-r/70));
    }
  }));
  // Short bursts are bounded separately so a mass kill cannot evict a boss pulse.
  const impacts=[],bossPulses=[];
  function hit(time,e,angle,crit,family){
    if(!fx.hits||impacts.length>=180||time<(e.fxReady||0))return;
    e.fxReady=time+.065;
    impacts.push({time,x:e.x,z:e.z,y:(e.y||0)+e.size*.85,angle,crit,seed:e.nid,
      katana:family==='katana',frost:family==='frost'||family==='chrononeedles',duration:crit?.29:.17});
  }
  function death(time,x,y,z,size,id,angle,crit,boss,source){
    const event={time,x,y,z,size,seed:id,angle,crit,boss,katana:source==='katana',dead:true,duration:boss?1.05:.44};
    if(boss){
      glitchUntil=time+.36;splitUntil=time+.18;
      if(bossPulses.length>=6)bossPulses.shift();
      bossPulses.push(event);
    }else if(impacts.length<240)impacts.push(event);
  }
  function drawImpacts(list){
    for(let i=list.length-1;i>=0;i--){
      const e=list[i],u=(t-e.time)/e.duration;
      if(u>=1||u<0){list[i]=list[list.length-1];list.pop();continue;}
      const p=project(e.x,e.y,e.z);
      if(!onScreen(p,160))continue;
      const scale=p.s*Math.min(3,e.size||1),spread=1-(1-u)**3;
      const count=e.boss?40:e.dead?10:e.crit?7:4;
      const flash=e.crit?(e.katana?'#ff3656':gold):e.frost?blue:white;
      if(e.boss){
        ctx.globalAlpha=(1-u)*.84;
        ring(p,scale*(.8+3*spread),white,3,14);
        ring(p,scale*(.7+2.6*spread),red,5,6);
      }
      if(fx.hits&&u<.44){
        ctx.globalAlpha=clamp(1-u/.44);
        const length=scale*(e.crit?1.12:.53)*(.6+spread);
        if(e.katana&&e.crit&&!quiet.matches){
          const d=length*1.35;
          line({x:p.x-d,y:p.y+d*.55},{x:p.x+d,y:p.y-d*.55},'#be082b',6);
          line({x:p.x-d,y:p.y+d*.55},{x:p.x+d,y:p.y-d*.55},white,1.3);
        }
        line({x:p.x-length,y:p.y},{x:p.x+length,y:p.y},flash,e.crit?3:1.6);
        line({x:p.x,y:p.y-length*.7},{x:p.x,y:p.y+length*.7},flash,1.5);
      }
      const debris=fx.blood&&e.dead;
      if(!fx.hits&&!debris)continue;
      ctx.globalAlpha=.95*(1-u*u);
      for(let j=0;j<count;j++){
        const seed=e.seed*31+j, blood=debris&&j<count*.65*fx.amount/100;
        if(!blood&&!fx.hits)continue;
        const a=e.angle+(noise(seed)-.5)*(blood&&!e.boss?1.9:TAU);
        const d=(.38+noise(seed+78))*spread*scale*(e.boss?2.45:e.dead?1.74:e.crit?1.12:.72);
        const dx=d*Math.cos(a),dy=d*Math.sin(a)*.76;
        if(e.dead){
          const rise=4*u*(1-u)*scale*(.35+noise(seed+35));
          if(blood){
            ctx.fillStyle=j%2?'#e71c29':'#a20e19';
            ctx.fillRect(p.x+dx,p.y+dy-rise,2+scale*.12,2+scale*.095);
          }else text('#:%+@/'[j%6],p.x+dx,p.y+dy-rise,10+scale*.12,j%3===1?flash:red);
        }else line({x:p.x+dx*.6,y:p.y+dy*.6},{x:p.x+dx,y:p.y+dy},flash,1.5);
      }
    }
    ctx.globalAlpha=1;
  }

  // At the default 75 seconds stains hold for 30 seconds before fading.
  const stains=new Array(4096);
  let head=0,count=0;
  function stain(time,x,y,z,size,id,angle=0,crit=false,boss=false,source) {
    death(time,x,y,z,size,id,angle,crit,boss,source);
    if(!fx.blood)return;
    const amplitude=Math.max(.7,Math.min(3,size))*(crit?1.17:1);
    stains[head]={time,x,y,z,size:amplitude,art:splashes[id&15],angle,id};
    head=(head+1)%stains.length;
    count=Math.min(stains.length,count+1);
  }
  function reset(){
    head=count=splitUntil=glitchUntil=0;
    impacts.length=bossPulses.length=craters.length=0;
  }
  let m,w,h,t;
  function project(x,y,z) {
    const d=m[3]*x+m[7]*y+m[11]*z+m[15];
    if(d<1)return null;
    return {x:w*.5*(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/d),
      y:h*.5*(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/d),s:h*.5*m[5]/d};
  }
  function onScreen(p,pad=60){return p&&p.x>=-pad&&p.y>=-pad&&p.x<=w+pad&&p.y<=h+pad;}
  function stamp(image,x,y,width,height=width) {
    ctx.drawImage(image,x-width/2,y-height/2,width,height);
  }
  function text(str,x,y,size,color) {
    ctx.font='bold '+Math.max(8,Math.round(size))+'px Consolas,monospace';
    ctx.fillStyle=color;ctx.fillText(str,Math.round(x),Math.round(y));
  }
  function line(a,b,color,width=1) {
    if(!a||!b)return;
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
  }
  function ring(p,r,color,width=1,dash=0,fill='') {
    if(!p||r<=0)return;
    ctx.beginPath();ctx.ellipse(p.x,p.y,r,r*.76,0,0,TAU);
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    if(dash){ctx.setLineDash([dash,dash*.63]);ctx.lineDashOffset=-t*12;}
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    if(dash)ctx.setLineDash([]);
  }
  function polygon(points,fill,edge) {
    if(points.includes(null))return;
    ctx.beginPath();for(const p of points)ctx.lineTo(p.x,p.y);ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    if(edge){ctx.strokeStyle=edge;ctx.lineWidth=1;ctx.stroke();}
  }
  function mazeWall(b,world) {
    const low=0,high=b.height;
    const top=[],base=[];
    for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const x=b.x+i*b.hx,z=b.z+j*b.hz;
      top.push(project(x,high,z));base.push(project(x,low,z));
    }
    for(const i of [0,1,3,2]){
      const j=(i+1)%4,side=[base[i],base[j],top[j],top[i]];
      polygon(side,world.base);polygon(side,wall,world.ink);
    }
    polygon(top,world.shade);
    polygon(top,ground,world.accent);
    if(top.every(Boolean)&&Math.abs(top[1].x-top[0].x)>32&&Math.abs(top[3].y-top[0].y)>24){
      ctx.save();ctx.globalAlpha=.64;
      text(world.sigil,(top[0].x+top[2].x)/2,(top[0].y+top[2].y)/2,15,world.accent);
      ctx.restore();
    }
  }
  const terrain=RiftLandscape.create(ctx,bitmap,noise,project);
  const scenery=RiftScenery.create(ctx,bitmap,noise,project,terrain);
  const floor=RiftRealities.createFloor(ctx,bitmap,noise,project,text,scenery,terrain);
  // Brief burn marks are purely visual and do not enter the collision grid.
  const craters=[];
  function crater(time,z){
    if(craters.length>=36)craters.shift();
    craters.push({time,x:z.x,z:z.z,radius:z.radius,evolved:z.evolved});
  }
  function scorchedFloor(){
    for(let i=craters.length-1;i>=0;i--){
      const c=craters[i],age=t-c.time;
      if(age>=5||age<0){craters.splice(i,1);continue;}
      const p=project(c.x,0,c.z);
      if(!p||!onScreen(p,c.radius*p.s))continue;
      ctx.save();
      const r=p.s*c.radius*.76;
      ctx.globalAlpha=.72*clamp(1-age/5);
      ring(p,r,'#884933',1,4,'#020202c0');
      ctx.translate(p.x,p.y);ctx.scale(1,.76);
      for(let j=0;j<(c.evolved?10:6);j++){
        ctx.rotate(2.4);
        const d=r*(.48+noise(j+24)*.67);
        segment(.22*r,0,d*.7,r*.1,'#76350b',1.8);
        segment(d*.7,r*.1,d,-3,'#b76721');
      }
      ctx.restore();
    }
  }
  function stainsLayer() {
    if(!fx.blood)return;
    const amount=fx.amount/100;
    for(let i=0;i<count;i++){
      const mark=stains[(head-1-i+stains.length)%stains.length],age=t-mark.time;
      if(age>=fx.lifetime){count=i;break;}
      if(age<0)continue;
      const p=project(mark.x,mark.y,mark.z);
      if(!onScreen(p,130))continue;
      const r=p.s*mark.size*(1.9+1.6*amount)*(.56+.44*clamp(age*5));
      ctx.globalAlpha=Math.min(.91,.84*amount)*clamp((fx.lifetime-age)/(fx.lifetime*.6));
      stamp(mark.art,p.x,p.y,r,r*.74);
      const dx=Math.cos(mark.angle)*r,dy=Math.sin(mark.angle)*r*.76;
      ctx.fillStyle='#8c0915';
      for(let j=0;j<Math.ceil(amount*4);j++){
        const v=.23+noise(mark.id+j+4)*.68,cross=(noise(mark.id+j+19)-.5)*.49;
        const d=Math.max(1.5,(1-v)*r*.09);
        ctx.fillRect(p.x+dx*v-dy*cross,p.y+dy*v+dx*cross,d,d*.83);
      }
    }
    ctx.globalAlpha=1;
  }
  function enemy(e,target) {
    const y=e.y||0,p=project(e.x,y,e.z);
    if(!p||e.burrowWindup>0)return;
    const r=p.s*e.size, boss=e.boss||e.miniboss;
    const bob=Math.sin(t*6+e.nid)*r*.056;
    const locked=target===e.nid;
    if(locked||boss||e.elite||e.chargeWindup>0||e.absorbActive)
      ring(p,r*(boss?1.56:1.15),locked?blue:e.elite&&!boss?gold:red,locked||boss?2:1,5);
    if(e.chargeWindup>0||e.bossDashWindup>0)ring(p,r*(1.8+Math.sin(t*28)*.27),red,3);
    if(boss){
      const size=r*3.1;
      if(e.hit>0&&fx.hits)ctx.filter='grayscale(1) brightness(5)';
      stamp(bossArt(e.bossKind||'breaker',t),p.x,p.y-size*.33+bob,size,size*.75);
      if(e.hit>0&&fx.hits)ctx.filter='none';
      if(e.bossPhaseInvuln>0)ring(p,size*.48,white,2,3);
    }else if(e.playerShadow){
      ctx.save();
      ctx.filter='sepia(1) hue-rotate(230deg) saturate(5)';
      stamp(cloak[Math.floor(t*8)%4],p.x,p.y-r,3.35*r,2.28*r);
      ctx.restore();
      text('⟨ ТЕНЬ ⟩',p.x,p.y-2.6*r,12,violet);
      ring(p,r,'#c987ff',2,5);
    }else{
      const step=Math.sin(t*10+e.nid)>0?5:-5;
      const size=Math.max(15,r*1.94);
      stamp(impArt(e.type,fx.hits&&e.hit>0,step),p.x,p.y-size*.4+bob,size,size*.92);
      if(e.shieldHits>0||e.absorbActive)ring(p,size*.57,white,1.5,3);
      if(e.burnTime>0||e.flamethrowerBurnTime>0)text('^*^',p.x,p.y-size,12,gold);
      if(e.elite)text({armored:'[#]',volatile:'[!]',vampiric:'[+]',relentless:'[»]'}[e.affix]||'[*]',p.x,p.y-size,12,gold);
    }
    if(locked)text('▼',p.x,p.y-r*(boss?2.45:2),15,blue);
  }
  function hero(actor,alpha,resting=false,clock=t) {
    const body=actor.entity, y=body.y||0, p=project(body.x,y,body.z);
    if(!p)return;
    const s=p.s,dir=body.dir||0,side=Math.cos(dir)<0?-1:1;
    if(!resting)gear(actor,body,p,y,dir,alpha);
    ring(project(body.x,0,body.z),s*.67,'#969699',1,3);
    if(actor.buffs.immortal>0||actor.stats.shield>0)ring(p,s*1.21,blue,2,6);
    const art=cloak[body.moving?Math.floor(clock*10)%4:1];
    ctx.save();ctx.translate(p.x,p.y);ctx.scale(side,1);
    ctx.globalAlpha=actor.invuln>0&&Math.sin(t*40)>0?.58:1;
    ctx.drawImage(art,-2.14*s,-2.1*s,3.35*s,2.28*s);
    ctx.restore();
    if(!actor.local)text('P2',p.x,p.y-2.37*s,13,blue);
  }
  const violet='#b59bff', ember='#ff9c4a',mint='#85ffbc';
  const blades={
    saw:new Path2D('M0 -15L4 -10 11 -11 10 -4 15 0 10 4 11 11 4 10 0 15 -4 10 -11 11 -10 4 -15 0 -10 -4 -11 -11 -4 -10Z'),
    hook:new Path2D('M-16 -14 Q20 -7 12 0 Q20 7 -16 14 L3 0Z'),
    diamond:new Path2D('M-15 0L0 -7 15 0 0 7Z'),
    shard:new Path2D('M-12 -4L4 -4 16 0 4 4 -12 4 -6 0Z'),
    crescent:new Path2D('M-20 1 Q0 -11 17 2 Q-1 -2 -12 7Z')
  };
  function blade(name,ink,outline){
    ctx.fillStyle=ink;ctx.fill(blades[name]);
    if(outline){ctx.lineWidth=1.5;ctx.strokeStyle=outline;ctx.stroke(blades[name]);}
  }
  function segment(x,y,X,Y,color,width=1){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  function arc(radius,a,b,color,width=1){
    ctx.beginPath();ctx.arc(0,0,radius,a,b);
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
  }
  function gear(actor,body,p,y,dir,alpha){
    const {orbit,drone,mirrordisc}=actor.weapons,s=p.s;
    ctx.save();ctx.globalAlpha=alpha;
    if(orbit){
      const evo=actor.relics.evoOrbit;
      const n=2+Math.floor(orbit/2)+Math.max(0,Math.floor(actor.stats.projectiles)-1)+(evo?3:0);
      const radius=(2.15+orbit*.12)*(evo?1.15:1);
      const a0=t*(1.7+orbit*.09)*(evo?1.18:1);
      ctx.save();ctx.translate(p.x,p.y);ctx.scale(1,.76);
      for(let i=0;i<n;i++){
        const a=a0+i*TAU/n;
        arc(s*radius,a-4.9/n,a-.05,evo?gold:'#ffffff94',1.45);
        if(evo)arc(s*radius*.91,a-3.5/n,a,gold);
      }
      ctx.restore();
      for(let i=0;i<n;i++){
        const a=a0+i*TAU/n;
        const q=project(body.x+Math.cos(a)*radius,y+.15,body.z+Math.sin(a)*radius);
        if(!q)continue;
        ctx.save();ctx.translate(q.x,q.y);ctx.rotate(a+Math.PI/2);
        const scale=s*.028*actor.stats.projSize;
        ctx.scale(scale,scale);blade('crescent',white,evo?gold:null);
        if(evo){ctx.rotate(Math.PI);blade('crescent',gold);}
        ctx.restore();
      }
    }
    if(drone){
      const evo=actor.relics.evoDrone,base=1+Math.floor(drone/3)+(actor.hero==='engineer'?1:0);
      const n=base+(evo?Math.ceil(base*.5):0);
      for(let i=0;i<n;i++){
        const a=t*2.2+i*TAU/n;
        const q=project(body.x+Math.cos(a)*1.7,y+1.35,body.z+Math.sin(a)*1.7);
        if(q)text(evo?'⟪✦⟫':'<+>',q.x,q.y,s*.52,evo?gold:white);
      }
    }
    if(mirrordisc){
      const evo=actor.relics.evoMirrorDisc;
      ctx.save();ctx.translate(p.x+s*1.25*Math.cos(dir),p.y+s*(.95*Math.sin(dir)-.6));
      ctx.rotate(t*3);ctx.scale(1,.75);
      arc(s*.58,0,TAU,white,2);
      for(let i=0;i<(evo?6:3);i++){
        ctx.rotate(evo?TAU/6:TAU/3);
        arc(s*.74,0,.8,evo?violet:blue,2);segment(0,0,s*.53,0,evo?white:blue);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function projectile(shot,p,r,rich){
    const evo=shot.evolved,a=Math.atan2(shot.vz*.76,shot.vx);
    const scale=Math.max(.5,r/22);
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(a);ctx.scale(scale,scale);
    switch(shot.weapon||shot.kind){
      case 'saw':
        if(evo&&rich){segment(-37,-6,0,-12,mint);segment(-37,6,0,12,mint);}
        ctx.rotate(t*15);blade('saw','#050806',evo?mint:white);
        if(evo){ctx.rotate(Math.PI/8);ctx.scale(.8,.8);blade('saw',mint);}
        arc(6,0,TAU,white,2);break;
      case 'boomerang':
        if(rich){
          ctx.save();
          for(let i=1;i<=3;i++){
            ctx.translate(-10,0);ctx.globalAlpha*=.55;
            ctx.save();ctx.rotate((shot.returning?-1:1)*(t*12-i*.48));blade('hook',evo?white:violet);ctx.restore();
          }
          ctx.restore();
        }
        ctx.rotate((shot.returning?-1:1)*t*12);
        arc(14,.8,4.7,violet,2);
        blade('hook',shot.returning?white:violet);
        if(evo){ctx.rotate(Math.PI);blade('hook',white);}
        break;
      case 'drone':
        segment(-24,0,8,0,gold,3);
        if(evo){segment(-18,-6,3,-6,white,2);segment(-18,6,3,6,white,2);}
        ctx.fillStyle=white;ctx.fillRect(2,-4,9,8);break;
      case 'needle': case 'chrononeedles':
        segment(-36,0,17,0,blue,2.7);segment(-7,-6,-7,6,white,3);
        if(evo){arc(12,0,TAU,blue,2);segment(0,0,0,-10,white,2);}
        break;
      case 'nanite': case 'nanoswarm':
        ctx.rotate(t*8);text(evo?'✣':'×',0,0,22,mint);
        if(rich)for(let i=0;i<(evo?6:3);i++){
          ctx.rotate(2.4);ctx.fillStyle=i%2?white:mint;ctx.fillRect(11+Math.sin(t*7+i)*5,-2,4,4);
        }
        break;
      case 'reflected':
        blade('diamond',violet,white);
        if(evo){ctx.translate(-19,0);blade('diamond','#120e23',blue);}
        break;
      case 'blaster':
      default:
        if(rich)for(let i=0;i<(evo?5:3);i++)segment(-15-i*9,0,-21-i*9,0,i===0?white:'#c5e0ff88',2);
        if(evo){segment(-42,-6,3,-6,blue,2);segment(-42,6,3,6,blue,2);blade('diamond',blue);}
        blade('shard',white,'#070708');
    }
    ctx.restore();
  }

  function beam(b,bad,alpha,rich){
    const a=project(b.x1,1,b.z1),end=project(b.x2,1,b.z2);
    if(!a||!end)return;
    const dx=end.x-a.x,dy=end.y-a.y,len=Math.hypot(dx,dy),evo=b.evolved;
    const left=clamp(b.life/b.max);
    ctx.save();ctx.translate(a.x,a.y);ctx.rotate(Math.atan2(dy,dx));
    ctx.globalAlpha=bad?left:Math.sqrt(left)*alpha;
    if(bad)segment(0,0,len,0,red,2.4);
    else if(b.kind==='lightning'||b.kind==='mineLink'){
      const steps=Math.max(2,Math.min(rich?24:9,Math.ceil(len/13)));
      const seed=Math.floor(t*27)+Math.floor(b.x2*70);
      const ink=b.kind==='mineLink'?mint:blue;
      ctx.beginPath();ctx.moveTo(0,0);
      for(let i=1;i<steps;i++){
        const x=i*len/steps,y=(noise(i+seed)-.5)*(evo?24:14);
        ctx.lineTo(x,y);
        if(evo&&rich&&i%3===1){
          ctx.lineTo(x+7,y*2.1);ctx.lineTo(x+20,y*2.6);ctx.moveTo(x,y);
        }
      }
      ctx.lineTo(len,0);ctx.lineWidth=evo?4:2.8;ctx.strokeStyle=ink;ctx.stroke();
      ctx.strokeStyle=white;ctx.lineWidth=1.15;ctx.stroke();
    }else if(b.kind==='rift'){
      segment(0,0,len,0,violet,(evo?11:6)*left);
      segment(0,0,len,0,white,1.8);
      for(let i=18;i<len;i+=35){
        segment(i-4,-6,i+4,6,evo?blue:violet,1.5);
        if(evo)segment(i-4,6,i+4,-6,white);
      }
    }else if(b.kind==='prism'){
      segment(0,0,len,0,blue,3);
      if(evo){
        segment(0,-2,len,-4,violet,2);segment(0,2,len,4,gold,2);
      }
      segment(0,0,len,0,white,1);
      text('◇',len,0,20,white);
    }else segment(0,0,len,0,white,1.8);
    ctx.restore();
  }
  function shots(list,bad,alpha,rich) {
    ctx.globalAlpha=alpha;
    for(const shot of list){
      const p=project(shot.x,shot.y||.75,shot.z);
      if(!p)continue;
      const r=Math.max(8,(shot.size||.18)*p.s*2.55);
      if(bad){
        ring(p,r*.52,red,2,0,'#e21110');
        text('•',p.x,p.y,r,white);
      }else projectile(shot,p,r,rich||list.length<32);
    }
    ctx.globalAlpha=1;
  }
  // Friendly fields are drawn in a flattened local plane. Keep red for enemy telegraphs.
  function zone(z,alpha,rich){
    if(z.delay>0||z.strikeAt)return;
    const p=project(z.x,.05,z.z);
    if(!p||!(z.radius>0))return;
    const k=z.kind||'', f=clamp(z.life/z.max),u=1-f,r=p.s*z.radius;
    const evo=z.evolved, seed=Math.floor(z.x*313+z.z*61);
    if(k.startsWith('enemy')){
      ring(p,r,red,2.5,8,'rgba(255,24,24,.13)');
      ring(p,r*u,red,1);
      if(k!=='enemyBlast')text(z.fracture?'裂':'!',p.x,p.y,18,z.fracture?gold:red);
      return;
    }
    const kind=k==='pulse'&&z.weapon?z.weapon:k;
    ctx.save();ctx.translate(p.x,p.y);ctx.scale(1,.76);
    ctx.globalAlpha=alpha;
    const rim=(radius,ink,width=1)=>arc(radius,0,TAU,ink,width);
    const ticks=(n,distance,length,angle,ink,width=1)=>{
      ctx.save();ctx.rotate(angle);
      for(let i=0;i<n;i++){
        segment(distance,0,distance+length,0,ink,width);ctx.rotate(TAU/n);
      }
      ctx.restore();
    };
    // Stabilized damage lingers at full radius after the initial strike.
    if(z.stabilized){
      ctx.globalAlpha*=Math.sqrt(f)*.72;
      const ink=kind==='frost'?blue:kind==='aura'?violet:gold;
      ticks(20,r*.92,r*.08,t*.8,ink,1.7);
      ctx.setLineDash([3,5]);rim(r,ink);ctx.restore();return;
    }
    switch(kind){
      case 'aura': case 'pulse': {
        const d=r*(1-f*f);
        ctx.globalAlpha*=Math.sqrt(f);
        rim(d,violet,3);rim(d*.94,white);
        ticks(rich?24:12,d*.87,d*.08,u*1.3,white);
        if(evo){
          rim(r*f,blue,1.8);
          ticks(12,r*f,10,-u*2,violet,3);
        }
        break;
      }
      case 'resonance': {
        const final=evo&&z.max===.7;
        ctx.globalAlpha*=Math.sqrt(f);
        for(let i=0;i<(evo?5:3);i++){
          const d=u-i*.11;
          if(d>0)rim(r*Math.sqrt(d),i%2?white:gold,i?1:3);
        }
        if(evo)ticks(final?48:20,r*u,final?18:8,t,gold,2);
        text(final?'[ Ω ]':'((+))',0,0,p.s*.8,gold);
        break;
      }
      case 'frost': {
        ctx.globalAlpha*=Math.sqrt(f);
        const d=r*(1-f*f*f);
        rim(d,blue,1.4);
        for(let i=0;i<(evo?12:6);i++){
          ctx.rotate(TAU/(evo?12:6));
          segment(d*.2,0,d,0,blue,2);
          for(const j of [1,-1]){
            segment(d*.65,0,d*.8,j*d*.12,white,1.5);
            if(evo)segment(d*.44,0,d*.55,j*d*.12,blue);
          }
          if(rich)text('✧',d,0,16,white);
        }
        break;
      }
      case 'gravity': {
        ctx.globalAlpha*=clamp(f*5);
        const n=rich?28:12;
        for(let i=0;i<n;i++){
          const d=1-((noise(i+seed)+t*.73)%1);
          const a=t*3+4*d+(i%3)*TAU/3;
          text('0/1%:+'[i%6],Math.cos(a)*r*d,Math.sin(a)*r*d,9+7*(1-d),evo?white:violet);
        }
        ctx.fillStyle='#010106';ctx.beginPath();ctx.arc(0,0,r*.2,0,TAU);ctx.fill();
        rim(r*.2,evo?gold:violet,2);
        if(evo){
          ctx.rotate(-t*1.3);ctx.scale(1,.42);rim(r*.75,gold);rim(r*.83,white);
        }
        break;
      }
      case 'storm':
        ticks(16,r*.94,6,t*1.2,blue);
        for(let i=0;i<3;i++){
          ctx.rotate(TAU/3);
          const d=r*(.4+noise(i+Math.floor(t*9))*.54);
          segment(0,0,d*.54,-8,white);segment(d*.54,-8,d,0,blue,2);
          text('ϟ',d,0,15,blue);
        }
        break;
      case 'firetrail': {
        ctx.globalAlpha*=clamp(f*4);
        for(let i=0;i<(rich?15:7);i++){
          const phase=(noise(seed+i+8)+t*1.85)%1;
          const x=(noise(seed+i)-.5)*r*1.6;
          const y=(noise(seed+i+11)-.5)*r-phase*r*(evo?1.4:1);
          text('█▓▒░.'[Math.floor(phase*5)],x,y,9+r*.24,evo?(i%2?blue:white):phase<.5?ember:gold);
        }
        break;
      }
      case 'meteor': case 'mortar': {
        const ion=kind==='mortar',ink=ion?blue:ember;
        ctx.globalAlpha*=.76;
        if(ion){
          ticks(4,r*.67,r*.5,0,ink,2);
          rim(r,ink);rim(r*f,white);
          if(evo)ticks(20,r,7,-t,blue);
          segment(0,-p.s*12*f,0,-p.s*12*f-35,ink,5);
          text('▼',0,-p.s*12*f,17,white);
        }else{
          ticks(12,r,7,t*2,ink,2);
          ctx.translate(-p.s*4*f,-p.s*11*f);
          for(let i=1;i<=(evo?5:3);i++){
            segment(0,0,i*7,-i*14,i%2?ember:gold,6-i);
          }
          text(evo?'✹':'◆',0,0,p.s*(evo?1.45:1),gold);
        }
        break;
      }
      case 'blast': {
        const ion=z.weapon==='mortar',mine=z.weapon==='mines',ink=ion?blue:mine?mint:ember;
        ctx.globalAlpha*=Math.sqrt(f);rim(r*(1-f*f),ink,2+f*3);
        ticks(evo?24:12,r*u,r*.22,seed,white,1.6);
        if(ion)segment(0,0,0,-h,blue,f*(evo?18:8));
        if(evo)rim(r*u*.76,white,2);
        if(mine)ticks(8,r*u*.6,r*.35,t,mint,4);
        break;
      }
      case 'mine':
        ctx.globalAlpha*=z.arm>0?.48:1;
        ticks(evo?8:4,r*.47,5,t*1.6,evo?mint:gold,2);
        text(z.arm>0?'[·]':evo?'[✣]':'[×]',0,0,14+Math.sin(t*7)*2,evo?mint:gold);
        break;
      case 'riftScar':
        ctx.globalAlpha*=clamp(f*2);
        ctx.rotate(seed);segment(-r,0,r*.18,5,violet,4);segment(r*.18,5,r,-7,white,2);
        text('×',r*.15,4,14,blue);
        break;
      case 'seismic': {
        const d=r*u;
        rim(d,evo?gold:white,2.2);
        ctx.rotate(seed+z.max*9);
        const n=rich?12:6;
        for(let i=0;i<n;i++){
          ctx.rotate(TAU/n);
          const a=noise(i+seed)*d*.2;
          segment(.45*d,0,.68*d,a,'#9b8a76',1.8);
          segment(.68*d,a,d,0,evo?gold:white,2);
          if(evo)segment(.68*d,a,d*.83,a+d*.1,ember);
        }
        break;
      }
      case 'katana': {
        const angle=z.halfArc||.9,ringCut=z.step===2,ghost=Boolean(z.spectral);
        const sweep=quiet.matches?1:1-(1-clamp(u*2.7))**3;
        const lead=ringCut?angle:angle*(2*sweep-1),edge=ghost?violet:'#ff3656';
        const d=r*(ringCut&&evo ? .42+.56*sweep : .98)*(ghost ? .89 : 1);
        ctx.rotate(z.dir||0);
        if((z.step===1)!==ghost)ctx.scale(1,-1);
        if(z.step===1)ctx.transform(1,-.16,0,1,0,0);
        ctx.globalAlpha*=Math.sqrt(f)*(ghost ? .78 : 1);
        if(z.copy){
          ctx.globalAlpha*=.5;
          arc(d*.8,-angle,lead,edge,2);
          break;
        }
        // Dark seam, crimson wake and a narrow, bright cutting edge.
        if(evo)arc(d,-angle,lead,violet,3+9*f);
        arc(d,-angle,lead,evo?'#190817':'#710b24',2+6*f);
        arc(d*.96,-angle,lead,edge,1+3*f);
        arc(d,-angle,lead,white,1+1.5*f);
        if(!ringCut&&sweep<1){
          const x=Math.cos(lead),y=Math.sin(lead);
          segment(x*d*.15,y*d*.15,x*d,y*d,edge,4);
          segment(x*d*.22,y*d*.22,x*d,y*d,white,1.5);
        }
        const n=ringCut?(rich?22:12):(rich?10:5);
        for(let i=0;i<n;i++){
          const a=-angle+2*angle*(i+.5)/n;
          if(a>lead)break;
          const x=Math.cos(a),y=Math.sin(a);
          if(ringCut&&evo){
            segment(d*(x*.74-y*.14),d*(y*.74+x*.14),x*d*1.04,y*d*1.04,edge,2);
            segment(d*(x*.86-y*.07),d*(y*.86+x*.07),x*d,y*d,white,1);
          }
          if(!rich&&ghost)continue;
          const trail=d*(.87-.2*u-.13*noise(i+seed));
          text((ghost?'╲裂╱刃':'╱刃╲裂')[i%4],x*trail,y*trail,10+5*f,edge);
        }
        break;
      }
      case 'flamethrower': {
        ctx.rotate(z.dir||0);
        const n=rich?45:20;
        for(let i=0;i<n;i++){
          const d=(noise(i+9)+t*2.7)%1;
          const x=(d-.5)*r,y=(noise(i+30)-.5)*d*(z.width||3)*p.s;
          const ink=evo?(i%3?blue:white):(i%3?ember:gold);
          text('█▓▒░*'[Math.floor(d*5)],x,y,12+d*13,ink);
        }
        if(evo)segment(-r*.5,0,r*.43,0,white,3);
        break;
      }
    }
    ctx.restore();
  }
  function menuScene(){
    const x=w*.72,y=h*.49,s=Math.min(w*.49,h*.8);
    ctx.save();
    ctx.globalAlpha=.54;
    for(let i=0;i<86;i++){
      const a=i*TAU/86+t*.045;
      text('01 :+/;#%'[i%9],x+Math.cos(a)*s*.49,y+Math.sin(a)*s*.49,s*.021,'#a1a1ab');
    }
    ctx.globalAlpha=1;
    ring({x,y:y+s*.28},s*.34,'#a3131a',2,9);
    stamp(bossArt('architect',t),x,y+Math.sin(t*1.5)*s*.02,s,s*.75);
    ctx.restore();
  }
  const quiet=matchMedia('(prefers-reduced-motion: reduce)');
  function summoningSeal(p,r,color,strength,phase,sigil){
    ctx.save();ctx.translate(p.x,p.y);ctx.scale(1,.76);
    ctx.strokeStyle=color;ctx.fillStyle=color;ctx.rotate(phase);
    for(const scale of [.52,.82,.95,1]){
      ctx.globalAlpha=strength*(scale===.82?.84:.46);
      ctx.lineWidth=scale===1?2:1;
      ctx.beginPath();ctx.arc(0,0,r*scale,0,TAU);ctx.stroke();
    }
    ctx.lineWidth=1.35;ctx.globalAlpha=strength*.76;
    for(let j=0;j<24;j++){
      ctx.rotate(TAU/24);
      ctx.beginPath();ctx.moveTo(-.076*r,-.81*r);
      ctx.lineTo(0,-(j%3?.72:.52)*r);ctx.lineTo(.076*r,-.81*r);ctx.stroke();
      text(j%3?'╵':sigil,0,-r*.89,Math.max(9,r*.102),color);
    }
    ctx.rotate(-phase*2);
    ctx.beginPath();
    for(let j=0;j<=8;j++)ctx.lineTo(Math.cos(j*TAU*3/8)*r*.52,Math.sin(j*TAU*3/8)*r*.52);
    ctx.stroke();ctx.restore();
  }

  function ease(value){
    const u=clamp(value);
    return u*u*(3-2*u);
  }
  // Start the rupture just before the spawn cue. Negative "left" keeps the
  // burst on the same game clock after the countdown disappears.
  const blastLead=.11,blastDuration=.78;
  function sealCharge(omen){
    return omen.guardian?0:ease((blastLead+.55-omen.left)/.55);
  }
  function omenLightning(p,omen,ink,theme){
    const age=Math.max(0,-omen.left);
    const charge=sealCharge(omen);
    const release=omen.guardian?age/1.6:(blastLead-omen.left)/.16;
    const strength=ease((12-omen.left)/4)*(1-ease(release))*(1+.36*charge);
    if(!strength)return;
    const arcs=new Path2D(),forks=new Path2D(),sparks=new Path2D();
    const scale=Math.max(.68,Math.min(w,h)/1000);
    // Keep the channel anchored as it grows, then run short pulses along it.
    // Endpoints meet the outer ellipse of the seal without crossing the hero.
    for(let i=0;i<16;i++){
      const seed=i*439+17,n=noise(seed);
      const a=(i+.64*n)*TAU/16,dx=Math.cos(a),dy=Math.sin(a)*.76;
      const start=Math.min(w*.51/Math.max(.001,Math.abs(dx)),h*.51/Math.max(.001,Math.abs(dy)));
      const end=h*(.26-.16*charge),span=start-end;
      if(span<=0)continue;
      const reach=ease((12-omen.left-n*4)/6);
      if(!reach)continue;
      const steps=Math.max(14,Math.ceil(span/(21*scale)));
      const pulse=((12-omen.left)*(.56+.29*n)+i*.35)%1;
      let x=p.x+dx*start,y=p.y+dy*start;
      arcs.moveTo(x,y);
      for(let j=1;j<=steps&&j-1<steps*reach;j++){
        const f=j/steps,k=seed+j*5;
        const r=start-f*span,bend=Math.sin(Math.PI*f)*Math.min(span*.17,h*.076);
        const offset=bend*(.55*Math.sin(f*11+i)+noise(k)-.5);
        const nextX=p.x+dx*r-dy*offset,nextY=p.y+dy*r+dx*offset;
        const portion=Math.min(1,steps*reach-j+1);
        const u=x+(nextX-x)*portion,v=y+(nextY-y)*portion;
        arcs.lineTo(u,v);
        if(Math.abs(f-pulse)<.073||j===Math.ceil(steps*reach)){
          sparks.moveTo(x,y);sparks.lineTo(u,v);
        }
        x=u;y=v;
        if(j%4!==2||f>.87)continue;
        const side=noise(k+2)<.5?-1:1;
        const len=Math.min(h*.11,span*.24)*(.55+noise(k+3))*ease((reach-f)*12);
        forks.moveTo(x,y);
        for(let l=1;l<=5;l++){
          const d=len*l/5,s=side*(d*.68+len*.34*(noise(k*73+l)-.5));
          const bx=x-dx*d-dy*s,by=y-dy*d+dx*s;
          forks.lineTo(bx,by);
          if(l===3){forks.lineTo(bx-dy*side*len*.36,by+dx*side*len*.36);forks.moveTo(bx,by);}
        }
      }
    }
    RiftRealities.lightning(ctx,arcs,forks,sparks,ink,theme.accent,strength*(.78+.2*omen.strength),scale);
  }

  function sealExplosion(p,elapsed,ink,sigil,phase){
    const u=clamp(elapsed/blastDuration);
    if(u>=1)return;
    const travel=1-(1-u)**3,flash=1-ease(elapsed/.24);
    const radius=h*(.10+.76*travel),scale=Math.max(.65,h/1050);
    ctx.save();ctx.translate(p.x,p.y);ctx.scale(1,.76);
    ctx.globalCompositeOperation='lighter';
    // A compact hot centre leaves the rest of the arena readable.
    if(flash>0){
      const r=h*(.21+.18*travel);
      const core=ctx.createRadialGradient(0,0,0,0,0,r);
      core.addColorStop(0,'#fff8df');core.addColorStop(.33,ink+'dd');
      core.addColorStop(.68,ink+'4a');core.addColorStop(1,ink+'00');
      ctx.globalAlpha=flash*.87;ctx.fillStyle=core;ctx.fillRect(-r,-r,r*2,r*2);
    }
    // Two pressure fronts separate as fragments fly out of the rune circle.
    for(const [size,width,alpha,color] of [[1,24,.24,ink],[1,3,.95,'#fff3d4'],[.76,2,.61,ink]]){
      ctx.beginPath();ctx.arc(0,0,radius*size,0,TAU);
      ctx.globalAlpha=alpha*(1-u)**2;ctx.strokeStyle=color;ctx.lineWidth=width*scale;ctx.stroke();
    }
    ctx.beginPath();
    for(let i=0;i<72;i++){
      const a=phase+i*TAU/72,n=noise(i*127+11);
      const x=Math.cos(a),y=Math.sin(a);
      const end=h*(.09+(.22+n*.69)*travel);
      const tail=end-h*(.035+n*.135)*(1-u)**3;
      ctx.moveTo(x*tail,y*tail);ctx.lineTo(x*end,y*end);
      if(i%3===0){
        ctx.globalAlpha=(1-u)*.94;
        text(i%9?'*+#/'[(i/3)%4]:sigil,x*end,y*end-h*.12*u*(1-u),
          Math.max(10,h*(.012+n*.013)),ink);
      }
    }
    ctx.globalAlpha=.54*(1-u);ctx.lineWidth=4*scale;ctx.strokeStyle=ink;ctx.stroke();
    ctx.globalAlpha=.95*(1-u);ctx.lineWidth=1.35*scale;ctx.strokeStyle='#fff8e4';ctx.stroke();
    ctx.restore();
  }

  function closingSeal(p,omen,ink,sigil){
    const age=Math.max(0,-omen.left),forming=ease((6-omen.left)/4);
    if(!forming)return;
    if(!omen.guardian){
      const elapsed=blastLead-omen.left,charge=sealCharge(omen);
      const phase=t*.13+charge*.94;
      if(elapsed<0){
        summoningSeal(p,h*(.18+.08*forming-.16*charge),ink,(.74+.26*charge)*forming,phase,sigil);
      }else{
        sealExplosion(p,elapsed,ink,sigil,phase);
      }
      return;
    }
    const release=ease(age/3.2),fade=1-ease((age-.35)/2.85);
    const radius=h*(.18+.08*forming+.075*release);
    summoningSeal(p,radius,ink,.74*forming*fade,t*.13+release*.55,sigil);
    if(!age)return;
    ctx.save();ctx.translate(p.x,p.y);ctx.scale(1,.76);
    const burn=Math.sin(Math.PI*ease(age/1.7));
    ctx.beginPath();ctx.arc(0,0,radius+h*.09*ease(age/1.7),0,TAU);
    ctx.strokeStyle=ink;ctx.globalAlpha=.5*burn;ctx.lineWidth=2;ctx.stroke();
    for(let j=0;j<40;j++){
      const n=noise(j*917),u=ease((age-n*.6)/2.6),a=j*TAU/40+t*.13+u*(n-.5);
      const r=radius*(.89+u*(.24+n*.55));
      ctx.globalAlpha=Math.sin(Math.PI*u)*.83;
      text(j%5?'*+.:/|#'[j%7]:sigil,Math.cos(a)*r,Math.sin(a)*r-u*h*.13,
        Math.max(9,h*.015),ink);
    }
    ctx.restore();
  }


  // This layer darkens the scenery only. Enemy aim markers, damage, loot
  // and actors are rendered afterwards at their normal brightness.
  function encounterArt(omen,reality,focus){
    const records=reality.arrivals;
    if(!omen&&!records?.some(entry=>t-entry.at<3))return;
    const player=project(focus.x,0,focus.z);
    const color=guardian=>guardian?'#a1cbff':'#ffb275';
    ctx.save();
    if(omen){
      const amount=omen.strength,ink=color(omen.guardian);
      const dusk=ctx.createRadialGradient(w/2,h/2,h*.11,w/2,h/2,Math.hypot(w,h)*.54);
      dusk.addColorStop(0,'#03020c26');dusk.addColorStop(1,'#010107cd');
      ctx.fillStyle=dusk;ctx.globalAlpha=amount;ctx.fillRect(0,0,w,h);
      if(!quiet.matches){
        omenLightning(player,omen,ink,reality.current);
        closingSeal(player,omen,ink,reality.current.sigil);
      }
    }
    for(const entry of records||[]){
      const age=t-entry.at;
      if(age<0||age>=3)continue;
      const p=project(entry.x,0,entry.z);
      if(!p)continue;
      const ink=color(entry.guardian),fade=ease(age/.24)*(1-ease((age-1.1)/1.9));
      // Most waves start beyond the camera. Point to the real emergence
      // site at the edge until the projected seal comes into view.
      const dx=p.x-w*.5,dy=p.y-h*.5;
      const scale=Math.min(1,w*.43/Math.max(1,Math.abs(dx)),h*.37/Math.max(1,Math.abs(dy)));
      if(scale<1){
        ctx.save();ctx.translate(w*.5+dx*scale,h*.5+dy*scale);ctx.rotate(Math.atan2(dy,dx));
        ctx.globalAlpha=.91*fade;ctx.strokeStyle=ink;ctx.lineWidth=2;
        const size=Math.max(9,h*.015);
        for(let j=0;j<2;j++){
          ctx.beginPath();ctx.moveTo(0,-size);ctx.lineTo(size,0);ctx.lineTo(0,size);ctx.stroke();ctx.translate(-size*.62,0);
        }
        ctx.restore();
      }
      if(onScreen(p,p.s*6)){
        const size=p.s*(entry.guardian?4.6:6.2);
        summoningSeal(p,size,ink,.88*fade,quiet.matches?0:age*.48,reality.current.sigil);
        if(!quiet.matches){
          ctx.globalAlpha=.65*fade;
          ring(p,size*(.85+age*.64),ink,2);
          for(let j=0;j<18;j++){
            const a=j*TAU/18,r=size*.82;
            const bottom={x:p.x+Math.cos(a)*r,y:p.y+Math.sin(a)*r*.76};
            line(bottom,{x:bottom.x,y:bottom.y-size*noise(j*411)*clamp(1.35-age)},ink,1.3);
          }
        }
      }
    }
    ctx.restore();
  }


  // The hearth uses an independent clock and deterministic visual noise.
  const cloakShadows=cloak.map(image=>bitmap(image.width,image.height,(c,w,h)=>{
    c.drawImage(image,0,0);
    c.globalCompositeOperation='source-in';c.fillStyle='#080308';c.fillRect(0,0,w,h);
  }));
  function fireShadow(body,p,clock,fade){
    const foot=project(body.x,0,body.z);
    if(!foot)return;
    const dx=foot.x-p.x,dy=foot.y-p.y,d=Math.hypot(dx,dy);
    if(d<1)return;
    const side=Math.cos(body.dir||0)<0?-1:1;
    const reach=1.2+.08*Math.sin(clock*8)+.06*Math.sin(clock*17);
    const art=cloakShadows[body.moving?Math.floor(clock*10)%4:1];
    ctx.save();
    ctx.globalAlpha=.76*fade*clamp(d/foot.s);
    ctx.translate(foot.x,foot.y);
    ctx.transform(side,0,-dx/d*reach,-dy/d*reach-.16,0,0);
    ctx.drawImage(art,-2.14*foot.s,-2.1*foot.s,3.35*foot.s,2.28*foot.s);
    ctx.restore();
  }

  function firelight(site,p,unit,clock,fade){
    const r=site.radius,near=project(site.x,0,site.z+r),far=project(site.x,0,site.z-r);
    const wave=Math.sin(clock*5.2)*.023+Math.sin(clock*11.4)*.014;
    ctx.save();
    ctx.globalAlpha=fade;
    ctx.translate(p.x,(near.y+far.y)/2);
    ctx.scale(1,(near.y-far.y)/(2*r*unit));
    const shade=ctx.createRadialGradient(0,0,0,0,0,unit*r*(1.22+wave));
    shade.addColorStop(0,'#ffb74c8a');
    shade.addColorStop(.31,'#eb702648');
    shade.addColorStop(.58,'#54201454');
    shade.addColorStop(.82,'#0d070cdd');
    shade.addColorStop(1,'#030307');
    ctx.fillStyle=shade;ctx.fillRect(-w*2,-h*3,w*4,h*6);
    ctx.restore();

    // Project the actual walk-out boundary, including the near side of the circle.
    ctx.save();
    const point=(a,d)=>project(site.x+Math.cos(a)*d,0,site.z+Math.sin(a)*d);
    for(let i=0;i<144;i++){
      const a=i/144*TAU,q=point(a,r);
      ctx.globalAlpha=fade*(.46+.24*noise(i+55)+.12*Math.sin(clock*2+a*3));
      if(i%18===0){
        text('◇∴ᛉ✧◇∴ᛉ✧'[i/18],q.x,q.y,unit*.29,'#ffe9b7');
      }else{
        line(q,point(a+.023,r),'#edac68',Math.max(1,unit*.018));
        if(i%3===0)line(point(a,r-.08),point(a,r-.17),'#fbb05b',Math.max(1,unit*.014));
      }
    }
    ctx.restore();
  }

  function bonfire(site,clock,fade,actors,resting){
    const p=project(site.x,0,site.z);
    if(!p||fade<=0)return;
    const unit=project(site.x+1,0,site.z).x-p.x;
    if(quiet.matches)clock=0;
    firelight(site,p,unit,clock,fade);
    for(const actor of actors){
      fireShadow(actor.entity,p,clock,fade);
      if(resting&&actor.entity.z<site.z)hero(actor,0,true,clock);
    }
    const s=unit*.86,beat=Math.sin(clock*7)*.07+Math.sin(clock*14)*.04;
    ctx.save();
    ctx.translate(p.x,p.y);
    ctx.globalAlpha=fade;
    ctx.beginPath();ctx.ellipse(0,0,s*1.25,s*.76,0,0,TAU);
    ctx.fillStyle='#1b0e0af0';ctx.fill();
    // Charred stone ring and crossed logs, with embers in the gaps.
    for(let i=0;i<20;i++){
      const a=i*TAU/20,x=Math.cos(a)*1.12*s,y=Math.sin(a)*.69*s;
      const size=s*(.31+.14*noise(i+21));
      text('◆',x,y+size*.22,size*1.22,'#140c0c');
      text('O%8@'[i%4],x,y,size,i%3?'#996349':'#cca57e');
      text('·',x*.86,y*.86,size,'#ffd191');
    }
    for(const side of [-1,1]){
      ctx.save();ctx.rotate(side*.36);
      segment(-s,0,s,0,'#10090b',.26*s);
      segment(-s,-.04*s,s,-.04*s,'#70321a',.16*s);
      for(let j=-5;j<=5;j++)text(j%2?'#':'=',j*s*.18,-s*.05,s*.25,j%3?'#ff8b38':'#311615');
      ctx.restore();
    }
    const glow=ctx.createRadialGradient(0,-s*.66,0,0,-s*.66,s*(2.5+beat));
    glow.addColorStop(0,'#ffde78dc');glow.addColorStop(.31,'#ff741b73');
    glow.addColorStop(.63,'#e9430b2b');glow.addColorStop(1,'#ff540000');
    ctx.fillStyle=glow;ctx.fillRect(-3*s,-4*s,6*s,7*s);

    // Curling smoke travels more slowly than the sparks.
    for(let i=0;i<30;i++){
      const age=(noise(i+81)+clock*(.16+.06*noise(i+130)))%1;
      const x=.74*age+.19*Math.sin(age*10-clock*1.5)+(noise(i+52)-.5)*(.35+age);
      ctx.globalAlpha=fade*.35*Math.sin(Math.PI*age);
      text('~:·∴'[i%4],x*s,-s*(1.45+age*3.1),s*(.22+age*.25),'#e3c2a8');
    }
    // Three tapered flames. Offset their tips while keeping the bases on the logs.
    for(let tongue=-1;tongue<=1;tongue++){
      const phase=tongue*2.7+clock*5;
      const height=(tongue===0?2.12:1.28)+.18*Math.sin(phase)+beat;
      for(let row=0;row<12;row++){
        const v=row/11;
        const axis=tongue*(.44+.13*v)+v*(.18*Math.sin(phase-4*v)+.075*Math.cos(phase*1.7-v*6));
        const width=Math.round((1-v)*(tongue===0?3:2));
        for(let j=-width;j<=width;j++){
          const heat=1-v*.72-.35*Math.abs(j)/(width+1)+.09*Math.sin(j+phase+row);
          const ink=heat>.77?'#fffbd1':heat>.56?'#ffdc62':heat>.36?'#ff922a':'#ef481c';
          const glyph=j===-width&&width?'╱':j===width&&width?'╲':heat>.65?'#':'^|:*'[Math.floor(row+clock*7+12+j)%4];
          ctx.globalAlpha=fade*(1-.45*v);
          text(glyph,(axis+j*.125)*s,-s*(.06+v*height),s*(.29-.085*v),ink);
        }
      }
    }
    for(let i=0;i<32;i++){
      const age=(noise(i+400)+clock*(.32+.41*noise(i+300)))%1;
      const x=(noise(i+113)-.5)*(1.36+age)+.14*Math.sin(age*9+i)+age*.38;
      ctx.globalAlpha=fade*(1-age*age);
      text(i%5?'·':'+',x*s,-s*(.42+age*(1.5+2.35*noise(i+173))),s*(.12+noise(i+201)*.12),i%3?'#ffb544':'#fff4c9');
    }
    ctx.restore();
  }

  function eclipse(f,focus){
    const u=ease((15-f.left)/10),p=project(focus.x,0,focus.z);
    if(!p||!u)return;
    ctx.save();
    const radius=Math.min(w,h)*(.83-.67*u);
    const shadow=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,radius);
    shadow.addColorStop(0,'#11050c44');shadow.addColorStop(1,'#030108');
    ctx.globalAlpha=u;ctx.fillStyle=shadow;ctx.fillRect(0,0,w,h);
    summoningSeal(p,radius*.92,u*.62,'#fe8764',quiet.matches?0:t*.18,'†');
    if(!quiet.matches)for(let i=0;i<96;i++){
      const a=i*2.4+t*.13,v=(noise(i+9)+t*.27)%1,d=(1-v)*Math.max(w,h)*.68;
      ctx.globalAlpha=u*Math.sin(v*Math.PI);
      text('†:╳◇'[i%4],p.x+Math.cos(a)*d,p.y+Math.sin(a)*d*.76,11+v*6,i%5?red:gold);
    }
    ctx.restore();
  }
  function lastCircle(f){
    const R=f.radius,clock=quiet.matches?0:t,finalDark=f.stage===3;
    const ink=['#b65343','#e18059','#a879e0','#8c4537'][f.stage];
    ctx.save();
    ctx.fillStyle='#030207';ctx.fillRect(0,0,w,h);
    const point=(a,d,y=0)=>project(Math.cos(a)*d,y,Math.sin(a)*d);
    const rimAt=(d,n=96)=>Array.from({length:n},(_,i)=>point(i*TAU/n,d));
    for(let i=0;i<96;i++){
      const v=(noise(i+132)+clock*.026)%1;
      ctx.globalAlpha=.6*Math.sin(v*Math.PI);
      text(i%6?'·':'†',noise(i*11)*w,(1-v)*h,10+noise(i)*8,ink);
    }
    ctx.globalAlpha=1;
    polygon(rimAt(R),'#100b12',ink);
    for(const d of [4,8,12,16,R-.34])polygon(rimAt(d),null,'#472331');
    for(let i=0;i<48;i++){
      const a=i*TAU/48;
      line(point(a,i%2?12:4),point(a,R-.5),'#331827',1);
      const p=point(a,16.9);
      if(p)text('†╪∴◇╳╫'[i%6],p.x,p.y,p.s*.81,i%4?ink:'#ffbf83');
      if(i%4===0){
        const base=point(a,R+.3),tip=point(a,R+.3,2.4);
        line(base,tip,ink,2);
        if(tip)text('♢',tip.x,tip.y,tip.s*1.35,gold);
      }
    }
    const center=project(0,0,0);
    if(center)summoningSeal(center,center.s*8,.37,ink,0,'✥');
    if(f.stage>0){
      const growth=ease((t-f.changedAt)/1.2);
      for(let i=0;i<12;i++){
        let last=center;
        for(let j=1;j<=10;j++){
          const a=i*TAU/12+(noise(i*90+j)-.5)*.24;
          const p=point(a,j*1.8*(f.stage===1?growth:1));
          line(last,p,'#040208',6);line(last,p,ink,1);
          last=p;
        }
      }
    }
    if(finalDark&&center){
      const d=center.s*7;
      const shade=ctx.createRadialGradient(center.x,center.y,0,center.x,center.y,d);
      shade.addColorStop(0,'#ff912a55');shade.addColorStop(.55,'#17091055');shade.addColorStop(1,'#020106ed');
      ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
      for(let i=0;i<9;i++){
        const v=(noise(i)+clock*.9)%1;
        text(i%2?'^':'▲',center.x+Math.sin(i*7+clock*3)*center.s*.48*(1-v),center.y-v*center.s*2,
          center.s*(.99-.55*v),i%3?ember:gold);
      }
      polygon(rimAt(R),null,'#c06446');
    }
    ctx.restore();
  }
  function devourerArrival(f){
    const age=f.born===undefined?-f.left:t-f.born;
    if(age>1.55)return;
    const p=project(0,0,f.spawnZ);
    if(!p)return;
    const opening=ease((age+5)/1.4),release=ease(age/1.35),size=p.s*f.size*3.1;
    ctx.save();
    if(age<0){
      ctx.globalAlpha=1-opening;ctx.fillStyle='#020107';ctx.fillRect(0,0,w,h);
    }
    summoningSeal(p,p.s*(6+opening*2),opening*(1-release),'#ff7651',quiet.matches?0:age*.67,'◉');
    if(!quiet.matches){
      for(let i=0;i<72;i++){
        const angle=i*2.4+age*.12,life=(noise(i)+opening+age*.32+2)%1;
        const d=p.s*(age<0?10*(1-life):2+release*15);
        ctx.globalAlpha=opening*(1-release)*(.36+.6*life);
        text('╳+|∴'[i%4],p.x+d*Math.cos(angle),p.y+d*.76*Math.sin(angle)-life*p.s*2,12,i%3?gold:red);
      }
      if(age>=0){
        ctx.globalAlpha=1-release;
        ring(p,release*p.s*21,'#ffd7af',4);
        ring(p,release*p.s*17,red,2,9);
      }
    }
    if(age<0){
      const rise=ease((age+3.4)/3.3);
      const height=size*.75;
      ctx.save();
      ctx.beginPath();ctx.rect(0,0,w,p.y+size*.05);ctx.clip();
      ctx.globalAlpha=rise;
      stamp(bossArt('devourer',quiet.matches?0:t),p.x,p.y-size*.33+(quiet.matches?0:(1-rise)*height),size,height);
      ctx.restore();
      const glow=opening*ease(-age/.45);
      ctx.globalAlpha=glow;
      const font=Math.min(w/17,h*.045);
      ctx.fillStyle='#07030be6';ctx.fillRect(0,h*.73,w,font*2.7);
      text('†   П О С Л Е Д Н И Й   К Р У Г   †',w*.5,h*.73+font*.56,font*.38,gold);
      text(f.name,w*.5,h*.73+font*1.67,font,white);
    }
    ctx.restore();
  }
  function drawLandscape(reality,focus,omen,landscape,load,menu,frame,attackAlpha,obstacles){
    terrain.setOmen(omen?.strength||0);
    const worldAt=floor(reality,focus,w,h,t,landscape,load);
    if(menu)return;
    terrain.reflections(landscape,reality.current,frame.projectiles,t,attackAlpha);
    const blocks=[];
    for(const b of obstacles){
      if(b.corner&&!b.front)continue;
      const p=project(b.x,0,b.z);
      if(!p)continue;
      const pad=p.s*(b.corner?16:b.maze?8:b.kind==='wall'||b.kind==='shrine'?11:6);
      if(p.x< -pad||p.x>w+pad||p.y< -pad||p.y>h+pad+p.s*b.height)continue;
      blocks.push(b);
    }
    blocks.sort((a,b)=>a.z+a.hz-b.z-b.hz);
    if(!blocks[0]?.maze)scenery.scatter(blocks,worldAt);
    scorchedFloor();
    stainsLayer();
    ctx.save();
    if(omen&&!quiet.matches&&omen.left<5){
      const skew=.006*clamp(1-omen.left/5)*(1-ease(-omen.left/(omen.guardian?1.25:.24)))*Math.sin(t*5);
      ctx.transform(1,0,skew,1,-skew*h*.5,0);
    }
    if(blocks[0]?.maze){
      for(const b of blocks){
        const p=project(b.x,0,b.z);
        ctx.globalAlpha=worldAt.integrity?.(p)??1;
        mazeWall(b,worldAt(p.x,p.y));
      }
    }else scenery.draw(blocks,focus,worldAt,t);
    ctx.restore();
    terrain.atmosphere(reality.current,focus,w,h,reality.drift??t,load);
    encounterArt(omen,reality,focus);
    worldAt.effects?.(blocks);
  }
  function draw({vp,focus,frame,menu,reality,omen,finale,camp,embers,ambientTime,actors,obstacles,landscape,seconds,attackAlpha,target,consumables,colors}){
    m=vp;w=canvas.width;h=canvas.height;t=seconds;
    ctx.textAlign='center';ctx.textBaseline='middle';
    const load=frame.enemies.length+frame.projectiles.length+frame.beams.length;
    const ritual=reality.ritual;
    if(!menu&&!omen&&ritual){
      const age=t-ritual.at;
      const duration=ritual.guardian?3.2:blastDuration-blastLead;
      if(age>=0&&age<duration)omen={left:-age,guardian:ritual.guardian,strength:1-ease(age/(ritual.guardian?2.5:.34))};
    }
    if(finale?.arena){
      lastCircle(finale);
      scorchedFloor();stainsLayer();
    }else{
      drawLandscape(reality,focus,omen,landscape,load,menu,frame,attackAlpha,obstacles);
      if(menu){menuScene();post();return;}
      if(finale)eclipse(finale,focus);
    }
    for(const gem of frame.gems){
      const p=project(gem.x,.38+Math.sin(t*6+gem.x)*.12,gem.z);
      if(!p)continue;
      const r=Math.max(3,p.s*.165),rich=gem.color===colors.amber;
      ctx.beginPath();ctx.moveTo(p.x,p.y-r*1.45);ctx.lineTo(p.x+r,p.y);ctx.lineTo(p.x,p.y+r*1.45);ctx.lineTo(p.x-r,p.y);
      ctx.closePath();ctx.fillStyle=rich?blue:'#000';ctx.fill();ctx.strokeStyle=blue;ctx.lineWidth=1.6;ctx.stroke();
    }
    for(const c of frame.consumables){
      const p=project(c.x,.6,c.z);
      if(p)text('['+consumables[c.type].icon+']',p.x,p.y,p.s*.68,gold);
    }
    for(const b of frame.worldTotems){
      const p=project(b.x,0,b.z);
      if(p){ring(p,p.s*1.65,gold,1,4);text('╫',p.x,p.y-p.s,p.s*1.9,gold);text('◇',p.x,p.y-2.2*p.s,p.s,gold);}
    }
    const rich=frame.projectiles.length+frame.beams.length<65;
    for(const z of frame.zones)if(!z.kind?.startsWith('enemy'))zone(z,attackAlpha,rich);
    for(const u of frame.heroUnits){
      const p=project(u.x,.58,u.z);
      if(p)text(u.kind==='turret'?'[↑]':'☠',p.x,p.y,p.s*.8,blue);
    }
    for(const e of frame.enemies)enemy(e,target);
    for(const b of frame.beams)beam(b,b.color===colors.red,attackAlpha,rich);
    shots(frame.projectiles,false,attackAlpha,rich);
    const step=Math.max(1,Math.ceil(frame.particles.length/250));
    for(let i=0;i<frame.particles.length;i+=step){
      const a=frame.particles[i],p=project(a.x,a.y,a.z);
      if(!p)continue;
      ctx.globalAlpha=clamp(a.life/a.max)*.83;
      text('+:./*#'[i%6],p.x,p.y,Math.min(15,8+p.s*a.size),a.color===colors.red?red:a.color===colors.amber?gold:a.color===colors.violet?violet:a.color===colors.cyan?blue:white);
    }
    ctx.globalAlpha=1;
    drawImpacts(impacts);drawImpacts(bossPulses);
    for(const z of frame.zones)if(z.kind?.startsWith('enemy'))zone(z,1);
    if(camp){
      bonfire(camp,ambientTime,1,actors,true);
      const age=ambientTime-camp.since;
      if(age<1.1&&!quiet.matches){
        ctx.save();
        ctx.globalAlpha=.6*(1-age/1.1);
        for(const [x,z] of camp.ash){
          const p=project(x,age*2,z);
          if(!p||!onScreen(p))continue;
          for(let i=0;i<5;i++){
            const angle=i*2.4+x+z;
            text(':+*·.'[i],p.x+Math.sin(angle)*p.s*age,p.y-Math.cos(angle)*p.s*age,p.s*.48,gold);
          }
        }
        ctx.restore();
      }
    }
    else if(embers)bonfire(embers,ambientTime,focus.fade,actors,false);
    for(const actor of actors){
      if(!camp||actor.entity.z>=camp.z)hero(actor,attackAlpha,!!camp,camp?ambientTime:t);
    }
    shots(frame.enemyProjectiles,true,1,false);
    if(finale?.arena)devourerArrival(finale);
    post();
  }
  function rest(){splitUntil=glitchUntil=0;impacts.length=bossPulses.length=0;}
  return {draw,stain,reset,rest,hit,crater,settings:fx,hurt(time){splitUntil=time+.18;}};
}
