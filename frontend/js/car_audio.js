/* =========================================================================
   DUTWARE — audio moteur dynamique
   =========================================================================
   Le son ne se contente pas de tourner en boucle : un regime moteur (RPM)
   virtuel est simule, alimente par l'accelerateur, la vitesse et la boite de
   vitesses. Les echantillons idle/low/medium/high sont fondus entre eux et
   leur playbackRate suit le regime, ce qui donne la montee continue d'un vrai
   moteur au lieu d'un bruit statique.

   Sans fichiers audio, le module bascule automatiquement sur le moteur de
   synthese deja present (AudioSys) : le jeu reste jouable et silencieux
   d'aucun cote. Voir assets/audio/car/LISEZMOI.txt pour deposer les sons.
   ========================================================================= */
const CarAudio=(()=>{
  const FILES=['engine_start','engine_idle','engine_low','engine_medium',
               'engine_high','engine_stop','gear_shift','brake','horn'];
  // couches du moteur : chacune sonne juste autour de son regime de reference
  const LAYERS=[
    {name:'engine_idle',   center:800},
    {name:'engine_low',    center:2000},
    {name:'engine_medium', center:3600},
    {name:'engine_high',   center:5200},
  ];
  const RPM_IDLE=800, RPM_MAX=6000;
  // plages de vitesse (fraction de la vitesse max) couvertes par chaque rapport
  const GEARS=[[0,0.16],[0.13,0.33],[0.29,0.54],[0.49,0.76],[0.71,1.01]];

  const buffers={};                 // nom -> AudioBuffer decode
  const missing=new Set();
  let loadStarted=false, loaded=false;
  let ctx=null, engineBus=null, fxBus=null;
  let voices=[];                    // couches moteur en lecture
  let running=false;
  let rpm=RPM_IDLE, rpmTarget=RPM_IDLE;
  let throttle=0, brakeInput=0, gear=1, shiftT=0, shiftDip=0;
  let lastBrakeAt=-99, lastHornAt=-99;

  /* ------------------------- chargement des sons ------------------------ */
  function srcFor(name){
    if(typeof CAR_AUDIO!=='undefined'&&CAR_AUDIO[name])return CAR_AUDIO[name];  // embarque (base64)
    return 'assets/audio/car/'+name+'.mp3';                                     // servi par le serveur de dev
  }
  async function decode(name){
    try{
      const res=await fetch(srcFor(name));
      if(!res.ok)throw new Error('HTTP '+res.status);
      const raw=await res.arrayBuffer();
      buffers[name]=await ctx.decodeAudioData(raw);
    }catch(e){
      missing.add(name);            // fichier absent : cette voix est simplement desactivee
    }
  }
  /** true si le build a embarque au moins un son moteur en base64. */
  function sonsEmbarques(){
    return typeof CAR_AUDIO!=='undefined'&&Object.keys(CAR_AUDIO).length>0;
  }
  // Le build DECLARE toujours CAR_AUDIO, meme vide : un objet vide est donc
  // l'affirmation explicite qu'il n'y a aucun son a embarquer, et non une
  // absence d'information. Inutile d'aller le verifier sur le reseau.
  // CAR_AUDIO absent = on tourne sur les sources via le serveur de dev, seul
  // cas ou les fichiers peuvent exister a cote de la page.
  function buildSansSons(){
    return typeof CAR_AUDIO!=='undefined'&&Object.keys(CAR_AUDIO).length===0;
  }
  function renoncer(motif){
    FILES.forEach(n=>missing.add(n));
    loaded=true;
    console.info('[DUTWARE] audio moteur : '+motif+' — moteur de synthese '
      +'utilise. Voir assets/audio/car/LISEZMOI.txt');
    if(running)startVoices();
  }
  async function load(){
    if(loadStarted||!ctx)return;
    loadStarted=true;
    // Cas du livrable : le build a tranche, aucune requete n'est lancee.
    if(buildSansSons()){
      renoncer('aucun son embarque par le build');
      return;
    }
    // Cas des sources servies : les neuf sons sont cherches a cote de la page.
    // Le cas normal est qu'aucun n'existe (workflow documente : import_car_audio.py
    // puis build.py, qui les embarque en base64). Inutile de lancer neuf requetes
    // pour decouvrir cela : on en sonde UNE, et son echec suffit a conclure.
    // Si les fichiers sont bien servis, la sonde reussit et les huit autres
    // partent normalement — le chemin de developpement reste intact.
    if(!sonsEmbarques()){
      await decode(FILES[0]);
      if(missing.has(FILES[0])){
        renoncer('aucun fichier embarque ni servi');
        return;
      }
    }
    await Promise.all(FILES.filter(n=>!buffers[n]).map(decode));
    loaded=true;
    if(missing.size)
      console.info('[DUTWARE] audio moteur : %d/%d fichier(s) absent(s) (%s) — '
        +'moteur de synthese utilise en secours. Voir assets/audio/car/LISEZMOI.txt',
        missing.size,FILES.length,[...missing].join(', '));
    if(running)startVoices();       // le moteur tournait deja : on branche les vraies voix
  }
  /** true si au moins une couche moteur echantillonnee est disponible. */
  function haveEngineSamples(){return LAYERS.some(l=>buffers[l.name]);}

  /* ------------------------------ bus audio ----------------------------- */
  function ensureBus(){
    if(ctx)return true;
    ctx=AudioSys.ctx&&AudioSys.ctx();          // un SEUL AudioContext pour tout le jeu
    if(!ctx)return false;
    const out=AudioSys.bus?AudioSys.bus():ctx.destination;
    engineBus=ctx.createGain(); engineBus.gain.value=0; engineBus.connect(out);
    fxBus=ctx.createGain();     fxBus.gain.value=AudioMix.gain('effects'); fxBus.connect(out);
    load();
    return true;
  }
  function engineVolume(){return AudioMix.gain('engine');}   // courbe perceptive

  function startVoices(){
    if(!ctx||voices.length||!haveEngineSamples())return;
    voices=LAYERS.filter(l=>buffers[l.name]).map(l=>{
      const src=ctx.createBufferSource();
      src.buffer=buffers[l.name]; src.loop=true;
      const g=ctx.createGain(); g.gain.value=0;
      src.connect(g); g.connect(engineBus);
      try{src.start();}catch(e){}
      return {def:l,src,gain:g};
    });
  }
  function stopVoices(){
    voices.forEach(v=>{try{v.src.stop();}catch(e){}v.src.disconnect();v.gain.disconnect();});
    voices=[];
  }
  /** Joue un son ponctuel (klaxon, frein, passage de rapport, demarrage…). */
  function oneShot(name,vol=1,rate=1){
    if(!ensureBus()||!buffers[name])return null;
    const src=ctx.createBufferSource();
    src.buffer=buffers[name]; src.playbackRate.value=rate;
    const g=ctx.createGain(); g.gain.value=vol;
    src.connect(g); g.connect(fxBus);
    src.onended=()=>{src.disconnect();g.disconnect();};   // pas de fuite memoire
    src.start();
    return src;
  }

  /* --------------------------- modele de regime ------------------------- */
  function gearForRatio(r){
    for(let i=GEARS.length-1;i>=0;i--)if(r>=GEARS[i][0])return i+1;
    return 1;
  }
  function rpmFor(ratio,g){
    const [lo,hi]=GEARS[g-1];
    const f=clampN((ratio-lo)/Math.max(hi-lo,1e-3),0,1);
    return RPM_IDLE+(RPM_MAX-RPM_IDLE)*(0.30+0.66*f);
  }
  function clampN(v,a,b){return v<a?a:v>b?b:v;}

  return {
    /* ---------------------------- cycle de vie -------------------------- */
    /** Demarre le moteur (son de demarrage puis ralenti). */
    start(){
      if(!ensureBus()||running)return;
      running=true; rpm=rpmTarget=RPM_IDLE; gear=1; throttle=0;
      oneShot('engine_start',0.9);
      startVoices();
      if(engineBus)engineBus.gain.setTargetAtTime(engineVolume(),ctx.currentTime,0.5);
      if(!haveEngineSamples())AudioSys.startEngine();     // secours : moteur de synthese
    },
    /** Coupe le moteur : extinction progressive puis son d'arret. */
    stop(){
      if(!running)return;
      running=false; throttle=0; rpm=rpmTarget=RPM_IDLE;
      if(ctx&&engineBus)engineBus.gain.setTargetAtTime(0,ctx.currentTime,0.25);
      oneShot('engine_stop',0.8);
      setTimeout(stopVoices,900);                          // apres le fondu
      AudioSys.engine(0,0);
    },
    /* ------------------------------ commandes --------------------------- */
    /** Accelerateur, 0 = relache … 1 = plein gaz. */
    setThrottle(v){throttle=clampN(+v||0,0,1);},
    /** Frein, 0..1 (declenche le son une seule fois par appui). */
    setBrake(v){
      const b=clampN(+v||0,0,1);
      if(b>0.15&&brakeInput<=0.15)this.playBrakeSound();
      brakeInput=b;
    },
    /** Son de freinage, avec garde anti-repetition. */
    playBrakeSound(){
      if(!ensureBus())return;
      const now=ctx.currentTime;
      if(now-lastBrakeAt<0.7)return;                        // jamais en rafale
      lastBrakeAt=now;
      oneShot('brake',0.55);
    },
    /** Klaxon (utilise le type choisi au garage si le fichier manque). */
    playHorn(){
      if(!ensureBus())return;
      const now=ctx.currentTime;
      if(now-lastHornAt<0.35)return;
      lastHornAt=now;
      if(buffers.horn)oneShot('horn',0.8);
      else if(typeof CAROPTS!=='undefined'&&typeof carConfig!=='undefined')
        AudioSys.horn(CAROPTS.horn[carConfig.horn][1]);     // secours : klaxon de synthese
      else AudioSys.horn('standard');
    },
    /** Force un rapport (1..5) : petit creux de regime + son de boite. */
    shiftGear(n){
      const g=Math.round(clampN(n,1,GEARS.length));
      if(g===gear)return;
      gear=g; shiftT=0.28; shiftDip=1;
      oneShot('gear_shift',0.5);
    },
    /* ------------------------------- boucle ----------------------------- */
    /**
     * Appele a chaque frame.
     * @param dt       secondes ecoulees
     * @param ratio    vitesse actuelle / vitesse max (0..1)
     * @param moving   la voiture avance-t-elle reellement
     */
    update(dt,ratio,moving){
      if(!running||!ctx)return;
      ratio=clampN(ratio||0,0,1);
      // passage de rapport automatique (hysteresis via les plages qui se chevauchent)
      const want=gearForRatio(ratio);
      if(want!==gear&&shiftT<=0)this.shiftGear(want);
      if(shiftT>0){shiftT-=dt;shiftDip=Math.max(0,shiftT/0.28);}

      // regime vise : la vitesse dans le rapport courant, plus l'effort demande.
      // A l'arret sans gaz on reste au ralenti — le moteur ne doit jamais donner
      // l'impression d'accelerer quand la voiture ne bouge pas.
      let target=moving?rpmFor(ratio,gear):RPM_IDLE;
      target+=throttle*(moving?900:420);
      if(brakeInput>0.2)target-=350*brakeInput;
      target*=(1-0.28*shiftDip);                            // creux au passage de rapport
      rpmTarget=clampN(target,RPM_IDLE,RPM_MAX);
      // lissage : montee franche, descente plus lente (inertie du moteur)
      const k=1-Math.exp(-dt*(rpmTarget>rpm?4.5:2.6));
      rpm+=(rpmTarget-rpm)*k;

      if(voices.length){
        // fondu triangulaire entre couches + playbackRate suivant le regime
        const now=ctx.currentTime;
        voices.forEach(v=>{
          const c=v.def.center;
          const span=c<1500?1400:1900;
          const w=Math.max(0,1-Math.abs(rpm-c)/span);
          v.gain.gain.setTargetAtTime(w*w,now,0.08);        // rampes, pas de saut
          v.src.playbackRate.setTargetAtTime(clampN(rpm/c,0.72,1.6),now,0.09);
        });
        engineBus.gain.setTargetAtTime(engineVolume(),now,0.2);
      }else{
        // secours synthese : on pilote le moteur existant avec le meme regime
        AudioSys.engine((rpm-RPM_IDLE)/(RPM_MAX-RPM_IDLE),moving||throttle>0?1:0.6);
      }
    },
    /* ------------------------------- divers ----------------------------- */
    setEffectsVolume(v){if(fxBus&&ctx)fxBus.gain.setTargetAtTime(clampN(v,0,1),ctx.currentTime,0.05);},
    get rpm(){return Math.round(rpm);},
    get gear(){return gear;},
    get ready(){return loaded;},
    get missingFiles(){return [...missing];},
    get usingSamples(){return voices.length>0;},
  };
})();
