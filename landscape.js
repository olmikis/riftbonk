// Geography belongs to the seed. Water blocks movement but never line of fire.
const RiftLandscape=(()=>{
  'use strict';
  const TAU=Math.PI*2, STEP=80,clamp=x=>Math.max(0,Math.min(1,x));
  const DECK_HALF=2.85, BRIDGE_LENGTH=18;
  function plan(seed){
    const value=(i,j)=>{
      let k=seed^Math.imul(i,73856093)^Math.imul(j,19349663);
      k=Math.imul(k^(k>>>16),0x7feb352d);k=Math.imul(k^(k>>>15),0x846ca68b);
      return ((k^(k>>>16))>>>0)/4294967296;
    };
    const phase=value(6,7)*TAU,origin=(value(1,2)>.5?1:-1)*(12+value(4,5)*3);
    const col=x=>Math.round((x-origin)/STEP),row=z=>Math.round(z/STEP);
    const bank=i=>origin+i*STEP;
    const keepX=i=>bank(i)+40+7*(value(i,341)-.5);
    const keepZ=j=>j*STEP+4+value(384,j)*4;
    const river=(i,z)=>bank(i)+5.5*Math.sin(z*.097+phase+i)+1.85*Math.sin(z*.214+i*2+phase);
    const width=z=>3.55+.54*Math.sin(z*.27+phase)+.23*Math.cos(z*.72+phase);
    function overChannel(x,z,r=0){
      const i=col(x);
      // Maximum bend plus half-width is less than 12.
      return Math.abs(x-bank(i))<12+r && Math.abs(x-river(i,z))<width(z)+r;
    }
    function waterBlocked(x,z,r=0){
      // The entire channel fits under the deck, even on the sharpest bend.
      return overChannel(x,z,r) && Math.abs(z-keepZ(row(z)))+r>DECK_HALF;
    }
    function dryBank(x,z,r){
      const mid=river(col(x),z);
      return mid+(x<mid?-1:1)*(width(z)+r+.02);
    }
    // Index of the strip of dry land between two successive rivers.
    function strip(p){
      const i=col(p.x);
      return p.x<river(i,p.z)?i-1:i;
    }
    function crossing(from,to,i){
      const j=row(from.z);
      let best=Infinity,z;
      for(let k=j-1;k<=j+1;k++){
        const bz=keepZ(k),bx=river(i,bz);
        const cost=Math.hypot(from.x-bx,from.z-bz)+Math.hypot(to.x-bx,to.z-bz);
        if(cost<best){best=cost;z=bz;}
      }
      return z;
    }
    // Use the deck centre as a waypoint. Stay with the chosen crossing until
    // clear of the opposite bank, even after passing the river centreline.
    function riverWaypoint(e,target,r){
      const here=strip(e),there=strip(target),i=col(e.x),t=col(target.x);
      const onDeck=overChannel(e.x,e.z,r),goalOnDeck=overChannel(target.x,target.z,r)
        && Math.abs(target.z-keepZ(row(target.z)))<=DECK_HALF;
      const localZ=keepZ(row(e.z)),goalZ=keepZ(row(target.z)),margin=DECK_HALF-r;
      function approach(n,z,side){
        return {x:river(n,z)+side*(width(z)+r+.65),z};
      }
      let aim=target;
      if(onDeck && !(goalOnDeck && i===t && localZ===goalZ)){
        aim=approach(i,localZ,there<i?-1:1);
      }else if(goalOnDeck && (here===t-1||here===t)){
        aim=Math.abs(e.z-goalZ)>margin ? approach(t,goalZ,here<t?-1:1)
          : {x:target.x,z:goalZ+Math.max(-margin,Math.min(margin,target.z-goalZ))};
      }else if(here!==there){
        const dir=there>here?1:-1,n=dir>0?here+1:here;
        const z=crossing(e,target,n);
        // Line up with the near end before steering across the channel.
        aim=approach(n,z,Math.abs(e.z-z)>margin?-dir:dir);
      }
      // Follow bends instead of pushing into the bank on the way to a bridge
      // or to a target beyond a meander on the same side.
      const dz=aim.z-e.z;
      if(!onDeck && Math.abs(dz)>.05 && Math.abs(e.x-bank(i))<16+r){
        const f=Math.min(1,1.2/Math.abs(dz)),z=e.z+dz*f,x=e.x+(aim.x-e.x)*f;
        const side=here<i?-1:1,edge=river(i,z)+side*(width(z)+r);
        if((x-edge)*side<0 && (Math.abs(z-localZ)>margin || Math.abs(e.z-localZ)>margin))
          return {x:edge+side*.35,z};
      }
      return aim===target?null:aim;
    }
    // Straight approaches near gates and bridges, winding tracks in between.
    function east(j,x){
      const z=keepZ(j),i=col(x);
      const bend=clamp((Math.abs(x-river(i,z))-8)/8)*clamp((Math.abs(x-keepX(Math.floor((x-origin)/STEP)))-12)/6);
      return z+bend*2.7*Math.sin(x*.17+j+phase);
    }
    function south(i,z){
      const x=keepX(i);
      return x+clamp((Math.abs(z-keepZ(row(z)))-12)/10)*3.2*Math.sin(z*.129-i+phase);
    }
    function site(i,j){
      const style=Math.floor(value(i+17,j+25)*3);
      return {x:keepX(i),z:keepZ(j),i,j,style,seed:value(i,j+14)*TAU};
    }
    function reserved(x,z,hx,hz){
      const i=Math.floor((x-origin)/STEP),j=row(z);
      if(Math.abs(x-keepX(i))<16+hx&&Math.abs(z-keepZ(j))<16+hz)return true;
      if(Math.abs(x-south(i,z))<2.1+hx+hz*.75||Math.abs(z-east(j,x))<2.1+hz+hx*.85)return true;
      // The derivative of the river centreline is bounded by .93.
      return Math.abs(x-river(col(x),z))<5.4+hx+hz;
    }
    function walls(x,z,reach,generated,add){
      const limit=Math.ceil((reach+50)/STEP);
      for(let i=col(x)-limit;i<=col(x)+limit;i++)for(let j=row(z)-limit;j<=row(z)+limit;j++){
        const key='keep:'+i+':'+j;
        if(generated.has(key))continue;
        const s=site(i,j);
        if(Math.abs(x-s.x)>reach+12||Math.abs(z-s.z)>reach+12)continue;
        generated.add(key);
        for(const sx of [-1,1])for(const sz of [-1,1]){
          // Each free-standing L has two overlapping sides. Adjacent Ls
          // never touch, leaving a 7+ unit gap on every side of the court.
          const outer=10.2,inner=7.65,gapX=s.style===1?4.7:3.55,gapZ=s.style===2?5:3.65;
          const corner={x:s.x,z:s.z,sx,sz,outer,inner,gapX,gapZ,style:s.style};
          const wing=(x0,x1,z0,z1,front)=>add({
            kind:'rampart',corner,front,x:s.x+sx*(x1+x0)/2,z:s.z+sz*(z1+z0)/2,
            hx:(x1-x0)/2,hz:(z1-z0)/2,height:s.style===1?3.7:4.7,
            variant:s.style,seed:s.seed+sx+sz*3
          });
          wing(gapX,outer,inner,outer,true);
          wing(inner,outer,gapZ,outer,false);
        }
      }
    }
    return {col,row,bank,keepX,keepZ,river,width,east,south,site,walls,reserved,
      waterBlocked,dryBank,riverWaypoint};
  }

  // Local visibility graph for a single L, in a common mirrored quadrant.
  // Cache by clearance, so a crowd shares the same corner paths.
  const routes=new Map();
  function detour(e,target,radius,corner){
    const {x,z,sx,sz,inner,outer,gapX,gapZ,style}=corner;
    const local=p=>({x:(p.x-x)*sx,z:(p.z-z)*sz});
    const from=local(e),to=local(target);
    const key=style+':'+radius;
    let graph=routes.get(key);
    if(!graph){
      const r=radius+.16,h=outer+r,l=inner-r,a=gapX-r,b=gapZ-r;
      const nodes=[{x:a,z:l},{x:l,z:l},{x:l,z:b},{x:h,z:b},{x:h,z:h},{x:a,z:h}];
      const pad=radius-.006;
      function intersects(p,q,x0,z0){
        let near=0,far=1;
        for(const axis of ['x','z']){
          const d=q[axis]-p[axis],min=(axis==='x'?x0:z0)-pad,max=outer+pad;
          if(Math.abs(d)<1e-7){if(p[axis]<min||p[axis]>max)return false;continue;}
          const u=(min-p[axis])/d,v=(max-p[axis])/d;
          near=Math.max(near,Math.min(u,v));far=Math.min(far,Math.max(u,v));
          if(near>far)return false;
        }
        return true;
      }
      const clear=(p,q)=>!intersects(p,q,gapX,inner)&&!intersects(p,q,inner,gapZ);
      const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
      const cost=nodes.map(p=>nodes.map(q=>clear(p,q)?distance(p,q):Infinity));
      for(let k=0;k<6;k++)for(let i=0;i<6;i++)for(let j=0;j<6;j++)
        cost[i][j]=Math.min(cost[i][j],cost[i][k]+cost[k][j]);
      graph={nodes,clear,distance,cost};routes.set(key,graph);
    }
    const {nodes,clear,distance,cost}=graph;
    let best=Infinity,waypoint;
    const remaining=nodes.map(p=>clear(p,to)?distance(p,to):Infinity);
    // When the player stands closer to a wall than the enemy can, aim at
    // the nearest reachable side of the expanded wall.
    if(!remaining.some(Number.isFinite)){
      const candidates=nodes.map((p,i)=>{
        const q=nodes[(i+1)%nodes.length];
        return {x:Math.min(Math.max(p.x,q.x),Math.max(Math.min(p.x,q.x),to.x)),
                z:Math.min(Math.max(p.z,q.z),Math.max(Math.min(p.z,q.z),to.z))};
      });
      const edge=candidates.sort((a,b)=>distance(a,to)-distance(b,to))[0];
      if(clear(from,edge))waypoint=edge;
      else nodes.forEach((p,i)=>{if(clear(p,edge))remaining[i]=distance(p,edge);});
    }
    if(!waypoint)for(let i=0;i<6;i++){
      const p=nodes[i],start=distance(p,from);
      if(start<.12||!clear(from,p))continue;
      for(let j=0;j<6;j++){
        const length=start+cost[i][j]+remaining[j];
        if(length<best){best=length;waypoint=p;}
      }
    }
    if(!waypoint)return null;
    const len=distance(from,waypoint);
    return len<.01?null:{x:sx*(waypoint.x-from.x)/len,z:sz*(waypoint.z-from.z)/len};
  }

  // River bed, reflected light, cut stone, lamp light.
  const inks={
    temple:['#101a32','#96b5ef','#9a94ac','#c2dfff'],
    blood: ['#3c0818','#ff4558','#ba857e','#ff8b61'],
    woods: ['#0a2c24','#7ee29f','#7d9a76','#cfff83'],
    ash:   ['#110f16','#ed8d38','#a48c7f','#ff923c'],
    ocean: ['#032140','#39e5ed','#629caa','#6efff8'],
    memory:['#2a2e39','#f2edcf','#c1bfb5','#fff2ad']
  };
  function create(ctx,bitmap,noise,project){
    const cache=new Map(),reduce=matchMedia('(prefers-reduced-motion: reduce)');
    let omen=0;
    function setOmen(value){omen=reduce.matches?0:value;}
    function lampStrength(t,phase){
      return 1-omen*(.5+.32*Math.sin(6*t+phase)+.17*Math.sin(13*t-phase));
    }
    function cached(key,paint){
      if(!cache.has(key))cache.set(key,paint());
      return cache.get(key);
    }
    function glow(p,r,color,opacity){
      if(!p||r<1)return;
      const halo=cached('light'+color,()=>bitmap(96,96,c=>{
        const g=c.createRadialGradient(48,48,0,48,48,48);
        g.addColorStop(0,color);g.addColorStop(.21,color+'80');g.addColorStop(.56,color+'25');g.addColorStop(1,color+'00');
        c.fillStyle=g;c.fillRect(0,0,96,96);
      }));
      ctx.globalAlpha=opacity;ctx.drawImage(halo,p.x-r,p.y-r,2*r,2*r);
    }
    function path(points,color,alpha,width=1,fill=false){
      ctx.beginPath();
      for(const p of points)if(p)ctx.lineTo(p.x,p.y);
      ctx.globalAlpha=alpha;
      if(fill){ctx.closePath();ctx.fillStyle=color;ctx.fill();}
      else{ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();}
    }
    // Use a shared world-space cross section for all the layers of a ribbon.
    function ribbon(rows,scale,color,alpha){
      ctx.beginPath();
      for(const a of rows)ctx.lineTo(a.x+a.dx*scale,a.y+a.dy*scale);
      for(let i=rows.length-1;i>=0;i--){
        const a=rows[i];ctx.lineTo(a.x-a.dx*scale,a.y-a.dy*scale);
      }
      ctx.closePath();ctx.fillStyle=color;ctx.globalAlpha=alpha;ctx.fill();
    }
    function road(world,lo,hi,lane,vertical){
      const stone=inks[world.id][2],rows=[];
      const point=(u,d)=>vertical?project(lane(u)+d,0,u):project(u,0,lane(u)+d);
      for(let k=Math.floor(lo*2);k<=Math.ceil(hi*2);k++){
        const u=k*.5,p=point(u,0),q=point(u,1.54+noise(k+376)*.65);
        if(p&&q)rows.push({x:p.x,y:p.y,dx:q.x-p.x,dy:q.y-p.y});
      }
      ribbon(rows,1.24,world.base,.53);ribbon(rows,1,world.base,.83);
      ribbon(rows,.86,stone,.12);
      // A staggered course of broken stone. Batch all joints into one stroke.
      ctx.beginPath();
      for(let k=Math.floor(lo);k<=Math.ceil(hi);k++){
        const start=lane(k),end=lane(k+1);
        for(let j=-2;j<=2;j++){
          const n=noise(k*1031+j*91);
          if(n<.16||Math.abs(j)===2&&n<.55)continue;
          const d=j*.61-.27,v=(j&1)*.36;
          const a=vertical?project(start+d,0,k+v):project(k+v,0,start+d);
          const b=vertical?project(start+d+.53,0,k+v):project(k+v,0,start+d+.53);
          const c=vertical?project(end+d+.53,0,k+v+.89):project(k+v+.89,0,end+d+.53);
          if(!a||!b||!c)continue;
          ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);
        }
      }
      ctx.lineWidth=1.15;ctx.globalAlpha=.36;ctx.strokeStyle=stone;ctx.stroke();
    }
    const WATER_Y=-1.38, WATER_SCALE=.89;
    const streams={
      temple:{speed:.72,light:'#638de7',marks:'◇┊⋄'},
      blood:{speed:1.04,light:'#e31336',marks:'Y╱Ψ'},
      woods:{speed:.42,light:'#339365',marks:'⋅∴ψ'},
      ash:{speed:.58,light:'#cf6721',marks:'╱✧⁺'},
      ocean:{speed:1.42,light:'#00bdd9',marks:'≈∿≋'},
      memory:{speed:.82,light:'#d7dffe',marks:'⋆✧+'}
    };

    // Small silhouettes on the lip of the cut. The rock has a lit upper
    // facet, a dark face and a world-specific growth or mineral deposit.
    function outcrop(world,variant){
      return cached('outcrop'+world.id+variant,()=>bitmap(116,108,c=>{
        const [,foam,stone,lamp]=inks[world.id],seed=variant*113;
        function shape(d,fill,line=stone,w=1.5){
          const p=new Path2D(d);
          if(fill){c.fillStyle=fill;c.fill(p);}
          c.strokeStyle=line;c.lineWidth=w;c.stroke(p);
        }
        c.translate(58,78);c.lineJoin='round';c.lineCap='round';
        for(let j=0;j<3;j++){
          c.save();c.translate((j-1)*25,noise(seed+j)*11);
          const s=.45+noise(seed+43+j)*.58;c.scale(s,s);
          shape('M-28 -11L-6 -26L25 -16L20 9L-8 16L-25 8Z',world.base,world.shade);
          shape('M-28 -11L-6 -26L25 -16L6 -6L-14 -4Z',world.shade);
          shape('M6 -6L1 11M-14 -4L-9 12',null,stone);
          c.restore();
        }
        if(world.id==='woods'){
          for(let j=0;j<12;j++){
            const x=noise(seed+j)*78-39,y=-22-46*noise(seed+j*31);
            shape('M'+x+' 0q-5 -23 '+x*.36+' '+y,null,j%3?world.ink:stone,2);
            if(j%4===0)shape('M'+x*1.36+' '+y+'l-3 -8 3 -5 3 6Z',lamp,foam);
          }
        }else if(world.id==='ocean'){
          for(let j=-1;j<2;j++){
            c.save();c.translate(21*j,0);c.rotate(j*.45);
            shape('M0 0L-4 -28L2 -54M-3 -23L-14 -33V-44M0 -35L12 -41L14 -55',null,world.shade,8);
            shape('M0 -9L-4 -28L2 -54M-3 -23L-14 -33V-44M0 -35L12 -41L14 -55',null,foam,2);c.restore();
          }
        }else if(world.id==='blood'){
          for(let j=0;j<4;j++){
            c.save();c.translate(-32+j*18,0);c.scale(1,.65+noise(seed+j)*.48);
            shape('M-7 0Q-5 -48 24 -64Q5 -34 4 5Z',stone,world.base,3);
            shape('M-3 2Q-4 -32 17 -54',null,world.ink);c.restore();
          }
        }else if(world.id==='ash'){
          shape('M-40 1L-14 -12L-7 -8L13 -21M-14 -12L-9 -21M-4 -9L-15 9',null,foam,2.6);
          for(let j=0;j<9;j++){c.fillStyle=lamp;c.fillRect(noise(j+seed)*64-32,-12-noise(j*47+seed)*48,2,4);}
        }else if(world.id==='memory'){
          for(let j=-1;j<=1;j++){
            c.save();c.translate(j*14,-6);c.rotate(j*.55);
            shape('M0 7L-9 -26L0 -66L9 -28Z',world.shade,foam);
            shape('M0 -66V-18L-9 -26Z',stone);c.restore();
          }
        }else{
          shape('M-20 1L-18 -44L-2 -60L15 -45L19 2Z',world.base);
          shape('M-18 -44L-2 -60L15 -45L-1 -39Z',world.shade);
          shape('M-1 -34L6 -23L-1 -12L-8 -23Z',null,foam,3);
        }
      }));
    }

    function water(plan,world,i,lo,hi,time){
      const [deep,foam,stone,lamp]=inks[world.id],{light,speed,marks}=streams[world.id];
      const flow=time*speed,rows=[],bed=[];
      // Clip the lower water plane to the opening at ground level. Parallax
      // exposes the far bank on bends and hides the water behind the near one.
      for(let k=Math.floor(lo*3)-6;k<=Math.ceil(hi*3)+6;k++){
        const z=k/3,x=plan.river(i,z),w=plan.width(z);
        const p=project(x,0,z),q=project(x+w,0,z);
        const a=project(x,WATER_Y,z),b=project(x+w*WATER_SCALE,WATER_Y,z);
        if(!p||!q||!a||!b)continue;
        rows.push({x:p.x,y:p.y,dx:q.x-p.x,dy:0,z,k,s:p.s});
        bed.push({x:a.x,y:a.y,dx:b.x-a.x,dy:0,z});
      }
      if(!rows.length)return;
      const edge=(p,side,d=1)=>({x:p.x+side*p.dx*d,y:p.y});
      ribbon(rows,1.22,world.base,.5);
      ribbon(rows,1.09,stone,.27);
      ctx.save();
      ribbon(rows,1,world.base,1);ctx.clip();
      for(const side of [-1,1]){
        for(let j=1;j<rows.length;j++){
          const a=rows[j-1],b=rows[j],n=noise(i*541+b.k*109+side);
          const face=[edge(a,side),edge(b,side),edge(bed[j],side),edge(bed[j-1],side)];
          path(face,stone,.08+n*.22,1,true);
          if(n>.4)path([face[0],face[3]],world.base,.81,1+n*2);
        }
      }
      // Deep channel with translucent shallows and reflected light at the foot of the cliff.
      ribbon(bed,1,deep,1);ctx.clip();
      ribbon(bed,.98,light,.2);
      for(let j=0;j<7;j++)ribbon(bed,.94-.106*j,j<3?deep:world.base,j<3?.26:.18);
      for(const side of [-1,1]){
        path(bed.map(p=>edge(p,side,.97)),world.base,.78,4);
        for(let j=0;j<2;j++){
          const line=bed.map(p=>edge(p,side,.92-j*.09+.031*Math.sin(p.z*3-flow*3+side+j)));
          path(line,foam,.42-j*.21,1.45-j*.35);
        }
      }
      // Curved filaments travel at different speeds, fastest midstream.
      const surface=(z,d)=>project(plan.river(i,z)+d*plan.width(z)*WATER_SCALE,WATER_Y,z);
      for(let layer=0;layer<3;layer++){
        ctx.beginPath();
        for(let lane=-8+layer;lane<=8;lane+=3){
          const offset=lane*.102,shift=flow*(1.55-Math.abs(offset)*.88);
          for(let k=Math.floor((lo-shift-3)/2.6);k<=(hi-shift)/2.6;k++){
            const n=noise(k*149+lane*197+i*31);
            if(n<.18)continue;
            const z=k*2.6+shift+n,len=.48+n*1.42;
            const d=offset+.05*Math.sin(z*1.7-flow+lane);
            const a=surface(z,d),b=surface(z+len*.5,d+.078*Math.sin(k+lane)),c=surface(z+len,d);
            if(!a||!b||!c)continue;
            ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(b.x,b.y,c.x,c.y);
            if(world.id==='blood'||world.id==='ash')ctx.lineTo(b.x+(n-.5)*a.s*.8,b.y);
          }
        }
        ctx.lineWidth=[4,1.6,1][layer];ctx.globalAlpha=[.1,.32,.49][layer];
        ctx.strokeStyle=layer===2?foam:light;ctx.stroke();
      }
      for(let k=Math.floor((lo-flow-3)/1.44);k<=(hi-flow)/1.44;k++){
        const n=noise(k*121+i*297),z=k*1.44+flow+n,d=(noise(k*73+i)-.5)*1.48;
        const p=surface(z,d);
        if(!p||p.x< -80||p.x>ctx.canvas.width+80)continue;
        const s=p.s,phase=time*1.8+23*n,pulse=.5+.5*Math.cos(phase);
        glow(p,s*(.42+.85*n),light,.15+pulse*.29);
        ctx.save();ctx.translate(p.x,p.y);ctx.scale(s,s*.7);
        ctx.globalAlpha=.35+.44*pulse;ctx.lineWidth=.035;ctx.strokeStyle=foam;ctx.fillStyle=lamp;
        if(world.id==='memory'){
          ctx.beginPath();ctx.moveTo(-.64,.32);ctx.lineTo(0,0);ctx.lineTo(.35,-.65);
          ctx.lineTo(.79,-.56);ctx.stroke();ctx.fillRect(-.67,.29,.07,.07);ctx.fillRect(.31,-.69,.09,.09);
        }else if(world.id==='woods'){
          ctx.rotate(n*TAU);ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,.32,.6,TAU);ctx.closePath();
          ctx.fillStyle=world.shade;ctx.fill();ctx.stroke();ctx.fillStyle=lamp;
        }else if(world.id==='ocean'||world.id==='temple'){
          ctx.rotate(phase*.36);
          for(let j=0;j<3;j++){
            ctx.beginPath();ctx.arc(0,0,.19+j*.16+.06*pulse,j, j+(world.id==='temple'?4.8:3));ctx.stroke();
          }
        }else{
          ctx.beginPath();ctx.moveTo(-.3,.32);ctx.lineTo(-.04,.1);ctx.lineTo(-.11,-.16);ctx.lineTo(.12,-.56);ctx.stroke();
        }
        ctx.scale(.02,.02);ctx.font='bold 21px monospace';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillText(marks[Math.floor(n*marks.length)],0,0);ctx.restore();
      }
      // The moving reflection breaks into short strokes below each bridge.
      const north=plan.row(lo)-1,south=plan.row(hi)+1;
      for(let j=north;j<=south;j++){
        const z=plan.keepZ(j);
        if(z<lo-6||z>hi+6)continue;
        const x=plan.river(i,z),a=project(x,WATER_Y,z-DECK_HALF),b=project(x,WATER_Y,z+DECK_HALF);
        if(!a||!b)continue;
        const shade=ctx.createLinearGradient(0,a.y,0,b.y+b.s*1.4);
        shade.addColorStop(0,'#00000066');shade.addColorStop(.72,'#000000ef');shade.addColorStop(1,'#00000000');
        ctx.fillStyle=shade;ctx.globalAlpha=1;ctx.fillRect(0,a.y,ctx.canvas.width,b.y+b.s*1.4-a.y);
        for(const side of [-1,1]){
          const q=project(x+side*2.65,WATER_Y,z+DECK_HALF);
          if(!q)continue;
          glow(q,q.s*1.72,lamp,.34);
          for(let m=0;m<10;m++){
            const wave=Math.sin(m*1.84+time*3),len=q.s*(.16+.24*noise(m));
            ctx.fillStyle=lamp;ctx.globalAlpha=.52-.042*m;
            ctx.fillRect(q.x-len/2+wave*q.s*.14,q.y+m*q.s*.14,len,1.7);
          }
        }
      }
      ctx.restore();
      for(const side of [-1,1]){
        path(rows.map(p=>edge(p,side)),stone,.73,1.6);
        for(const p of rows){
          const seed=p.k*293+side*132+i*103,n=noise(seed);
          if(Math.abs(p.z-plan.keepZ(plan.row(p.z)))<DECK_HALF+.64)continue;
          const q=edge(p,side,1+.11*noise(seed+7));
          if(n<.81){
            const r=p.s*(.14+.38*n);
            path([{x:q.x-r,y:q.y},{x:q.x,y:q.y-r*.6},{x:q.x+r,y:q.y+r*.2}],stone,.19+n*.38,1,true);
          }else{
            const big=n>.93,size=p.s*(big?1.55:1)*(.68+noise(seed+3)*.65);
            const rock=outcrop(world,Math.floor(noise(seed+2)*5));
            ctx.globalAlpha=big?.95:.64;
            ctx.drawImage(rock,q.x-size*.5,q.y-size*.68,size,size*.93);
          }
        }
      }
    }
    // Project a cached ground print in strips so that the paving and entrances
    // stay aligned with the collision footprints at the far edge of the view.
    function groundPrint(image,x,z,width,depth,steps){
      const left=x-width*.5,top=z-depth*.5;
      ctx.globalAlpha=1;
      let p=project(left,0,top);
      for(let j=0;j<steps;j++){
        const q=project(left,0,top+depth*(j+1)/steps);
        if(p&&q&&q.y>=0&&p.y<=ctx.canvas.height){
          const mid=top+depth*(j+.5)/steps;
          const a=project(left,0,mid),b=project(left+width,0,mid);
          ctx.drawImage(image,0,j*image.height/steps,image.width,image.height/steps,
            a.x,Math.round(p.y),b.x-a.x,Math.round(q.y)-Math.round(p.y));
        }
        p=q;
      }
    }
    // Each lantern has a dark housing, a distinct silhouette and a luminous core.
    function beacon(world){
      return cached('beacon'+world.id,()=>bitmap(128,176,c=>{
        const [,foam,stone,lamp]=inks[world.id];
        const shape=(d,fill,line=stone,w=2.5)=>{
          const p=new Path2D(d);
          if(fill){c.fillStyle=fill;c.fill(p);}
          c.strokeStyle=line;c.lineWidth=w;c.stroke(p);
        };
        c.translate(64,0);c.lineJoin='round';c.lineCap='round';
        shape('M-28 160L-20 142L-13 104H13L20 142L28 160L0 171Z',world.base);
        shape('M-28 160L-20 142L-13 104H0V171Z',world.shade);
        shape('M-18 134L0 140L18 134M-20 145L0 151L20 145',null,stone);
        if(world.id==='temple'){
          shape('M-18 108L-24 56H24L18 108L0 118Z',world.base);
          shape('M0 10Q-13 43 -51 39L-28 56L0 65L28 56L51 39Q13 43 0 10Z',world.shade,foam);
          shape('M0 11V59M-42 47V84M42 47V84',null,lamp);
          shape('M-12 72L0 66L12 72V95L0 102L-12 95Z',lamp,foam);
        }else if(world.id==='ash'){
          shape('M-26 104L-48 38L-16 68L0 29L16 68L48 38L26 104L0 117Z',world.shade);
          shape('M-28 94H28M-21 102H21',null,foam,4);
          shape('M0 87Q-26 70 -12 35L-3 55L9 8Q34 61 0 87Z',lamp,foam);
        }else{
          for(const side of [-1,1]){
            c.save();c.scale(side,1);
            if(world.id==='memory'){
              for(let j=0;j<3;j++){
                c.translate(-3,12);
                shape('M9 85Q16 56 56 13Q52 72 9 95Z',world.shade,foam);
              }
            }else if(world.id==='blood'){
              shape('M3 121Q61 89 33 12Q38 72 0 86Z',stone,world.ink);
              shape('M8 101Q36 89 51 59Q53 101 8 112Z',world.base,stone);
            }else if(world.id==='woods'){
              shape('M0 118Q56 93 23 22M28 66L51 48L52 32',null,world.shade,12);
              shape('M0 118Q56 93 23 22M28 66L51 48L52 32',null,stone,3);
              shape('M34 79Q65 71 53 53Q33 54 34 79Z',world.shade,foam);
            }else{
              shape('M4 112Q37 86 43 34L56 52L38 96Z',world.shade,foam);
              shape('M7 105Q28 68 20 24Q51 72 7 105Z',world.base,stone);
            }
            c.restore();
          }
          c.shadowBlur=14;c.shadowColor=foam;
          shape('M0 28L14 64L0 90L-14 64Z',lamp,foam);
          shape('M0 28V88L-13 64Z',world.ink,lamp);
        }
      }));
    }

    function bridge(world,x,z,time){
      const [,foam,stone,lamp]=inks[world.id],{id,base,shade}=world;
      const wood=id==='woods',half=BRIDGE_LENGTH/2,edge=DECK_HALF;
      const at=(u,v,h=0)=>project(x+u,h,z+v);
      const fill=(points,color,alpha=1)=>path(points,color,alpha,1,true);
      const line=(points,color,alpha=1,w=1)=>path(points,color,alpha,w);
      // A low segmental arch is visible between the deck and the recessed stream.
      // The abutments taper back up onto the road at either end.
      const underside=u=>-.39-1.05*Math.pow(Math.min(1,Math.abs(u)/4.3),2);
      const face=edge+.15;
      ctx.save();
      for(const sign of [-1,1]){
        const v=sign*edge;
        fill([at(-half,v),at(-half+.72,v-.32),at(half+.72,v-.32),at(half,v)],'#020207',.44);
      }
      for(let j=-10;j<10;j++){
        const a=j*.78,b=a+.78;
        const depth=u=>Math.max(underside(u),-(half-Math.abs(u))*.61);
        const block=[at(a,face),at(b,face),at(b,face,depth(b)),at(a,face,depth(a))];
        fill(block,base);fill(block,stone,.12+.17*noise(j*67));
        line([block[1],block[2],block[3]],base,.93,2);
        line([block[2],block[3]],stone,.76,1.3);
      }
      for(const sign of [-1,1]){
        const u=sign*4.68;
        const a=at(u-.51,face,-1.47),b=at(u+.51,face,-1.47);
        const c=at(u+.37,face),d=at(u-.37,face);
        fill([a,b,c,d],base);fill([a,d,at(u,face),at(u,face,-1.47)],stone,.29);
        line([a,d,c,b],stone,.74,1.4);
      }

      // Individual inset slabs (or rough, split planks) follow the same plane
      // as the actors. Only the parapets rise above that plane.
      fill([at(-half,-edge),at(half,-edge),at(half,edge),at(-half,edge)],base);
      const count=wood?29:16,step=BRIDGE_LENGTH/count,lanes=wood?1:4;
      for(let j=0;j<lanes;j++){
        const v=-edge+j*2*edge/lanes,w=v+2*edge/lanes;
        for(let k=0;k<=count;k++){
          const start=-half+(k-(j%2)*.5)*step;
          const a=Math.max(-half,start)+.018,b=Math.min(half,start+step)-.018;
          if(a>=b)continue;
          const n=noise(k*41+j*97),skew=wood?(n-.5)*.11:0;
          const slab=[at(a,v),at(b,v),at(b+skew,w-.035),at(a+skew,w-.035)];
          fill(slab,shade,.38);fill(slab,stone,.095+n*.14);
          line([slab[3],slab[0],slab[1]],stone,.38,1.2);
          if(wood){
            for(let s=1;s<=3;s++){
              const u=a+step*s*.22;
              line([at(u,v+.35),at(u+skew*2,n-.5),at(u+skew,w-.23)],base,.51,1.6);
            }
          }else if(n>.48){
            const p=at((a+b)*.5,(v+w)*.5);
            if(p){
              ctx.font='bold '+Math.max(8,Math.round(p.s*.38))+'px monospace';
              ctx.globalAlpha=.37;ctx.fillStyle=stone;
              ctx.fillText(streams[id].marks[k%3],p.x,p.y);
            }
          }
        }
      }

      // The rear parapet throws its shadow across the paving.
      for(let j=-3;j<=3;j++){
        const u=j*2.7,reach=Math.abs(j)===3?1.68:.81;
        fill([at(u-.18,-edge),at(u+.18,-edge),at(u+.18+reach*.46,-edge+reach),
          at(u-.18+reach*.46,-edge+reach)],'#010107',.58);
        if(j<3)line([at(u+.41,-edge+.77),at(u+3.11,-edge+.77)],base,.62,3);
      }
      // A route inlay and a seal in the middle of the span.
      for(const side of [-1,1]){
        const v=side*(edge-.57);
        line([at(-half,v),at(half,v)],base,.87,5);
        line([at(-half,v),at(half,v)],foam,.58,1.4);
        for(let k=-8;k<=8;k+=2){
          line([at(k-.28,v),at(k,v-.16),at(k+.28,v),at(k,v+.16),at(k-.28,v)],lamp,.69);
        }
      }
      const petals={temple:4,blood:3,woods:5,ash:8,ocean:6,memory:12}[id];
      const polar=(a,r)=>at(Math.cos(a)*r,Math.sin(a)*r);
      const rim=Array.from({length:49},(_,k)=>polar(k*TAU/48,1.54));
      fill(rim,base,.86);line(rim,stone,.78,1.8);
      for(let j=0;j<petals;j++){
        const a=j*TAU/petals,d=TAU/(petals*2);
        const petal=[polar(a,.62),polar(a-d,.94),polar(a,1.43),polar(a+d,.94),polar(a,.62)];
        fill(petal,shade,.67);line(petal,foam,.72,1.35);
      }
      const seal=at(0,0);
      if(seal){
        glow(seal,seal.s*1.52,foam,.32);
        ctx.fillStyle=lamp;ctx.globalAlpha=.93;
        ctx.font='bold '+Math.round(seal.s*1.04)+'px serif';ctx.fillText(world.sigil,seal.x,seal.y);
      }

      for(const side of [-1,1]){
        const v=side*edge;
        // Project both the near face and the top bevel of each coping stone.
        for(let j=-9;j<9;j++){
          const a=j+.025,b=j+.975;
          const top=[at(a,v-.15,.27),at(b,v-.15,.27),at(b,v+.15,.27),at(a,v+.15,.27)];
          const front=[top[3],top[2],at(b,v+.15),at(a,v+.15)];
          fill(front,base);fill(top,base);fill(top,stone,.42);
          line([top[3],top[0],top[1]],stone,.88,1.35);
        }
        for(let j=-3;j<3;j++){
          const u=j*2.7;
          const rope=wood||id==='ocean',points=[];
          for(let k=0;k<=10;k++){
            const t=k/10;
            const rise=rope?.98-1.94*t*(1-t):.85+.22*Math.sin(t*Math.PI);
            points.push(at(u+2.7*t,v,rise));
          }
          line(points,base,.94,5);line(points,stone,.92,1.7);
          if(id==='blood'){
            for(let k=0;k<4;k++){
              const a=u+.45+k*.58;
              const tooth=[at(a-.14,v,.24),at(a+.09,v,.24),at(a+.24,v,1.28-.16*k),at(a,v,.7)];
              fill(tooth,base);line(tooth,stone,.95,2);
            }
          }else if(rope){
            for(let k=2;k<10;k+=2){
              const p=points[k],q=at(u+2.7*k/10,v,id==='woods'?-.44:.26);
              line([p,q],id==='woods'?world.ink:stone,.82,1.7);
            }
          }else if(id==='ash'){
            const teeth=[at(u+.3,v,.31),at(u+.48,v,.98),at(u+1.35,v,.61),at(u+2.2,v,.98),at(u+2.4,v,.31)];
            fill(teeth,shade);line(teeth,foam,.85,1.6);
          }else{
            line([at(u+.32,v,.29),points[5],at(u+2.38,v,.29)],stone,.91,1.7);
            if(id==='memory')line([at(u+.6,v,.95),at(u+1.35,v,.32),at(u+2.1,v,.95)],foam,.79,1.6);
          }
        }
        for(let j=-3;j<=3;j++){
          const u=j*2.7,large=Math.abs(j)===3;
          const h=large?1.32:1.04;
          const a=at(u,v),b=at(u,v,h);
          if(!a||!b)continue;
          const size=a.s*(large?.29:.16);
          line([a,b],base,1,size*1.85);line([a,b],stone,.79,size*.68);
          const flicker=(.88+.12*Math.sin(time*3+side+j*4))*lampStrength(time,side+j*4);
          if(large){
            const crest=beacon(world),w=a.s*1.82;
            ctx.globalAlpha=1;ctx.drawImage(crest,a.x-w*.5,a.y-w*1.29,w,w*1.375);
            const core={x:a.x,y:a.y-w*.8};
            glow(core,w*1.35,foam,.27*flicker);glow(core,w*.66,lamp,.72*flicker);
          }else{
            fill([{x:b.x-size,y:b.y},{x:b.x,y:b.y-size*1.49},{x:b.x+size,y:b.y},{x:b.x,y:b.y+size}],lamp);
            glow(b,a.s*.83,foam,.57*flicker);
          }
        }
      }
      ctx.restore();
    }

    function court(world,site){
      const {x,z,style}=site,[,foam,stone,lamp]=inks[world.id];
      const floor=cached('court'+world.id+style,()=>bitmap(576,576,c=>{
        c.translate(288,288);
        c.fillStyle=world.base;c.globalAlpha=.91;c.fillRect(-236,-236,472,472);
        c.font='12px monospace';
        for(let i=-11;i<=11;i++)for(let j=-11;j<=11;j++){
          const k=i*537+j*41,n=noise(k+style*749),u=i*24-12,v=j*24-12;
          if(n<.08||Math.max(Math.abs(i),Math.abs(j))>9&&n<.76)continue;
          c.fillStyle=stone;c.globalAlpha=.05+n*.14;c.fillRect(u,v,23,23);
          c.globalAlpha=.12+n*.19;c.fillText('◇/┼·✧:'[Math.floor(n*6)],u+7,v+16);
        }
        c.fillStyle=world.base;c.globalAlpha=.7;c.beginPath();c.arc(0,0,129,0,TAU);c.fill();
        c.lineWidth=2;c.textAlign='center';c.textBaseline='middle';
        c.strokeStyle=stone;c.fillStyle=lamp;
        for(const r of [54,66,111,124]){
          c.globalAlpha=.52;c.beginPath();c.arc(0,0,r,0,TAU);c.stroke();
        }
        for(let i=0;i<32;i++){
          c.rotate(TAU/32);
          c.globalAlpha=.32;c.beginPath();c.moveTo(0,64);c.lineTo(i%4===0?18:8,103);c.lineTo(0,93);c.stroke();
          c.globalAlpha=.55;c.fillText(i%4?'·':world.sigil,0,117);
        }
        if(style===1){
          // A rose window laid in stone, its centre still walkable.
          for(let k=0;k<12;k++){
            c.rotate(TAU/12);
            c.globalAlpha=.31;c.strokeStyle=foam;c.lineWidth=2;
            c.beginPath();c.moveTo(0,12);c.bezierCurveTo(41,49,20,77,0,95);
            c.bezierCurveTo(-20,77,-41,49,0,12);c.stroke();
          }
        }else if(style===2){
          // Fossilised ribs embedded in a ruined court.
          c.save();c.rotate(-.63);c.strokeStyle=stone;c.fillStyle=stone;
          for(let j=0;j<22;j++){
            const v=j*12-126;
            c.globalAlpha=.47;c.fillRect(-6,v,12,10);
            if(j<5||j>15)continue;
            for(const sign of [-1,1]){
              const u=sign*(82-1.8*(j-9)**2);
              c.beginPath();c.moveTo(0,v);c.quadraticCurveTo(u,v-27,u+12*sign,v+19);
              c.lineWidth=5;c.stroke();
            }
          }
          c.beginPath();c.ellipse(0,-137,31,37,0,0,TAU);c.fill();
          c.fillStyle=world.base;c.globalAlpha=.88;
          for(const x of [-14,14]){c.beginPath();c.arc(x,-128,8,0,TAU);c.fill();}
          c.restore();
        }
        c.fillStyle=foam;c.globalAlpha=.53;c.font='58px serif';c.fillText(world.sigil,0,0);
        // Broken inlay and vines at the four inner corners.
        for(let k=0;k<4;k++){
          c.rotate(TAU/4);c.fillStyle=world.ink;
          for(let i=0;i<170;i++){
            const n=noise(97*k+i);
            c.globalAlpha=n*.41;c.fillText('v/ψ·+'[i%5],82+noise(i+824)*142,128+n*97);
          }
        }
      }));
      groundPrint(floor,x,z,24,24,64);
    }

    // Short, broken highlights under nearby attacks. Keep them out of the
    // bridge deck and below combat layers, including during an arena change.
    function reflections(map,world,shots,time,alpha){
      if(!map||!shots.length||alpha<=0||reduce.matches)return;
      ctx.save();
      const limit=Math.min(shots.length,32);
      for(let j=0,count=0;j<limit&&count<8;j++){
        const shot=shots[j],{x,z}=shot;
        const i=map.col(x);
        if(Math.abs(x-map.bank(i))>12||Math.abs(z-map.keepZ(map.row(z)))<DECK_HALF+.4)continue;
        const margin=map.width(z)*WATER_SCALE-Math.abs(x-map.river(i,z));
        if(margin<.25)continue;
        const p=project(x,WATER_Y,z);
        if(!p)continue;
        count++;
        const color=shot.evolved?'#fff6dd':inks[world.id][1];
        const radius=p.s*Math.min(margin,1.15),wave=Math.sin(time*7+x*3);
        glow(p,radius,color,.32*alpha);
        ctx.fillStyle=color;ctx.globalAlpha=.42*alpha;
        for(let k=0;k<4;k++){
          const length=(.9-.18*k)*radius;
          ctx.fillRect(p.x-length*.5+wave*(k-1.5)*radius*.11,p.y+k*radius*.14,length,1.5);
        }
      }
      ctx.restore();
    }
    function ground(map,world,focus,w,h,t){
      const time=reduce.matches?0:t,span=23*w/h+6;
      const x0=focus.x-span,x1=focus.x+span,z0=focus.z-33,z1=focus.z+19;
      const west=map.col(x0)-1,east=map.col(x1)+1,north=map.row(z0)-1,south=map.row(z1)+1;
      ctx.save();
      for(let j=north;j<=south;j++){
        const z=map.keepZ(j);
        if(z>=z0-5&&z<=z1+5)road(world,x0,x1,x=>map.east(j,x),false);
      }
      for(let i=west;i<=east;i++){
        const x=map.keepX(i),waterX=map.bank(i);
        if(x>=x0-6&&x<=x1+6)road(world,z0,z1,z=>map.south(i,z),true);
        if(waterX>=x0-14&&waterX<=x1+14)water(map,world,i,z0,z1,time);
        for(let j=north;j<=south;j++){
          const z=map.keepZ(j),bx=map.river(i,z);
          if(z<z0-12||z>z1+12)continue;
          if(Math.abs(bx-focus.x)<span+BRIDGE_LENGTH/2)bridge(world,bx,z,time);
          if(Math.abs(x-focus.x)<span+12)court(world,map.site(i,j));
        }
      }
      ctx.restore();
    }

    // Bake the relief once. The same stone courses wrap around the corner,
    // with shorter panels on the ends of the walls and the tower facets.
    function masonry(world,bays){
      return cached('stone:'+world.id+bays,()=>bitmap(96*bays,256,(c,w,h)=>{
        const [,foam,stone,lamp]=inks[world.id];
        c.fillStyle=world.base;c.fillRect(0,0,w,h);
        c.font='13px monospace';
        for(let j=0;j<16;j++)for(let i=-1;i<w/32;i++){
          const n=noise(117*j+i),x=i*32+(j%2)*16,y=j*16;
          c.globalAlpha=.07+.14*n;c.fillStyle=stone;c.fillRect(x,y,31,15);
          c.fillStyle=world.ink;c.globalAlpha=.12+.16*n;c.fillRect(x,y,30,1);
          if(n>.48)c.fillText(world.alphabet[Math.floor(10*n)]||'·',x+8,y+12);
        }
        const shade=c.createLinearGradient(0,0,0,h);
        shade.addColorStop(0,'#000000cc');shade.addColorStop(.24,'#00000011');
        shade.addColorStop(.64,'#00000033');shade.addColorStop(1,'#000000dd');
        c.globalAlpha=1;c.fillStyle=shade;c.fillRect(0,0,w,h);
        for(let i=0;i<bays;i++){
          c.save();c.translate(i*96+48,0);
          const arch=new Path2D('M-29 211V103Q-29 70 0 42Q29 70 29 103V211Z');
          c.strokeStyle=world.base;c.lineWidth=10;c.stroke(arch);
          c.strokeStyle=stone;c.lineWidth=3;c.globalAlpha=.55;c.stroke(arch);
          c.globalAlpha=.68;c.fillStyle=world.base;c.fill(arch);
          // A narrow lancet and a carved seal beneath the sill.
          c.fillStyle=stone;c.globalAlpha=.47;c.fillRect(-15,148,30,4);
          const slit=new Path2D('M-6 144V100L0 83L6 100V144Z');
          c.globalAlpha=.92;c.fillStyle=lamp;c.shadowColor=foam;c.shadowBlur=14;c.fill(slit);
          c.shadowBlur=0;c.fillStyle=world.base;c.fillRect(-7,110,14,4);
          c.fillStyle=stone;c.font='bold 22px serif';c.textAlign='center';c.fillText(world.sigil,0,187);
          c.restore();
        }
        for(let i=0;i<=bays;i++){
          const x=i*96;
          c.globalAlpha=.82;c.fillStyle=world.base;c.fillRect(x-9,0,20,h);
          c.globalAlpha=.36;c.fillStyle=stone;c.fillRect(x-8,20,12,h);
          c.globalAlpha=.66;c.fillRect(x-8,20,2,h);
          for(const y of [34,129,196])c.fillRect(x-10,y,18,4);
        }
        for(const y of [0,18,215,243]){
          c.globalAlpha=1;c.fillStyle=world.base;c.fillRect(0,y,w,13);
          c.globalAlpha=.36;c.fillStyle=stone;c.fillRect(0,y,w,9);
          c.globalAlpha=.76;c.fillRect(0,y,w,2);
        }
      }));
    }

    // Map a rectangular engraving onto the two triangles of a projected face.
    function panel(image,a,b,c,d,alpha){
      const w=image.width,h=image.height;
      function triangle(o,u,v,reverse){
        ctx.save();
        ctx.beginPath();ctx.moveTo(o.x,o.y);ctx.lineTo(u.x,u.y);ctx.lineTo(v.x,v.y);ctx.closePath();ctx.clip();
        ctx.transform((u.x-o.x)/w,(u.y-o.y)/w,(v.x-o.x)/h,(v.y-o.y)/h,o.x,o.y);
        if(reverse){ctx.translate(w,h);ctx.scale(-1,-1);}
        ctx.globalAlpha=alpha;ctx.drawImage(image,0,0);ctx.restore();
      }
      triangle(a,b,d,false);triangle(c,d,b,true);
    }

    // The roof is a cut-paper silhouette fitted to the projected octagonal drum.
    function roof(world,style){
      const [,foam,stone,lamp]=inks[world.id];
      return cached('roof:'+world.id+style,()=>bitmap(320,352,c=>{
        c.translate(160,0);c.lineJoin='round';c.lineCap='round';
        const shape=(d,fill,line=stone,weight=2)=>{
          const p=new Path2D(d);
          if(fill){c.fillStyle=fill;c.fill(p);}
          c.strokeStyle=line;c.lineWidth=weight;c.stroke(p);
        };
        const metal=c.createLinearGradient(-94,0,94,0);
        metal.addColorStop(0,world.base);metal.addColorStop(.28,world.shade);
        metal.addColorStop(.42,stone);metal.addColorStop(.46,world.shade);
        metal.addColorStop(.8,world.base);metal.addColorStop(1,world.shade);
        const dark=world.base;
        const mirror=draw=>{
          for(const sign of [-1,1]){c.save();c.scale(sign,1);draw();c.restore();}
        };
        if(style===0){
          shape('M0 148V13',null,lamp,4);
          shape('M2 19C45 5 66 44 132 18L106 51L130 70Q92 91 55 74Q23 61 2 72Z',world.shade,world.ink);
          shape('M3 25Q29 18 59 34M61 68Q93 80 119 69',null,foam);
          c.font='bold 34px serif';c.fillStyle=lamp;c.fillText(world.sigil,22,58);
        }else if(style===1){
          shape('M-18 134L0 8L18 134Z',metal);
          shape('M0 21L15 51L0 81L-15 51Z',dark,lamp,3);
        }else{
          shape('M-46 168L-56 68L-20 99L-7 54L9 99L40 72L36 168Z',metal);
        }
        if(world.id==='memory'){
          mirror(()=>{
            for(let j=0;j<5;j++){
              c.save();c.translate(-j*5,j*29);
              shape('M41 210Q49 133 146 67Q147 174 41 231Z',metal,foam,2.4);
              shape('M61 197Q103 155 134 99',null,stone);c.restore();
            }
          });
          shape('M-95 266Q-65 205 -43 201L0 86L43 201Q65 205 95 266L0 321Z',metal,foam);
          shape('M-39 277L0 99L39 277L0 311Z',dark,stone);
          shape('M0 142L10 204L29 219L10 225L0 271L-10 225L-29 219L-10 204Z',lamp,foam);
        }else if(world.id==='temple'){
          for(let j=0;j<3;j++){
            const y=92+j*58,w=55+j*31;
            shape('M0 '+y+'Q'+(w*.58)+' '+(y+78)+' '+w+' '+(y+45)+'L0 '+(y+105)+'L-'+w+' '+(y+45)+'Q-'+(w*.58)+' '+(y+78)+' 0 '+y+'Z',metal,world.ink,3);
            shape('M0 '+y+'v102',null,foam);
          }
          mirror(()=>shape('M102 264v33l-6 12 6 8 6-8-6-12',lamp,lamp));
        }else if(world.id==='blood'){
          mirror(()=>{
            shape('M22 273C144 239 154 123 109 59Q122 154 36 173Z',metal);
            for(let j=0;j<5;j++)shape('M23 '+(178+j*26)+'q64 -12 93 -58q-20 59 -93 73Z',metal);
          });
          shape('M-63 203Q-51 108 0 99Q51 108 63 203L46 261L22 272L17 311H-17L-22 272L-46 261Z',metal);
          mirror(()=>shape('M10 222L49 193Q41 245 10 222Z',dark,lamp,4));
          shape('M0 229L10 260H-10Z',dark);
        }else if(world.id==='woods'){
          mirror(()=>{
            shape('M19 266L91 135L78 62L105 122L138 79L112 157L146 140L106 187L55 280Z',metal);
            for(let j=0;j<4;j++)shape('M'+(106+j*5)+' '+(163-j*4)+'q-22 60 -6 '+(74+j*16),null,j%2?stone:world.ink,3);
          });
          shape('M0 92Q-48 233 -112 264L-70 259L-87 296L-53 275L-43 309L0 324L43 309L53 275L87 296L70 259L112 264Q48 233 0 92Z',metal);
          for(let i=-3;i<=3;i++)shape('M0 115Q'+i*9+' 233 '+i*26+' 274',null,stone);
        }else if(world.id==='ash'){
          shape('M-95 263L-123 93L-67 180L-48 113L-26 171L0 83L26 171L48 113L67 180L123 93L95 263L0 317Z',metal);
          mirror(()=>{
            shape('M26 203L107 130L75 233L46 257Z',dark,world.ink);
            shape('M40 232L94 160L66 221Z',lamp,lamp);
          });
          shape('M0 102L-10 177L5 197L-9 236',null,foam,4);
        }else{
          mirror(()=>{
            shape('M36 222Q111 120 148 156Q106 171 119 230L64 290Z',metal);
            shape('M65 206Q93 143 84 78M90 128L123 93M84 105L62 76',null,foam,5);
          });
          shape('M-99 267C-122 153 -26 165 0 87C26 165 122 153 99 267L0 321Z',metal,foam);
          for(let j=-2;j<=2;j++)shape('M0 102C'+j*10+' 171 '+j*54+' 157 '+j*41+' 270',null,foam,2);
        }
        shape('M-97 263L-47 292H47L97 263L88 290L44 319H-44L-88 290Z',dark,stone,3);
        c.shadowBlur=12;c.shadowColor=foam;
        shape('M0 248L31 285L0 332L-31 285Z',dark,lamp,3);
        c.fillStyle=lamp;c.textAlign='center';c.font='bold 36px serif';c.fillText(world.sigil,0,298);
      }));
    }

    function rampart(b,focus,world,time,integrity=1){
      if(!b.front)return;
      const {x,z,sx,sz,inner,outer,gapX,gapZ,style}=b.corner;
      const [,foam,stone,lamp]=inks[world.id],height=b.height*.78;
      const at=(u,v,y=0)=>project(x+sx*u,y,z+sz*v);
      const points=[[gapX,inner],[inner,inner],[inner,gapZ],[outer,gapZ],[outer,outer],[gapX,outer]];
      const base=points.map(([u,v])=>at(u,v)),top=points.map(([u,v])=>at(u,v,height));
      if(!top.every(Boolean)||!base.every(Boolean))return;
      const hero=project(focus.x,0,focus.z);
      function opacity(shape){
        if(!hero)return 1;
        const xs=shape.map(p=>p.x),ys=shape.map(p=>p.y);
        const dx=Math.max(Math.min(...xs)-hero.x,hero.x-Math.max(...xs),0);
        const dy=Math.max(Math.min(...ys)-hero.y,hero.y-hero.s*2-Math.max(...ys),0);
        return .98-.72*clamp(1-Math.max(dx,dy)/(hero.s*1.35));
      }
      const solid=(p,color,a)=>path(p,color,a,1,true);
      const outline=(p,color,a,w=1)=>path([...p,p[0]],color,a,w);
      // All footprints have the same winding in the mirrored local quadrant.
      function sides(bottom,lid,alpha,bays){
        for(let j=0;j<bottom.length;j++){
          const k=(j+1)%bottom.length,a=bottom[j],d=bottom[k],c=lid[k];
          if(((d.x-a.x)*(c.y-a.y)-(d.y-a.y)*(c.x-a.x))*sx*sz<=0)continue;
          const face=[lid[j],c,d,a];
          if(bays)panel(masonry(world,bays[j]),...face,alpha);
          else solid(face,world.base,alpha);
          const light=(a.x-d.x)*.42+(d.y-a.y)*.8;
          solid(face,light>0?stone:world.base,alpha*(light>0?.13:.43));
          path([a,lid[j],c],stone,.55*alpha,1.1);
        }
      }
      ctx.save();
      const alpha=opacity([...base,...top])*integrity;
      const shadow=points.map(([u,v])=>at(u+.72*sx,v+.46*sz));
      solid(shadow,'#010106',.56*alpha);
      solid(base,world.base,.86);outline(base,stone,.72);
      sides(base,top,alpha,points.map(([u,v],j)=>{
        const [u1,v1]=points[(j+1)%6];
        return Math.max(1,Math.round((Math.abs(u-u1)+Math.abs(v-v1))/1.85));
      }));
      solid(top,world.base,alpha);solid(top,stone,.25*alpha);outline(top,stone,alpha,1.6);

      // Paving, inner coping, and individual solid merlons on both wings.
      const blocks=[];
      for(let side=0;side<2;side++){
        const along=(u,v,h=0)=>side?at(v,u,height+h):at(u,v,height+h);
        const start=side?gapZ:gapX,end=inner+.24;
        const count=Math.ceil((end-start)/1.14),step=(end-start)/count;
        path([along(start,inner+.18),along(end,inner+.18)],stone,.72*alpha,2);
        path([along(start,outer-.56),along(end,outer-.56)],world.base,.8*alpha,2);
        for(let j=0;j<count;j++){
          const u=start+j*step;
          path([along(u,inner+.18),along(u,outer-.54)],world.base,.86*alpha,1.5);
          path([along(u+.04,inner+.18),along(u+.04,outer-.54)],stone,.32*alpha);
          const shape=[[u,outer-.56],[u+step*.67,outer-.56],[u+step*.67,outer],[u,outer]];
          if(side)shape.reverse();
          const rise=style===2?.32+.54*noise(j+side*51):.7;
          blocks.push({bottom:shape.map(([a,b])=>along(a,b)),lid:shape.map(([a,b])=>along(a,b,rise))});
        }
      }
      blocks.sort((a,b)=>a.bottom[0].y-b.bottom[0].y);
      for(const {bottom,lid} of blocks){
        sides(bottom,lid,alpha);
        solid(lid,world.base,alpha);solid(lid,stone,.45*alpha);outline(lid,stone,.88*alpha);
      }

      // Stack a stepped plinth, eight window bays and a flared cornice.
      const mid=(outer+inner)*.5;
      const ring=(r,h)=>Array.from({length:8},(_,k)=>{
        const angle=(k+.5)*TAU/8;
        return at(mid+Math.cos(angle)*r,mid+Math.sin(angle)*r,height+h);
      });
      const rise=style===1?3.2:style===2?2.25:2.7;
      const foot=ring(1.47,0),sill=ring(1.26,.36),eaves=ring(1.26,rise),lip=ring(1.53,rise+.36);
      const peak=at(mid,mid,height+rise+.36);
      if(peak&&[...foot,...sill,...eaves,...lip].every(Boolean)){
        const xs=lip.map(p=>p.x),r=(Math.max(...xs)-Math.min(...xs))*.5;
        const w=r*3.12,h=w*1.1,left=peak.x-w/2,y0=peak.y-h*.78;
        const fade=opacity([...foot,{x:left,y:y0},{x:left+w,y:y0}])*integrity;
        sides(foot,sill,fade);outline(sill,stone,.74*fade);
        sides(sill,eaves,fade,Array(8).fill(1));
        sides(eaves,lip,fade);solid(lip,world.base,fade);outline(lip,stone,fade,1.6);
        ctx.globalAlpha=fade;ctx.drawImage(roof(world,style),left,y0,w,h);
      }

      const t=reduce.matches?0:time;
      for(const [u,v] of [[gapX+.5,mid],[mid,gapZ+.5]]){
        const p=at(u,v,height),q=at(u,v,height+.74);
        if(!p||!q)continue;
        const size=p.s*.16,flicker=(.9+.1*Math.sin(t*7+b.seed)+.08*Math.sin(t*15+p.s))*lampStrength(t,b.seed);
        path([p,q],world.base,alpha,size*1.35);path([p,q],stone,alpha,size*.43);
        glow(q,p.s*1.42,lamp,alpha*.67*flicker);
        solid([{x:q.x-size,y:q.y},{x:q.x,y:q.y-size*2.6*flicker},
               {x:q.x+size,y:q.y},{x:q.x,y:q.y+size}],lamp,alpha);
        path([{x:q.x-size*1.4,y:q.y+size},{x:q.x+size*1.4,y:q.y+size}],foam,alpha,2);
      }
      ctx.restore();
    }

    // Light and haze are composited before actors, telegraphs and projectiles.
    function atmosphere(world,focus,w,h,t,load){
      const time=reduce.matches?0:t,[,foam,,lamp]=inks[world.id];
      const mist=cached('mist'+world.id,()=>bitmap(384,132,c=>{
        // Several scales of soft billows, rendered once per palette.
        for(let i=0;i<64;i++){
          const x=52+noise(i*101)*280,y=43+noise(i*37)*46,r=19+noise(i+17)*28;
          const g=c.createRadialGradient(x,y,0,x,y,r);
          g.addColorStop(0,foam+'3c');g.addColorStop(1,foam+'00');
          c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
        }
      }));
      ctx.save();
      const spread=22*w/h+13,drift=time*.33;
      for(let j=Math.floor((focus.z-32)/12);j<=(focus.z+20)/12;j++){
        for(let i=Math.floor((focus.x-spread-drift)/21);i<=(focus.x+spread-drift)/21;i++){
          const seed=Math.imul(i,2069)^Math.imul(j,5041),n=noise(seed);
          const x=i*21+drift+n*15,z=j*12+noise(seed+1)*11;
          const p=project(x,0,z);
          if(!p||p.y< -h*.2||p.y>h*1.25)continue;
          const size=p.s*(23+11*n);
          ctx.globalAlpha=(world.id==='woods'?.25:.14)*(.8+.2*Math.cos(time*.4+j+n));
          ctx.drawImage(mist,p.x-size*.5,p.y-size*.14,size,size*.29);
          if(load>150)continue;
          for(let k=0;k<6;k++){
            const offset=noise(seed+k+19),u=(offset*6+time*.29)%1;
            const q=project(x+(offset-.5)*17+Math.sin(k+time)*.53,.5+u*2,z+noise(seed-k-91)*6-3);
            if(!q||q.x<0||q.x>w||q.y<0||q.y>h)continue;
            const strength=Math.sin(u*Math.PI);
            glow(q,q.s*(world.id==='woods'?.7:.34),lamp,strength*.46);
            ctx.globalAlpha=strength*.84;ctx.fillStyle=lamp;
            ctx.fillRect(q.x,q.y,2,world.id==='ash'?3.6:2);
          }
        }
      }
      const p=project(focus.x,0,focus.z);
      if(p)glow(p,p.s*6,lamp,.095);
      ctx.restore();
    }
    return {ground,reflections,rampart,atmosphere,setOmen};
  }
  return {plan,create,detour};
})();
