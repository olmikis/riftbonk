// Geography belongs to the seed, not to the reality. Only the masonry
// returned by walls() enters collision detection. All other layers are ink.
const RiftLandscape=(()=>{
  'use strict';
  const TAU=Math.PI*2, STEP=80,clamp=x=>Math.max(0,Math.min(1,x));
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
    return {col,row,bank,keepX,keepZ,river,width,east,south,site,walls,reserved};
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
  const titles={
    temple:'МОНАСТЫРЬ НУЛЯ',blood:'КОСТЯНАЯ ТВЕРДЫНЯ',woods:'ЛЕСНОЕ КАПИЩЕ',
    ash:'ЗАМОК ПЕПЕЛЬНОГО КОРОЛЯ',ocean:'ЗАТОНУВШАЯ ЦИТАДЕЛЬ',memory:'НЕБЕСНЫЙ ДВОРЕЦ'
  };
  function create(ctx,bitmap,noise,project){
    const cache=new Map(),reduce=matchMedia('(prefers-reduced-motion: reduce)');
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
    function water(plan,world,i,lo,hi,time){
      const [deep,foam,stone]=inks[world.id],rows=[];
      const tuft=cached('bank'+world.id,()=>bitmap(80,53,c=>{
        c.font='bold 11px monospace';
        for(let j=0;j<50;j++){
          c.fillStyle=j%4?world.ink:stone;c.globalAlpha=.2+.65*noise(j*15);
          c.fillText('‖/v|⋅'[j%5],noise(j+8)*71,10+noise(j+102)*38);
        }
      }));
      for(let k=Math.floor(lo*3);k<=Math.ceil(hi*3);k++){
        const z=k/3,x=plan.river(i,z),width=plan.width(z),p=project(x,0,z),q=project(x+width,0,z);
        if(!p||!q)continue;
        rows.push({x:p.x,y:p.y,dx:q.x-p.x,dy:0,z});
      }
      ribbon(rows,1.23,world.base,.8);ribbon(rows,1.08,stone,.33);
      ribbon(rows,1.02,foam,.5);ribbon(rows,1,deep,1);
      ribbon(rows,.78,world.base,.33);ribbon(rows,.41,world.base,.25);
      for(const side of [-1,1]){
        const edge=rows.map(({x,y,dx,z})=>({x:x+side*dx*(.92+.023*Math.sin(z*3+time)),y}));
        path(edge,foam,.4,1.25);
        for(let k=0;k<rows.length;k++){
          const p=rows[k],seed=Math.round(p.z*3)*293+side*132,n=noise(seed);
          const x=p.x+side*p.dx*(.95+n*.22),y=p.y,s=p.dx*.27;
          ctx.globalAlpha=.72;
          if(n>.53)ctx.drawImage(tuft,x-s*.47,y-s*.53,s,s*.66);
          else{
            ctx.fillStyle=stone;ctx.fillRect(x,y,s*n*.55,1+s*n*.27);
            ctx.fillStyle=world.base;ctx.fillRect(x,y+s*n*.24,s*n*.66,1+s*n*.14);
          }
        }
      }
      // Moving lines cling to the bend of the river, including off-screen.
      ctx.beginPath();
      for(let j=0;j<15;j++){
        const speed=.66+noise(70+j)*.9,shift=time*speed,offset=(j-7)/8.4;
        for(let k=Math.floor((lo-shift)/1.65);k<=(hi-shift)/1.65;k++){
          const n=noise(k*149+j*197);
          if(n<.23)continue;
          const z=k*1.65+n+shift,d=offset+.04*Math.sin(z*3+time+j);
          const a=project(plan.river(i,z)+d*plan.width(z),0,z),end=z+.21+n*.69;
          const b=project(plan.river(i,end)+d*plan.width(end),0,end);
          if(a&&b){ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);}
        }
      }
      ctx.globalAlpha=.26;ctx.lineWidth=1;ctx.strokeStyle=foam;ctx.stroke();
      const glyphs=cached('ripples'+world.id,()=>bitmap(70,24,c=>{
        c.fillStyle=foam;c.font='bold 13px monospace';c.fillText('~ ≈∿',3,11);c.fillText('· ≋  ~',12,22);
      }));
      for(let k=Math.floor(lo-time);k<=hi-time;k++){
        const z=k+time,n=noise(k*121);
        const p=project(plan.river(i,z)+(n-.5)*plan.width(z)*1.38,0,z);
        if(!p)continue;
        ctx.globalAlpha=.36+.22*Math.cos(time*2+n*14);
        ctx.drawImage(glyphs,p.x-p.s*.9,p.y,p.s*2.3,p.s*.89);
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
    function bridge(world,x,z,time){
      const [,foam,stone,lamp]=inks[world.id];
      const deck=cached('bridge'+world.id,()=>bitmap(512,160,c=>{
        c.fillStyle='#010205bf';c.fillRect(12,8,488,152);
        c.fillStyle=world.base;c.fillRect(0,3,512,140);
        c.font='12px monospace';
        for(let k=0;k<20;k++)for(let j=0;j<5;j++){
          const u=k*26-(j%2)*10,v=16+j*23;
          c.fillStyle=stone;c.globalAlpha=.18+noise(k*19+j)*.23;c.fillRect(u,v,24,21);
          c.globalAlpha=.58;c.fillText('≡·',u+5,v+15);
        }
        for(const v of [6,132]){
          c.globalAlpha=.9;c.fillStyle=stone;c.fillRect(0,v,512,4);
          for(let k=0;k<512;k+=26)c.fillRect(k,v-3,19,10);
        }
      }));
      groundPrint(deck,x,z,15,5,16);
      for(const a of [-1,1])for(const b of [-1,1]){
        const p=project(x+a*5.87,0,z+b*2);
        if(!p)continue;
        ctx.globalAlpha=1;ctx.fillStyle=world.base;
        ctx.fillRect(p.x-p.s*.19,p.y-p.s*.71,p.s*.38,p.s*.87);
        glow(p,p.s*1.7,foam,.29);p.y-=p.s*.73;
        glow(p,p.s*.91,lamp,.72+.16*Math.sin(5*time+a+b*3));
        ctx.globalAlpha=1;ctx.fillStyle=lamp;ctx.fillRect(p.x-1.6,p.y-3,3.2,6);
      }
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
        c.font='bold 11px monospace';c.fillStyle=stone;c.fillText(titles[world.id],0,151);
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

    let lastPlan,lastStep=0,wakes=[];
    // Short, broken highlights under nearby attacks. Keep them out of the
    // bridge deck and below combat layers, including during an arena change.
    function reflections(map,world,shots,time,alpha){
      if(!map||!shots.length||alpha<=0||reduce.matches)return;
      ctx.save();
      const limit=Math.min(shots.length,32);
      for(let j=0,count=0;j<limit&&count<8;j++){
        const shot=shots[j],{x,z}=shot;
        const i=map.col(x);
        if(Math.abs(x-map.bank(i))>12||Math.abs(z-map.keepZ(map.row(z)))<2.6)continue;
        const margin=map.width(z)-Math.abs(x-map.river(i,z));
        if(margin<.25)continue;
        const p=project(x,0,z);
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
          if(Math.abs(bx-focus.x)<span+8)bridge(world,bx,z,time);
          if(Math.abs(x-focus.x)<span+12)court(world,map.site(i,j));
        }
      }
      if(lastPlan!==map){lastPlan=map;wakes=[];lastStep=-1;}
      const i=map.col(focus.x),z=focus.z,rx=map.river(i,z),cross=map.keepZ(map.row(z));
      if(!reduce.matches&&focus.moving&&t-lastStep>.17&&Math.abs(focus.x-rx)<map.width(z)&&Math.abs(z-cross)>2.45){
        wakes.push({x:focus.x,z,time:t});lastStep=t;
      }
      while(wakes.length&&t-wakes[0].time>1)wakes.shift();
      const foam=inks[world.id][1];
      for(const wake of wakes){
        const age=t-wake.time,p=project(wake.x,0,wake.z+age*.32);
        if(!p)continue;
        const r=p.s*(.21+age*1.5);
        ctx.globalAlpha=(1-age)*.6;ctx.strokeStyle=foam;ctx.lineWidth=1.25;
        ctx.beginPath();ctx.ellipse(p.x,p.y,r,r*.69,0,0,TAU);ctx.stroke();
        if(age<.48)for(let k=0;k<6;k++){
          const a=k*TAU/6;
          ctx.fillStyle=foam;ctx.fillRect(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r*.69-Math.sin(age*6.5)*p.s*.44,2,3);
        }
      }
      ctx.restore();
    }

    function tower(world,style){
      const [,foam,stone,lamp]=inks[world.id];
      return cached('crest'+world.id+style,()=>bitmap(196,340,c=>{
        c.translate(98,0);c.lineJoin='round';
        function shape(d,fill,color=stone,width=2){
          const p=new Path2D(d);
          if(fill){c.fillStyle=fill;c.fill(p);}
          c.strokeStyle=color;c.lineWidth=width;c.stroke(p);
        }
        // Tall arched windows and a second course of engraved stone.
        const dark=world.base;
        const relief=bitmap(120,120,g=>{
          g.fillStyle=dark;g.fillRect(0,0,120,120);
          g.font='bold 11px monospace';
          for(let i=0;i<200;i++){
            g.globalAlpha=.16+noise(i+31)*.59;g.fillStyle=i%4?stone:world.ink;
            g.fillText('8%O#X:|+/%'[Math.floor(noise(i)*10)],i%20*6,Math.floor(i/20)*12+10);
          }
        });
        const print=c.createPattern(relief,'repeat');
        const slit=(x,y)=>{
          c.save();c.translate(x,y);
          shape('M-10 34V2Q-8 -11 0 -19Q8 -11 10 2V34Z',dark);
          shape('M0 25V-5 M-5 5H5',null,lamp,3);c.restore();
        };
        shape('M-75 294L-54 165H54L75 294L81 315L0 335L-81 315Z',print);
        shape('M-79 292L0 310L79 292M-67 269L0 286L67 269M-53 166V282M53 166V282',null,stone,3);
        shape('M-76 178L-80 126H78L75 178L0 202Z',print);
        shape('M-77 176L0 194L77 176M0 194V282',null,dark,7);
        slit(-28,222);slit(28,222);
        if(style===0){
          for(let x=-78;x<70;x+=32)shape('M'+x+' 135v-30h19v30',print);
          shape('M-5 155V15H1V155',print);
          shape('M1 22Q39 36 83 21L63 48L78 62L34 82L47 65L1 73Z',world.id==='ash'?'#6c1b19':world.shade);
          c.fillStyle=lamp;c.font='bold 26px serif';c.fillText(world.sigil,13,57);
        }else if(style===1){
          shape('M-85 135L-46 60L-43 110L0 5L41 106L53 64L85 135L0 158Z',print);
          slit(0,98);
          c.strokeStyle=lamp;c.lineWidth=2;c.beginPath();c.arc(0,107,21,0,TAU);c.stroke();
          for(let k=0;k<8;k++){
            c.save();c.translate(0,107);c.rotate(k*TAU/8);
            shape('M0 5 Q9 13 0 20 Q-9 13 0 5Z',world.shade,lamp,1);
            c.restore();
          }
        }else{
          shape('M-69 133L-62 73L-36 107L-6 97L-16 56L19 91L54 43L63 129Z',print);
          shape('M-64 152L-26 128L-37 183L3 163L31 198',null,dark,9);
        }
        c.textAlign='center';c.font='bold 29px serif';c.fillStyle=lamp;c.fillText(world.sigil,0,173);
        for(const sign of [-1,1]){
          c.save();c.scale(sign,1);
          if(world.id==='blood'){
            for(let j=0;j<4;j++)shape('M34 '+(154+j*33)+'q38 -54 54 -39q-40 21 -54 54Z',print);
            shape('M56 133Q108 98 72 26Q84 82 40 104Z',print);
          }else if(world.id==='woods'||world.id==='ocean'){
            for(let j=0;j<16;j++){
              c.globalAlpha=.5+noise(j)*.5;
              const x=14+noise(j+716)*66;
              shape('M'+x+' 166q-31 -66 13 -121l-1 35m-33 42l-13 -44',null,j%4?world.shade:foam,1+noise(j)*5);
              shape('M'+x+' 171q-19 41 2 '+(18+noise(j+823)*101),null,world.ink,1.5);
            }
          }else if(world.id==='memory'){
            for(let j=0;j<5;j++)shape('M43 149Q44 99 90 '+(37+j*20)+'Q95 115 43 171Z',print);
          }else{
            shape('M50 157L71 157L69 252L60 229L50 254Z',world.shade);
            shape('M61 165V212 M53 181H68',null,lamp);
          }
          c.restore();
        }
      }));
    }

    function rampart(b,focus,world,time){
      if(!b.front)return;
      const {x,z,sx,sz,inner,outer,gapX,gapZ,style}=b.corner;
      const [,foam,stone,lamp]=inks[world.id],height=b.height;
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
      const pattern=cached('wall'+world.id,()=>ctx.createPattern(bitmap(144,144,c=>{
        c.fillStyle=world.base;c.fillRect(0,0,144,144);c.font='bold 11px monospace';
        for(let i=0;i<12;i++){
          for(let j=0;j<6;j++){
            const l=j*24-(i%2)*12;
            c.globalAlpha=noise(i*61+j)*.24;c.fillStyle=stone;c.fillRect(l,i*12,23,11);
          }
          for(let j=0;j<24;j++){
            c.globalAlpha=noise(i*13+j)*.55;c.fillText('@%8x|/0:'[j%8],j*6,i*12+10);
          }
        }
      }),'repeat'));
      ctx.save();
      path(base,'#020206',.9,1,true);path(base,stone,.83);
      // Paint only camera-facing planes, then the continuous L-shaped parapet.
      const alpha=opacity([...base,...top]);
      for(let j=0;j<6;j++){
        const k=(j+1)%6,a=base[j],d=base[k],c=top[k];
        if(((d.x-a.x)*(c.y-a.y)-(d.y-a.y)*(c.x-a.x))*sx*sz<=0)continue;
        const side=[a,d,c,top[j],a];
        path(side,pattern,alpha,1,true);path(side,stone,.58*alpha);
      }
      path(top,pattern,alpha,1,true);path(top,stone,.22*alpha,1,true);
      path([...top,top[0]],stone,alpha,1.65);
      for(const side of [0,1]){
        const gap=side?gapZ:gapX;
        for(let k=0;k<6;k++){
          const u=gap+.22+k*(outer-gap-.52)/6;
          const p=side?at(outer-.38,u,height):at(u,outer-.38,height);
          const size=p.s*.66;
          ctx.globalAlpha=alpha;ctx.fillStyle=world.base;
          ctx.fillRect(p.x-size*.5,p.y-size,size,size*1.22);
          ctx.fillStyle=stone;ctx.fillRect(p.x-size*.5,p.y-size,size,2);
        }
      }
      const foot=at(8.96,9.7),tw=foot.s*6.6,th=foot.s*(style===1?11.8:10.3);
      const crestAlpha=opacity([{x:foot.x-tw*.5,y:foot.y-th},{x:foot.x+tw*.5,y:foot.y}]);
      ctx.globalAlpha=crestAlpha;
      ctx.drawImage(tower(world,style),foot.x-tw*.5,foot.y-th,tw,th);
      const t=reduce.matches?0:time;
      for(const p of [at(gapX+.42,8.85,height),at(8.85,gapZ+.42,height)]){
        const flicker=.88+.12*Math.sin(t*7+b.seed)+.08*Math.sin(t*15+p.s);
        glow(p,p.s*1.65,lamp,alpha*.76*flicker);
        ctx.fillStyle=lamp;ctx.globalAlpha=alpha;ctx.fillRect(p.x-2,p.y-p.s*.3,4,p.s*.44);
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
    return {ground,reflections,rampart,atmosphere};
  }
  return {plan,create,detour};
})();
