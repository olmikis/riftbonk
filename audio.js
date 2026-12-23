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
  function reset(){
    for(const voice of voices)stop(voice);
    for(const clip of Object.values(clips))clip.until=0;
    for(const bus of Object.values(buses))bus.next=0;
    duckUntil=quietUntil=nextGem=0;
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)reset();});
  return {init,tone,play,gem,update,reset};
}
