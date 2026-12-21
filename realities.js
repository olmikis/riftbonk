// Six prints on the same ground plane. This module never reads the game RNG or map.
const RiftRealities = (() => {
  'use strict';
  const TAU = 2*Math.PI, N = 960, period = 25;
  const themes = [
    {id:'temple', name:'NULL TEMPLE', label:'Храм нуля', sigil:'◇', accent:'#d4cdff',
      base:'#080812', shade:'#39335b', ink:'#aea4df', alphabet:' . ╱ ╲ : + ⋄ ⟐'},
    {id:'blood', name:'BLOOD DATABASE', label:'Архив крови', sigil:'Ψ', accent:'#ff8298',
      base:'#100509', shade:'#631028', ink:'#df526f', alphabet:' : . | / Y : + 1'},
    {id:'woods', name:'THE HOLLOW WOODS', label:'Проклятый лес', sigil:'♆', accent:'#d2f495',
      base:'#050e0c', shade:'#153d2f', ink:'#78b58a', alphabet:' . / ψ † ╱ ∴ ♧ ∙|'},
    {id:'ash', name:'KINGDOM OF ASH', label:'Королевство пепла', sigil:'♛', accent:'#ffb358',
      base:'#100a0b', shade:'#502520', ink:'#d18753', alphabet:' . ⸸ / × † ~ : +'},
    {id:'ocean', name:'VOID OCEAN', label:'Океан пустоты', sigil:'≈', accent:'#62e4ff',
      base:'#020d19', shade:'#0c426e', ink:'#52bddd', alphabet:' . ~ ≈ . ∿ . - ~'},
    {id:'memory', name:"GOD'S MEMORY", label:'Память бога', sigil:'✧', accent:'#fff7de',
      base:'#141519', shade:'#636573', ink:'#ede9d8', alphabet:' .  +   ·   ✧  . '}
  ];

  // Each repeat is drawn once, then sampled in perspective as the camera moves.
  function makePrint(world,bitmap,noise){
    return bitmap(N,N,c=>{
      const {ink,base,shade,alphabet}=world;
      const seed=themes.indexOf(world)*4007;
      const hash=i=>noise(seed+i);
      c.fillStyle=base;c.fillRect(0,0,N,N);
      c.textAlign='center';c.textBaseline='middle';
      function glyph(str,x,y,size=14,a=.5,color=ink){
        c.font='bold '+size+'px Consolas,monospace';c.globalAlpha=a;
        c.fillStyle=color;c.fillText(str,x,y);
      }
      function stroke(a,width=1,color=ink){
        c.globalAlpha=a;c.strokeStyle=color;c.lineWidth=width;c.stroke();
      }
      function path(points,a,width=1,color=ink){
        c.beginPath();for(const [x,y] of points)c.lineTo(x,y);stroke(a,width,color);
      }
      function circle(x,y,r,a,width=1,color=ink){
        c.beginPath();c.arc(x,y,r,0,TAU);stroke(a,width,color);
      }
      function pool(x,y,r,color,alpha){
        const fog=c.createRadialGradient(x,y,0,x,y,r);
        fog.addColorStop(0,color);fog.addColorStop(1,color+'00');
        c.globalAlpha=alpha;c.fillStyle=fog;c.fillRect(x-r,y-r,r*2,r*2);
      }
      function polar(r,a){return [Math.cos(a)*r,Math.sin(a)*r];}
      function at(x,y,paint){
        c.save();c.translate(x,y);paint();c.restore();
      }
      for(let y=8;y<N;y+=16)for(let x=8;x<N;x+=16){
        const n=hash(x+y*N);
        glyph(alphabet[Math.floor(n*alphabet.length)],x,y,13,.043+hash(x*N+y)*.108);
      }
      if(world.id==='temple'){
        // Inlaid stone tablets, nested seals and rings of carved runes.
        for(let i=0;i<N;i+=120){
          path([[i,0],[i,N]],.12);path([[0,i],[N,i]],.12);
          for(let j=0;j<N;j+=120)glyph('+',i,j,18,.33);
        }
        for(const [x,y,r] of [[480,480,300],[156,156,116],[804,804,116],[804,156,70],[156,804,70]]){
          at(x,y,()=>{
            pool(0,0,r*1.3,shade,.46);
            for(const k of [.29,.64,.83,.97,1])circle(0,0,r*k,.25,k===1?2:1);
            for(let k=0;k<8;k++){
              c.rotate(TAU/8);
              path([[0,-r*.97],[r*.17,-r*.47],[0,-r*.28],[-r*.17,-r*.47],[0,-r*.97]],.32);
              path([[-r*.59,-r*.59],[r*.59,-r*.59]],.14);
              glyph('╫ΛⅢ◇⊥╬Δ∴'[k],0,-r*.73,r*.1,.47);
            }
            glyph('◈',0,0,r*.35,.48);
          });
        }
      }else if(world.id==='blood'){
        // Splitting vascular strands, cross-sections and specimen markers.
        function vein(x,y,angle,len,width,id){
          if(width<.8)return;
          let px=x,py=y;
          const points=[[px,py]];
          for(let k=0;k<10;k++){
            angle+=(hash(id+k)-.5)*.8;
            px+=Math.cos(angle)*len/10;py+=Math.sin(angle)*len/10;
            points.push([px,py]);
            if(k===3||k===7)vein(px,py,angle+(k===3?1:-1)*.85,len*.54,width*.53,id*13+k);
          }
          path(points,.38,width+3,shade);path(points,.28,width*.42,ink);
          glyph('Y',px,py,11,.3);
        }
        for(const [x,y,r] of [[290,300,116],[738,689,86],[164,794,52],[831,151,38]]){
          pool(x,y,r*2.2,shade,.68);
          for(let i=0;i<9;i++)vein(x,y,i*TAU/9,r*2,6,x+i);
          for(let i=0;i<6;i++){
            const pts=[];
            for(let j=0;j<=72;j++){
              const a=j*TAU/72,s=r*(.35+i*.12)*(1+.09*Math.sin(5*a+i*.3)+.05*Math.sin(8*a));
              pts.push([x+s*Math.cos(a),y+s*Math.sin(a)*.8]);
            }
            path(pts,.22,1.4);
          }
          glyph('[ RNA / '+x+' ]',x,y+r*1.2,12,.42);
        }
      }else if(world.id==='woods'){
        // Ghost pools, growth rings and syllables cut into the roots.
        for(const [x,y,r] of [[223,338,178],[686,641,230],[765,173,108],[124,815,93]]){
          at(x,y,()=>{
            pool(0,0,r*1.3,shade,.73);
            for(let j=0;j<12;j++){
              const pts=[];
              for(let k=0;k<=80;k++){
                const a=k*TAU/80,d=r*(.15+j*.072)*(1+.1*Math.cos(5*a)+.07*Math.sin(3*a+j*.1));
                pts.push([Math.cos(a)*d,Math.sin(a)*d*.79]);
              }
              path(pts,.2,1.5);
            }
            for(let j=0;j<7;j++){
              c.rotate(TAU/7);
              path([[0,0],[8,r*.47],[-9,r*.72],[4,r*.89]],.35,2);
              glyph('†ψ∴♆∆†♧'[j],0,r*.6,21,.6);
            }
            pool(0,0,30,world.accent,.33);
          });
        }
      }else if(world.id==='ash'){
        // Glowing fissures fork through charred paving.
        function fissure(x,y,a,n,seed){
          for(let i=0;i<n;i++){
            a+=(hash(seed+i)-.5)*1.6;
            const nx=x+Math.cos(a)*24,ny=y+Math.sin(a)*24;
            path([[x,y],[nx,ny]],.58,8,shade);
            path([[x,y],[nx,ny]],.28+hash(seed+i*8)*.45,1.8,ink);
            if(n>9&&i%5===2)fissure(nx,ny,a+1.2,7,seed+i+620);
            if(i%3===0)pool(x,y,28,ink,.24);
            x=nx;y=ny;
          }
        }
        for(let i=0;i<14;i++)fissure(480,480,i*TAU/14,16,866*i);
        for(const r of [63,82,155,160])circle(480,480,r,.38,2);
        glyph('♛',480,480,80,.62);
      }else if(world.id==='ocean'){
        // Periodic wave fronts with a deep whirlpool.
        for(let i=0;i<48;i++){
          const pts=[];
          for(let x=0;x<=N;x+=6){
            const u=x*TAU/N,v=i*TAU/48;
            pts.push([x,i*20+24*Math.sin(u*2+v)+14*Math.cos(u*3-v*2)+6*Math.sin(u*7+v*3)]);
          }
          for(const dy of [-N,0,N])at(0,dy,()=>path(pts,i%4?.145:.32,i%4?1:2));
        }
        for(const [x,y,r] of [[321,409,262],[757,724,128]]){
          pool(x,y,r,base,1);
          at(x,y,()=>{
            for(let j=0;j<6;j++){
              const pts=[];
              for(let i=0;i<170;i++)pts.push(polar(r*(.08+i/185),i*.049+j*TAU/6));
              path(pts,.32,1.5);
            }
            pool(0,0,r*.5,base,1);glyph('∅',0,0,32,.37);
          });
        }
      }else{
        // Pale eclipse, broken fan of feathers and star charts.
        pool(480,458,433,shade,.45);
        for(let i=0;i<112;i++){
          const x=hash(i+98)*N,y=hash(i+210)*N;
          glyph(i%5?'·':'✦',x,y,i%5?14:25,.24+hash(i)*.24);
          if(i%5===0)path([[x,y],[x+36,y-43],[x+84,y-51]],.18);
        }
        at(480,458,()=>{
          for(let i=0;i<80;i++){
            const a=i*TAU/80;
            path([polar(147,a),polar(i%10?159+hash(i)*54:389,a)],i%10?.26:.42);
          }
          for(const side of [-1,1])for(let i=0;i<14;i++){
            const v=i/13;
            const points=[[side*(74+v*72),72+v*90],[side*(367-v*64),-215+v*444],[side*(328-v*100),-130+v*397]];
            c.beginPath();for(const [x,y] of points)c.lineTo(x,y);
            c.closePath();c.globalAlpha=.12;c.fillStyle=ink;c.fill();stroke(.22);
          }
          c.beginPath();c.arc(0,0,110,0,TAU);c.globalAlpha=1;c.fillStyle='#020203';c.fill();
          circle(0,0,111,.54,3);circle(0,0,133,.23);
          glyph('✧',0,0,70,.46);
        });
      }
      RiftScenery.cover(c,N,world,noise);
    });
  }

  // Batch all branches into a few strokes. Soft coloured edges surround a
  // narrow hot core without a full-frame blur or a screen-wide flash.
  function lightning(ctx,arcs,forks,sparks,ink,accent,power,scale){
    if(power<=0)return;
    ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
    function stroke(path,color,width,alpha){
      ctx.globalAlpha=Math.min(1,power*alpha);
      ctx.lineWidth=Math.max(.65,width*scale);ctx.strokeStyle=color;ctx.stroke(path);
    }
    stroke(arcs,'#05030a',6,.87);
    stroke(forks,'#05030a',3,.76);
    ctx.globalCompositeOperation='lighter';
    stroke(arcs,accent,22,.11);
    stroke(arcs,ink,10,.22);
    stroke(forks,accent,5,.23);
    stroke(forks,ink,1.3,.74);
    stroke(arcs,ink,3.8,.61);
    stroke(arcs,'#fffae9',1.45,.88);
    stroke(sparks,ink,11,.48);
    stroke(sparks,'#fffef9',3.3,1);
    ctx.restore();
  }

  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
  // The last glyphs settle after the terrain wave. Reward screens use
  // the same game-time boundary as the renderer, including reduced motion.
  function transitionActive(reality,time){
    return !!reality?.previous&&!reduce.matches&&time-reality.changedAt<2.55;
  }
  function createFloor(ctx,bitmap,noise,project,text,scenery,terrain){
    const tiles=new Map();
    function plate(ctx,world,focus,w,h,load){
      if(!tiles.has(world.id))tiles.set(world.id,ctx.createPattern(makePrint(world,bitmap,noise),'repeat'));
      ctx.save();
      ctx.fillStyle=world.base;ctx.fillRect(0,0,w,h);
      const ox=Math.floor(focus.x/period)*period,oz=Math.floor(focus.z/period)*period;
      // Thin strips keep diagonal engraving continuous near the screen edges.
      const dz=(load>150||h<750) ? .22 : .155;
      ctx.fillStyle=tiles.get(world.id);
      // A shared integer boundary between strips prevents seams at low render scales.
      for(let z=focus.z-40;z<focus.z+16;z+=dz){
        const p=project(ox,0,z),q=project(ox,0,z+dz);
        if(!p||!q||q.y<0||p.y>=h)continue;
        const top=Math.round(p.y),bottom=Math.round(q.y);
        if(top===bottom)continue;
        const mid=project(ox,0,z+dz*.5),right=project(ox+period,0,z+dz*.5);
        const sx=(right.x-mid.x)/N, sy=(q.y-p.y)*period/(N*dz);
        if(sx<=0||sy<=0)continue;
        const ty=p.y-(z-oz)*N/period*sy;
        ctx.setTransform(sx,0,0,sy,mid.x,ty);
        ctx.fillRect(-mid.x/sx,(top-ty)/sy,w/sx,(bottom-top)/sy);
      }
      ctx.restore();
    }
    // Cache one viewport only after the camera stops. Comparing two projected
    // ground points also invalidates the copy on shake, scale and aspect changes.
    let previousView='',frozenView='',buffer;
    function paint(world,focus,w,h,t,landscape,load,transition,drift){
      const a=project(focus.x,0,focus.z),b=project(focus.x+1,0,focus.z+1);
      const view=[world.id,w,h,focus.x,focus.z,a.x,a.y,a.s,b.x,b.y,b.s].join('/');
      if(!transition&&view===previousView&&w*h<=4200000){
        if(!buffer||buffer.width!==w||buffer.height!==h){
          buffer=bitmap(w,h,()=>{});frozenView='';
        }
        if(frozenView!==view){
          plate(buffer.getContext('2d'),world,focus,w,h,load);
          frozenView=view;
        }
        ctx.drawImage(buffer,0,0);
      }else plate(ctx,world,focus,w,h,load);
      previousView=transition?'':view;
      scenery.meadow(world,focus,w,h,drift,load);
      // Symbols move on the ground, behind stains, units and danger markers.
      const clock=reduce.matches?0:drift;
      const spacing=3.8,span=Math.ceil(22*w/h/spacing)+2;
      const ix=Math.floor(focus.x/spacing),iz=Math.floor(focus.z/spacing);
      ctx.save();
      for(let j=iz-10;j<=iz+5;j++)for(let i=ix-span;i<=ix+span;i++){
        const key=Math.imul(i,131071)^Math.imul(j,1031);
        const n=noise(key),phase=clock*.85+n*TAU;
        if(noise(key+508)>(load>150 ? .27 : .67))continue;
        let x=(i+noise(key+294))*spacing,z=(j+n)*spacing,s=world.sigil;
        switch(world.id){
          case 'woods':x+=Math.cos(phase)*.26;s=n>.65?'†':'∴';break;
          case 'ocean':x+=Math.cos(phase)*.72;z+=Math.sin(phase)*.43;s=n>.6?'∿∿':'~';break;
          case 'blood':s=n>.75?'Y':'·';z+=Math.cos(phase)*.09;break;
          case 'memory':s=n>.5?'+':'✧';break;
          case 'ash':s=n>.6?'†':'˙';break;
          default:s=n>.5?'◇':'╫';
        }
        const p=project(x,0,z);
        if(!p||p.x<0||p.y<0||p.x>w||p.y>h)continue;
        ctx.globalAlpha=.16+.08*Math.sin(phase);
        text(s,p.x,p.y,Math.min(16,p.s*.56),world.accent);
      }
      ctx.restore();
      if(landscape)terrain.ground(landscape,world,focus,w,h,t);
    }
    // The mask and the scenery lookup share one uneven wavefront. It starts
    // at the last fallen enemy, including when that point is off screen.
    return function drawFloor(reality,focus,w,h,t,landscape,load){
      const world=reality.current,old=reality.previous;
      const elapsed=t-reality.changedAt,drift=reality.drift??t;
      if(!transitionActive(reality,t)){
        paint(world,focus,w,h,t,landscape,load,false,drift);return ()=>world;
      }
      const center=project(focus.x,0,focus.z);
      const source=reality.origin||focus;
      const origin=project(source.x,0,source.z)||center;
      const squash=.76;
      const far=Math.hypot(Math.max(origin.x,w-origin.x),Math.max(origin.y,h-origin.y)/squash);
      const limit=n=>Math.max(0,Math.min(1,n));
      const progress=limit((elapsed-.24)/1.91);
      const radius=far*1.14*progress;
      const edge=a=>radius*(1+.035*Math.sin(a*7)+.018*Math.cos(a*17)+.012*Math.sin(a*43));
      function distance(x,y){
        const dx=x-origin.x,dy=(y-origin.y)/squash;
        return Math.hypot(dx,dy)-edge(Math.atan2(dy,dx));
      }
      function wave(){
        ctx.beginPath();
        for(let j=0;j<=192;j++){
          const a=j*TAU/192,r=edge(a);
          ctx.lineTo(origin.x+r*Math.cos(a),origin.y+r*squash*Math.sin(a));
        }
        ctx.closePath();
      }
      if(progress<1)paint(old,focus,w,h,t,landscape,load,true,drift);
      if(progress>0){
        ctx.save();
        if(progress<1){wave();ctx.clip();}
        paint(world,focus,w,h,t,landscape,load,true,drift);ctx.restore();
      }
      const lookup=(x,y)=>distance(x,y)<=0?world:old;
      lookup.integrity=p=>.1+.9*limit(Math.abs(distance(p.x,p.y))/(h*.125));
      lookup.effects=blocks=>{
        ctx.save();
        // A fast shock front precedes the slower change of terrain.
        const pulse=limit(elapsed/.78);
        if(pulse<1){
          const r=far*pulse;
          ctx.beginPath();ctx.ellipse(origin.x,origin.y,r,r*squash,0,0,TAU);
          ctx.strokeStyle=old.accent;ctx.lineWidth=h*.065;ctx.globalAlpha=.16*(1-pulse);ctx.stroke();
          ctx.strokeStyle='#fff9db';ctx.lineWidth=2;ctx.globalAlpha=.83*(1-pulse);ctx.stroke();
        }
        // Luminous stone fractures reach ahead of the boundary.
        const arcs=new Path2D(),forks=new Path2D(),sparks=new Path2D();
        for(let j=0;j<26;j++){
          const a=j*TAU/26,r=edge(a),len=h*(.08+noise(j+18)*.29)*limit(elapsed*4);
          for(let k=0;k<=8;k++){
            const s=r+len*k/8,offset=k?(noise(j*351+k)-.5)*len*.18:0;
            const x=origin.x+s*Math.cos(a)-offset*Math.sin(a),y=origin.y+squash*(s*Math.sin(a)+offset*Math.cos(a));
            if(k)arcs.lineTo(x,y);else arcs.moveTo(x,y);
            if(k===3||k===5){
              const dir=a+(k===3?1:-1)*(.38+noise(j+24)*.67);
              const dx=len*.23*Math.cos(dir),dy=len*.23*squash*Math.sin(dir);
              forks.moveTo(x,y);forks.lineTo(x+dx*.61-dy*.27,y+dy*.61+dx*.27);
              forks.lineTo(x+dx,y+dy);
            }
            if(k===1)sparks.moveTo(x,y);
            if(k===2)sparks.lineTo(x,y);
          }
        }
        lightning(ctx,arcs,forks,sparks,world.accent,old.ink,
          .85*limit(elapsed*7)*limit((2.3-elapsed)*3),Math.max(.7,h/1100));
        ctx.strokeStyle=world.accent;
        wave();ctx.lineWidth=h*.035;ctx.globalAlpha=.12;ctx.stroke();
        ctx.lineWidth=h*.009;ctx.globalAlpha=.3;ctx.stroke();
        ctx.lineWidth=2;ctx.strokeStyle='#fff9da';ctx.globalAlpha=.88;ctx.stroke();
        // Scatter symbols from actual scenery, spiral round the player and
        // settle onto the new print. Limit work during large combat waves.
        const count=load>150?64:144;
        for(let j=0;j<count;j++){
          const n=noise(j*43+89),v=limit((elapsed-n*.38)/2.16);
          if(!v||v>=1)continue;
          const b=blocks.length?blocks[j%blocks.length]:null;
          const p=b?project(b.x,b.height*noise(j*7),b.z):null;
          const px=p?p.x+(n-.5)*p.s*3:w*noise(j*83),py=p?p.y:h*noise(j*233);
          const orbit=Math.sin(v*Math.PI),a=j*2.4+v*TAU*1.12,r=(.09+.35*n)*h;
          const x=px+(center.x-px)*orbit+Math.cos(a)*r*orbit;
          const y=py+(center.y-py)*orbit+Math.sin(a)*r*orbit*.64-h*.11*Math.sin(v*TAU);
          if(x<0||x>w||y<0||y>h)continue;
          const theme=v<.5?old:world;
          ctx.globalAlpha=orbit*(.4+.46*n);
          text(j%6?theme.alphabet[j%theme.alphabet.length]:theme.sigil,x,y,Math.max(10,h*(.009+.01*n)),theme.accent);
        }
        ctx.restore();
      };
      return lookup;
    };
  }
  return {themes,createFloor,lightning,transitionActive};
})();
