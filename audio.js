// Native media elements also work when index.html is opened directly via file://.
// Each pair alternates independently of the random seed used by the game.
function createRiftAudio(){
  const clips={
    lightning:{path:'explosion/bolt_lightning',bus:'combat',gap:.58,volume:.085},
    explosion:{path:'explosion/explosion_fire',bus:'combat',gap:.68,volume:.078},
    slash:{path:'slash/slash_arc_steel',bus:'combat',gap:.32,volume:.088},
    hit:{path:'hit/hit_burst_fire',bus:'player',gap:.34,volume:.15,priority:3},
    shield:{path:'shield/shield_bubble_azure',bus:'player',gap:.48,volume:.19},
    heal:{path:'heal/heal_plus_emerald',bus:'reward',gap:1.35,volume:.19},
    level:{path:'levelup/level_up_gold',bus:'reward',gap:1.65,volume:.17}
  };
  // Two combat voices. Damage, rewards, warnings and UI each have a
  // reserved voice. A stream of pickups can never displace a warning.
  const buses={
    combat:{limit:2,gap:.075},player:{limit:1,gap:0},
    reward:{limit:1,gap:.5},warning:{limit:1,gap:.15},ui:{limit:1,gap:.045}
  };
  const voices=new Set();
  const clock=()=>performance.now()/1000;
  let context,loaded=false,duckUntil=0,quietUntil=0,nextGem=0;

  // Keep long recordings out of the short effect pool and its two-second cutoff.
  const tracks={
    fire:{file:'Campfire-Embers.wav',volume:.65},
    ashes:{file:'Procession-of-Ash.mp3',volume:.34,seconds:300},
    abbey:{file:'The-Drowned-Abbey.mp3',volume:.31,seconds:300},
    duel:{file:'Vow-of-Iron.mp3',volume:.34,seconds:96},
    boss:{file:'CycleBoss.mp3',volume:.44,lead:5,seconds:7.6,fadeAt:5},
    devourer:{file:'Devourer.mp3',volume:.5,lead:15,seconds:18,fadeAt:11}
  };
  const cues=[tracks.boss,tracks.devourer];
  const cycleMusic={1:tracks.ashes,2:tracks.abbey};
  let score=null,cycleStart=0;
  let arrival=null,musicLevel=60;
  const sliders=document.querySelectorAll('[data-music-volume]');
  function setMusicLevel(value){
    musicLevel=Math.min(100,Math.max(0,value));
    for(const slider of sliders){
      slider.value=musicLevel;
      slider.parentElement.querySelector('output').value=musicLevel+'%';
    }
  }
  try{
    const saved=Number(localStorage.getItem('riftMusicVolume')??musicLevel);
    if(Number.isFinite(saved))musicLevel=saved;
  }catch{}
  setMusicLevel(musicLevel);
  for(const slider of sliders)slider.addEventListener('input',()=>{
    setMusicLevel(slider.valueAsNumber);
    try{localStorage.setItem('riftMusicVolume',String(musicLevel));}catch{}
  });

  function prepare(track){
    if(track.sound)return;
    const sound=track.sound=new Audio();
    sound.loop=track===tracks.fire||track===tracks.duel;
    sound.preload='auto';
    sound.volume=0;
    sound.src='sounds/atmosphere/'+track.file;
  }
  function enterCamp(cycle,runTime){
    if(score)silence(score);
    silence(tracks.duel);
    arrival=null;
    cycleStart=runTime;
    score=cycleMusic[cycle]??null;
    prepare(tracks.fire);
    for(const cue of cues)prepare(cue);
    if(score){
      prepare(score);
      score.sound.currentTime=0;
    }
    if(cycle===1){
      prepare(tracks.duel);
      tracks.duel.sound.currentTime=0;
    }
  }
  function silence(track){
    if(!track.sound||track.sound.paused)return;
    track.sound.pause();
    track.sound.volume=0;
  }
  function pauseTracks(){
    for(const track of Object.values(tracks))silence(track);
  }
  function mix(track,gain,position,dt){
    const sound=track.sound;
    if(!sound||sound.error)return;
    const target=track.volume*gain;
    if(!target&&sound.paused)return;
    // Smooth the fire/music crossfade. Preserve the sharp attack of the bell.
    const step=track.volume*dt*2;
    const volume=track.lead?target:Math.max(sound.volume-step,Math.min(sound.volume+step,target));
    if(volume<=0){silence(track);return;}
    if(sound.volume!==volume)sound.volume=volume;
    if(position!=null){
      // Re-align after a seek, a stalled load or a slow frame, not on every tick.
      const tolerance=track.lead ? .16 : 1.25;
      if(sound.ended&&position>=track.seconds-tolerance)return;
      const drift=Math.abs(position-sound.currentTime);
      const wrapping=sound.loop&&Math.abs(track.seconds-drift)<=tolerance;
      if(!sound.seeking&&!wrapping&&drift>tolerance)sound.currentTime=position;
    }
    if(sound.paused&&clock()>=(track.retryAt||0)){
      sound.play().catch(error=>{
        if(error.name!=='AbortError')track.retryAt=clock()+2;
      });
    }
  }
  // The run clock freezes at spawn. The simulation clock keeps the same
  // recording playing through its impact and decay, once for the whole group.
  function arrive(kind,time,first=false){
    arrival={kind,time,first};
  }
  function scene(mode,runTime,time,omen,finale,dt){
    const camp=mode==='camp';
    if(document.hidden||(!camp&&mode!=='playing')){
      pauseTracks();
      return;
    }
    const kind=arrival?.kind??(finale?'devourer':omen&&!omen.guardian?'boss':null);
    const left=arrival?arrival.time-time:finale?.left??omen?.left??Infinity;
    const cue=tracks[kind];
    const fade=Math.min(1,Math.max(0,(left-(cue?.fadeAt??0))/4));
    mix(tracks.fire,camp?1:0,null,dt);
    const level=musicLevel/100;
    // Each cycle starts its own track at zero, including in the short run.
    if(score){
      const elapsed=Math.max(0,runTime-cycleStart);
      mix(score,camp||elapsed>=score.seconds?0:fade*level,elapsed,dt);
    }
    // Let the summoning hit land before the drums. The fight can outlast the loop.
    if(arrival?.kind==='boss'&&arrival.first){
      const elapsed=time-arrival.time-.45;
      if(elapsed>=0)mix(tracks.duel,level,elapsed%tracks.duel.seconds,dt);
    }else silence(tracks.duel);
    for(const track of cues){
      const position=track.lead-left;
      const active=!camp&&cue===track&&position>=0&&position<track.seconds;
      if(active){
        mix(track,1,position,dt);
        if(left<1.2&&left>-.5)duckUntil=Math.max(duckUntil,clock()+.1);
      }else silence(track);
    }
  }

  function init(){
    if(!loaded){
      loaded=true;
      for(const clip of Object.values(clips)){
        clip.next=0;
        clip.pair=['01','02'].map(suffix=>{
          const sound=new Audio();
          sound.preload='auto';
          sound.src='sounds/'+clip.path+'_'+suffix+'.wav';
          return sound;
        });
      }
    }
    const AudioCtx=window.AudioContext||window.webkitAudioContext;
    if(!context&&AudioCtx){
      try{context=new AudioCtx();}catch{return;}
    }
    if(context?.state==='suspended')context.resume().catch(()=>{});
  }

  function stop(voice){
    if(!voices.delete(voice))return;
    if(voice.sound)voice.sound.pause();
    else voice.source.stop();
  }
  function reserve(bus,priority,now){
    if(document.hidden)return false;
    const channel=buses[bus];
    if(now<channel.next&&priority<=channel.priority)return false;
    let count=0,weakest;
    for(const voice of voices){
      if(voice.bus!==bus)continue;
      count++;
      if(!weakest||voice.priority<weakest.priority)weakest=voice;
    }
    if(count>=channel.limit){
      if(priority<=weakest.priority)return false;
      stop(weakest);
    }
    channel.next=now+channel.gap;
    channel.priority=priority;
    if(bus==='player'||bus==='warning'||bus==='reward'){
      duckUntil=Math.max(duckUntil,now+(bus==='player' ? .42 : .28));
      quietUntil=now+.25;
    }
    return true;
  }
  function volumeFor(bus,now){
    if(bus!=='combat')return 1;
    // Let the attack of an important cue through, then recover smoothly.
    return .28+.72*Math.min(1,Math.max(0,(now-duckUntil)/.23));
  }
  function update(){
    if(!voices.size)return;
    const now=clock();
    for(const voice of voices){
      if(voice.sound){
        const sound=voice.sound;
        if(sound.paused||sound.ended||sound.error||now-voice.start>2||(sound.currentTime===0&&now-voice.start>.2)){
          stop(voice);
          continue;
        }
        const volume=voice.volume*volumeFor(voice.bus,now);
        if(Math.abs(sound.volume-volume)>.001)sound.volume=volume;
      }else if(voice.bus==='combat'&&now<duckUntil&&!voice.ducked){
        voice.ducked=true;
        voice.trim.gain.setTargetAtTime(.28,context.currentTime,.012);
      }
    }
  }
  function play(id,scale=1){
    const clip=clips[id],now=clock();
    if(!loaded||!clip||now<clip.until)return;
    const index=clip.pair[clip.next].error?1-clip.next:clip.next;
    const sound=clip.pair[index],priority=clip.priority??2;
    if(sound.error||!sound.paused||!reserve(clip.bus,priority,now))return;
    clip.next=1-index;
    clip.until=now+clip.gap;
    const volume=clip.volume*scale;
    const voice={bus:clip.bus,priority,sound,volume,start:now};
    voices.add(voice);
    sound.onended=()=>voices.delete(voice);
    sound.volume=volume*volumeFor(clip.bus,now);
    sound.currentTime=0;
    sound.play().catch(()=>voices.delete(voice));
  }
  function tone(freq=300,dur=.05,type='sine',vol=.025,bus='ui',priority=bus==='warning'&&dur>=.4?2:1){
    const now=clock();
    if(!context||context.state==='closed'||!reserve(bus,priority,now))return;
    const t=context.currentTime,source=context.createOscillator();
    const envelope=context.createGain(),trim=context.createGain();
    const voice={bus,priority,source,trim,ducked:bus==='combat'&&now<duckUntil};
    source.type=type;
    source.frequency.setValueAtTime(freq,t);
    source.frequency.exponentialRampToValueAtTime(Math.max(40,freq*.72),t+dur);
    trim.gain.value=volumeFor(bus,now);
    envelope.gain.setValueAtTime(vol,t);
    envelope.gain.exponentialRampToValueAtTime(.0001,t+dur);
    source.connect(envelope).connect(trim).connect(context.destination);
    voices.add(voice);
    source.onended=()=>voices.delete(voice);
    source.start(t);source.stop(t+dur);
  }
  function gem(value){
    const now=clock();
    if(now<nextGem||now<quietUntil||voices.size>=3)return;
    nextGem=now+.16;
    tone(620+Math.min(300,value*10),.035,'sine',.006,'combat',0);
  }
  function hush(){
    pauseTracks();
    for(const voice of voices)stop(voice);
    for(const clip of Object.values(clips))clip.until=0;
    for(const bus of Object.values(buses))bus.next=0;
    duckUntil=quietUntil=nextGem=0;
  }
  function reset(){
    hush();
    arrival=null;
    score=null;
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)hush();});
  return {init,tone,play,gem,update,reset,scene,arrive,enterCamp};
}
