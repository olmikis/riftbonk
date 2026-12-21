// Six prints on the same ground plane. This module never reads the game RNG or map.
const RiftRealities = (() => {
  'use strict';
  const TAU = 2*Math.PI, N = 960, period = 25;
  const themes = [
    {id:'temple', name:'NULL TEMPLE', label:'Храм нуля', sigil:'◇', accent:'#d4cdff',
      base:'#080812', shade:'#39335b', ink:'#aea4df', alphabet:' . ╱ ╲ : + ⋄ ⟐'},
    {id:'blood', name:'BLOOD DATABASE', label:'Архив крови', sigil:'Ψ', accent:'#ff8298',
      base:'#100509', shade:'#631028', ink:'#df526f', alphabet:' : . | / Y : + 1'},
    {id:'network', name:'DEAD INTERNET', label:'Мёртвая сеть', sigil:'#', accent:'#78ffac',
      base:'#020e0b', shade:'#104d3a', ink:'#65db94', alphabet:' 01001 . $ > _ /'},
    {id:'machine', name:'THE MACHINE', label:'Машина', sigil:'⚙', accent:'#ffc570',
      base:'#0f0b06', shade:'#62461c', ink:'#d29a57', alphabet:' . └ ┐ ┤ : ╪ = |'},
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
      }else if(world.id==='network'){
        for(let i=0;i<56;i++){
          const x=i*17+8, y=hash(i)*N;
          for(let j=0;j<28;j++){
            const n=hash(i*421+j);
            glyph('10/01:#0'[Math.floor(n*8)],x,(y+j*16)%N,14,.26*(1-j/28));
          }
        }
        for(const [x,y,width,tag] of [[90,133,332,'ERR_404'],[580,318,285,'NO ROUTE'],[229,615,396,'TCP / RESET'],[652,771,180,'0xDEAD']]){
          c.globalAlpha=.28;c.fillStyle=shade;c.fillRect(x,y,width,30);
          path([[x,y+117],[x,y],[x+width,y],[x+width,y+91]],.32);
          glyph('> '+tag,x+width*.35,y+15,17,.46);glyph('[x]',x+width-27,y+15,13,.42);
          for(let j=0;j<9;j++){
            c.globalAlpha=.07+hash(j+x)*.12;c.fillStyle=ink;
            c.fillRect(x+hash(j+y)*width*.55,y+40+j*11,width*hash(j+x)*.44,j%3?2:8);
          }
        }
      }else if(world.id==='machine'){
        for(let i=0;i<N;i+=160){
          for(const d of [0,7,16]){
            path([[i+d,0],[i+d,N]],.16);path([[0,i+d],[N,i+d]],.16);
          }
          for(let j=0;j<N;j+=160)glyph('⊕',i+8,j+8,19,.39);
        }
        for(const [x,y,r,n] of [[280,276,232,28],[638,268,117,15],[690,654,247,30],[255,699,179,23]]){
          at(x,y,()=>{
            pool(0,0,r,shade,.5);
            const teeth=[];
            for(let k=0;k<n;k++)for(const [f,d] of [[0,.92],[.18,1],[.55,1],[.73,.92]]){
              teeth.push(polar(r*d,(k+f)*TAU/n));
            }
            path([...teeth,teeth[0]],.39,3);
            for(const d of [.18,.24,.72,.79,.84])circle(0,0,r*d,.32,2);
            for(let i=0;i<8;i++){
              c.rotate(TAU/8);
              path([[-9,r*.24],[-17,r*.72],[17,r*.72],[9,r*.24]],.32,2);
              glyph('×',0,r*.49,16,.46);
            }
            glyph('HEX.'+n,0,0,13,.48);
          });
        }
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

  function createFloor(ctx,bitmap,noise,project,text,scenery){
    const tiles=new Map();
    const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
    function paint(world,focus,w,h,t,detailed){
      if(!tiles.has(world.id))tiles.set(world.id,ctx.createPattern(makePrint(world,bitmap,noise),'repeat'));
      ctx.save();
      ctx.fillStyle=world.base;ctx.fillRect(0,0,w,h);
      const ox=Math.floor(focus.x/period)*period,oz=Math.floor(focus.z/period)*period;
      // Thin strips keep diagonal engraving continuous near the screen edges.
      const dz=detailed ? .12 : .19;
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
      scenery.meadow(world,focus,w,h,t,detailed);
      // Symbols move on the ground, behind stains, units and danger markers.
      const clock=reduce.matches?0:t;
      const spacing=detailed?3.4:5,span=Math.ceil(27*w/h/spacing)+2;
      const ix=Math.floor(focus.x/spacing),iz=Math.floor(focus.z/spacing);
      ctx.save();
      for(let j=iz-10;j<=iz+5;j++)for(let i=ix-span;i<=ix+span;i++){
        const key=Math.imul(i,131071)^Math.imul(j,1031);
        const n=noise(key),phase=clock*.85+n*TAU;
        let x=(i+noise(key+294))*spacing,z=(j+n)*spacing,s=world.sigil;
        switch(world.id){
          case 'network':z+=(clock*.65+n*3)%spacing;s=Math.floor(clock*3+n*20)%2?'1':'0';break;
          case 'ocean':x+=Math.cos(phase)*.72;z+=Math.sin(phase)*.43;s=n>.6?'∿∿':'~';break;
          case 'blood':s=n>.75?'Y':'·';z+=Math.cos(phase)*.09;break;
          case 'memory':s=n>.5?'+':'✧';break;
          case 'machine':s=n>.45?'::':'//';break;
          default:s=n>.5?'◇':'╫';
        }
        const p=project(x,0,z);
        if(!p||p.x<0||p.y<0||p.x>w||p.y>h)continue;
        ctx.globalAlpha=.16+.08*Math.sin(phase);
        text(s,p.x,p.y,Math.min(16,p.s*.56),world.accent);
      }
      ctx.restore();
    }
    return function drawFloor(reality,focus,w,h,t,detailed){
      const world=reality.current;
      const u=reduce.matches?1:Math.max(0,Math.min(1,(t-reality.changedAt)/1.2));
      if(!reality.previous||u>=1){paint(world,focus,w,h,t,detailed);return ()=>world;}
      // Decode the new plate from top to bottom. Combat layers never enter the mask.
      paint(reality.previous,focus,w,h,t,detailed);
      const y=(u*u*(3-2*u)*1.24-.12)*h;
      const cell=Math.max(12,Math.ceil(w/62));
      const edgeAt=x=>Math.round(y+(noise(Math.floor(x/cell)*cell+7)-.5)*.16*h);
      ctx.save();ctx.beginPath();
      for(let x=0;x<w;x+=cell){
        const edge=edgeAt(x);
        if(edge>0)ctx.rect(x,0,cell,edge);
      }
      ctx.clip();
      paint(world,focus,w,h,t,detailed);ctx.restore();
      ctx.save();
      for(let x=0;x<w;x+=cell){
        const edge=edgeAt(x);
        ctx.globalAlpha=.28+noise(x)*.25;
        text('01#/::+-'[Math.floor(noise(x+Math.floor(u*32))*8)],x+cell*.5,edge,cell*.65,world.accent);
      }
      ctx.restore();
      return (x,row)=>row<edgeAt(x)?world:reality.previous;
    };
  }
  return {themes,createFloor};
})();
