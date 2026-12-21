// Environment art is independent of the simulation. The same footprint can
// carry any of the six prints, without moving cover during a reality change.
const RiftScenery=(()=>{
  'use strict';
  const TAU=Math.PI*2;
  const palettes={
    // undergrowth, tips, masonry, light, ground marks, relief alphabet
    temple: ['#185341','#65ad87','#989d97','#9cdbff','/\\|v\'`','%#o0O@8:;+=/\\'],
    blood:  ['#732237','#da5960','#d3ac93','#ff7555','Y|/\\:','()o8@Y|/:%'],
    network:['#0b553c','#40b67a','#679e8e','#73ffbe','101:_','01$#%_{}[:'],
    machine:['#663e24','#c68a41','#c1936d','#ffd175',':=+┐└','[]#/8|=:+-'],
    ocean:  ['#0b515e','#3ea7ac','#7aaeba','#81f9ed','~≈/∿','/\\%oO8::≈'],
    memory: ['#4c505a','#a7aaaf','#c9c3ac','#fff4ba','/\\|,·','@O8%+;:o*']
  };
  const clamp=x=>Math.max(0,Math.min(1,x));

  // Seamless low-frequency fields leave dark clearings between patches.
  // Bake the fine marks once, in the same perspective texture as the sigils.
  function cover(c,n,world,noise){
    const [leaf,tip,stone,light,marks]=palettes[world.id];
    const sea=world.id==='ocean',steel=world.id==='machine',bits=world.id==='network';
    let index=19043;
    const random=()=>noise(++index);
    c.save();
    c.globalAlpha=.48;c.fillStyle=world.base;c.fillRect(0,0,n,n);
    c.textAlign='center';c.textBaseline='middle';c.font='10px monospace';
    for(let i=0;i<30500;i++){
      const x=random()*n,y=random()*n,u=x*TAU/n,v=y*TAU/n;
      const road=Math.abs(Math.sin(u+.67*Math.sin(v)+.23*Math.sin(2*v+1)));
      const patch=Math.sin(2*v+Math.cos(3*u))+Math.cos(3*u-2*v)+.55*Math.cos(5*v+4*u)+.31*Math.sin(11*u-8*v);
      if(road<.23){
        if(!sea&&i%13===0&&patch>-.6){
          const a=Math.round(x/24)*24,b=Math.round(y/15)*15;
          c.globalAlpha=.18;c.strokeStyle=stone;c.lineWidth=1;
          c.beginPath();c.moveTo(a-10,b+4);c.lineTo(a-10,b-5);c.lineTo(a+6,b-5);c.lineTo(a+10,b-1);c.lineTo(a+10,b+4);c.stroke();
          c.globalAlpha=.06;c.fillStyle=stone;c.fill();
        }
        continue;
      }
      if(random()>.49+.37*patch-(road<.36?.32:0))continue;
      const tilt=Math.sin(2*u+3*v)+.52*Math.cos(7*v-4*u),r=random();
      c.globalAlpha=.32+.46*random();
      c.fillStyle=c.strokeStyle=r>.976?light:r>.77?tip:leaf;
      if(r>.976||bits||steel||i%4===0){
        c.fillText(r>.976?'·':marks[Math.floor(random()*marks.length)],x,y);
      }else{
        const len=4+random()*8;
        c.lineWidth=.85+random()*.65;c.beginPath();c.moveTo(x,y);
        if(sea)c.quadraticCurveTo(x+len*.5,y-3,x+len,y+tilt*2);
        else c.lineTo(x+tilt*3+random()*4-2,y-len);
        c.stroke();
      }
    }
    c.restore();
  }

  // Draw at a fixed print resolution. Characters in the relief follow the
  // silhouette; a second, sparser pass picks out chipped edges and seams.
  function relief(bitmap,noise,world,kind,variant){
    const [leaf,tip,stone,light,,letters]=palettes[world.id];
    const dark=world.base,shade=world.shade;
    let key=3400+variant*18271;
    const rand=()=>noise(++key);
    const surface=bitmap(144,144,c=>{
      c.font='bold 10px monospace';
      for(let y=0;y<144;y+=9)for(let x=0;x<144;x+=6){
        c.globalAlpha=.15+.68*rand();c.fillStyle=rand()<.83?stone:world.ink;
        c.fillText(letters[Math.floor(rand()*letters.length)],x,y+8);
      }
    });
    return bitmap(180,240,c=>{
      const print=c.createPattern(surface,'repeat');
      c.lineJoin='round';c.lineCap='round';
      function path(data,fill=null,color=stone,width=1.6){
        const p=new Path2D(data);
        if(fill){c.fillStyle=fill;c.fill(p);}
        if(color){c.strokeStyle=color;c.lineWidth=width;c.stroke(p);}
      }
      function slab(d,base=dark){
        path(d,base,null);path(d,print,stone,1.3);
      }
      function line(d,color=stone,width=1.4){path(d,null,color,width);}
      function ring(x,y,r,color=stone,width=2){
        c.beginPath();c.arc(x,y,r,0,TAU);c.strokeStyle=color;c.lineWidth=width;c.stroke();
      }
      function glow(x,y,r){
        const g=c.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,light+'bb');g.addColorStop(.24,light+'51');g.addColorStop(1,light+'00');
        c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
        c.fillStyle=light;c.fillRect(x-2,y-2,4,4);
      }
      function mirror(draw){
        for(const side of [-1,1]){c.save();c.translate(90,0);c.scale(side,1);draw(side);c.restore();}
      }
      function plinth(y=199){
        slab('M33 '+y+' H147 L162 220 L91 230 L18 220Z');
        line('M24 214 L90 221 L155 214',dark,4);
      }
      function column(){
        plinth();
        slab('M53 198 L59 42 L71 32 L82 46 L95 22 L109 35 L121 27 L128 198Z');
        for(let x=65;x<127;x+=13)line('M'+x+' 54v130',dark,4);
        slab('M44 61 H137 V74 H44Z M44 184 H137 V197 H44Z');
        line('M96 78 l-15 33 11 14 -21 19',dark,5);
        glow(90,120,18);
      }
      function cypress(){
        path('M76 226 L87 69 H95 L108 226Z',dark,stone,2);
        path('M90 8 Q42 95 33 175 L52 165 L34 196 Q90 217 145 196 L132 173 L153 180 Q141 86 90 8Z',dark,null);
        c.font='12px monospace';
        for(let k=0;k<1100;k++){
          const v=rand(),off=rand()*2-1;
          const x=90+off*(6+55*Math.sin(v*1.94))+Math.sin(v*7+variant)*6;
          const y=14+v*180+Math.abs(off)*v*16;
          c.globalAlpha=.3+rand()*.65;
          c.fillStyle=rand()<.27-off*.21?tip:rand()<.76?leaf:dark;
          c.fillText('/\\|vi:;'[Math.floor(rand()*7)],x,y);
        }
        c.globalAlpha=1;
      }
      function grave(){
        plinth();
        if(variant===1)slab('M69 199 V100 H24 V61 H69 V14 H111 V61 H156 V100 H111 V199Z');
        else{
          slab('M37 200 V80 Q37 44 90 16 Q143 45 143 80 V200Z');
          line('M51 185 V81 Q51 54 90 33 Q129 54 129 81 V185 M90 63v74 M68 88h44',dark,8);
          line('M90 63v74 M68 88h44 M66 156h48 M73 166h34');
        }
        line('M34 206 Q19 150 56 143 L45 163 L64 156 M133 208 L142 135 L117 116',leaf,6);
      }
      function arch(){
        slab('M13 221 L21 100 L32 94 L30 71 L43 62 Q51 42 90 12 Q141 54 153 94 L168 221 H125 V110 Q119 81 90 62 Q60 81 55 110 V221Z');
        line('M37 214 V103 Q41 66 90 38 Q136 68 142 102 V219',dark,6);
        for(let i=0;i<5;i++)line('M16 '+(117+21*i)+'h37 M127 '+(117+21*i)+'h32',shade,3);
        path('M90 92 L101 125 90 158 79 125Z',shade,light);
        glow(90,125,32);plinth(204);
      }
      function ruin(){
        slab('M9 220 V111 H26 V73 H50 V32 H81 V80 H114 V125 H144 V159 H171 V220Z');
        for(let i=0;i<5;i++){
          const y=192-i*36,x=10+Math.max(0,i-2)*18;
          line('M'+x+' '+y+'H'+(160-i*23)+' M'+(x+26)+' '+y+'v27',dark,5);
        }
        line('M29 77 L56 117 L47 150 L71 185 M108 115l-10 38',leaf,5);
      }
      function branches(coral){
        function grow(x,y,angle,length,width,depth){
          const u=x+Math.sin(angle)*length,v=y-Math.cos(angle)*length;
          const d='M'+x+' '+y+' Q'+(x+Math.sin(angle)*length*.3)+' '+(y-length*.6)+' '+u+' '+v;
          line(d,dark,width+4);line(d,coral?leaf:shade,width);line(d,print,width*.8);
          if(depth===0){if(rand()<.38)glow(u,v,8);return;}
          for(const sign of [-1,1])grow(u,v,angle*.55+sign*(.24+rand()*.82),length*(.6+rand()*.22),width*.65,depth-1);
        }
        grow(90,213,0,coral?52:67,30,4);
        for(const s of [-1,1])grow(90,213,s*.82,40,23,3);
        mirror(()=>line('M0 191 Q20 213 68 221 M0 190 Q18 211 26 229',tip,4));
      }
      function ribs(){
        line('M90 204 Q77 104 90 40',leaf,27);
        for(let i=0;i<13;i++)line('M82 '+(39+i*13)+'h17',stone,7);
        mirror(()=>{
          for(let i=0;i<6;i++){
            const y=51+i*25,r=64-2*(i-2)**2;
            slab('M0 '+y+' q'+(r+20)+' -42 '+r+' 12 q-3 15 -24 22 q33 -47 '+(23-r)+' -20Z');
          }
        });
        path('M90 178 Q45 132 66 109 Q77 100 90 118 Q119 92 121 132Z',leaf,tip,4);glow(88,133,34);
      }
      function skull(){
        mirror(()=>slab('M24 96 Q86 78 71 8 Q57 58 16 53Z'));
        slab('M36 85 Q90 32 144 85 L137 157 L115 168 L106 217 H74 L65 168 L43 154Z');
        mirror(()=>{path('M10 133 Q31 98 43 118 Q34 153 10 133Z',dark,leaf,4);glow(26,128,15);});
        line('M90 151v55 M73 187h33',leaf,5);
      }
      function cables(){
        for(let i=0;i<7;i++){
          const x=27+rand()*120;
          line('M'+x+' '+(135+rand()*56)+' Q'+(x-22)+' 221 '+(x+8)+' 221 T'+(x+rand()*42-21)+' 230',i%3?leaf:tip,2);
        }
      }
      function rack(){
        slab('M31 218 V34 L56 18 H148 V203 L123 218Z');
        path('M31 34 H124 V218 H31Z',dark,stone);
        line('M124 34l24 -16');
        for(let i=0;i<10;i++){
          const y=43+i*17;
          path('M39 '+y+'h76v12H39Z',print,leaf);
          c.fillStyle=dark;c.fillRect(47,y+2,43,8);
          if(rand()<.64)glow(107,y+6,10);
        }
        cables();
      }
      function terminal(){
        slab('M68 158 H112 L127 207 H49Z M27 200 H153 L166 218 H14Z');
        slab('M15 39 L32 26 H164 V156 L148 175 H15Z');
        path('M29 56 Q84 48 135 56 V149 Q76 156 29 149Z',dark,tip,3);
        c.font='bold 12px monospace';c.fillStyle=tip;
        for(let j=0;j<6;j++)c.fillText(['> LOST_','ERR 0xFF','10/00/01','// NULL','0x0F..','_'][(j+variant)%6],38,72+j*13);
        for(let j=0;j<21;j++)line('M32 '+(61+j*4)+'H132',leaf,.8);
        glow(142,162,9);cables();
      }
      function pipes(){
        for(let j=0;j<3;j++){
          const x=33+j*49,y=40+rand()*65;
          const d='M'+x+' 210V'+y+'q0 -17 17 -17h14';
          line(d,dark,43);line(d,print,36);line(d,shade,16);line(d,stone,2);
          for(let i=0;i<2;i++)slab('M'+(x-21)+' '+(129+i*55)+'h42v12h-42Z');
          glow(x+31,y-17,13);
        }
      }
      function gear(){
        c.save();c.translate(90,131);c.rotate(variant*.29);
        for(let i=0;i<12;i++){
          c.rotate(TAU/12);
          slab('M-9 -55 V-81 H9 V-55Z');
          if(i%2===0)line('M0 -62V0',stone,9);
        }
        for(const color of [dark,print])ring(0,0,53,color,22);
        ring(0,0,42);ring(0,0,65);ring(0,0,19,shade,14);glow(0,0,21);c.restore();
      }
      function piston(){
        plinth();slab('M58 31H122V195H58Z');
        line('M79 32V172',stone,6);
        for(const y of [26,107,156]){
          slab('M34 '+y+'h112v28H34Z');
          for(let x=45;x<140;x+=24)ring(x,y+14,4,light);
        }
        line('M33 53 Q6 66 32 155 M144 53 Q170 97 144 155',leaf,8);
      }
      function wreck(){
        line('M92 205L65 14 M26 76L146 44',stone,6);
        path('M74 67 L141 49 Q134 96 162 122 L144 118 L150 133 L115 122 L125 138 L89 141Z',print,stone);
        line('M66 24L13 170 M69 29L160 162',stone);
        slab('M10 156 Q91 189 169 143 L145 206 Q97 235 39 212Z');
        line('M25 181 Q91 213 153 169',dark,5);
        for(let i=0;i<5;i++)glow(44+i*22,193+12*Math.sin(i),8);
      }
      function angel(){
        mirror(()=>{
          for(let i=0;i<9;i++){
            const y=26+i*15,x=85-i*4;
            slab('M6 156 Q16 '+(y+70)+' '+x+' '+y+' Q'+(x-1)+' '+(y+48)+' 8 179Z');
          }
        });
        slab('M47 217 Q76 170 63 118 L83 94 H99 L118 124 Q100 149 137 217Z');
        line('M80 120 L75 205 M94 144 L103 202 M60 128L95 148L115 119',dark,4);
        path('M72 80 Q90 33 108 80 L101 98 L79 98Z',print,stone);
        ring(90,70,30,light);glow(90,40,23);plinth(210);
      }
      function shards(){
        for(let i=0;i<7;i++){
          c.save();c.translate(27+rand()*122,65+rand()*111);c.rotate(rand()-.5);
          slab('M0 -51 L14 -9 L4 42 L-16 24Z');line('M0 -51 L-2 -3 L4 42',light);c.restore();
        }
        ring(90,115,74,stone,1);glow(90,114,42);plinth();
      }

      if(variant===2){c.translate(180,0);c.scale(-1,1);}
      const art={
        temple:{tree:cypress,stone:grave,pillar:column,wall:ruin,shrine:arch},
        blood:{tree:()=>branches(false),stone:skull,pillar:ribs,wall:ribs,shrine:skull},
        network:{tree:rack,stone:terminal,pillar:rack,wall:terminal,shrine:terminal},
        machine:{tree:piston,stone:gear,pillar:pipes,wall:pipes,shrine:gear},
        ocean:{tree:()=>branches(true),stone:()=>branches(true),pillar:column,wall:wreck,shrine:wreck},
        memory:{tree:shards,stone:grave,pillar:column,wall:ruin,shrine:angel}
      };
      art[world.id][kind]();
      // Asymmetric creepers, ash and broken traces at the foot of the print.
      c.font='bold 10px monospace';
      for(let i=0;i<100;i++){
        c.fillStyle=rand()<.22?tip:leaf;
        const x=rand()*164;
        c.fillText(letters[Math.floor(rand()*letters.length)],x+6,232-rand()*(12+Math.abs(x-82)*.36));
      }
    });
  }
  // Low-contrast debris radiates out from each solid base. Kept below the
  // blood layer so a fresh trail remains legible across different terrain.
  function debris(bitmap,noise,world,variant){
    const [leaf,tip,stone,light]=palettes[world.id];
    let index=1935+variant*450;
    const random=()=>noise(++index);
    return bitmap(384,384,c=>{
      c.translate(192,192);
      const haze=c.createRadialGradient(0,0,20,0,0,185);
      haze.addColorStop(0,'#000000dd');haze.addColorStop(.61,world.base+'99');haze.addColorStop(1,world.base+'00');
      c.fillStyle=haze;c.fillRect(-192,-192,384,384);
      c.font='11px monospace';
      for(let i=0;i<20;i++){
        c.save();c.rotate(random()*TAU);
        const length=70+random()*107;
        c.strokeStyle=leaf;c.lineWidth=1+random()*2;
        c.globalAlpha=.74;c.beginPath();c.moveTo(20,0);
        switch(world.id){
          case 'network':
            c.bezierCurveTo(95,0,45,56,length,17);
            c.fillStyle=tip;c.fillText('[]',length,17);
            break;
          case 'machine':
            c.lineTo(72,0);c.lineTo(95,-23);c.lineTo(length,-23);
            c.moveTo(length+5,-23);c.arc(length,-23,5,0,TAU);
            break;
          case 'ocean':
            c.moveTo(length,0);c.arc(0,0,length,0,.28+random()*.72);
            c.fillStyle=light;c.fillText('·°',length-8,5);
            break;
          case 'blood':
            c.quadraticCurveTo(80,29,length,0);
            c.moveTo(80,13);c.quadraticCurveTo(110,25,length,45);
            c.moveTo(100,10);c.lineTo(length,-22);
            break;
          case 'memory':
            c.translate(length,0);c.rotate(random()*TAU);
            c.beginPath();c.moveTo(-18,0);c.quadraticCurveTo(-5,-11,15,0);c.quadraticCurveTo(5,8,-14,0);
            c.moveTo(-22,1);c.lineTo(12,0);
            break;
          default:
            c.quadraticCurveTo(65,-30,length,16);
            for(let k=0;k<11;k++){
              const x=random()*length;
              c.fillStyle=k%3?leaf:tip;
              c.fillText('v/',x,-22+random()*33);
            }
        }
        c.stroke();c.restore();
      }
      for(let i=0;i<65;i++){
        const a=random()*TAU,r=45+random()*106;
        c.globalAlpha=.28+random()*.38;c.fillStyle=i%4?stone:tip;
        c.fillText('.:·+~'[i%5],Math.cos(a)*r,Math.sin(a)*r);
      }
    });
  }

  function create(ctx,bitmap,noise,project){
    const sprites=new Map(),tufts=new Map(),traces=new Map();
    const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
    function foliage(world){
      if(!tufts.has(world.id)){
        const [leaf,tip,,light,marks]=palettes[world.id];
        const stamps=Array.from({length:5},(_,k)=>bitmap(66,42,c=>{
          c.font='bold 11px monospace';
          for(let j=0;j<39;j++){
            const x=noise(j+190)*48,y=noise(j+489)*16;
            c.fillStyle=j%5?leaf:tip;
            c.fillText(marks[j%marks.length],x+6+(k-2)*(1-y/20)*3,12+y+x*.16);
          }
          c.fillStyle=light;c.fillText('·',21+k,11);
        }));
        tufts.set(world.id,stamps);
      }
      return tufts.get(world.id);
    }
    function meadow(world,focus,w,h,t,detailed){
      const time=reduce.matches?0:t,tuft=foliage(world);
      const gap=detailed?1.26:2.08,span=Math.ceil(35*w/h/gap);
      const ox=Math.floor(focus.x/gap),oz=Math.floor(focus.z/gap);
      const light=palettes[world.id][3];
      ctx.save();
      for(let j=oz-Math.ceil(30/gap);j<=oz+Math.ceil(15/gap);j++){
        for(let i=ox-span;i<=ox+span;i++){
          const key=Math.imul(i,73856093)^Math.imul(j,19349663),n=noise(key);
          if(n>.58)continue;
          const x=(i+noise(key+1))*gap,z=(j+noise(key+2))*gap,p=project(x,0,z);
          if(!p||p.x< -70||p.y< -20||p.x>w+70||p.y>h+60)continue;
          const d=Math.hypot(x-focus.x,z-focus.z),wave=time*1.6+x*.84+Math.sin(z*.85)+n;
          const push=reduce.matches?0:clamp(1-d/1.94);
          const wind=Math.sin(wave)*.85+Math.sign(x-focus.x)*push;
          const frame=Math.round(clamp(.5+.5*wind)*4),size=p.s*(1.55+n);
          const height=size*(.63-.37*push);
          ctx.globalAlpha=.47+.4*clamp(1-d/6);
          ctx.drawImage(tuft[frame],p.x-size*.5+push*wind*p.s*.35,p.y-height*.85,size,height);
          if(detailed&&n<.075){
            ctx.globalAlpha=.41+.32*Math.sin(wave*1.7);
            ctx.fillStyle=light;
            const y=p.y-p.s*(.55+.45*Math.sin(wave));
            ctx.fillRect(p.x+Math.cos(wave)*p.s*.24,y,2,2);
          }
        }
      }
      ctx.restore();
    }

    function scatter(blocks,worldAt){
      for(const b of blocks){
        const p=project(b.x,0,b.z);
        const world=worldAt(p.x,p.y),key=world.id+b.variant;
        if(!traces.has(key))traces.set(key,debris(bitmap,noise,world,b.variant));
        const size=p.s*(8+b.hx*4);
        ctx.drawImage(traces.get(key),p.x-size*.5,p.y-size*.38,size,size*.76);
      }
    }

    function draw(blocks,focus,worldAt){
      const hero=project(focus.x,0,focus.z);
      ctx.save();
      for(const b of blocks){
        const p=project(b.x,0,b.z),right=project(b.x+b.hx,0,b.z);
        const front=project(b.x,0,b.z+b.hz),back=project(b.x,0,b.z-b.hz);
        if(!p||!right||!front||!back)continue;
        const world=worldAt(p.x,p.y),[leaf,tip,stone]=palettes[world.id];
        const key=world.id+':'+b.kind+':'+b.variant;
        if(!sprites.has(key))sprites.set(key,relief(bitmap,noise,world,b.kind,b.variant));
        const rx=right.x-p.x,ry=(front.y-back.y)*.5;
        const width=rx*(b.kind==='tree'?2.98:2.35),height=p.s*b.height+ry*1.5;
        const base=p.y+ry*.75;
        ctx.globalAlpha=.64;ctx.fillStyle='#010207';
        ctx.beginPath();ctx.ellipse(p.x+rx*.31,p.y,rx*1.62,ry*1.16,-.16,0,TAU);ctx.fill();
        // Keep the solid footprint visible even when the crown fades.
        ctx.globalAlpha=.87;ctx.fillStyle=world.base;ctx.strokeStyle=stone+'98';
        ctx.lineWidth=1.1;ctx.beginPath();
        for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
          const q=project(b.x+b.hx*i,0,b.z+b.hz*j);
          if(q)ctx.lineTo(q.x,q.y);
        }
        ctx.closePath();ctx.fill();ctx.setLineDash([5,3,1,3]);ctx.stroke();ctx.setLineDash([]);
        const seed=Math.floor(b.seed*1e5);
        for(let j=0;j<44;j++){
          const a=noise(seed+j)*TAU,r=1.06+noise(seed+89+j)*.85;
          const x=p.x+Math.sin(a)*rx*r,y=p.y+Math.cos(a)*ry*r;
          ctx.fillStyle=j%7===0?stone:j%3?leaf:tip;
          ctx.fillRect(x,y,1+rx*noise(seed-j)*.12,1+ry*noise(seed+76+j)*.15);
        }
        const fade=hero?clamp((width*.5+hero.s-Math.abs(p.x-hero.x))/hero.s)
          *clamp((hero.y-base+height)/hero.s)*clamp((base-hero.y+hero.s*2)/hero.s):0;
        ctx.globalAlpha=.95-.68*fade;
        ctx.drawImage(sprites.get(key),p.x-width*.5,base-height,width,height);
      }
      ctx.restore();
    }
    return {draw,meadow,scatter};
  }
  return {create,cover};
})();
