// Environment art is independent of the simulation. The same footprint can
// carry any of the six prints, without moving cover during a reality change.
const RiftScenery=(()=>{
  'use strict';
  const TAU=Math.PI*2;
  const palettes={
    // undergrowth, tips, masonry, light, ground marks, relief alphabet
    temple: ['#185341','#65ad87','#989d97','#9cdbff','/\\|v\'`','%#o0O@8:;+=/\\'],
    blood:  ['#732237','#da5960','#d3ac93','#ff7555','Y|/\\:','()o8@Y|/:%'],
    woods:  ['#205337','#8ab257','#a8ae85','#d9ff89','vψ/|∴','%Yw8o@#;:†'],
    ash:    ['#6c3225','#c85a31','#b49778','#ffbe55','/†v·:','X#%8/|=:+-'],
    ocean:  ['#0b515e','#3ea7ac','#7aaeba','#81f9ed','~≈/∿','/\\%oO8::≈'],
    memory: ['#4c505a','#a7aaaf','#c9c3ac','#fff4ba','/\\|,·','@O8%+;:o*']
  };
  const clamp=x=>Math.max(0,Math.min(1,x));

  // Seamless low-frequency fields leave dark clearings between patches.
  // Bake the fine marks once, in the same perspective texture as the sigils.
  function cover(c,n,world,noise){
    const [leaf,tip,stone,light,marks]=palettes[world.id];
    const sea=world.id==='ocean';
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
      if(r>.976||i%4===0){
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
    const large=kind==='landmark';
    return bitmap(large?360:180,large?480:240,c=>{
      if(large)c.scale(2,2);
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
      function antlers(){
        mirror(()=>{
          line('M8 105 Q79 77 57 11 M44 73 Q81 60 81 35 M51 70 Q37 57 39 21 M50 63 L23 47 L19 27',dark,12);
          line('M8 105 Q79 77 57 11 M44 73 Q81 60 81 35 M51 70 Q37 57 39 21 M50 63 L23 47 L19 27',stone,5);
          line('M39 54v44',tip,1);
          path('M39 94l4 9 -4 9 -4 -9Z',leaf,light);
        });
        slab('M55 91 L90 78 L125 91 L117 131 L102 138 L96 189 H84 L77 138 L63 131Z');
        mirror(()=>{path('M6 128 L27 105 L23 126Z',dark,stone);glow(16,119,15);});
        line('M89 141V181',dark,3);
      }
      function effigy(){
        line('M90 206 L92 95 M57 205 L111 111 M121 205 L74 103',leaf,12);
        slab('M18 184 Q85 170 158 187 L152 214 H21Z');
        antlers();
        for(const x of [35,46,124,141]){
          const y=163+rand()*19;
          line('M'+x+' 191 V'+y,stone,4);glow(x,y,15);
        }
      }
      function twistedTree(){
        mirror(side=>{
          const bend=side===1?10:29;
          slab('M-8 197 Q-34 124 17 88 L38 41 L40 4 L48 55 L31 77 L73 57 L78 27 L82 64 L28 97 Q-14 145 22 183 L64 212 L30 208 L53 225Z');
          line('M19 157L41 94 L70 79 M-13 161 L15 118 L34 45 L25 '+bend,leaf,5);
          for(let k=0;k<11;k++){
            const x=32+rand()*42,y=94-(x-32)*.53;
            line('M'+x+' '+y+'q-8 17 -4 '+(rand()*51+14),rand()>.4?leaf:tip,1.3);
          }
          line('M65 70v64',stone);
          path('M65 127l6 10 -6 11 -6 -11Z',dark,tip);
          glow(65,137,17);
        });
        path('M70 196Q59 152 94 124Q120 174 99 196Z',dark,leaf,4);
        glow(90,168,26);
      }
      function hut(){
        slab('M30 115 H152 L143 217 H31Z');
        slab('M5 137 L43 85 L85 14 Q114 68 174 126 L151 120 L158 148 L117 119 L80 114 L46 129 L50 110Z');
        line('M20 120L86 29L159 123 M95 38L111 12 M86 39L61 18',leaf,6);
        path('M68 217V153Q90 126 109 155V217Z',dark,stone);
        mirror(()=>{line('M47 132V199 M23 166 H55',tip);glow(41,160,20);});
        glow(84,181,31);
      }
      function sword(){
        slab('M79 19L90 5L101 19L96 66H84Z M26 55L90 68L158 55L143 83L94 78L88 191L74 167L76 81L37 83Z');
        line('M86 89L82 155',light,2);
        slab('M13 225L36 181L61 174L112 164L148 183L165 223Z');
        line('M50 214L65 196L60 188L94 170 M112 172L121 197L142 203',tip,3);
        glow(91,70,19);
      }
      function banner(){
        slab('M70 214L85 33H95L109 216Z');
        path('M27 50 H155L142 168L123 151L116 186L89 162L69 198L47 148L27 165Z','#441716',stone);
        line('M18 44H165 M90 19V48',stone,7);
        line('M65 102L58 75L78 91L90 66L102 91L122 74L115 102Z M73 109H109',light,3);
        line('M48 51L50 144 M133 52L125 141 M64 127L69 187',leaf,3);
        glow(90,25,24);plinth(204);
      }
      function king(){
        slab('M38 207L53 125L26 75L37 52L68 38L75 16H106L111 38L153 54L160 85L132 112L147 209Z');
        line('M67 43L89 67L112 42 M42 79L98 124L129 72 M68 121L46 194 M108 136L119 207',dark,10);
        line('M68 46L90 70L112 46 M62 26L113 29 M34 68L74 98L137 84',tip,3);
        slab('M66 74L138 91L129 156L96 185L56 139Z');
        line('M77 130L72 106L89 114L98 96L111 115L124 103L113 131Z',light,3);
        line('M38 94L27 212 M14 108L57 118',stone,6);
        glow(95,29,25);plinth();
      }
      function pyre(){
        ruin();
        for(let i=0;i<8;i++){
          const x=39+i*14,y=173+rand()*33;
          path('M'+x+' '+y+'q-13 -21 3 -56q-1 19 8 24l4 -8q8 23 -15 40Z',shade,tip);
          glow(x+4,y-15,19);
        }
        line('M32 211L128 168 M109 210L39 167',dark,12);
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

      // Three compositions per world. Reuse local stonework and foliage for
      // scale, with a different silhouette visible above the surrounding trees.
      function inset(draw,x,y,scale,tilt=0){
        c.save();c.translate(x,y);c.rotate(tilt);c.scale(scale,scale);c.translate(-90,-222);draw();c.restore();
      }
      function landmark(){
        const id=world.id;
        if(id==='temple'){
          if(variant===0){
            plinth(208);
            for(let j=-1;j<=1;j++){
              c.save();c.translate(90+j*56,12+Math.abs(j)*58);c.scale(j?.55:1,j?.64:1);
              slab('M0 0L25 37L21 146L0 179L-21 146L-25 37Z');
              line('M0 0V179M-24 37L0 52L24 37M-21 146L0 131L21 146',light);
              line('M0 60L12 87L0 115L-12 87Z',light,3);glow(0,87,27);c.restore();
            }
          }else if(variant===1){
            inset(ruin,98,220,.94);inset(column,40,217,.76);inset(column,142,219,.8);
            slab('M9 65L49 32L72 45L95 6L122 42L166 28L156 67Z');
            slab('M48 143Q66 136 68 96Q90 60 112 96Q115 136 132 143L90 152Z');
            line('M90 64V87M63 125Q90 134 117 125M51 140H129',light,3);glow(90,155,27);
          }else{
            plinth();path('M21 99A69 69 0 1 0 159 99A69 69 0 1 0 21 99',dark);
            for(const r of [36,56,70,78])ring(90,99,r,r===56?light:stone);
            for(let j=0;j<24;j++){
              c.save();c.translate(90,99);c.rotate(j*TAU/24);
              line(j%3?'M0 59V65':'M0 42V70',j%3?stone:light,2);c.restore();
            }
            path('M82 71Q48 109 96 128Q72 100 82 71Z',stone,light);
            mirror(()=>slab('M29 151L54 174L39 211H13Z'));
          }
        }else if(id==='blood'){
          if(variant===0){
            mirror(()=>{
              for(let j=0;j<6;j++){
                c.save();c.translate(0,j*26);
                line('M8 80Q74 73 69 20',stone,5);line('M7 80Q56 74 66 40',tip,2);c.restore();
              }
            });
            line('M84 95Q93 32 120 31M96 72Q55 67 62 12M113 88Q137 55 155 67',shade,17);
            path('M90 176C9 117 50 43 90 82C133 37 164 112 90 176Z','#690e24',stone,3);
            line('M90 82L78 108L98 137L90 172M78 108L60 100M98 137L118 115V94',tip,3);
            glow(90,112,44);plinth(204);
          }else if(variant===1){
            inset(arch,90,222,.95);
            mirror(()=>slab('M42 216L49 73L62 13L78 74L81 211Z'));
            inset(skull,90,164,.48);inset(ribs,90,228,.55);
          }else{
            inset(skull,90,205,.74);
            mirror(()=>{
              for(let j=0;j<10;j++){
                c.save();c.translate(80-j*6,18+j*21);c.rotate(.3);c.scale(j%2?.54:1,1.56);
                ring(0,0,9,dark,8);ring(0,0,9,stone,4);c.restore();
              }
            });plinth(202);
          }
        }else if(id==='woods'){
          if(variant===0){
            twistedTree();
            slab('M53 88L76 105L91 79L108 103L127 86L112 157L92 188L64 153Z');
            line('M61 112L82 123L74 126Z M119 112L98 123L106 126Z',light,4);
            line('M77 149L90 135L103 149L90 178Z',dark,5);glow(90,153,24);
          }else if(variant===1){
            ring(90,99,69,leaf,5);ring(90,99,62,light,1.5);
            c.save();c.translate(90,99);
            for(let j=0;j<5;j++){c.rotate(TAU/5);line('M0 -65L38 53',stone,2);glow(0,-65,15);}
            c.restore();inset(effigy,90,222,.6);
          }else{
            inset(hut,111,148,.59,.09);inset(hut,46,192,.51,-.14);inset(hut,119,229,.67,.06);
            inset(cypress,24,222,.43);
          }
        }else if(id==='ash'){
          if(variant===0){
            slab('M26 201V73L11 28L57 62L90 6L123 62L169 28L154 73V201Z');
            inset(king,90,194,.58);
            mirror(()=>slab('M39 218L32 147L68 149L77 218Z'));
            line('M63 52L90 21L117 52',light,3);glow(90,48,30);plinth(204);
          }else if(variant===1){
            inset(banner,107,167,.71,.18);
            for(let j=0;j<7;j++)inset(sword,21+j*22,183+rand()*43,.24+rand()*.32,rand()-.5);
          }else{
            inset(column,127,178,.76,.14);inset(ruin,72,187,.81);inset(pyre,90,231,.83);
          }
        }else if(id==='ocean'){
          if(variant===0){
            inset(wreck,48,155,.53,-.19);inset(wreck,125,183,.55,.3);inset(wreck,81,233,.73,-.13);
          }else if(variant===1){
            line('M144 13Q10 51 84 190',stone,9);
            for(let j=0;j<8;j++){
              c.save();c.translate(122-57*Math.sin(.43+j*.34),28+j*17);c.rotate(-.8+j*.14);
              line('M-51 26Q-49 -10 0 0Q49 -10 51 26',dark,9);
              line('M-51 26Q-49 -10 0 0Q49 -10 51 26',stone,4);c.restore();
            }
            inset(skull,96,233,.49);
          }else{
            slab('M42 212L69 63H111L138 212Z M56 64V36L90 10L124 36V64Z');
            line('M54 184L126 151M61 142L119 115M65 103L113 82',shade,14);
            path('M69 38H111V61H69Z',light);glow(90,49,42);plinth(205);
          }
        }else if(variant===0){
          mirror(()=>{
            slab('M27 207L37 60L12 36L31 34L75 11L69 61L57 90L61 210Z');
            line('M46 177L51 75L69 35',light,3);
          });ring(90,110,40,light);glow(90,110,38);plinth(208);
        }else if(variant===1){
          for(const [x,y,s] of [[43,129,.45],[132,85,.43],[97,190,.78]]){
            c.save();c.translate(x,y);c.scale(s,s);
            slab('M-72 0L-39 -19H48L72 0L46 23L31 15L2 65L-28 25L-44 32Z');
            line('M-72 0L4 13L72 0M4 13L2 65',light);c.restore();
            inset(arch,x,y,.46*s);
          }
        }else{
          ring(90,67,54,light);ring(90,67,60,stone);
          inset(angel,90,228,.98);glow(90,51,24);
        }
      }
      if(variant===2&&!large){c.translate(180,0);c.scale(-1,1);}
      const art={
        temple:{tree:cypress,stone:grave,pillar:column,wall:ruin,shrine:arch},
        blood:{tree:()=>branches(false),stone:skull,pillar:ribs,wall:ribs,shrine:skull},
        woods:{tree:twistedTree,stone:effigy,pillar:twistedTree,wall:hut,shrine:effigy},
        ash:{tree:banner,stone:sword,pillar:king,wall:pyre,shrine:king},
        ocean:{tree:()=>branches(true),stone:()=>branches(true),pillar:column,wall:wreck,shrine:wreck},
        memory:{tree:shards,stone:grave,pillar:column,wall:ruin,shrine:angel}
      };
      if(large)landmark();
      else art[world.id][kind]();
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
          case 'woods':
            c.bezierCurveTo(91,-28,52,45,length,17);
            c.fillStyle=tip;c.fillText('ψ',length,17);
            break;
          case 'ash':
            c.lineTo(72,0);c.lineTo(95,-23);c.lineTo(length,-12);
            c.fillStyle=light;c.fillText('·',length,-12);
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

  function create(ctx,bitmap,noise,project,terrain){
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
    // Reuse seeded clumps while moving. Static blades live in the floor print.
    const patches=new Map(),patchSize=10;
    function patch(i,j){
      const key=i+':'+j;
      if(patches.has(key))return patches.get(key);
      const points=[],seed=Math.imul(i,73856093)^Math.imul(j,19349663);
      const density=12+Math.floor(noise(seed+10)*19);
      for(let k=0;k<density;k++){
        const id=seed+k*151;
        const x=(i+noise(id+1))*patchSize,z=(j+noise(id+2))*patchSize;
        points.push({x,z,phase:x*.84+Math.sin(z*.85)+noise(id),n:noise(id+3)});
      }
      if(patches.size>=144)patches.delete(patches.keys().next().value);
      patches.set(key,points);
      return points;
    }
    function meadow(world,focus,w,h,t,load){
      const time=reduce.matches?0:t,tuft=foliage(world),light=palettes[world.id][3];
      const minJ=Math.floor((focus.z-30)/patchSize),maxJ=Math.floor((focus.z+16)/patchSize);
      ctx.save();
      for(let j=minJ;j<=maxJ;j++){
        const reach=(15+(focus.z-j*patchSize)*.3)*w/h+3;
        const first=Math.floor((focus.x-reach)/patchSize),last=Math.floor((focus.x+reach)/patchSize);
        for(let i=first;i<=last;i++)for(const {x,z,phase,n} of patch(i,j)){
          const dx=x-focus.x,dz=z-focus.z,d2=dx*dx+dz*dz;
          if(n>.48&&d2>100&&(load>150||h<650))continue;
          const p=project(x,0,z);
          if(!p||p.x< -64||p.y< -16||p.x>w+64||p.y>h+60)continue;
          const d=Math.sqrt(d2),wave=time*1.6+phase;
          const push=reduce.matches?0:clamp(1-d/1.94);
          const wind=Math.sin(wave)*.85+Math.sign(dx)*push;
          const frame=Math.round(clamp(.5+.5*wind)*4),size=p.s*(1.68+n*.89);
          const height=size*(.63-.37*push);
          ctx.globalAlpha=.5+.36*clamp(1-d/6);
          ctx.drawImage(tuft[frame],p.x-size*.5+push*wind*p.s*.35,p.y-height*.85,size,height);
          if(n<.12){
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
        if(b.corner)continue;
        const p=project(b.x,0,b.z);
        const world=worldAt(p.x,p.y),key=world.id+b.variant;
        if(!traces.has(key))traces.set(key,debris(bitmap,noise,world,b.variant));
        const size=p.s*(8+b.hx*4);
        ctx.drawImage(traces.get(key),p.x-size*.5,p.y-size*.38,size,size*.76);
      }
    }

    function landmarkLight(world,b,x,y,w,h,t){
      const time=reduce.matches?0:t;
      const light=palettes[world.id][3];
      ctx.save();ctx.translate(x,y);ctx.scale(w/180,h/240);
      ctx.fillStyle=ctx.strokeStyle=light;
      if(world.id==='temple'&&b.variant===2){
        ctx.translate(90,99);
        for(const speed of [.07,.43]){
          ctx.save();ctx.rotate(time*speed+b.seed);
          ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,7);ctx.lineTo(0,speed>.1?-51:-32);ctx.stroke();ctx.restore();
        }
      }else if(world.id==='ocean'&&b.variant===2){
        ctx.translate(90,49);ctx.rotate(.31*Math.sin(time*.57));
        const g=ctx.createLinearGradient(0,0,135,0);
        g.addColorStop(0,light+'bb');g.addColorStop(1,light+'00');
        ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(135,-22);ctx.lineTo(135,22);ctx.fill();
      }else if(world.id==='blood'&&b.variant===0){
        const pulse=Math.pow(.5+.5*Math.sin(time*5),6);
        const g=ctx.createRadialGradient(90,112,0,90,112,40+24*pulse);
        g.addColorStop(0,light+'df');g.addColorStop(1,world.ink+'00');
        ctx.fillStyle=g;ctx.fillRect(23,45,134,134);
      }else{
        for(let i=0;i<12;i++){
          const a=time*.32+b.seed+i*TAU/12;
          ctx.fillRect(90+77*Math.sin(a),119+31*Math.cos(a)+14*Math.sin(a*3+time),2,3);
        }
      }
      ctx.restore();
    }
    function draw(blocks,focus,worldAt,t){
      const hero=project(focus.x,0,focus.z);
      ctx.save();
      for(const b of blocks){
        if(b.corner){
          const p=project(b.x,0,b.z);
          if(p)terrain.rampart(b,focus,worldAt(p.x,p.y),t,worldAt.integrity?.(p)??1);
          continue;
        }
        const p=project(b.x,0,b.z),right=project(b.x+b.hx,0,b.z);
        const front=project(b.x,0,b.z+b.hz),back=project(b.x,0,b.z-b.hz);
        if(!p||!right||!front||!back)continue;
        const world=worldAt(p.x,p.y),[leaf,tip,stone]=palettes[world.id];
        const large=b.kind==='shrine'||(b.kind==='wall'&&b.seed<TAU*.34);
        const kind=large?'landmark':b.kind;
        const key=world.id+':'+kind+':'+b.variant;
        if(!sprites.has(key))sprites.set(key,relief(bitmap,noise,world,kind,b.variant));
        const rx=right.x-p.x,ry=(front.y-back.y)*.5;
        const width=large?p.s*7.2:rx*(b.kind==='tree'?2.98:2.35);
        const height=large?p.s*9.6:p.s*b.height+ry*1.5;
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
        ctx.globalAlpha=(.95-.68*fade)*(worldAt.integrity?.(p)??1);
        ctx.drawImage(sprites.get(key),p.x-width*.5,base-height,width,height);
        if(large)landmarkLight(world,b,p.x-width*.5,base-height,width,height,t);
      }
      ctx.restore();
    }
    return {draw,meadow,scatter};
  }
  return {create,cover};
})();
