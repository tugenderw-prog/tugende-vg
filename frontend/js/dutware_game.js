/* ============================================================================
   DUTWARE! — Vertical Slice (web build)
   3D driving-theory game for Rwanda — lane choice as answer.
   Implements the Vertical Slice Design Document v1.0 on the Milestone-1
   movement model (cruise 47 km/h, lane width 3.2 m, chase cam 4.6/1.9 FOV 58).
   ========================================================================== */
'use strict';

/* ================================ CONFIG ================================ */
const CFG = {
  cruiseKph: 47,
  laneWidth: 3.2,
  laneSmoothTime: 0.16,
  shoulder: 0.9,
  cam: {
    chaseDist: 6.8, chaseH: 2.65, chaseFov: 58,
    decDist: 7.2, decH: 3.5, decFov: 56,
    followSmooth: 0.12, lookAhead: 9.5, lookH: 1.2, fovSmooth: 0.35,
    rollPerVel: 0.55, maxRoll: 3, rollSmooth: 0.15,
  },
  // qFirst : distance avant le premier portique. A 520 m, un joueur qui ne
  // touche a rien roule a 44 km/h et attend 43 secondes avant sa premiere
  // question — le jeu paraissait vide au demarrage. A 240 m il attend 20 s,
  // et 7 s s'il accelere. L'espacement entre questions, lui, ne bouge pas.
  qFirst: 240, qSpacing: 275, ribbonDist: 200,
  surgeMult: 1.16, fovKick: 6,
  // player-controlled speed band (km/h). W/S (or ↑/↓) move the target;
  // braking can now bring the car all the way to a full stop (min 0).
  speed: { minKph: 0, normalKph: 44, maxKph: 200, rampKph: 78 },
  // Reponse a l'appui maintenu (m/s2 et secondes). `*Base` = mordant immediat
  // d'une pression breve, `*Gain` = supplement atteint apres `*Full` secondes.
  hold: { accelBase: 8.5, accelGain: 0.95, accelFull: 1.1,
          brakeBase: 15,  brakeGain: 1.05, brakeFull: 0.8, brakeRamp: 1.6 },
};
const CRUISE = CFG.cruiseKph / 3.6;
const SPD_MIN = CFG.speed.minKph / 3.6;
const SPD_NORMAL = CFG.speed.normalKph / 3.6;
const SPD_MAX = CFG.speed.maxKph / 3.6;
const SPD_RAMP = CFG.speed.rampKph / 3.6;
/* Marche arriere : au pas, et pas plus. Elle sert a revenir sur un panneau
   mal vu, pas a refaire le parcours a l'envers. */
const SPD_REVERSE = 18 / 3.6;          // 18 km/h
const S_MIN = 8;                       // on ne recule pas avant la ligne de depart
const COL = {
  hills:0x3A7D44, tea:0x8FBF3F, laterite:0xA6402D, cream:0xF2E9DC,
  terra:0xC1633C, jacaranda:0x8E7CC3, kivu:0x2E6E8E, asphalt:0x34343A,
  marking:0xF4F2EA, ink:0x22303A, gold:0xF2A93B, bad:0xC8281E, green:0x3A7D44,
};

/* ================================ UTILS ================================= */
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const lerp=(a,b,t)=>a+(b-a)*t;
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
function mulberry32(seed){let a=seed>>>0;return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function smoothDamp(cur,target,vel,smoothTime,dt){
  const omega=2/Math.max(smoothTime,1e-4),x=omega*dt;
  const e=1/(1+x+0.48*x*x+0.235*x*x*x);
  const change=cur-target,temp=(vel.v+omega*change)*dt;
  vel.v=(vel.v-omega*temp)*e;
  return target+(change+temp)*e;
}
function lerpColor(out,a,b,t){out.copy(a).lerp(b,t);return out;}
const $=id=>document.getElementById(id);

/* ================================= I18N ================================= */
const I18N = {
  playTag:{en:'Drive. Decide. Pass.',fr:'Conduis. Décide. Réussis.',rw:'Twara. Hitamo. Tsinda.'},
  // legende du panneau de bord de route : au Rwanda on roule a droite
  keepRight:{en:'KEEP RIGHT',fr:'ROULEZ À DROITE',rw:'TWARA IBURYO'},
  garage:{en:'Garage',fr:'Garage',rw:'Garaje'},
  journey:{en:'Routes',fr:'Routes',rw:'Imihanda'},
  settings:{en:'Settings',fr:'Réglages',rw:'Igenamiterere'},
  skipLesson:{en:'Skip',fr:'Passer',rw:'Simbuka'},
  /* Consigne de securite, montree au depart de chaque parcours. Elle vit dans
     le decompte : le joueur la lit pendant les trois secondes ou il attend de
     toute facon, sans qu'elle prenne de place une fois la partie lancee. */
  safety:{en:'Avoid hitting other vehicles. Drive carefully and respect the highway code.',
    fr:'Évite de percuter les autres véhicules. Conduis prudemment et respecte le Code de la route.',
    rw:'Irinde gukubita ibindi binyabiziga. Twara witonze kandi wubahirize amategeko y’umuhanda.'},
  /* --- mentions legales ---------------------------------------------------
     Embarquees dans le jeu plutot que liees : le livrable est un fichier
     unique qui doit s'ouvrir hors ligne. Les versions longues vivent dans
     CREDITS.md, docs/CONFIDENTIALITE.md et docs/CONDITIONS.md.

     >>> Le kinyarwanda est ecrit dans le registre simple du reste du jeu, et
     NON en langue juridique : il dit la meme chose que le francais et
     l'anglais, en phrases courtes. Il doit passer par le MEME relecteur natif
     que les questions avant toute diffusion publique. */
  legal:{en:'Legal notice',fr:'Mentions légales',rw:'Ibisobanuro by’amategeko'},
  lgWarnH:{en:'Not an official document',fr:'Ce jeu n’est pas un document officiel',
    rw:'Uyu mukino si inyandiko yemewe'},
  lgWarnP:{en:'DUTWARE is a training game. It does not come from the Rwanda National Police or any public authority, and is not approved by them. Passing here does not mean passing the real exam: the questions come from the official book but the rewriting is human, and the Kinyarwanda has not yet been checked by a native speaker. Where the game and the official book disagree, the book is right. On the road, only the highway code applies.',
    fr:'DUTWARE est un jeu d’entraînement. Il n’émane ni de la Police nationale rwandaise ni d’aucune autorité publique, et n’est pas approuvé par elles. Réussir ici ne garantit pas de réussir l’examen réel : les questions viennent du livre officiel mais leur reprise est humaine, et le kinyarwanda n’a pas encore été relu par un locuteur natif. En cas de divergence, le livre officiel fait foi, pas le jeu. Sur la route, seul le code s’applique.',
    rw:'DUTWARE ni umukino wo kwitoza. Ntiwakozwe na Polisi y’u Rwanda cyangwa urundi rwego rwa Leta, kandi nta rwego rwawemeje. Gutsinda hano ntibivuga ko uzatsinda ikizamini nyacyo: ibibazo bikomoka ku gitabo cyemewe, ariko byanditswe n’abantu, kandi ikinyarwanda ntikirasuzumwa n’umunyarwanda w’umwimerere. Iyo umukino n’igitabo cyemewe bidahuje, igitabo ni cyo gukurikiza. Ku muhanda, amategeko y’umuhanda ni yo akurikizwa.'},
  lgPrivH:{en:'Your data',fr:'Vos données',rw:'Amakuru yawe'},
  /* Phase 4 : comptes en ligne. Un invite n'envoie toujours rien. */
  lgPrivP:{en:'As a guest, the game sends nothing: your progress and settings stay in this browser. If you create an online account, we store your username, e-mail address and progress (level, XP, games, scores) with our host Supabase, on servers in the European Union (Ireland), only to keep your account and sync it between your devices. Your password is never seen or stored by the game. When you open the sign-up or sign-in form, Cloudflare Turnstile checks that you are not a robot. No cookie, no tracker, no advertising, nothing sold or shared. You can delete your account at any time from the Account panel: it is then erased from the server.',
    fr:'En invité, le jeu n’envoie rien : votre progression et vos réglages restent dans ce navigateur. Si vous créez un compte en ligne, nous conservons votre pseudo, votre adresse e-mail et votre progression (niveau, XP, parties, scores) chez notre hébergeur Supabase, sur des serveurs situés dans l’Union européenne (Irlande), uniquement pour garder votre compte et le synchroniser entre vos appareils. Votre mot de passe n’est jamais vu ni stocké par le jeu. À l’ouverture du formulaire d’inscription ou de connexion, Cloudflare Turnstile vérifie que vous n’êtes pas un robot. Aucun cookie, aucun traceur, aucune publicité, rien n’est vendu ni partagé. Vous pouvez supprimer votre compte à tout moment depuis le panneau Compte : il est alors effacé du serveur.',
    rw:'Iyo ukina nk’umushyitsi, umukino ntacyo wohereza: iterambere ryawe n’igenamiterere bisigara muri iyi mushakisha. Nufungura konti kuri interineti, tubika izina ryawe, aderesi imeyili n’iterambere ryawe (urwego, XP, imikino, amanota) kuri Supabase, kuri seriveri ziri mu Burayi (Irilande), kugira ngo konti yawe ibikwe kandi ihuzwe ku bikoresho byawe byose. Ijambobanga ryawe ntiribonwa kandi ntiribikwa n’umukino. Iyo ufunguye ifishi yo kwiyandikisha cyangwa kwinjira, Cloudflare Turnstile igenzura ko utari robo. Nta cookie, nta gikurikirana, nta kwamamaza, nta kugurisha cyangwa gusangiza abandi. Ushobora gusiba konti yawe igihe cyose mu gice cya Konti: ihita isibwa kuri seriveri.'},
  lgCredH:{en:'Credits',fr:'Crédits',rw:'Ibyakoreshejwe'},
  lgCredP:{en:'3D engine: three.js, © 2010-2021 three.js authors, MIT licence. 3D models: Kenney (kenney.nl), CC0 1.0 — Nature, City Commercial, City Suburban and Car kits. Fonts come from your device. Question content is derived from the official Rwandan highway code book.',
    fr:'Moteur 3D : three.js, © 2010-2021 three.js authors, licence MIT. Modèles 3D : Kenney (kenney.nl), CC0 1.0 — kits Nature, City Commercial, City Suburban et Car. Les polices viennent de votre appareil. Le contenu des questions est dérivé du livre officiel du code de la route rwandais.',
    rw:'Moteri ya 3D: three.js, © 2010-2021 three.js authors, uruhushya MIT. Ibishushanyo bya 3D: Kenney (kenney.nl), CC0 1.0 — Nature, City Commercial, City Suburban na Car. Inyuguti zikomoka kuri iyi mashini. Ibibazo bikomoka ku gitabo cyemewe cy’amategeko y’umuhanda mu Rwanda.'},
  cinema:{en:'Cinematic FX',fr:'Effets cinéma',rw:'Ibyerekana sinema'},
  qualite:{en:'Graphics quality',fr:'Qualité graphique',rw:'Ubwiza bw’amashusho'},
  qAuto:{en:'Auto',fr:'Auto',rw:'Byikora'},
  qLow:{en:'Low',fr:'Basse',rw:'Hasi'},
  qMedium:{en:'Medium',fr:'Moyenne',rw:'Hagati'},
  qHigh:{en:'High',fr:'Haute',rw:'Hejuru'},
  qHighOnly:{en:'High quality only',fr:'Qualité haute seulement',rw:'Ku bwiza bwo hejuru gusa'},
  /* --- modes de jeu --- */
  modeLbl:{en:'Game mode',fr:'Mode de jeu',rw:'Uburyo bwo gukina'},
  m_journey:{en:'Journey',fr:'Voyage',rw:'Urugendo'},
  m_time:{en:'Time trial',fr:'Contre la montre',rw:'Isiganwa n’igihe'},
  m_survival:{en:'Survival',fr:'Survie',rw:'Kurokoka'},
  m_zen:{en:'Practice',fr:'Entraînement',rw:'Imyitozo'},
  m_journey_d:{en:'10 questions, 3 lives.',fr:'10 questions, 3 vies.',rw:'Ibibazo 10, ubuzima 3.'},
  m_time_d:{en:'Beat the clock — right answers buy time.',fr:'Bats le chrono — les bonnes réponses donnent du temps.',rw:'Hangana n’isaha — ibisubizo by’ukuri byongera igihe.'},
  m_survival_d:{en:'One mistake ends the run.',fr:'Une seule erreur et c’est fini.',rw:'Ikosa rimwe birangira.'},
  m_zen_d:{en:'No lives, no clock. Just learn.',fr:'Sans vies ni chrono. Pour apprendre.',rw:'Nta buzima, nta saha. Wige gusa.'},
  /* --- selecteur de routes --- */
  pickRoute:{en:'Choose your road',fr:'Choisis ta route',rw:'Hitamo umuhanda wawe'},
  bestLbl:{en:'Best',fr:'Record',rw:'Amanota'},
  doneLbl:{en:'Cleared',fr:'Terminée',rw:'Byarangiye'},
  timeUp:{en:'Time’s up!',fr:'Temps écoulé !',rw:'Igihe kirangiye!'},
  noLives:{en:'No lives left!',fr:'Plus de vies !',rw:'Nta buzima busigaye!'},
  timeBonus:{en:'Time bonus',fr:'Bonus de temps',rw:'Igihe cyarokotse'},
  crash:{en:'Crash!',fr:'Collision !',rw:'Impanuka!'},
  /* --- examen blanc & carnet d'erreurs --- kinyarwanda a faire relire --- */
  studyLbl:{en:'Prepare the exam',fr:'Préparer l’examen',rw:'Kwitegura ikizamini'},
  examTitle:{en:'Mock exam',fr:'Examen blanc',rw:'Ikizamini cy’igerageza'},
  examBtn:{en:'MOCK EXAM',fr:'EXAMEN BLANC',rw:'IKIZAMINI'},
  examBest:{en:'Best',fr:'Record',rw:'Amanota'},
  examNever:{en:'never attempted',fr:'jamais tenté',rw:'ntiragerageza'},
  examPass:{en:'PASSED',fr:'RÉUSSI',rw:'WATSINZE'},
  examFail:{en:'NOT YET',fr:'PAS ENCORE',rw:'NTIWATSINZE'},
  examPassMsg:{en:'You would pass the real one.',
               fr:'Tu passerais le vrai examen.',
               rw:'Wari gutsinda ikizamini nyacyo.'},
  examFailMsg:{en:'Keep going — review your mistakes.',
               fr:'Continue — révise tes erreurs.',
               rw:'Komeza — subiramo amakosa yawe.'},
  reviewTitle:{en:'My mistakes',fr:'Mes erreurs',rw:'Amakosa yanjye'},
  reviewBtn:{en:'MY MISTAKES',fr:'MES ERREURS',rw:'AMAKOSA'},
  reviewEmpty:{en:'nothing to review yet',fr:'rien à réviser pour l’instant',
               rw:'nta cyo gusubiramo'},
  reviewLeft:{en:'Mistakes left:',fr:'Erreurs restantes :',rw:'Amakosa asigaye:'},
  reviewDone:{en:'Notebook empty — well done!',fr:'Carnet vide — bravo !',
              rw:'Ikayi irarangiye — wakoze neza!'},
  toReview:{en:'to review',fr:'à réviser',rw:'byo gusubiramo'},
  zenNoSave:{en:'Practice run — progress not saved.',
             fr:'Entraînement — progression non enregistrée.',
             rw:'Imyitozo — iterambere ntiryabitswe.'},
  soon:{en:'Coming soon',fr:'Bientôt disponible',rw:'Birategerejwe'},
  chooseLang:{en:'Choose your language',fr:'Choisissez votre langue',rw:'Hitamo ururimi'},
  question:{en:'Question',fr:'Question',rw:'Ikibazo'},

  laneEnds:{en:'The lane ends ahead — slide left.',
            fr:'La voie se termine — glisse à gauche.',
            rw:'Umurongo urarangira — imukira ibumoso.'},

  correctIs:{en:'Correct answer:',fr:'Bonne réponse :',rw:'Igisubizo cyiza:'},
  routeName1:{en:'Umuseke Boulevard',fr:'Boulevard Umuseke',rw:'Umuhanda w’Umuseke'},
  routeNameN:{en:'Kigali Route',fr:'Route de Kigali',rw:'Inzira ya Kigali'},
  distance:{en:'Distance',fr:'Distance',rw:'Intera'},
  accuracy:{en:'Accuracy',fr:'Précision',rw:'Ukuri'},
  streak:{en:'Best streak',fr:'Meilleure série',rw:'Urukurikirane'},
  streakHud:{en:'streak',fr:'série',rw:'urukurikirane'},
  replay:{en:'Replay',fr:'Rejouer',rw:'Subiramo'},
  menuLbl:{en:'Menu',fr:'Menu',rw:'Ahabanza'},
  tutTitle:{en:'Welcome to DUTWARE!',fr:'Bienvenue dans DUTWARE !',rw:'Murakaza neza kuri DUTWARE!'},
  /* --- tutoriel interactif de premiere prise en main --- */
  tutWelcomeSub:{en:'Learn the controls by driving — about a minute.',
                 fr:'Apprends les commandes en conduisant — une minute environ.',
                 rw:'Wige uburyo bwo gutwara ukoresheje imodoka — bizatwara umunota umwe.'},
  tutStart:{en:'Start',fr:'Commencer',rw:'Tangira'},
  tutAccelTitle:{en:'ACCELERATE',fr:'ACCÉLÈRE',rw:'IHUTE'},
  tutAccelSub:{en:'Hold ↑ or W',fr:'Maintiens ↑ ou W',rw:'Fata ↑ cyangwa W'},
  tutSteerTitle:{en:'STEER',fr:'TOURNE',rw:'HINDURA UMURONGO'},
  tutSteerSub:{en:'Use ← and → to change lane',fr:'Utilise ← et → pour changer de voie',
               rw:'Koresha ← na → uhindure umurongo'},
  tutBrakeTitle:{en:'BRAKE',fr:'FREINE',rw:'GABANYA UMUVUDUKO'},
  tutBrakeSub:{en:'Hold ↓ or S',fr:'Maintiens ↓ ou S',rw:'Fata ↓ cyangwa S'},
  /* memes etapes, mais sur ecran tactile : le joueur a des boutons, pas un clavier */
  tutAccelSubT:{en:'Hold the accelerator button',
                fr:'Maintiens le bouton d’accélération',
                rw:'Fata buto yo kwihuta'},
  tutSteerSubT:{en:'Tap the arrows to change lane',
                fr:'Touche les flèches pour changer de voie',
                rw:'Kanda utwambi uhindure umurongo'},
  tutBrakeSubT:{en:'Hold the brake button',
                fr:'Maintiens le bouton de frein',
                rw:'Fata buto ya feri'},
  tutQuestionTitle:{en:'A QUESTION IS COMING',fr:'UNE QUESTION ARRIVE',rw:'IKIBAZO KIRAGERUKA'},
  tutQuestionSub:{en:'Read it on the road ahead.',fr:'Lis-la sur la route.',rw:'Soma ku muhanda uri imbere.'},
  tutChooseTitle:{en:'PICK YOUR LANE',fr:'CHOISIS TA VOIE',rw:'HITAMO UMURONGO WAWE'},
  tutChooseSub:{en:'Drive into the lane with the right answer.',
                fr:'Roule dans la voie de la bonne réponse.',
                rw:'Twara mu murongo w’igisubizo cy’ukuri.'},
  tutScoreTitle:{en:'LIVES & SCORE',fr:'VIES & SCORE',rw:'UBUZIMA N’AMANOTA'},
  tutScoreSub:{en:'Right answers score points. A wrong one costs a life.',
               fr:'Une bonne réponse rapporte des points. Une erreur coûte une vie.',
               rw:'Igisubizo cyiza gitanga amanota. Ikosa rigufata ubuzima.'},
  tutCompleteTitle:{en:'TUTORIAL COMPLETE',fr:'TUTORIEL TERMINÉ',rw:'IMYITOZO YARANGIYE'},
  tutCompleteSub:{en:'You know the controls — time to hit the real road.',
                  fr:'Tu connais les commandes — direction la vraie route.',
                  rw:'Umaze kumenya uburyo bwo gutwara — genda ku muhanda nyawo.'},
  tutPlayBtn:{en:'Start playing',fr:'Commencer à jouer',rw:'Tangira gukina'},
  tutReplayBtn:{en:'Replay tutorial',fr:'Rejouer le tutoriel',rw:'Ongera wige imyitozo'},
  tutRouteName:{en:'Driving School',fr:'Auto-école',rw:'Ishuri ry’Ubushoferi'},
  paused:{en:'Paused',fr:'En pause',rw:'Byahagaze'},
  resume:{en:'Resume',fr:'Reprendre',rw:'Komeza'},
  restart:{en:'Restart',fr:'Recommencer',rw:'Ongera utangire'},
  mainMenu:{en:'Main menu',fr:'Menu principal',rw:'Ahabanza'},
  go:{en:'GO!',fr:'PARTEZ !',rw:'GENDA!'},
  speedLbl:{en:'Speed',fr:'Vitesse',rw:'Umuvuduko'},
  gPaint:{en:'Paint',fr:'Peinture',rw:'Irangi'},
  gWheel:{en:'Wheels',fr:'Jantes',rw:'Amapine'},
  gPlate:{en:'Plate',fr:'Plaque',rw:'Iplaki'},
  gBadge:{en:'L badge',fr:'Badge L',rw:'Ikimenyetso L'},
  gHorn:{en:'Horn',fr:'Klaxon',rw:'Inzogera'},
  gCharm:{en:'Charm',fr:'Breloque',rw:'Umutako'},
  gHint:{en:'Drag to rotate the car',fr:'Glissez pour tourner la voiture',rw:'Kurura kugira ngo uzenguruke imodoka'},
  gStyle:{en:'Style',fr:'Style',rw:'Imisusire'},
  gVehicle:{en:'Vehicle',fr:'Véhicule',rw:'Imodoka'},
  gSpeedStat:{en:'Speed',fr:'Vitesse',rw:'Umuvuduko'},
  gGripStat:{en:'Grip',fr:'Adhérence',rw:'Kunamira'},
  gAccelStat:{en:'Accel.',fr:'Accél.',rw:'Kwihuta'},
  gRoutes:{en:'routes',fr:'routes',rw:'inzira'},
  cont:{en:'Continue',fr:'Continuer',rw:'Komeza'},
  cats:{signs:{en:'Signs',fr:'Panneaux',rw:'Ibyapa'},
        priority:{en:'Priority',fr:'Priorité',rw:'Ubusumbane'},
        speed:{en:'Speed',fr:'Vitesse',rw:'Umuvuduko'},
        safety:{en:'Safety',fr:'Sécurité',rw:'Umutekano'}},
  bestScore:{en:'Best score',fr:'Meilleur score',rw:'Amanota meza'},
  routesDone:{en:'routes done',fr:'routes finies',rw:'inzira zarangiye'},
  lastAcc:{en:'Last accuracy',fr:'Dernière précision',rw:'Ukuri kwa nyuma'},
  music:{en:'Music',fr:'Musique',rw:'Umuziki'},
  vMaster:{en:'General',fr:'Général',rw:'Ijwi ryose'},
  vEngine:{en:'Engine',fr:'Moteur',rw:'Moteri'},
  vEffects:{en:'Effects',fr:'Effets',rw:'Ijwi ry’ibikorwa'},
  vMusic:{en:'Music',fr:'Musique',rw:'Umuziki'},
  sound:{en:'Sound',fr:'Son',rw:'Amajwi'},
  language:{en:'Language',fr:'Langue',rw:'Ururimi'},
  close:{en:'Close',fr:'Fermer',rw:'Funga'},
  on:{en:'On',fr:'Oui',rw:'Yego'}, off:{en:'Off',fr:'Non',rw:'Oya'},
  /* --- profils locaux (comptes) — kinyarwanda a faire relire par un natif --- */
  routesDone1:{en:'route done',fr:'route finie',rw:'umuhanda warangiye'},
  accountLbl:{en:'Account',fr:'Compte',rw:'Konti'},
  accTitle:{en:'Account',fr:'Compte',rw:'Konti'},
  accSubOut:{en:'Sign in to keep your progress, or keep playing as a guest.',
             fr:'Connecte-toi pour garder ta progression, ou continue en invité.',
             rw:'Injira ubike iterambere ryawe, cyangwa komeza nk’umushyitsi.'},
  accOnDevice:{en:'Accounts on this device',fr:'Comptes sur cet appareil',
               rw:'Konti ziri kuri iyi mashini'},
  accGuestHas:{en:'Guest progress so far:',fr:'Progression en invité :',
               rw:'Iterambere nk’umushyitsi:'},
  accSignup:{en:'Create an account',fr:'Créer un compte',rw:'Kurema konti'},
  accSignupGo:{en:'Create my account',fr:'Créer mon compte',rw:'Rema konti yanjye'},
  accSignupSub:{en:'A free account keeps your progress on this device.',
                fr:'Un compte gratuit conserve ta progression sur cet appareil.',
                rw:'Konti y’ubuntu ibika iterambere ryawe kuri iyi mashini.'},
  accLogin:{en:'Sign in',fr:'Se connecter',rw:'Injira'},
  accLoginGo:{en:'Sign in',fr:'Se connecter',rw:'Injira'},
  accLoginSub:{en:'Enter your details to find your progress again.',
               fr:'Entre tes identifiants pour retrouver ta progression.',
               rw:'Andika ibiranga byawe usubire ku iterambere ryawe.'},
  accLogout:{en:'Sign out',fr:'Se déconnecter',rw:'Sohoka'},
  accBye:{en:'Signed out.',fr:'Déconnecté.',rw:'Wasohotse.'},
  accMoved:{en:'Account created — your guest progress has been transferred.',
            fr:'Compte créé — ta progression d’invité a été transférée.',
            rw:'Konti yaremwe — iterambere ryawe nk’umushyitsi ryimuwe.'},
  accWillMove:{en:'Your current progress will be transferred to the account.',
               fr:'Ta progression actuelle sera transférée sur le compte.',
               rw:'Iterambere ufite ubu rizimurirwa kuri konti.'},
  accCreated:{en:'Account created — progress is being saved.',
              fr:'Compte créé — ta progression est enregistrée.',
              rw:'Konti yaremwe — iterambere ribikwa.'},
  accGuestPlay:{en:'Continue without an account',fr:'Continuer sans compte',
                rw:'Komeza udafite konti'},
  accWelcome:{en:'Welcome to DUTWARE!',fr:'Bienvenue sur DUTWARE !',
              rw:'Murakaza neza kuri DUTWARE!'},
  accWelcomeSub:{en:'Create a free account to save your progress.',
                 fr:'Crée un compte gratuitement pour sauvegarder ta progression.',
                 rw:'Rema konti y’ubuntu ubike iterambere ryawe.'},
  accWelcomeNote:{en:'Without an account you can play normally, but your progress '+
                     'is not kept if you switch device or clear your browser.',
                  fr:'Sans compte, tu peux jouer normalement, mais ta progression '+
                     'ne sera pas conservée si tu changes d’appareil ou vides ton navigateur.',
                  rw:'Udafite konti urashobora gukina, ariko iterambere ntirizabikwa '+
                     'nihindura mashini cyangwa usibye amakuru y’umuyoboro.'},
  accIdent:{en:'Username or e-mail',fr:'Pseudo ou e-mail',rw:'Izina cyangwa imeyili'},
  accMail:{en:'E-mail address',fr:'Adresse e-mail',rw:'Aderesi imeyili'},
  accNoMail:{en:'no e-mail',fr:'pas d’e-mail',rw:'nta imeyili'},
  accPwRule:{en:'At least 8 characters, with letters and digits. '+
                'Stored hashed on this device, never sent anywhere.',
             fr:'8 caractères minimum, avec lettres et chiffres. '+
                'Stocké haché sur cet appareil, envoyé nulle part.',
             rw:'Nibura inyuguti 8, zirimo inyuguti n’imibare. '+
                'Bibikwa byahishwe kuri iyi mashini, ntibyoherezwa ahandi.'},
  accLevel:{en:'Level',fr:'Niveau',rw:'Urwego'},
  accToNext:{en:'XP to next level',fr:'XP avant le niveau suivant',rw:'XP mbere y’urwego rukurikira'},
  accLevelUp:{en:'Level up! Now level',fr:'Niveau supérieur ! Niveau',rw:'Urwego rushya! Urwego'},
  accGames:{en:'Games',fr:'Parties',rw:'Imikino'},
  accRight:{en:'Correct',fr:'Bonnes',rw:'Byiza'},
  accWrong:{en:'Wrong',fr:'Erreurs',rw:'Amakosa'},
  accToFix:{en:'To review',fr:'À réviser',rw:'Byo gusubiramo'},
  accExams:{en:'Mock exam history',fr:'Historique des examens',rw:'Amateka y’ibizamini'},
  accNoExam:{en:'No mock exam taken yet.',fr:'Aucun examen blanc passé.',
             rw:'Nta kizamini cy’igerageza cyakozwe.'},
  accDelete:{en:'Delete this account',fr:'Supprimer ce compte',rw:'Siba iyi konti'},
  eMail:{en:'Enter a valid e-mail address.',fr:'Entre une adresse e-mail valide.',
         rw:'Andika aderesi imeyili nyayo.'},
  eMailUsed:{en:'This e-mail is already used.',fr:'Cette adresse est déjà utilisée.',
             rw:'Iyi aderesi yamaze gukoreshwa.'},
  eLoginNeed:{en:'Enter your username or e-mail.',fr:'Entre ton pseudo ou ton e-mail.',
              rw:'Andika izina ryawe cyangwa imeyili.'},
  eNoAccount:{en:'No account found with these details.',
              fr:'Aucun compte trouvé avec ces identifiants.',
              rw:'Nta konti ibonetse kuri ibi biranga.'},
  accPwShort:{en:'At least 8 characters.',fr:'8 caractères minimum.',rw:'Nibura inyuguti 8.'},
  accPwMix:{en:'Mix letters and digits.',fr:'Mélange lettres et chiffres.',
            rw:'Vanga inyuguti n’imibare.'},
  accHaveOne:{en:'Already have an account? Sign in',
              fr:'Déjà un compte ? Se connecter',rw:'Usanzwe ufite konti? Injira'},
  accNoneYet:{en:'No account yet? Create one',
              fr:'Pas encore de compte ? En créer un',rw:'Nta konti? Rema imwe'},
  accSub:{en:'Progress, stats and garage are kept per profile — on this device only.',
          fr:'Progression, stats et garage sont gardés par profil — sur cet appareil uniquement.',
          rw:'Iterambere, imibare na garaje bibikwa kuri buri mwirondoro — kuri iyi mashini gusa.'},
  accNew:{en:'New profile',fr:'Nouveau profil',rw:'Umwirondoro mushya'},
  accGuest:{en:'Guest',fr:'Invité',rw:'Umushyitsi'},
  accInUse:{en:'In use',fr:'Actif',rw:'Urakoreshwa'},
  accHasPw:{en:'Password protected',fr:'Protégé par mot de passe',rw:'Urinzwe n’ijambobanga'},
  accHint:{en:'No profile yet — everything is saved under Guest.',
           fr:'Aucun profil pour l’instant — tout est enregistré sous Invité.',
           rw:'Nta mwirondoro uhari — byose bibikwa munsi y’Umushyitsi.'},
  accDelArm:{en:'Tap again to delete',fr:'Touchez encore pour supprimer',rw:'Ongera ukande usibe'},
  accDeleted:{en:'Profile deleted',fr:'Profil supprimé',rw:'Umwirondoro wasibwe'},
  accHello:{en:'Hello',fr:'Bonjour',rw:'Muraho'},
  authNew:{en:'Create a profile',fr:'Créer un profil',rw:'Kurema umwirondoro'},
  authIn:{en:'Sign in',fr:'Se connecter',rw:'Injira'},
  authNewSub:{en:'A new profile starts from zero — the Guest progress stays untouched.',
              fr:'Un nouveau profil démarre à zéro — la progression Invité reste intacte.',
              rw:'Umwirondoro mushya utangira ku busa — iby’Umushyitsi ntibihinduka.'},
  authInSub:{en:'This profile is protected by a password.',
             fr:'Ce profil est protégé par un mot de passe.',
             rw:'Uyu mwirondoro urinzwe n’ijambobanga.'},
  fName:{en:'Profile name',fr:'Nom du profil',rw:'Izina ry’umwirondoro'},
  fPass:{en:'Password',fr:'Mot de passe',rw:'Ijambobanga'},
  fPass2:{en:'Confirm password',fr:'Confirmer le mot de passe',rw:'Emeza ijambobanga'},
  fPassHelp:{en:'Optional — 4 characters minimum. Stored on this device, never sent anywhere.',
             fr:'Facultatif — 4 caractères minimum. Gardé sur cet appareil, envoyé nulle part.',
             rw:'Si itegeko — nibura inyuguti 4. Bibikwa kuri iyi mashini, ntibyoherezwa ahandi.'},
  fShow:{en:'Show',fr:'Afficher',rw:'Erekana'},
  fHide:{en:'Hide',fr:'Masquer',rw:'Hisha'},
  fCreate:{en:'Create',fr:'Créer',rw:'Rema'},
  fCancel:{en:'Cancel',fr:'Annuler',rw:'Hagarika'},
  eName:{en:'Enter a name of 2 to 16 characters.',
         fr:'Entrez un nom de 2 à 16 caractères.',
         rw:'Andika izina ry’inyuguti 2 kugeza kuri 16.'},
  eNameUsed:{en:'This name is already taken.',fr:'Ce nom est déjà pris.',rw:'Iri zina ryarafashwe.'},
  ePassShort:{en:'At least 4 characters.',fr:'4 caractères minimum.',rw:'Nibura inyuguti 4.'},
  ePassMatch:{en:'The two passwords are different.',
              fr:'Les deux mots de passe sont différents.',
              rw:'Amagambo abanga yombi aratandukanye.'},
  ePassNeed:{en:'Enter the password.',fr:'Entrez le mot de passe.',rw:'Andika ijambobanga.'},
  fForgot:{en:'Forgot the password?',fr:'Mot de passe oublié ?',rw:'Wibagiwe ijambobanga?'},
  fForgotAsk:{en:'Delete this profile and its progress?',
              fr:'Supprimer ce profil et sa progression ?',
              rw:'Gusiba uyu mwirondoro n’iterambere rye?'},
  ePassWrong:{en:'Wrong password — try again.',
              fr:'Mot de passe incorrect — réessayez.',
              rw:'Ijambobanga siryo — ongera ugerageze.'},
  /* --- comptes en ligne (Phase 4) — kinyarwanda a faire relire par un natif --- */
  accSignupSubCloud:{en:'A free account saves your progress online, on all your devices.',
    fr:'Un compte gratuit sauvegarde ta progression en ligne, sur tous tes appareils.',
    rw:'Konti y’ubuntu ibika iterambere ryawe kuri interineti, ku bikoresho byawe byose.'},
  accPwRuleCloud:{en:'At least 8 characters, with letters and digits.',
    fr:'8 caractères minimum, avec lettres et chiffres.',
    rw:'Nibura inyuguti 8, zirimo inyuguti n’imibare.'},
  accCheckMail:{en:'Almost there! We sent a link to {mail}. Open it to activate your account (check your spam folder too).',
    fr:'Presque fini ! Nous avons envoyé un lien à {mail}. Ouvre-le pour activer ton compte (regarde aussi dans les spams).',
    rw:'Hasigaye gato! Twohereje ihuza kuri {mail}. Rifungure kugira ngo ukoreshe konti yawe (reba no muri spam).'},
  accNotConfirmed:{en:'Confirm your e-mail first: open the link we sent you (check spam too).',
    fr:'Confirme d’abord ton e-mail : ouvre le lien que nous t’avons envoyé (regarde aussi les spams).',
    rw:'Banza wemeze imeyili yawe: fungura ihuza twakohereje (reba no muri spam).'},
  accBadLogin:{en:'Wrong e-mail or password.',fr:'E-mail ou mot de passe incorrect.',
    rw:'Imeyili cyangwa ijambobanga si byo.'},
  accOffline:{en:'No connection. Check your internet and try again.',
    fr:'Pas de connexion. Vérifie ton internet et réessaie.',
    rw:'Nta interineti. Reba murandasi yawe wongere ugerageze.'},
  accTooMany:{en:'Too many attempts. Wait a few minutes and try again.',
    fr:'Trop de tentatives. Attends quelques minutes et réessaie.',
    rw:'Wagerageje kenshi. Tegereza iminota mike wongere ugerageze.'},
  accServerErr:{en:'Something went wrong. Try again in a moment.',
    fr:'Un problème est survenu. Réessaie dans un instant.',
    rw:'Hari ikibazo cyabaye. Ongera ugerageze mu kanya.'},
  accUseMail:{en:'Online accounts sign in with their e-mail address.',
    fr:'Les comptes en ligne se connectent avec leur adresse e-mail.',
    rw:'Konti zo kuri interineti zinjirwamo hakoreshejwe imeyili.'},
  accResetSent:{en:'If an account uses this address, a link to choose a new password is on its way. Check your inbox (and spam).',
    fr:'Si un compte utilise cette adresse, un lien pour choisir un nouveau mot de passe arrive. Regarde ta boîte mail (et les spams).',
    rw:'Niba hari konti ikoresha iyi aderesi, ihuza ryo guhitamo ijambobanga rishya rirakugeraho. Reba imeyili yawe (na spam).'},
  accNeedMail:{en:'Type your e-mail address first.',fr:'Tape d’abord ton adresse e-mail.',
    rw:'Banza wandike aderesi imeyili yawe.'},
  accResetTitle:{en:'New password',fr:'Nouveau mot de passe',rw:'Ijambobanga rishya'},
  accResetGo:{en:'Save my new password',fr:'Enregistrer mon mot de passe',rw:'Bika ijambobanga rishya'},
  accResetDone:{en:'Password changed — you are signed in.',fr:'Mot de passe changé — tu es connecté.',
    rw:'Ijambobanga ryahinduwe — winjiye.'},
  accSamePw:{en:'Choose a password different from the old one.',
    fr:'Choisis un mot de passe différent de l’ancien.',
    rw:'Hitamo ijambobanga ritandukanye n’irya kera.'},
  accConfirmed:{en:'E-mail confirmed — welcome!',fr:'E-mail confirmé — bienvenue !',
    rw:'Imeyili yemejwe — murakaza neza!'},
  accLinkExpired:{en:'This link has expired or was already used. Ask for a new one.',
    fr:'Ce lien a expiré ou a déjà servi. Demandes-en un nouveau.',
    rw:'Iri huza ryarangiye cyangwa ryarakoreshejwe. Saba irindi.'},
  accSessionEnded:{en:'Your session has ended. Please sign in again.',
    fr:'Ta session a expiré. Reconnecte-toi.',
    rw:'Igihe cyawe cyarangiye. Ongera winjire.'},
  accDelFail:{en:'Could not delete the account right now. Check your connection.',
    fr:'Impossible de supprimer le compte pour l’instant. Vérifie ta connexion.',
    rw:'Ntibishobotse gusiba konti ubu. Reba interineti yawe.'},
  accNotOpen:{en:'Online accounts are not open to everyone yet. You can keep playing as a guest.',
    fr:'Les comptes en ligne ne sont pas encore ouverts à tous. Tu peux continuer en invité.',
    rw:'Konti zo kuri interineti ntiziraboneka kuri bose. Ushobora gukomeza nk’umushyitsi.'},
  accVerSignup:{en:'Confirm your e-mail',fr:'Confirme ton e-mail',rw:'Emeza imeyili yawe'},
  accVerRecovery:{en:'Reset your password',fr:'Réinitialise ton mot de passe',rw:'Hindura ijambobanga ryawe'},
  accVerInvite:{en:'Accept the invitation',fr:'Accepte l’invitation',rw:'Emera ubutumire'},
  accVerEmail:{en:'Confirm your new e-mail',fr:'Confirme ta nouvelle adresse',rw:'Emeza imeyili nshya'},
  accVerMagic:{en:'Sign in',fr:'Connexion',rw:'Injira'},
  accVerSub:{en:'Tap Continue to finish.',fr:'Touche Continuer pour terminer.',rw:'Kanda Komeza urangize.'},
  accContinue:{en:'Continue',fr:'Continuer',rw:'Komeza'},
  accMailChanged:{en:'E-mail address changed.',fr:'Adresse e-mail modifiée.',rw:'Aderesi imeyili yahinduwe.'},
  accMailHalf:{en:'Confirmed. Now open the link sent to your other address.',
    fr:'Confirmé. Ouvre maintenant le lien envoyé à ton autre adresse.',
    rw:'Byemejwe. Ubu fungura ihuza ryoherejwe kuri aderesi yawe indi.'},
  accCaptcha:{en:'The anti-robot check is not finished. Wait a moment and try again.',
    fr:'La vérification anti-robot n’est pas terminée. Attends un instant et réessaie.',
    rw:'Isuzuma ry’uko utari robo ntirirarangira. Tegereza gato wongere ugerageze.'},
  accOnline:{en:'online account',fr:'compte en ligne',rw:'konti yo kuri interineti'},
};
let LANG = localStorage.getItem('tugende_lang') || null;
/* ================= LANGUE DE L’INTERFACE =============================
   Decision de l’utilisateur (7 decembre 2026) : le kinyarwanda de
   l’interface etait difficile a suivre. Les ENONCES, les reponses et les
   lecons restent en kinyarwanda — c’est la que la langue sert a comprendre
   la question — mais les menus, boutons, reglages et panneaux repassent en
   anglais.

   Rien n’est supprime : les 187 traductions restent dans I18N. Retirer la
   ligne `LANG===’rw’` ci-dessous rendrait l’interface entierement
   kinyarwanda, et ajouter une cle a RW_GARDE la reactive au cas par cas. */

/** Cles qui gardent le kinyarwanda meme quand l’interface est en anglais :
    le slogan, et le panneau de bord de route — qui n’est pas de
    l’interface mais du decor. */
// 'correctIs' : debut de la correction (« Bonne reponse : ... »). La correction
// est une lecon, elle reste dans la langue de la question.
const RW_GARDE = new Set(['playTag', 'keepRight', 'correctIs']);

/** Langue des textes d’INTERFACE. Le contenu des questions ne passe pas
    par ici : il lit LANG directement. */
const langueUI = () => (LANG === 'rw' ? 'en' : LANG);

const T = k => {
  const e = I18N[k];
  if (!e) return k;
  const L = RW_GARDE.has(k) ? LANG : langueUI();
  return e[L] || e.en;
};

/* ===================== JOURNAL DE DIAGNOSTIC ============================
   Sur un telephone il n'y a pas de console. Une erreur se traduit par « le
   jeu ne marche pas », sans rien a rapporter : ni message, ni ligne, ni
   appareil. On garde donc les vingt dernieres dans localStorage, et on les
   signale a l'ecran pour que le testeur sache qu'il s'est passe quelque
   chose au lieu de croire a un simple ralentissement.

   Rien n'est envoye nulle part : le journal reste sur l'appareil, comme le
   reste. Il se lit avec DUTWARE_DIAG() depuis une console de bureau, ou se
   recopie depuis la capture d'ecran du message.                            */
(function(){
  const CLE='tug_diag';
  let derniere='';
  function noter(type,msg,ou){
    const texte=String(msg==null?'?':(msg.message||msg)).slice(0,300);
    try{
      const j=JSON.parse(localStorage.getItem(CLE)||'[]');
      j.push({t:new Date().toISOString(),type,msg:texte,ou:String(ou||'').slice(0,140),
              ecran:innerWidth+'x'+innerHeight,ua:navigator.userAgent.slice(0,120)});
      localStorage.setItem(CLE,JSON.stringify(j.slice(-20)));   // plafonne : pas de stockage qui enfle
    }catch(e){}
    // Une erreur dans la boucle de rendu se repete soixante fois par seconde.
    // Sans ce garde, l'ecran se couvrirait de messages identiques.
    if(texte===derniere)return;
    derniere=texte;
    try{ if(typeof toast==='function')toast('⚠ '+texte.slice(0,90)); }catch(e){}
  }
  addEventListener('error',e=>noter('erreur',e.error||e.message,
    (e.filename||'').split('/').pop()+':'+(e.lineno||'')));
  addEventListener('unhandledrejection',e=>noter('promesse',e.reason,''));
  /** Journal complet, en texte. A appeler depuis la console. */
  window.DUTWARE_DIAG=function(){
    try{ return localStorage.getItem(CLE)||'[]'; }catch(e){ return '[]'; }
  };
  /** Vide le journal. */
  window.DUTWARE_DIAG_RESET=function(){
    try{ localStorage.removeItem(CLE); derniere=''; return 'journal vide'; }catch(e){ return 'echec'; }
  };
})();

/* ====================== PROFILS LOCAUX (COMPTES) ========================
   Plusieurs joueurs sur le meme appareil, chacun avec sa progression.
   Tout est local : rien ne part sur le reseau, le jeu reste un fichier
   autonome qui marche hors ligne par double-clic.
   Le mot de passe est facultatif ; il protege un profil des autres joueurs
   de la maison — ce n'est pas un secret de niveau serveur (qui ouvre les
   outils du navigateur lit le localStorage).
   ======================================================================= */

/* SHA-256 en JS pur : crypto.subtle n'existe pas en contexte file://, et le
   jeu doit fonctionner par double-clic. Sert a ne jamais stocker le mot de
   passe en clair. */
const SHA_K=[
 0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
 0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
 0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
 0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
 0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
 0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
 0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
 0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
function sha256(str){
  const b=[];
  for(let i=0;i<str.length;i++){                     // encodage UTF-8
    let c=str.charCodeAt(i);
    if(c<0x80)b.push(c);
    else if(c<0x800)b.push(0xc0|c>>6,0x80|c&63);
    else if(c<0xd800||c>=0xe000)b.push(0xe0|c>>12,0x80|(c>>6)&63,0x80|c&63);
    else{i++;c=0x10000+(((c&0x3ff)<<10)|(str.charCodeAt(i)&0x3ff));
         b.push(0xf0|c>>18,0x80|(c>>12)&63,0x80|(c>>6)&63,0x80|c&63);}
  }
  const bits=b.length*8;
  b.push(0x80);
  while(b.length%64!==56)b.push(0);
  b.push(0,0,0,0,(bits>>>24)&255,(bits>>>16)&255,(bits>>>8)&255,bits&255);
  let H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const w=new Array(64),rr=(x,n)=>(x>>>n)|(x<<(32-n));
  for(let i=0;i<b.length;i+=64){
    for(let t=0;t<16;t++)w[t]=(b[i+4*t]<<24)|(b[i+4*t+1]<<16)|(b[i+4*t+2]<<8)|b[i+4*t+3];
    for(let t=16;t<64;t++){
      const s0=rr(w[t-15],7)^rr(w[t-15],18)^(w[t-15]>>>3);
      const s1=rr(w[t-2],17)^rr(w[t-2],19)^(w[t-2]>>>10);
      w[t]=(w[t-16]+s0+w[t-7]+s1)|0;
    }
    let a=H[0],bb=H[1],c=H[2],d=H[3],e=H[4],f=H[5],g=H[6],h=H[7];
    for(let t=0;t<64;t++){
      const S1=rr(e,6)^rr(e,11)^rr(e,25), ch=(e&f)^(~e&g);
      const t1=(h+S1+ch+SHA_K[t]+w[t])|0;
      const S0=rr(a,2)^rr(a,13)^rr(a,22), mj=(a&bb)^(a&c)^(bb&c);
      const t2=(S0+mj)|0;
      h=g;g=f;f=e;e=(d+t1)|0;d=c;c=bb;bb=a;a=(t1+t2)|0;
    }
    H=[(H[0]+a)|0,(H[1]+bb)|0,(H[2]+c)|0,(H[3]+d)|0,(H[4]+e)|0,(H[5]+f)|0,(H[6]+g)|0,(H[7]+h)|0];
  }
  return H.map(x=>(x>>>0).toString(16).padStart(8,'0')).join('');
}
// etirement : rend une attaque par dictionnaire hors ligne nettement plus lente
function hashPw(pw,salt){let h=salt+'|'+pw;for(let i=0;i<2000;i++)h=sha256(h+'|'+i);return h;}
// Sel aleatoire : crypto.getRandomValues est disponible meme en file://
// (contrairement a crypto.subtle). Math.random, previsible, ne sert qu'en repli.
function newSalt(){
  try{const a=new Uint8Array(16);crypto.getRandomValues(a);
    return Array.from(a,x=>x.toString(16).padStart(2,'0')).join('');}
  catch(e){return Math.random().toString(36).slice(2)+Date.now().toString(36);}
}

/* ====================== COMPTES (table « users ») =======================
   Le jeu ne parle a aucun serveur : tout vit dans le localStorage du
   navigateur. Les enregistrements portent malgre tout les noms de colonnes
   d'une vraie base — id, username, email, password_hash, salt, created_at —
   pour qu'un passage ulterieur a SQLite ou Postgres soit une transposition,
   pas une reecriture. Voir la note « MIGRATION SERVEUR » plus bas.
   ====================================================================== */
const Profiles={
  _d:null,
  load(){
    if(this._d)return this._d;
    try{this._d=JSON.parse(localStorage.getItem('tug_profiles'));}catch(e){this._d=null;}
    if(!this._d||!Array.isArray(this._d.list))this._d={v:2,list:[],active:null};
    // v1 -> v2 : les comptes crees avant l'arrivee de l'e-mail sont conserves
    // tels quels, avec un email nul. Aucun joueur ne perd son compte.
    if(this._d.v!==2){
      this._d.list=this._d.list.map(u=>({
        id:u.id, username:u.username||u.name||'', email:u.email||null,
        password_hash:u.password_hash||u.hash||null, salt:u.salt||null,
        created_at:u.created_at||u.made||Date.now()}));
      this._d.v=2;
      localStorage.setItem('tug_profiles',JSON.stringify(this._d));
    }
    return this._d;
  },
  save(){localStorage.setItem('tug_profiles',JSON.stringify(this.load()));},
  all(){return this.load().list;},
  // null = mode Invite : on garde les cles historiques, la progression
  // existante n'est jamais perdue par l'arrivee des profils.
  activeId(){const d=this.load();return d.active&&d.list.some(p=>p.id===d.active)?d.active:null;},
  active(){const id=this.activeId();return id?this.all().find(p=>p.id===id):null;},
  name(){const p=this.active();return p?p.username:null;},
  byName(n){const k=n.trim().toLowerCase();
    return this.all().find(p=>(p.username||'').toLowerCase()===k)||null;},
  byEmail(e){const k=(e||'').trim().toLowerCase();
    return k?this.all().find(p=>(p.email||'').toLowerCase()===k)||null:null;},
  /* Identifiant de connexion : pseudo OU e-mail, comme demande. */
  byLogin(v){return this.byEmail(v)||this.byName(v);},
  /* Profils LOCAUX seulement (mot de passe gere sur l'appareil). Les comptes
     en ligne (cloud:true) se connectent toujours par Supabase, jamais ici. */
  localByLogin(v){const k=(v||'').trim().toLowerCase();if(!k)return null;
    return this.all().find(p=>!p.cloud&&((p.email||'').toLowerCase()===k||(p.username||'').toLowerCase()===k))||null;},
  /* Compte en ligne : une entree dans la liste de l'appareil, d'identifiant
     'sb_'+uuid. Elle ne contient ni mot de passe ni jeton. */
  upsertCloud(user){
    const d=this.load(),id='sb_'+user.id;
    let p=d.list.find(x=>x.id===id);const nouveau=!p;
    if(!p){p={id,username:(user.username||(user.email||'').split('@')[0]||'Player').slice(0,24),
      email:user.email||null,cloud:true,uid:user.id,password_hash:null,salt:null,created_at:Date.now()};
      d.list.push(p);}
    else{p.email=user.email||p.email;if(user.username)p.username=user.username;}
    this.save();return {id,nouveau};
  },
  create(username,email,salt,hash){
    const id='p'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
    this.load().list.push({id,username:username.trim(),email:(email||'').trim()||null,
      password_hash:hash||null,salt:salt||null,created_at:Date.now()});
    this.load().active=id;this.save();return id;
  },
  logout(){this.load().active=null;this.save();},
  setActive(id){this.load().active=id;this.save();},
  remove(id){
    const d=this.load();
    d.list=d.list.filter(p=>p.id!==id);
    if(d.active===id)d.active=null;
    this.save();PStore.wipe(id);
  },
};
// cles rattachees au joueur : prefixees par profil, brutes en mode Invite
const PKEYS=['tugende_stats','tugende_best','tug_routeprog','tugende_car','tugende_tutorial',
  'tug_errors','tug_exam','tug_progress','tug_examlog'];
/* ------------- reprise de la progression invite -----------------------
   Quand un joueur s'inscrit apres avoir joue en invite, ce qu'il a fait le
   suit. On DEPLACE : copier laisserait un double cote invite, qui
   reapparaitrait a la deconnexion comme si la progression s'etait dedoublee. */
function guestHasProgress(){
  try{
    const s=JSON.parse(localStorage.getItem('tugende_stats')||'null');
    const p=JSON.parse(localStorage.getItem('tug_progress')||'null');
    const r=JSON.parse(localStorage.getItem('tug_routeprog')||'null');
    return !!((s&&s.routes>0)||(p&&(p.xp>0||p.games_played>0||p.correct_answers>0))
              ||(r&&Object.keys(r).length));
  }catch(e){return false;}
}
/* Copie (sans deplacer) la progression d'un profil local vers un autre :
   un profil local de l'appareil reste intact quand son joueur cree un
   compte en ligne. */
function copyProfileTo(from,to){
  PKEYS.forEach(k=>{
    const v=localStorage.getItem('tug_u_'+from+'_'+k);
    if(v!==null)localStorage.setItem('tug_u_'+to+'_'+k,v);
  });
}
function transferGuestTo(id){
  let n=0;
  PKEYS.forEach(k=>{
    const v=localStorage.getItem(k);
    if(v===null)return;
    localStorage.setItem('tug_u_'+id+'_'+k,v);
    localStorage.removeItem(k);
    n++;
  });
  return n;
}
const PStore={
  key(k){const id=Profiles.activeId();return id?('tug_u_'+id+'_'+k):k;},
  get(k){return localStorage.getItem(this.key(k));},
  set(k,v){localStorage.setItem(this.key(k),v);},
  raw(id,k){return localStorage.getItem(id?('tug_u_'+id+'_'+k):k);},
  wipe(id){PKEYS.forEach(k=>localStorage.removeItem('tug_u_'+id+'_'+k));},
};

/* ------------------- table « user_progress » -------------------------
   Une ligne par joueur. PStore prefixe la cle par l'identifiant du compte :
   deux joueurs sur le meme appareil ne peuvent pas se lire ni s'ecraser. */
var syncMute=false, syncTimer=null;   // synchronisation des comptes en ligne
const XP_BONNE=10, XP_PARTIE=40, XP_EXAMEN=150, XP_PALIER=120;
function niveauPour(xp){return 1+Math.floor(Math.sqrt(Math.max(0,xp)/XP_PALIER));}
function xpDuNiveau(n){return XP_PALIER*(n-1)*(n-1);}
const Progress={
  vide(){return {xp:0,level:1,games_played:0,best_score:0,correct_answers:0,wrong_answers:0};},
  load(){try{return Object.assign(this.vide(),JSON.parse(PStore.get('tug_progress'))||{});}
         catch(e){return this.vide();}},
  save(p){p.level=niveauPour(p.xp);PStore.set('tug_progress',JSON.stringify(p));
    if(!syncMute)scheduleCloudSync();   // compte en ligne : envoi differe
    return p;},
  ajouteXp(n){const p=this.load();const avant=p.level;p.xp+=n;this.save(p);
    return {progres:p,monte:p.level>avant};},
  bonneReponse(){const p=this.load();p.correct_answers++;p.xp+=XP_BONNE;
    const avant=p.level;this.save(p);return p.level>avant;},
  mauvaiseReponse(){const p=this.load();p.wrong_answers++;this.save(p);},
  finPartie(score){const p=this.load();
    p.games_played++;p.best_score=Math.max(p.best_score,score||0);p.xp+=XP_PARTIE;
    const avant=p.level;this.save(p);return p.level>avant;},
};
/* ------------------- historique des examens blancs ------------------- */
const ExamHistory={
  load(){try{return JSON.parse(PStore.get('tug_examlog'))||[];}catch(e){return [];}},
  save(l){PStore.set('tug_examlog',JSON.stringify(l.slice(-50)));},   // 50 dernieres
  add(score,total,passed){
    const l=this.load();
    l.push({taken_at:Date.now(),score,total,passed:!!passed});
    this.save(l);return l;
  },
};

/* Carnet d'erreurs : chaque question ratee y entre et n'en sort qu'apres
   DEUX bonnes reponses d'affilee. Une seule reussite peut etre un coup de
   chance ; deux, beaucoup moins. */
const ErrorBook={
  load(){try{return JSON.parse(PStore.get('tug_errors'))||{};}catch(e){return {};}},
  save(o){PStore.set('tug_errors',JSON.stringify(o));},
  miss(q){
    const id=qidOf(q);
    // la route 1 est scriptee : ses questions n'existent pas dans la banque,
    // les compter gonflerait un carnet qu'on ne pourrait pas reviser
    if(qidMap()[id]===undefined)return;
    const o=this.load();
    const e=o[id]||{n:0,ok:0};
    e.n++;e.ok=0;e.t=Date.now();o[id]=e;this.save(o);
  },
  hit(q){
    const o=this.load(),id=qidOf(q);
    if(!o[id])return;
    o[id].ok=(o[id].ok||0)+1;
    if(o[id].ok>=2)delete o[id]; else o[id].t=Date.now();
    this.save(o);
  },
  count(){return Object.keys(this.load()).length;},
  clear(){PStore.set('tug_errors','{}');},
};
/* Resultats d'examen blanc, par profil. */
const ExamStore={
  load(){try{return JSON.parse(PStore.get('tug_exam'))||{best:0,last:null,tries:0,passed:false};}
         catch(e){return {best:0,last:null,tries:0,passed:false};}},
  save(o){PStore.set('tug_exam',JSON.stringify(o));},
  record(score,total){
    const o=this.load();
    o.tries++;o.last=score;o.best=Math.max(o.best,score);
    if(score>=EXAM.pass)o.passed=true;
    this.save(o);return o;
  },
};

/* real, persistent progression (menu chip) */
const Stats={
  load(){try{return JSON.parse(PStore.get('tugende_stats'))||{routes:0,best:0,lastAcc:null};}
         catch(e){return {routes:0,best:0,lastAcc:null};}},
  save(s){PStore.set('tugende_stats',JSON.stringify(s));},
  record(score,accPct){const s=this.load();s.routes++;s.best=Math.max(s.best,score);
    s.lastAcc=accPct;this.save(s);},
};
/* premiere prise en main : une seule fois par profil (cle rattachee via PStore) */
const TutorialFlag={
  isDone(){return PStore.get('tugende_tutorial')==='1';},
  setDone(v){PStore.set('tugende_tutorial',v?'1':'0');},
};
function refreshPlayerChip(){
  const s=Stats.load(),el=$('playerchip');
  if(!el)return;
  const nm=Profiles.name();
  // visible des qu'il y a quelque chose a montrer : un profil, ou une course finie
  if(s.routes<1&&!nm){el.hidden=true;return;}
  el.hidden=false;
  $('pc_namev').textContent=nm||T('accGuest');
  if(nm){const pr=Progress.load();
    $('pc_namev').textContent=nm+'  ·  '+T('accLevel').toLowerCase()+' '+pr.level;}
  el.setAttribute('aria-label',(nm||T('accGuest'))+' — '+T('accountLbl'));
  $('pc_best').textContent=s.best;
  $('pc_bestlbl').textContent=T('bestScore');
  $('pc_routes').textContent=s.routes;
  $('pc_routeslbl').textContent=T(s.routes===1?'routesDone1':'routesDone');
  $('pc_acclbl').textContent=s.lastAcc==null?'':T('lastAcc')+' · '+s.lastAcc+'%';
  requestAnimationFrame(()=>{$('pc_fill').style.width=(s.lastAcc||0)+'%';});
}

/* ====================== ROUTE 1 — THE 10 SCRIPTED QUESTIONS ============= */
/* Kinyarwanda strings drafted for the slice — flag for native review.      */
const ROUTE1_QUESTIONS = [
 {lanes:2,cat:'speed',sign:'speed50',stage:null,
  q:{en:'This sign means the speed limit is—',fr:'Ce panneau signifie que la vitesse est limitée à—',rw:'Iki cyapa kivuga ko umuvuduko ntarengwa ari—'},
  opts:[{en:'50 km/h',fr:'50 km/h',rw:'50 km/h'},{en:'80 km/h',fr:'80 km/h',rw:'80 km/h'}],correct:0,
  lesson:{en:'Round sign, red border, number inside — that is a maximum speed. In town, that is usually 50.',
          fr:'Panneau rond, bordure rouge, chiffre au centre — c’est une vitesse maximale. En ville, c’est généralement 50.',
          rw:'Icyapa cy’uruziga rufite umupaka utukura n’umubare imbere — ni umuvuduko ntarengwa. Mu mujyi akenshi ni 50.'},
  // version courte, affichee sur telephone (le kinyarwanda est deja court)
  lessonCourt:{en:'Round sign, red border, number = speed limit. In town: usually 50.',fr:'Rond, bordure rouge, chiffre = vitesse maximale. En ville : souvent 50.'}},
 {lanes:2,cat:'safety',sign:'zebra',stage:'zebra',
  q:{en:'Children are waiting to cross. You should—',fr:'Des enfants attendent pour traverser. Vous devez—',rw:'Abana bategereje kwambuka. Ugomba—'},
  opts:[{en:'Slow and prepare to stop',fr:'Ralentir et se préparer à s’arrêter',rw:'Kugabanya umuvuduko witegure guhagarara'},
        {en:'Maintain speed, they will wait',fr:'Garder sa vitesse, ils attendront',rw:'Gukomeza umuvuduko, bazategereza'}],correct:0,
  lesson:{en:'Pedestrians at a marked crossing always have priority once they are waiting to cross.',
          fr:'Les piétons à un passage marqué ont toujours la priorité dès qu’ils attendent pour traverser.',
          rw:'Abanyamaguru bategereje ku kambukiro bafite uburenganzira bwo kwambuka mbere.'},
  // version courte, affichee sur telephone (le kinyarwanda est deja court)
  lessonCourt:{en:'Pedestrians waiting at a crossing have priority.',fr:'Piétons qui attendent au passage : ils ont la priorité.'}},
 {lanes:2,cat:'signs',sign:'noentry',stage:'sidestreet',
  q:{en:'This sign means—',fr:'Ce panneau signifie—',rw:'Iki cyapa kivuga—'},
  opts:[{en:'No entry this way',fr:'Sens interdit',rw:'Kwinjira birabujijwe'},
        {en:'One-way, this direction only',fr:'Sens unique, dans ce sens',rw:'Inzira y’icyerekezo kimwe'}],correct:0,
  lesson:{en:'A solid red circle with a white bar is “no entry” — nobody may enter from this side.',
          fr:'Un cercle rouge plein avec une barre blanche signifie « sens interdit » — personne ne peut entrer par ce côté.',
          rw:'Uruziga rutukura rufite akarongo kera hagati bivuga ko kwinjira bibujijwe kuri uru ruhande.'},
  // version courte, affichee sur telephone (le kinyarwanda est deja court)
  lessonCourt:{en:'Red circle, white bar = no entry.',fr:'Cercle rouge, barre blanche = sens interdit.'}},
 {lanes:3,cat:'priority',sign:'sideroad',stage:'sideroad',
  q:{en:'A car is joining from the side road. Who has priority?',fr:'Une voiture arrive de la route secondaire. Qui a la priorité ?',rw:'Imodoka iri kuva mu muhanda muto. Ni nde ubanza?'},
  opts:[{en:'I do, I’m on the main road',fr:'Moi, je suis sur la route principale',rw:'Ni njye, ndi mu muhanda munini'},
        {en:'They do, they arrived first',fr:'Elle, elle est arrivée en premier',rw:'Ni yo, yaje mbere'},
        {en:'We each take turns',fr:'Chacun son tour',rw:'Dusimburana'}],correct:0,
  lesson:{en:'On an unmarked junction where one road is clearly the through road, the main road keeps priority.',
          fr:'À une intersection non signalée où une route est clairement principale, la route principale garde la priorité.',
          rw:'Aho umuhanda munini uhurira n’umuto nta byapa, uwo mu muhanda munini ni we ubanza.'},
  // version courte, affichee sur telephone (le kinyarwanda est deja court)
  lessonCourt:{en:'No signs, but a clear main road: the main road goes first.',fr:'Sans panneau, mais route clairement principale : elle passe d’abord.'}},
 {lanes:3,cat:'safety',sign:null,stage:'motomerge',
  q:{en:'The moto is signaling to merge. You should—',fr:'La moto signale qu’elle veut s’insérer. Vous devez—',rw:'Moto irerekana ko ishaka kwinjira. Ugomba—'},
  opts:[{en:'Ease off and let it in',fr:'Ralentir et la laisser passer',rw:'Kugabanya umuvuduko uyihe inzira'},
        {en:'Speed up to close the gap',fr:'Accélérer pour fermer le passage',rw:'Kongera umuvuduko ufunge icyuho'},
        {en:'Flash to warn it off',fr:'Faire des appels de phares pour la dissuader',rw:'Kuyimurikira ngo itinye'}],correct:0,
  lesson:{en:'A signaling vehicle is telling you its intention — the correct response is to allow the merge, not contest it.',
          fr:'Un véhicule qui clignote annonce son intention — la bonne réponse est de le laisser s’insérer, pas de le bloquer.',
          rw:'Ikinyabiziga cyerekana icyerekezo — igisubizo cyiza ni ukukiha inzira.'},
  // version courte, affichee sur telephone (le kinyarwanda est deja court)
  lessonCourt:{en:'A vehicle signalling to merge: let it in.',fr:'Un véhicule clignote pour s’insérer : laisse-le passer.'}},
 {lanes:3,cat:'signs',sign:'roundabout',stage:'roundabout',
  q:{en:'This sign warns you that—',fr:'Ce panneau vous avertit que—',rw:'Iki cyapa kikuburira ko—'},
  opts:[{en:'A roundabout is ahead',fr:'Un rond-point est proche',rw:'Hari isangano ry’uruziga imbere'},
        {en:'A dead end is ahead',fr:'Une impasse est proche',rw:'Hari umuhanda ufunze imbere'},
        {en:'A hospital is ahead',fr:'Un hôpital est proche',rw:'Hari ibitaro imbere'}],correct:0,
  lesson:{en:'The three-arrow circular symbol is the standard roundabout warning sign — it appears before the junction.',
          fr:'Le symbole circulaire à trois flèches est le panneau standard annonçant un rond-point — il apparaît avant le carrefour.',
          rw:'Ikimenyetso cy’uruziga rufite utwambi dutatu cyerekana isangano ry’uruziga riri imbere.'},
  // version courte, affichee sur telephone (le kinyarwanda est deja court)
  lessonCourt:{en:'Circle of three arrows = roundabout ahead.',fr:'Cercle à trois flèches = rond-point à venir.'}},
 {lanes:3,cat:'speed',sign:'speed30',stage:'school',
  q:{en:'Near this school zone, the speed limit—',fr:'Près de cette zone scolaire, la limite de vitesse—',rw:'Hafi y’ishuri, umuvuduko ntarengwa—'},
  opts:[{en:'Is lower than the general urban limit',fr:'Est plus basse que la limite urbaine générale',rw:'Uragabanuka ugereranyije n’uwo mu mujyi'},
        {en:'Stays the same as elsewhere in town',fr:'Reste la même qu’ailleurs en ville',rw:'Ugumaho nk’ahandi mu mujyi'},
        {en:'No longer applies near schools',fr:'Ne s’applique plus près des écoles',rw:'Ntukurikizwa hafi y’amashuri'}],correct:0,
  lesson:{en:'School zones carry a reduced limit precisely because of the pedestrian risk you just saw at the crossing.',
          fr:'Les zones scolaires ont une limite réduite, précisément à cause du risque piéton que tu viens de voir.',
          rw:'Hafi y’amashuri umuvuduko uragabanywa kubera abana bambuka umuhanda.'},
  // version courte, affichee sur telephone (le kinyarwanda est deja court)
  lessonCourt:{en:'School zone: lower limit, children cross here.',fr:'Zone scolaire : vitesse réduite, des enfants traversent.'}},
 {lanes:4,cat:'safety',sign:null,stage:'cyclist',
  q:{en:'There is a solid line and a slow cyclist ahead. You should—',fr:'Ligne continue et cycliste lent devant. Vous devez—',rw:'Hari umurongo udacagaguye n’umunyagare imbere. Ugomba—'},
  opts:[{en:'Wait for a broken line before overtaking',fr:'Attendre une ligne discontinue pour dépasser',rw:'Gutegereza umurongo ucagaguye mbere yo kunyura'},
        {en:'Overtake now, giving space',fr:'Dépasser maintenant, en laissant de l’espace',rw:'Kunyura nonaha usiga umwanya'},
        {en:'Overtake now, staying close',fr:'Dépasser maintenant, en restant près',rw:'Kunyura nonaha wegereye'},
        {en:'Flash and expect the cyclist to move over',fr:'Faire un appel de phares pour qu’il s’écarte',rw:'Kumumurikira ngo yikure mu nzira'}],correct:0,
  lesson:{en:'A solid line means overtaking is not permitted here, no matter how slow the vehicle ahead — patience is the rule.',
          fr:'Une ligne continue interdit le dépassement, quelle que soit la lenteur du véhicule devant — la patience est la règle.',
          rw:'Umurongo udacagaguye uvuga ko kunyura bibujijwe, n’iyo uwuri imbere yagenda buhoro.'},
  // version courte, affichee sur telephone (le kinyarwanda est deja court)
  lessonCourt:{en:'Solid line: no overtaking, even behind a slow vehicle.',fr:'Ligne continue : pas de dépassement, même derrière un véhicule lent.'}},
 {lanes:4,cat:'priority',sign:'stop',stage:'stopjunction',
  q:{en:'You reach the stop sign. The correct action is to—',fr:'Vous arrivez au panneau stop. L’action correcte est de—',rw:'Ugeze ku cyapa cya STOP. Igikorwa cyiza ni—'},
  opts:[{en:'Stop completely, then proceed when clear',fr:'S’arrêter complètement, puis repartir quand c’est libre',rw:'Guhagarara burundu, ukomeze nta nkomyi'},
        {en:'Slow down, then proceed if clear',fr:'Ralentir, puis passer si c’est libre',rw:'Kugabanya umuvuduko, ukomeze niba ari ubusa'},
        {en:'Stop completely, then proceed only if no one else is there',fr:'S’arrêter, puis repartir seulement si personne n’est là',rw:'Guhagarara, ukomeze gusa nta wundi uhari'},
        {en:'Stop only if another vehicle is visible',fr:'S’arrêter seulement si un véhicule est visible',rw:'Guhagarara gusa iyo hari indi modoka'}],correct:0,
  lesson:{en:'A stop sign always requires a full stop — “if clear” or “if visible” both skip the mandatory stop itself.',
          fr:'Un panneau stop exige toujours l’arrêt complet — « si c’est libre » ou « si visible » sautent l’arrêt obligatoire.',
          rw:'Icyapa cya STOP gisaba guhagarara burundu buri gihe — ntabwo ari “niba ari ubusa” gusa.'},
  // version courte, affichee sur telephone (le kinyarwanda est deja court)
  lessonCourt:{en:'Stop sign: always a full stop, even if the road is clear.',fr:'Stop : arrêt complet obligatoire, même si la voie est libre.'}},
 {lanes:4,cat:'priority',sign:null,stage:'rightjunction',
  q:{en:'Who goes first?',fr:'Qui passe en premier ?',rw:'Ni nde ubanza?'},
  opts:[{en:'I yield to the moto',fr:'Je cède le passage à la moto',rw:'Ndeka moto ibanze'},
        {en:'I proceed first',fr:'Je passe en premier',rw:'Njye mbanza'},
        {en:'We go at the same time',fr:'Nous passons en même temps',rw:'Tugenda icyarimwe'},
        {en:'I wave the moto through, though not required',fr:'Je fais signe à la moto, même si ce n’est pas requis',rw:'Mpa moto ikimenyetso n’ubwo bitari itegeko'}],correct:0,
  lesson:{en:'At an unmarked junction, traffic arriving from the right generally has priority — one of the most missed exam rules.',
          fr:'À une intersection non signalée, le véhicule venant de la droite a en général la priorité — une des règles les plus ratées à l’examen.',
          rw:'Ku isangano ritagira ibyapa, ikinyabiziga kiva iburyo ni cyo gifite uburenganzira bwo kubanza.'},
  // version courte, affichee sur telephone (le kinyarwanda est deja court)
  lessonCourt:{en:'No signs at a junction: traffic from the right usually goes first.',fr:'Intersection sans panneau : priorité à droite, en général.'}},
];

/* ================== GENERATED ROUTES (questions DB) ===================== */
function catOf(en){
  const s=en.toLowerCase();
  if(/sign|panel|plate|signal/.test(s))return 'signs';
  if(/priorit|right of way|yield|first|junction|intersection|roundabout/.test(s))return 'priority';
  if(/speed|km\/h|kph|fast|slow/.test(s))return 'speed';
  return 'safety';
}
// Ordre de la banque brasse une seule fois avec une graine fixe, puis decoupe en
// tranches de 10 : la route n a donc toujours le meme contenu, quel que soit
// l'ordre dans lequel le joueur les aborde (indispensable pour un selecteur).
let _dbOrder=null;
function dbOrder(){
  if(_dbOrder)return _dbOrder;
  const rnd=mulberry32(20260728);
  const a=QUESTIONS_DB.map((_,i)=>i);
  for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
  // questions masquees (image du livre introuvable ou fausse, voir
  // tools/corriger_images_questions.py) : retirees APRES le brassage, pour
  // que l'ordre des autres ne change pas
  _dbOrder=a.filter(i=>!QUESTIONS_DB[i].masque);return _dbOrder;
}
const Q_PER_ROUTE=10;
/* Nombre total de routes : la 1 est scriptee, les suivantes viennent de la
   banque. On arrondit AU-DESSUS : avec un arrondi inferieur, les questions
   du reste de la division (9 sur 379) n'apparaissaient sur aucune route.
   La derniere tranche est completee en reprenant le debut de l'ordre, pour
   rester a exactement 10 questions. */
function dbSlots(){return Math.max(1,Math.ceil(dbOrder().length/Q_PER_ROUTE));}
function routeCount(){return 1+dbSlots();}
/* ---------------------------- noms des routes ---------------------------
   Chaque parcours porte le nom d'un vrai lieu du Rwanda plutot qu'un numero.
   Le lieu ne se traduit pas (nom propre) ; seul le mot de voirie change de
   langue, avec l'elision francaise devant une voyelle ("Route d'Akagera").  */
const ROAD_TYPES={
  ave:{en:'%s Avenue',   fr:'Avenue %s',      rw:'Umuhanda wa %s'},
  bd :{en:'%s Boulevard',fr:'Boulevard %s',   rw:'Umuhanda munini wa %s'},
  rd :{en:'%s Road',     fr:'Route de %s',    rw:'Inzira ya %s'},
  hill:{en:'%s Hills',   fr:'Collines de %s', rw:'Imisozi ya %s'},
};
const ROUTE_PLACES=[
  ['Kimihurura','ave'], ['Nyamirambo','ave'], ['Kacyiru','bd'],   ['Remera','ave'],
  ['Kimironko','ave'],  ['Nyarutarama','bd'], ['Gisozi','rd'],    ['Kiyovu','ave'],
  ['Gikondo','rd'],     ['Nyabugogo','rd'],   ['Kibagabaga','ave'],['Muhima','ave'],
  ['Rebero','hill'],    ['Kanombe','rd'],     ['Kicukiro','bd'],  ['Nyarugenge','ave'],
  ['Gatenga','rd'],     ['Kagugu','ave'],     ['Rusororo','rd'],  ['Masaka','rd'],
  ['Kigali','hill'],     ['Nyandungu','rd'],  ['Muhazi','rd'],    ['Bugesera','rd'],
  ['Rwamagana','rd'],   ['Kayonza','rd'],     ['Ngoma','rd'],     ['Nyagatare','rd'],
  ['Muhanga','rd'],     ['Nyanza','rd'],      ['Huye','rd'],      ['Nyamagabe','hill'],
  ['Karongi','hill'],   ['Kivu','rd'],        ['Rubavu','rd'],    ['Musanze','hill'],
  ['Virunga','hill'],   ['Burera','rd'],      ['Gicumbi','hill'], ['Akagera','rd'],
  ['Nyungwe','hill'],   ['Rusizi','rd'],      ['Kamonyi','rd'],   ['Rulindo','hill'],
];
/** Nom affiche d'un parcours (1 = parcours scenarise, puis les lieux). */
function routeNameFor(n){
  if(n===1)return T('routeName1');
  const [place,type]=ROUTE_PLACES[(n-2)%ROUTE_PLACES.length];
  let pattern=(ROAD_TYPES[type]||ROAD_TYPES.rd)[langueUI()]||(ROAD_TYPES[type]||ROAD_TYPES.rd).en;
  if(langueUI()==='fr'&&/^[AEIOUYaeiouy]/.test(place))pattern=pattern.replace(/ de %s/,' d\u2019%s');
  return pattern.replace('%s',place);
}
/* Identite stable d'une question. On ne peut pas se fier a l'index dans la
   banque — elle est regeneree depuis le PDF, un ajout decalerait tout le
   carnet d'erreurs du joueur.
   L'enonce seul ne suffit pas non plus : 54 questions posent litteralement
   « What does this sign mean? », chacune avec un panneau different. Sans
   l'image ni les options dans l'empreinte, rater un panneau les marquerait
   toutes ratees d'un coup. On prend donc enonce + image + jeu d'options.
   Les options sont lues sur l'entree SOURCE (q.a) : a l'execution elles sont
   rebrassees et tronquees selon le nombre de voies, l'empreinte changerait a
   chaque tirage. dbQuestion pose _id une fois pour toutes.
   idStable : identite figee d'une question dont le texte ANGLAIS a ete
   corrige (tools/corriger_reponses_questions.py) ; sans lui l'empreinte
   changerait et le carnet d'erreurs du joueur perdrait cette question. */
function qidOf(q){
  if(q._id)return q._id;
  if(q.idStable)return q._id=q.idStable;
  const t=(q.q&&(q.q.en||q.q.fr))||'';
  const img=q.img||'';
  const opts=(q.a&&q.a.en)?q.a.en.slice().sort().join('\u0001'):'';
  const cle=t+'\u0000'+img+'\u0000'+opts;
  let h=2166136261;
  for(let i=0;i<cle.length;i++){h^=cle.charCodeAt(i);h=Math.imul(h,16777619);}
  return q._id=(h>>>0).toString(36);
}
let _qidMap=null;
function qidMap(){
  if(_qidMap)return _qidMap;
  _qidMap={};
  // une question masquee sort aussi du carnet d'erreurs
  QUESTIONS_DB.forEach((src,i)=>{if(!src.masque)_qidMap[qidOf(src)]=i;});
  return _qidMap;
}
const LANES_PATTERN=[2,2,2,3,3,3,3,4,4,4];
/* Fabrique une question jouable a partir d'une entree de la banque.
   Les options sont rebrassees a chaque tirage : la bonne voie ne se memorise pas. */
/* Options qui renvoient aux AUTRES options : « A et B sont correctes »,
   « Toutes les reponses sont correctes »… Les portiques sont etiquetes A, B,
   C, D par voie : une fois les options rebrassees et reduites a 2 ou 3, ces
   renvois pointaient sur les mauvais portiques, ou sur des options absentes
   (130 questions sur 395 a lettres, 31 de plus en « toutes »). Pour
   celles-la on garde les quatre options, dans l'ordre du livre. */
const OPT_LIEES=/\b[A-D]\s*(,|and|&|et|na|or|ou)\s*[A-D]\b|\b(answers?|responses?|r\u00e9ponses?|ibisubizo)\s+[A-D]\b|\ball (the )?(above|responses|answers)|toutes les r\u00e9ponses|ibisubizo byose|\bboth\b/i;
function optionsLiees(src){
  return ['en','fr','rw'].some(l=>(src.a[l]||[]).some(o=>OPT_LIEES.test(o||'')));
}
function dbQuestion(src,L){
  const n=src.a.en.length;
  let idxs;
  if(optionsLiees(src)){
    idxs=[...Array(n).keys()];                 // ordre d'origine, toutes les options
    L=n;
  }else{
    idxs=[src.c];
    // une option en double (meme texte) n'occupe qu'un portique
    const vus=new Set([src.a.en[src.c]]);
    const others=[...Array(n).keys()].filter(i=>{
      if(i===src.c||vus.has(src.a.en[i]))return false;vus.add(src.a.en[i]);return true;});
    for(let i=others.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[others[i],others[j]]=[others[j],others[i]];}
    while(idxs.length<L&&others.length)idxs.push(others.pop());
    L=idxs.length;
    for(let i=idxs.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idxs[i],idxs[j]]=[idxs[j],idxs[i]];}
  }
  // imgv : image corrigee a afficher (null = aucune) ; img reste l'identite
  const img=('imgv' in src)?src.imgv:(src.img||null);
  return {lanes:L,cat:catOf(src.q.en),sign:null,img,stage:null,
    q:src.q,_id:qidOf(src),
    opts:idxs.map(i=>({en:src.a.en[i],fr:src.a.fr[i],rw:src.a.rw[i]})),
    correct:idxs.indexOf(src.c),lesson:null};
}
function makeDbRoute(n){
  const order=dbOrder();
  const slots=dbSlots();
  const slot=(((n-2)%slots)+slots)%slots;                 // route 2 -> tranche 0
  const qs=[];
  for(let k=0;k<Q_PER_ROUTE;k++)
    qs.push(dbQuestion(QUESTIONS_DB[order[(slot*Q_PER_ROUTE+k)%order.length]],LANES_PATTERN[k]));
  return {name:routeNameFor(n),questions:qs,seed:1000+n*17,n:n};
}

/* ===================== EXAMEN BLANC & CARNET D'ERREURS ==================
   L'examen reproduit le format officiel rwandais. Les trois valeurs sont
   regroupees ici : si le format evolue, il n'y a que cette ligne a changer.
   >>> A CONFIRMER aupres de la Police nationale / d'une auto-ecole. <<<     */
const EXAM={questions:20,minutes:20,pass:12};

function makeExamRoute(){
  const order=dbOrder().slice();
  for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
  const n=Math.min(EXAM.questions,order.length);
  const qs=[];
  for(let k=0;k<n;k++)qs.push(dbQuestion(QUESTIONS_DB[order[k]],LANES_PATTERN[k%LANES_PATTERN.length]));
  // n:1 -> campagne. Un examen ne doit pas se jouer dans un paysage different
  // de ceux que le joueur connait : on prend le plus neutre des cinq.
  return {name:T('examTitle'),questions:qs,seed:4242,n:1};
}
/* Route de revision : uniquement des questions deja ratees, les plus manquees
   d'abord. Le trajet est plus court s'il reste peu d'erreurs — c'est voulu,
   le carnet se vide a mesure qu'on progresse. */
function makeRevisionRoute(){
  const map=qidMap();
  const book=ErrorBook.load();
  const ids=Object.keys(book)
    .filter(id=>map[id]!==undefined)
    .sort((a,b)=>(book[b].n||0)-(book[a].n||0));
  const n=Math.min(Q_PER_ROUTE,ids.length);
  const qs=[];
  for(let k=0;k<n;k++)qs.push(dbQuestion(QUESTIONS_DB[map[ids[k]]],LANES_PATTERN[k%LANES_PATTERN.length]));
  return {name:T('reviewTitle'),questions:qs,seed:777+n};
}

/* ========================== MODES DE JEU ================================ */
const MODES={
  journey:  {hearts:3,time:0, lessons:true },
  time:     {hearts:3,time:80,lessons:false,bonusOk:7,penaltyBad:5},
  survival: {hearts:1,time:0, lessons:false},
  zen:      {hearts:0,time:0, lessons:true, noFail:true},
  // Ces deux-la ne figurent pas dans MODE_KEYS : ils ont leurs propres boutons.
  // L'examen ne coupe pas la course sur une erreur — un vrai examen non plus.
  exam:     {hearts:0,time:EXAM.minutes*60,lessons:false,bonusOk:0,penaltyBad:0,
             noFail:true,isExam:true},
  review:   {hearts:0,time:0, lessons:true, noFail:true, isReview:true},
};
const MODE_KEYS=['journey','time','survival','zen'];
let gameMode=MODE_KEYS.includes(localStorage.getItem('tug_mode'))?localStorage.getItem('tug_mode'):'journey';
function modeCfg(){return MODES[gameMode]||MODES.journey;}
function setMode(m){
  if(!MODES[m])return;
  gameMode=m;localStorage.setItem('tug_mode',m);
  refreshModeChips();
}
// meilleur score par route, pour le selecteur
const RouteProg={
  load(){try{return JSON.parse(PStore.get('tug_routeprog'))||{};}catch(e){return {};}},
  save(o){PStore.set('tug_routeprog',JSON.stringify(o));},
  record(n,score,cleared){
    const o=this.load();const k='r'+n;const cur=o[k]||{best:0,done:false};
    o[k]={best:Math.max(cur.best,score),done:cur.done||!!cleared};
    this.save(o);
  },
  get(n){return this.load()['r'+n]||{best:0,done:false};},
};

/* ============================ SIGN CANVASES ============================= */
const signCache={};
// Illustration d'une question : soit un panneau dessine (routes scriptees),
// soit l'image scannee du livre officiel (questions de la base).
function questionImageSrc(q){
  if(q.sign)return signCanvas(q.sign).toDataURL();
  if(q.img&&typeof QUESTION_IMAGES!=='undefined'&&QUESTION_IMAGES[q.img])return QUESTION_IMAGES[q.img];
  return null;
}
function signCanvas(key){
  if(signCache[key])return signCache[key];
  const c=document.createElement('canvas');c.width=c.height=256;
  const g=c.getContext('2d');
  const cx=128,cy=128;
  function triangle(){
    g.beginPath();g.moveTo(cx,26);g.lineTo(238,222);g.lineTo(18,222);g.closePath();
    g.fillStyle='#fff';g.fill();g.lineWidth=20;g.strokeStyle='#C8281E';g.lineJoin='round';g.stroke();
  }
  if(key==='speed50'||key==='speed30'){
    g.beginPath();g.arc(cx,cy,116,0,7);g.fillStyle='#fff';g.fill();
    g.lineWidth=30;g.strokeStyle='#C8281E';g.beginPath();g.arc(cx,cy,100,0,7);g.stroke();
    g.fillStyle='#111';g.font='bold 104px Arial';g.textAlign='center';g.textBaseline='middle';
    g.fillText(key==='speed50'?'50':'30',cx,cy+6);
  }else if(key==='noentry'){
    g.beginPath();g.arc(cx,cy,116,0,7);g.fillStyle='#C8281E';g.fill();
    g.fillStyle='#fff';g.fillRect(34,110,188,38);
  }else if(key==='zebra'){
    triangle();
    g.fillStyle='#111';
    for(let i=0;i<4;i++)g.fillRect(60+i*36,196,22,12);
    g.beginPath();g.arc(128,110,16,0,7);g.fill();               // head
    g.fillRect(118,126,20,44);                                   // body
    g.save();g.translate(128,168);g.rotate(0.5);g.fillRect(-8,0,14,34);g.restore(); // legs
    g.save();g.translate(124,168);g.rotate(-0.35);g.fillRect(-6,0,14,32);g.restore();
  }else if(key==='roundabout'){
    triangle();
    g.strokeStyle='#111';g.lineWidth=14;g.lineCap='round';
    for(let i=0;i<3;i++){
      g.save();g.translate(cx,152);g.rotate(i*2.094);
      g.beginPath();g.arc(0,0,38,-0.5,1.35);g.stroke();
      g.beginPath();g.moveTo(38*Math.cos(1.35),38*Math.sin(1.35));
      g.lineTo(38*Math.cos(1.35)-16,38*Math.sin(1.35)+2);
      g.lineTo(38*Math.cos(1.35)+4,38*Math.sin(1.35)+16);g.closePath();g.fillStyle='#111';g.fill();
      g.restore();
    }
  }else if(key==='stop'){
    g.beginPath();
    for(let i=0;i<8;i++){const a=Math.PI/8+i*Math.PI/4;
      const x=cx+118*Math.cos(a),y=cy+118*Math.sin(a);i?g.lineTo(x,y):g.moveTo(x,y);}
    g.closePath();g.fillStyle='#C8281E';g.fill();g.lineWidth=10;g.strokeStyle='#fff';g.stroke();
    g.fillStyle='#fff';g.font='bold 72px Arial';g.textAlign='center';g.textBaseline='middle';
    g.fillText('STOP',cx,cy+4);
  }else if(key==='sideroad'){
    triangle();
    g.strokeStyle='#111';g.lineWidth=18;g.lineCap='round';
    g.beginPath();g.moveTo(128,210);g.lineTo(128,96);g.stroke();
    g.lineWidth=12;g.beginPath();g.moveTo(128,160);g.lineTo(178,132);g.stroke();
  }
  signCache[key]=c;return c;
}

/* Panneau de rappel « conduite a droite ». Purement decoratif : il n'est
   jamais interroge, n'entre dans aucune collision et ne touche a rien du
   gameplay. Style panneau d'information rwandais (fond bleu, legende
   blanche) comme aux postes-frontieres — le joueur le voit s'il regarde,
   sinon il passe. */
let _krCanvas=null,_krLang=null;
function keepRightCanvas(){
  if(_krCanvas&&_krLang===LANG)return _krCanvas;
  const c=document.createElement('canvas');c.width=512;c.height=256;
  const g=c.getContext('2d');
  const r=22;                                        // plaque bleue arrondie
  g.fillStyle='#1B5E8C';
  g.beginPath();
  g.moveTo(r,6);g.lineTo(506-r,6);g.quadraticCurveTo(506,6,506,6+r);
  g.lineTo(506,250-r);g.quadraticCurveTo(506,250,506-r,250);
  g.lineTo(r,250);g.quadraticCurveTo(6,250,6,250-r);
  g.lineTo(6,6+r);g.quadraticCurveTo(6,6,r,6);
  g.closePath();g.fill();
  g.lineWidth=7;g.strokeStyle='#FAF7EF';g.stroke();
  // pictogramme : chaussee vue de dessus, la fleche est dans la voie de droite
  g.fillStyle='#22303A';g.fillRect(38,34,150,188);
  g.strokeStyle='#FAF7EF';g.lineWidth=6;g.setLineDash([16,14]);
  g.beginPath();g.moveTo(113,40);g.lineTo(113,216);g.stroke();g.setLineDash([]);
  g.fillStyle='#FAF7EF';
  g.fillRect(144,112,17,94);                         // hampe
  g.beginPath();g.moveTo(152.5,58);g.lineTo(182,118);g.lineTo(123,118);
  g.closePath();g.fill();                            // pointe
  // legende, repliee sur deux lignes au plus
  const words=T('keepRight').split(' ');
  let size=54,lines;
  do{
    g.font='bold '+size+'px Arial';
    lines=[];let cur='';
    for(const w of words){
      const t=cur?cur+' '+w:w;
      if(g.measureText(t).width>282&&cur){lines.push(cur);cur=w;}else cur=t;
    }
    lines.push(cur);
    size-=3;
  }while((lines.length>2||lines.some(l=>g.measureText(l).width>282))&&size>20);
  const fs=size+3;                                   // taille reellement posee
  g.fillStyle='#FAF7EF';g.textAlign='center';g.textBaseline='middle';
  const lh=fs+12,y0=128-(lines.length-1)*lh/2;
  lines.forEach((l,i)=>g.fillText(l,352,y0+i*lh));
  _krCanvas=c;_krLang=LANG;return c;
}

/* ================================ AUDIO ================================= */
/* Volumes generaux, memorises entre les sessions. */
/* Le curseur est une POSITION, pas un gain. L'oreille percoit le volume de
   facon logarithmique : avec un gain proportionnel au curseur, 50 % ne
   baissait que de 6 dB — a peine audible, d'ou « ca ne baisse pas
   vraiment ». Le gain suit desormais le carre de la position : 50 % donne
   -12 dB, 20 % donne -28 dB, et le curseur se comporte comme on l'attend.
   Les valeurs par defaut sont les racines des anciennes : meme volume de
   depart qu'avant. Les reglages deja enregistres sont convertis une fois
   (marqueur « courbe »), pour ne pas faire sauter le volume a la mise a
   jour. */
const AudioMix={
  _v:{master:0.95,engine:0.89,effects:0.95,music:0.59},
  load(){try{
    const s=JSON.parse(localStorage.getItem('tugende_volumes'))||{};
    if(!s.courbe){for(const k of ['master','engine','effects','music'])
      if(typeof s[k]==='number')s[k]=Math.sqrt(Math.max(0,Math.min(1,s[k])));}
    delete s.courbe;Object.assign(this._v,s);}catch(e){}},
  save(){localStorage.setItem('tugende_volumes',JSON.stringify(Object.assign({courbe:2},this._v)));},
  get(k){const v=this._v[k];return v===undefined?1:v;},
  gain(k){const v=this.get(k);return v*v;},
  set(k,v){this._v[k]=Math.max(0,Math.min(1,+v||0));this.save();this.apply();},
  apply(){
    if(typeof AudioSys!=='undefined'){AudioSys.setMaster(this._v.master);AudioSys.setEffects(this._v.effects);}
    // Plus de « x master » : le bus des effets du vehicule passe deja par le
    // master, il etait attenue deux fois.
    if(typeof CarAudio!=='undefined')CarAudio.setEffectsVolume(this.gain('effects'));
    if(typeof Music!=='undefined')Music.applyVolume();
  },
};
AudioMix.load();

const AudioSys=(()=>{
  let ctx=null,master=null,fx=null,engineOsc=null,engineGain=null,engineLp=null,started=false;
  let enabled=(localStorage.getItem('tugende_sound')??'1')==='1';
  const PENTA=[392,466.2,523.25,587.33,698.46,783.99];
  // force : la musique a besoin du contexte meme quand les effets sont
  // coupes — sans lui elle retombait sur element.volume, que Safari iOS
  // ignore : le curseur Musique ne faisait rien sur iPhone.
  function ensure(force){
    if(ctx||(!enabled&&!force))return;
    // iOS 17+ : sans cela le Web Audio se tait quand le telephone est en
    // mode silencieux, alors que la musique HTML continuait.
    try{if(navigator.audioSession)navigator.audioSession.type='playback';}catch(e){}
    ctx=new (window.AudioContext||window.webkitAudioContext)();
    master=ctx.createGain();master.gain.value=enabled?AudioMix.gain('master'):0;master.connect(ctx.destination);
    // Bus des effets (sons de reponse, horloge, klaxon) : le curseur
    // « Effets » ne reglait jusqu'ici que les echantillons du vehicule,
    // absents du build web — il ne faisait donc rien d'audible.
    fx=ctx.createGain();fx.gain.value=AudioMix.gain('effects');fx.connect(master);
  }
  function pluck(freq,t0,vol=0.22,dur=0.9){
    if(!ctx)return;
    const o=ctx.createOscillator(),o2=ctx.createOscillator(),gn=ctx.createGain(),lp=ctx.createBiquadFilter();
    o.type='triangle';o.frequency.value=freq;
    o2.type='sine';o2.frequency.value=freq*2.01;
    lp.type='lowpass';lp.frequency.setValueAtTime(freq*5,t0);lp.frequency.exponentialRampToValueAtTime(freq*1.3,t0+dur);
    gn.gain.setValueAtTime(0.0001,t0);gn.gain.exponentialRampToValueAtTime(vol,t0+0.012);
    gn.gain.exponentialRampToValueAtTime(0.0001,t0+dur);
    o.connect(lp);o2.connect(lp);lp.connect(gn);gn.connect(fx);
    o.start(t0);o2.start(t0);o.stop(t0+dur+0.05);o2.stop(t0+dur+0.05);
  }
  return {
    get enabled(){return enabled;},
    setEnabled(v){enabled=v;localStorage.setItem('tugende_sound',v?'1':'0');if(!v&&engineGain)engineGain.gain.value=0;if(v)this.startEngine();
      // Son coupe = TOUT coupe : le bus general (musique, vehicule, effets)
      // tombe a 0 et la musique est mise en pause ; rallume, tout reprend.
      if(master)master.gain.value=v?AudioMix.gain('master'):0;
      if(typeof Music!=='undefined')Music.applyVolume();},
    unlock(){ensure(Music&&Music.enabled);if(ctx&&ctx.state!=='running')ctx.resume().catch(()=>{});},
    ctx(force){ensure(force);return ctx;},       // contexte partage : un seul pour tout le jeu
    bus(force){ensure(force);return master;},
    setMaster(v){ensure();if(master)master.gain.value=enabled?AudioMix.gain('master'):0;},
    setEffects(v){ensure();if(fx)fx.gain.value=AudioMix.gain('effects');},
    chord(){ensure();if(!ctx||!enabled)return;const t=ctx.currentTime+0.02;[392,493.88,587.33].forEach((f,i)=>pluck(f,t+i*0.03,0.16,1.6));},
    arpeggio(streak){ensure();if(!ctx||!enabled)return;const t=ctx.currentTime+0.01;
      const n=Math.min(3+Math.min(streak,4),6);
      for(let i=0;i<n;i++)pluck(PENTA[i%PENTA.length]*(i>=PENTA.length?2:1),t+i*0.066,0.2,0.7);},
    wrong(){ensure();if(!ctx||!enabled)return;const t=ctx.currentTime+0.01;
      const buf=ctx.createBuffer(1,ctx.sampleRate*0.35,ctx.sampleRate);
      const d=buf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length);
      const src=ctx.createBufferSource();src.buffer=buf;
      const lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.setValueAtTime(260,t);lp.frequency.exponentialRampToValueAtTime(70,t+0.32);
      const gn=ctx.createGain();gn.gain.setValueAtTime(0.5,t);gn.gain.exponentialRampToValueAtTime(0.001,t+0.34);
      src.connect(lp);lp.connect(gn);gn.connect(fx);src.start(t);
      const w=ctx.createOscillator(),wg=ctx.createGain();w.type='sine';
      w.frequency.setValueAtTime(2100,t+0.05);w.frequency.linearRampToValueAtTime(2600,t+0.12);
      w.frequency.linearRampToValueAtTime(2200,t+0.2);w.frequency.linearRampToValueAtTime(2650,t+0.27);
      wg.gain.setValueAtTime(0.0001,t+0.05);wg.gain.exponentialRampToValueAtTime(0.12,t+0.08);
      wg.gain.exponentialRampToValueAtTime(0.0001,t+0.33);
      w.connect(wg);wg.connect(fx);w.start(t+0.05);w.stop(t+0.36);},
    drum(){ensure();if(!ctx||!enabled)return;const t=ctx.currentTime+0.01;
      const o=ctx.createOscillator(),gn=ctx.createGain();o.type='sine';
      o.frequency.setValueAtTime(165,t);o.frequency.exponentialRampToValueAtTime(52,t+0.18);
      gn.gain.setValueAtTime(0.65,t);gn.gain.exponentialRampToValueAtTime(0.001,t+0.32);
      o.connect(gn);gn.connect(fx);o.start(t);o.stop(t+0.35);},
    tick(){ensure();if(!ctx||!enabled)return;const t=ctx.currentTime;
      const o=ctx.createOscillator(),gn=ctx.createGain();o.type='square';o.frequency.value=1250;
      gn.gain.setValueAtTime(0.05,t);gn.gain.exponentialRampToValueAtTime(0.0001,t+0.05);
      o.connect(gn);gn.connect(fx);o.start(t);o.stop(t+0.06);},
    /* Tic-tac d'horloge du contre la montre : un clic bref passe en bande
       etroite, pas un bip. Deux hauteurs alternees (tic / tac) et un timbre
       plus haut et plus sec sous les 10 secondes. */
    clockTick(urgent,tock){ensure();if(!ctx||!enabled)return;
      const t=ctx.currentTime;
      const f=urgent?(tock?1560:1950):(tock?920:1180);
      const vol=(urgent?0.08:0.045)*AudioMix.get('effects');
      const o=ctx.createOscillator(),gn=ctx.createGain(),bp=ctx.createBiquadFilter();
      o.type='square';o.frequency.value=f;
      bp.type='bandpass';bp.frequency.value=f;bp.Q.value=7;
      gn.gain.setValueAtTime(vol,t);
      gn.gain.exponentialRampToValueAtTime(0.0001,t+(urgent?0.075:0.05));
      o.connect(bp);bp.connect(gn);gn.connect(fx);
      o.start(t);o.stop(t+0.1);},
    horn(kind){ensure();if(!ctx||!enabled)return;const t=ctx.currentTime+0.01;
      const spec={soft:{f:300,type:'sine',dur:0.5,vol:0.18},standard:{f:415,type:'sawtooth',dur:0.55,vol:0.15},
        beep:{f:820,type:'square',dur:0.15,vol:0.13}}[kind]||{f:415,type:'sawtooth',dur:0.5,vol:0.15};
      const o=ctx.createOscillator(),o2=ctx.createOscillator(),gn=ctx.createGain(),lp=ctx.createBiquadFilter();
      o.type=spec.type;o.frequency.value=spec.f;o2.type=spec.type;o2.frequency.value=spec.f*1.5;
      lp.type='lowpass';lp.frequency.value=spec.f*4;
      gn.gain.setValueAtTime(0.0001,t);gn.gain.exponentialRampToValueAtTime(spec.vol,t+0.02);
      gn.gain.setValueAtTime(spec.vol,t+spec.dur-0.06);gn.gain.exponentialRampToValueAtTime(0.0001,t+spec.dur);
      o.connect(lp);o2.connect(lp);lp.connect(gn);gn.connect(fx);
      o.start(t);o2.start(t);o.stop(t+spec.dur+0.02);o2.stop(t+spec.dur+0.02);},
    startEngine(){ensure();if(!ctx||started||!enabled)return;started=true;
      engineOsc=ctx.createOscillator();engineOsc.type='sawtooth';engineOsc.frequency.value=58;
      const o2=ctx.createOscillator();o2.type='square';o2.frequency.value=29;
      engineLp=ctx.createBiquadFilter();engineLp.type='lowpass';engineLp.frequency.value=240;
      engineGain=ctx.createGain();engineGain.gain.value=0;
      engineOsc.connect(engineLp);o2.connect(engineLp);engineLp.connect(engineGain);engineGain.connect(master);
      engineOsc.start();o2.start();this._o2=o2;},
    engine(speedRatio,vol){if(!engineOsc||!enabled)return;
      engineOsc.frequency.value=58*(0.55+0.6*speedRatio);
      this._o2.frequency.value=29*(0.55+0.6*speedRatio);
      engineLp.frequency.value=200+180*speedRatio;
      engineGain.gain.value=0.05*vol*AudioMix.gain('engine');},   // le curseur Moteur etait ignore ici
  };
})();


/* =============================== MUSIQUE ================================ */
// Nappe d'ambiance en boucle. Les navigateurs interdisent de demarrer un son
// avant un geste de l'utilisateur : on tente donc la lecture au premier clic.
const Music={
  el:null, enabled:(localStorage.getItem('tugende_music')??'1')==='1',
  // Branchee dans le graphe, la musique passe par le master : son gain
  // propre n'a pas a le multiplier. Hors graphe (son coupe, contexte
  // indisponible), l'element porte les deux.
  get base(){return this.g?AudioMix.gain('music'):AudioMix.gain('music')*AudioMix.gain('master');}, ducked:false,
  g:null,
  ensure(){
    if(typeof MUSIC_SRC==='undefined')return;
    if(this.el){if(!this.g)this.route();return;}
    const a=new Audio(MUSIC_SRC);
    a.loop=true;a.preload='auto';a.volume=0;a.setAttribute('playsinline','');
    this.el=a;
    this.route();
  },
  // Branche l'element dans le graphe Web Audio. Retente a chaque appel tant
  // que ce n'est pas fait : avant, un premier essai rate (contexte absent)
  // laissait la musique hors graphe pour toute la session.
    // Safari iOS ignore element.volume (lecture seule, toujours 1) : le
    // curseur Musique n'avait AUCUN effet sur iPhone. Seul un GainNode
    // Web Audio regle le volume partout. Repli sur l'element si le
    // contexte n'existe pas.
  route(){
    const a=this.el;if(!a||this.g)return;
    try{
      const ctx=AudioSys.ctx(true),bus=AudioSys.bus(true);
      if(ctx&&bus){
        const src=ctx.createMediaElementSource(a);
        this.g=ctx.createGain();this.g.gain.value=0;
        src.connect(this.g);this.g.connect(bus);
        a.volume=1;
      }
    }catch(e){this.g=null;}
  },
  // La musique ne joue que si Musique est active, le Son aussi, et que le
  // curseur Musique n'est pas a 0. Sinon l'element est mis en pause.
  shouldPlay(){return this.enabled&&AudioSys.enabled&&AudioMix.get('music')>0&&AudioMix.get('master')>0;},
  start(){
    this.ensure();
    if(!this.el||!this.shouldPlay())return;
    const p=this.el.play();
    if(p&&p.catch)p.catch(()=>{});           // refus d'autoplay : on reessaiera au prochain geste
    this.fadeTo(this.base);
  },
  stop(){if(this.el){this.el.pause();this.el.currentTime=0;}},
  setEnabled(v){
    this.enabled=v;localStorage.setItem('tugende_music',v?'1':'0');
    if(v)this.start();else this.stop();
  },
  applyVolume(){
    if(!this.el){if(this.shouldPlay())this.start();return;}
    if(!this.shouldPlay()){this.el.pause();return;}
    if(this.el.paused){this.start();return;}
    if(!this.ducked)this.fadeTo(this.base);},
  duck(on){                                   // baisse le volume pendant la voix
    if(!this.el||this.ducked===on)return;
    this.ducked=on;this.fadeTo(on?this.base*0.28:this.base);
  },
  fadeTo(target){
    const a=this.el;if(!a)return;
    clearInterval(this._f);
    if(this.g){const c=AudioSys.ctx();
      const v=Math.max(0,Math.min(1,target));
      this.g.gain.cancelScheduledValues(c.currentTime);
      // contexte suspendu = horloge figee : la rampe n'avancerait jamais
      if(c.state!=='running')this.g.gain.value=v;
      else this.g.gain.setTargetAtTime(v,c.currentTime,0.12);
      return;}
    this._f=setInterval(()=>{
      const d=target-a.volume;
      if(Math.abs(d)<0.02){a.volume=Math.max(0,Math.min(1,target));clearInterval(this._f);return;}
      a.volume=Math.max(0,Math.min(1,a.volume+d*0.18));
    },40);
  },
};

/* ================================ TRACK ================================= */
function makeTrack(seed,nQ){
  const rnd=mulberry32(seed);
  const a1=13+rnd()*7,a2=7+rnd()*7;
  const w1=0.0034+rnd()*0.0009,w2=0.0014+rnd()*0.0007,p2=rnd()*6.28,p1=rnd()*6.28;
  const gantryS=[];for(let i=0;i<nQ;i++)gantryS.push(CFG.qFirst+i*CFG.qSpacing);
  const sEnd=gantryS[nQ-1]+240;
  const X=s=>a1*Math.sin(s*w1+p1)+a2*Math.sin(s*w2+p2);
  const Yb=s=>4.0*Math.sin(s*0.0031+0.8)+2.0*Math.sin(s*0.00093+2.1)
    +3.2*Math.exp(-(((s-150)/75)**2))
    +5.0*smoothstep(sEnd-240,sEnd-70,s);
  const Y=s=>Yb(Math.min(s,sEnd+40));
  const point=(s,lat,out)=>{
    out=out||new THREE.Vector3();
    const t=tangent(s,_tv);
    out.set(X(s)+_rv.x*lat, Y(s), s+_rv.z*lat);
    return out;
  };
  const _tv=new THREE.Vector3(),_rv=new THREE.Vector3();
  function tangent(s,out){
    out=out||new THREE.Vector3();
    const d=2;
    out.set(X(s+d)-X(s-d), Y(s+d)-Y(s-d), 2*d).normalize();
    // Right vector (flat). Camera looks down +z, where screen-right is world -x:
    // (-z,0,+x) keeps +lat = the driver's right, so lane 0 is leftmost on screen.
    _rv.set(-out.z,0,out.x).normalize();
    return out;
  }
  return {
    seed,gantryS,sEnd,X,Y,tangent,
    right:(s,out)=>{tangent(s);return (out||new THREE.Vector3()).copy(_rv);},
    point:(s,lat,out)=>{
      tangent(s);
      return (out||new THREE.Vector3()).set(X(s)+_rv.x*lat,Y(s),s+_rv.z*lat);
    },
  };
}
function halfWidthAt(track,route,s){
  let hw=2*CFG.laneWidth/2+CFG.shoulder;
  for(let i=0;i<track.gantryS.length;i++){
    const g=track.gantryS[i],L=route.questions[i].lanes;
    if(L<=2)continue;
    const wide=L*CFG.laneWidth/2+CFG.shoulder;
    const k=smoothstep(g-150,g-100,s)*(1-smoothstep(g+35,g+95,s));
    hw=Math.max(hw,lerp(2*CFG.laneWidth/2+CFG.shoulder,wide,k));
  }
  return hw;
}
function laneCountAt(track,route,s){
  for(let i=0;i<track.gantryS.length;i++){
    const g=track.gantryS[i];
    if(s>=g-110&&s<=g+30)return route.questions[i].lanes;
  }
  return 2;
}
function activeQuestionAt(track,s){
  for(let i=0;i<track.gantryS.length;i++){
    const g=track.gantryS[i];
    // Fenetre alignee sur la distance de lecture la PLUS longue possible : si
    // elle restait a ribbonDist, un enonce long s'afficherait a l'ecran sans
    // que la question soit encore consideree comme active, et les voies ne
    // reagiraient pas.
    if(s>=g-(CFG.qSpacing-15)&&s<=g+40)return i;
  }
  return -1;
}
const laneOffset=(lane,count)=>(lane-(count-1)/2)*CFG.laneWidth;

/* ============================ THREE.JS WORLD ============================ */
let renderer,scene,camera,skyMat,sun,hemi,worldGroup,carGroup,carBody,wheels=[];
let carHeadlights=[],carTailMat=null,birds=[],streetLamps=[];
let frontWheels=[],carPaintMat=null,carEnvTex=null,steerAngle=0;
let carHubMat=null,carLBadges=[],carPlateCanvas=null,carPlateCtx=null,carPlateTex=null,carCharmAnchor=null;
let carPaintSpec=null;                 // colonne d'atlas repeinte du vehicule courant
let inputAccel=false,inputBrake=false;
let garageScene=null,garageT=0,garageDragRot=0.5,garageDragging=false,garageLastX=0;
let animMixers=[];   // mixers des animaux GLB (vache, zebre, mouton) le long de la route

/* ---------- car customization (persisted, applied everywhere) ---------- */
const CAROPTS={
  // Teintes automobiles franches et bien distinctes les unes des autres.
  paint:[['Blanc perle',0xF2F3F0],['Gris argent',0xA6ADB4],['Noir minuit',0x22262B],
         ['Rouge Kigali',0xC4262E],['Bleu Kivu',0x2E6E8E],['Vert Mille Collines',0x2F7048],
         ['Or coucher',0xE8A33D],['Jacaranda',0x7A6BB5]],
  wheel:[['Argent',0x9AA0A6],['Or',0xC9A24B],['Noir',0x1A1D22],['Rouge',0xC8281E]],
  plate:[['Bleu',0x2E6E8E],['Vert',0x3A7D44],['Or',0xF2A93B],['Rouge',0xA6402D]],
  horn:[['Doux','soft'],['Standard','standard'],['Bip','beep']],
  charm:[['Aucune',null],['Fanion RW',0x3A7D44],['Étoile',0xF2A93B],['Dé',0xF6F3EC]],
};
const CAR_DEFAULTS={vehicle:0,paint:0,wheel:0,plate:0,badge:true,horn:1,charm:0};
let carConfig=Object.assign({},CAR_DEFAULTS);
let carPlateText='DUTWARE';
function loadCarConfig(){
  // on repart des valeurs par defaut : sinon, en changeant de profil, le
  // garage du precedent deteindrait sur le nouveau.
  carConfig=Object.assign({},CAR_DEFAULTS);
  try{const s=JSON.parse(PStore.get('tugende_car'));if(s)carConfig=Object.assign(carConfig,s);}catch(e){}
  // Une sauvegarde abimee ou modifiee a la main (index hors bornes, texte...)
  // faisait planter le jeu au demarrage : CAROPTS.paint[99][1] -> TypeError.
  // Chaque champ invalide reprend simplement sa valeur par defaut.
  const borne=(k,n)=>{const v=carConfig[k];
    if(!Number.isInteger(v)||v<0||v>=n)carConfig[k]=CAR_DEFAULTS[k];};
  borne('paint',CAROPTS.paint.length);borne('wheel',CAROPTS.wheel.length);
  borne('plate',CAROPTS.plate.length);borne('horn',CAROPTS.horn.length);
  borne('charm',CAROPTS.charm.length);
  if(!Number.isInteger(carConfig.vehicle)||carConfig.vehicle<0)carConfig.vehicle=CAR_DEFAULTS.vehicle;
  carConfig.badge=!!carConfig.badge;
}
function saveCarConfig(){PStore.set('tugende_car',JSON.stringify(carConfig));}
function drawPlate(stripHex){
  const pg=carPlateCtx;if(!pg)return;
  pg.clearRect(0,0,256,72);
  pg.fillStyle='#F4F4EF';pg.fillRect(0,0,256,72);
  pg.fillStyle='#'+stripHex.toString(16).padStart(6,'0');pg.fillRect(0,0,36,72);
  pg.fillStyle='#F2A93B';pg.font='bold 15px Arial';pg.textAlign='center';pg.textBaseline='middle';pg.fillText('RW',18,40);
  pg.fillStyle='#18202B';pg.font='bold 40px Arial';pg.fillText(carPlateText||'RAD 123 A',150,42);
  pg.strokeStyle='#18202B';pg.lineWidth=5;pg.strokeRect(3,3,250,66);
  if(carPlateTex)carPlateTex.needsUpdate=true;
}
function buildCharm(kind){
  if(!carCharmAnchor)return;
  while(carCharmAnchor.children.length)carCharmAnchor.remove(carCharmAnchor.children[0]);
  if(kind==null)return;
  const string=new THREE.Mesh(new THREE.CylinderGeometry(0.004,0.004,0.12,4),
    new THREE.MeshStandardMaterial({color:0x2A2E33}));
  string.position.y=-0.06;carCharmAnchor.add(string);
  let charm;
  const charmKind=CAROPTS.charm.findIndex(o=>o[1]===kind);
  if(charmKind===1){ // Rwanda flag mini
    charm=new THREE.Group();
    [[0x2E6E8E,0.02],[0xF2A93B,0],[0x3A7D44,-0.02]].forEach(([c,y])=>{
      const s=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.02,0.005),new THREE.MeshStandardMaterial({color:c}));
      s.position.y=y-0.14;charm.add(s);});
  }else if(charmKind===2){ // star
    charm=new THREE.Mesh(new THREE.OctahedronGeometry(0.045),
      new THREE.MeshStandardMaterial({color:0xF2A93B,metalness:0.6,roughness:0.3,emissive:0x3a2600,emissiveIntensity:0.4}));
    charm.position.y=-0.15;
  }else{ // die
    charm=new THREE.Mesh(new THREE.BoxGeometry(0.06,0.06,0.06),
      new THREE.MeshStandardMaterial({color:0xF6F3EC,roughness:0.5}));
    charm.position.y=-0.15;
  }
  carCharmAnchor.add(charm);
}
function currentPaintHex(spec){
  const o=CAROPTS.paint[clamp(carConfig.paint|0,0,CAROPTS.paint.length-1)];
  return o?o[1]:(spec&&spec.def)||0xF6F3EC;
}
// Vehicules du kit : repeindre la colonne d'atlas, PAS teinter le materiau.
// Une teinte multiplierait la texture et colorerait aussi vitres, feux et roues.
function applyKitPaint(){
  if(!carPaintMat||!carPaintSpec)return false;
  carPaintMat.map=carPaintTexture(carPaintSpec.col0,carPaintSpec.col1,currentPaintHex(carPaintSpec));
  carPaintMat.color.setHex(0xffffff);
  carPaintMat.needsUpdate=true;
  return true;
}
function applyCarConfig(){
  carConfig.charm=0;                       // rubrique Breloque retiree du garage
  // indices bornes : une config incomplete ou ancienne ne doit jamais planter
  const idx=(k,arr)=>clamp(carConfig[k]|0,0,arr.length-1);
  carConfig.paint=idx('paint',CAROPTS.paint);carConfig.wheel=idx('wheel',CAROPTS.wheel);
  carConfig.plate=idx('plate',CAROPTS.plate);carConfig.horn=idx('horn',CAROPTS.horn);
  carConfig.charm=idx('charm',CAROPTS.charm);
  if(carConfig.badge===undefined)carConfig.badge=true;
  if(!applyKitPaint()&&carPaintMat)carPaintMat.color.setHex(CAROPTS.paint[carConfig.paint][1]);
  if(carHubMat)carHubMat.color.setHex(CAROPTS.wheel[carConfig.wheel][1]);
  drawPlate(CAROPTS.plate[carConfig.plate][1]);
  carLBadges.forEach(m=>{if(m)m.visible=carConfig.badge;});
  buildCharm(CAROPTS.charm[carConfig.charm][1]);
}
let treeSway=[],treeMeshes=[];         // canopy instances that sway in the wind
const _swQ=new THREE.Quaternion(),_swQ2=new THREE.Quaternion(),_swE=new THREE.Euler();
const _swV=new THREE.Vector3(),_swS=new THREE.Vector3(),_swM=new THREE.Matrix4();
function updateTrees(time){
  if(REDUCED_MOTION||!treeSway.length||!Qualite.p.balance)return;
  for(const c of treeSway){
    if(!c.mesh.visible)continue;                 // inutile d'animer un troncon masque
    const a=Math.sin(time*1.15+c.ph)*c.amp;
    _swE.set(a*0.5,0,a);                       // gentle canopy tilt = wind
    _swQ2.multiplyQuaternions(c.q0,_swQ.setFromEuler(_swE));
    _swM.compose(_swV.set(c.x,c.y,c.z),_swQ2,_swS.set(c.sc,c.sc,c.sc));
    c.mesh.setMatrixAt(c.idx,_swM);
  }
  for(const m of treeMeshes)if(m.visible)m.instanceMatrix.needsUpdate=true;
}
let track=null,route=null,routeIndex=1;
let gantryPanels=[]; // per gantry: {panels:[{mesh,canvas,tex,draw(state)}], group}
let chevrons=[],rippleMesh=null,actors=[],lplateTex=null;
const V3=()=>new THREE.Vector3();
const tmpV=V3(),tmpV2=V3(),tmpV3=V3(),tmpM=new THREE.Matrix4(),tmpQ=new THREE.Quaternion();

// Keyframes d'ambiance traversees en continu par `mood` :
// 0 = menu golden-hour · 1 = amanywa midday · 2 = fin d'apres-midi · 3 = crepuscule.
// Chaque route avance d'un cran -> le voyage traverse la journee.
const MOODS=[
  {sunCol:0xFFCF92,sunInt:1.35,sunEl:13,sunAz:215,hemiSky:0xFFDEB8,hemiGr:0x5C4F49,hemiInt:0.8,
   fog:0xF2D6B2,fogD:0.0024,skyTop:0x7BA3C8,skyBot:0xFFC98C,
   glowCol:0xFFC069,glowOp:0.34,sunSize:0.0021,lamp:0.12,bloom:0.28,expo:1.05,night:0,cloudCol:0xFFD9B4,cloudOp:1},
  {sunCol:0xFFF3DC,sunInt:1.5,sunEl:60,sunAz:-30,hemiSky:0xD8ECF7,hemiGr:0x5F7355,hemiInt:0.95,
   fog:0xDDEBE7,fogD:0.0021,skyTop:0x5D9DD1,skyBot:0xD9EDF2,
   glowCol:0xFFF3D8,glowOp:0.24,sunSize:0.0009,lamp:0,bloom:0.21,expo:1.05,night:0,cloudCol:0xFFFFFF,cloudOp:1},
  {sunCol:0xFFC073,sunInt:1.45,sunEl:15,sunAz:-58,hemiSky:0xFFD9AE,hemiGr:0x6A5443,hemiInt:0.85,
   fog:0xF0C79A,fogD:0.0026,skyTop:0x4C7FB8,skyBot:0xFFAF66,
   glowCol:0xFFB258,glowOp:0.36,sunSize:0.0026,lamp:0.4,bloom:0.34,expo:1.09,night:0,cloudCol:0xFFB98A,cloudOp:0.95},
  {sunCol:0xFF8F52,sunInt:0.5,sunEl:2.5,sunAz:-74,hemiSky:0x3E5C88,hemiGr:0x24232B,hemiInt:0.42,
   fog:0x3C4869,fogD:0.0034,skyTop:0x14234A,skyBot:0xE8703F,
   glowCol:0xFF7A3C,glowOp:0.40,sunSize:0.0034,lamp:1,bloom:0.44,expo:1.1,night:1,cloudCol:0x7A5570,cloudOp:0.6},
];
let mood=0; // position continue dans MOODS
let lampGlow=0; // 0 = eteint (jour) .. 1 = pleins phares (crepuscule)
const _c1=new THREE.Color(),_c2=new THREE.Color(),_c3=new THREE.Color();
const REDUCED_MOTION=matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ===================== PROFIL D'APPAREIL ================================
   Un telephone n'a ni le fill-rate ni la bande passante d'un ordinateur, et
   le jeu lui envoyait exactement le meme rendu. On baisse la densite de
   pixels (cout quadratique), la carte d'ombre et la portee des ombres —
   les trois postes qui coutent le plus cher sur GPU mobile.
   ====================================================================== */
const TOUCH=matchMedia('(hover:none) and (pointer:coarse)').matches||navigator.maxTouchPoints>1;
/* Le CSS doit suivre EXACTEMENT la meme decision que les commandes tactiles.

   Il s'appuyait jusqu'ici sur sa propre requete media
   `(hover:none) and (pointer:coarse)`, plus etroite que TOUCH, qui accepte
   aussi `maxTouchPoints > 1`. Sur un portable a ecran tactile, une tablette
   avec trackpad ou un Android avec souris, les touches apparaissaient donc
   SANS que le compteur de vitesse ne libere le coin bas-droit : le frein se
   posait dessus. Une seule source de verite, et le probleme disparait. */
document.documentElement.classList.toggle('tactile',TOUCH);
const PERF=(()=>{
  if(!TOUCH)return {name:'desktop',pixelCap:1.5,shadowMap:2048,softShadow:true, shadowScale:1,   aa:true, decor:1.4};
  const phone=Math.min(innerWidth,innerHeight)<600;
  return phone
    ? {name:'phone', pixelCap:1,    shadowMap:1024,softShadow:false,shadowScale:0.55,aa:false,decor:1}
    : {name:'tablet',pixelCap:1.25, shadowMap:1536,softShadow:false,shadowScale:0.75,aa:false,decor:1.15};
})();
/* ======================= PROFIL MOBILE (15 decembre) ======================
   Le ralentissement venait surtout des telephones. Sur tout appareil
   tactile (telephone ou tablette) :
   - MATERIAUX SIMPLIFIES : MeshStandardMaterial (eclairage physique calcule
     pour chaque pixel) est remplace par MeshLambertMaterial (eclairage
     diffus calcule aux sommets). Sur ce decor low-poly mat, l'aspect reste
     tres proche ; le cout par pixel, lui, baisse nettement — et un GPU de
     telephone est d'abord limite par les pixels.
     Le remplacement se fait a la source : tout materiau « Standard » cree
     ensuite (decor, modeles .glb, voitures) est un Lambert. Les proprietes
     propres au Standard (rugosite, metal, carte d'environnement...) sont
     acceptees puis ignorees, pour que le reste du code n'ait rien a savoir.
   - pas d'ombres temps reel (la voiture garde son ombre « tache ») ;
   - densite de pixels 1,25 puis 1 si les FPS restent bas (voir NIVEAUX) ;
   - portee de vue courte, cachee par une brume plus dense (voir Lointain) ;
   - moins de nuages, d'oiseaux et d'animaux. Les panneaux, portiques et
     usagers lies aux questions ne sont JAMAIS retires.               */
const MOBILE=TOUCH;
if(MOBILE&&THREE.MeshLambertMaterial){
  const IGNOREES={roughness:1,metalness:0,roughnessMap:null,metalnessMap:null,normalMap:null,
    normalMapType:0,normalScale:null,bumpMap:null,bumpScale:1,displacementMap:null,
    displacementScale:1,displacementBias:0,envMapIntensity:1,flatShading:false,vertexTangents:false};
  class MateriauLeger extends THREE.MeshLambertMaterial{
    constructor(params){
      super();
      Object.assign(this,IGNOREES);          // proprietes connues : pas d'avertissement
      if(params)this.setValues(params);
    }
  }
  // Le reflet d'environnement couterait autant qu'avant : ignore.
  Object.defineProperty(MateriauLeger.prototype,'envMap',{get(){return null;},set(){},configurable:true});
  THREE.MeshStandardMaterial=MateriauLeger;
}
let sunGlow=null,clouds=[];
const _shadowFocus=new THREE.Vector3();

/* --- procedural material helpers --- */
function noiseTexture(base,vary,size=128,blobs=12,blobA=0.028,blobR=6){
  const c=document.createElement('canvas');c.width=c.height=size;
  const g=c.getContext('2d');g.fillStyle=base;g.fillRect(0,0,size,size);
  for(let i=0;i<blobs;i++){                       // soft large-scale mottling
    g.globalAlpha=blobA*(0.6+Math.random()*0.8);
    g.fillStyle=Math.random()<0.5?'#000':'#fff';
    g.beginPath();g.arc(Math.random()*size,Math.random()*size,2+Math.random()*blobR,0,7);g.fill();
  }
  g.globalAlpha=1;
  const id=g.getImageData(0,0,size,size),d=id.data;   // fine grain
  for(let i=0;i<d.length;i+=4){const n=(Math.random()*2-1)*vary;d[i]+=n;d[i+1]+=n;d[i+2]+=n;}
  g.putImageData(id,0,0);
  const t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.encoding=THREE.sRGBEncoding;t.anisotropy=4;
  return t;
}
let _blobTex=null;
function blobTexture(){
  if(_blobTex)return _blobTex;
  const c=document.createElement('canvas');c.width=c.height=128;
  const g=c.getContext('2d');
  const gr=g.createRadialGradient(64,64,4,64,64,62);
  gr.addColorStop(0,'rgba(12,10,6,0.85)');gr.addColorStop(0.6,'rgba(12,10,6,0.38)');
  gr.addColorStop(1,'rgba(12,10,6,0)');
  g.fillStyle=gr;g.fillRect(0,0,128,128);
  _blobTex=new THREE.CanvasTexture(c);
  return _blobTex;
}
function facadeTexture(twoStory){
  const c=document.createElement('canvas');c.width=256;c.height=256;
  const g=c.getContext('2d');
  g.fillStyle=twoStory?'#EFE6D2':'#F2E9DC';g.fillRect(0,0,256,256);
  const id=g.getImageData(0,0,256,256),d=id.data;
  for(let i=0;i<d.length;i+=4){const n=(Math.random()*2-1)*5;d[i]+=n;d[i+1]+=n;d[i+2]+=n;}
  g.putImageData(id,0,0);
  function win(x,y,w,h){
    g.fillStyle='#FBF8F0';g.fillRect(x-4,y-4,w+8,h+8);          // frame
    g.fillStyle='#3D5566';g.fillRect(x,y,w,h);                   // glass
    g.fillStyle='rgba(255,255,255,0.22)';g.fillRect(x,y,w,h*0.4);// sky reflection
  }
  const rows=twoStory?[52,150]:[92];
  rows.forEach(y=>{win(28,y,44,54);win(106,y,44,54);win(184,y,44,54);});
  // door on ground floor, right side
  g.fillStyle='#6B4A2F';g.fillRect(190,196,42,60);
  g.fillStyle='rgba(0,0,0,0.18)';g.fillRect(0,248,256,8);        // base shadow line
  const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=4;
  return t;
}
function softCloudTexture(){
  const c=document.createElement('canvas');c.width=160;c.height=80;
  const g=c.getContext('2d');
  for(let i=0;i<9;i++){
    const x=25+Math.random()*110,y=28+Math.random()*28,r=13+Math.random()*20;
    const gr=g.createRadialGradient(x,y,2,x,y,r);
    gr.addColorStop(0,'rgba(255,255,255,0.55)');gr.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,7);g.fill();
  }
  const t=new THREE.CanvasTexture(c);return t;
}
function glowTexture(){
  const c=document.createElement('canvas');c.width=c.height=256;
  const g=c.getContext('2d');
  const gr=g.createRadialGradient(128,128,2,128,128,126);
  gr.addColorStop(0,'rgba(255,255,255,0.9)');gr.addColorStop(0.35,'rgba(255,240,210,0.35)');
  gr.addColorStop(1,'rgba(255,240,210,0)');
  g.fillStyle=gr;g.fillRect(0,0,256,256);
  return new THREE.CanvasTexture(c);
}

/* ===================== POST-PROCESSING « CINEMA » ========================
   three r128 n'embarque pas EffectComposer (il vit dans examples/), donc on
   monte une chaine minimale a la main : la scene part dans une cible de rendu,
   on en extrait les hautes lumieres, on les floute en deux resolutions, puis un
   quad plein ecran compose bloom + etalonnage + vignettage + aberration
   chromatique + flou radial de vitesse + grain.
   Tout est desactivable (reglages / auto si la machine rame).            */
const FXQUAD_VS='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}';
const FX={
  // effets cinema : actives par defaut sur ordinateur, eteints sur mobile
  enabled:(localStorage.getItem('tug_fx')||(TOUCH?'0':'1'))!=='0',
  ready:false,moodBloom:0.8,speed:0,punch:0,
  sceneRT:null,rtA:null,rtB:null,rtC:null,rtD:null,
  qScene:null,qCam:null,quad:null,mBright:null,mBlur:null,mComp:null,w:0,h:0,
  init(){
    if(this.ready)return;
    const mk=(w,h,srgb)=>{
      const rt=new THREE.WebGLRenderTarget(Math.max(2,w|0),Math.max(2,h|0),
        {minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,depthBuffer:!!srgb});
      // La scene s'ecrit deja encodee sRGB dans sa cible : les passes suivantes
      // travaillent donc dans le meme espace que l'ancien rendu direct a l'ecran.
      if(srgb)rt.texture.encoding=THREE.sRGBEncoding;
      return rt;
    };
    this.sceneRT=mk(2,2,true);
    this.rtA=mk(2,2);this.rtB=mk(2,2);this.rtC=mk(2,2);this.rtD=mk(2,2);
    this.mBright=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,
      // Seuil exprime en sRGB (la scene s'ecrit deja encodee) : il faut le placer
      // haut, sinon les tons moyens passent et toute l'image se delave.
      uniforms:{tDiffuse:{value:null},threshold:{value:0.94},knee:{value:0.06}},
      vertexShader:FXQUAD_VS,
      fragmentShader:[
        'uniform sampler2D tDiffuse;uniform float threshold;uniform float knee;varying vec2 vUv;',
        'void main(){',
        '  vec3 c=texture2D(tDiffuse,vUv).rgb;',
        '  float l=dot(c,vec3(0.2126,0.7152,0.0722));',
        '  gl_FragColor=vec4(c*smoothstep(threshold,threshold+knee,l),1.0);',
        '}'].join('\n')});
    this.mBlur=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,
      uniforms:{tDiffuse:{value:null},dir:{value:new THREE.Vector2()}},
      vertexShader:FXQUAD_VS,
      fragmentShader:[
        'uniform sampler2D tDiffuse;uniform vec2 dir;varying vec2 vUv;',
        'void main(){',
        '  vec4 s=texture2D(tDiffuse,vUv)*0.2270;',
        '  s+=(texture2D(tDiffuse,vUv-dir)+texture2D(tDiffuse,vUv+dir))*0.1946;',
        '  s+=(texture2D(tDiffuse,vUv-dir*2.0)+texture2D(tDiffuse,vUv+dir*2.0))*0.1216;',
        '  s+=(texture2D(tDiffuse,vUv-dir*3.0)+texture2D(tDiffuse,vUv+dir*3.0))*0.0540;',
        '  s+=(texture2D(tDiffuse,vUv-dir*4.0)+texture2D(tDiffuse,vUv+dir*4.0))*0.0162;',
        '  gl_FragColor=s;',
        '}'].join('\n')});
    this.mComp=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,
      uniforms:{tDiffuse:{value:null},tBloomA:{value:null},tBloomB:{value:null},
        bloom:{value:0.8},vignette:{value:0.34},chroma:{value:0},radial:{value:0},
        grain:{value:0.028},time:{value:0},sat:{value:1.07},contrast:{value:1.045}},
      vertexShader:FXQUAD_VS,
      fragmentShader:[
        'uniform sampler2D tDiffuse;uniform sampler2D tBloomA;uniform sampler2D tBloomB;',
        'uniform float bloom;uniform float vignette;uniform float chroma;uniform float radial;',
        'uniform float grain;uniform float time;uniform float sat;uniform float contrast;',
        'varying vec2 vUv;',
        'void main(){',
        '  vec2 ctr=vUv-0.5;float r=length(ctr);',
        '  vec3 col;',
        '  if(radial>0.001||chroma>0.001){',               // vitesse : etirement radial + franges RGB
        '    vec3 acc=vec3(0.0);',
        '    for(int i=0;i<5;i++){',
        '      float t=float(i)/4.0;',
        '      vec2 o=-ctr*radial*t*0.055;',
        '      vec2 ca=ctr*chroma*r*0.02;',
        '      acc.r+=texture2D(tDiffuse,vUv+o+ca).r;',
        '      acc.g+=texture2D(tDiffuse,vUv+o).g;',
        '      acc.b+=texture2D(tDiffuse,vUv+o-ca).b;',
        '    }',
        '    col=acc/5.0;',
        '  }else{col=texture2D(tDiffuse,vUv).rgb;}',
        '  col+=(texture2D(tBloomA,vUv).rgb*0.82+texture2D(tBloomB,vUv).rgb*0.18)*bloom;',
        '  float l=dot(col,vec3(0.2126,0.7152,0.0722));',  // etalonnage : saturation + contraste
        '  col=mix(vec3(l),col,sat);',
        '  col=(col-0.5)*contrast+0.5;',
        '  col*=1.0-vignette*smoothstep(0.34,0.98,r);',
        '  float n=fract(sin(dot(vUv*vec2(1237.0,927.0)+time,vec2(12.9898,78.233)))*43758.5453);',
        '  col+=(n-0.5)*grain;',
        '  gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);',
        '}'].join('\n')});
    this.qScene=new THREE.Scene();
    this.qCam=new THREE.Camera();
    this.quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.mBright);
    this.quad.frustumCulled=false;
    this.qScene.add(this.quad);
    this.ready=true;
    this.setSize(innerWidth,innerHeight);
  },
  setSize(w,h){
    if(!this.ready)return;
    const pr=renderer.getPixelRatio();
    const W=Math.max(2,Math.floor(w*pr)),H=Math.max(2,Math.floor(h*pr));
    if(W===this.w&&H===this.h)return;
    this.w=W;this.h=H;
    this.sceneRT.setSize(W,H);
    const w4=Math.max(2,W>>2),h4=Math.max(2,H>>2),w8=Math.max(2,W>>3),h8=Math.max(2,H>>3);
    this.rtA.setSize(w4,h4);this.rtB.setSize(w4,h4);
    this.rtC.setSize(w8,h8);this.rtD.setSize(w8,h8);
  },
  pass(mat,target){
    this.quad.material=mat;
    renderer.setRenderTarget(target||null);
    renderer.render(this.qScene,this.qCam);
  },
  render(sc,cam,dt,bloomOverride){
    if(!this.enabled||!this.ready||!Qualite.p.fx){renderer.setRenderTarget(null);renderer.render(sc,cam);return;}
    this.setSize(innerWidth,innerHeight);
    renderer.setRenderTarget(this.sceneRT);
    renderer.render(sc,cam);
    // hautes lumieres -> flou separable en 1/4 puis 1/8
    this.mBright.uniforms.tDiffuse.value=this.sceneRT.texture;
    this.pass(this.mBright,this.rtA);
    const w4=this.rtA.width,h4=this.rtA.height,w8=this.rtC.width,h8=this.rtC.height;
    const bu=this.mBlur.uniforms;
    bu.tDiffuse.value=this.rtA.texture;bu.dir.value.set(1/w4,0);this.pass(this.mBlur,this.rtB);
    bu.tDiffuse.value=this.rtB.texture;bu.dir.value.set(0,1/h4);this.pass(this.mBlur,this.rtA);
    bu.tDiffuse.value=this.rtA.texture;bu.dir.value.set(1/w8,0);this.pass(this.mBlur,this.rtC);
    bu.tDiffuse.value=this.rtC.texture;bu.dir.value.set(0,1/h8);this.pass(this.mBlur,this.rtD);
    const u=this.mComp.uniforms;
    u.tDiffuse.value=this.sceneRT.texture;
    u.tBloomA.value=this.rtA.texture;u.tBloomB.value=this.rtD.texture;
    u.bloom.value=(bloomOverride!=null?bloomOverride:this.moodBloom)*(1+this.punch*0.9);
    // CRUISE vaut ~57 km/h : le seuil doit etre bien au-dessus, sinon le flou
    // apparait en conduite normale. Ici rien avant ~97 km/h, et tres dose.
    const v=clamp(this.speed-1.7,0,1.8);
    u.radial.value=v*0.13+this.punch*0.18;
    u.chroma.value=v*0.20+this.punch*0.9;
    u.time.value=(u.time.value+dt*60)%1000;
    this.pass(this.mComp,null);
    renderer.setRenderTarget(null);
  },
};
/* ========================= QUALITE GRAPHIQUE ==============================
   Quatre choix dans les reglages : Auto, Basse, Moyenne, Haute. Le choix est
   garde sur l'appareil (localStorage).

   Ce que coute vraiment une image, mesure avec ?debug=1 (voir Dbg) :
   - le flou CSS (backdrop-filter) des panneaux : le plus cher de tous ;
   - le nombre de pixels (densite d'ecran) : le jeu est limite par le
     remplissage, pas par le nombre d'objets ;
   - les ombres (une deuxieme passe de la scene) ;
   - la post-production « cinema » (cinq passes plein ecran).
   Chaque niveau regle ces quatre postes, plus la portee de vue.

   Auto part de Moyenne sur telephone et de Haute sur ordinateur, puis
   DESCEND d'un cran si le jeu reste trop lent quelques secondes. Il ne
   remonte jamais pendant la session : un yo-yo entre deux niveaux se verrait
   bien plus qu'un niveau un peu bas. */
/* rayon : au-dela, decor et panneaux lointains ne sont plus dessines (ils
   reapparaissent en approchant, caches par la brume) — voir Lointain.
   balance : les arbres bougent au vent (tampons d'instances renvoyes au GPU
   a chaque image : coupe sur mobile, sauf en Haute). */
const NIVEAUX=MOBILE?{
  low:   {pr:1,   ombres:false,carte:512, douce:false,fx:false,flou:false,vue:0.5, brume:1.8, loin:650, rayon:190,balance:false},
  medium:{pr:1.25,ombres:false,carte:512, douce:false,fx:false,flou:false,vue:0.6, brume:1.55,loin:800, rayon:230,balance:false},
  high:  {pr:1.75,ombres:true, carte:1024,douce:false,fx:true, flou:false,vue:0.85,brume:1.1, loin:1600,rayon:520,balance:true},
}:{
  low:   {pr:1,   ombres:false,carte:1024,douce:false,fx:false,flou:false,vue:0.62,brume:1.22,loin:900, rayon:520,balance:true},
  medium:{pr:1.5, ombres:true, carte:1024,douce:false,fx:false,flou:false,vue:0.85,brume:1,   loin:3000,rayon:1e9,balance:true},
  high:  {pr:2,   ombres:true, carte:2048,douce:true, fx:true, flou:true, vue:1,   brume:1,   loin:3000,rayon:1e9,balance:true},
};
const ORDRE_QUALITE=['low','medium','high'];
const Qualite={
  choix:(()=>{const v=localStorage.getItem('dw_qualite');
    return ['auto','low','medium','high'].indexOf(v)>=0?v:'auto';})(),
  niveau:'high',p:NIVEAUX.high,
  depart(){
    // un niveau deja descendu par Auto pendant cette session est repris tel quel
    const deja=sessionStorage.getItem('dw_qualite_auto');
    if(NIVEAUX[deja])return deja;
    return TOUCH?'medium':'high';
  },
  init(){
    this.niveau=this.choix==='auto'?this.depart():this.choix;
    this.appliquer();
  },
  choisir(c){
    this.choix=c;localStorage.setItem('dw_qualite',c);
    sessionStorage.removeItem('dw_qualite_auto');
    this.niveau=c==='auto'?(TOUCH?'medium':'high'):c;
    this.appliquer();
    AutoQualite.attendre(5000);
  },
  descendre(){
    const i=ORDRE_QUALITE.indexOf(this.niveau);
    if(i<=0)return false;
    this.niveau=ORDRE_QUALITE[i-1];
    sessionStorage.setItem('dw_qualite_auto',this.niveau);
    this.appliquer();
    return true;
  },
  appliquer(){
    const p=this.p=NIVEAUX[this.niveau];
    // le CSS lit ce drapeau : flous et verre depoli seulement en Haute
    document.documentElement.dataset.qualite=this.niveau;
    if(!renderer)return;
    const pr=Math.min(devicePixelRatio||1,p.pr);
    if(Math.abs(renderer.getPixelRatio()-pr)>0.01){
      renderer.setPixelRatio(pr);renderer.setSize(innerWidth,innerHeight);
      FX.setSize(innerWidth,innerHeight);
    }
    const ombresAvant=renderer.shadowMap.enabled,typeAvant=renderer.shadowMap.type;
    renderer.shadowMap.enabled=p.ombres;
    renderer.shadowMap.type=p.douce?THREE.PCFSoftShadowMap:THREE.PCFShadowMap;
    if(sun){
      if(sun.shadow.mapSize.x!==p.carte){
        sun.shadow.mapSize.set(p.carte,p.carte);
        if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}  // recree a la bonne taille
      }
      sun.shadow.radius=p.douce?1.8:1;
    }
    // activer/couper les ombres change le code des shaders : il faut les recompiler
    if(ombresAvant!==p.ombres||typeAvant!==renderer.shadowMap.type){
      const maj=o=>{if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{m.needsUpdate=true;});};
      if(scene)scene.traverse(maj);
      if(garageScene)garageScene.traverse(maj);
    }
    // portee de vue : la brume cache la coupure ; le dome du ciel reste dedans
    if(camera){camera.far=p.loin;camera.updateProjectionMatrix();}
    if(window._sky)window._sky.scale.setScalar(Math.min(1,p.loin*0.9/1400));
    if(scene&&scene.fog)applyMood(mood);
    Lointain.majour();
    if($('chip_q_auto'))majChipsQualite();
  },
};
/* Auto : mesure les FPS en temps mur, par fenetres de 1,5 s, onglet visible
   seulement (en arriere-plan le navigateur bride les images, la mesure ne
   veut plus rien dire). Trois fenetres lentes d'affilee = un cran de moins,
   puis un delai avant de juger le nouveau niveau. */
const AutoQualite={
  t0:0,n:0,lentes:0,jusqua:0,
  attendre(ms){this.jusqua=performance.now()+(ms||5000);this.t0=0;this.n=0;this.lentes=0;},
  tick(){
    if(Qualite.choix!=='auto')return;
    const now=performance.now();
    if(!this.jusqua)this.jusqua=now+9000;                  // demarrage : decodage + premier monde
    if(document.visibilityState!=='visible'){this.attendre(4000);return;}
    if(G.paused||(G.state!=='menu'&&G.state!=='drive'&&G.state!=='garage')){this.t0=0;return;}
    if(now<this.jusqua){this.t0=0;return;}
    if(!this.t0){this.t0=now;this.n=0;return;}
    this.n++;
    const el=now-this.t0;
    if(el<1500)return;
    const fps=this.n*1000/el;this.t0=now;this.n=0;
    const seuil=TOUCH?27:48;                               // telephone : 30 vise ; PC : 60 vise
    this.lentes=fps<seuil?this.lentes+1:0;
    if(this.lentes>=3){
      if(Qualite.descendre())this.attendre(6000);
      else this.lentes=0;
    }
  },
};

/* Cadrage de la voiture sur l'ecran d'accueil.
   Le reglage d'origine etait taille pour un ecran large : en portrait,
   l'ouverture horizontale est bien plus etroite et la voiture, posee loin
   sur le cote, sortait du champ — sur telephone on n'en voyait qu'une roue.
   On interpole donc selon la forme de l'ecran : en portrait la camera se
   rapproche de l'axe de la voiture, descend (la voiture remonte dans
   l'image, au-dessus du bloc de boutons) et ouvre un peu le champ. */
function menuFraming(){
  const a=innerWidth/Math.max(1,innerHeight);
  const k=clamp((a-0.62)/(1.30-0.62),0,1);        // 0 = portrait etroit, 1 = large
  // En portrait on incline la camera vers le bas : l'horizon remonte vers 34 %,
  // ce qui degage une bande centrale ou la voiture se lit entierement, entre le
  // logo (en haut) et les boutons (en bas). En large, cadrage d'origine intact.
  if(DEBUG&&window.DW_CADRAGE)return Object.assign({side:0,up:2,back:-7,lookX:0,lookY:0.9,fov:54},window.DW_CADRAGE);
  // 15 decembre : en large, la colonne de commandes est a GAUCHE ; la camera
  // passe a gauche de la voiture et vise a sa gauche, si bien que la voiture
  // se place dans la moitie DROITE de l'image, entiere, route en fuite.
  // Telephone couche (hauteur <= 500 px) : la colonne est a DROITE (voir le
  // CSS), donc cadrage miroir — la voiture passe dans la moitie gauche.
  const miroir=(innerHeight<=500&&a>1)?-1:1;
  return {
    side : lerp(-1.30, 3.2*miroir,k),
    up   : lerp( 1.80, 1.6,k),
    back : lerp(-9.00,-6.4,k),
    lookX: lerp( 0.10,-2.6*miroir,k),
    lookY: lerp(-3.70, 0.7,k),          // portrait : voiture plus haut, au-dessus des modes
    fov  : lerp( 58,   50, k),
  };
}
function initThree(){
  renderer=new THREE.WebGLRenderer({canvas:$('game'),antialias:PERF.aa});
  renderer.setPixelRatio(Math.min(devicePixelRatio,PERF.pixelCap)); // plafond fill-rate
  renderer.setSize(innerWidth,innerHeight);
  renderer.outputEncoding=THREE.sRGBEncoding;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;   // filmic grade — softer highlights, richer midtones
  renderer.toneMappingExposure=1.05;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=PERF.softShadow?THREE.PCFSoftShadowMap:THREE.PCFShadowMap;
  scene=new THREE.Scene();
  scene.fog=new THREE.FogExp2(0xF2D6B2,0.0024);  // densite pilotee par l'ambiance
  camera=new THREE.PerspectiveCamera(CFG.cam.chaseFov,innerWidth/innerHeight,0.3,3000);  // 3 km : cretes et Convention Center

  // sky dome
  skyMat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,
    uniforms:{top:{value:new THREE.Color(MOODS[0].skyTop)},bot:{value:new THREE.Color(MOODS[0].skyBot)},
      sunDir:{value:new THREE.Vector3(0,1,0)},sunCol:{value:new THREE.Color(MOODS[0].glowCol)},
      sunSize:{value:MOODS[0].sunSize},night:{value:0}},
    vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:[
      'uniform vec3 top;uniform vec3 bot;uniform vec3 sunDir;uniform vec3 sunCol;',
      'uniform float sunSize;uniform float night;varying vec3 vP;',
      'float h13(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}',
      'void main(){',
      '  vec3 d=normalize(vP);',
      '  float h=clamp(d.y*1.6+0.18,0.0,1.0);',
      '  vec3 col=mix(bot,top,pow(h,0.8));',
      '  if(night>0.01){',                                  // champ d'etoiles au crepuscule
      '    vec3 sp=d*320.0;',
      '    vec3 g=floor(sp);',
      '    vec3 f=fract(sp)-0.5;',
      // dot rond centre dans sa cellule (sinon la grille sort en petits traits)
      '    float st=step(0.9976,h13(g))*smoothstep(0.42,0.04,length(f));',
      '    col+=vec3(st)*night*clamp(d.y*2.2,0.0,1.0)*0.95;',
      '  }',
      '  float c=max(dot(d,normalize(sunDir)),0.0);',       // disque solaire + halo serre
      '  float disc=smoothstep(1.0-sunSize,1.0-sunSize*0.32,c);',
      // halo volontairement etroit : un halo large deverse de la lumiere sur toute
      // la ligne d'horizon et le bloom la transforme en bouillie.
      '  float halo=pow(c,320.0)*0.34+pow(c,60.0)*0.07;',
      '  col+=sunCol*(disc*2.1+halo);',
      '  gl_FragColor=vec4(col,1.0);',
      '}'].join('\n')});
  const sky=new THREE.Mesh(new THREE.SphereGeometry(1400,20,12),skyMat);
  sky.frustumCulled=false;sky.renderOrder=-1;scene.add(sky);
  window._sky=sky;

  sun=new THREE.DirectionalLight(0xFFD9A6,1.2);
  sun.castShadow=true;
  sun.shadow.mapSize.set(PERF.shadowMap,PERF.shadowMap);
  // Frustum resserre : a carte d'ombre egale, moins de surface couverte = des
  // ombres nettement plus fines la ou le joueur regarde.
  const sc=sun.shadow.camera;sc.left=-32;sc.right=32;sc.top=32;sc.bottom=-32;sc.near=1;sc.far=260;
  sun.shadow.bias=-0.00014;
  sun.shadow.normalBias=0.028;
  sun.shadow.radius=PERF.softShadow?1.8:1;   // douceur du contour (PCFSoftShadowMap)
  scene.add(sun);scene.add(sun.target);
  hemi=new THREE.HemisphereLight(0xFFDEB8,0x5C4F49,0.95);scene.add(hemi);

  // sun glow sprite — light scattering impression, follows the camera
  sunGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture(),
    blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,fog:false,opacity:0.5}));
  sunGlow.scale.set(340,340,1);
  scene.add(sunGlow);

  // slow drifting clouds
  const cloudTex=softCloudTexture();
  // Ciel garni : trois etages de nuages au lieu d'une seule bande. Le nombre
  // suit le profil d'appareil — ce sont des sprites transparents, donc du
  // remplissage pur, le poste le plus cher sur GPU mobile.
  const NC=PERF.name==='phone'?5:(PERF.name==='tablet'?9:26);   // mobile : 1 appel de dessin par nuage
  for(let i=0;i<NC;i++){
    const etage=i%3;                                   // bas / moyen / haut
    const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:cloudTex,transparent:true,
      depthWrite:false,fog:false,
      opacity:(etage===2?0.16:0.24)+Math.random()*0.20}));
    const w=(etage===0?70:etage===1?120:190)+Math.random()*130;
    sp.scale.set(w,w*(0.28+Math.random()*0.14),1);
    sp.position.set((Math.random()-0.5)*1500,
      (etage===0?80:etage===1?125:180)+Math.random()*55,
      Math.random()*3200);
    sp.userData.drift=(0.5+Math.random()*1.3)*(REDUCED_MOTION?0.3:1);
    sp.userData.baseOp=sp.material.opacity;
    clouds.push(sp);scene.add(sp);
  }

  buildVehicle();
  FX.init();
  applyMood(0);
  Qualite.init();
  // Sur mobile, l'apparition/disparition de la barre d'URL declenche une
  // rafale de resize : sans ce regroupement on reallouait le framebuffer et
  // les cibles de rendu des dizaines de fois pendant l'animation.
  let resizeT=null;
  addEventListener('resize',()=>{
    clearTimeout(resizeT);
    resizeT=setTimeout(()=>{
      camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
      renderer.setSize(innerWidth,innerHeight);
      FX.setSize(innerWidth,innerHeight);
    },140);
  });
}
function applyMood(m){
  m=clamp(m,0,MOODS.length-1);
  mood=m;
  const i0=Math.min(Math.floor(m),MOODS.length-2),i1=i0+1,k=m-i0;
  const A=MOODS[i0],B=MOODS[i1];
  lerpColor(sun.color,_c1.set(A.sunCol),_c2.set(B.sunCol),k);
  sun.intensity=lerp(A.sunInt,B.sunInt,k);
  const el=lerp(A.sunEl,B.sunEl,k)*Math.PI/180,az=lerp(A.sunAz,B.sunAz,k)*Math.PI/180;
  window._sunDir=new THREE.Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el));
  lerpColor(hemi.color,_c1.set(A.hemiSky),_c2.set(B.hemiSky),k);
  lerpColor(hemi.groundColor,_c1.set(A.hemiGr),_c2.set(B.hemiGr),k);
  hemi.intensity=lerp(A.hemiInt,B.hemiInt,k);
  lerpColor(scene.fog.color,_c1.set(A.fog),_c2.set(B.fog),k);
  scene.fog.density=lerp(A.fogD,B.fogD,k)*Qualite.p.brume;
  lerpColor(skyMat.uniforms.top.value,_c1.set(A.skyTop),_c2.set(B.skyTop),k);
  lerpColor(skyMat.uniforms.bot.value,_c1.set(A.skyBot),_c2.set(B.skyBot),k);
  // disque solaire + etoiles dans le shader de ciel
  lerpColor(skyMat.uniforms.sunCol.value,_c1.set(A.glowCol),_c2.set(B.glowCol),k);
  skyMat.uniforms.sunSize.value=lerp(A.sunSize,B.sunSize,k);
  skyMat.uniforms.night.value=lerp(A.night,B.night,k);
  skyMat.uniforms.sunDir.value.copy(window._sunDir);
  if(sunGlow){
    lerpColor(sunGlow.material.color,_c1.set(A.glowCol),_c2.set(B.glowCol),k);
    sunGlow.material.opacity=lerp(A.glowOp,B.glowOp,k);
  }
  for(const cl of clouds){                                  // nuages teintes par l'heure
    lerpColor(cl.material.color,_c1.set(A.cloudCol),_c2.set(B.cloudCol),k);
    cl.material.opacity=cl.userData.baseOp*lerp(A.cloudOp,B.cloudOp,k);
  }
  renderer.toneMappingExposure=lerp(A.expo,B.expo,k);
  FX.moodBloom=lerp(A.bloom,B.bloom,k);
  lampGlow=lerp(A.lamp,B.lamp,k);
  syncLamps();
  Weather.apply();                 // l'averse se pose par-dessus l'heure du jour
}
/* ========================== METEO : LA PLUIE ============================
   Une averse se decide par route, de facon deterministe (meme graine = meme
   ciel), mais correlee au decor traverse : on pleut davantage sur la ville et
   les collines que sur la savane. La pluie ne remplace pas l'heure du jour,
   elle se pose par-dessus : le soleil baisse, la brume epaissit, le ciel et
   les nuages virent au gris, l'asphalte fonce et les lampadaires s'allument.
   ====================================================================== */
let roadMat=null;
const Weather={
  rain:0,                        // 0 = sec, sinon 0.45 a 1
  _pts:null,_t:0,_built:false,
  /* Probabilite d'averse ponderee par les biomes que la route traverse :
     la sequence de biomes decoule deja de la graine, donc le ciel « colle »
     au paysage au lieu d'etre tire au hasard tout seul. */
  pickForRoute(seed,sEnd){
    const r=mulberry32((seed>>>0)*7919+13);
    // L'humidite vient du paysage de la route. Avant, elle etait moyennee sur
    // les regions traversees — un calcul qui n'a plus d'objet maintenant qu'une
    // route a un seul paysage, et qui ignorait la foret.
    const hum=paysage.humide;                 // 0,15 (savane) a 1 (foret)
    const p=0.07+0.30*hum;                    // ~11 % en savane, ~37 % en foret
    this.rain=r()<p?(0.45+r()*0.55):0;
    if(scene&&scene.fog)applyMood(mood);        // recalcule depuis MOODS puis repose l'averse
    else this.apply();
    return this.rain;
  },
  build(){
    if(this._built||!scene)return;
    this._built=true;
    const N=PERF.name==='phone'?800:(PERF.name==='tablet'?1500:2600);
    const R=26,H=30;
    const g=new THREE.BufferGeometry();
    const pos=new Float32Array(N*3),spd=new Float32Array(N);
    for(let i=0;i<N;i++){
      pos[i*3]=(Math.random()*2-1)*R;
      pos[i*3+1]=Math.random()*H;
      pos[i*3+2]=(Math.random()*2-1)*R;
      spd[i]=0.8+Math.random()*0.55;
    }
    g.setAttribute('position',new THREE.BufferAttribute(pos,3));
    g.setAttribute('spd',new THREE.BufferAttribute(spd,1));
    const m=new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,fog:false,
      uniforms:{t:{value:0},h:{value:H},op:{value:0},
        col:{value:new THREE.Color(0xC6D8E8)},sz:{value:PERF.name==='phone'?150:210}},
      vertexShader:[
        'uniform float t;uniform float h;uniform float sz;',
        'attribute float spd;varying float vA;',
        'void main(){',
        '  vec3 p=position;',
        '  p.y=mod(p.y-t*spd*15.0,h);',              // chute, puis reprise en haut
        '  vec4 mv=modelViewMatrix*vec4(p,1.0);',
        '  float d=max(1.0,-mv.z);',
        '  gl_PointSize=sz/d;',
        '  vA=clamp(1.0-d/34.0,0.0,1.0);',           // les gouttes lointaines s'effacent
        '  gl_Position=projectionMatrix*mv;',
        '}'].join('\n'),
      fragmentShader:[
        'uniform vec3 col;uniform float op;varying float vA;',
        'void main(){',
        '  vec2 c=gl_PointCoord-0.5;',
        '  float d=length(vec2(c.x*6.0,c.y));',      // ecrase en X : un trait, pas un point
        '  float a=smoothstep(0.5,0.0,d)*op*vA;',
        '  if(a<0.01)discard;',
        '  gl_FragColor=vec4(col,a);',
        '}'].join('\n')});
    this._pts=new THREE.Points(g,m);
    this._pts.frustumCulled=false;this._pts.renderOrder=6;
    this._pts.visible=false;
    scene.add(this._pts);
  },
  /* Modificateurs poses par-dessus l'heure du jour. applyMood recalcule tout
     depuis MOODS a chaque appel, donc multiplier ici reste idempotent. */
  apply(){
    const r=this.rain;
    if(roadMat)roadMat.color.set(0xffffff).lerp(_c1.set(0x8C8C96),0.5*r);
    if(this._pts){this._pts.visible=r>0;
      if(this._pts.material.uniforms)this._pts.material.uniforms.op.value=0.30+0.45*r;}
    if(!r||!scene||!scene.fog)return;
    sun.intensity*=1-0.40*r;
    hemi.intensity*=1-0.12*r;
    // La brume est plafonnee : au-dela, les portiques de questions
    // disparaissent avant d'etre lisibles et l'averse devient injouable.
    scene.fog.density=Math.min(scene.fog.density*(1+0.85*r),0.0044);
    scene.fog.color.lerp(_c1.set(0x9AAAB8),0.55*r);
    skyMat.uniforms.top.value.lerp(_c1.set(0x67757F),0.62*r);
    skyMat.uniforms.bot.value.lerp(_c1.set(0xB3BEC6),0.62*r);
    skyMat.uniforms.sunSize.value*=1-0.65*r;
    if(sunGlow)sunGlow.material.opacity*=1-0.8*r;
    for(const cl of clouds){
      cl.material.opacity=Math.min(1,cl.material.opacity*(1+0.7*r));
      cl.material.color.lerp(_c1.set(0x8A939C),0.5*r);
    }
    renderer.toneMappingExposure*=1-0.06*r;
    FX.moodBloom*=1-0.45*r;
    lampGlow=Math.max(lampGlow,0.5*r);          // on allume dans l'averse
    syncLamps();
  },
  update(dt){
    if(!this.rain||!this._pts)return;
    this._t+=dt;
    this._pts.material.uniforms.t.value=this._t;
    this._pts.position.set(camera.position.x,camera.position.y-7,camera.position.z);
  },
};

/* ====================== CIEL VIVANT : AVIONS ============================
   Trois silhouettes (ligne, helice, jet) et six livrees. Chaque traversee
   tire un appareil et une couleur : le ciel n'est jamais deux fois le meme,
   sans multiplier les modeles en memoire.
   L'altitude est ABSOLUE : posee dans le repere camera, le tangage vers la
   route rabattait l'appareil jusqu'a le poser sur l'herbe.
   ====================================================================== */
const LIVREES=[0x3A7D44,0x2E6E8E,0xA6402D,0x8E7CC3,0xF2A93B,0x8B98A5];
const Planes={
  flotte:[],mesh:null,next:16+Math.random()*26,t:0,dur:0,from:null,to:null,alt:0,
  _mat(c,r,fog){return new THREE.MeshStandardMaterial({color:c,roughness:r===undefined?0.7:r,
    metalness:0.05,flatShading:true,fog:false});},
  /* Avion de ligne : fuselage long, ailes en fleche, deux nacelles. */
  _airliner(){
    const g=new THREE.Group(),M=this._mat.bind(this);
    const blanc=M(0xF6F4ED),livree=M(0x3A7D44),vitre=M(0x2E4356,0.35),
          or=M(0xF2A93B,0.5),moteur=M(0xB9BDC4,0.55);
    const corps=new THREE.Mesh(new THREE.CylinderGeometry(0.62,0.62,8.4,8),blanc);
    corps.rotation.x=Math.PI/2;
    const nez=new THREE.Mesh(new THREE.ConeGeometry(0.62,1.7,8),blanc);
    nez.rotation.x=Math.PI/2;nez.position.z=5.05;
    const queue=new THREE.Mesh(new THREE.ConeGeometry(0.62,2.6,8),blanc);
    queue.rotation.x=-Math.PI/2;queue.position.z=-5.5;
    const band=new THREE.Mesh(new THREE.BoxGeometry(1.26,0.2,7.6),vitre);band.position.y=0.16;
    const bande=new THREE.Mesh(new THREE.BoxGeometry(1.27,0.34,7.6),livree);bande.position.y=-0.34;
    const aile=c=>{const w=new THREE.Mesh(new THREE.BoxGeometry(6.4,0.2,2.2),blanc);
      w.position.set(c*3.5,-0.12,0.2);w.rotation.y=c*0.30;w.rotation.z=-c*0.07;return w;};
    const nac=c=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(0.44,0.4,1.9,8),moteur);
      m.rotation.x=Math.PI/2;m.position.set(c*3.2,-0.6,0.6);return m;};
    const derive=new THREE.Mesh(new THREE.BoxGeometry(0.18,2.0,1.7),livree);
    derive.position.set(0,1.05,-4.7);derive.rotation.x=-0.22;
    const bout=new THREE.Mesh(new THREE.BoxGeometry(0.2,0.5,0.7),or);bout.position.set(0,2.0,-4.9);
    const stab=c=>{const t=new THREE.Mesh(new THREE.BoxGeometry(2.3,0.16,0.95),blanc);
      t.position.set(c*1.3,0.25,-4.9);t.rotation.y=c*0.2;return t;};
    g.add(corps,nez,queue,band,bande,aile(1),aile(-1),nac(1),nac(-1),derive,bout,stab(1),stab(-1));
    const trMat=new THREE.MeshBasicMaterial({color:0xFFFFFF,transparent:true,opacity:0.16,
      depthWrite:false,fog:false});
    [1,-1].forEach(c=>{const t=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.5,26),trMat);
      t.position.set(c*3.2,-0.6,-13.5);g.add(t);});
    g.userData.livree=[livree,derive.material];g.userData.echelle=2.2;
    return g;
  },
  /* Petit avion a helice : aile haute, train fixe, disque d'helice. */
  _prop(){
    const g=new THREE.Group(),M=this._mat.bind(this);
    const coque=M(0xF3EFE4),livree=M(0xA6402D),vitre=M(0x2E4356,0.35),gris=M(0x6E7681,0.6);
    const corps=new THREE.Mesh(new THREE.BoxGeometry(1.0,1.1,6.2),coque);
    const nez=new THREE.Mesh(new THREE.ConeGeometry(0.55,1.3,7),coque);
    nez.rotation.x=Math.PI/2;nez.position.z=3.7;
    const cabine=new THREE.Mesh(new THREE.BoxGeometry(0.92,0.6,1.9),vitre);cabine.position.set(0,0.6,0.9);
    const aile=new THREE.Mesh(new THREE.BoxGeometry(9.6,0.18,1.5),coque);aile.position.set(0,0.95,0.6);
    const bandeau=new THREE.Mesh(new THREE.BoxGeometry(1.02,0.26,5.4),livree);bandeau.position.y=-0.2;
    const helice=new THREE.Mesh(new THREE.CylinderGeometry(1.35,1.35,0.06,12),
      new THREE.MeshBasicMaterial({color:0xDDE3E8,transparent:true,opacity:0.30,
        depthWrite:false,fog:false,side:THREE.DoubleSide}));
    helice.rotation.x=Math.PI/2;helice.position.z=4.35;
    const derive=new THREE.Mesh(new THREE.BoxGeometry(0.14,1.5,1.2),livree);
    derive.position.set(0,0.9,-2.8);
    const stab=new THREE.Mesh(new THREE.BoxGeometry(3.2,0.14,0.8),coque);stab.position.set(0,0.2,-2.9);
    const jambe=c=>{const t=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.7,0.12),gris);
      t.position.set(c*0.9,-0.85,0.5);return t;};
    g.add(corps,nez,cabine,aile,bandeau,helice,derive,stab,jambe(1),jambe(-1));
    g.userData.livree=[livree,derive.material,bandeau.material];
    g.userData.helice=helice;g.userData.echelle=2.0;
    return g;
  },
  /* Jet leger : fuselage effile, forte fleche, derive unique. */
  _jet(){
    const g=new THREE.Group(),M=this._mat.bind(this);
    const coque=M(0xE9EDF1,0.45),livree=M(0x2E6E8E),vitre=M(0x1E2E3C,0.3);
    const corps=new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.34,7.4,7),coque);
    corps.rotation.x=Math.PI/2;
    const nez=new THREE.Mesh(new THREE.ConeGeometry(0.5,2.4,7),coque);
    nez.rotation.x=Math.PI/2;nez.position.z=4.9;
    const verriere=new THREE.Mesh(new THREE.BoxGeometry(0.7,0.42,1.7),vitre);
    verriere.position.set(0,0.42,2.1);
    const aile=c=>{const w=new THREE.Mesh(new THREE.BoxGeometry(5.4,0.16,2.6),coque);
      w.position.set(c*2.9,-0.1,-0.7);w.rotation.y=c*0.62;return w;};
    const bande=new THREE.Mesh(new THREE.BoxGeometry(1.02,0.2,6.4),livree);bande.position.y=0.02;
    const derive=new THREE.Mesh(new THREE.BoxGeometry(0.14,1.8,1.5),livree);
    derive.position.set(0,0.95,-3.2);derive.rotation.x=-0.3;
    const stab=c=>{const t=new THREE.Mesh(new THREE.BoxGeometry(1.7,0.12,0.7),coque);
      t.position.set(c*1.0,0.1,-3.3);t.rotation.y=c*0.35;return t;};
    g.add(corps,nez,verriere,aile(1),aile(-1),bande,derive,stab(1),stab(-1));
    g.userData.livree=[livree,derive.material,bande.material];g.userData.echelle=2.0;
    return g;
  },
  build(){
    if(this.flotte.length||!scene)return;
    [this._airliner(),this._prop(),this._jet()].forEach(m=>{
      m.visible=false;m.frustumCulled=false;
      m.scale.setScalar(m.userData.echelle);
      scene.add(m);this.flotte.push(m);
    });
    this.mesh=this.flotte[0];
  },
  launch(){
    if(!this.flotte.length)return;
    this.flotte.forEach(m=>{m.visible=false;});
    this.mesh=this.flotte[Math.floor(Math.random()*this.flotte.length)];
    const col=LIVREES[Math.floor(Math.random()*LIVREES.length)];
    (this.mesh.userData.livree||[]).forEach(m=>m.color.setHex(col));
    const side=Math.random()<0.5?-1:1;
    const dist=250+Math.random()*90;
    const halfW=Math.tan(camera.fov*Math.PI/360)*camera.aspect;
    const spanX=dist*halfW*1.45;
    this.from=new THREE.Vector3(-side*spanX,0,-dist);
    this.to  =new THREE.Vector3( side*spanX,0,-dist*(0.92+Math.random()*0.16));
    this.alt=62+Math.random()*38;              // cale par mesure : ~15 % du haut
    this.dur=11+Math.random()*7;this.t=0;
    this.mesh.visible=true;
  },
  update(dt){
    if(!this.mesh)return;
    if(this.mesh.userData.helice)this.mesh.userData.helice.rotation.z+=dt*22;
    if(!this.mesh.visible){
      this.next-=dt;
      if(this.next<=0){this.next=24+Math.random()*40;this.launch();}
      return;
    }
    this.t+=dt;
    const k=this.t/this.dur;
    if(k>=1){this.mesh.visible=false;return;}
    this.mesh.position.lerpVectors(this.from,this.to,k);
    camera.localToWorld(this.mesh.position);
    this.mesh.position.y=this.alt;
    const d=tmpV3.copy(this.to).sub(this.from);
    this.mesh.rotation.set(0,camera.rotation.y+Math.atan2(d.x,-d.z)+Math.PI,0);
    this.mesh.rotation.z=-0.06;
  },
};

/* ========================= CIEL VIVANT : OISEAUX ========================
   Trois especes, chacune avec sa silhouette et son rythme d'aile : la
   cigogne plane et bat lentement, le rapace tourne presque sans bouger,
   les martinets filent en petit groupe. Comme les avions, ils volent dans
   le repere de la camera pour rester dans le champ du joueur.
   ====================================================================== */
const OISEAUX=[
  {nom:'cigogne', env:3.4, corps:0xF4F1E8, aile:0xF4F1E8, bout:0x2B2B30, flap:2.2, amp:0.55, alt:[34,58], vit:[10,15], groupe:[1,2]},
  {nom:'rapace',  env:2.8, corps:0x6B4A2F, aile:0x7A5637, bout:0x3A2A1C, flap:0.9, amp:0.30, alt:[42,70], vit:[8,12],  groupe:[1,1]},
  {nom:'martinet',env:1.5, corps:0x2F3540, aile:0x3A424F, bout:0x22272F, flap:8.0, amp:0.85, alt:[18,34], vit:[16,22], groupe:[3,6]},
];
const Birds={
  pool:[],next:6+Math.random()*10,
  _make(sp){
    const g=new THREE.Group();
    const M=c=>new THREE.MeshStandardMaterial({color:c,roughness:0.85,flatShading:true,fog:false});
    const corps=new THREE.Mesh(new THREE.ConeGeometry(sp.env*0.11,sp.env*0.62,5),M(sp.corps));
    corps.rotation.x=Math.PI/2;
    const demi=c=>{
      const a=new THREE.Group();
      const interne=new THREE.Mesh(new THREE.BoxGeometry(sp.env*0.30,sp.env*0.035,sp.env*0.20),M(sp.aile));
      interne.position.x=c*sp.env*0.16;
      const externe=new THREE.Mesh(new THREE.BoxGeometry(sp.env*0.24,sp.env*0.03,sp.env*0.13),M(sp.bout));
      externe.position.set(c*sp.env*0.40,0,-sp.env*0.03);externe.rotation.y=-c*0.22;
      a.add(interne,externe);
      return a;
    };
    const ag=demi(1),ad=demi(-1);
    g.add(corps,ag,ad);
    g.userData={sp,ag,ad,phase:Math.random()*6.28};
    g.frustumCulled=false;g.visible=false;
    return g;
  },
  build(){
    if(this.pool.length||!scene)return;
    const N=PERF.name==='phone'?3:(PERF.name==='tablet'?6:13);
    for(let i=0;i<N;i++){
      const sp=OISEAUX[i%OISEAUX.length];
      const b=this._make(sp);scene.add(b);this.pool.push(b);
    }
  },
  /* Un envol : un individu, ou un petit groupe pour les martinets. */
  lancer(){
    const libres=this.pool.filter(b=>!b.visible);
    if(!libres.length)return;
    const sp=libres[0].userData.sp;
    const memeEspece=libres.filter(b=>b.userData.sp===sp);
    const n=Math.min(memeEspece.length,
      sp.groupe[0]+Math.floor(Math.random()*(sp.groupe[1]-sp.groupe[0]+1)));
    const side=Math.random()<0.5?-1:1;
    const dist=70+Math.random()*90;
    const halfW=Math.tan(camera.fov*Math.PI/360)*camera.aspect;
    const spanX=dist*halfW*1.5;
    const alt=sp.alt[0]+Math.random()*(sp.alt[1]-sp.alt[0]);
    const vit=sp.vit[0]+Math.random()*(sp.vit[1]-sp.vit[0]);
    for(let i=0;i<n;i++){
      const b=memeEspece[i];
      b.userData.from=new THREE.Vector3(-side*spanX,0,-dist-i*3.5);
      b.userData.to  =new THREE.Vector3( side*spanX,0,-dist+(Math.random()*30-15));
      b.userData.alt=alt+(Math.random()*5-2.5)-i*1.4;
      b.userData.dur=(2*spanX)/vit;
      b.userData.t=-i*0.35;                    // le groupe s'etire en echelons
      b.visible=true;
    }
  },
  update(dt,time){
    if(!this.pool.length)return;
    let enVol=0;
    for(const b of this.pool){
      if(!b.visible)continue;
      enVol++;
      const u=b.userData;
      u.t+=dt;
      if(u.t<0)continue;
      const k=u.t/u.dur;
      if(k>=1){b.visible=false;continue;}
      b.position.lerpVectors(u.from,u.to,k);
      camera.localToWorld(b.position);
      b.position.y=u.alt+Math.sin(u.t*0.7+u.phase)*1.3;     // legere houle
      const d=tmpV3.copy(u.to).sub(u.from);
      b.rotation.set(0,camera.rotation.y+Math.atan2(d.x,-d.z)+Math.PI,0);
      // battement : les deux demi-ailes pivotent en opposition
      const bat=Math.sin(u.t*u.sp.flap+u.phase)*u.sp.amp;
      u.ag.rotation.z=bat;u.ad.rotation.z=-bat;
    }
    if(enVol===0){
      this.next-=dt;
      if(this.next<=0){this.next=5+Math.random()*11;this.lancer();}
    }
  },
};

// Lampadaires + phares : s'allument quand la lumiere tombe.
function syncLamps(){
  if(carBeam)carBeam.material.opacity=lampGlow*0.55;
  for(const m of streetLamps)m.emissiveIntensity=0.25+lampGlow*2.9;
  for(const m of kccGlass)m.emissiveIntensity=0.04+lampGlow*1.05;    // dome illumine au crepuscule
  for(const o of carHeadlights){
    // Base a 0 et non 1,2 : des phares qui brillent en plein midi se lisent
    // comme un defaut. Ils s'allument avec la tombee du jour et la pluie.
    const mm=o.material;if(mm&&mm.emissive)mm.emissiveIntensity=lampGlow*4.2;
  }
}

/* ------------------------------- the car ------------------------------- */
// Reflection env map — an equirect sky/ground gradient the paint & glass reflect.
function carEnvMap(){
  if(carEnvTex)return carEnvTex;
  const c=document.createElement('canvas');c.width=256;c.height=128;
  const g=c.getContext('2d');
  const gr=g.createLinearGradient(0,0,0,128);
  gr.addColorStop(0,'#7FA8CC');gr.addColorStop(0.45,'#CFE0EC');
  gr.addColorStop(0.52,'#F2E4CE');gr.addColorStop(0.53,'#8FA867');gr.addColorStop(1,'#4E6B45');
  g.fillStyle=gr;g.fillRect(0,0,256,128);
  // a soft sun blob for a moving glint
  const sg=g.createRadialGradient(70,34,2,70,34,26);
  sg.addColorStop(0,'rgba(255,250,230,0.95)');sg.addColorStop(1,'rgba(255,250,230,0)');
  g.fillStyle=sg;g.beginPath();g.arc(70,34,26,0,7);g.fill();
  carEnvTex=new THREE.CanvasTexture(c);
  carEnvTex.mapping=THREE.EquirectangularReflectionMapping;
  carEnvTex.encoding=THREE.sRGBEncoding;
  return carEnvTex;
}
function tireTexture(){
  const c=document.createElement('canvas');c.width=128;c.height=32;
  const g=c.getContext('2d');g.fillStyle='#141619';g.fillRect(0,0,128,32);
  g.strokeStyle='#2A2E33';g.lineWidth=3;
  for(let x=4;x<128;x+=10){g.beginPath();g.moveTo(x,0);g.lineTo(x+4,32);g.stroke();}
  g.strokeStyle='#0C0D0F';g.lineWidth=2;
  g.strokeRect(1,3,126,26);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(10,1);
  return t;
}
function rimTexture(){
  const c=document.createElement('canvas');c.width=c.height=128;
  const g=c.getContext('2d');const cx=64,cy=64;
  g.clearRect(0,0,128,128);
  g.fillStyle='#C6CBD1';g.beginPath();g.arc(cx,cy,60,0,7);g.fill();   // rim disc
  g.fillStyle='#2A2C30';g.beginPath();g.arc(cx,cy,54,0,7);g.fill();   // inner tyre gap
  g.fillStyle='#D6DBE0';                                              // 5 spokes
  for(let i=0;i<5;i++){const a=i/5*6.283;g.save();g.translate(cx,cy);g.rotate(a);
    g.beginPath();g.moveTo(-7,0);g.lineTo(-4,-50);g.lineTo(4,-50);g.lineTo(7,0);g.closePath();g.fill();g.restore();}
  g.fillStyle='#AEB4BB';g.beginPath();g.arc(cx,cy,16,0,7);g.fill();   // hub
  g.fillStyle='#8B9096';g.beginPath();g.arc(cx,cy,6,0,7);g.fill();    // centre bolt
  const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;return t;
}
function dustTexture(){
  const c=document.createElement('canvas');c.width=128;c.height=64;
  const g=c.getContext('2d');
  const gr=g.createLinearGradient(0,64,0,0);
  gr.addColorStop(0,'rgba(150,120,80,0.55)');gr.addColorStop(0.5,'rgba(150,120,80,0.14)');gr.addColorStop(1,'rgba(150,120,80,0)');
  g.fillStyle=gr;g.fillRect(0,0,128,64);
  for(let i=0;i<60;i++){g.globalAlpha=Math.random()*0.14;g.fillStyle=Math.random()<0.5?'#3a2f1f':'#c9b48d';
    g.beginPath();g.arc(Math.random()*128,40+Math.random()*24,0.6+Math.random()*1.6,0,7);g.fill();}
  const t=new THREE.CanvasTexture(c);return t;
}
/* ======================= EMBEDDED .GLB ASSETS ========================== */
// Les modeles sont embarques en gzip+base64 : on les decompresse puis on les
// parse une seule fois au demarrage. Si quoi que ce soit echoue, le jeu
// retombe proprement sur les modeles en primitives.
const MODELS={};
async function gunzipB64(b64){
  const bin=atob(b64),bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  if(typeof DecompressionStream==='undefined')throw new Error('DecompressionStream indisponible');
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(stream).arrayBuffer();
}
/* Les modeles sont stockes avec des sommets QUANTIFIES (entiers plutot que
   float32, extension KHR_mesh_quantization) : c'est deux fois moins d'octets a
   telecharger, pour un ecart geometrique de l'ordre du dixieme de millimetre.

   Mais le jeu CUIT ses geometries : bakedVariantParts() et cityGeometry()
   appellent applyMatrix4(), qui reecrit les coordonnees transformees DANS le
   tableau d'attributs. Sur un Int16Array, three.js tronque et deborde a
   +/-32767 : les immeubles deviennent des dalles geantes. Le gain doit donc
   rester sur le reseau, pas en memoire — on repasse en float des le chargement,
   avant toute cuisson.

   Les attributs « normalises » sont ramenes dans [-1,1] ou [0,1] ici meme,
   puisque c'est le GPU qui s'en chargeait jusque-la. L'index, lui, est entier
   par nature et n'est pas touche. */
const DIV_NORM={Int8Array:127,Uint8Array:255,Int16Array:32767,Uint16Array:65535,
  Int32Array:2147483647,Uint32Array:4294967295};
function deQuantifierGeometrie(geo){
  for(const nom in geo.attributes){
    const a=geo.attributes[nom];
    if(a.array instanceof Float32Array&&!a.normalized)continue;
    // getX/getY/getZ/getW, et non a.array : un attribut quantifie est ENTRELACE
    // (le pas est aligne sur 4 octets, donc un VEC3 de 6 octets porte 2 octets
    // de remplissage). Lire le tableau brut melangerait les sommets.
    const div=a.normalized?(DIV_NORM[a.array.constructor.name]||1):1;
    const n=a.count,k=a.itemSize,out=new Float32Array(n*k);
    const lire=[a.getX,a.getY,a.getZ,a.getW];
    for(let i=0;i<n;i++)for(let c=0;c<k;c++){
      const v=lire[c].call(a,i);
      // Convention glTF : les types signes normalises saturent a -1.
      out[i*k+c]=div===1?v:Math.max(-1,v/div);
    }
    geo.setAttribute(nom,new THREE.BufferAttribute(out,k,false));
  }
}
async function loadModels(){
  if(typeof ASSETS_GZ==='undefined'||typeof THREE.GLTFLoader==='undefined')return;
  const loader=new THREE.GLTFLoader();
  const keys=Object.keys(ASSETS_GZ);
  let done=0;
  const bar=$('loadbar');
  for(const key of keys){
    if(bar)bar.style.width=Math.round(100*done/keys.length)+'%';
    done++;
    try{
      const buf=await gunzipB64(ASSETS_GZ[key]);
      const gltf=await new Promise((res,rej)=>loader.parse(buf,'',res,rej));
      // geometries/materiaux des modeles : partages (clones/instances) -> jamais
      // les disposer lors du recyclage d'un monde ou d'un vehicule.
      gltf.scene.traverse(o=>{
        if(o.geometry)deQuantifierGeometrie(o.geometry);
        if(o.geometry)o.geometry.userData.keep=true;
        if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.userData.keep=true);
      });
      MODELS[key]={scene:gltf.scene,animations:gltf.animations||[]};
    }catch(e){console.warn('[DUTWARE] asset non charge:',key,e);}
  }
  if(bar)bar.style.width='100%';
}

/* ==================== KIT VILLE (Kenney city-commercial) ==================
   19 modeles (14 immeubles + 5 tours) partageant un unique atlas 512x512.
   L'atlas ayant ete sorti des .glb a l'import, on le rebranche ici sur UN
   materiau unique : une seule texture liee pour toute la ville, donc un
   InstancedMesh par modele suffit quel que soit le nombre de batiments.     */
const CITY_MODELS=['city_a','city_b','city_c','city_d','city_e','city_f','city_g',
  'city_h','city_i','city_j','city_k','city_l','city_m','city_n',
  'city_tower_a','city_tower_b','city_tower_c','city_tower_d','city_tower_e'];
// Empreintes nominales (en unites du kit) : servent au gabarit de secours
// quand un modele manque, pour que la ville garde ses volumes.
const CITY_FALLBACK={def:[0.9,1.3,0.95],city_e:[1.64,0.89,1.01],city_j:[2.08,1.69,1.34],
  city_k:[2.08,1.47,0.94],city_n:[2.32,2.48,1.82],city_m:[1.24,3.15,1.24],
  city_tower_a:[1.36,2.88,1.36],city_tower_b:[1.36,4.48,1.36],
  city_tower_c:[1.28,4.08,1.39],city_tower_d:[1.28,5.47,1.39],city_tower_e:[1.30,4.08,1.24]};
let _cityMat=null,_cityMissing=[];
function cityMaterial(){
  if(_cityMat)return _cityMat;
  let map=null;
  if(typeof ASSETS_TEX!=='undefined'&&ASSETS_TEX.city_atlas){
    map=new THREE.TextureLoader().load(ASSETS_TEX.city_atlas);
    map.encoding=THREE.sRGBEncoding;
    map.flipY=false;                       // convention glTF (UV origine en haut)
    map.anisotropy=4;
  }
  _cityMat=new THREE.MeshStandardMaterial({map,color:map?0xffffff:0xC9CDD2,
    roughness:0.85,metalness:0});
  _cityMat.userData.keep=true;             // partage : jamais dispose au recyclage
  return _cityMat;
}
// Geometrie mise en cache : un .glb n'est jamais re-parse ni re-fusionne.
const _cityGeo=new Map();
function cityGeometry(key){
  if(_cityGeo.has(key))return _cityGeo.get(key);
  let geo=null;
  const m=MODELS[key];
  if(m){
    const parts=[];
    m.scene.updateWorldMatrix(true,true);
    m.scene.traverse(o=>{if(o.isMesh){const g=o.geometry.clone();g.applyMatrix4(o.matrixWorld);parts.push(g);}});
    if(parts.length===1)geo=parts[0];
    else if(parts.length>1&&THREE.BufferGeometryUtils)
      geo=THREE.BufferGeometryUtils.mergeBufferGeometries(parts,false);
    else if(parts.length)geo=parts[0];
  }
  if(!geo){                                // gabarit de secours + signalement
    const d=CITY_FALLBACK[key]||CITY_FALLBACK.def;
    geo=new THREE.BoxGeometry(d[0],d[1],d[2]);
    geo.translate(0,d[1]/2,0);             // assise a y=0, comme les vrais modeles
    if(_cityMissing.indexOf(key)<0){
      _cityMissing.push(key);
      console.warn('[DUTWARE] modele ville absent -> gabarit :',key);
    }
  }
  geo.computeBoundingBox();
  geo.userData.keep=true;
  _cityGeo.set(key,geo);
  return geo;
}
// Enveloppe un mesh dans un pivot centre sur sa bbox (pour le faire tourner).
function pivotAt(mesh,parent){
  const box=new THREE.Box3().setFromObject(mesh);
  const c=box.getCenter(new THREE.Vector3());
  const p=new THREE.Group();p.position.copy(parent.worldToLocal(c.clone()));
  parent.add(p);p.attach(mesh);
  return p;
}

/* ===================== VEHICLE SYSTEM (multi-model) ===================== */
// Per-vehicle gameplay values, set live from the selected vehicle's stats.
let curMaxSpeed=SPD_MAX,curRamp=SPD_RAMP,curLaneTime=CFG.laneSmoothTime,
    curCamDist=CFG.cam.chaseDist,curCamH=CFG.cam.chaseH;

// One detailed 5-spoke wheel (rim material is shared so the garage can tint it).
function makeDetailedWheel(rimMat,tireMat,R,W){
  const steer=new THREE.Group(),spin=new THREE.Group();
  const tg=new THREE.CylinderGeometry(R,R,W,24);tg.rotateZ(Math.PI/2);
  const tire=new THREE.Mesh(tg,tireMat);tire.castShadow=true;
  const fg=new THREE.CircleGeometry(R*0.82,20);
  const rimL=new THREE.Mesh(fg,rimMat);rimL.position.x=W/2+0.002;rimL.rotation.y=Math.PI/2;
  const rimR=new THREE.Mesh(fg,rimMat);rimR.position.x=-W/2-0.002;rimR.rotation.y=-Math.PI/2;
  spin.add(tire,rimL,rimR);steer.add(spin);steer.userData.spin=spin;return steer;
}
// Shared plumbing every vehicle needs (wheels, lights, plate, L badges, charm).
// P: {wheels:[[x,z,front]], wheelR, head:[[x,y,z]], tail:[[x,y,z]],
//     plate:{y,zF,zB,w,h}, lbadge:[{s,x,y,z,face}], charm:[x,y,z]}
function attachCommon(P){
  const env=carEnvMap();
  carHubMat=new THREE.MeshStandardMaterial({map:rimTexture(),color:0x9AA0A6,metalness:0.8,roughness:0.32,
    transparent:true,envMap:env,envMapIntensity:0.9});
  const tireMat=new THREE.MeshStandardMaterial({color:0x15171b,roughness:0.9,map:tireTexture()});
  const R=P.wheelR||0.34;
  wheels=[];frontWheels=[];
  P.wheels.forEach(w=>{const wh=makeDetailedWheel(carHubMat,tireMat,R,P.wheelW||0.24);
    wh.position.set(w[0],R,w[1]);carBody.add(wh);wheels.push(wh.userData.spin);if(w[2])frontWheels.push(wh);});
  // headlights: emissive reflector + glass lens
  const reflMat=new THREE.MeshStandardMaterial({color:0xFFFDF2,emissive:0xFFE6AE,emissiveIntensity:1.5,roughness:0.25});
  const lensMat=new THREE.MeshStandardMaterial({color:0xEAF2FF,roughness:0.05,metalness:0.1,envMap:env,
    envMapIntensity:1.2,transparent:true,opacity:0.42});
  carHeadlights=[];
  (P.head||[]).forEach(h=>{
    const r=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.15,0.05),reflMat);r.position.set(h[0],h[1],h[2]);
    const l=new THREE.Mesh(new THREE.BoxGeometry(0.32,0.17,0.05),lensMat);l.position.set(h[0],h[1],h[2]+0.03);
    carBody.add(r,l);carHeadlights.push(r);});
  // taillights (glow on braking)
  carTailMat=new THREE.MeshStandardMaterial({color:0x6A0E08,emissive:0xFF2A18,emissiveIntensity:0.7,roughness:0.4});
  (P.tail||[]).forEach(tp=>{const tl=new THREE.Mesh(new THREE.BoxGeometry(0.32,0.14,0.05),carTailMat);
    tl.position.set(tp[0],tp[1],tp[2]);carBody.add(tl);});
  // plate (front + rear), restyleable + per-vehicle text
  carPlateCanvas=document.createElement('canvas');carPlateCanvas.width=256;carPlateCanvas.height=72;
  carPlateCtx=carPlateCanvas.getContext('2d');
  carPlateTex=new THREE.CanvasTexture(carPlateCanvas);carPlateTex.encoding=THREE.sRGBEncoding;
  drawPlate(0x2E6E8E);
  const plateMat=new THREE.MeshBasicMaterial({map:carPlateTex});
  const plGeo=new THREE.PlaneGeometry(P.plate.w||0.62,P.plate.h||0.175);
  if(P.plate.zB!=null){const nB=new THREE.Mesh(plGeo,plateMat);nB.position.set(0,P.plate.y,P.plate.zB);nB.rotation.y=Math.PI;carBody.add(nB);}
  if(P.plate.zF!=null){const nF=new THREE.Mesh(plGeo,plateMat);nF.position.set(0,P.plate.y,P.plate.zF);carBody.add(nF);}
  // L learner badges
  const lc=document.createElement('canvas');lc.width=lc.height=128;const lg=lc.getContext('2d');
  lg.clearRect(0,0,128,128);lg.fillStyle='#fff';lg.fillRect(14,14,100,100);
  lg.fillStyle='#C8281E';lg.font='bold 96px Arial';lg.textAlign='center';lg.textBaseline='middle';lg.fillText('L',64,70);
  lg.strokeStyle='#C8281E';lg.lineWidth=9;lg.strokeRect(16,16,96,96);
  lplateTex=new THREE.CanvasTexture(lc);lplateTex.encoding=THREE.sRGBEncoding;
  const lmat=new THREE.MeshBasicMaterial({map:lplateTex,transparent:true});
  carLBadges=[];
  (P.lbadge||[]).forEach(b=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(b.s,b.s),lmat);
    m.position.set(b.x,b.y,b.z);
    if(b.face==='back')m.rotation.y=Math.PI;else if(b.face==='up')m.rotation.x=-Math.PI/2;
    carBody.add(m);carLBadges.push(m);});
  // dashboard-charm anchor
  carCharmAnchor=new THREE.Group();carCharmAnchor.position.set(P.charm[0],P.charm[1],P.charm[2]);carBody.add(carCharmAnchor);
}
/* ==================== PEINTURE : RECOLORISATION D'ATLAS ================
   Les modeles du car-kit n'ont qu'UN materiau : carrosserie, vitres, feux et
   jantes partagent le meme atlas et ne se distinguent que par leur colonne UV.
   Teinter le materiau teindrait donc aussi les vitres et les phares. On recopie
   l'atlas sur un canvas et on repeint uniquement la colonne de carrosserie, en
   conservant le degrade d'ombrage d'origine (multiplication par la luminance). */
let _carAtlasImg=null,_carAtlasReady=false;
const _paintCache=new Map();
function loadCarAtlas(cb){
  if(_carAtlasReady){cb&&cb();return;}
  if(typeof ASSETS_TEX==='undefined'||!ASSETS_TEX.car_atlas)return;
  if(!_carAtlasImg){
    _carAtlasImg=new Image();
    _carAtlasImg.onload=()=>{_carAtlasReady=true;cb&&cb();};
    _carAtlasImg.src=ASSETS_TEX.car_atlas;
  }
}
// L'atlas du car-kit est une palette de bandes verticales, et la carrosserie en
// echantillonne beaucoup plus que les deux ou trois dominantes. Tenter de ne
// repeindre que celles-la laissait des pans entiers a leur teinte d'origine :
// un blanc demande ressortait rose, un noir ressortait rouge. On repeint donc
// TOUT, en preservant seulement ce qui ne doit jamais changer de couleur.
const KEEP_COLS=[[48,63],[176,191]];   // 48 = vitrages, 176 = pneus / joints
function carPaintTexture(col0,col1,hex){
  const key='body:'+hex;
  if(_paintCache.has(key))return _paintCache.get(key);
  const img=_carAtlasImg;
  const c=document.createElement('canvas');
  c.width=img?img.width:512;c.height=img?img.height:512;
  const g=c.getContext('2d');
  if(img)g.drawImage(img,0,0);
  const tc=new THREE.Color(hex);
  const id=g.getImageData(0,0,c.width,c.height),d=id.data;
  for(let y=0;y<c.height;y++){
    for(let x=0;x<c.width;x++){
      let keep=false;
      for(let k=0;k<KEEP_COLS.length;k++)
        if(x>=KEEP_COLS[k][0]&&x<=KEEP_COLS[k][1]){keep=true;break;}
      if(keep)continue;
      const i=(y*c.width+x)*4;
      if(d[i+3]<8)continue;
      // ombrage d'origine conserve mais resserre : sans cela les zones sombres
      // du degrade tirent vers le noir et la teinte choisie ne se lit plus.
      const L=0.55+0.45*Math.min(1,(d[i]*0.2126+d[i+1]*0.7152+d[i+2]*0.0722)/255);
      d[i]=tc.r*255*L;d[i+1]=tc.g*255*L;d[i+2]=tc.b*255*L;
    }
  }
  g.putImageData(id,0,0);
  const t=new THREE.CanvasTexture(c);
  t.encoding=THREE.sRGBEncoding;t.flipY=false;t.anisotropy=4;
  _paintCache.set(key,t);
  return t;
}

/* ======================= VEHICULE ISSU DU CAR-KIT ======================
   Les .glb exposent des noeuds nommes (body, wheel-front-left, ...). Chaque
   roue avant recoit un pivot de braquage distinct du mesh : sans cela, poser
   rotation.y (braquage) et rotation.x (roulement) sur le MEME objet fait
   vriller la roue des que l'angle grandit.                                  */
function buildKitVehicle(spec){
  const src=MODELS[spec.model];
  if(!src){spec.fallback&&spec.fallback();return;}
  carGroup=new THREE.Group();carBody=new THREE.Group();
  carGroup.add(carBody);
  wheels=[];frontWheels=[];carHeadlights=[];
  carPaintMat=null;carHubMat=null;carTailMat=null;

  const root=src.scene.clone(true);
  // Pas de rotation : les roues avant du kit sont a z=+0.66 et la route va vers
  // +Z, le modele est donc deja dans le bon sens. Un Math.PI le faisait rouler
  // en marche arriere.
  root.rotation.y=0;
  // La couleur vient du garage : carConfig.paint est un INDEX dans CAROPTS.paint,
  // pas une valeur hexadecimale (le lire comme telle ignorait tout choix).
  const paint=spec.paint||{};
  carPaintSpec=paint;
  const tex=carPaintTexture(paint.col0,paint.col1,currentPaintHex(paint));
  const mat=new THREE.MeshStandardMaterial({map:tex,roughness:0.45,metalness:0.15,
    envMap:carEnvMap(),envMapIntensity:0.5});
  carPaintMat=mat;                                  // sert au garage (jauge de style)
  const ignore=spec.nodes.ignore||[];

  root.children.slice().forEach(ch=>{
    const nm=ch.name||'';
    if(ignore.indexOf(nm)>=0){root.remove(ch);return;}   // ex. roue de secours du SUV
    if(!/wheel/i.test(nm))return;
    // roue : on la sort du corps et on lui donne un pivot au bon endroit
    root.remove(ch);
    const pivot=new THREE.Group();
    pivot.position.copy(ch.position);
    ch.position.set(0,0,0);
    pivot.add(ch);
    carBody.add(pivot);
    ch.traverse(o=>{if(o.isMesh){o.material=mat;o.castShadow=true;}});
    wheels.push(ch);                                 // roulement : rotation.x du mesh
    if(/front/i.test(nm))frontWheels.push(pivot);    // braquage : rotation.y du pivot
  });
  root.traverse(o=>{if(o.isMesh){o.material=mat;o.castShadow=true;}});
  carBody.add(root);

  // pose l'ensemble au sol
  carBody.updateMatrixWorld(true);
  const gb=new THREE.Box3().setFromObject(carBody);
  if(Math.abs(gb.min.y)>0.02)carBody.position.y-=gb.min.y;

  // Plaque DUTWARE et badges L : places sur la boite de la CARROSSERIE seule.
  // Les roues sont exclues (sinon les decals descendent sous le vehicule) et
  // plus rien d'autre n'est attache a carBody a ce stade, donc la boite colle
  // exactement a la tole -- c'est ce qui decollait la plaque auparavant.
  const bodyBox=new THREE.Box3();
  carBody.traverse(o=>{if(o.isMesh&&!/wheel/i.test(o.name||'')&&
    !/wheel/i.test((o.parent&&o.parent.name)||''))bodyBox.expandByObject(o);});
  if(!bodyBox.isEmpty())attachDecals(bodyBox);
  // APRES la boite de carrosserie, jamais avant : des feux ajoutes plus tot
  // gonflaient cette boite et decollaient la plaque et le badge L du vehicule.
  if(!bodyBox.isEmpty())attachLights(bodyBox);
  finishVehicle(spec.shadow?spec.shadow[0]:1.9,spec.shadow?spec.shadow[1]:3.4);
}

/* Feux avant et arriere des vehicules du kit.

   Le kit Kenney ne modelise aucun feu : la nuit, la voiture restait noire
   alors que lampadaires et vitrines s'allumaient. On en pose donc quatre, aux
   dimensions deduites de la carrosserie plutot qu'ecrites en dur, pour qu'ils
   tombent juste sur une berline comme sur un van.

   Ils sont volontairement ENFONCES de 3 cm dans la tole : la face avant d'un
   modele low-poly n'est pas plane, et un feu pose exactement au ras flotterait
   devant le capot des que la carrosserie s'incurve.                          */
function attachLights(box){
  const larg=box.max.x-box.min.x, haut=box.max.y-box.min.y;
  const yF=box.min.y+haut*0.40;          // hauteur de phare, fraction de la carrosserie
  const dx=larg*0.31;
  const ENF=0.03;                        // enfoncement dans la tole

  const matAv=new THREE.MeshStandardMaterial({color:0xFFF6DF,emissive:0xFFE3A8,
    emissiveIntensity:0,roughness:0.3});
  const geoAv=new THREE.BoxGeometry(larg*0.17,haut*0.11,0.05);
  for(const sx of[-1,1]){
    const f=new THREE.Mesh(geoAv,matAv);
    f.position.set(sx*dx,yF,box.max.z-ENF);
    carBody.add(f);
  }
  carHeadlights=[{material:matAv}];      // syncLamps() pilote l'intensite

  carTailMat=new THREE.MeshStandardMaterial({color:0x7A1710,emissive:0xFF2A18,
    emissiveIntensity:0.7,roughness:0.4});
  const geoAr=new THREE.BoxGeometry(larg*0.15,haut*0.09,0.05);
  for(const sx of[-1,1]){
    const f=new THREE.Mesh(geoAr,carTailMat);
    f.position.set(sx*dx,box.min.y+haut*0.44,box.min.z+ENF);
    carBody.add(f);
  }
}

/* Faisceau des phares : la nappe de lumiere posee sur la chaussee.

   La camera suit la voiture par l'arriere, donc le joueur ne voit JAMAIS les
   optiques avant. Ce qui dit « phares allumes », c'est la route eclairee
   devant le capot — c'est donc cela qu'il faut rendre.

   Un simple plan en melange additif, et non une vraie lumiere : un SpotLight
   recalculerait l'eclairage de toute la scene a chaque image pour un resultat
   a peine different sur un rendu low-poly.                                    */
let carBeam=null;
const BEAM_SEG=14;                      // segments du ruban : assez pour suivre une cote
const BEAM_PORTEE=30;                   // metres eclaires devant le capot

/** Repose le ruban de lumiere sur la route, devant la voiture. */
function majFaisceau(s0,lat0){
  if(!carBeam||!track)return;
  if(carBeam.material.opacity<=0.001){carBeam.visible=false;return;}
  carBeam.visible=true;
  const pos=carBeam.geometry.attributes.position.array;
  for(let i=0;i<=BEAM_SEG;i++){
    const t=i/BEAM_SEG;
    const s=s0+2.0+t*BEAM_PORTEE;
    const demi=1.15+2.7*t;              // le faisceau s'ouvre avec la distance
    for(let k=0;k<2;k++){
      const q=track.point(s,lat0+(k?demi:-demi),tmpV);
      const o=(i*2+k)*3;
      pos[o]=q.x;pos[o+1]=q.y+0.06;pos[o+2]=q.z;
    }
  }
  carBeam.geometry.attributes.position.needsUpdate=true;
}
function faisceauTexture(){
  if(_beamTex)return _beamTex;
  const W=96,H=192;
  const c=document.createElement('canvas');c.width=W;c.height=H;
  const x=c.getContext('2d');
  const img=x.createImageData(W,H);
  // Deux lobes, un par phare, qui s'ecartent et s'elargissent vers l'avant.
  // La ligne v=0 de la texture tombe du cote du capot : t=0 y vaut donc le
  // bord proche. La decroissance est lente (puissance 1,6) — en carre, la
  // nappe s'arretait net a cinq metres et ressemblait a une flaque.
  for(let j=0;j<H;j++){
    const t=j/(H-1);                     // 0 = capot, 1 = portee maximale
    const larg=0.085+0.20*t;             // ouverture du lobe
    const ecart=0.17+0.09*t;             // ecartement des deux phares
    const inten=Math.pow(1-t,1.6)*0.92;
    for(let i=0;i<W;i++){
      const u=i/(W-1)-0.5;
      const a=inten*(Math.exp(-Math.pow((u-ecart)/larg,2)*0.9)
                    +Math.exp(-Math.pow((u+ecart)/larg,2)*0.9));
      const k=((H-1-j)*W+i)*4;
      img.data[k]=255;img.data[k+1]=242;img.data[k+2]=208;
      img.data[k+3]=Math.min(255,Math.round(a*255));
    }
  }
  x.putImageData(img,0,0);
  _beamTex=new THREE.CanvasTexture(c);
  return _beamTex;
}
let _beamTex=null;
function finishVehicle(shadowW,shadowL){
  const blob=new THREE.Mesh(new THREE.PlaneGeometry(shadowW||2.4,shadowL||4.3),
    new THREE.MeshBasicMaterial({map:blobTexture(),transparent:true,opacity:0.46,depthWrite:false}));
  blob.rotation.x=-Math.PI/2;blob.position.y=0.02;blob.renderOrder=1;
  carGroup.add(blob);
  // Le faisceau est un RUBAN qui epouse la chaussee, et non un plan accroche
  // a la voiture : un plan reste horizontal dans le repere du vehicule alors
  // que la route monte et descend, si bien qu'il s'enterrait sous le bitume
  // des la premiere cote. On le reconstruit a chaque image, comme les bandes
  // de la route — une vingtaine de sommets, le cout est nul.
  const g=new THREE.BufferGeometry();
  const pos=new Float32Array((BEAM_SEG+1)*2*3), uv=new Float32Array((BEAM_SEG+1)*2*2);
  const idx=[];
  for(let i=0;i<BEAM_SEG;i++){
    const a=i*2;idx.push(a,a+1,a+2, a+1,a+3,a+2);
  }
  for(let i=0;i<=BEAM_SEG;i++){
    const v=i/BEAM_SEG;
    uv[(i*2)*2]=0;uv[(i*2)*2+1]=v;
    uv[(i*2+1)*2]=1;uv[(i*2+1)*2+1]=v;
  }
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  g.setIndex(idx);
  carBeam=new THREE.Mesh(g,
    new THREE.MeshBasicMaterial({map:faisceauTexture(),transparent:true,opacity:0,
      depthWrite:false,blending:THREE.AdditiveBlending,fog:false,side:THREE.DoubleSide}));
  carBeam.frustumCulled=false;          // ses sommets bougent, la boite serait fausse
  carBeam.renderOrder=2;
  scene.add(carBeam);                   // en coordonnees MONDE, pas celles de la voiture
  syncLamps();
  scene.add(carGroup);
  applyCarConfig();
}
function vehMats(){
  const env=carEnvMap();
  carPaintMat=new THREE.MeshStandardMaterial({color:0xF6F3EC,roughness:0.3,metalness:0.32,envMap:env,envMapIntensity:0.55});
  return {
    paint:carPaintMat,
    dark:new THREE.MeshStandardMaterial({color:0x161B22,roughness:0.5,metalness:0.25}),
    chrome:new THREE.MeshStandardMaterial({color:0xCED3D8,roughness:0.26,metalness:0.9,envMap:env,envMapIntensity:1.0}),
    glass:new THREE.MeshStandardMaterial({color:0x121A22,roughness:0.08,metalness:0.5,envMap:env,envMapIntensity:1.1,transparent:true,opacity:0.85}),
  };
}
function mkMirrors(paint,dark,glass,y,z){
  const one=(x)=>{const g=new THREE.Group();
    const arm=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.05,0.05),dark);arm.position.set(x*0.05,0,0);
    const cap=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.11,0.12),paint);cap.position.set(x*0.14,0.01,0);
    const mir=new THREE.Mesh(new THREE.PlaneGeometry(0.06,0.08),glass);mir.position.set(x*0.185,0.01,0);mir.rotation.y=x*Math.PI/2;
    g.add(arm,cap,mir);g.position.set(x*0.8,y,z);return g;};
  return [one(-1),one(1)];
}
function handles(chrome){
  const geo=new THREE.BoxGeometry(0.02,0.035,0.18);const hs=[];
  [[-0.765,1.06,0.25],[-0.765,1.06,-0.5],[0.765,1.06,0.25],[0.765,1.06,-0.5]].forEach(p=>{
    const h=new THREE.Mesh(geo,chrome);h.position.set(p[0],p[1],p[2]);hs.push(h);});
  return hs;
}

/* ---------- Berline (re-detailed: reflections, rims, glass lights) ------ */
function buildSedan(){
  carGroup=new THREE.Group();carBody=new THREE.Group();
  const M=vehMats();
  const body=new THREE.Mesh(new THREE.BoxGeometry(1.72,0.62,3.6),M.paint);body.position.y=0.55;body.castShadow=true;
  const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.55,1.9),M.paint);cabin.position.set(0,1.06,-0.15);cabin.castShadow=true;
  const wsF=new THREE.Mesh(new THREE.BoxGeometry(1.42,0.42,0.05),M.glass);wsF.position.set(0,1.08,0.83);wsF.rotation.x=-0.42;
  const wsB=new THREE.Mesh(new THREE.BoxGeometry(1.42,0.4,0.05),M.glass);wsB.position.set(0,1.07,-1.1);wsB.rotation.x=0.45;
  const sideL=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.36,1.5),M.glass);sideL.position.set(-0.755,1.06,-0.15);
  const sideR=sideL.clone();sideR.position.x=0.755;
  const bumpF=new THREE.Mesh(new THREE.BoxGeometry(1.74,0.18,0.2),M.dark);bumpF.position.set(0,0.36,1.75);
  const bumpB=new THREE.Mesh(new THREE.BoxGeometry(1.74,0.18,0.2),M.dark);bumpB.position.set(0,0.36,-1.75);
  const chromeF=new THREE.Mesh(new THREE.BoxGeometry(1.76,0.05,0.22),M.chrome);chromeF.position.set(0,0.45,1.76);
  const grille=new THREE.Mesh(new THREE.BoxGeometry(0.9,0.16,0.05),M.dark);grille.position.set(0,0.66,1.81);
  carBody.add(body,cabin,wsF,wsB,sideL,sideR,bumpF,bumpB,chromeF,grille,
    ...mkMirrors(M.paint,M.dark,M.glass,1.02,0.5),...handles(M.chrome));
  carGroup.add(carBody);
  attachCommon({
    wheels:[[-0.78,1.15,1],[0.78,1.15,1],[-0.78,-1.15,0],[0.78,-1.15,0]],wheelR:0.34,
    head:[[-0.56,0.6,1.83],[0.56,0.6,1.83]],tail:[[-0.58,0.62,-1.83],[0.58,0.62,-1.83]],
    plate:{y:0.44,zF:1.83,zB:-1.83,w:0.64,h:0.18},
    lbadge:[{s:0.24,x:0,y:0.78,z:-1.81,face:'back'},{s:0.22,x:0,y:0.75,z:1.81,face:'front'},{s:0.3,x:0,y:1.34,z:-0.2,face:'up'}],
    charm:[0,1.22,0.4]});
  finishVehicle(2.4,4.3);
}

/* ------------------- vehicules construits depuis un .glb ---------------- */
// Pose la plaque, les badges L et l'ancre de breloque a partir de la bbox du modele.
function attachDecals(box){
  const h=box.max.y-box.min.y;
  // juste a l'exterieur des faces, et BAS (pres du pare-chocs, ou l'arriere est
  // vertical) : le decal se colle a la carrosserie au lieu de flotter.
  const zF=box.max.z+0.02,zB=box.min.z-0.02;
  const plateY=box.min.y+h*0.17,lY=box.min.y+h*0.40,roofY=box.max.y-0.02;
  carPlateCanvas=document.createElement('canvas');carPlateCanvas.width=256;carPlateCanvas.height=72;
  carPlateCtx=carPlateCanvas.getContext('2d');
  carPlateTex=new THREE.CanvasTexture(carPlateCanvas);carPlateTex.encoding=THREE.sRGBEncoding;
  drawPlate(0x2E6E8E);
  const pm=new THREE.MeshBasicMaterial({map:carPlateTex});
  const pg=new THREE.PlaneGeometry(0.62,0.175);
  const nB=new THREE.Mesh(pg,pm);nB.position.set(0,plateY,zB);nB.rotation.y=Math.PI;
  const nF=new THREE.Mesh(pg,pm);nF.position.set(0,plateY,zF);
  carBody.add(nB,nF);
  const lc=document.createElement('canvas');lc.width=lc.height=128;const lg=lc.getContext('2d');
  lg.clearRect(0,0,128,128);lg.fillStyle='#fff';lg.fillRect(14,14,100,100);
  lg.fillStyle='#C8281E';lg.font='bold 96px Arial';lg.textAlign='center';lg.textBaseline='middle';lg.fillText('L',64,70);
  lg.strokeStyle='#C8281E';lg.lineWidth=9;lg.strokeRect(16,16,96,96);
  lplateTex=new THREE.CanvasTexture(lc);lplateTex.encoding=THREE.sRGBEncoding;
  const lm=new THREE.MeshBasicMaterial({map:lplateTex,transparent:true});
  const lB=new THREE.Mesh(new THREE.PlaneGeometry(0.24,0.24),lm);lB.position.set(0,lY,zB-0.002);lB.rotation.y=Math.PI;
  const lF=new THREE.Mesh(new THREE.PlaneGeometry(0.22,0.22),lm);lF.position.set(0,lY,zF+0.002);
  const lR=new THREE.Mesh(new THREE.PlaneGeometry(0.3,0.3),lm);lR.position.set(0,roofY,box.min.z+(box.max.z-box.min.z)*0.45);lR.rotation.x=-Math.PI/2;
  carBody.add(lB,lF,lR);carLBadges=[lB,lF,lR];
  carCharmAnchor=new THREE.Group();
  carCharmAnchor.position.set(0,box.min.y+h*0.78,box.min.z+(box.max.z-box.min.z)*0.62);
  carBody.add(carCharmAnchor);
}
function buildGLBVehicle(cfg){
  const src=MODELS[cfg.model];
  if(!src){cfg.fallback();return;}                     // secours : version primitives
  carGroup=new THREE.Group();carBody=new THREE.Group();
  const root=src.scene.clone(true);
  root.rotation.y=cfg.yaw||0;
  if(cfg.scale&&cfg.scale!==1)root.scale.setScalar(cfg.scale);
  carBody.add(root);carGroup.add(carBody);
  root.updateMatrixWorld(true);
  const gb=new THREE.Box3().setFromObject(root);
  if(Math.abs(gb.min.y)>0.03)root.position.y-=gb.min.y;   // pose la voiture au sol
  const env=carEnvMap();
  carPaintMat=null;carHubMat=null;carTailMat=null;carHeadlights=[];
  const frontM=[],backM=[];
  let bestMesh=null,bestN=0;                               // plus gros mesh = carrosserie (fallback couleur)
  root.traverse(o=>{
    if(!o.isMesh)return;
    o.castShadow=true;
    // materiaux clones : teinter une voiture ne doit pas teinter les autres
    o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone();
    const isWheel=/wheel/i.test(o.name||'')||/wheel/i.test((o.parent&&o.parent.name)||'');
    const n=o.geometry.attributes.position?o.geometry.attributes.position.count:0;
    if(!isWheel&&n>bestN){bestN=n;bestMesh=o;}
    (Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{
      if(cfg.paint&&m.name===cfg.paint){carPaintMat=m;m.envMap=env;m.envMapIntensity=0.5;m.metalness=0.28;m.roughness=0.36;}
      else if(cfg.rim&&m.name===cfg.rim){carHubMat=m;m.envMap=env;m.envMapIntensity=0.8;m.metalness=0.7;m.roughness=0.35;}
      else if(/window|glass/i.test(m.name)){m.envMap=env;m.envMapIntensity=1.0;m.metalness=0.5;m.roughness=0.1;}
      else if(/taillight|brakelight/i.test(m.name)){carTailMat=m;m.emissive=new THREE.Color(0xFF2A18);m.emissiveIntensity=0.7;}
      else if(/headlight/i.test(m.name)){m.emissive=new THREE.Color(0xFFE6AE);m.emissiveIntensity=1.4;carHeadlights.push(o);}
    });
  });
  // pas de materiau "peinture" nomme -> on teinte le plus gros mesh (carrosserie)
  if(!carPaintMat&&bestMesh){const mm=Array.isArray(bestMesh.material)?bestMesh.material[0]:bestMesh.material;
    carPaintMat=mm;mm.envMap=env;mm.envMapIntensity=0.5;mm.metalness=0.3;mm.roughness=0.4;}
  // Les roues sont des NOEUDS de premier niveau : un mesh multi-materiaux donne
  // plusieurs THREE.Mesh, il faut donc grouper par noeud et non par mesh.
  root.children.slice().forEach(ch=>{
    if(/wheel/i.test(ch.name))(/front/i.test(ch.name)?frontM:backM).push(ch);
  });
  // boite de la CARROSSERIE seule (hors roues) : sert a coller plaque/L au bon endroit
  root.updateMatrixWorld(true);
  const wheelSet=new Set([...frontM,...backM]);
  const bodyBox=new THREE.Box3();
  root.children.forEach(ch=>{if(!wheelSet.has(ch))bodyBox.expandByObject(ch);});
  // pivots de roues : rotation (roulement) + lacet (braquage) a l'avant
  wheels=[];frontWheels=[];
  frontM.forEach(m=>{
    const steer=pivotAt(m,root);const spin=new THREE.Group();
    steer.add(spin);spin.attach(m);
    wheels.push(spin);frontWheels.push(steer);
  });
  backM.forEach(m=>{wheels.push(pivotAt(m,root));});
  // garde-fous si le modele n'expose pas les materiaux attendus
  if(!carPaintMat)carPaintMat=new THREE.MeshStandardMaterial({color:0xF6F3EC,roughness:0.34,metalness:0.2});
  if(!carHubMat)carHubMat=new THREE.MeshStandardMaterial({color:0x9AA0A6,metalness:0.6,roughness:0.4});
  if(!carTailMat)carTailMat=new THREE.MeshStandardMaterial({color:0x6A0E08,emissive:0xFF2A18,emissiveIntensity:0.7});
  carBody.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(root);
  attachDecals(bodyBox);                                 // decals sur la carrosserie
  finishVehicle(box.max.x-box.min.x+0.7,box.max.z-box.min.z+0.7);
}

/* ------------------------------ SUV ------------------------------------ */
function buildSUV(){
  carGroup=new THREE.Group();carBody=new THREE.Group();
  const M=vehMats();
  const body=new THREE.Mesh(new THREE.BoxGeometry(1.86,0.9,4.0),M.paint);body.position.y=0.82;body.castShadow=true;
  const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.74,0.7,2.5),M.paint);cabin.position.set(0,1.55,-0.2);cabin.castShadow=true;
  const rack=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.06,2.2),M.dark);rack.position.set(0,1.93,-0.2);
  const wsF=new THREE.Mesh(new THREE.BoxGeometry(1.6,0.5,0.05),M.glass);wsF.position.set(0,1.55,1.0);wsF.rotation.x=-0.5;
  const wsB=new THREE.Mesh(new THREE.BoxGeometry(1.6,0.5,0.05),M.glass);wsB.position.set(0,1.55,-1.42);wsB.rotation.x=0.5;
  const sideL=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.46,2.0),M.glass);sideL.position.set(-0.86,1.55,-0.2);
  const sideR=sideL.clone();sideR.position.x=0.86;
  const skidF=new THREE.Mesh(new THREE.BoxGeometry(1.8,0.2,0.3),M.dark);skidF.position.set(0,0.5,1.96);
  const skidB=skidF.clone();skidB.position.z=-1.96;
  carBody.add(body,cabin,rack,wsF,wsB,sideL,sideR,skidF,skidB,...mkMirrors(M.paint,M.dark,M.glass,1.4,0.75));
  carGroup.add(carBody);
  attachCommon({wheels:[[-0.86,1.3,1],[0.86,1.3,1],[-0.86,-1.3,0],[0.86,-1.3,0]],wheelR:0.42,wheelW:0.3,
    head:[[-0.6,0.9,2.0],[0.6,0.9,2.0]],tail:[[-0.66,0.95,-2.0],[0.66,0.95,-2.0]],
    plate:{y:0.6,zF:2.02,zB:-2.02,w:0.66,h:0.19},
    lbadge:[{s:0.26,x:0,y:1.12,z:-2.01,face:'back'},{s:0.24,x:0,y:1.02,z:2.01,face:'front'},{s:0.32,x:0,y:1.97,z:-0.2,face:'up'}],
    charm:[0,1.68,0.55]});
  finishVehicle(2.6,4.6);
}
/* ------------------------------ 4x4 ------------------------------------ */
function build4x4(){
  carGroup=new THREE.Group();carBody=new THREE.Group();
  const M=vehMats();
  const body=new THREE.Mesh(new THREE.BoxGeometry(1.9,1.0,4.0),M.paint);body.position.y=0.94;body.castShadow=true;
  const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.82,0.8,2.7),M.paint);cabin.position.set(0,1.78,-0.1);cabin.castShadow=true;
  const roof=new THREE.Mesh(new THREE.BoxGeometry(1.7,0.1,2.6),M.dark);roof.position.set(0,2.22,-0.1);
  const wsF=new THREE.Mesh(new THREE.BoxGeometry(1.68,0.6,0.05),M.glass);wsF.position.set(0,1.78,1.16);wsF.rotation.x=-0.3;
  const wsB=new THREE.Mesh(new THREE.BoxGeometry(1.68,0.58,0.05),M.glass);wsB.position.set(0,1.78,-1.44);wsB.rotation.x=0.3;
  const sideL=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.56,2.3),M.glass);sideL.position.set(-0.88,1.78,-0.1);
  const sideR=sideL.clone();sideR.position.x=0.88;
  const bull=new THREE.Mesh(new THREE.BoxGeometry(1.9,0.5,0.2),M.chrome);bull.position.set(0,0.74,2.06);
  const snork=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,1.3,8),M.dark);snork.position.set(0.86,1.5,1.3);
  const spare=new THREE.Mesh(new THREE.CylinderGeometry(0.42,0.42,0.28,18),M.dark);spare.rotation.x=Math.PI/2;spare.position.set(0,1.2,-2.12);
  carBody.add(body,cabin,roof,wsF,wsB,sideL,sideR,bull,snork,spare,...mkMirrors(M.paint,M.dark,M.glass,1.62,0.85));
  carGroup.add(carBody);
  attachCommon({wheels:[[-0.9,1.35,1],[0.9,1.35,1],[-0.9,-1.35,0],[0.9,-1.35,0]],wheelR:0.46,wheelW:0.34,
    head:[[-0.62,0.98,2.02],[0.62,0.98,2.02]],tail:[[-0.68,1.02,-2.02],[0.68,1.02,-2.02]],
    plate:{y:0.64,zF:2.04,zB:-2.28,w:0.66,h:0.19},
    lbadge:[{s:0.28,x:0.55,y:1.5,z:-2.03,face:'back'},{s:0.26,x:0,y:1.02,z:2.08,face:'front'},{s:0.34,x:0,y:2.28,z:-0.1,face:'up'}],
    charm:[0,1.9,0.7]});
  finishVehicle(2.7,4.6);
}
/* ------------------------------- F1 ------------------------------------ */
function buildF1(){
  carGroup=new THREE.Group();carBody=new THREE.Group();
  const M=vehMats();M.paint.metalness=0.5;M.paint.roughness=0.24;
  const tub=new THREE.Mesh(new THREE.BoxGeometry(0.7,0.34,3.4),M.paint);tub.position.set(0,0.42,-0.2);tub.castShadow=true;
  const nose=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.22,1.5,10),M.paint);nose.rotation.x=Math.PI/2;nose.position.set(0,0.4,1.9);
  const podL=new THREE.Mesh(new THREE.BoxGeometry(0.4,0.32,1.6),M.paint);podL.position.set(-0.55,0.4,-0.4);
  const podR=podL.clone();podR.position.x=0.55;
  const cockpit=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.3,0.7),M.dark);cockpit.position.set(0,0.62,-0.1);
  const halo=new THREE.Mesh(new THREE.TorusGeometry(0.27,0.03,6,12,Math.PI),M.dark);halo.rotation.x=Math.PI/2;halo.position.set(0,0.78,0.05);
  const airbox=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.42,0.5),M.paint);airbox.position.set(0,0.82,-0.7);
  const fwing=new THREE.Mesh(new THREE.BoxGeometry(1.95,0.05,0.5),M.dark);fwing.position.set(0,0.2,2.5);
  const fwEndL=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.24,0.5),M.paint);fwEndL.position.set(-0.95,0.3,2.5);
  const fwEndR=fwEndL.clone();fwEndR.position.x=0.95;
  const rwing=new THREE.Mesh(new THREE.BoxGeometry(1.3,0.05,0.55),M.dark);rwing.position.set(0,0.98,-1.95);
  const rwPostL=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.55,0.4),M.paint);rwPostL.position.set(-0.5,0.72,-1.95);
  const rwPostR=rwPostL.clone();rwPostR.position.x=0.5;
  carBody.add(tub,nose,podL,podR,cockpit,halo,airbox,fwing,fwEndL,fwEndR,rwing,rwPostL,rwPostR);
  carGroup.add(carBody);
  attachCommon({wheels:[[-0.88,1.5,1],[0.88,1.5,1],[-0.88,-1.5,0],[0.88,-1.5,0]],wheelR:0.4,wheelW:0.4,
    head:[],tail:[[-0.2,0.42,-1.72],[0.2,0.42,-1.72]],
    plate:{y:0.3,zB:-1.68,w:0.5,h:0.15},
    lbadge:[{s:0.2,x:0,y:0.62,z:-1.7,face:'back'}],
    charm:[0,0.66,0.05]});
  finishVehicle(2.6,5.0);
}

/* ---------------------------- vehicle registry ------------------------- */
// EXACTEMENT 4 categories. Aucun autre type (ni camion, ni moto, ni bus...).
// `paint.col0/col1` = colonne de l'atlas a repeindre, MESUREE sur chaque modele
// (cf. carPaintTexture). `drive` porte les valeurs propres a la categorie.
const VEHICLES=[
  {id:'sedan',name:{en:'Sedan',fr:'Berline',rw:'Imodoka'},plate:'DUTWARE',unlock:0,
   model:'car_sedan',
   nodes:{ignore:[]},
   paint:{col0:432,col1:447,def:0x2E6E8E},
   lights:{head:[[-0.52,0.42,1.24],[0.52,0.42,1.24]],
           tail:[[-0.52,0.45,-1.26],[0.52,0.45,-1.26]],
           turn:[[-0.60,0.42,1.20],[0.60,0.42,1.20],
                 [-0.60,0.45,-1.22],[0.60,0.45,-1.22]]},
   shadow:[1.9,3.2],
   drive:{maxKph:150,accelMs2:6.5,brakeMs2:15,turnRadius:5.4,massKg:1400},
   stats:{maxKph:150,rampKph:80,laneTime:0.16},cam:{dist:6.8,h:2.65},
   bars:{speed:0.55,grip:0.65,accel:0.55}},

  {id:'sport',name:{en:'Sport',fr:'Sport',rw:'Sport'},plate:'DUTWARE',unlock:4,
   model:'car_sport',
   nodes:{ignore:[]},
   paint:{col0:432,col1:447,def:0xC8281E},
   lights:{head:[[-0.46,0.38,1.24],[0.46,0.38,1.24]],
           tail:[[-0.46,0.40,-1.26],[0.46,0.40,-1.26]],
           turn:[[-0.54,0.38,1.20],[0.54,0.38,1.20],
                 [-0.54,0.40,-1.22],[0.54,0.40,-1.22]]},
   shadow:[1.8,3.2],
   drive:{maxKph:260,accelMs2:11,brakeMs2:19,turnRadius:4.6,massKg:1250},
   stats:{maxKph:260,rampKph:125,laneTime:0.13},cam:{dist:6.4,h:2.4},
   bars:{speed:1.0,grip:0.5,accel:1.0}},

  {id:'suv',name:{en:'SUV',fr:'SUV',rw:'SUV'},plate:'DUTWARE',unlock:1,
   model:'car_suv',
   nodes:{ignore:['wheel-back']},        // roue de secours du hayon : ne roule pas
   paint:{col0:240,col1:255,def:0xF2F2F2},
   lights:{head:[[-0.54,0.52,1.32],[0.54,0.52,1.32]],
           tail:[[-0.54,0.58,-1.30],[0.54,0.58,-1.30]],
           turn:[[-0.62,0.52,1.28],[0.62,0.52,1.28],
                 [-0.62,0.58,-1.26],[0.62,0.58,-1.26]]},
   shadow:[2.0,3.4],
   drive:{maxKph:170,accelMs2:5.5,brakeMs2:13,turnRadius:6.2,massKg:1950},
   stats:{maxKph:170,rampKph:66,laneTime:0.19},cam:{dist:7.3,h:3.05},
   bars:{speed:0.65,grip:0.75,accel:0.45}},

  {id:'van',name:{en:'Van',fr:'Van',rw:'Van'},plate:'DUTWARE',unlock:2,
   model:'car_van',
   nodes:{ignore:[]},
   paint:{col0:496,col1:511,def:0xE8E4D8},
   lights:{head:[[-0.54,0.52,1.40],[0.54,0.52,1.40]],
           tail:[[-0.54,0.60,-1.36],[0.54,0.60,-1.36]],
           turn:[[-0.62,0.52,1.36],[0.62,0.52,1.36],
                 [-0.62,0.60,-1.32],[0.62,0.60,-1.32]]},
   shadow:[2.0,3.6],
   drive:{maxKph:130,accelMs2:4.0,brakeMs2:11,turnRadius:7.1,massKg:2600},
   stats:{maxKph:130,rampKph:52,laneTime:0.24},cam:{dist:7.4,h:3.0},
   bars:{speed:0.4,grip:0.85,accel:0.3}},

  // --- competition : debloquees tard, tres nerveuses ---
  {id:'race',name:{en:'Race',fr:'Course',rw:'Isiganwa'},plate:'DUTWARE',unlock:8,
   model:'car_race',
   nodes:{ignore:[]},
   paint:{col0:432,col1:447,def:0xC4262E},
   shadow:[1.7,3.1],
   drive:{maxKph:290,accelMs2:13,brakeMs2:22,turnRadius:4.2,massKg:1050},
   stats:{maxKph:290,rampKph:140,laneTime:0.11},cam:{dist:6.2,h:2.25},
   bars:{speed:1.0,grip:0.4,accel:1.0}},

  {id:'racefut',name:{en:'Concept',fr:'Concept',rw:'Concept'},plate:'DUTWARE',unlock:12,
   model:'car_racefut',
   nodes:{ignore:[]},
   paint:{col0:432,col1:447,def:0x2E6E8E},
   shadow:[1.7,3.2],
   drive:{maxKph:320,accelMs2:15,brakeMs2:24,turnRadius:3.9,massKg:980},
   stats:{maxKph:320,rampKph:155,laneTime:0.10},cam:{dist:6.1,h:2.2},
   bars:{speed:1.0,grip:0.35,accel:1.0}},
];

function vehicleUnlocked(v){return Stats.load().routes>=(v.unlock||0);}
function buildVehicleFromSpec(v){buildKitVehicle(v);}
function applyVehicleStats(v){
  curMaxSpeed=v.stats.maxKph/3.6;
  curRamp=(v.stats.rampKph||78)/3.6;
  curLaneTime=v.stats.laneTime||0.16;
  curCamDist=v.cam?v.cam.dist:CFG.cam.chaseDist;
  curCamH=v.cam?v.cam.h:CFG.cam.chaseH;
}
function disposeVehicle(){
  if(!carGroup)return;
  if(carGroup.parent)carGroup.parent.remove(carGroup);
  carGroup.traverse(o=>{
    if(o.geometry&&!o.geometry.userData.keep)o.geometry.dispose();
    if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{
      if(m.userData&&m.userData.keep)return;
      if(m.map&&m.map!==carEnvTex&&m.map!==_blobTex)m.map.dispose();m.dispose();});
  });
}
function buildVehicle(){
  carConfig.vehicle=clamp(carConfig.vehicle|0,0,VEHICLES.length-1);
  const v=VEHICLES[carConfig.vehicle];
  disposeVehicle();
  carPlateText=v.plate;
  buildKitVehicle(v);
  applyVehicleStats(v);
}

/* ------------------------- world construction -------------------------- */
function disposeGroup(gr){
  gr.traverse(o=>{
    if(o.isSkinnedMesh&&o.skeleton)o.skeleton.dispose();   // texture d'os
    if(o.geometry&&!o.geometry.userData.keep)o.geometry.dispose();
    if(o.material){(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{
      if(m.userData&&m.userData.keep)return;
      if(m.map&&m.map!==_blobTex)m.map.dispose();m.dispose();});}
  });
  scene.remove(gr);
}
function buildWorld(rt){
  if(worldGroup)disposeGroup(worldGroup);
  worldGroup=new THREE.Group();scene.add(worldGroup);
  lodChunks=[];                                                     // les troncons de l'ancien monde sont detruits
  route=rt;track=makeTrack(rt.seed,rt.questions.length);
  // Le paysage decoule du NUMERO de route, pas de la graine : la progression
  // reste entierement celle du jeu, on ne fait qu'habiller chaque etape.
  paysage=paysagePourRoute(rt.n!=null?rt.n:1);
  _biomeOff=((rt.seed*137)%6283)/1000;                  // phase de la respiration interne
  gantryPanels=[];actors=[];
  const rnd=mulberry32(rt.seed*31+7);

  buildRoadRibbons();
  Weather.pickForRoute(rt.seed,track.sEnd);   // le ciel decoule de la graine et des biomes
  buildMarkings(rt);
  buildGantries(rt);
  buildRoadsideSigns(rt);
  buildKeepRightSigns(rt);   // rappel decoratif : le Rwanda roule a droite
  occReset();                                                       // zones occupees -> anti-collision
  reserveStageZones(rt);                                            // 0) reserve jonctions/rond-point/ecole (evite arbres sur la route)
  if(CITY_MODELS.some(k=>MODELS[k]))buildBuildingsGLB(rnd);else buildBuildings(rnd);  // 1) batiments (definissent les zones)
  buildVillages(rnd);                                              // pavillons/fermes selon la region
  if(MODELS.nt_tree_oak||MODELS.nt_palm)buildTreesGLB(rnd);else buildTrees(rnd);  // 2) arbres (evitent batiments/route)
  buildNatureProps(rnd);                                           // vegetation, rochers, cultures
  buildAnimalsGLB(rnd);                                             // 3) animaux (evitent tout, zone nature)
  if(MODELS.nt_grass)buildGrassGLB(rnd);                               // 4) herbe (hors batiments/route)
  buildRoadsideTrees(rt);                                           // eucalyptus, acacias, feuillus
  buildStreetlights();
  buildTerrain(rt);                                                 // collines continues (ex-« boules »)
  buildHillDecor(rt);                                               // bosquets, villages, Kigali au loin
  buildKCC();                                                       // Kigali Convention Center
  buildBirds(rnd);
  buildStages(rt);
  buildFxPools();
  // apres la construction : fusion du decor (mobile), decor lointain,
  // memoire GPU, shaders
  Fusion.fusionner();
  Lointain.preparer();
  libererModelesInutiles();
  prechaufferShaders(scene);
}
/* ============================ LOINTAIN ====================================
   Mesure sur telephone (route 1) : 93 des 154 appels de dessin du monde
   concernaient des objets a plus de 300 m — invisibles a cette distance sur
   un ecran de 6 pouces, et de toute facon noyes dans la brume. S'y ajoutaient
   les arbres et accessoires « instancies » sur toute la route : 94 000
   triangles traites a chaque image, y compris ceux a 2 km derriere.

   Quatre fois par seconde :
   - les petits objets fixes du monde (panneaux, portiques, poteaux, animaux)
     au-dela du rayon du niveau de qualite sont masques ; ils reapparaissent
     en approchant, bien avant d'etre lisibles ;
   - les InstancedMesh de toute la route ne gardent que leurs instances
     proches (la liste complete est conservee a part).
   Les grands objets (route, terrain, Convention Center au loin) ne sont pas
   concernes, ni les usagers mobiles des questions, qui gerent leur propre
   visibilite. Sur ordinateur en Moyenne / Haute, le rayon est infini : rien
   ne change. */
const Lointain={
  objets:[],inst:[],grands:[],t:0,
  _fr:new THREE.Frustum(),_m:new THREE.Matrix4(),
  preparer(){
    this.objets=[];this.inst=[];this.grands=[];
    if(!worldGroup)return;
    // exclus : troncons (deja geres), usagers des questions (gerent leur
    // visibilite), fleches et onde de reponse (deplacees a l'instant ou l'on
    // repond : un quart de seconde de retard se verrait)
    const exclus=new Set([...lodChunks,...actors.map(a=>a.mesh),...chevrons,rippleMesh]);
    const arbres=new Set(treeMeshes);
    const sp=new THREE.Sphere(),bx=new THREE.Box3();
    worldGroup.updateMatrixWorld(true);
    for(const o of worldGroup.children){
      if(exclus.has(o)||o.userData.fusion)continue;
      if(o.isInstancedMesh){
        if(o.count<1)continue;
        const n=o.count;
        this.inst.push({m:o,n,src:o.instanceMatrix.array.slice(0,n*16),
          col:o.instanceColor?o.instanceColor.array.slice(0,n*3):null,sig:-1,
          // arbres qui se balancent : le vent ecrit dans leurs instances par
          // indice d'origine -> liste complete tant que le balancement est actif
          arbre:arbres.has(o),vue:o.userData.vue||0});
        continue;
      }
      bx.setFromObject(o);if(bx.isEmpty())continue;
      bx.getBoundingSphere(sp);
      if(sp.radius>40){                         // route, terrain, reperes lointains
        // sur telephone : boite testee a chaque image contre le champ de la
        // camera. Leur sphere englobante (plus d'un kilometre pour une
        // tuile de terrain) contient presque toujours la camera : sans cela,
        // dix tuiles sur douze etaient dessinees, dont celles de derriere.
        if(MOBILE&&o.isMesh&&!o.isInstancedMesh&&o.visible)this.grands.push({o,b:bx.clone()});
        continue;
      }
      // decalage par rapport a la position de l'objet : un objet deplace en
      // cours de jeu (fleches de bonne reponse, onde d'erreur...) est suivi
      this.objets.push({o,dx:sp.center.x-o.position.x,dz:sp.center.z-o.position.z,r:sp.radius});
    }
    // troncons (dont les tuiles de terrain) : leur portee est fixee par
    // updateChunkLOD a chaque image, juste avant ; le champ de la camera
    // s'y ajoute (« et »), sur telephone
    if(MOBILE)for(const c of lodChunks){
      bx.setFromObject(c);if(bx.isEmpty())continue;
      bx.getBoundingSphere(sp);
      if(sp.radius>40)this.grands.push({o:c,b:bx.clone(),lod:true});
    }
    for(const m of animMixers){
      if(!m._root)continue;
      const o=m._root;
      bx.setFromObject(o);bx.getBoundingSphere(sp);
      this.objets.push({o,dx:sp.center.x-o.position.x,dz:sp.center.z-o.position.z,r:sp.radius});
    }
    this.majour();
  },
  /* Appele juste avant chaque rendu (champ de la camera a jour). */
  cadrer(cam){
    if(!this.grands.length)return;
    cam.updateMatrixWorld();
    this._m.multiplyMatrices(cam.projectionMatrix,this._m.copy(cam.matrixWorld).invert());
    this._fr.setFromProjectionMatrix(this._m);
    for(const e of this.grands){
      const dedans=this._fr.intersectsBox(e.b);
      e.o.visible=e.lod?e.o.visible&&dedans:dedans;
    }
  },
  tick(dt){
    this.t-=dt;if(this.t>0)return;
    this.t=0.25;this.majour();
  },
  majour(){
    if(!camera)return;
    const R=Qualite.p.rayon,cx=camera.position.x,cz=camera.position.z;
    for(const e of this.objets){
      const dx=e.o.position.x+e.dx-cx,dz=e.o.position.z+e.dz-cz,lim=R+e.r;
      e.o.visible=dx*dx+dz*dz<lim*lim;
    }
    // cellules fusionnees : meme regle que les troncons (updateChunkLOD) —
    // portee du troncon d'origine, plafonnee au rayon sauf pour le terrain
    for(const e of Fusion.cellules){
      const v=e.view,vu=Qualite.p.vue;
      const lim=(v>=1000?v*vu:(v?Math.min(v*vu,R):R))+e.r;
      const dx=e.dx-cx,dz=e.dz-cz;
      e.o.visible=dx*dx+dz*dz<lim*lim;
    }
    for(const e of this.inst){
      const m=e.m,src=e.src,dst=m.instanceMatrix.array,col=e.col;
      // instances issues d'un troncon (fusion) : portee de ce troncon
      const Ri=e.arbre&&Qualite.p.balance?1e9:(e.vue?Math.min(e.vue*Qualite.p.vue,R):R),R2=(Ri+20)*(Ri+20);
      let k=0,sig=0;
      for(let i=0;i<e.n;i++){
        const j=i*16,dx=src[j+12]-cx,dz=src[j+14]-cz;
        if(Ri<1e8&&dx*dx+dz*dz>=R2)continue;
        sig=(sig*31+i)|0;k++;
      }
      sig=(sig*31+k)|0;
      if(sig===e.sig)continue;                  // meme ensemble : rien a renvoyer au GPU
      e.sig=sig;k=0;
      for(let i=0;i<e.n;i++){
        const j=i*16,dx=src[j+12]-cx,dz=src[j+14]-cz;
        if(Ri<1e8&&dx*dx+dz*dz>=R2)continue;
        dst.set(src.subarray(j,j+16),k*16);
        if(col)m.instanceColor.array.set(col.subarray(i*3,i*3+3),k*3);
        k++;
      }
      m.count=k;m.visible=k>0;                  // 0 instance : aucun appel de dessin
      m.instanceMatrix.needsUpdate=true;
      if(col)m.instanceColor.needsUpdate=true;
    }
  },
};

/* ======================== FUSION DU DECOR (mobile) ========================
   Sur telephone, le cout restant venait du NOMBRE d'objets : chaque objet
   (ou chaque InstancedMesh, ou chaque troncon) = un appel de dessin, meme
   quand dix d'entre eux partagent exactement le meme materiau. Mesure sur la
   route 1 en conduite : 103 appels pour le seul decor, 53 materiaux.

   Apres la construction du monde, on regroupe le decor FIXE par materiau et
   par cellule de terrain de 250 m : tous les objets d'une cellule qui
   partagent le meme materiau deviennent UN seul maillage (les instances sont
   « cuites » dans la geometrie). Le GPU dessine les memes triangles, en
   beaucoup moins d'appels.

   On ne fusionne QUE des objets qui partagent deja le meme objet materiau :
   un materiau modifie en cours de jeu (lampadaires qui s'allument, panneaux
   de reponse qui s'affichent) continue d'agir sur tout ce qui l'utilise.
   Restent a part : les usagers des questions (ils bougent), les panneaux de
   reponse, les fleches et l'onde de reponse, les animaux, les objets a
   couleur par instance, et tout objet seul dans sa cellule.
   Ordinateur : rien ne change (ombres par troncon, arbres au vent). */
const Fusion={
  CELLULE:250,
  cellules:[],                    // {o,dx,dz,r,view} : visibilite geree par Lointain
  fusionner(){
    this.cellules=[];
    if(!MOBILE||!worldGroup)return;
    const t0=performance.now();
    worldGroup.updateMatrixWorld(true);
    const versMonde=new THREE.Matrix4().copy(worldGroup.matrixWorld).invert();
    // ---- exclusions ----
    const exclus=new Set([...chevrons,rippleMesh]);
    const arbres=new Set(treeMeshes);
    const identite=new THREE.Matrix4();
    actors.forEach(a=>a.mesh&&a.mesh.traverse(o=>exclus.add(o)));
    animMixers.forEach(m=>m._root&&m._root.traverse(o=>exclus.add(o)));   // animaux animes
    gantryPanels.forEach(gp=>gp.panels.forEach(p=>exclus.add(p.mesh)));
    const vueDe=new Map();                          // objet -> portee de son troncon
    lodChunks.forEach(c=>c.traverse(o=>vueDe.set(o,c.userData.view)));
    // portee d'un objet : celle de son troncon, ou celle heritee lors d'une fusion
    const vueObj=o=>vueDe.has(o)?vueDe.get(o):(o.userData.vue||0);
    const sigGeo=g=>{
      // les groupes de faces (BoxGeometry en a six) ne servent qu'a un
      // tableau de materiaux, exclu plus bas : on les ignore
      if(!g||!g.attributes.position)return null;
      if(g.morphAttributes&&Object.keys(g.morphAttributes).length)return null;
      if(g.drawRange.count!==Infinity||g.drawRange.start)return null;
      const k=[];
      for(const n of Object.keys(g.attributes).sort()){
        const a=g.attributes[n];if(a.normalized||a.isInterleavedBufferAttribute)return null;
        k.push(n+a.itemSize);
      }
      return k.join(',');
    };
    const candidats=[];
    worldGroup.traverse(o=>{
      const raison=r=>{if(DEBUG)o.userData.fz=r;};
      if(!o.isMesh||o.isSkinnedMesh)return;
      if(exclus.has(o))return raison('exclu');
      if(!o.visible&&!vueDe.has(o))return raison('cache');   // cache volontairement
      let p=o.parent;while(p&&p!==worldGroup){if(exclus.has(p))return raison('parent exclu');p=p.parent;}
      if(Array.isArray(o.material)||!o.material)return raison('multi-materiau');
      if(!sigGeo(o.geometry))return raison('geometrie');
      raison('candidat');
      candidats.push(o);
    });
    const retires=new Set();
    let avant=0,apres=0;

    /* 1) INSTANCES : un InstancedMesh est deja UN appel, on ne le decoupe
       jamais. Mais le monde en contient souvent plusieurs avec la meme
       geometrie et le meme materiau (un par troncon, par biome ou par passage
       de construction) : ils deviennent un seul InstancedMesh. La portee du
       troncon d'origine est conservee : Lointain cache alors chaque instance
       au-dela de cette portee, comme le troncon le faisait pour le groupe. */
    const parIM=new Map();
    for(const o of candidats){
      if(!o.isInstancedMesh||o.instanceColor)continue;
      const view=vueDe.has(o)?vueDe.get(o):0;
      if(view>=1000)continue;                       // troncons de terrain : gardes tels quels
      const cle=o.geometry.uuid+'|'+o.material.uuid+'|'+view+'|'+o.renderOrder+'|'+o.castShadow+'|'+o.receiveShadow;
      let L=parIM.get(cle);if(!L)parIM.set(cle,L=[]);L.push(o);
    }
    const mi=new THREE.Matrix4(),mr=new THREE.Matrix4();
    const nouveauIM=new Map();                      // ancien InstancedMesh -> {im, base}
    const restants=[];
    for(const L of parIM.values()){
      avant+=L.length;apres++;
      // arbres : le vent ecrit des positions absolues -> seulement si chaque
      // InstancedMesh d'origine est deja dans le repere du monde
      const arbre=L.some(o=>arbres.has(o));
      if(arbre&&L.some(o=>!mr.multiplyMatrices(versMonde,o.matrixWorld).equals(identite))){restants.push(...L);continue;}
      if(L.length<2){restants.push(L[0]);continue;}
      const n=L.reduce((a,o)=>a+o.count,0);
      const im=new THREE.InstancedMesh(L[0].geometry,L[0].material,n);
      im.castShadow=L[0].castShadow;im.receiveShadow=L[0].receiveShadow;im.renderOrder=L[0].renderOrder;
      im.frustumCulled=false;                       // instances eparses : la sphere de la geometrie ne les couvre pas
      im.userData.vue=vueDe.has(L[0])?vueDe.get(L[0]):0;
      let k=0;
      for(const o of L){
        nouveauIM.set(o,{im,base:k});
        mr.multiplyMatrices(versMonde,o.matrixWorld);
        for(let i=0;i<o.count;i++){o.getMatrixAt(i,mi);mi.premultiply(mr);im.setMatrixAt(k++,mi);}
        o.parent&&o.parent.remove(o);retires.add(o);
      }
      im.instanceMatrix.needsUpdate=true;
      worldGroup.add(im);
      if(L.some(o=>arbres.has(o)))arbres.add(im);
      restants.push(im);                            // candidat a la cuisson (1 bis)
    }
    // vent : chaque branche pointe vers le nouvel InstancedMesh, au nouvel indice
    for(const t of treeSway){
      const nv=nouveauIM.get(t.mesh);
      if(nv){t.mesh=nv.im;t.idx+=nv.base;}
    }
    treeMeshes=[...new Set(treeMeshes.map(m=>nouveauIM.has(m)?nouveauIM.get(m).im:m))];

    /* 1 bis) InstancedMesh restants qui partagent un materiau mais pas la
       geometrie (immeubles : une geometrie par modele, 1 a 9 exemplaires
       chacun). Ils ne peuvent pas devenir un seul InstancedMesh : leurs
       exemplaires sont « cuits » dans les cellules de l'etape 2. Seulement
       s'ils sont au moins trois : sinon le decoupage en cellules couterait
       plus d'appels qu'il n'en economise.
       Arbres : cuits seulement si le vent est coupe (Bas / Moyen, le reglage
       par defaut sur telephone). En Eleve, ils gardent leurs instances pour
       se balancer. Passer en Eleve en pleine route laisse les arbres cuits
       immobiles jusqu'a la route suivante. */
    const parMat=new Map(),cuits=[];
    for(const o of restants){
      if(o.count<1||(arbres.has(o)&&Qualite.p.balance))continue;
      const view=vueObj(o);
      const cle=o.material.uuid+'|'+sigGeo(o.geometry)+'|'+view+'|'+o.renderOrder;
      let L=parMat.get(cle);if(!L)parMat.set(cle,L=[]);L.push(o);
    }
    for(const L of parMat.values())if(L.length>=3)cuits.push(...L);

    /* 2) MAILLAGES SIMPLES : regroupes par materiau et par cellule de 250 m. */
    const groupes=new Map(),sp=new THREE.Sphere(),C=this.CELLULE;
    const ranger=(o,m,exemplaire)=>{               // m : matrice dans le repere du monde
      const g=o.geometry;
      if(!g.boundingSphere)g.computeBoundingSphere();
      sp.copy(g.boundingSphere).applyMatrix4(m);
      if(!exemplaire&&sp.radius>60)return;          // route, grands rubans : deja un seul appel
      const view=vueObj(o);
      const cle=o.material.uuid+'|'+sigGeo(g)+'|'+view+'|'+o.renderOrder+'|'+
        Math.floor(sp.center.x/C)+','+Math.floor(sp.center.z/C);
      let G=groupes.get(cle);
      if(!G){G={mat:o.material,view,ordre:o.renderOrder,ombre:false,recoit:false,items:[]};groupes.set(cle,G);}
      G.items.push({o,g,m:m.clone(),exemplaire});
      G.ombre=G.ombre||o.castShadow;G.recoit=G.recoit||o.receiveShadow;
    };
    for(const o of candidats){
      if(o.isInstancedMesh)continue;
      ranger(o,mi.multiplyMatrices(versMonde,o.matrixWorld),false);
    }
    for(const o of cuits){
      mr.multiplyMatrices(versMonde,o.matrixWorld);
      for(let i=0;i<o.count;i++){o.getMatrixAt(i,mi);mi.premultiply(mr);ranger(o,mi,true);}
      o.parent&&o.parent.remove(o);retires.add(o);
    }
    for(const G of groupes.values()){
      avant+=G.items.length;apres++;
      if(G.items.length<2){
        // exemplaire cuit seul dans sa cellule : son InstancedMesh est retire,
        // il redevient un maillage simple a sa place
        const it=G.items[0];
        if(it.exemplaire){
          const m=new THREE.Mesh(it.g,G.mat);
          m.matrixAutoUpdate=false;m.matrix.copy(it.m);
          it.m.decompose(m.position,m.quaternion,m.scale);
          m.castShadow=G.ombre;m.receiveShadow=G.recoit;m.renderOrder=G.ordre;
          worldGroup.add(m);
        }
        continue;
      }
      const geo=this.geometrie(G.items);
      const m=new THREE.Mesh(geo,G.mat);
      m.castShadow=G.ombre;m.receiveShadow=G.recoit;m.renderOrder=G.ordre;
      geo.computeBoundingSphere();
      const bs=geo.boundingSphere;
      m.userData.fusion=true;
      worldGroup.add(m);
      this.cellules.push({o:m,dx:bs.center.x,dz:bs.center.z,r:bs.radius,view:G.view});
      for(const it of G.items){if(!it.exemplaire){it.o.parent&&it.o.parent.remove(it.o);retires.add(it.o);}}
    }
    // listes du jeu : plus de reference aux objets retires
    lodChunks=lodChunks.filter(c=>!retires.has(c));
    treeMeshes=treeMeshes.filter(m=>!retires.has(m));
    treeSway=treeSway.filter(t=>!retires.has(t.mesh));
    // geometries qui ne servent plus a personne : liberees
    const utilisees=new Set();
    worldGroup.traverse(o=>{if(o.geometry)utilisees.add(o.geometry);});
    for(const o of retires){
      const g=o.geometry;
      if(g&&!g.userData.keep&&!utilisees.has(g)){g.dispose();utilisees.add(g);}
    }
    this.stats={avant,apres,ms:Math.round(performance.now()-t0)};
  },
  /* Assemble les geometries (positions et normales passees dans le repere
     du monde ; uv, couleurs... recopiees telles quelles). */
  geometrie(items){
    const g0=items[0].g,noms=Object.keys(g0.attributes);
    let nv=0,ni=0;
    for(const it of items){const c=it.g.attributes.position.count;nv+=c;ni+=it.g.index?it.g.index.count:c;}
    const out=new THREE.BufferGeometry();
    const tampons={};
    for(const n of noms)tampons[n]=new Float32Array(nv*g0.attributes[n].itemSize);
    const idx=nv>65535?new Uint32Array(ni):new Uint16Array(ni);
    const v=new THREE.Vector3(),nm=new THREE.Matrix3();
    let ov=0,oi=0;
    for(const it of items){
      const g=it.g,cnt=g.attributes.position.count;
      nm.getNormalMatrix(it.m);
      for(const n of noms){
        const a=g.attributes[n],k=a.itemSize,t=tampons[n];
        for(let i=0;i<cnt;i++){
          const j=(ov+i)*k;
          if(n==='position'){v.set(a.getX(i),a.getY(i),a.getZ(i)).applyMatrix4(it.m);t[j]=v.x;t[j+1]=v.y;t[j+2]=v.z;}
          else if(n==='normal'){v.set(a.getX(i),a.getY(i),a.getZ(i)).applyMatrix3(nm).normalize();t[j]=v.x;t[j+1]=v.y;t[j+2]=v.z;}
          else{t[j]=a.getX(i);if(k>1)t[j+1]=a.getY(i);if(k>2)t[j+2]=a.getZ(i);if(k>3)t[j+3]=a.getW(i);}
        }
      }
      if(g.index){const ix=g.index;for(let i=0;i<ix.count;i++)idx[oi+i]=ix.getX(i)+ov;oi+=ix.count;}
      else{for(let i=0;i<cnt;i++)idx[oi+i]=ov+i;oi+=cnt;}
      ov+=cnt;
    }
    for(const n of noms)out.setAttribute(n,new THREE.BufferAttribute(tampons[n],g0.attributes[n].itemSize));
    out.setIndex(new THREE.BufferAttribute(idx,1));
    return out;
  },
};

/* Prechauffage des shaders : sans lui, chaque materiau nouveau est compile
   la premiere fois qu'il entre dans le champ — en pleine conduite, d'ou un
   a-coup de 50 a 300 ms sur telephone. On compile tout pendant la
   construction du monde (ecran de chargement ou transition) ; compile()
   parcourt aussi les objets masques (troncons lointains, animaux...). */
function prechaufferShaders(sc){
  if(!renderer||!camera||!sc)return;
  try{renderer.compile(sc,camera);}catch(e){}
}

/* Memoire GPU : les modeles .glb sont gardes en memoire (ils sont dans le
   fichier unique du jeu), mais leurs tampons sur la carte graphique ne
   servent qu'au biome en cours. Apres un changement de route, on libere sur
   le GPU les geometries et textures de modeles qui ne sont plus dessinees ;
   si une route suivante en a besoin, elles sont simplement renvoyees. */
function libererModelesInutiles(){
  if(!renderer)return;
  const vus=new Set();
  const noter=o=>{
    if(o.geometry)vus.add(o.geometry);
    if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{
      for(const k in m){const v=m[k];if(v&&v.isTexture)vus.add(v);}});
  };
  scene.traverse(noter);
  if(garageScene)garageScene.traverse(noter);
  for(const k in MODELS){
    MODELS[k].scene.traverse(o=>{
      if(o.geometry&&!vus.has(o.geometry))o.geometry.dispose();
      if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{
        for(const p in m){const v=m[p];if(v&&v.isTexture&&!vus.has(v))v.dispose();}});
    });
  }
}

function buildStreetlights(){
  // slim lamp posts with warm emissive heads, alternating sides
  // Le pas est calcule UNE fois et sert a la fois a dimensionner les tampons
  // d'instances et a parcourir la route. Les deux etaient desynchronises :
  // l'allocation valait ceil(sEnd/58) alors que la boucle avance de
  // 58/PERF.decor, soit 1,4x plus souvent sur ordinateur. count depassait donc
  // l'allocation (70 contre 51 mesure), WebGL lisait hors des bornes et
  // signalait « Vertex buffer is not big enough » a chaque image.
  const pas=58/PERF.decor;
  const s0=60, s1=track.sEnd-20;
  const n=Math.max(0,Math.ceil((s1-s0)/pas))+1;   // +1 : la borne s0 compte aussi
  const poleGeo=new THREE.CylinderGeometry(0.09,0.11,5.4,6);
  const armGeo=new THREE.BoxGeometry(0.09,0.09,1.5);
  const headGeo=new THREE.BoxGeometry(0.5,0.22,0.34);
  const poleMat=new THREE.MeshStandardMaterial({color:0x59606A,roughness:0.7,metalness:0.3});
  const headMat=new THREE.MeshStandardMaterial({color:0x3A3E44,roughness:0.6});
  const lampMat=new THREE.MeshStandardMaterial({color:0xFFE7B0,emissive:0xFFD98A,emissiveIntensity:1.1,roughness:0.4});
  const poles=new THREE.InstancedMesh(poleGeo,poleMat,n);
  const arms=new THREE.InstancedMesh(armGeo,headMat,n);
  const heads=new THREE.InstancedMesh(headGeo,headMat,n);
  const lamps=new THREE.InstancedMesh(new THREE.BoxGeometry(0.44,0.06,0.28),lampMat,n);
  poles.castShadow=true;
  let k=0;
  for(let s=s0;s<s1;s+=pas){
    const side=(k%2)?1:-1;
    const hw=halfWidthAt(track,route,s);
    const r=track.right(s,tmpV2).clone();
    const base=track.point(s,side*(hw+1.0),tmpV).clone();
    const yaw=Math.atan2(r.x,r.z);
    tmpM.compose(tmpV2.set(base.x,base.y+2.7,base.z),tmpQ.setFromEuler(new THREE.Euler(0,yaw,0)),tmpV3.set(1,1,1));
    poles.setMatrixAt(k,tmpM);
    const armPos=base.clone().addScaledVector(r,-side*0.75);
    tmpM.compose(tmpV2.set(armPos.x,armPos.y+5.2,armPos.z),tmpQ,tmpV3.set(1,1,1));
    arms.setMatrixAt(k,tmpM);
    const headPos=base.clone().addScaledVector(r,-side*1.5);
    tmpM.compose(tmpV2.set(headPos.x,headPos.y+5.15,headPos.z),tmpQ,tmpV3.set(1,1,1));
    heads.setMatrixAt(k,tmpM);
    tmpM.compose(tmpV2.set(headPos.x,headPos.y+5.0,headPos.z),tmpQ,tmpV3.set(1,1,1));
    lamps.setMatrixAt(k,tmpM);
    k++;
  }
  poles.count=arms.count=heads.count=lamps.count=k;
  poles.instanceMatrix.needsUpdate=arms.instanceMatrix.needsUpdate=true;
  heads.instanceMatrix.needsUpdate=lamps.instanceMatrix.needsUpdate=true;
  worldGroup.add(poles,arms,heads,lamps);
  streetLamps=[lampMat];syncLamps();                        // s'allument a la tombee du jour
}
function buildBirds(rnd){
  // Fuite corrigee (mesuree : +2 geometries a chaque route) : les oiseaux de
  // la route precedente etaient retires de la scene sans liberer leur forme
  // ni leur materiau, partages par tout le vol.
  if(birds.length){birds[0].geometry.dispose();birds[0].material.dispose();}
  for(const b of birds)scene.remove(b);   // clear previous route's birds (they live on scene, not worldGroup)
  birds=[];
  const shape=new THREE.Shape();
  shape.moveTo(-1,0);shape.quadraticCurveTo(-0.35,0.32,0,0);shape.quadraticCurveTo(0.35,0.32,1,0);
  shape.quadraticCurveTo(0.35,0.12,0,0.06);shape.quadraticCurveTo(-0.35,0.12,-1,0);
  const geo=new THREE.ShapeGeometry(shape);
  const mat=new THREE.MeshBasicMaterial({color:0x3A3A42,side:THREE.DoubleSide,fog:true,transparent:true,opacity:0.55});
  for(let i=0;i<(MOBILE?3:7);i++){                         // mobile : 1 appel de dessin par oiseau
    const b=new THREE.Mesh(geo,mat);
    b.scale.setScalar(1.4+rnd()*1.2);
    b.rotation.x=-Math.PI/2.2;
    b.position.set((rnd()-0.5)*500,60+rnd()*55,200+rnd()*1400);
    b.userData={vx:(6+rnd()*10)*(rnd()<0.5?-1:1),vz:(rnd()-0.5)*6,flap:5+rnd()*4,ph:rnd()*6.28};
    birds.push(b);scene.add(b);
  }
}
function ribbonGeometry(s0,s1,step,latFn){
  // latFn(s) => [latLeft, latRight, yOff]
  const pos=[],uv=[],idx=[];
  let n=0;
  for(let s=s0;s<=s1;s+=step){
    const t=track.tangent(s,tmpV);const r=track.right(s,tmpV2);
    const [ll,lr,yo]=latFn(s);
    const cx=track.X(s),cy=track.Y(s);
    pos.push(cx+r.x*ll,cy+yo,s+r.z*ll, cx+r.x*lr,cy+yo,s+r.z*lr);
    uv.push(0,s*0.1,1,s*0.1);
    if(n>0){const b=n*2;idx.push(b-2,b-1,b,b-1,b+1,b);}
    n++;
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();
  return g;
}
function buildRoadRibbons(){
  const sE=track.sEnd+80;
  const asphTex=noiseTexture('#3B3B42',5,128,10,0.024,5);
  const asphalt=new THREE.Mesh(
    ribbonGeometry(-40,sE,3,s=>{const hw=halfWidthAt(track,route,s);return[-hw,hw,0];}),
    new THREE.MeshStandardMaterial({color:0xffffff,map:asphTex,roughness:0.94}));
  roadMat=asphalt.material;                      // la pluie assombrit et lustre l'asphalte
  asphalt.receiveShadow=true;
  const latTex=noiseTexture('#9A5A40',8,128,12,0.035,6);
  const latL=new THREE.Mesh(
    ribbonGeometry(-40,sE,6,s=>{const hw=halfWidthAt(track,route,s);return[-hw-1.7,-hw+0.05,-0.02];}),
    new THREE.MeshStandardMaterial({color:0xffffff,map:latTex,roughness:1}));
  const latR=new THREE.Mesh(
    ribbonGeometry(-40,sE,6,s=>{const hw=halfWidthAt(track,route,s);return[hw-0.05,hw+1.7,-0.02];}),
    latL.material);
  // curbs — crisp separation between asphalt and shoulder
  const curbMat=new THREE.MeshStandardMaterial({color:0x63636A,roughness:0.85});
  const curbL=new THREE.Mesh(
    ribbonGeometry(-40,sE,6,s=>{const hw=halfWidthAt(track,route,s);return[-hw-0.26,-hw+0.02,0.055];}),curbMat);
  const curbR=new THREE.Mesh(
    ribbonGeometry(-40,sE,6,s=>{const hw=halfWidthAt(track,route,s);return[hw-0.02,hw+0.26,0.055];}),curbMat);
  curbL.receiveShadow=curbR.receiveShadow=true;
  // delineator posts — rhythm and speed reading along the edges
  const postN=2*Math.ceil(track.sEnd/34);
  const posts=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05,0.065,0.85,6),
    new THREE.MeshStandardMaterial({color:0xF4F2EA,roughness:0.7}),postN);
  const caps=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.056,0.056,0.18,6),
    new THREE.MeshStandardMaterial({color:0xC8281E,roughness:0.7}),postN);
  posts.castShadow=true;
  let pn=0;
  for(let s=30;s<track.sEnd-10;s+=34){
    for(const side of[-1,1]){
      const hw=halfWidthAt(track,route,s);
      const p=track.point(s,side*(hw+1.15),tmpV).clone();
      tmpM.compose(tmpV2.set(p.x,p.y+0.42,p.z),tmpQ.set(0,0,0,1),tmpV3.set(1,1,1));
      posts.setMatrixAt(pn,tmpM);
      tmpM.compose(tmpV2.set(p.x,p.y+0.93,p.z),tmpQ,tmpV3.set(1,1,1));
      caps.setMatrixAt(pn,tmpM);
      pn++;
    }
  }
  tmpM.makeScale(0,0,0);
  for(let i=pn;i<postN;i++){posts.setMatrixAt(i,tmpM);caps.setMatrixAt(i,tmpM);}
  posts.instanceMatrix.needsUpdate=caps.instanceMatrix.needsUpdate=true;
  // L'herbe portait une couleur unique pour tout le jeu. C'est elle qu'on voit
  // le plus : elle borde la route sur toute sa longueur, donc c'est le levier
  // le plus efficace pour donner son caractere a un paysage.
  const grassTex=noiseTexture(paysage.herbe,7,128,16,0.035,7);
  const grassMat=new THREE.MeshStandardMaterial({color:0xffffff,map:grassTex,roughness:1});
  const grassL=new THREE.Mesh(
    ribbonGeometry(-40,sE,8,s=>{const hw=halfWidthAt(track,route,s);return[-hw-36,-hw-1.6,-0.35];}),grassMat);
  const grassR=new THREE.Mesh(
    ribbonGeometry(-40,sE,8,s=>{const hw=halfWidthAt(track,route,s);return[hw+1.6,hw+36,-0.35];}),grassMat);
  grassL.receiveShadow=grassR.receiveShadow=true;
  worldGroup.add(asphalt,latL,latR,grassL,grassR,curbL,curbR,posts,caps);
}
function buildMarkings(rt){
  const dashPos=[],dashIdx=[];let dn=0;
  const solidPos=[],solidIdx=[];let sn=0;
  function quadAt(s,lat,len,wid,arrPos,arrIdx,nref){
    const r=track.right(s,tmpV2);
    const t=track.tangent(s,tmpV);
    const cx=track.X(s),cy=track.Y(s)+0.02;
    const hx=t.x*len/2,hz=t.z*len/2;
    const wx=r.x*wid/2,wz=r.z*wid/2;
    const px=cx+r.x*lat,pz=s+r.z*lat;
    arrPos.push(px-hx-wx,cy,pz-hz-wz, px-hx+wx,cy,pz-hz+wz, px+hx-wx,cy,pz+hz-wz, px+hx+wx,cy,pz+hz+wz);
    const b=nref.n*4;arrIdx.push(b,b+1,b+2,b+1,b+3,b+2);nref.n++;
  }
  const dRef={n:0},sRef={n:0};
  // cyclist zone (solid center line) for scripted route
  let solidZone=null;
  rt.questions.forEach((q,i)=>{if(q.stage==='cyclist')solidZone=[track.gantryS[i]-170,track.gantryS[i]+10];});
  for(let s=0;s<track.sEnd;s+=8){
    const L=laneCountAt(track,rt,s);
    for(let k=0;k<L-1;k++){
      const lat=laneOffset(k,L)+CFG.laneWidth/2;
      if(solidZone&&s>solidZone[0]&&s<solidZone[1]&&Math.abs(lat)<0.4)continue;
      quadAt(s,lat,3,0.13,dashPos,dashIdx,dRef);
    }
    const hw=halfWidthAt(track,rt,s);
    quadAt(s,-hw+0.35,8.2,0.14,solidPos,solidIdx,sRef);
    quadAt(s,hw-0.35,8.2,0.14,solidPos,solidIdx,sRef);
  }
  if(solidZone)for(let s=solidZone[0];s<solidZone[1];s+=4)quadAt(s,0,4.2,0.15,solidPos,solidIdx,sRef);
  // rehearsal taper on route 1: right lane hatches out
  if(routeIndex===1&&rt===route){
    for(let s=240;s<330;s+=7){
      const k=(s-240)/90;
      quadAt(s,lerp(CFG.laneWidth,0.2,k),3.4,0.16,solidPos,solidIdx,sRef);
    }
  }
  function meshOf(pos,idx,color){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setIndex(idx);g.computeVertexNormals();
    return new THREE.Mesh(g,new THREE.MeshBasicMaterial({color}));
  }
  worldGroup.add(meshOf(dashPos,dashIdx,COL.marking),meshOf(solidPos,solidIdx,COL.marking));
  // zebra crossings
  route.questions.forEach((q,i)=>{
    if(q.stage!=='zebra'&&q.stage!=='school')return;
    const s0=track.gantryS[i]+26;
    const zPos=[],zIdx=[];const zRef={n:0};
    const hw=halfWidthAt(track,route,s0);
    for(let x=-hw+0.7;x<hw-0.4;x+=1.15)quadAt(s0,x+0.28,3.4,0.62,zPos,zIdx,zRef);
    worldGroup.add(meshOf(zPos,zIdx,0xffffff));
  });
}
function makePanelTexture(){
  const c=document.createElement('canvas');c.width=512;c.height=256;
  return c;
}
function drawPanel(c,letter,text,state){
  const g=c.getContext('2d');
  g.clearRect(0,0,512,256);
  const bg=state==='correct'?'#3A7D44':state==='wrong'?'#C8281E':'#FAF7EF';
  const fg=state?'#FFFFFF':'#22303A';
  g.fillStyle=bg;
  g.beginPath();
  const r=26;g.moveTo(r,4);g.lineTo(512-r,4);g.quadraticCurveTo(508,4,508,4+r);
  g.lineTo(508,252-r);g.quadraticCurveTo(508,252,512-r,252);g.lineTo(r,252);
  g.quadraticCurveTo(4,252,4,252-r);g.lineTo(4,4+r);g.quadraticCurveTo(4,4,r,4);
  g.closePath();g.fill();
  g.lineWidth=10;g.strokeStyle=state?'#FFFFFF':'#3A7D44';g.stroke();
  g.fillStyle=state?'rgba(255,255,255,.25)':'#3A7D44';
  g.beginPath();g.arc(46,46,30,0,7);g.fill();
  g.fillStyle=state?'#fff':'#FAF7EF';g.font='bold 38px Arial';g.textAlign='center';g.textBaseline='middle';
  g.fillText(letter,46,48);
  // wrapped text
  g.fillStyle=fg;
  let size=44;g.textAlign='center';
  const maxW=440;
  const words=(text||'').split(' ');
  let lines;
  do{
    g.font='bold '+size+'px Arial';
    lines=[];let cur='';
    for(const w of words){
      const t2=cur?cur+' '+w:w;
      if(g.measureText(t2).width>maxW&&cur){lines.push(cur);cur=w;}else cur=t2;
    }
    lines.push(cur);
    size-=3;
  }while((lines.length*(size+14)>190||lines.some(l=>g.measureText(l).width>maxW))&&size>17);
  const lh=size+16;
  const y0=138-(lines.length-1)*lh/2;
  lines.forEach((l,i)=>g.fillText(l,276,y0+i*lh));
}
function buildGantries(rt){
  const postMat=new THREE.MeshStandardMaterial({color:0x3C444C,roughness:0.6,metalness:0.4});
  rt.questions.forEach((q,i)=>{
    const gS=track.gantryS[i];
    const grp=new THREE.Group();
    const hw=q.lanes*CFG.laneWidth/2+CFG.shoulder;
    const r=track.right(gS,tmpV2).clone();
    const base=track.point(gS,0,tmpV).clone();
    const postGeo=new THREE.BoxGeometry(0.4,6.0,0.4);
    const p1=new THREE.Mesh(postGeo,postMat);p1.castShadow=true;
    p1.position.copy(base).addScaledVector(r,-(hw+0.7));p1.position.y+=3.0;
    const p2=p1.clone();p2.position.copy(base).addScaledVector(r,hw+0.7);p2.position.y+=3.0;
    const bar=new THREE.Mesh(new THREE.BoxGeometry((hw+0.7)*2+0.4,0.45,0.5),postMat);
    bar.castShadow=true;
    bar.position.copy(base);bar.position.y+=5.85;
    const t=track.tangent(gS,tmpV3);
    const yaw=Math.atan2(t.x,t.z);
    bar.rotation.y=-yaw+0;bar.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0),r);
    grp.add(p1,p2,bar);
    const panels=[];
    for(let l=0;l<q.lanes;l++){
      const canvas=makePanelTexture();
      drawPanel(canvas,String.fromCharCode(65+l),q.opts[l][LANG],null);
      const tex=new THREE.CanvasTexture(canvas);tex.encoding=THREE.sRGBEncoding;tex.anisotropy=renderer?renderer.capabilities.getMaxAnisotropy():8;
      const m=new THREE.Mesh(new THREE.PlaneGeometry(3.05,1.55),
        new THREE.MeshBasicMaterial({map:tex,transparent:true,opacity:0}));
      m.position.copy(base).addScaledVector(r,laneOffset(l,q.lanes));
      m.position.y+=4.55;
      m.rotation.y=Math.atan2(-t.x,-t.z);
      panels.push({mesh:m,canvas,tex,letter:String.fromCharCode(65+l)});
      grp.add(m);
      const rod=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.6,0.08),postMat);
      rod.position.copy(m.position);rod.position.y+=1.05;
      grp.add(rod);
    }
    gantryPanels.push({panels,q,gS,shown:false,locked:false});
    worldGroup.add(grp);
  });
}
function buildRoadsideSigns(rt){
  rt.questions.forEach((q,i)=>{
    if(!q.sign)return;
    const sList=q.sign==='zebra'?[track.gantryS[i]-60]:[track.gantryS[i]-70,track.gantryS[i]-160];
    sList.slice(0,q.sign==='stop'?1:2).forEach((sPos,k)=>{
      if(k===1&&['noentry','stop','sideroad'].includes(q.sign))return;
      addSign(q.sign,sPos,halfWidthAt(track,rt,sPos)+1.15);
    });
    if(q.sign==='stop')addSign('stop',track.gantryS[i]+16,halfWidthAt(track,rt,track.gantryS[i]+16)+1.1);
  });
}
// Un rappel au depart, puis un tous les ~1150 m : assez pour que la regle
// soit lisible sur n'importe quel parcours, assez rare pour rester discrete.
// On s'ecarte des portiques pour ne jamais se confondre avec une question.
function buildKeepRightSigns(rt){
  const tex=new THREE.CanvasTexture(keepRightCanvas());
  tex.encoding=THREE.sRGBEncoding;tex.anisotropy=renderer?renderer.capabilities.getMaxAnisotropy():8;
  const mat=new THREE.MeshBasicMaterial({map:tex,transparent:true,side:THREE.DoubleSide});
  const postMat=new THREE.MeshStandardMaterial({color:0x8A8F94,roughness:0.5,metalness:0.5});
  const postGeo=new THREE.CylinderGeometry(0.055,0.055,2.6,8);
  const headGeo=new THREE.PlaneGeometry(2.0,1.0);
  for(let s=34;s<track.sEnd-60;s+=1150){
    if(track.gantryS.some(g=>Math.abs(g-s)<90))continue;
    const p=track.point(s,halfWidthAt(track,rt,s)+1.7,tmpV).clone();
    const post=new THREE.Mesh(postGeo,postMat);
    post.position.copy(p);post.position.y+=1.3;post.castShadow=true;
    const head=new THREE.Mesh(headGeo,mat);
    head.position.copy(p);head.position.y+=2.85;
    const t=track.tangent(s,tmpV3);
    head.rotation.y=Math.atan2(-t.x,-t.z);
    worldGroup.add(post,head);
  }
}
function addSign(key,s,lat){
  const post=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,2.4,8),
    new THREE.MeshStandardMaterial({color:0x8A8F94,roughness:0.5,metalness:0.5}));
  const p=track.point(s,lat,tmpV).clone();
  post.position.copy(p);post.position.y+=1.2;post.castShadow=true;
  // Anisotropie au maximum de la carte : un panneau vu de loin et de biais est
  // le cas le plus defavorable pour un filtrage lineaire. Elle n'etait pas
  // reglee ici (donc 1), alors que les portiques l'avaient a 4.
  const tex=new THREE.CanvasTexture(signCanvas(key));tex.encoding=THREE.sRGBEncoding;
  tex.anisotropy=renderer?renderer.capabilities.getMaxAnisotropy():8;
  const head=new THREE.Mesh(new THREE.PlaneGeometry(0.85,0.85),
    new THREE.MeshBasicMaterial({map:tex,transparent:true,side:THREE.DoubleSide}));
  head.position.copy(p);head.position.y+=2.5;
  const t=track.tangent(s,tmpV3);
  head.rotation.y=Math.atan2(-t.x,-t.z);
  worldGroup.add(post,head);
}
/* ---------------- decor issu des .glb (arbres, herbe, vache) ------------ */
// Recupere les couples geometrie/materiau d'un noeud (un mesh multi-materiaux
// donne plusieurs primitives : il faut une InstancedMesh par primitive).
function meshPartsOf(node){
  const parts=[];
  node.traverse(o=>{if(o.isMesh)parts.push({geo:o.geometry,mat:o.material});});
  return parts;
}
// Quelques arbres GLB "hero" en accent — les modeles Quaternius sont tres
// denses (~12k tris/arbre), on en pose donc peu ; la densite du bord de route
// vient des arbres primitifs quasi gratuits (buildTrees). On AJOUTE au sway.
/* ============ placement procedural : grounding + anti-collision ========= */
// Le sol est analytique : les rubans d'herbe suivent Y(s)-0.35 lateralement.
// groundY() donne donc la hauteur exacte du sol sans raycast (plus fiable ici).
function groundY(s){return track.Y(s)-0.35;}
let occupancy=[];                          // empreintes {x,z,r} (batiments, arbres, animaux)
function occReset(){occupancy=[];}
function occAdd(x,z,r){occupancy.push({x,z,r});}
function occFree(x,z,r,pad){pad=pad||0;
  for(let i=0;i<occupancy.length;i++){const o=occupancy[i];
    const dx=x-o.x,dz=z-o.z,rr=o.r+r+pad;if(dx*dx+dz*dz<rr*rr)return false;}
  return true;}
// urbanisation le long de la route : 0 = campagne/nature, 1 = ville dense.
/* ------------------------------- BIOMES ---------------------------------
   UNE ROUTE = UN PAYSAGE. Auparavant chaque parcours traversait les cinq
   regions a la suite : on quittait Kigali pour la savane puis les collines en
   trois kilometres, et aucune route n'avait d'identite propre. Desormais
   chaque route recoit un biome dominant, et c'est lui qu'on reconnait en
   arrivant.

   Le biome n'est jamais pur pour autant : une seconde region, choisie pour
   rester credible a cote de la premiere, revient et s'efface lentement le long
   du parcours. C'est elle qui evite l'uniformite — une campagne sans le
   moindre hameau, ou une ville sans le moindre arbre, se lit comme une erreur.

   Les poids renvoyes par biomeAt() gardent exactement la meme forme qu'avant :
   tous les constructeurs de decor continuent de les lire sans rien changer. */
const BIOMES=['city','suburb','country','hills','savanna','forest'];

/* Les cinq paysages du jeu. `dom` et `sec` sont des POIDS de region, pas des
   modeles : c'est ainsi que les constructeurs existants savent quoi poser.
     herbe     couleur du ruban d'herbe le long de la route
     arbres    nombre d'arbres poses le long de la route
     especes   ponderation par essence : palm / round / pine
     relief    amplitude du terrain : 0,58 en ville, 1,95 en montagne
     humide    0 = sec (savane) .. 1 = humide (foret) ; pilote la pluie      */
const PAYSAGES=[
  {id:'countryside', nom:'Campagne',  dom:'country', sec:'suburb',  secW:0.30,
   herbe:'#5E9449', feuillage:[1.00,1.00,0.98], relief:1.00, arbres:112, especes:{palm:0.5,round:1.0,pine:0.35}, humide:0.55},
  {id:'savanna',     nom:'Savane',    dom:'savanna', sec:'country', secW:0.14,
   herbe:'#B5A152', feuillage:[1.14,1.02,0.78], relief:0.72, arbres:62,  especes:{palm:1.0,round:0.5,pine:0.05}, humide:0.15},
  {id:'forest',      nom:'Foret',     dom:'forest',  sec:'hills',   secW:0.20,
   herbe:'#3C6B33', feuillage:[0.70,0.92,0.68], relief:1.05, arbres:240, especes:{palm:0.9,round:1.0,pine:0.8},  humide:1.0},
  {id:'mountains',   nom:'Montagnes', dom:'hills',   sec:'forest',  secW:0.24,
   herbe:'#4E8450', feuillage:[0.86,0.96,0.90], relief:1.95, arbres:96,  especes:{palm:0.2,round:0.7,pine:1.0},  humide:0.85},
  {id:'city',        nom:'Ville',     dom:'city',    sec:'suburb',  secW:0.34,
   herbe:'#6FA355', feuillage:[0.96,1.00,0.94], relief:0.58, arbres:58,  especes:{palm:1.0,round:0.6,pine:0.15}, humide:0.75},
];
/* Teinte du relief, DEDUITE de la couleur d'herbe du paysage.

   Les collines et le talus du bord de route se lisaient comme deux decors
   differents : le talus vert vif, les collines gris-bleu pale, avec une
   frontiere nette qui ressemblait a un rectangle pose sur le paysage. En
   derivant la teinte du relief de la meme couleur que l'herbe, les deux
   appartiennent enfin au meme pays.

   Le rapport est pris par rapport a la campagne, dont le rendu etait deja
   regle : elle vaut donc exactement 1 et ne bouge pas.                       */
const SOL_REF=[0x5E/255,0x94/255,0x49/255];
function teinteSol(p){
  if(p._teinte)return p._teinte;
  const c=new THREE.Color(p.herbe);
  const r=[c.r/SOL_REF[0],c.g/SOL_REF[1],c.b/SOL_REF[2]];
  // Plafonne : un rapport brut ferait virer la savane au rouge pur.
  p._teinte=r.map(v=>clamp(v,0.55,1.45));
  return p._teinte;
}
let paysage=PAYSAGES[0];           // paysage de la route en cours
let _biomeOff=0;                   // phase de la variation interne

/** Paysage d'une route. Les cinq se suivent, puis se repetent avec une
    variation de phase : la 6e route est une campagne, mais pas LA meme. */
function paysagePourRoute(n){
  return PAYSAGES[(((n|0)-1)%PAYSAGES.length+PAYSAGES.length)%PAYSAGES.length];
}

function biomeAt(s){
  const w={city:0,suburb:0,country:0,hills:0,savanna:0,forest:0};
  const p=paysage;
  // Respiration lente : deux sinus de periodes premieres entre elles, pour que
  // le motif ne se repete pas visiblement sur la longueur d'une route.
  const v=0.5+0.5*Math.sin(s*0.0017+_biomeOff)*0.7+0.15*Math.sin(s*0.0043+_biomeOff*1.7);
  const sec=p.secW*clamp(v,0,1);
  w[p.dom]+=1-sec;
  w[p.sec]+=sec;
  return w;
}
/** Poids d'un biome donne a l'abscisse s (0..1). */
function bw(s,name){return biomeAt(s)[name]||0;}
/** Densite urbaine : conservee pour tout le code existant (ville + peripherie). */
function urbanization(s){const w=biomeAt(s);return clamp(w.city+w.suburb*0.5,0,1);}
/** Degre de nature ouverte : campagne, collines, savane, foret. */
function wildness(s){const w=biomeAt(s);return clamp(w.country+w.hills+w.savanna+w.forest,0,1);}
const GRASS_MAX=32;                        // les rubans d'herbe s'arretent a ~hw+34

/* ========================= SYSTEME DE TUILES ============================
   Le kit est modulaire : les "low-detail" mesurent exactement 0.500 x 0.500
   et les variantes "wide" 1.000 x 0.500. Le module de grille vaut donc 0.5
   unite-kit -- valeur MESUREE sur les modeles, pas choisie arbitrairement.  */
const CITY_GRID_KIT=0.5;                   // module mesure, en unites du kit
const CITY_SCALE=7;                        // 1 parcelle -> 7 unites monde = 1 voie
const CITY_GRID=CITY_GRID_KIT*CITY_SCALE;  // = 3.5 unites monde
const CITY_CHUNK=180;                      // longueur d'un troncon (unites monde)
const CITY_VIEW=420;                       // portee d'affichage (> portee du brouillard)
const CITY_SHADOW=70;                      // au-dela, hors camera d'ombre (+/-32)
// Mobile : troncons d'arbres deux fois plus longs. Un troncon = un appel de
// dessin par variante d'arbre ; mesure sur la route 1 en conduite, 22 appels
// pour les seuls arbres. Plus de triangles par appel, mais le budget
// triangles a de la marge ; le budget appels, non.
const TREE_CHUNK=MOBILE?520:260;           // troncons plus larges : moins de meshes
const TREE_VIEW=400;
const TREE_SHADOW=70;
const GRASS_CHUNK=140;                     // detail de sol : troncons courts
const GRASS_VIEW=150;

/* ===================== TRONCONS A VISIBILITE MANUELLE ===================
   three r128 calcule le frustum d'un InstancedMesh depuis sa seule matrice
   monde, sans tenir compte des offsets d'instances : un mesh couvrant les
   3 km de route ne serait donc jamais elimine, et tout serait dessine a
   chaque image. On decoupe en troncons et on gere visible/castShadow ici.  */
let lodChunks=[];
function registerChunk(im,cx,cz,rad,view,shadow){
  im.frustumCulled=false;                  // c'est nous qui decidons
  im.userData.cx=cx;im.userData.cz=cz;im.userData.rad=rad;
  im.userData.view=view;im.userData.shadow=shadow*PERF.shadowScale;
  lodChunks.push(im);
}
function updateChunkLOD(){
  if(!lodChunks.length)return;
  const cx=camera.position.x,cz=camera.position.z;
  for(let i=0;i<lodChunks.length;i++){
    const c=lodChunks[i],u=c.userData;
    const dx=cx-u.cx,dz=cz-u.cz;
    const d=Math.sqrt(dx*dx+dz*dz)-u.rad;
    // les tres grandes portees (terrain, >= 1 km) gardent leur reglage : sans
    // sol au loin, on verrait le ciel sous l'horizon
    c.visible=d<(u.view>=1000?u.view*Qualite.p.vue:Math.min(u.view*Qualite.p.vue,Qualite.p.rayon));
    c.castShadow=d<u.shadow;               // la camera d'ombre ne couvre que +/-32
  }
}

// Repere local d'un ilot : la grille s'aligne sur la route (tangente/normale)
// a l'abscisse s. Une grille alignee sur les axes du monde couperait la
// chaussee en biais des que la route tourne.
function cityFrame(s,lat){
  const o=track.point(s,lat,tmpV).clone();
  const t=track.tangent(s,tmpV3).clone();            // +Z local = sens de la route
  const r=new THREE.Vector3(-t.z,0,t.x).normalize(); // +X local = droite
  return {o,t,r,s,lat,yaw:Math.atan2(t.x,t.z)};
}
// Pose un modele aux coordonnees de grille (gx,gz) du repere, rotation par
// pas de 90 deg. Remplit une matrice prete pour un InstancedMesh.
function snapToGrid(frame,gx,gz,rot90,out){
  const dx=gx*CITY_GRID,dz=gz*CITY_GRID;
  const x=frame.o.x+frame.r.x*dx+frame.t.x*dz;
  const z=frame.o.z+frame.r.z*dx+frame.t.z*dz;
  const yaw=frame.yaw+(rot90|0)*Math.PI/2;
  return (out||tmpM).compose(tmpV2.set(x,groundY(frame.s+dz),z),
    tmpQ.setFromEuler(new THREE.Euler(0,yaw,0)),
    tmpV3.set(CITY_SCALE,CITY_SCALE,CITY_SCALE));
}

// Plans d'ilots, editables comme du texte : une lettre = un modele, "." =
// parcelle vide. Une ligne = un pas d'un module le long de la route.
const CITY_TILE={a:'city_a',b:'city_b',c:'city_c',d:'city_d',e:'city_e',f:'city_f',
  g:'city_g',h:'city_h',i:'city_i',j:'city_j',k:'city_k',l:'city_l',m:'city_m',
  n:'city_n',A:'city_tower_a',B:'city_tower_b',C:'city_tower_c',D:'city_tower_d',
  E:'city_tower_e','.':null};
const CITY_BLOCKS=[
  ['a.b.',
   '..c.',
   'f.g.'],                                // ilot residentiel bas
  ['A.B.',
   '..h.',
   'C.D.'],                                // ilot de tours
  ['j.k.',
   '..l.',
   'e.n.'],                                // ilot commercial large
];

// --- BATIMENTS (poses en premier : ils definissent les zones occupees) ---
// Kit Kenney city : 19 modeles, un seul materiau/atlas partage. Chaque modele
// devient UN InstancedMesh, quel que soit le nombre d'exemplaires -> 19 draw
// calls au maximum pour toute la ville.
function buildBuildingsGLB(rnd){
  const avail=CITY_MODELS.filter(k=>MODELS[k]);
  if(!avail.length){buildBuildings(rnd);return;}
  const mat=cityMaterial();
  const tours=CITY_MODELS.filter(k=>k.indexOf('tower')>=0);
  const bas=CITY_MODELS.filter(k=>k.indexOf('tower')<0);
  const place={};                                  // cle modele -> matrices
  const push=(key,m)=>{(place[key]=place[key]||[]).push(m.clone());};
  const radiusOf=key=>{
    const bb=cityGeometry(key).boundingBox;
    return Math.max(bb.max.x-bb.min.x,bb.max.z-bb.min.z)*0.5*CITY_SCALE;
  };

  // 1) ilots sur grille, dans les zones denses : places en premier pour qu'ils
  //    reservent l'espace avant le semis libre.
  for(let s=120;s<track.sEnd-160;s+=(210+rnd()*130)/PERF.decor){
    if(urbanization(s)<0.62)continue;              // uniquement en plein centre
    const plan=CITY_BLOCKS[Math.floor(rnd()*CITY_BLOCKS.length)];
    const side=rnd()<0.5?1:-1;
    const lat=side*(halfWidthAt(track,route,s)+6+CITY_GRID*1.5);
    if(Math.abs(lat)+CITY_GRID*2>GRASS_MAX+4)continue;
    const frame=cityFrame(s,lat);
    plan.forEach((row,gz)=>{
      for(let gx=0;gx<row.length;gx++){
        const key=CITY_TILE[row[gx]];
        if(!key||!MODELS[key])continue;
        const m=snapToGrid(frame,(gx-(row.length-1)/2)*side,gz-(plan.length-1)/2,
                           side>0?0:2,new THREE.Matrix4());
        const pos=new THREE.Vector3().setFromMatrixPosition(m);
        const rad=radiusOf(key);
        if(!occFree(pos.x,pos.z,rad,1.0))continue; // ne rentre pas dans un voisin
        // Les tuiles d'un ilot sont decalees par rapport au centre du bloc et
        // peuvent revenir vers la chaussee : sans ce controle un immeuble large
        // (rayon ~7) mord sur la route. Le semis libre, lui, integre deja le rayon.
        if(roadMargin(pos.x,pos.z,frame.s)<rad+1.2)continue;
        push(key,m);occAdd(pos.x,pos.z,rad);
      }
    });
  }

  // 2) semis libre le long de la route (comportement d'origine conserve)
  for(let s=48;s<track.sEnd-55;s+=18+rnd()*16){
    const urb=urbanization(s);
    for(const side of[-1,1]){
      // Densite liee a la REGION, sans plancher. Le 0,10 de base posait des
      // immeubles partout, y compris en pleine savane et en foret : un
      // batiment de bureaux au milieu des acacias ruinait le paysage.
      const w2=biomeAt(s);
      if(rnd()>urb*0.80+0.05*w2.country)continue;
      const pool=rnd()<urb*0.55?tours:bas;         // les tours au centre-ville
      const key=pool[Math.floor(rnd()*pool.length)];
      if(!MODELS[key])continue;
      const rad=radiusOf(key);
      let placed=false,x,z,s2;
      for(let tries=0;tries<6;tries++){
        const js=s+(rnd()-0.5)*12;
        const lat=side*(halfWidthAt(track,route,js)+2.0+rad+rnd()*7);
        if(Math.abs(lat)+rad>GRASS_MAX+2)continue; // rester sur l'herbe
        const q=track.point(js,lat,tmpV);
        if(occFree(q.x,q.z,rad,3.0)){x=q.x;z=q.z;s2=js;placed=true;break;}
      }
      if(!placed)continue;
      const rv=track.right(s2,tmpV2);              // facade tournee vers la route
      const yaw=Math.atan2(-side*rv.x,-side*rv.z)+(rnd()-0.5)*0.28;
      const m=new THREE.Matrix4().compose(new THREE.Vector3(x,groundY(s2),z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0,yaw,0)),
        new THREE.Vector3(CITY_SCALE,CITY_SCALE,CITY_SCALE));
      push(key,m);occAdd(x,z,rad);
    }
  }

  // 3) un InstancedMesh par (modele, troncon). three r128 calcule le frustum
  //    d'un InstancedMesh depuis sa seule matrice monde, sans tenir compte des
  //    offsets d'instances : un mesh couvrant toute la route ne serait donc
  //    jamais elimine. On tronconne et on masque par distance (cf. updateChunkLOD).
  const byChunk={};
  Object.keys(place).forEach(key=>{
    place[key].forEach(m=>{
      const pos=new THREE.Vector3().setFromMatrixPosition(m);
      const ci=Math.floor(pos.z/CITY_CHUNK);
      const id=key+'|'+ci;
      (byChunk[id]=byChunk[id]||{key,list:[],c:new THREE.Vector3()}).list.push(m);
      byChunk[id].c.add(pos);
    });
  });
  Object.keys(byChunk).forEach(id=>{
    const b=byChunk[id];
    const im=new THREE.InstancedMesh(cityGeometry(b.key),mat,b.list.length);
    im.castShadow=true;im.receiveShadow=true;im.count=b.list.length;
    b.list.forEach((m,i)=>im.setMatrixAt(i,m));
    im.instanceMatrix.needsUpdate=true;
    b.c.divideScalar(b.list.length);
    let rad=0;
    b.list.forEach(m=>{rad=Math.max(rad,b.c.distanceTo(
      new THREE.Vector3().setFromMatrixPosition(m)));});
    registerChunk(im,b.c.x,b.c.z,rad+CITY_SCALE*2,CITY_VIEW,CITY_SHADOW);
    worldGroup.add(im);
  });
}

// Cuit la geometrie d'un noeud "variante" : applique sa transform monde (dont
// l'echelle x100 des exports Blender) puis la recentre (x/z au centre, base a
// y=0) pour pouvoir l'instancier n'importe ou a la bonne taille.
function bakedVariantParts(node){
  node.updateWorldMatrix(true,true);
  const parts=[];const box=new THREE.Box3();
  node.traverse(o=>{if(o.isMesh){
    const g=o.geometry.clone();g.applyMatrix4(o.matrixWorld);g.computeBoundingBox();
    box.union(g.boundingBox);parts.push({geo:g,mat:o.material});}});
  if(!parts.length)return parts;
  const cx=(box.min.x+box.max.x)/2,cz=(box.min.z+box.max.z)/2,by=box.min.y;
  const t=new THREE.Matrix4().makeTranslation(-cx,-by,-cz);
  parts.forEach(p=>{p.geo.applyMatrix4(t);p.geo.userData.keep=true;      // cuit, partage entre routes
    (Array.isArray(p.mat)?p.mat:[p.mat]).forEach(m=>{if(m.userData)m.userData.keep=true;});});
  return parts;
}
let _treeVariants=null;
function getTreeVariants(){
  if(_treeVariants)return _treeVariants;
  const out=[];
  // kitParts() et non bakedVariantParts() : c'est kitParts qui corrige le kit
  // nature, exporte en metal pur et en turquoise. Les arbres de bord de route
  // l'ignoraient et sortaient donc vert d'eau a cote des buissons du meme kit,
  // qui eux etaient corrects.
  const add=(cle,scale,weight,kind)=>{
    if(!MODELS[cle])return;
    const parts=kitParts(cle);
    if(!parts.length)return;
    const box=new THREE.Box3();                                // rayon reel de la houppe
    parts.forEach(p=>{p.geo.computeBoundingBox();box.union(p.geo.boundingBox);});
    const footprintR=Math.max(box.max.x-box.min.x,box.max.z-box.min.z)/2;
    out.push({parts,scale,weight,kind,footprintR});
  };
  /* Toutes les essences viennent desormais du MEME kit (Kenney nature).

     Avant, les arbres de bord de route sortaient de trois fichiers separes,
     chacun avec sa propre texture : ils ne s'accordaient ni entre eux ni avec
     les buissons et rochers du kit, et le seul `tree_round` pesait 562 Ko
     compresses — dix fois tout le kit nature reuni. Un atlas unique rend la
     coherence automatique, et les sept essences du kit en offrent plus que
     les trois d'avant.

     Les `kind` sont conserves ('palm' / 'round' / 'pine') pour que la table
     des paysages continue de fonctionner sans changement :
       palm  = port en parasol, savane et bord de mer
       round = feuillus, campagne et foret
       pine  = arbres eleves et elances, altitude                            */
  add('nt_palm',         7.0,1.00,'palm');
  add('nt_tree_plateau', 6.5,0.70,'palm');   // acacia au port etale
  add('nt_tree_oak',     7.0,1.00,'round');
  add('nt_tree_fat',     7.5,0.80,'round');
  add('nt_tree_def',     7.0,0.70,'round');
  add('nt_tree_tall',    8.0,1.00,'pine');
  add('nt_tree_thin',    7.5,0.75,'pine');
  _treeVariants=out;return out;
}
// --- ARBRES : palmiers legers (principal) + ronds/pins rares (accents) ---
// Meme traitement que la ville : on decide d'abord toutes les positions, puis
// on regroupe par (variante, troncon) pour que les arbres lointains soient
// ecartes du rendu. Un InstancedMesh unique couvrant la route entiere etait le
// plus gros poste de triangles de la scene (54 %).
/* ------------------- decor par biome : villages & nature ----------------
   Tout passe par des InstancedMesh : une seule draw call par modele et par
   piece, quelle que soit la quantite posee le long du parcours.            */
let _subMat=null;
function suburbMaterial(){
  if(_subMat)return _subMat;
  let map=null;
  if(typeof ASSETS_TEX!=='undefined'&&ASSETS_TEX.suburb_atlas){
    map=new THREE.TextureLoader().load(ASSETS_TEX.suburb_atlas);
    map.encoding=THREE.sRGBEncoding;map.flipY=false;map.anisotropy=4;
  }
  _subMat=new THREE.MeshStandardMaterial({map,color:map?0xffffff:0xD9CFC0,roughness:0.9,metalness:0});
  _subMat.userData.keep=true;
  return _subMat;
}
const _kitParts=new Map();
const NATURE_TINT={'#29c9ab':0x3F7A3A,'#2cd8b8':0x4C8B45};   // turquoise du kit -> vert Rwanda
function kitParts(key){                      // geometrie cuite, mise en cache
  if(_kitParts.has(key))return _kitParts.get(key);
  const m=MODELS[key];
  const parts=m?bakedVariantParts(m.scene):[];
  parts.forEach(p=>{                         // le kit nature sort en turquoise : on rectifie
    (Array.isArray(p.mat)?p.mat:[p.mat]).forEach(mm=>{
      if(!mm||!mm.color)return;
      // Le kit nature est exporte en metal pur (metalness 1) : sans reflet
      // d'environnement, un metal sort NOIR. Arbres, buissons, rochers et
      // cultures apparaissaient en silhouettes sombres. Ce sont des
      // surfaces mates.
      if(mm.metalness>0.5){mm.metalness=0;mm.roughness=Math.max(mm.roughness,0.85);}
      const tint=NATURE_TINT['#'+mm.color.getHexString()];
      if(tint!==undefined)mm.color.setHex(tint);
    });
  });
  _kitParts.set(key,parts);
  return parts;
}
function kitRadius(key,sc){
  const parts=kitParts(key);if(!parts.length)return 1;
  const b=new THREE.Box3();
  parts.forEach(p=>{p.geo.computeBoundingBox();b.union(p.geo.boundingBox);});
  return Math.max(b.max.x-b.min.x,b.max.z-b.min.z)*0.5*sc;
}
/* Teinte du feuillage selon le paysage. Les materiaux du kit sont mis en
   cache et partages entre les routes : on garde donc la couleur d'origine dans
   userData et on la reteinte a chaque construction de monde, au lieu de la
   multiplier encore et encore.

   Restreint aux modeles `nt_` : les memes fonctions servent au garage et aux
   maisons, qui n'ont aucune raison de verdir parce qu'on roule en foret.      */
function teinterFeuillage(parts){
  const t=paysage.feuillage;
  if(!t)return;
  parts.forEach(p=>{
    (Array.isArray(p.mat)?p.mat:[p.mat]).forEach(mm=>{
      if(!mm||!mm.color)return;
      if(mm.userData.colBase===undefined)mm.userData.colBase=mm.color.getHex();
      const b=_c1.setHex(mm.userData.colBase);
      mm.color.setRGB(clamp(b.r*t[0],0,1),clamp(b.g*t[1],0,1),clamp(b.b*t[2],0,1));
    });
  });
}
function placeKit(key,items,mat){
  const parts=kitParts(key);
  if(!parts.length||!items.length)return;
  if(!mat&&key.indexOf('nt_')===0)teinterFeuillage(parts);
  parts.forEach(p=>{
    const im=new THREE.InstancedMesh(p.geo,mat||p.mat,items.length);
    im.castShadow=true;im.count=items.length;
    items.forEach((it,i)=>{
      tmpM.compose(tmpV2.set(it.x,it.y,it.z),
        tmpQ.setFromEuler(new THREE.Euler(0,it.yaw,0)),tmpV3.set(it.sc,it.sc,it.sc));
      im.setMatrixAt(i,tmpM);
    });
    im.instanceMatrix.needsUpdate=true;
    worldGroup.add(im);
  });
}
const HOUSE_KEYS=['house_a','house_c','house_e','house_g','house_j','house_l','house_n','house_q','house_s'];
/** Pavillons et clotures : peripherie, villages, fermes isolees. */
function buildVillages(rnd){
  const keys=HOUSE_KEYS.filter(k=>MODELS[k]);
  if(!keys.length)return;
  const mat=suburbMaterial();
  const items={},fences=[],lowFences=[],yard=[];
  const push=(k,it)=>{(items[k]=items[k]||[]).push(it);};
  for(let s=60;s<track.sEnd-70;s+=26+rnd()*30){
    const w=biomeAt(s);
    // densite : forte en peripherie, moyenne en campagne, rare en savane/collines
    const dens=w.suburb*0.85+w.country*0.42+w.hills*0.12+w.savanna*0.05+w.forest*0.03;
    if(rnd()>dens)continue;
    for(const side of[-1,1]){
      if(rnd()>0.55)continue;
      const key=keys[Math.floor(rnd()*keys.length)];
      const sc=3.2+rnd()*1.3;                        // modeles 2x2 -> maisons ~7-9 m
      const rad=kitRadius(key,sc);
      let ok=false,x,z,js;
      for(let t=0;t<5;t++){
        js=s+(rnd()-0.5)*16;
        const lat=side*(halfWidthAt(track,route,js)+3.5+rad+rnd()*9);
        if(Math.abs(lat)+rad>GRASS_MAX)continue;
        const pt=track.point(js,lat,tmpV);
        if(occFree(pt.x,pt.z,rad,2.6)){x=pt.x;z=pt.z;ok=true;break;}
      }
      if(!ok)continue;
      const r=track.right(js,tmpV2);
      const yaw=Math.atan2(-side*r.x,-side*r.z)+(rnd()-0.5)*0.3;  // face a la route
      push(key,{x,y:groundY(js),z,yaw,sc});
      occAdd(x,z,rad);
      // cloture devant la parcelle, cote route (haute ou basse)
      if(MODELS.fence_yard&&rnd()<0.5){
        const fl=side*(halfWidthAt(track,route,js)+2.6);
        const fp=track.point(js,fl,tmpV);
        const low=MODELS.fence_yard_low&&rnd()<0.4;
        (low?lowFences:fences).push({x:fp.x,y:groundY(js),z:fp.z,yaw,sc:1.6+rnd()*0.4});
      }
      // arbre de jardin a cote de la maison
      if(rnd()<0.6){
        const tk=rnd()<0.5?'yard_tree_l':'yard_tree_s';
        if(MODELS[tk]){
          const off=(rnd()<0.5?-1:1)*(rad+2.5+rnd()*2);
          const tp=track.point(js+off,side*(halfWidthAt(track,route,js+off)+3.5+rnd()*5),tmpV);
          if(occFree(tp.x,tp.z,1.2,0.3)){
            yard.push({k:tk,it:{x:tp.x,y:groundY(js),z:tp.z,yaw:rnd()*6.28,sc:3+rnd()*1.4}});
            occAdd(tp.x,tp.z,1.2);
          }
        }
      }
    }
  }
  Object.keys(items).forEach(k=>placeKit(k,items[k],mat));
  if(fences.length)placeKit('fence_yard',fences,mat);
  if(lowFences.length)placeKit('fence_yard_low',lowFences,mat);
  ['yard_tree_l','yard_tree_s'].forEach(k=>{
    const l=yard.filter(y=>y.k===k).map(y=>y.it);
    if(l.length)placeKit(k,l,mat);
  });
}
/** Vegetation, rochers et cultures propres a chaque region. */
function buildNatureProps(rnd){
  const bag={};
  // `s` sert au decoupage en troncons : sans elle, tout le semis formerait un
  // seul InstancedMesh dessine a chaque image, d'un bout a l'autre du parcours.
  let _sCour=0;
  const add=(k,it)=>{if(MODELS[k]){it.s=_sCour;(bag[k]=bag[k]||[]).push(it);}};
  for(let s=25;s<track.sEnd-30;s+=(7+rnd()*9)*(1-0.55*bw(s,'forest'))){
    _sCour=s;
    const w=biomeAt(s);
    const wild=w.country+w.hills+w.savanna+w.forest;
    if(wild<0.12)continue;                            // rien de champetre en pleine ville
    const side=rnd()<0.5?1:-1;
    const lat=side*(halfWidthAt(track,route,s)+2.2+rnd()*13);
    if(Math.abs(lat)>GRASS_MAX-1)continue;
    const pt=track.point(s,lat,tmpV);
    const y=groundY(s),yaw=rnd()*6.28;
    const roll=rnd();
    // Arbres de moyen plan, tires du kit nature. Ils ne remplacent pas les
    // grands arbres de buildTreesGLB : ceux-la bordent la route, ceux-ci
    // remplissent l'arriere-plan proche. Ils sont dix a cinquante fois plus
    // legers, donc c'est eux qui donnent sa profondeur a la foret sans faire
    // exploser le nombre de triangles.
    const pArbre=0.66*w.forest+0.16*w.hills+0.10*w.country+0.03*w.savanna;
    if(roll<pArbre){
      // Essences par region : resineux en altitude, feuillus en foret, et en
      // savane les seuls arbres au port etale du kit.
      let k;
      if(w.savanna>0.4)      k=rnd()<0.7?'nt_tree_plateau':'nt_palm';
      else if(w.hills>0.4)   k=rnd()<0.5?'nt_tree_tall':(rnd()<0.6?'nt_tree_thin':'nt_tree_def');
      else if(w.forest>0.4)  k=['nt_tree_oak','nt_tree_fat','nt_tree_def','nt_tree_tall'][Math.floor(rnd()*4)];
      else                   k=rnd()<0.5?'nt_tree_oak':'nt_tree_def';
      const sc=(5.5+rnd()*4)*(w.forest>0.4?1.1:1);
      const rad=sc*0.22;
      // La route reste degagee : l'ecart au bord tient compte de la houppe.
      const lat2=side*(halfWidthAt(track,route,s)+2.8+rad+rnd()*11);
      if(Math.abs(lat2)+rad>GRASS_MAX)continue;
      const q=track.point(s,lat2,tmpV2);
      if(occFree(q.x,q.z,rad,0.4)){
        add(k,{x:q.x,y,z:q.z,yaw,sc});
        occAdd(q.x,q.z,rad);
      }
      continue;
    }
    // choix pondere par la region dominante
    if(roll<0.30*w.country){                          // champs cultives
      const k=rnd()<0.5?'nt_corn':'nt_wheat';
      if(occFree(pt.x,pt.z,0.6,0.1)){add(k,{x:pt.x,y,z:pt.z,yaw,sc:1.5+rnd()*0.8});
        // cloture de bois cote route, parallele a la chaussee
        if(rnd()<0.3){const fl=side*(Math.abs(lat)-2.2);const fp=track.point(s,fl,tmpV2);
          const rr=track.right(s,tmpV3);
          add('nt_fence',{x:fp.x,y,z:fp.z,yaw:Math.atan2(rr.x,rr.z)+Math.PI/2,sc:2.2});}}
    }else if(roll<0.34*(w.hills+w.savanna)+0.30*w.country){  // rochers
      const k=['nt_rock_l','nt_rock_s','nt_rock_tall','nt_stone'][Math.floor(rnd()*4)];
      const sc=1.4+rnd()*1.6;
      if(occFree(pt.x,pt.z,sc*0.6,0.3)){add(k,{x:pt.x,y,z:pt.z,yaw,sc});occAdd(pt.x,pt.z,sc*0.5);}
    }else if(roll<0.62+0.22*w.forest){                // buissons et herbes hautes
      // En foret le sous-bois est le decor principal : buissons plus gros,
      // plus serres, et des feuillages hauts qui ferment le paysage.
      const k=w.savanna>0.4?(rnd()<0.5?'nt_grass':'nt_grass_leaf')
                           :(rnd()<0.5?'nt_bush':'nt_bush_l');
      add(k,{x:pt.x,y,z:pt.z,yaw,sc:(1.6+rnd()*1.4)*(1+0.45*w.forest)});
    }else if(roll<0.72+0.10*w.forest){                // bois mort, souches
      const k=rnd()<0.5?'nt_log':'nt_stump';
      if(occFree(pt.x,pt.z,0.8,0.2))add(k,{x:pt.x,y,z:pt.z,yaw,sc:1.6+rnd()*0.9});
    }else{                                            // couvert vegetal bas
      const k=rnd()<0.5?'nt_bush':'nt_bush_l';
      add(k,{x:pt.x,y,z:pt.z,yaw,sc:1.5+rnd()*1.1});
    }
  }
  // Masquage par distance : seuls les troncons proches sont dessines. C'est ce
  // qui rend une foret dense tenable — on peut semer un millier de buissons et
  // d'arbres sans en afficher plus d'une centaine a la fois.
  Object.keys(bag).forEach(k=>placeKitChunked(k,bag[k],null,230,NO_SHADOW,180));
}
function buildTreesGLB(rnd){
  treeSway=[];treeMeshes=[];
  const variants=getTreeVariants();
  if(!variants.length){buildTrees(rnd);return;}
  // Les grands arbres du bord de route echappaient a la teinte du paysage :
  // seul le kit nature passait par placeKit(). Resultat, une foret au feuillage
  // aussi clair qu'une campagne. Ils sont mis en cache comme le reste, donc le
  // meme mecanisme de couleur d'origine s'applique.
  variants.forEach(v=>teinterFeuillage(v.parts));
  // Nombre d'arbres et melange d'essences viennent du paysage : c'est ce qui
  // separe une savane clairsemee de palmiers d'une foret fermee de pins et de
  // feuillus. Les plafonds par essence montent avec la densite, sinon une
  // foret de 188 arbres resterait plafonnee a 40 feuillus et 14 pins.
  // On ne multiplie PAS par PERF.decor : un ordinateur passerait a 263 arbres
  // en foret, dont des feuillus a 12 000 triangles piece. Le compte du paysage
  // est le plafond, et seuls les petits appareils descendent en dessous.
  const nT=Math.round(paysage.arbres*(PERF.name==='phone'?0.6:
                                      PERF.name==='tablet'?0.8:1));
  const ech=nT/124;
  const kindCap={round:Math.round(40*ech*1.6),pine:Math.round(14*ech*2.2)};
  const kindUsed={palm:0,round:0,pine:0};
  // Poids = poids d'origine de la variante x preference du paysage.
  const poids=variants.map(v=>v.weight*(paysage.especes[v.kind]!=null?paysage.especes[v.kind]:1));
  const totW=poids.reduce((a,b)=>a+b,0);
  const shadowGeo=new THREE.PlaneGeometry(1,1);shadowGeo.rotateX(-Math.PI/2);
  const shadows=new THREE.InstancedMesh(shadowGeo,
    new THREE.MeshBasicMaterial({map:blobTexture(),transparent:true,opacity:0.14,depthWrite:false}),nT);
  shadows.renderOrder=1;let sh=0;
  const span=track.sEnd-60,segLen=span/nT;                       // un emplacement par segment -> repartition reguliere
  const placements=[];                                          // 1re passe : positions seules
  for(let i=0;i<nT;i++){
    let vi=0;                                                   // choix variante (respecte les caps)
    for(let tries=0;tries<10;tries++){
      let r=rnd()*totW;vi=0;for(let j=0;j<variants.length;j++){r-=poids[j];if(r<=0){vi=j;break;}}
      const kc=kindCap[variants[vi].kind];
      if(kc&&kindUsed[variants[vi].kind]>=kc)continue;break;}
    const v=variants[vi];
    if(kindCap[v.kind]&&kindUsed[v.kind]>=kindCap[v.kind])continue;
    const sc=v.scale*(0.8+rnd()*0.5);
    const canopyR=v.footprintR*sc*1.15+0.3;                     // emprise reelle (houppes qui ne se chevauchent pas)
    let placed=false,x,z,s2;
    for(let tries=0;tries<7;tries++){
      const s0=25+i*segLen+rnd()*segLen;
      if(rnd()<urbanization(s0)*0.5)continue;                   // moins d'arbres en ville
      // cotes alternes : en tirant le cote au hasard, une serie de tirages
      // identiques plante un paquet d'arbres du meme cote.
      const side=(i%2?1:-1)*(rnd()<0.18?-1:1);
      // L'ecart au bord de route tient compte de la houppe : sinon un pin
      // (echelle x7) recoit la meme marge qu'un petit palmier et surplombe l'asphalte.
      const lat=side*(halfWidthAt(track,route,s0)+1.0+canopyR+rnd()*7);
      if(Math.abs(lat)+canopyR>GRASS_MAX)continue;
      const q0=track.point(s0,lat,tmpV);
      if(occFree(q0.x,q0.z,canopyR,0.3)){x=q0.x;z=q0.z;s2=s0;placed=true;break;}
    }
    if(!placed)continue;
    kindUsed[v.kind]++;
    const gy=groundY(s2);
    placements.push({vi,x,y:gy,z,sc,canopyR,
      q:new THREE.Quaternion().setFromEuler(new THREE.Euler(0,rnd()*6.28,0)),
      ph:rnd()*6.28,amp:0.012+rnd()*0.016});
    occAdd(x,z,canopyR);                                        // arbres evites par les animaux/batiments
    tmpM.compose(tmpV2.set(x,gy+0.02,z),new THREE.Quaternion(),tmpV3.set(2.0*sc,1,2.0*sc));
    shadows.setMatrixAt(sh++,tmpM);
  }
  // 2e passe : regroupement par (variante, troncon)
  const groups={};
  placements.forEach(pl=>{
    const id=pl.vi+'|'+Math.floor(pl.z/TREE_CHUNK);
    (groups[id]=groups[id]||{vi:pl.vi,list:[]}).list.push(pl);
  });
  Object.keys(groups).forEach(id=>{
    const g=groups[id],v=variants[g.vi],n=g.list.length;
    let cx=0,cz=0;g.list.forEach(pl=>{cx+=pl.x;cz+=pl.z;});cx/=n;cz/=n;
    let rad=0;
    g.list.forEach(pl=>{rad=Math.max(rad,Math.hypot(pl.x-cx,pl.z-cz)+pl.canopyR);});
    const ims=v.parts.map(part=>{
      const im=new THREE.InstancedMesh(part.geo,part.mat,n);
      im.castShadow=true;im.count=n;
      registerChunk(im,cx,cz,rad,TREE_VIEW,TREE_SHADOW);
      worldGroup.add(im);treeMeshes.push(im);
      return im;
    });
    g.list.forEach((pl,idx)=>{
      tmpM.compose(tmpV2.set(pl.x,pl.y,pl.z),pl.q,tmpV3.set(pl.sc,pl.sc,pl.sc));
      ims.forEach(im=>{
        im.setMatrixAt(idx,tmpM);
        treeSway.push({mesh:im,idx,x:pl.x,y:pl.y,z:pl.z,sc:pl.sc,
          q0:pl.q.clone(),ph:pl.ph,amp:pl.amp});
      });
    });
    ims.forEach(im=>im.instanceMatrix.needsUpdate=true);
  });
  shadows.count=sh;shadows.instanceMatrix.needsUpdate=true;
  worldGroup.add(shadows);
}

// --- HERBE : touffes au sol, hors route et hors batiments ---
// Le modele de touffe pese ~516 triangles : a 216 touffes reparties sur toute
// la route c'etait le premier poste de la scene. Meme tronconnage que les
// arbres, avec une portee courte (c'est un detail de sol).
function buildGrassGLB(rnd){
  const parts=meshPartsOf(MODELS.nt_grass.scene);if(!parts.length)return;
  const CLUMPS=64,MAX=340;
  const placements=[];
  for(let c=0;c<CLUMPS&&placements.length<MAX;c++){
    const s0=15+rnd()*(track.sEnd-30);
    const side=rnd()<0.5?1:-1;
    const lat=side*(halfWidthAt(track,route,s0)+1.4+rnd()*11);
    if(Math.abs(lat)>GRASS_MAX)continue;
    const c0=track.point(s0,lat,tmpV).clone();
    const gy=groundY(s0);
    const n=2+Math.floor(rnd()*5);                            // 2 a 6 touffes par bouquet
    for(let i=0;i<n&&placements.length<MAX;i++){
      const ang=rnd()*6.28,d=i===0?0:0.5+rnd()*2.6;
      const x=c0.x+Math.cos(ang)*d,z=c0.z+Math.sin(ang)*d;
      if(!occFree(x,z,0.3,0))continue;
      const sc=0.75+rnd()*1.0;
      placements.push({x,y:gy,z,sc,yaw:rnd()*6.28});
    }
  }
  const groups={};
  placements.forEach(pl=>{
    const id=Math.floor(pl.z/GRASS_CHUNK);
    (groups[id]=groups[id]||[]).push(pl);
  });
  Object.keys(groups).forEach(id=>{
    const list=groups[id],n=list.length;
    let cx=0,cz=0;list.forEach(pl=>{cx+=pl.x;cz+=pl.z;});cx/=n;cz/=n;
    let rad=0;list.forEach(pl=>{rad=Math.max(rad,Math.hypot(pl.x-cx,pl.z-cz)+2);});
    const ims=parts.map(p=>{
      const im=new THREE.InstancedMesh(p.geo,p.mat,n);
      im.count=n;im.receiveShadow=true;
      registerChunk(im,cx,cz,rad,GRASS_VIEW,-1);              // ne projette jamais d'ombre
      worldGroup.add(im);return im;
    });
    list.forEach((pl,idx)=>{
      tmpM.compose(tmpV2.set(pl.x,pl.y,pl.z),
        tmpQ.setFromEuler(new THREE.Euler(0,pl.yaw,0)),tmpV3.set(pl.sc,pl.sc,pl.sc));
      ims.forEach(im=>im.setMatrixAt(idx,tmpM));
    });
    ims.forEach(im=>im.instanceMatrix.needsUpdate=true);
  });
}

// --- ANIMAUX : placement intelligent (zone nature, sur l'herbe, sans collision) ---
// Clone d'un modele skinne. Object3D.clone() laisse le clone rattache au
// squelette d'origine : tous les exemplaires se deformeraient a la position du
// premier. On reconstruit donc un squelette pointant sur les os clones.
function parallelTraverse(a,b,cb){
  cb(a,b);
  for(let i=0;i<a.children.length;i++)parallelTraverse(a.children[i],b.children[i],cb);
}
function cloneSkinned(source){
  const cloneLookup=new Map(),sourceLookup=new Map();
  const clone=source.clone(true);
  parallelTraverse(source,clone,(s0,c0)=>{sourceLookup.set(c0,s0);cloneLookup.set(s0,c0);});
  clone.traverse(node=>{
    if(!node.isSkinnedMesh)return;
    const src=sourceLookup.get(node);
    const srcBones=src.skeleton.bones;
    node.skeleton=src.skeleton.clone();
    node.skeleton.bones=srcBones.map(b=>cloneLookup.get(b)||b);
    node.bindMatrix.copy(src.bindMatrix);
    node.bind(node.skeleton,node.bindMatrix);
  });
  return clone;
}
// Distance laterale reelle entre un point et le bord de chaussee, cherchee
// autour de s0 (les membres d'un troupeau restent proches du centre).
function roadMargin(x,z,s0){
  let best=1e9,bs=s0;
  const a=Math.max(0,s0-26),b=Math.min(track.sEnd,s0+26);
  for(let s=a;s<=b;s+=0.5){
    const q=track.point(s,0,tmpV2);
    const d=(q.x-x)*(q.x-x)+(q.z-z)*(q.z-z);
    if(d<best){best=d;bs=s;}
  }
  return Math.sqrt(best)-halfWidthAt(track,route,bs);
}
function buildAnimalsGLB(rnd){
  /* Fuite memoire corrigee (mesuree : +28 textures GPU a chaque route).
     Chaque animal clone recoit son propre squelette, et chaque squelette
     cree une petite texture d'os (16x16) sur la carte graphique. On retirait
     l'animal de la scene sans jamais liberer ce squelette : la texture
     restait en memoire video pour toujours. */
  for(const m of animMixers){
    if(!m._root)continue;
    m.stopAllAction();
    m._root.traverse(o=>{if(o.isSkinnedMesh&&o.skeleton)o.skeleton.dispose();});
    if(m._root.parent)m._root.parent.remove(m._root);
  }
  animMixers=[];
  const specs=[
    {model:'cow',  scale:0.30, clip:'Eating', herd:[2,4]},
    {model:'zebra',scale:0.30, clip:'Idle',   herd:[2,4]},
    {model:'sheep',scale:0.42, clip:'Idle',   herd:[3,5]},
  ];
  const placedPts=[];
  const findSpot=(rad,minGap)=>{
    for(let tries=0;tries<90;tries++){
      const s=70+rnd()*(track.sEnd-140);
      if(urbanization(s)>0.5)continue;                          // uniquement en campagne
      const side=rnd()<0.5?1:-1;
      const lat=side*(halfWidthAt(track,route,s)+rad+2.5+rnd()*7);
      if(Math.abs(lat)+rad>GRASS_MAX-1)continue;                // sur l'herbe, pas sur la route
      const p=track.point(s,lat,tmpV);
      if(!occFree(p.x,p.z,rad,1.6))continue;                    // loin des batiments/arbres
      let ok=true;
      for(const q of placedPts){const dx=p.x-q.x,dz=p.z-q.z;if(dx*dx+dz*dz<minGap*minGap){ok=false;break;}}
      if(!ok)continue;
      return {x:p.x,y:groundY(s),z:p.z,s};
    }
    return null;
  };
  specs.forEach(sp=>{
    const src=MODELS[sp.model];if(!src)return;
    const clip=src.animations.find(c=>c.name===sp.clip)||src.animations[0];
    const herd=findSpot(3.2,26);                                // centre du troupeau
    if(!herd)return;
    // mobile : troupeaux reduits — une vache seule (7 appels de dessin par
    // vache), 1 ou 2 zebres ou moutons (2 appels chacun)
    const h=MOBILE?(sp.model==='cow'?[1,1]:[1,2]):sp.herd;
    const n=h[0]+Math.floor(rnd()*(h[1]-h[0]+1));
    placedPts.push(herd);
    for(let k=0;k<n;k++){
      const a=cloneSkinned(src.scene);
      a.scale.setScalar(sp.scale*(0.88+rnd()*0.26));            // tailles legerement variees
      // Emprise mesuree sur l'exemplaire lui-meme : un rayon fixe sous-estime
      // les corps allonges, qui finissent par s'interpenetrer.
      const bb=new THREE.Box3().setFromObject(a);
      const rad=Math.max(bb.max.x-bb.min.x,bb.max.z-bb.min.z)/2;
      const occR=rad*1.25;                                      // marge pour l'orientation aleatoire
      let pos=null;
      for(let tries=0;tries<30;tries++){
        const ang=rnd()*6.28,dist=k===0?0:2.2+rnd()*5.0;
        const x=herd.x+Math.cos(ang)*dist,z=herd.z+Math.sin(ang)*dist;
        if(!occFree(x,z,occR,0.5))continue;                     // pas de chevauchement entre betes
        if(roadMargin(x,z,herd.s)<rad+1.2)continue;             // jamais sur la chaussee ni au ras du bord
        pos={x,z};break;
      }
      if(!pos){a.traverse(o=>{if(o.isSkinnedMesh&&o.skeleton)o.skeleton.dispose&&o.skeleton.dispose();});continue;}
      a.position.set(pos.x,herd.y,pos.z);
      a.rotation.y=rnd()*6.28;
      a.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;}});
      scene.add(a);                                             // persiste entre les routes
      occAdd(pos.x,pos.z,occR);
      const blob=new THREE.Mesh(new THREE.PlaneGeometry(2.4,3.2),
        new THREE.MeshBasicMaterial({map:blobTexture(),transparent:true,opacity:0.16,depthWrite:false}));
      blob.rotation.x=-Math.PI/2;blob.position.set(pos.x,herd.y+0.02,pos.z);blob.renderOrder=1;
      worldGroup.add(blob);
      const mix=new THREE.AnimationMixer(a);mix._root=a;
      if(clip){const act=mix.clipAction(clip);act.loop=THREE.LoopRepeat;
        act.time=rnd()*clip.duration;                           // dephase : pas de troupeau synchrone
        act.play();}
      animMixers.push(mix);
    }
  });
}
function buildTrees(rnd){
  treeSway=[];
  const nT=Math.floor(track.sEnd/22);
  const trunkGeo=new THREE.CylinderGeometry(0.14,0.2,3.4,6);
  const palmGeo=new THREE.ConeGeometry(1.5,1.1,7);
  const jacGeo=new THREE.SphereGeometry(1.7,8,6);
  const jac2Geo=new THREE.SphereGeometry(1.05,7,5);
  const shadowGeo=new THREE.PlaneGeometry(1,1);shadowGeo.rotateX(-Math.PI/2);
  const trunkMat=new THREE.MeshStandardMaterial({color:0x6B4A2F,roughness:0.9});
  const palmMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.85});
  const jacMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.8});
  const shadowMat=new THREE.MeshBasicMaterial({map:blobTexture(),transparent:true,opacity:0.3,depthWrite:false});
  const trunks=new THREE.InstancedMesh(trunkGeo,trunkMat,nT);
  const palms=new THREE.InstancedMesh(palmGeo,palmMat,nT);
  const jacs=new THREE.InstancedMesh(jacGeo,jacMat,nT);
  const jacs2=new THREE.InstancedMesh(jac2Geo,jacMat,nT);
  const shadows=new THREE.InstancedMesh(shadowGeo,shadowMat,nT);
  shadows.renderOrder=1;
  trunks.castShadow=palms.castShadow=jacs.castShadow=true;
  const palmBase=new THREE.Color(0x2F6E3C),jacBase=new THREE.Color(COL.jacaranda);
  let pi=0,ji=0;
  for(let i=0;i<nT;i++){
    const s=20+i*22+rnd()*8;
    const side=i%2?1:-1;
    const lat=side*(halfWidthAt(track,route,s)+2.6+rnd()*2.2);
    const p=track.point(s,lat,tmpV).clone();
    const sc=0.85+rnd()*0.5;
    const lean=new THREE.Euler((rnd()-0.5)*0.09,rnd()*6.28,(rnd()-0.5)*0.09);
    tmpM.compose(tmpV2.set(p.x,p.y+1.7*sc,p.z),tmpQ.setFromEuler(lean),tmpV3.set(sc,sc,sc));
    trunks.setMatrixAt(i,tmpM);
    tmpM.compose(tmpV2.set(p.x,p.y-0.33,p.z),new THREE.Quaternion(),tmpV3.set(3.4*sc,1,3.4*sc));
    shadows.setMatrixAt(i,tmpM);
    const q0=tmpQ.clone();              // base lean, reused for sway each frame
    const ph=rnd()*6.28,amp=0.018+rnd()*0.02;
    if(i%3===0){
      tmpM.compose(tmpV2.set(p.x,p.y+3.6*sc,p.z),tmpQ,tmpV3.set(sc,sc,sc));
      jacs.setMatrixAt(ji,tmpM);
      jacs.setColorAt(ji,_c1.copy(jacBase).offsetHSL(0,(rnd()-0.5)*0.06,(rnd()-0.5)*0.08));
      treeSway.push({mesh:jacs,idx:ji,x:p.x,y:p.y+3.6*sc,z:p.z,sc,q0:q0.clone(),ph,amp});
      tmpM.compose(tmpV2.set(p.x+0.9*sc,p.y+3.1*sc,p.z+0.4*sc),tmpQ,tmpV3.set(sc,sc,sc));
      jacs2.setMatrixAt(ji,tmpM);
      jacs2.setColorAt(ji,_c1);
      treeSway.push({mesh:jacs2,idx:ji,x:p.x+0.9*sc,y:p.y+3.1*sc,z:p.z+0.4*sc,sc,q0:q0.clone(),ph:ph+0.5,amp});
      ji++;
    }else{
      tmpM.compose(tmpV2.set(p.x,p.y+3.7*sc,p.z),tmpQ,tmpV3.set(sc,sc,sc));
      palms.setMatrixAt(pi,tmpM);
      palms.setColorAt(pi,_c1.copy(palmBase).offsetHSL(0,(rnd()-0.5)*0.08,(rnd()-0.5)*0.07));
      treeSway.push({mesh:palms,idx:pi,x:p.x,y:p.y+3.7*sc,z:p.z,sc,q0:q0.clone(),ph,amp:amp*1.3});
      pi++;
    }
  }
  tmpM.makeScale(0,0,0);
  for(let i=pi;i<nT;i++)palms.setMatrixAt(i,tmpM);
  for(let i=ji;i<nT;i++){jacs.setMatrixAt(i,tmpM);jacs2.setMatrixAt(i,tmpM);}
  trunks.instanceMatrix.needsUpdate=palms.instanceMatrix.needsUpdate=true;
  jacs.instanceMatrix.needsUpdate=jacs2.instanceMatrix.needsUpdate=shadows.instanceMatrix.needsUpdate=true;
  if(palms.instanceColor)palms.instanceColor.needsUpdate=true;
  if(jacs.instanceColor)jacs.instanceColor.needsUpdate=true;
  if(jacs2.instanceColor)jacs2.instanceColor.needsUpdate=true;
  treeMeshes=[palms,jacs,jacs2];
  worldGroup.add(trunks,palms,jacs,jacs2,shadows);
}
function buildBuildings(rnd){
  const wallMat=new THREE.MeshStandardMaterial({color:COL.cream,roughness:0.9});
  const wallMat2=new THREE.MeshStandardMaterial({color:0xEDE4D0,roughness:0.9});
  const roofMat=new THREE.MeshStandardMaterial({color:COL.terra,roughness:0.8});
  const roofFlatMat=new THREE.MeshStandardMaterial({color:0xD9CDB4,roughness:0.95});
  const facade1=new THREE.MeshStandardMaterial({map:facadeTexture(false),roughness:0.9});
  const facade2=new THREE.MeshStandardMaterial({map:facadeTexture(true),roughness:0.9});
  const boxGeo=new THREE.BoxGeometry(1,1,1);
  const roofGeo=new THREE.ConeGeometry(0.78,0.5,4);
  // espacement plus large + une seule ombre dynamique (pas de blob) : ~2x moins
  // de draw calls cote batiments, l'ombre portee du soleil suffit a les ancrer.
  for(let s=40;s<track.sEnd-60;s+=(48+rnd()*30)/PERF.decor){
    for(const side of[-1,1]){
      if(rnd()<0.32)continue;
      const lat=side*(halfWidthAt(track,route,s)+9+rnd()*11);
      const p=track.point(s,lat,tmpV).clone();
      const two=rnd()<0.3;
      const w=5+rnd()*5,d=5+rnd()*4,h=two?5.6+rnd()*1.4:3.1+rnd()*1.1;
      const plain=rnd()<0.5?wallMat:wallMat2;
      const fac=two?facade2:facade1;
      // facade texture on the four sides, plain wall on top/bottom
      const b=new THREE.Mesh(boxGeo,rnd()<0.15?plain:[fac,fac,plain,plain,fac,fac]);
      b.scale.set(w,h,d);b.position.set(p.x,p.y+h/2-0.3,p.z);
      b.rotation.y=rnd()*0.5-0.25;b.castShadow=true;b.receiveShadow=true;
      let roof;
      if(rnd()<0.45){ // flat roof with slab overhang — common Kigali silhouette
        roof=new THREE.Mesh(boxGeo,roofFlatMat);
        roof.scale.set(w*1.1,0.32,d*1.1);
        roof.position.set(p.x,p.y+h-0.3+0.16,p.z);roof.rotation.y=b.rotation.y;
      }else{        // terracotta pyramid roof
        roof=new THREE.Mesh(roofGeo,roofMat);
        roof.scale.set(w*1.05,1.6,d*1.05);
        roof.position.set(p.x,p.y+h-0.3+0.8,p.z);roof.rotation.y=b.rotation.y+Math.PI/4;
      }
      roof.castShadow=true;
      worldGroup.add(b,roof);
    }
  }
}
/* ========================= PAYSAGE LOINTAIN =============================
   Le pays des mille collines. Remplace les anciennes collines, des
   demi-spheres posees au loin qui se lisaient comme des « boules » sur les
   cotes. Le relief est maintenant un terrain continu qui prolonge l'herbe :
   plat le long de la route (routes laterales, rond-point, ilots y tiennent),
   puis des collines cultivees en parcelles, et des cretes bleutees a
   l'horizon. On y seme bosquets, eucalyptus, villages perches et, au bout
   du parcours, le Kigali Convention Center au-dessus de la ville.
   Tout est deterministe : meme graine de route = meme paysage.           */

/** Bruit de valeur 2D lisse (fbm), deterministe. */
function makeNoise2(seed){
  const rnd=mulberry32(seed);
  const perm=[];for(let i=0;i<256;i++)perm.push(i);
  for(let i=255;i>0;i--){const j=Math.floor(rnd()*(i+1));const t=perm[i];perm[i]=perm[j];perm[j]=t;}
  const P=new Uint16Array(512);for(let i=0;i<512;i++)P[i]=perm[i&255];
  const V=new Float32Array(256);for(let i=0;i<256;i++)V[i]=rnd();
  const n=(x,z)=>{
    const xi=Math.floor(x),zi=Math.floor(z),xf=x-xi,zf=z-zi;
    const X0=xi&255,X1=(xi+1)&255,Z0=zi&255,Z1=(zi+1)&255;
    const a=V[P[X0+P[Z0]]],b=V[P[X1+P[Z0]]],c=V[P[X0+P[Z1]]],d=V[P[X1+P[Z1]]];
    const u=xf*xf*(3-2*xf),v=zf*zf*(3-2*zf);
    return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
  };
  return (x,z,oct)=>{
    let s=0,amp=0.5,fr=1,norm=0;
    for(let o=0;o<(oct||4);o++){s+=amp*n(x*fr+o*17.3,z*fr-o*9.1);norm+=amp;amp*=0.5;fr*=2.03;}
    return s/norm;
  };
}

/** Attenue le brouillard d'un materiau (k<1 = porte plus loin). Sert a la
    perspective atmospherique : les cretes et le Convention Center restent
    lisibles, voiles de bleu, bien au-dela de la portee du brouillard normal. */
function fogScale(mat,k){
  const kk=k.toFixed(3);
  mat.onBeforeCompile=sh=>{
    sh.fragmentShader=sh.fragmentShader.replace('#include <fog_fragment>',
      THREE.ShaderChunk.fog_fragment.replace('fogDensity * fogDensity',
        '( fogDensity * '+kk+' ) * ( fogDensity * '+kk+' )'));
  };
  mat.customProgramCacheKey=()=>'fogk'+kk;
  return mat;
}

/* Emplacement du Convention Center : au-dela de l'arrivee, sur une colline
   a gauche — la destination que l'on voit grandir pendant tout le trajet. */
function kccSite(){return {s:track.sEnd+360,lat:-170};}

let terrainH=null;           // (s,lat) -> hauteur au-dessus de groundY(s)
const _tp=new THREE.Vector3();
function makeTerrainHeight(rt){
  const N=makeNoise2(rt.seed*7+3);
  const site=kccSite();
  const kp=track.point(site.s,site.lat,new THREE.Vector3()).clone();
  const sMax=track.sEnd;
  return (s,lat)=>{
    const a=Math.abs(lat);
    // couloir plat : chaussee + herbe (hw+36) + marge pour routes laterales
    const edge=halfWidthAt(track,route,clamp(s,0,sMax))+40;
    const p=track.point(s,lat,_tp);
    const x=p.x,z=p.z;
    // Amplitude propre au paysage : la ville s'etale dans une cuvette, la
    // montagne se dresse. Le relief etait le meme partout, si bien qu'une
    // route de montagne ressemblait a une route de campagne.
    const amp=paysage.relief||1;
    // collines rondes et serrees, typiques du Rwanda
    const hill=Math.pow(N(x/260,z/260,4),1.35);
    let h=smoothstep(edge,edge+95,a)*(6+92*hill)*(0.55+0.45*smoothstep(edge,edge+380,a))*amp;
    // cretes lointaines : plus hautes, plus larges
    h+=smoothstep(460,1050,a)*(50+150*N(x/620+40,z/620-11,3))*amp;
    // la colline du Convention Center : un replat qui domine la ville
    const dx=x-kp.x,dz=z-kp.z,d=Math.sqrt(dx*dx+dz*dz);
    if(d<230)h=Math.max(h*smoothstep(40,230,d),26*(1-smoothstep(55,230,d)));
    // derriere le depart, des collines ferment la vue du menu
    h+=smoothstep(-120,-520,s)*60*N(x/300,z/300,3);
    return h;
  };
}

/** Texture de parcelles : champs, rangs de the, bananeraies, haies. */
let _fieldTex=null;
function fieldTexture(){
  if(_fieldTex)return _fieldTex;
  const S=512,c=document.createElement('canvas');c.width=c.height=S;
  const g=c.getContext('2d');
  const r=mulberry32(4242);
  g.fillStyle='#5B8C47';g.fillRect(0,0,S,S);
  const cols=['#5F9A43','#4E7F3A','#6FA64B','#3F6B33','#7FA855','#8C9B4E','#6E8F3D',
              '#9A6A45','#58933F','#4A7536','#A3A75A','#3C6630'];
  // parcelles en lanieres, a la maniere des collines cultivees
  for(let i=0;i<140;i++){
    const w=30+r()*110,h=14+r()*46,x=r()*S,y=r()*S,ang=(r()-0.5)*1.2;
    g.save();g.translate(x,y);g.rotate(ang);
    const col=cols[Math.floor(r()*cols.length)];
    for(const ox of[-S,0,S])for(const oy of[-S,0,S]){   // raccord sans couture
      g.save();g.translate(ox,oy);
      g.fillStyle=col;g.fillRect(-w/2,-h/2,w,h);
      if(r()<0.35){                                       // rangs de the
        g.strokeStyle='rgba(20,40,10,0.22)';g.lineWidth=1.4;
        for(let k=-h/2+3;k<h/2;k+=4){g.beginPath();g.moveTo(-w/2,k);g.lineTo(w/2,k);g.stroke();}
      }
      g.strokeStyle='rgba(30,45,20,0.35)';g.lineWidth=2;g.strokeRect(-w/2,-h/2,w,h);  // haie
      g.restore();
    }
    g.restore();
  }
  // bosquets sombres disperses
  for(let i=0;i<260;i++){
    g.fillStyle='rgba(28,52,24,'+(0.25+r()*0.35)+')';
    const x=r()*S,y=r()*S,rr=2+r()*6;
    g.beginPath();g.arc(x,y,rr,0,7);g.fill();
  }
  _fieldTex=new THREE.CanvasTexture(c);
  _fieldTex.wrapS=_fieldTex.wrapT=THREE.RepeatWrapping;
  _fieldTex.encoding=THREE.sRGBEncoding;_fieldTex.anisotropy=4;
  _fieldTex.userData={keep:true};
  return _fieldTex;
}
let _terrainMat=null;
function terrainMaterial(){
  if(_terrainMat)return _terrainMat;
  _terrainMat=fogScale(new THREE.MeshStandardMaterial({map:fieldTexture(),vertexColors:true,
    roughness:1,metalness:0}),0.62);
  _terrainMat.userData.keep=true;
  return _terrainMat;
}
// colonnes laterales : fines pres de la route, larges vers l'horizon
const TERRAIN_LATS=(()=>{
  const L=[0,12,24,34];
  for(let a=42;a<150;a+=12)L.push(a);
  for(let a=150;a<420;a+=18)L.push(a);
  for(let a=420;a<820;a+=40)L.push(a);
  for(let a=820;a<=1300;a+=80)L.push(a);
  const out=[];
  for(let i=L.length-1;i>0;i--)out.push(-L[i]);
  return out.concat(L);
})();
function buildTerrain(rt){
  terrainH=makeTerrainHeight(rt);
  const N=makeNoise2(rt.seed*13+5);
  const mat=terrainMaterial();
  const s0=-560,s1=track.sEnd+1000,STEP=20,CHUNK=400;
  const cA=new THREE.Color(),cB=new THREE.Color();
  for(let c0=s0;c0<s1;c0+=CHUNK){
    const pos=[],col=[],uv=[],idx=[];
    let rows=0;
    const c1=Math.min(c0+CHUNK,s1);
    for(let s=c0;s<=c1+0.01;s+=STEP){
      const w=biomeAt(clamp(s,0,track.sEnd));
      for(const lat of TERRAIN_LATS){
        const a=Math.abs(lat);
        const edge=halfWidthAt(track,route,clamp(s,0,track.sEnd))+36;
        const h=terrainH(s,lat);
        // Sous l'herbe dans le couloir (pas de z-fighting) ; juste au-dessus
        // au-dela : le terrain emerge de l'herbe avant la fin du ruban, ce qui
        // efface la couture.
        const base=a<edge-3?-0.6:0.06;
        const p=track.point(s,lat,_tp);
        pos.push(p.x,groundY(s)+base+h,p.z);
        uv.push(p.x/150,p.z/150);
        // teinte : savane plus seche, sommets plus sombres, lointain bleute
        const n=N(p.x/140,p.z/140,3);
        // Une seule teinte pour tout le relief, celle du paysage. Le bruit ne
        // sert plus qu'a casser l'uniformite de quelques pour cent.
        const sol=teinteSol(paysage);
        const g=0.97+0.06*n;
        cA.setRGB(g*sol[0],g*sol[1],g*sol[2]);
        const t=clamp(h/140,0,1);
        cA.multiplyScalar(1-0.14*t);           // les sommets, legerement plus sombres
        // Recul atmospherique : discret, et repousse au-dela de l'horizon
        // proche. A 0,55 des 380 m, il posait un voile gris-bleu qui coupait
        // net le paysage en deux — c'est lui, le « rectangle » sur les collines.
        // Le brouillard de la scene fait deja ce travail, et progressivement.
        const far=smoothstep(700,1300,a);
        cA.lerp(cB.setRGB(0.74,0.82,0.93),far*0.22);
        col.push(cA.r,cA.g,cA.b);
      }
      if(rows>0){
        const n=TERRAIN_LATS.length,b=rows*n,a0=(rows-1)*n;
        for(let i=0;i<n-1;i++){
          idx.push(a0+i,a0+i+1,b+i, a0+i+1,b+i+1,b+i);
        }
      }
      rows++;
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(idx);g.computeVertexNormals();
    const m=new THREE.Mesh(g,mat);
    m.receiveShadow=true;
    const mid=track.point((c0+c1)/2,0,_tp);
    registerChunk(m,mid.x,mid.z,CHUNK*0.5+1300,2600,NO_SHADOW);
    worldGroup.add(m);
  }
}
/** Altitude du terrain sous un point (s,lat). */
function terrainY(s,lat){return groundY(s)+(terrainH?terrainH(s,lat):0);}

/* ------------------------ decor des collines -------------------------- */
function kitHeight(key){
  const parts=kitParts(key);if(!parts.length)return 1;
  let h=0;parts.forEach(p=>{p.geo.computeBoundingBox();h=Math.max(h,p.geo.boundingBox.max.y);});
  return h||1;
}
/** Pose des instances regroupees par troncon de route (visibilite geree). */
function placeKitChunked(key,items,mat,view,shadowR,chunkLen){
  const parts=kitParts(key);
  if(!parts.length||!items.length)return;
  if(!mat&&key.indexOf('nt_')===0)teinterFeuillage(parts);
  const groups={},L=chunkLen||300;            // troncons longs au loin : moins d'appels de dessin
  items.forEach(it=>{const id=Math.floor(it.s/L);(groups[id]=groups[id]||[]).push(it);});
  Object.keys(groups).forEach(id=>{
    const list=groups[id];
    let cx=0,cz=0;list.forEach(it=>{cx+=it.x;cz+=it.z;});cx/=list.length;cz/=list.length;
    let rad=0;list.forEach(it=>{rad=Math.max(rad,Math.hypot(it.x-cx,it.z-cz));});
    parts.forEach(p=>{
      const m=mat||p.mat;
      const im=new THREE.InstancedMesh(p.geo,m,list.length);
      list.forEach((it,i)=>{
        tmpM.compose(tmpV2.set(it.x,it.y,it.z),
          tmpQ.setFromEuler(new THREE.Euler(it.tilt||0,it.yaw,0)),tmpV3.set(it.sc,it.sc*(it.sy||1),it.sc));
        im.setMatrixAt(i,tmpM);
      });
      im.instanceMatrix.needsUpdate=true;
      im.userData.tag='bord:'+key;
      registerChunk(im,cx,cz,rad+20,view,shadowR||NO_SHADOW);
      worldGroup.add(im);
    });
  });
}
const NEAR_GANTRY=(s)=>track.gantryS.some(g=>Math.abs(s-g)<70);
const NO_SHADOW=-1e6;            // seuil d'ombre de registerChunk : jamais d'ombre portee

/** Bosquets, eucalyptus et villages sur les collines, de la route a l'horizon.
    Au-dela de ~60 m, le detail d'un modele du kit est invisible mais coute
    cher (une maison du kit : ~1 200 triangles). On pose donc ici des formes
    tres simples, facettees comme le reste du decor, en InstancedMesh uniques :
    7 appels de dessin pour des milliers d'elements.                        */
let _hillGeo=null;
function hillGeometries(){
  if(_hillGeo)return _hillGeo;
  const keep=g=>{g.userData.keep=true;return g;};
  _hillGeo={
    trunk:keep(new THREE.CylinderGeometry(0.1,0.16,1,5,1,true).translate(0,0.5,0)),
    crown:keep(new THREE.IcosahedronGeometry(1,0)),                  // houppe facettee
    flat:keep(new THREE.CylinderGeometry(1,0.55,1,7).translate(0,0.5,0)),  // acacia en parasol
    wall:keep(new THREE.BoxGeometry(1,1,1).translate(0,0.5,0)),
    roof:keep(new THREE.ConeGeometry(0.75,1,4).rotateY(Math.PI/4).translate(0,0.5,0)),
  };
  return _hillGeo;
}
let _hillMat=null;
function hillMaterial(){
  if(_hillMat)return _hillMat;
  _hillMat=fogScale(new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.95,metalness:0,
    flatShading:true}),0.62);
  _hillMat.userData.keep=true;
  return _hillMat;
}
function buildHillDecor(rt){
  const rnd=mulberry32(rt.seed*977+13);
  const N=makeNoise2(rt.seed*31+9);
  const D=PERF.decor;
  const sA=-300,sB=track.sEnd+900;
  const trunks=[],crowns=[],flats=[],walls=[],roofs=[];
  const M=(x,y,z,sx,sy,sz,yaw,tilt)=>new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt||0,yaw||0,(tilt||0)*0.7)),new THREE.Vector3(sx,sy,sz));
  const C=(h,var_)=>new THREE.Color(h).offsetHSL((rnd()-0.5)*0.03,(rnd()-0.5)*0.1,(rnd()-0.5)*(var_||0.08));
  const site=kccSite();
  const kp=track.point(site.s,site.lat,new THREE.Vector3()).clone();
  const nearKcc=(x,z)=>Math.hypot(x-kp.x,z-kp.z)<120;

  // 1) arbres : bosquets denses (bruit), arbres epars ailleurs
  const nTrees=Math.round(2000*D);
  for(let i=0;i<nTrees;i++){
    const s=sA+rnd()*(sB-sA);
    const side=rnd()<0.5?-1:1;
    const edge=halfWidthAt(track,route,clamp(s,0,track.sEnd))+36;
    const a=edge+8+Math.pow(rnd(),1.5)*620;
    const lat=side*a;
    const p=track.point(s,lat,tmpV);
    const forest=N(p.x/170,p.z/170,3);
    if(forest<0.52&&rnd()<0.8)continue;               // hors bosquet : clairseme
    if(nearKcc(p.x,p.z))continue;
    const y=terrainY(s,lat)-0.3;
    const w=biomeAt(clamp(s,0,track.sEnd));
    const yaw=rnd()*6.28,tilt=(rnd()-0.5)*0.1;
    if(w.savanna>0.5&&rnd()<0.75){                      // acacia : tronc fin, parasol plat
      const h=5+rnd()*3,r=3+rnd()*2;
      trunks.push([M(p.x,y,p.z,1.6,h,1.6,yaw),C(0x5B4632)]);
      flats.push([M(p.x,y+h,p.z,r,0.9+rnd()*0.5,r*(0.8+rnd()*0.3),yaw),C(0x6E8A3A,0.06)]);
    }else if(forest>0.6&&rnd()<0.6){                    // eucalyptus : haut, houppe etiree
      const h=8+rnd()*6,r=1.8+rnd()*1.2;
      trunks.push([M(p.x,y,p.z,1.4,h,1.4,yaw),C(0xB9B2A2)]);
      crowns.push([M(p.x,y+h+r*0.9,p.z,r,r*2.4,r,yaw,tilt),C(0x557A55,0.07)]);
    }else{                                              // feuillu, avocatier, manguier
      const h=2.5+rnd()*2.5,r=2.6+rnd()*2.4;
      trunks.push([M(p.x,y,p.z,1.9,h,1.9,yaw),C(0x5E4530)]);
      crowns.push([M(p.x,y+h+r*0.6,p.z,r,r*(0.75+rnd()*0.3),r,yaw,tilt),C(0x3F7334,0.09)]);
    }
  }
  // 2) villages perches et fermes isolees : murs clairs, toles colorees
  const ROOFS=[0x8E3B2A,0xA0522D,0x9AA3A8,0x7C8A92,0x2F6E8E,0xB4462E];
  const WALLS=[0xEDE6D6,0xE8DCC2,0xD9C7A6,0xF2EFE6,0xC9A27A];
  const nV=Math.round(26*D);
  for(let v=0;v<nV+Math.round(60*D);v++){
    const isolee=v>=nV;
    const s=sA+150+rnd()*(sB-sA-150);
    const side=rnd()<0.5?-1:1;
    const edge=halfWidthAt(track,route,clamp(s,0,track.sEnd))+36;
    const a=edge+45+rnd()*420;
    const nH=isolee?1:5+Math.floor(rnd()*10);
    const yaw0=rnd()*6.28;
    for(let h=0;h<nH;h++){
      const ss=s+(isolee?0:(rnd()-0.5)*90),aa=a+(isolee?0:(rnd()-0.5)*80);
      if(aa<edge+30)continue;
      const lat=side*aa;
      const p=track.point(ss,lat,tmpV);
      if(nearKcc(p.x,p.z))continue;
      const y=terrainY(ss,lat)-0.4;
      const wd=5+rnd()*4,dp=4+rnd()*3,ht=2.6+rnd()*0.9;
      const yaw=yaw0+(rnd()<0.5?0:Math.PI/2)+(rnd()-0.5)*0.4;
      walls.push([M(p.x,y,p.z,wd,ht+0.4,dp,yaw),new THREE.Color(WALLS[Math.floor(rnd()*WALLS.length)])]);
      roofs.push([M(p.x,y+ht+0.4,p.z,wd*1.12,1.3+rnd()*0.6,dp*1.12,yaw),
        new THREE.Color(ROOFS[Math.floor(rnd()*ROOFS.length)]).offsetHSL(0,0,(rnd()-0.5)*0.08)]);
    }
  }
  const g=hillGeometries(),mat=hillMaterial();
  const make=(geo,list)=>{
    if(!list.length)return;
    const im=new THREE.InstancedMesh(geo,mat,list.length);
    list.forEach(([m,c],i)=>{im.setMatrixAt(i,m);im.setColorAt(i,c);});
    im.instanceMatrix.needsUpdate=true;if(im.instanceColor)im.instanceColor.needsUpdate=true;
    im.frustumCulled=false;                    // couvre tout le parcours : un seul appel
    worldGroup.add(im);
  };
  make(g.trunk,trunks);make(g.crown,crowns);make(g.flat,flats);
  make(g.wall,walls);make(g.roof,roofs);
  buildKigaliSkyline(rt,rnd);
}

/** Silhouette de Kigali autour du Convention Center : tours et immeubles. */
function buildKigaliSkyline(rt,rnd){
  const avail=CITY_MODELS.filter(k=>MODELS[k]);
  if(!avail.length)return;
  const site=kccSite();
  const towers=avail.filter(k=>k.indexOf('tower')>=0),low=avail.filter(k=>k.indexOf('tower')<0);
  const mat=farCityMaterial();
  const place={};
  const n=Math.round(22*PERF.decor);
  const kp=track.point(site.s,site.lat,new THREE.Vector3()).clone();
  for(let i=0;i<n;i++){
    // la ville s'etale derriere et autour du dome, jamais devant : depuis
    // l'arrivee, rien ne doit masquer le Convention Center
    const s=site.s-40+rnd()*320,lat=site.lat+(rnd()-0.5)*560;
    if(Math.abs(lat)<halfWidthAt(track,route,clamp(s,0,track.sEnd))+70)continue;
    const q=track.point(s,lat,tmpV);
    if(Math.hypot(q.x-kp.x,q.z-kp.z)<92)continue;
    const tall=rnd()<0.45&&towers.length;
    const key=tall?towers[Math.floor(rnd()*towers.length)]:low[Math.floor(rnd()*low.length)];
    const p=track.point(s,lat,tmpV);
    const m=new THREE.Matrix4().compose(new THREE.Vector3(p.x,terrainY(s,lat)-0.5,p.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0,rnd()*6.28,0)),
      new THREE.Vector3(CITY_SCALE,CITY_SCALE*(tall?1+rnd()*0.4:1),CITY_SCALE));
    (place[key]=place[key]||[]).push(m);
  }
  Object.keys(place).forEach(key=>{
    const geo=cityGeometry(key);if(!geo)return;
    const im=new THREE.InstancedMesh(geo,mat,place[key].length);
    place[key].forEach((m,i)=>im.setMatrixAt(i,m));
    im.instanceMatrix.needsUpdate=true;
    const c=track.point(site.s,site.lat,tmpV);
    registerChunk(im,c.x,c.z,420,2600,NO_SHADOW);
    worldGroup.add(im);
  });
}
let _farCityMat=null;
function farCityMaterial(){
  if(_farCityMat)return _farCityMat;
  _farCityMat=fogScale(cityMaterial().clone(),0.4);
  _farCityMat.userData.keep=true;
  return _farCityMat;
}

/* --------------------- KIGALI CONVENTION CENTER ------------------------
   Le dome est une pile d'anneaux : chaque etage est une bande de verre en
   retrait, coiffee d'une corniche blanche en saillie. A la nuit tombante,
   le verre s'allume par bandes (vert, bleu, or) comme le vrai batiment.   */
let kccGlass=[];
let _kccProto=null;
function latheMerged(profiles,seg){
  // fusionne plusieurs profils de revolution en une seule geometrie
  const pos=[],nor=[];
  profiles.forEach(pts=>{
    const g=new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])),seg).toNonIndexed();
    g.computeVertexNormals();
    pos.push(...g.attributes.position.array);nor.push(...g.attributes.normal.array);
    g.dispose();
  });
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  g.userData.keep=true;
  return g;
}
function kccModel(){
  if(_kccProto)return _kccProto;
  const R=56,H=50,TIERS=9,SEG=56,FOG=0.3;
  const rOf=y=>R*Math.pow(Math.max(0,1-Math.pow(y/H,2.3)),0.5);
  const finP=[],glassP=[[],[],[]];
  const th=H/TIERS;
  for(let i=0;i<TIERS;i++){
    const y0=i*th,y1=Math.min((i+1)*th,H*0.965);
    const r0=rOf(y0),r1=rOf(y1);
    // verre : incline vers l'interieur, en retrait sous la corniche
    // (profil parcouru du haut vers le bas pour une normale exterieure)
    glassP[Math.min(2,Math.floor(i/3))].push([[Math.max(0.5,r1-1.3),y1-0.7],[Math.max(0.5,r0-0.9),y0+0.15]]);
    // corniche : lame blanche en saillie
    finP.push([[Math.max(0.5,r1-1.6),y1+0.35],[r1+1.5,y1+0.1],[r1+1.7,y1-0.35],[r1+0.2,y1-0.85]]);
  }
  const grp=new THREE.Group();
  const finMat=fogScale(new THREE.MeshStandardMaterial({color:0xF1F2EE,roughness:0.42,metalness:0.15}),FOG);
  finMat.side=THREE.DoubleSide;
  grp.add(new THREE.Mesh(latheMerged(finP,SEG),finMat));
  const glow=[0x34C46A,0x3A8FE0,0xF5C43C];          // vert, bleu, or
  kccGlass=[];
  glassP.forEach((profiles,k)=>{
    if(!profiles.length)return;
    const m=fogScale(new THREE.MeshStandardMaterial({color:0x5E7686,roughness:0.18,metalness:0.55,
      emissive:glow[k],emissiveIntensity:0.04}),FOG);
    m.side=THREE.DoubleSide;
    kccGlass.push(m);
    grp.add(new THREE.Mesh(latheMerged(profiles,SEG),m));
  });
  // sommet : petite coupole et lanterne
  const top=new THREE.Mesh(new THREE.SphereGeometry(rOf(H*0.965)+1.2,24,8,0,Math.PI*2,0,Math.PI/2),finMat);
  top.scale.y=0.35;top.position.y=H*0.965;grp.add(top);
  // socle vitre
  const podMat=fogScale(new THREE.MeshStandardMaterial({color:0xD9DDDA,roughness:0.6}),FOG);
  const pod=new THREE.Mesh(new THREE.CylinderGeometry(R+5,R+7,6,SEG),podMat);
  pod.position.y=-2.2;grp.add(pod);
  const band=new THREE.Mesh(new THREE.CylinderGeometry(R+5.2,R+5.2,2.2,SEG,1,true),kccGlass[0]||podMat);
  band.position.y=-0.6;grp.add(band);
  // hotel courbe qui enlace le dome (Radisson Blu), facades vitrees
  const facTex=facadeTexture(true);facTex.wrapS=THREE.RepeatWrapping;facTex.repeat.set(14,2);
  const hotMat=fogScale(new THREE.MeshStandardMaterial({map:facTex,color:0xDDE3E6,roughness:0.5}),FOG);
  hotMat.side=THREE.DoubleSide;podMat.side=THREE.DoubleSide;
  // L'hotel est un arc bas DERRIERE le dome (cote oppose a la route) :
  // centre de l'arc = angle 0 local, buildKCC oriente ce cote loin du joueur.
  const AL=Math.PI*0.62,A0=-AL/2,HH=17,R1=R*1.32,R2=R*1.62;
  for(const rr of[R2,R1]){
    const w=new THREE.Mesh(new THREE.CylinderGeometry(rr,rr,HH,36,1,true,A0,AL),hotMat);
    w.position.y=HH/2-2;grp.add(w);
  }
  // CylinderGeometry pose (r.sin t, r.cos t) ; RingGeometry pose (r.cos t, r.sin t) :
  // apres rotation +90 deg en X, l'arc [A0,A0+AL] correspond a [pi/2-A0-AL, pi/2-A0].
  const roof=new THREE.Mesh(new THREE.RingGeometry(R1,R2,36,1,Math.PI/2-A0-AL,AL),podMat);
  roof.rotation.x=Math.PI/2;roof.position.y=HH-2;grp.add(roof);
  // pignons qui ferment l'arc
  for(const t of[A0,A0+AL]){
    const cap=new THREE.Mesh(new THREE.BoxGeometry(R2-R1,HH,0.6),podMat);
    const rm=(R1+R2)/2;cap.position.set(rm*Math.sin(t),HH/2-2,rm*Math.cos(t));
    cap.rotation.y=t+Math.PI/2;grp.add(cap);
  }
  grp.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;
    if(o.geometry)o.geometry.userData.keep=true;
    (Array.isArray(o.material)?o.material:[o.material]).forEach(mm=>{mm.userData.keep=true;});}});
  _kccProto=grp;
  return grp;
}
function buildKCC(){
  const site=kccSite();
  const p=track.point(site.s,site.lat,new THREE.Vector3()).clone();
  const kcc=kccModel();
  if(kcc.parent)kcc.parent.remove(kcc);
  kcc.position.set(p.x,terrainY(site.s,site.lat)+0.5,p.z);
  // l'hotel (angle local 0) part a l'oppose du joueur : vu de la route, le
  // dome se detache entier, l'hotel derriere lui
  const v=track.point(track.sEnd-300,0,tmpV);
  kcc.rotation.y=Math.atan2(p.x-v.x,p.z-v.z);
  worldGroup.add(kcc);
  syncLamps();
}

/* ---------------------- arbres du bord de route -------------------------
   Ce qui borde vraiment les routes rwandaises : des alignements
   d'eucalyptus en campagne et dans les collines, des acacias en savane,
   des feuillus isoles autour des fermes. Jamais pres d'un portique (les
   panneaux et la question restent degages), jamais en ville dense.      */
function buildRoadsideTrees(rt){
  const rnd=mulberry32(rt.seed*523+29);
  const N=makeNoise2(rt.seed*61+17);
  const bag={};
  const add=(k,it)=>{if(MODELS[k])(bag[k]=bag[k]||[]).push(it);};
  const tryTree=(k,s,lat,h)=>{
    if(!MODELS[k])return;
    const pt=track.point(s,lat,tmpV);
    const sc=h/kitHeight(k);
    const r=kitRadius(k,sc)*0.45;
    if(!occFree(pt.x,pt.z,r,0.4))return;
    add(k,{s,x:pt.x,y:groundY(s)-0.1,z:pt.z,yaw:rnd()*6.28,sc});
    occAdd(pt.x,pt.z,r);
  };
  // 1) alignements d'eucalyptus : par troncons, d'un cote ou des deux
  for(let s=40;s<track.sEnd-30;s+=9){
    const w=biomeAt(s);
    if(w.city>0.3||NEAR_GANTRY(s))continue;
    const p=track.point(s,0,tmpV);
    const row=N(p.x/220,p.z/220,2);
    if(row<0.56||(w.country+w.hills)<0.4)continue;
    for(const side of[-1,1]){
      if(N(p.z/90+side*7,3.3,1)<0.42)continue;               // un cote parfois seulement
      const lat=side*(halfWidthAt(track,route,s)+6.2+rnd()*1.2);
      tryTree(rnd()<0.7?'nt_tree_tall':'nt_tree_thin',s+(rnd()-0.5)*2,lat,13+rnd()*6);
    }
  }
  // 2) arbres epars selon la region
  const n=Math.round(track.sEnd/9*PERF.decor);
  for(let i=0;i<n;i++){
    const s=30+rnd()*(track.sEnd-60);
    const w=biomeAt(s);
    if(w.city>0.4||NEAR_GANTRY(s))continue;
    if(rnd()>0.25+0.6*(w.savanna+w.country+w.hills*0.8))continue;
    const side=rnd()<0.5?-1:1;
    const lat=side*(halfWidthAt(track,route,s)+7+rnd()*(GRASS_MAX-12));
    const r=rnd();
    if(w.savanna>0.45)tryTree(r<0.75?'nt_tree_plateau':'nt_palm',s,lat,r<0.75?6+rnd()*3:7+rnd()*3);
    else if(w.hills>0.45)tryTree(r<0.5?'nt_tree_def':(r<0.8?'nt_tree_fat':'nt_tree_oak'),s,lat,7+rnd()*4);
    else tryTree(r<0.4?'nt_tree_oak':(r<0.75?'nt_tree_def':'nt_tree_fat'),s,lat,7+rnd()*5);
  }
  // modeles legers (70-220 triangles) : troncons longs = peu d'appels de dessin
  Object.keys(bag).forEach(k=>placeKitChunked(k,bag[k],null,TREE_VIEW+150,TREE_SHADOW,900));
}
/* --- stage props & actors --- */
function personMesh(shirt,scale=1){
  const grp=new THREE.Group();
  const body=new THREE.Mesh(new THREE.CylinderGeometry(0.16*scale,0.2*scale,0.62*scale,8),
    new THREE.MeshStandardMaterial({color:shirt,roughness:0.8}));
  body.position.y=0.55*scale;body.castShadow=true;
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.15*scale,8,7),
    new THREE.MeshStandardMaterial({color:0x5C3B26,roughness:0.7}));
  head.position.y=0.98*scale;head.castShadow=true;
  const legs=new THREE.Mesh(new THREE.CylinderGeometry(0.13*scale,0.15*scale,0.34*scale,8),
    new THREE.MeshStandardMaterial({color:0x2A3550,roughness:0.9}));
  legs.position.y=0.2*scale;
  grp.add(body,head,legs);
  return grp;
}
/* ============================ VEHICULES PNJ ===========================
   Les PNJ piochent dans les 4 MEMES categories : aucun autre type n'est
   autorise. Geometrie clonee depuis le kit, couleur variee via la meme
   recolorisation d'atlas que le vehicule joueur.                          */
const NPC_COLORS=[0xC8281E,0x2E6E8E,0xF2A93B,0xE8E4D8,0x3A7D44,0x8E7CC3,0x6B4A2F];
let _npcSeed=0;
function npcVehicle(id,colorHex){
  const spec=VEHICLES.find(v=>v.id===id)||VEHICLES[0];
  const src=MODELS[spec.model];
  if(!src)return cabMeshLegacy();                   // secours : ancienne boite
  const col=colorHex!=null?colorHex:NPC_COLORS[(_npcSeed++)%NPC_COLORS.length];
  const grp=new THREE.Group();
  const root=src.scene.clone(true);
  (spec.nodes.ignore||[]).forEach(n=>{
    const c=root.getObjectByName(n); if(c&&c.parent)c.parent.remove(c);
  });
  const mat=new THREE.MeshStandardMaterial({
    map:carPaintTexture(spec.paint.col0,spec.paint.col1,col),
    roughness:0.5,metalness:0.1});
  root.traverse(o=>{if(o.isMesh){o.material=mat;o.castShadow=true;}});
  grp.add(root);
  grp.updateMatrixWorld(true);
  const b=new THREE.Box3().setFromObject(grp);
  if(Math.abs(b.min.y)>0.02)root.position.y-=b.min.y; // pose au sol
  return grp;
}
// Vehicule croise a l'arret / en approche : on evite la Sport (trop typee).
function trafficVehicle(){
  const pool=['sedan','suv','van'];
  return npcVehicle(pool[(_npcSeed)%pool.length]);
}
function motoMeshLegacy(){
  const grp=new THREE.Group();
  const wg=new THREE.CylinderGeometry(0.3,0.3,0.1,10);
  const wm=new THREE.MeshStandardMaterial({color:0x14181C,roughness:0.9});
  const w1=new THREE.Mesh(wg,wm);w1.rotation.z=Math.PI/2;w1.position.set(0,0.3,0.68);
  const w2=w1.clone();w2.position.z=-0.68;
  const frame=new THREE.Mesh(new THREE.BoxGeometry(0.24,0.3,1.5),
    new THREE.MeshStandardMaterial({color:0xB33A2B,roughness:0.5,metalness:0.3}));
  frame.position.y=0.55;frame.castShadow=true;
  const rider=personMesh(0x27A03C,0.95);rider.position.set(0,0.62,-0.1);
  const helmet=new THREE.Mesh(new THREE.SphereGeometry(0.17,8,7),
    new THREE.MeshStandardMaterial({color:0xF2E9DC,roughness:0.4}));
  helmet.position.set(0,1.6,-0.1);
  const ind=new THREE.Mesh(new THREE.SphereGeometry(0.06,6,6),
    new THREE.MeshBasicMaterial({color:0xFFA000}));
  ind.position.set(0.22,0.62,-0.72);
  grp.add(w1,w2,frame,rider,helmet,ind);
  grp.userData.indicator=ind;
  return grp;
}
function cabMeshLegacy(){
  const grp=new THREE.Group();
  const body=new THREE.Mesh(new THREE.BoxGeometry(1.66,0.6,3.4),
    new THREE.MeshStandardMaterial({color:0xE8DFCC,roughness:0.4}));
  body.position.y=0.52;body.castShadow=true;
  const cab=new THREE.Mesh(new THREE.BoxGeometry(1.45,0.5,1.7),
    new THREE.MeshStandardMaterial({color:0x27313B,roughness:0.4}));
  cab.position.y=1.02;
  const wg=new THREE.CylinderGeometry(0.3,0.3,0.2,10);
  const wm=new THREE.MeshStandardMaterial({color:0x14181C});
  [[-0.75,1.05],[0.75,1.05],[-0.75,-1.05],[0.75,-1.05]].forEach(p=>{
    const w=new THREE.Mesh(wg,wm);w.rotation.z=Math.PI/2;w.position.set(p[0],0.3,p[1]);grp.add(w);
  });
  grp.add(body,cab);
  return grp;
}
function cyclistMesh(){
  const grp=new THREE.Group();
  const wg=new THREE.CylinderGeometry(0.32,0.32,0.06,10);
  const wm=new THREE.MeshStandardMaterial({color:0x14181C});
  const w1=new THREE.Mesh(wg,wm);w1.rotation.z=Math.PI/2;w1.position.set(0,0.32,0.55);
  const w2=w1.clone();w2.position.z=-0.55;
  const frame=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.34,1.1),
    new THREE.MeshStandardMaterial({color:0x2E6E8E,roughness:0.5}));
  frame.position.y=0.55;
  const rider=personMesh(0xC1633C,0.9);rider.position.set(0,0.6,0);
  const crate=new THREE.Mesh(new THREE.BoxGeometry(0.55,0.5,0.5),
    new THREE.MeshStandardMaterial({color:0x8A6B3F,roughness:0.95}));
  crate.position.set(0,1.0,-0.75);crate.castShadow=true;
  grp.add(w1,w2,frame,rider,crate);
  return grp;
}
function placeOnTrack(obj,s,lat,yawOffset=0){
  const p=track.point(s,lat,tmpV);
  obj.position.copy(p);
  const t=track.tangent(s,tmpV3);
  obj.rotation.y=Math.atan2(t.x,t.z)+yawOffset;
}
function stubPos(s,side){
  return track.point(s,side*(halfWidthAt(track,route,s)+9),tmpV).clone();
}
function sideRoadStub(s,side){
  const r=track.right(s,tmpV2).clone();
  const p=stubPos(s,side);
  const stub=new THREE.Mesh(new THREE.PlaneGeometry(18,7),
    new THREE.MeshStandardMaterial({color:COL.asphalt,roughness:0.94}));
  stub.rotation.x=-Math.PI/2;
  stub.rotation.z=Math.atan2(r.x,r.z)+Math.PI/2;
  stub.position.copy(p);stub.position.y+=0.005;
  stub.receiveShadow=true;
  worldGroup.add(stub);
}
// Reserve les emprises des amenagements de buildStages() (rues secondaires,
// rond-point, ecole) AVANT de semer arbres/batiments/herbe, sinon la vegetation
// posee en premier ignore ces zones et finit plantee sur l'asphalte.
function reserveStageZones(rt){
  rt.questions.forEach((q,i)=>{
    const gS=track.gantryS[i];
    if(q.stage==='sidestreet'){const p=stubPos(gS-30,1);occAdd(p.x,p.z,10);}
    if(q.stage==='sideroad'){const p=stubPos(gS-25,1);occAdd(p.x,p.z,10);}
    if(q.stage==='stopjunction'){const p1=stubPos(gS+20,1),p2=stubPos(gS+20,-1);occAdd(p1.x,p1.z,10);occAdd(p2.x,p2.z,10);}
    if(q.stage==='rightjunction'){const p=stubPos(gS+15,1);occAdd(p.x,p.z,10);}
    if(q.stage==='roundabout'){const p=track.point(gS+70,-30,tmpV);occAdd(p.x,p.z,15);}
    if(q.stage==='school'){const p=track.point(gS+40,halfWidthAt(track,rt,gS+40)+14,tmpV);occAdd(p.x,p.z,9);}
  });
}
function buildStages(rt){
  rt.questions.forEach((q,i)=>{
    const gS=track.gantryS[i];
    if(q.stage==='zebra'||q.stage==='school'){
      const hw=halfWidthAt(track,rt,gS+26);
      const kids=q.stage==='zebra'?3:2;
      for(let k=0;k<kids;k++){
        const child=personMesh([0x2E6E8E,0xF2A93B,0xC1633C][k%3],0.62);
        placeOnTrack(child,gS+24+k*0.9,hw+0.9+k*0.55,Math.PI/2);
        child.userData.bob=Math.random()*6.28;
        actors.push({type:'child',mesh:child});
        worldGroup.add(child);
      }
    }
    if(q.stage==='sidestreet'){sideRoadStub(gS-30,1);addSign('noentry',gS-31,halfWidthAt(track,rt,gS-31)+3.4);}
    if(q.stage==='sideroad'){
      sideRoadStub(gS-25,1);
      const cab=trafficVehicle();
      placeOnTrack(cab,gS-25,halfWidthAt(track,rt,gS-25)+5.5,-Math.PI/2);
      worldGroup.add(cab);
    }
    if(q.stage==='motomerge'){
      const m=npcVehicle('sport');m.position.set(0,-80,0);
      worldGroup.add(m);
      actors.push({type:'motomerge',mesh:m,gS,active:false});
    }
    if(q.stage==='roundabout'){
      const p=track.point(gS+70,-30,tmpV).clone();
      const disc=new THREE.Mesh(new THREE.CylinderGeometry(11,11.5,0.9,24),
        new THREE.MeshStandardMaterial({color:0x4E8A44,roughness:1}));
      disc.position.set(p.x,p.y,p.z);
      const ring=new THREE.Mesh(new THREE.TorusGeometry(13.5,1.1,8,26),
        new THREE.MeshStandardMaterial({color:COL.asphalt,roughness:0.95}));
      ring.rotation.x=Math.PI/2;ring.position.set(p.x,p.y+0.1,p.z);
      const hedge=new THREE.Mesh(new THREE.TorusGeometry(8,0.8,8,22),
        new THREE.MeshStandardMaterial({color:0x37703F,roughness:1}));
      hedge.rotation.x=Math.PI/2;hedge.position.set(p.x,p.y+0.9,p.z);
      const flowers=new THREE.Mesh(new THREE.CylinderGeometry(3.4,3.6,1.3,16),
        new THREE.MeshStandardMaterial({color:0xC65A8A,roughness:0.9}));
      flowers.position.set(p.x,p.y+0.8,p.z);
      worldGroup.add(disc,ring,hedge,flowers);
    }
    if(q.stage==='school'){
      // small school building
      const p=track.point(gS+40,halfWidthAt(track,rt,gS+40)+14,tmpV).clone();
      const sc=new THREE.Mesh(new THREE.BoxGeometry(14,4,7),
        new THREE.MeshStandardMaterial({color:0xF5EEDC,roughness:0.9}));
      sc.position.set(p.x,p.y+1.7,p.z);sc.castShadow=true;
      const rf=new THREE.Mesh(new THREE.BoxGeometry(15,0.5,8),
        new THREE.MeshStandardMaterial({color:0x2E6E8E,roughness:0.7}));
      rf.position.set(p.x,p.y+4,p.z);
      worldGroup.add(sc,rf);
    }
    if(q.stage==='cyclist'){
      const cy=cyclistMesh();
      worldGroup.add(cy);
      actors.push({type:'cyclist',mesh:cy,gS,s:gS-120,lat:0});
    }
    if(q.stage==='stopjunction'){
      sideRoadStub(gS+20,1);sideRoadStub(gS+20,-1);
      const cab=trafficVehicle();
      placeOnTrack(cab,gS+20,-(halfWidthAt(track,rt,gS+20)+6),Math.PI/2);
      worldGroup.add(cab);
    }
    if(q.stage==='rightjunction'){
      sideRoadStub(gS+15,1);
      const m=npcVehicle('sport');m.position.set(0,-80,0);
      worldGroup.add(m);
      actors.push({type:'rightmoto',mesh:m,gS,t:0});
    }
  });
  // ambient moto cruising ahead
  const amb=npcVehicle('sedan');worldGroup.add(amb);
  actors.push({type:'ambient',mesh:amb,s:140,lane:0});
}
/* --- POUSSIERE : bouffees de latérite soulevees par les roues arriere --- */
let dustIM=null,dustPuffs=[],dustT=0,_dustTex=null;
function puffTexture(){
  if(_dustTex)return _dustTex;
  const c=document.createElement('canvas');c.width=c.height=64;
  const g=c.getContext('2d');
  const gr=g.createRadialGradient(32,32,1,32,32,31);
  gr.addColorStop(0,'rgba(214,168,124,0.95)');
  gr.addColorStop(0.45,'rgba(198,148,104,0.42)');
  gr.addColorStop(1,'rgba(190,140,96,0)');
  g.fillStyle=gr;g.fillRect(0,0,64,64);
  _dustTex=new THREE.CanvasTexture(c);
  return _dustTex;
}
const DUST_N=26;
function buildDust(){
  if(dustIM)return;
  // Melange normal, pas additif : en additif la poussiere claire vire au halo
  // lumineux sur l'asphalte sombre et se lit comme une tache, pas comme de la terre.
  const mat=new THREE.MeshBasicMaterial({map:puffTexture(),transparent:true,depthWrite:false,
    opacity:0.34,fog:true});
  dustIM=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),mat,DUST_N);
  dustIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dustIM.frustumCulled=false;dustIM.renderOrder=2;
  for(let i=0;i<DUST_N;i++){
    dustPuffs.push({life:0,dur:1,x:0,y:-999,z:0,vy:0,sc:1,rot:0});
    dustIM.setColorAt(i,_c1.setScalar(0));
  }
  scene.add(dustIM);                                        // sur la scene : survit aux changements de route
}
function updateDust(dt,time){
  if(!dustIM)return;
  const driving=G.state==='drive'&&G.speed>3;
  dustT-=dt;
  if(driving&&dustT<=0){
    dustT=0.085-Math.min(0.05,G.speed/CRUISE*0.045);        // plus vite = plus dense
    const p=carGroup.position,t=track.tangent(G.s,tmpV3);
    const rv=tmpV2.set(-t.z,0,t.x).normalize();
    const puff=dustPuffs.find(d=>d.life<=0);
    if(puff){
      const side=Math.random()<0.5?-0.78:0.78;
      puff.x=p.x-t.x*2.1+rv.x*side;
      puff.y=p.y+0.16;
      puff.z=p.z-t.z*2.1+rv.z*side;
      puff.vy=0.35+Math.random()*0.4;
      puff.dur=0.55+Math.random()*0.4;
      puff.life=puff.dur;
      puff.sc=0.5+Math.random()*0.4;
      puff.rot=Math.random()*6.28;
    }
  }
  let any=false;
  for(let i=0;i<DUST_N;i++){
    const d=dustPuffs[i];
    if(d.life<=0){tmpM.makeScale(0,0,0);dustIM.setMatrixAt(i,tmpM);continue;}
    any=true;
    d.life-=dt;
    const k=1-clamp(d.life/d.dur,0,1);                      // 0 = neuf, 1 = dissipe
    d.y+=d.vy*dt;d.vy*=0.94;
    const sc=d.sc*(1+k*2.6);
    tmpQ.copy(camera.quaternion);                           // billboard face camera
    tmpM.compose(tmpV.set(d.x,d.y,d.z),tmpQ,tmpV3.set(sc,sc,sc));
    dustIM.setMatrixAt(i,tmpM);
    const a=Math.sin(Math.PI*Math.min(1,k*1.25));           // apparait puis s'efface
    dustIM.setColorAt(i,_c1.setRGB(a,a*0.86,a*0.72));      // terre de laterite, jamais blanc pur
  }
  dustIM.visible=any;
  dustIM.instanceMatrix.needsUpdate=true;
  if(dustIM.instanceColor)dustIM.instanceColor.needsUpdate=true;
}
function buildFxPools(){
  buildDust();
  chevrons=[];
  const shape=new THREE.Shape();
  shape.moveTo(-0.9,-0.5);shape.lineTo(0,0.5);shape.lineTo(0.9,-0.5);
  shape.lineTo(0.9,-0.05);shape.lineTo(0,0.95);shape.lineTo(-0.9,-0.05);shape.closePath();
  const geo=new THREE.ShapeGeometry(shape);
  for(let i=0;i<6;i++){
    const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:0x51E87C,transparent:true,opacity:0,side:THREE.DoubleSide}));
    m.rotation.x=-Math.PI/2;
    worldGroup.add(m);chevrons.push(m);
  }
  rippleMesh=new THREE.Mesh(new THREE.RingGeometry(0.8,1.25,32),
    new THREE.MeshBasicMaterial({color:0xFF4A3A,transparent:true,opacity:0,side:THREE.DoubleSide}));
  rippleMesh.rotation.x=-Math.PI/2;
  worldGroup.add(rippleMesh);
}

/* ============================== GAME STATE ============================== */
const G={
  state:'boot',       // boot | menu | lang | drive | results
  s:8, speed:0, lane:1, lateral:0, latVel:{v:0},
  targetSpeed:0, speedTarget:SPD_NORMAL, surge:0, hearts:3, score:0, streak:0, bestStreak:0,
  correct:0, answered:0, catStats:{},
  qActive:-1, qLocked:[], timeScale:1, dilateT:0,
  paused:false, countdown:0,
  camPos:V3(), camVel:[{v:0},{v:0},{v:0}], camFov:CFG.cam.chaseFov, fovVel:{v:0},
  camRoll:0, rollVel:{v:0}, fovKickT:0, menuT:0, playT:0, endT:0, finished:false,
  rehearsalDone:false, moodTarget:0, laneCount:2, prevLat:0, braking:0, shake:0,
  timeLeft:0, endReason:null, accelT:0, brakeT:0,
  tutorialActive:false, tutStep:null, tutSteerCount:0, tutQShown:false, tutAnswered:false,
  levelUp:false,
};
function resetRun(){
  G.s=8;G.speed=0;G.lateral=laneOffset(1,2);G.lane=1;G.latVel.v=0;
  const mc=modeCfg();
  G.targetSpeed=0;G.speedTarget=SPD_NORMAL;G.surge=0;G.score=0;G.streak=0;G.bestStreak=0;
  G.hearts=mc.hearts;G.timeLeft=mc.time;G.endReason=null;
  buildHearts(mc.hearts);
  showTimerHud(mc.time>0);
  showTouchPad(true);
  G.correct=0;G.answered=0;G.catStats={};G.qActive=-1;
  G.qLocked=route.questions.map(()=>false);
  G.timeScale=1;G.dilateT=0;G.fovKickT=0;G.playT=0;G.endT=0;G.finished=false;
  G.paused=false;G.countdown=0;G.braking=0;G.shake=0;inputAccel=inputBrake=false;
  G.accelT=0;G.brakeT=0;
  FX.punch=0;
  G.rehearsalDone=false;G.prevLat=G.lateral;
  // camera snaps straight to the chase position (no transient from the origin)
  const p0=track.point(G.s,G.lateral,tmpV).clone();
  const t0=track.tangent(G.s,tmpV3).clone();
  G.camPos.copy(p0).addScaledVector(t0,-CFG.cam.chaseDist);
  G.camPos.y=p0.y+CFG.cam.chaseH;
  G.camVel.forEach(v=>v.v=0);G.camFov=CFG.cam.chaseFov;G.fovVel.v=0;
  gantryPanels.forEach(gp=>{gp.shown=false;gp.locked=false;gp.choix=undefined;
    gp.panels.forEach(p=>{p.mesh.material.opacity=0;drawPanel(p.canvas,p.letter,gp.q.opts[gp.panels.indexOf(p)][LANG],null);p.tex.needsUpdate=true;});});
  updateHearts();updateScore();
  // nouvelle manche : les minuteurs de la precedente n'ont plus d'effet
  G.manche=(G.manche||0)+1;
  _apresLecon=null;clearTimeout(lessonTimer);lessonTimer=null;
  clearTimeout(_rubanT);_rubanT=null;
  _qoptsI=-1;_qoptsVoie=-1;
  montrerRuban(false);
  $('lesson').classList.remove('show');
}

/* ============================== UI HELPERS ============================== */
function buildHearts(max){
  const box=$('hearts');
  box.innerHTML='';
  if(!max){                                                 // mode sans echec : dire « illimite »
    const inf=document.createElement('div');
    inf.className='heart infinite';inf.textContent='\u221E';
    box.appendChild(inf);
  }else{
    for(let i=0;i<max;i++){const d=document.createElement('div');d.className='heart';box.appendChild(d);}
  }
  box.style.display='flex';
}
function updateHearts(){
  const hs=$('hearts').children;
  if(hs.length===1&&hs[0].classList.contains('infinite'))return;
  for(let i=0;i<hs.length;i++)hs[i].classList.toggle('lost',i>=G.hearts);
}
/* Chrono : appele a chaque image en contre la montre. On ne touche au DOM
   que si l'affichage change vraiment — sinon c'est 60 ecritures par seconde
   pour un texte identique 59 fois sur 60. */
let _tmTxt='',_tmLow=null,_tmSec=-1;
function updateTimerHud(force){
  const t=Math.max(0,G.timeLeft||0);
  const txt=Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
  const low=modeCfg().time>0&&t<=10;
  if(force||txt!==_tmTxt){
    _tmTxt=txt;
    $('timerval').textContent=txt;
    $('ft_val').textContent=txt;
  }
  if(force||low!==_tmLow){
    _tmLow=low;
    $('timerbox').classList.toggle('low',low);
    $('floattimer').classList.toggle('low',low);
  }
}
/* Affiche ou masque les deux chronos. Hors contre la montre on retire aussi
   l'etat « low » : sinon son animation continuait de tourner indefiniment
   sur une boite invisible. */
/* Les commandes tactiles ne s'affichent qu'au volant. On ne se repose pas
   sur l'opacite de l'ATH : pendant son fondu de 1,1 s elles restaient
   visibles par-dessus le menu. */
function showTouchPad(on){
  const pad=$('touchpad');
  if(!pad||!TOUCH)return;
  pad.hidden=!on;
  if(!on)releaseTouchControls();
}
function showTimerHud(on){
  $('timerbox').classList.toggle('show',on);
  // Le chrono flottant suivait la voiture et ondulait (ftfloat) : illisible
  // et en double avec la puce fixe du coin. Seule la puce reste affichee.
  $('floattimer').classList.remove('show');
  $('hearts').classList.toggle('withtimer',on);   // evite le chevauchement chrono/vies
  _tmTxt='';_tmLow=null;_tmSec=Math.ceil(Math.max(0,G.timeLeft||0));
  updateTimerHud(true);
}
// Sortie de course unique : arrivee, chrono ecoule ou vies epuisees.
function endRun(reason){
  if(G.finished)return;
  G.finished=true;G.endReason=reason;
  G.targetSpeed=0;G.speedTarget=0;
  /* Ecran de fin differe : il ne doit s'ouvrir que pour CETTE course. Sans le
     jeton de manche, une partie relancee dans la seconde et demie (menu puis
     nouveau mode) recevait l'ecran de la precedente : etat 'results' en
     pleine conduite, les changements de voie etaient ignores. */
  const manche=G.manche;
  const siToujours=f=>()=>{if(G.manche===manche&&G.state==='drive')f();};
  if(G.tutorialActive){setTimeout(siToujours(showTutorialComplete),1200);return;}
  if(reason==='time'){G.shake=1;FX.punch=0.5;toast(T('timeUp'));}
  else if(reason==='hearts'){G.shake=1;FX.punch=0.5;toast(T('noLives'));}
  setTimeout(siToujours(showResults),1500);
}
function updateScore(){
  $('score').textContent=G.score;
  $('streak').textContent=G.streak>1?('✦ '+G.streak+' '+T('streakHud')):'';
}
function toast(t){
  $('toast').textContent=t;$('toast').classList.add('show');
  clearTimeout(toast._t);toast._t=setTimeout(()=>$('toast').classList.remove('show'),1800);
}
let lessonTimer=null;
/* Duree minimale de lecture d'une correction avant la question suivante. */
const LECON_MIN=3000;
let _leconDebut=0;
function correctionRecente(){
  return $('lesson').classList.contains('show')&&performance.now()-_leconDebut<LECON_MIN;
}
function showLesson(q){
  if(!modeCfg().lessons)return;                             // Contre la montre / Survie : pas de pause pedagogique
  const img=$('lessonimg');
  const lsrc=questionImageSrc(q);
  if(lsrc){img.src=lsrc;img.style.display='block';}
  else img.style.display='none';
  // Sur telephone, la correction occupait le tiers de l'ecran : on y montre
  // la version courte quand elle existe (anglais / francais ; le kinyarwanda
  // est deja court). Sur ordinateur, le texte complet reste.
  const court=MOBILE&&q.lessonCourt&&q.lessonCourt[LANG];
  const txt=court||(q.lesson?q.lesson[LANG]||q.lesson.en:(T('correctIs')+' '+q.opts[q.correct][LANG]));
  $('lessontxt').textContent=txt;
  /* Duree proportionnelle a la longueur du texte. Elle valait 3 secondes pour
       toutes les corrections, de « Feu rouge : arret absolu » a des
       explications de deux cents caracteres : on n'avait pas fini de lire que
       l'encart disparaissait. Plafonnee a 10 s pour ne pas mordre sur la
       question suivante. */
    const duree=Math.min(10000,4500+txt.length*45);
    const bar=$('lessonbar');bar.style.transition='none';bar.style.transform='scaleX(1)';
  requestAnimationFrame(()=>{bar.style.transition='transform '+(duree/1000)+'s linear';bar.style.transform='scaleX(0)';});
    $('lessonskip').textContent=T('skipLesson');
  $('lesson').classList.add('show');
  _leconDebut=performance.now();
  clearTimeout(lessonTimer);
  lessonTimer=setTimeout(fermerLecon,duree);
  }
  /** Ferme la correction tout de suite. Le chronometre est annule pour qu'il ne
      vienne pas la refermer une seconde fois sur la correction suivante. */
  function fermerLecon(){
    clearTimeout(lessonTimer);lessonTimer=null;
    $('lesson').classList.remove('show');
    if(_apresLecon){const f=_apresLecon;_apresLecon=null;f();}
}

/* ============================ QUESTION FLOW ============================= */

/* Affiche ou masque le bandeau de question, et PUBLIE SA HAUTEUR.

   Le bandeau est ancre en haut de l'ecran et sa hauteur depend de la longueur
   de l'enonce. Les vies, le score et la serie vivaient sur cette meme ligne :
   sur un telephone de 375 px ils etaient integralement recouverts pendant
   toute la partie, et sur grand ecran un enonce assez long produisait le meme
   effet. L'ATH se range desormais sous le bandeau, en lisant --ribbon-h.

   La mesure attend une image : interrogee dans la foulee du changement de
   classe, la boite n'a pas encore sa taille definitive.                      */
function montrerRuban(oui){
  const r=$('ribbon');
  if(!r)return;
  r.classList.toggle('show',!!oui);
  requestAnimationFrame(()=>{
    // offsetHeight et non getBoundingClientRect() : le bandeau descend par une
    // transition sur `transform`, et une image apres l'ajout de la classe il
    // est encore au-dessus de l'ecran. Son rectangle a donc un bas NEGATIF, et
    // l'ATH restait a sa place d'origine, sous le bandeau. La hauteur de mise
    // en page, elle, ignore les transformations.
    const h=oui?r.offsetHeight:0;
    document.documentElement.style.setProperty('--ribbon-h',Math.max(0,h)+'px');
  });
}
let fxChevronT=-1,fxRippleT=-1,fxLane=0,fxGS=0;

/* Distance a laquelle une question apparait avant son portique.

   Elle etait la meme pour toutes : 200 m. Or la banque va de « Que signifie un
   feu rouge ? » a des enonces de deux cent cinquante caracteres sur les
   bandages de roues. A vitesse de croisiere, 200 m font une quinzaine de
   secondes — large pour la premiere, trop juste pour la seconde, qu'on
   atteignait sans avoir fini de lire.

   On allonge donc la distance avec la longueur du texte. Le plafond n'est pas
   arbitraire : au-dela de qSpacing - 15, la question suivante s'afficherait
   avant qu'on ait passe le portique precedent.                               */
function distanceLecture(q){
  const texte=(q&&q.q&&(q.q[LANG]||q.q.en))||'';
  const sup=Math.max(0,texte.length-80)*0.26;      // ~1 m par 4 caracteres
  return Math.min(CFG.ribbonDist+sup,CFG.qSpacing-15);
}
/* Minuteur qui range le bandeau apres une reponse. Il etait anonyme : sur un
   enonce long, la question suivante s'affiche 15 m seulement apres le
   portique, et au-dela de ~60 km/h ce minuteur (0,9 s) cachait la NOUVELLE
   question. Il est maintenant annule des qu'une question s'affiche. */
let _rubanT=null;
function afficherQuestion(i){
  const gp=gantryPanels[i];
  gp.shown=true;
  clearTimeout(_rubanT);_rubanT=null;
  // la correction de la question precedente ne doit pas rester a cote de
  // celle-ci : elle semblerait lui appartenir
  if($('lesson').classList.contains('show'))fermerLecon();
  const q=gp.q;
  $('qnum').textContent=T('question')+' '+(i+1)+' / '+route.questions.length;
  $('qtext').textContent=q.q[LANG]||q.q.en;
  // panneau illustre : les questions qui disent "ce panneau" doivent le montrer
  const qimg=$('qsign'),qsrc=questionImageSrc(q);
  if(qsrc){qimg.src=qsrc;qimg.style.display='block';}
  else qimg.style.display='none';
  remplirReponsesBandeau(i);
  montrerRuban(true);
}
/* Reponses recopiees dans le bandeau (telephone). Sur un petit ecran les
   portiques sont trop petits pour etre lus : environ 4 px de texte en
   paysage, 5 a 7 px pour les voies extremes en portrait. On affiche donc les
   memes options dans le bandeau, dans l'ordre des voies (A = voie de gauche),
   et la voie ou roule la voiture y est surlignee. Sur ordinateur aussi : les
   reponses longues y tombaient a 2-7 px sur le portique. */
let _qoptsI=-1,_qoptsVoie=-1;
function remplirReponsesBandeau(i){
  const box=$('qopts');
  if(!box)return;
  const gp=gantryPanels[i],q=gp.q;
  _qoptsI=i;_qoptsVoie=-1;
  box.textContent='';
  for(let l=0;l<q.lanes;l++){
    const d=document.createElement('div');
    d.className='qopt';
    const b=document.createElement('b');b.textContent=String.fromCharCode(65+l);
    const t=document.createElement('span');t.textContent=q.opts[l][LANG]||q.opts[l].en;
    d.append(b,t);
    // paysage : largeur de colonne proportionnelle au texte (voir CSS)
    d.style.setProperty('--g',Math.max(40,t.textContent.length));
    // apres la reponse : memes couleurs que les portiques (juste / faux)
    if(gp.choix!==undefined)d.classList.add(l===q.correct?'ok':(l===gp.choix?'ko':'off'));
    box.appendChild(d);
  }
  // reponses longues : une colonne pleine largeur (portrait), plus compact
  box.classList.toggle('long',q.opts.some(o=>(o[LANG]||o.en||'').length>38));
  suivreVoieBandeau();
  ajusterBandeau();
}
/* Les enonces et options les plus longs (kinyarwanda surtout) faisaient
   monter le bandeau jusqu'aux trois quarts de l'ecran. On reduit le texte
   pas a pas (--fit) jusqu'a ce qu'il tienne dans la moitie de la hauteur,
   sans descendre sous 12 px (plancher fixe dans le CSS). */
function ajusterBandeau(){
  const r=$('ribbon'),box=$('qopts');
  if(!r||!box)return;
  r.style.setProperty('--fit','1');
  if(getComputedStyle(box).display==='none')return;
  const maxH=innerHeight*0.5;
  for(let f=0.94;r.offsetHeight>maxH&&f>0.6;f-=0.06)r.style.setProperty('--fit',f.toFixed(2));
}
// rotation du telephone / redimensionnement : la place disponible change
addEventListener('resize',()=>{
  if(_qoptsI>=0&&$('ribbon').classList.contains('show')){ajusterBandeau();montrerRuban(true);}
});
// surligne la voie de la voiture ; ne touche au DOM que si elle change
function suivreVoieBandeau(){
  if(_qoptsI<0)return;
  const gp=gantryPanels[_qoptsI];
  if(!gp||gp.locked)return;
  const v=clamp(G.lane,0,gp.q.lanes-1);
  if(v===_qoptsVoie)return;
  _qoptsVoie=v;
  const kids=$('qopts').children;
  for(let l=0;l<kids.length;l++)kids[l].classList.toggle('ici',l===v);
}
/* Changement de langue en pleine course (reglages de la pause) : le bandeau
   gardait l'enonce dans l'ancienne langue, et les portiques deja repondus
   perdaient leurs couleurs juste / faux. */
function rafraichirLangueQuestions(){
  gantryPanels.forEach((gp,i)=>{
    gp.panels.forEach((p,l)=>{
      const st=gp.choix===undefined?null:(l===gp.q.correct?'correct':(l===gp.choix?'wrong':null));
      drawPanel(p.canvas,p.letter,gp.q.opts[l][LANG],st);p.tex.needsUpdate=true;
    });
  });
  if($('ribbon').classList.contains('show')){
    let i=-1;gantryPanels.forEach((gp,k)=>{if(gp.shown)i=k;});
    if(i>=0){
      $('qnum').textContent=T('question')+' '+(i+1)+' / '+route.questions.length;
      $('qtext').textContent=gantryPanels[i].q.q[LANG]||gantryPanels[i].q.q.en;
    }
    if(_qoptsI>=0){remplirReponsesBandeau(_qoptsI);montrerRuban(true);}
  }
}
function updateQuestions(prevS){
  const qi=activeQuestionAt(track,G.s);
  // panel + ribbon appearance
  for(let i=0;i<gantryPanels.length;i++){
    const gp=gantryPanels[i];
    if(!gp.shown&&G.s>=gp.gS-distanceLecture(gp.q)){
      /* Une correction vient de s'ouvrir : la question suivante attend qu'elle
         ait ete lue (LECON_MIN, ou « Passer »). Sans cela, une question longue
         apparaissant 15 m apres le portique precedent refermait la correction
         au bout de 0,3 s. L'attente cesse quoi qu'il arrive a 60 % de la
         distance de lecture, pour laisser le temps de lire la question. */
      const attendre=correctionRecente()&&G.s<gp.gS-distanceLecture(gp.q)*0.6;
      if(!attendre)afficherQuestion(i);
    }
    // fade panels in
    if(gp.shown&&!gp.locked){
      gp.panels.forEach(p=>{p.mesh.material.opacity=Math.min(1,p.mesh.material.opacity+0.03);});
    }
    /* Verrouillage : des que la voiture a DEPASSE le portique. Ce n'est plus
       un franchissement entre deux images (prevS < gS <= s) : une question
       ne peut donc pas etre sautee, quel que soit le pas d'une image. */
    if(!gp.locked&&G.s>=gp.gS){
      if(!gp.shown)afficherQuestion(i);
      gp.locked=true;
      lockAnswer(i);
    }
  }
  suivreVoieBandeau();
  if(qi<0&&$('ribbon').classList.contains('show')&&gantryPanels.every(gp=>!gp.shown||gp.locked)){
    const anyNear=gantryPanels.some(gp=>gp.shown&&G.s<gp.gS+30);
    if(!anyNear)montrerRuban(false);
  }
  G.qActive=qi;
}
function lockAnswer(i){
  const gp=gantryPanels[i],q=gp.q;
  const chosen=clamp(G.lane,0,q.lanes-1);
  gp.choix=chosen;                                   // garde pour un changement de langue
  if(_qoptsI===i)remplirReponsesBandeau(i);          // couleurs juste / faux dans le bandeau
  const ok=chosen===q.correct;
  G.answered++;
  if(ok)ErrorBook.hit(q); else ErrorBook.miss(q);
  // progression du compte : XP a la bonne reponse, compteurs dans les deux cas
  if(!G.tutorialActive){
    if(ok){ if(Progress.bonneReponse())G.levelUp=true; }
    else Progress.mauvaiseReponse();
  }
  if(!G.catStats[q.cat])G.catStats[q.cat]={n:0,ok:0};
  G.catStats[q.cat].n++;
  gp.panels.forEach((p,l)=>{
    const st=l===q.correct?'correct':(l===chosen?'wrong':null);
    drawPanel(p.canvas,p.letter,q.opts[l][LANG],st);
    p.tex.needsUpdate=true;
  });
  setTimeout(()=>{gp.panels.forEach(p=>{p.mesh.material.opacity=0;});},2600);
  fxLane=chosen;fxGS=gp.gS;
  if(ok){
    G.correct++;G.catStats[q.cat].ok++;
    G.streak++;G.bestStreak=Math.max(G.bestStreak,G.streak);
    G.score+=100+20*Math.max(0,G.streak-1);
    G.surge=1;G.fovKickT=0.4;
    FX.punch=0.55;                                          // flash lumineux de reussite
    const mcOk=modeCfg();
    if(mcOk.time>0&&mcOk.bonusOk>0){G.timeLeft+=mcOk.bonusOk;updateTimerHud();toast('+'+mcOk.bonusOk+'s');}
    fxChevronT=0;
    AudioSys.arpeggio(G.streak);
  }else{
    G.streak=0;
    const mcBad=modeCfg();
    if(mcBad.hearts>0&&G.hearts>0){G.hearts--;updateHearts();
      const h=$('hearts').children[G.hearts];if(h){h.classList.add('pulse');setTimeout(()=>h.classList.remove('pulse'),600);}}
    if(mcBad.time>0&&mcBad.penaltyBad>0){G.timeLeft=Math.max(0,G.timeLeft-mcBad.penaltyBad);updateTimerHud();toast('-'+mcBad.penaltyBad+'s');}
    fxRippleT=0;
    G.shake=0.85;FX.punch=0.35;                             // secousse d'impact
    AudioSys.wrong();
    $('game').classList.add('desat');
    setTimeout(()=>$('game').classList.remove('desat'),650);
    showLesson(q);
    // Survie/Voyage : plus de vies -> la course s'arrete
    if(mcBad.hearts>0&&G.hearts<=0)setTimeout(()=>endRun('hearts'),700);
  }
  updateScore();
  clearTimeout(_rubanT);
  _rubanT=setTimeout(()=>{
    _rubanT=null;
    if(!gantryPanels.some(g=>g.shown&&!g.locked))montrerRuban(false);
  },900);
  // derniere question : fin de la course apres le retour (voir finApresDerniere)
  if(i===gantryPanels.length-1)finApresDerniere(ok);
}

/* Fin de course apres la derniere question (Voyage, Entrainement, tutoriel).

   La course ne s'arretait qu'une fois la voiture arrivee 240 m apres le
   dernier portique, a l'arret : il fallait encore rouler une vingtaine de
   secondes apres la question 10. Desormais : retour de la reponse (la
   correction si elle est fausse, le temps de la lire ou « Passer »), puis
   resultats. Les autres modes gardent leur fin propre : chrono, vie unique,
   examen de 20 questions, revision. */
let _apresLecon=null;
function finApresDerniere(ok){
  const m=modeCfg();
  if(!(gameMode==='journey'||gameMode==='zen'||G.tutorialActive))return;
  const manche=G.manche;
  const finir=()=>{if(G.manche===manche&&!G.finished)endRun('finish');};
  if(!ok&&m.lessons&&$('lesson').classList.contains('show'))
    _apresLecon=()=>setTimeout(finir,400);         // apres la correction
  else setTimeout(finir,1600);                       // le temps de voir le resultat
}

/* ====================== COLLISIONS AVEC LE TRAFIC =======================
   On compare des positions monde plutot que des couples (abscisse, ecart
   lateral) : chaque type d'acteur est place differemment (le motard du
   carrefour, lui, n'a meme pas d'abscisse), une distance dans le plan XZ
   marche pour tous sans bookkeeping fragile. */
const CRASH_TYPES={ambient:1,motomerge:1,rightmoto:1,cyclist:1};
const CRASH_R=2.5;                      // demi-longueur voiture + demi-largeur cible
let crashCool=0;
function updateCollisions(dt){
  if(crashCool>0){crashCool-=dt;return;}
  if(G.state!=='drive'||G.finished||G.paused||G.countdown>0)return;
  if(G.tutorialActive)return;            // le tutoriel enseigne, il ne punit pas
  const px=carGroup.position.x,pz=carGroup.position.z;
  for(const a of actors){
    if(!CRASH_TYPES[a.type]||!a.mesh||!a.mesh.visible)continue;
    if(a.type==='motomerge'&&!a.active)continue;
    const dx=a.mesh.position.x-px,dz=a.mesh.position.z-pz;
    if(dx*dx+dz*dz<CRASH_R*CRASH_R){
      crash();
      if(a.type==='ambient')a.fuite=true;   // repart devant : pas deux chocs avec la meme voiture
      return;
    }
  }
}
function crash(){
  crashCool=1.9;                         // pas trois vies pour un seul choc
  G.shake=1.25;FX.punch=0.6;
  G.speed*=0.3;G.speedTarget=SPD_MIN;
  G.streak=0;updateScore();
  AudioSys.wrong&&AudioSys.wrong();
  $('game').classList.add('desat');
  setTimeout(()=>$('game').classList.remove('desat'),700);
  toast(T('crash'));
  const mc=modeCfg();
  if(mc.hearts>0&&G.hearts>0){
    G.hearts--;updateHearts();
    const h=$('hearts').children[G.hearts];
    if(h){h.classList.add('pulse');setTimeout(()=>h.classList.remove('pulse'),600);}
    if(G.hearts<=0)setTimeout(()=>endRun('hearts'),700);
  }
}

/* =============================== ACTORS ================================= */
const AMB_PAUSE=4*CFG.qSpacing;        // voiture de croisiere : ~4 questions d absence apres un depassement ou un choc
function updateActors(dt,time){
  for(const a of actors){
    if(a.type==='child'){
      a.mesh.position.y+=Math.sin(time*2+a.mesh.userData.bob)*0.0008;
    }else if(a.type==='ambient'){
      // Voiture de croisiere : la seule sans lien avec une question. Avant,
      // elle reapparaissait 300 m devant a chaque depassement, dans la voie A,
      // et un joueur rapide la percutait plusieurs fois de suite. Desormais :
      //  - devant un portique (zone de choix de voie), elle s'eloigne au lieu
      //    de bloquer une voie de reponse ;
      //  - apres un choc, elle repart vite devant et disparait dans la brume ;
      //  - depassee ou partie, elle ne revient qu apres ~4 questions (2 rencontres au plus par route).
      if(!a.mesh.visible){
        if(G.s<a.retour)continue;
        a.s=G.s+300;a.mesh.visible=true;a.fuite=false;
      }
      const prochePortique=track.gantryS.some(g=>a.s>=g-110&&a.s<=g+30);   // meme zone que laneCountAt
      const part=a.fuite||(prochePortique&&a.s<G.s+120);
      a.s+=(part?Math.max(CRUISE*1.6,G.speed*1.5):CRUISE*0.98)*dt;
      if(a.fuite&&a.s>G.s+300){a.mesh.visible=false;a.retour=G.s+AMB_PAUSE;continue;}
      if(a.s>G.s+330)a.s=G.s+330;
      if(a.s<G.s-60){a.mesh.visible=false;a.retour=G.s+AMB_PAUSE;continue;}
      placeOnTrack(a.mesh,a.s,laneOffset(0,2));
    }else if(a.type==='motomerge'){
      const zone=a.gS;
      if(G.s>zone-260&&G.s<zone+40){
        if(!a.active){a.active=true;a.s=G.s+38;a.lat=laneOffset(0,3);}
        a.s+=CRUISE*0.97*dt;
        const mergeK=smoothstep(zone-140,zone-60,a.s);
        const targetLat=lerp(laneOffset(0,3),laneOffset(1,3),mergeK);
        a.lat=targetLat;
        placeOnTrack(a.mesh,a.s,a.lat);
        // Le clignotant n'existe que sur le modele de moto qui en pose un :
        // sans ce garde, un autre modele fait planter toute la boucle de rendu.
        const ind=a.mesh.userData.indicator;
        const blink=Math.sin(time*10)>0;
        if(ind&&ind.material)ind.material.color.setHex(blink?0xFFA000:0x553300);
        if(blink&&!a._lastBlink&&Math.abs(a.s-G.s)<45)AudioSys.tick();
        a._lastBlink=blink;
      }else if(a.active){
        a.s+=CRUISE*1.15*dt;
        placeOnTrack(a.mesh,a.s,a.lat);
      }
    }else if(a.type==='cyclist'){
      a.s+=4.2*dt;
      placeOnTrack(a.mesh,a.s,halfWidthAt(track,route,a.s)-1.3);
      a.mesh.children[3].position.y=0.6+Math.sin(time*7)*0.02;
    }else if(a.type==='rightmoto'){
      // approaches the junction from the right, timed to the player's arrival
      const junc=a.gS+15;
      const playerETA=(junc-G.s)/Math.max(G.speed,1);
      if(G.s>a.gS-240&&!a.done){
        a.t+=dt;
        const dist=Math.max(0,playerETA*7-4);
        const r=track.right(junc,tmpV2).clone();
        const p=track.point(junc,0,tmpV).clone();
        if(G.s>junc-6){a.done=true;}
        a.mesh.position.copy(p).addScaledVector(r,halfWidthAt(track,route,junc)+4+dist);
        a.mesh.rotation.y=Math.atan2(-r.x,-r.z);
      }else if(a.done){
        // crosses in front once player yields / passes
        a.crossT=(a.crossT||0)+dt;
        const r=track.right(junc,tmpV2).clone();
        const p=track.point(junc,0,tmpV).clone();
        const off=halfWidthAt(track,route,junc)+4-a.crossT*9;
        a.mesh.position.copy(p).addScaledVector(r,off);
        a.mesh.rotation.y=Math.atan2(-r.x,-r.z);
        if(off<-40)a.mesh.visible=false;
      }
    }
  }
}

/* ================================ FX ==================================== */
function updateFx(dt){
  if(fxChevronT>=0){
    fxChevronT+=dt;
    chevrons.forEach((c,i)=>{
      const s=fxGS+6+i*7;
      const p=track.point(s,laneOffset(fxLane,laneCountAt(track,route,s)),tmpV);
      c.position.set(p.x,p.y+0.06,p.z);
      const t=track.tangent(s,tmpV3);
      c.rotation.z=Math.atan2(t.x,t.z)+Math.PI;
      const k=fxChevronT*2.2-i*0.14;
      c.material.opacity=k>0?Math.max(0,0.95-Math.abs(k-0.4)*1.8):0;
    });
    if(fxChevronT>1.4){fxChevronT=-1;chevrons.forEach(c=>c.material.opacity=0);}
  }
  if(fxRippleT>=0){
    fxRippleT+=dt;
    const p=track.point(fxGS,laneOffset(fxLane,route.questions[gantryPanels.findIndex(g=>g.gS===fxGS)]?.lanes||2),tmpV);
    rippleMesh.position.set(p.x,p.y+0.05,p.z);
    const k=fxRippleT/0.7;
    rippleMesh.scale.setScalar(1+k*7);
    rippleMesh.material.opacity=Math.max(0,0.75*(1-k));
    if(k>=1)fxRippleT=-1;
  }
}

/* Facteur de lissage independant du nombre d'images : k est la part
   parcourue en UNE image a 60 FPS ; a 30 FPS on en parcourt d'autant plus. */
function kDt(k,dt){return 1-Math.pow(1-k,dt*60);}

/* ======================= PANNEAU DE MESURE (?debug=1) ===================
   N'existe que si l'adresse contient ?debug=1. Affiche ce que coute chaque
   image : FPS, temps d'image, temps CPU du code du jeu, appels de dessin,
   triangles, geometries / textures en memoire, densite de pixels.
   renderer.info est remis a zero a la main au debut de l'image : sans cela il
   ne compterait que la DERNIERE passe de la post-production (un quad). */
const DEBUG=/[?&]debug=1(&|$)/.test(location.search);
/* Emulation d'un telephone sur ordinateur (avec ?debug=1 seulement) :
   ?dpr=3 fait croire au jeu que l'ecran a une densite de 3, comme un
   telephone recent ; ?cpu=4 ralentit le processeur d'un facteur 4 en
   attendant activement apres chaque image (3 fois le temps que l'image a
   coute). Le GPU d'un telephone ne s'emule pas : on juge aussi sur les
   appels de dessin, les triangles et le nombre de pixels. */
const DBG_ARG=k=>{const m=location.search.match(new RegExp('[?&]'+k+'=([0-9.]+)'));return m?+m[1]:0;};
if(DEBUG&&DBG_ARG('dpr'))Object.defineProperty(window,'devicePixelRatio',{get:()=>DBG_ARG('dpr')});
const DBG_CPU=DEBUG?Math.max(1,DBG_ARG('cpu')||1):1;
/* Budget vise sur telephone, affiche en vert / rouge dans le panneau. */
const BUDGET_TEL={calls:100,tris:150000};
const Dbg={
  el:null,n:0,t0:0,cpu:0,cpuMax:0,dtMax:0,lastFrame:0,stats:{},
  hist:[],ouvert:true,gpu:'',
  debut(){
    if(!renderer)return;
    if(renderer.info.autoReset)renderer.info.autoReset=false;
    renderer.info.reset();
    this._c=performance.now();
  },
  fin(){
    if(!renderer)return;
    let now=performance.now();
    const c=now-this._c;
    if(DBG_CPU>1){const fin=now+c*(DBG_CPU-1);while(performance.now()<fin){}now=performance.now();}
    const cc=now-this._c;this.cpu+=cc;if(cc>this.cpuMax)this.cpuMax=cc;
    if(this.lastFrame){const d=now-this.lastFrame;if(d>this.dtMax)this.dtMax=d;}
    this.lastFrame=now;
    this.n++;
    if(!this.t0)this.t0=now;
    const el=now-this.t0;
    if(el<1000)return;
    const i=renderer.info;
    if(!this.gpu){try{const gl=renderer.getContext(),x=gl.getExtension('WEBGL_debug_renderer_info');
      this.gpu=x?gl.getParameter(x.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);}catch(e){this.gpu='?';}}
    this.stats={
      etat:G.state+(G.state==='drive'?' r'+routeIndex+' '+(paysage&&paysage.id):''),
      fps:Math.round(this.n*1000/el),ms:+(el/this.n).toFixed(1),msMax:+this.dtMax.toFixed(1),
      cpu:+(this.cpu/this.n).toFixed(2),cpuMax:+this.cpuMax.toFixed(1),
      calls:i.render.calls,tris:i.render.triangles,
      geo:i.memory.geometries,tex:i.memory.textures,prog:(i.programs||[]).length,
      pr:+renderer.getPixelRatio().toFixed(2),
      px:Math.round(innerWidth*renderer.getPixelRatio())+'x'+Math.round(innerHeight*renderer.getPixelRatio()),
      fx:FX.enabled&&Qualite.p.fx?'on':'off',ombres:renderer.shadowMap.enabled?'on':'off',
      qualite:typeof Qualite!=='undefined'?Qualite.niveau+(Qualite.choix==='auto'?' (auto)':''):'-',
      tas:performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null,
      temps:Math.round(now/1000),
    };
    this.hist.push(this.stats);if(this.hist.length>600)this.hist.shift();   // 10 min
    this.n=0;this.t0=now;this.cpu=0;this.cpuMax=0;this.dtMax=0;
    if(!this.el)this.creer();
    this.afficher();
  },
  /* Panneau lisible sur telephone : texte 13 px, contraste fort, en haut a
     droite (le coin gauche est pris par le bouton pause). Un appui replie /
     deplie ; « Copier » met un rapport complet dans le presse-papiers, a
     coller dans un message. */
  creer(){
    const d=document.createElement('div');d.id='dbg';
    d.style.cssText='position:fixed;right:max(6px,env(safe-area-inset-right));top:max(6px,env(safe-area-inset-top));'+
      'z-index:99999;padding:8px 10px;max-width:calc(100vw - 12px);box-sizing:border-box;'+
      'font:600 13px/1.4 ui-monospace,Menlo,Consolas,monospace;color:#eaffea;background:rgba(0,0,0,.82);'+
      'border-radius:8px;pointer-events:auto;user-select:none;-webkit-user-select:none';
    d.innerHTML='<pre style="margin:0;font:inherit;white-space:pre"></pre>'+
      '<div style="display:flex;gap:6px;margin-top:6px">'+
      '<button type="button" data-a="copier" style="flex:1;min-height:36px;font:inherit;border:0;border-radius:6px;background:#2f7d3c;color:#fff">Copier</button>'+
      '<button type="button" data-a="replier" style="flex:1;min-height:36px;font:inherit;border:0;border-radius:6px;background:#444;color:#fff">–</button></div>';
    d.addEventListener('click',e=>{
      e.stopPropagation();
      const a=e.target.dataset&&e.target.dataset.a;
      if(a==='copier')this.copier(e.target);
      else{this.ouvert=!this.ouvert;this.afficher();}
    });
    ['pointerdown','touchstart','mousedown'].forEach(t=>d.addEventListener(t,e=>e.stopPropagation(),{passive:true}));
    document.body.appendChild(d);this.el=d;
  },
  afficher(){
    const s=this.stats,pre=this.el.firstChild,tel=PERF.name==='phone';
    const ok=(v,m)=>tel?(v<=m?' ✓':' ✗'):'';
    pre.textContent=this.ouvert?
      s.etat+'\n'+s.fps+' fps  '+s.ms+' ms (max '+s.msMax+')\n'+
      'cpu '+s.cpu+' ms (max '+s.cpuMax+')\n'+
      'calls '+s.calls+ok(s.calls,BUDGET_TEL.calls)+'  tris '+(s.tris/1000).toFixed(0)+'k'+ok(s.tris,BUDGET_TEL.tris)+'\n'+
      'geo '+s.geo+'  tex '+s.tex+'  prog '+s.prog+(s.tas?'  js '+s.tas+'Mo':'')+'\n'+
      'pr '+s.pr+'  '+s.px+'\n'+'q '+s.qualite+'  ombres '+s.ombres+'  fx '+s.fx
      :s.fps+' fps  '+s.calls+'c  '+(s.tris/1000).toFixed(0)+'k';
    this.el.lastChild.firstChild.style.display=this.ouvert?'':'none';
  },
  rapport(){
    const h=this.hist,moy=k=>h.length?Math.round(h.reduce((a,x)=>a+x[k],0)/h.length):0;
    const lignes=['DUTWARE debug — '+new Date().toISOString(),
      'appareil: '+navigator.userAgent,'gpu: '+this.gpu,
      'ecran: '+innerWidth+'x'+innerHeight+' dpr '+devicePixelRatio+' profil '+PERF.name,
      'moyenne '+h.length+' s: '+moy('fps')+' fps, '+moy('calls')+' calls, '+Math.round(moy('tris')/1000)+'k tris',
      'temps;etat;fps;ms;msMax;cpu;calls;tris;geo;tex;prog;pr;q'];
    for(const x of h.slice(-120))lignes.push([x.temps,x.etat,x.fps,x.ms,x.msMax,x.cpu,x.calls,x.tris,x.geo,x.tex,x.prog,x.pr,x.qualite].join(';'));
    return lignes.join('\n');
  },
  copier(btn){
    const t=this.rapport();
    const fait=()=>{btn.textContent='Copié ✓';setTimeout(()=>{btn.textContent='Copier';},1600);};
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(fait,()=>this.secours(t,fait));
    else this.secours(t,fait);
  },
  secours(t,fait){          // vieux navigateurs : zone de texte temporaire
    const z=document.createElement('textarea');z.value=t;z.style.cssText='position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(z);z.select();try{document.execCommand('copy');fait();}catch(e){}z.remove();
  },
};
/* Repartition des objets dessines, pour savoir OU vont les appels :
   regroupe les maillages visibles par leur parent nomme le plus proche. */
function dbgRepartition(){
  const fr=new THREE.Frustum(),m=new THREE.Matrix4();
  camera.updateMatrixWorld();m.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);fr.setFromProjectionMatrix(m);
  const grp={};
  scene.traverseVisible(o=>{
    if(!(o.isMesh||o.isSprite||o.isPoints||o.isLine))return;
    if(o.frustumCulled!==false&&o.geometry&&!o.isSprite){
      if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();
      const sp=o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld);
      if(!fr.intersectsSphere(sp))return;
    }
    let p=o,nom='';while(p&&!nom){nom=p.name||(p.userData&&p.userData.tag)||'';p=p.parent;}
    if(!nom){                     // sans nom : groupe parent + type + couleur du materiau
      let t=o;while(t.parent&&t.parent!==scene&&t.parent!==worldGroup)t=t.parent;
      const mt=Array.isArray(o.material)?o.material[0]:o.material;
      nom=(t.parent===worldGroup?'monde:':'scene:')+(t.userData.view?'troncon'+t.userData.view:t.type)+
        (o.isInstancedMesh?' inst':'')+(mt&&mt.color?' #'+mt.color.getHexString():'');
    }
    const mats=Array.isArray(o.material)?o.material.length:1;
    const tri=o.geometry&&o.geometry.index?o.geometry.index.count/3:(o.geometry&&o.geometry.attributes.position?o.geometry.attributes.position.count/3:0);
    const inst=o.isInstancedMesh?o.count:1;
    const g=grp[nom]||(grp[nom]={calls:0,tris:0});
    g.calls+=mats;g.tris+=Math.round(tri*inst);
  });
  return Object.entries(grp).sort((a,b)=>b[1].calls-a[1].calls);
}
if(DEBUG)window.DW_DEBUG={stats:()=>Dbg.stats,camera:()=>camera,fusion:()=>Fusion.stats,rapport:()=>Dbg.rapport(),repartition:dbgRepartition,
  startRoute:n=>startRoute(n),G:()=>G,renderer:()=>renderer,scene:()=>scene};

/* ============================== MAIN LOOP =============================== */
let lastT=0,_hudVitesse='';
function frame(tms){
  requestAnimationFrame(frame);
  if(DEBUG)Dbg.debut();
  frameCoeur(tms);
  if(DEBUG)Dbg.fin();
}
function frameCoeur(tms){
  const time=tms/1000;
  // Onglet cache : on ne calcule ni ne dessine rien. Au retour, lastT=0 evite
  // un pas de temps geant (dt est de toute facon plafonne a 50 ms).
  if(document.hidden){lastT=0;return;}
  let dt=clamp(time-lastT||0.016,0.0004,0.05);lastT=time;

  // Paused: freeze the whole simulation (car, AI, timer, clouds, birds) but keep
  // rendering the static frame so the pause menu sits over a still world.
  if(G.paused){ FX.speed=0;FX.punch=0;Lointain.cadrer(camera);FX.render(scene,camera,dt); return; }

  const sdt=dt; // player controls the pace — no automatic time-dilation

  if(G.state==='menu'){
    G.menuT+=dt;
    const p=track.point(14,laneOffset(1,2),tmpV).clone();
    carGroup.position.copy(p);
    const t=track.tangent(14,tmpV3);
    carGroup.rotation.set(0,Math.atan2(t.x,t.z),0);
    // parked idle — tiny suspension breathing so the car feels alive, not frozen
    const rm=REDUCED_MOTION?0.25:1;
    carBody.position.y=Math.sin(G.menuT*1.5)*0.012*rm;
    carBody.rotation.z=Math.sin(G.menuT*0.9)*0.006*rm;
    carBody.rotation.x=Math.sin(G.menuT*1.15+1)*0.004*rm;
    if(carTailMat)carTailMat.emissiveIntensity=0.5;
    if(frontWheels)frontWheels.forEach(w=>{w.rotation.y=Math.sin(G.menuT*0.5)*0.04*rm;}); // idle wheel jitter
    // golden-hour light breathes very subtly
    if(sun)sun.intensity=1.35*(1+0.035*Math.sin(G.menuT*0.35)*rm);
    updateTrees(time);
    Weather.update(dt);
    Planes.update(dt);
    Birds.update(dt,time);
    const drift=Math.sin(G.menuT*0.16)*0.9*rm;
    const f=menuFraming();
    camera.position.set(p.x+f.side+drift*0.25,p.y+f.up+Math.sin(G.menuT*0.11)*0.22,p.z+f.back+drift*0.5);
    camera.lookAt(p.x+f.lookX,p.y+f.lookY,p.z+16);
    camera.fov=f.fov;camera.updateProjectionMatrix();
  }
  else if(G.state==='drive'||G.state==='results'){
    G.playT+=sdt;
    // ---- player-controlled speed (never auto-slows during play) ----
    // Reponse progressive : l'effet monte tant que la touche reste enfoncee.
    // Auparavant le plafond de suivi etait fixe (7 / 9 m/s2), donc maintenir la
    // touche ne changeait rien -- d'ou la sensation de commandes molles.
    G.accelT=inputAccel?G.accelT+dt:0;
    G.brakeT=inputBrake?G.brakeT+dt:0;
    const accBoost=1+Math.min(G.accelT/CFG.hold.accelFull,1)*CFG.hold.accelGain;
    const brkBoost=1+Math.min(G.brakeT/CFG.hold.brakeFull,1)*CFG.hold.brakeGain;
    if(inputAccel)G.speedTarget+=curRamp*accBoost*dt;
    if(inputBrake)G.speedTarget-=curRamp*CFG.hold.brakeRamp*brkBoost*dt;
    /* ---- MARCHE ARRIERE ----
       Maintenir le frein une fois la voiture quasiment arretee la fait
       reculer, au pas : on revient ainsi sur un panneau qu'on n'a pas eu le
       temps de lire. Relacher le frein, ou accelerer, en sort.

       Cela ne permet pas de tricher : une question se verrouille au passage du
       portique et ce verrou ne se defait jamais. On ne peut relire qu'une
       question a laquelle on n'a pas encore repondu. */
    const peutReculer = inputBrake && !inputAccel && !G.finished
                        && G.speed <= SPD_MIN + 0.4 && G.s > S_MIN;
    G.speedTarget=clamp(G.speedTarget,peutReculer?-SPD_REVERSE:SPD_MIN,curMaxSpeed);
    let tgt=G.speedTarget;
    if(!G.finished){
      // gentle easing reserved ONLY for the route's final approach to the overlook
      if(G.s>track.sEnd-70)tgt=Math.min(tgt,SPD_NORMAL*smoothstep(track.sEnd-6,track.sEnd-64,G.s));
      if(G.s>=track.sEnd-8)tgt=0;
    }else tgt=0;
    G.targetSpeed=tgt;
    G.surge=Math.max(0,G.surge-sdt*1.4);
    // Le frein du joueur mord franchement plus que l'acceleration ; le ralenti
    // automatique de fin de parcours garde son rythme d'origine.
    let acc;
    if(G.speed<G.targetSpeed)acc=CFG.hold.accelBase*accBoost;
    else acc=inputBrake?CFG.hold.brakeBase*brkBoost:9;
    G.speed+=clamp(G.targetSpeed-G.speed,-acc*sdt,acc*sdt);
    const prevS=G.s;
    G.s+=G.speed*sdt;
    // Butee : on ne recule pas dans le vide avant la ligne de depart.
    if(G.s<S_MIN){G.s=S_MIN;if(G.speed<0){G.speed=0;G.speedTarget=SPD_MIN;}}

    // lane logic
    const L=laneCountAt(track,route,G.s);
    if(L!==G.laneCount){
      G.lane=clamp(Math.round(G.lateral/CFG.laneWidth+(L-1)/2),0,L-1);
      G.laneCount=L;
    }
    // Repetition de la route 1 : la voie de droite se ferme. Recalee entre le
    // premier portique (240) et le second (515) — avec l'ancien 255-335 elle
    // s'ouvrait 15 m apres la premiere question, on etait pousse a gauche
    // avant meme d'avoir vu le resultat.
    let maxLane=L-1;
    if(routeIndex===1&&G.s>330&&G.s<410){
      maxLane=0;
      if(G.lane>0&&G.s>355)G.lane=0; // gentle forced merge if ignored
      if(!G.rehearsalDone&&G.s>310){G.rehearsalDone=true;toast(T('laneEnds'));}
    }
    G.lane=clamp(G.lane,0,maxLane);
    const targetLat=laneOffset(G.lane,L);
    G.lateral=smoothDamp(G.lateral,targetLat,G.latVel,curLaneTime,sdt);

    // car transform
    const p=track.point(G.s,G.lateral,tmpV).clone();
    carGroup.position.copy(p);
    const t=track.tangent(G.s,tmpV3).clone();
    const latV=(G.lateral-G.prevLat)/Math.max(sdt,1e-4);G.prevLat=G.lateral;
    carGroup.rotation.set(0,Math.atan2(t.x,t.z)-clamp(latV*0.05,-0.3,0.3),0);
    carGroup.rotation.x=-Math.asin(clamp(t.y,-1,1));
    carBody.rotation.z=clamp(-latV*0.045,-0.07,0.07);
    // suspension: nose dips under braking / lifts under accel, and reacts to road bumps
    const roadBump=(Math.sin(G.s*0.72)*0.008+Math.sin(G.s*2.6+1.3)*0.004)*clamp(G.speed/SPD_NORMAL,0.2,1.4);
    // Lissages exprimes « par image a 60 FPS » : kDt les rend identiques a 30 ou 120 FPS.
    carBody.rotation.x=lerp(carBody.rotation.x,clamp((G.targetSpeed-G.speed)*0.01,-0.045,0.06),kDt(0.15,sdt));
    carBody.position.y=lerp(carBody.position.y,clamp((G.speed-G.targetSpeed)*0.006,-0.03,0.02)+roadBump,kDt(0.2,sdt));
    wheels.forEach(w=>{w.rotation.x+=G.speed*sdt/0.33;});
    // front wheels steer with the lane change
    const steerTarget=clamp(latV*0.05,-0.5,0.5);
    steerAngle=lerp(steerAngle,steerTarget,kDt(0.2,sdt));
    frontWheels.forEach(w=>{w.rotation.y=steerAngle;});
    // brake lights glow when braking or decelerating
    const braking=inputBrake||G.speed>G.targetSpeed+0.6;
    if(carTailMat)carTailMat.emissiveIntensity=lerp(carTailMat.emissiveIntensity,braking?2.4:0.7,kDt(0.2,sdt));

    // questions + actors + fx
    if(!G.finished){updateQuestions(prevS);if(G.tutorialActive)updateTutorial(sdt);}
    updateActors(sdt,time);
    updateCollisions(sdt);
    updateFx(sdt);
    updateTrees(time);
    Weather.update(sdt);
    Planes.update(sdt);
    Birds.update(sdt,time);


    // engine
    // moteur dynamique : accelerateur, frein et vitesse pilotent le regime
    CarAudio.setThrottle(inputAccel?1:0);
    CarAudio.setBrake(inputBrake?1:0);
    CarAudio.update(dt,G.speed/Math.max(curMaxSpeed,1),G.speed>0.5);

    // chrono du mode « contre la montre » : les bonnes reponses achetent du temps.
    // Il se fige des l'entree dans la descente finale : passe la derniere
    // question le jeu impose un ralentissement, on ne peut plus rien y faire —
    // perdre pendant cette phase serait une defaite sans recours.
    if(modeCfg().time>0&&!G.finished&&G.s<track.sEnd-70){
      G.timeLeft=Math.max(0,G.timeLeft-sdt);
      updateTimerHud();
      const sec=Math.ceil(G.timeLeft);
      if(sec!==_tmSec){                                     // un tic par seconde
        _tmSec=sec;
        if(G.timeLeft>0)AudioSys.clockTick(sec<=10,(sec&1)===0);
      }
      if(G.timeLeft<=0)endRun('time');
    }
    // finale
    if(!G.finished&&G.s>=track.sEnd-9&&G.speed<0.4)endRun('finish');

    // camera
    const decision=G.qActive>=0&&G.s<track.gantryS[G.qActive]+5;
    const dist=decision?CFG.cam.decDist:curCamDist;
    const h=decision?CFG.cam.decH:curCamH;
    let fovT=(decision?CFG.cam.decFov:CFG.cam.chaseFov)+(G.speed/CRUISE)*2.2;
    if(G.fovKickT>0){G.fovKickT-=sdt;fovT+=CFG.fovKick*Math.sin(Math.PI*clamp(G.fovKickT/0.4,0,1));}
    const camTarget=tmpV2.copy(p).addScaledVector(t,-dist);camTarget.y=p.y+h;
    G.camPos.x=smoothDamp(G.camPos.x,camTarget.x,G.camVel[0],CFG.cam.followSmooth,dt);
    G.camPos.y=smoothDamp(G.camPos.y,camTarget.y,G.camVel[1],CFG.cam.followSmooth,dt);
    G.camPos.z=smoothDamp(G.camPos.z,camTarget.z,G.camVel[2],CFG.cam.followSmooth,dt);
    camera.position.copy(G.camPos);
    const look=tmpV3.copy(p).addScaledVector(t,CFG.cam.lookAhead);look.y+=CFG.cam.lookH;
    camera.lookAt(look);
    const rollT=clamp(-latV*CFG.cam.rollPerVel,-CFG.cam.maxRoll,CFG.cam.maxRoll)*Math.PI/180;
    G.camRoll=smoothDamp(G.camRoll,rollT,G.rollVel,CFG.cam.rollSmooth,dt);
    camera.rotation.z+=G.camRoll;
    // tremblement : vibration moteur qui monte avec la vitesse + secousse d'impact
    G.shake=Math.max(0,G.shake-sdt*2.6);
    const shk=(REDUCED_MOTION?0:1)*(clamp(G.speed/CRUISE-0.4,0,1.5)*0.055+G.shake);
    if(shk>0.0004){
      camera.position.x+=Math.sin(time*38.7)*shk*0.09;
      camera.position.y+=Math.sin(time*30.1+1.7)*shk*0.075;
      camera.rotation.z+=Math.sin(time*24.3+0.6)*shk*0.006;
    }
    G.camFov=smoothDamp(G.camFov,fovT,G.fovVel,CFG.cam.fovSmooth,dt);
    camera.fov=G.camFov;camera.updateProjectionMatrix();

    // mood lerp : glisse vers l'heure du jour de la route en cours
    if(G.moodTarget!==mood){
      const step=dt/4*(G.moodTarget>mood?1:-1);
      let nm=mood+step;
      if((step>0&&nm>G.moodTarget)||(step<0&&nm<G.moodTarget))nm=G.moodTarget;
      applyMood(nm);
    }
    // HUD speed readout
    // En marche arriere le compteur afficherait « -12 » : on montre la valeur
    // absolue precedee d'un R, comme sur un tableau de bord.
    // On n'ecrit dans la page QUE si le chiffre change : une ecriture force le
    // navigateur a recalculer la mise en page, 60 fois par seconde sinon.
    const vit=(G.speed<-0.2?'R ':'')+Math.round(Math.abs(G.speed)*3.6);
    if(vit!==_hudVitesse){_hudVitesse=vit;$('speedval').textContent=vit;}
  }
  else if(G.state==='garage'){
    garageT+=dt;
    if(!garageDragging)garageDragRot+=dt*0.28;              // slow auto-spin when idle
    carGroup.position.set(0,0.02+Math.sin(garageT*1.3)*0.004,0);
    carGroup.rotation.set(0,garageDragRot,0);
    carBody.position.set(0,0,0);carBody.rotation.set(0,0,0);
    if(carTailMat)carTailMat.emissiveIntensity=0.6;
    if(carCharmAnchor)carCharmAnchor.rotation.z=Math.sin(garageT*2.2)*0.14;
    camera.position.set(0,2.05,7.0);camera.fov=43;camera.updateProjectionMatrix();
    // vise SOUS le vehicule : il remonte dans le cadre et le dock ne le mange plus
    camera.lookAt(0,-0.62,0);
    FX.speed=0;FX.punch=0;
    FX.render(garageScene,camera,dt,0.95);                  // studio : reflets bien juteux
    AutoQualite.tick();
    return;                                                 // studio scene only
  }
  // sun follows car for shadows
  const cp=carGroup.position;
  if(window._sunDir){
    // Centre la zone d'ombre en avant du vehicule : c'est ce que la camera cadre,
    // et non le bitume situe derriere.
    _shadowFocus.copy(cp);
    if(G.state==='drive'&&track){
      const tv=track.tangent(G.s,tmpV3);
      _shadowFocus.addScaledVector(tv,14);
    }
    sun.position.copy(_shadowFocus).addScaledVector(window._sunDir,180);
    sun.target.position.copy(_shadowFocus);
    if(sunGlow)sunGlow.position.copy(camera.position).addScaledVector(window._sunDir,760);
  }
  // Le dome suit la CAMERA, pas la voiture : centre sur le vehicule, il laisse
  // apparaitre du vide des que la camera s'en ecarte.
  if(window._sky)window._sky.position.set(camera.position.x,0,camera.position.z);
  // clouds drift slowly and wrap around the player
  for(const cl of clouds){
    cl.position.x+=cl.userData.drift*dt;
    if(cl.position.x-cp.x>650)cl.position.x=cp.x-650;
    if(cl.position.z-cp.z>1400)cl.position.z=cp.z-400;
    else if(cp.z-cl.position.z>700)cl.position.z=cp.z+1200;
  }
  // animaux (vache, zebre, mouton) : animation idle en boucle
  Lointain.tick(dt);
  for(const m of animMixers)if(!m._root||m._root.visible)m.update(dt);   // animal hors de vue : rien a animer
  // birds glide across the sky with a gentle wing flap
  const bt=REDUCED_MOTION?0.3:1;
  for(const b of birds){
    b.position.x+=b.userData.vx*dt*bt;
    b.position.z+=b.userData.vz*dt*bt;
    b.scale.y=1+Math.sin(time*b.userData.flap+b.userData.ph)*0.35;
    if(b.position.x-cp.x>430)b.position.x=cp.x-430;
    if(b.position.z-cp.z>950)b.position.z=cp.z-260;
    else if(cp.z-b.position.z>320)b.position.z=cp.z+880;
  }
  majFaisceau(G.state==='menu'?14:G.s, G.state==='menu'?laneOffset(1,2):G.lateral);
  updateChunkLOD();
  updateDust(dt,time);
  // pilotage des effets ecran : vitesse -> etirement radial + franges, impact -> punch
  FX.speed=(G.state==='drive')?clamp(G.speed/CRUISE,0,2.2):0;
  FX.punch=Math.max(0,FX.punch-dt*2.2);
  Lointain.cadrer(camera);
  FX.render(scene,camera,dt);
  AutoQualite.tick();
}
// Garde-fou perf : remplace par AutoQualite (plus haut). fxGrace reste le
// point d'appel des moments qui font un a-coup normal (construction du monde).
function fxGrace(ms){AutoQualite.attendre(ms||5000);}
addEventListener('visibilitychange',()=>AutoQualite.attendre(4000));

/* ============================== RESULTS ================================= */
function showResults(){
  G.state='results';
  $('hud').classList.remove('show');
  showTouchPad(false);
  showTimerHud(false);          // sinon la pulsation « derniere ligne droite »
                                // continue de tourner sur un ATH devenu invisible
  $('pausebtn').classList.add('hidden');
  const dist=(G.s/1000).toFixed(1)+' km';
  const acc=Math.round(100*G.correct/Math.max(1,G.answered))+'%';
  $('rname').textContent=route.name;
  $('stampdist').querySelector('.v').textContent=dist;
  $('stampacc').querySelector('.v').textContent=acc;
  $('stampstreak').querySelector('.v').textContent=G.bestStreak;
  const cats=['signs','priority','speed','safety'];
  cats.forEach(c=>{
    const row=$('cat_'+c);
    const st=G.catStats[c];
    const fill=row.querySelector('.fill'),cv=row.querySelector('.cv');
    fill.style.width='0';
    if(st&&st.n>0){cv.textContent=Math.round(100*st.ok/st.n)+'%';}
    else cv.textContent='—';
  });
  $('results').classList.add('show');
  ['stampdist','stampacc','stampstreak'].forEach((id,i)=>{
    const el=$(id);el.classList.remove('land');
    setTimeout(()=>{el.classList.add('land');AudioSys.drum();},500+i*450);
  });
  setTimeout(()=>{
    cats.forEach(c=>{
      const st=G.catStats[c];
      if(st&&st.n>0)$('cat_'+c).querySelector('.fill').style.width=Math.round(100*st.ok/st.n)+'%';
    });
    AudioSys.drum();
  },1900);
  // contre la montre : le temps restant a l'arrivee se convertit en points
  if(modeCfg().time>0&&G.endReason==='finish'&&G.timeLeft>0){
    const bonus=Math.round(G.timeLeft*10);
    G.score+=bonus;updateScore();
    setTimeout(()=>toast(T('timeBonus')+' +'+bonus),600);
  }
  const mc=modeCfg();
  const rn=$('rname');
  rn.classList.remove('verdictok','verdictko');
  if(mc.isExam){
    const total=route.questions.length;
    const reussi=G.correct>=EXAM.pass;
    ExamStore.record(G.correct,total);
    ExamHistory.add(G.correct,total,reussi);
    if(reussi&&Progress.ajouteXp(XP_EXAMEN).monte)G.levelUp=true;
    rn.textContent=T(reussi?'examPass':'examFail')+' · '+G.correct+'/'+total;
    rn.classList.add(reussi?'verdictok':'verdictko');
    setTimeout(()=>toast(T(reussi?'examPassMsg':'examFailMsg')),1400);
    if(reussi)AudioSys.chord&&AudioSys.chord();
    return;                       // un examen ne compte pas comme une route
  }
  if(mc.isReview){
    const reste=ErrorBook.count();
    setTimeout(()=>toast(reste?T('reviewLeft')+' '+reste:T('reviewDone')),1400);
    return;
  }
  // Entrainement : on ne peut pas echouer, donc rien n'est enregistre — sinon
  // il suffisait de le lancer en repondant n'importe quoi pour marquer les
  // routes « terminees » et debloquer tous les vehicules, sans aucun risque.
  if(mc.noFail){
    setTimeout(()=>toast(T('zenNoSave')),1400);
    return;
  }
  const best=+PStore.get('tugende_best')||0;
  if(G.score>best)PStore.set('tugende_best',G.score);
  Stats.record(G.score,Math.round(100*G.correct/Math.max(1,G.answered)));
  RouteProg.record(routeIndex,G.score,G.endReason==='finish');
  if(Progress.finPartie(G.score))G.levelUp=true;
  if(G.levelUp){G.levelUp=false;
    setTimeout(()=>toast(T('accLevelUp')+' '+Progress.load().level),2600);}
}
/* ===================== UI : MODES & CHOIX DE ROUTE ====================== */
function refreshModeChips(){
  document.querySelectorAll('#modes .modebtn').forEach(b=>{
    b.classList.toggle('on',b.dataset.m===gameMode);
  });
  $('mode_desc').textContent=T('m_'+gameMode+'_d');
}
function openRoutePick(){
  const grid=$('rp_grid');
  grid.innerHTML='';
  const total=routeCount();
  for(let n=1;n<=total;n++){
    const pr=RouteProg.get(n);
    const cell=document.createElement('button');
    cell.className='rpcell'+(pr.done?' done':'');
    const name=routeNameFor(n);
    cell.innerHTML='<span class="rpn">'+n+(pr.done?' <i>&#10003;</i>':'')+'</span>'+
      '<span class="rpmeta">'+name+'</span>'+
      '<span class="rpmeta">'+(pr.best?T('bestLbl')+' '+esc(pr.best):'—')+'</span>';
    cell.addEventListener('click',()=>{
      $('routepick').classList.remove('show');
      $('menu').classList.remove('show');
      startRoute(n);
    });
    grid.appendChild(cell);
  }
  $('rp_title').textContent=T('pickRoute');
  $('rp_close').textContent=T('close');          // restait « Fermer » quelle que soit la langue
  $('routepick').classList.add('show');
}
function shuffledRoute1(){
  // shuffle each question's options per run so the correct lane varies
  return ROUTE1_QUESTIONS.map(q=>{
    const idx=q.opts.map((_,i)=>i);
    for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]];}
    return Object.assign({},q,{opts:idx.map(i=>q.opts[i]),correct:idx.indexOf(q.correct)});
  });
}
/* Demarrage commun a toutes les courses : route libre, examen blanc, revision. */
function beginRun(rt,humeur){
  buildWorld(rt);
  resetRun();
  fxGrace();                                            // la construction du monde fait un a-coup
  $('results').classList.remove('show');
  $('menu').classList.remove('show');
  G.state='drive';G.moodTarget=clamp(humeur,0,MOODS.length-1);
  CarAudio.start();
  $('hud').classList.add('show');
  $('pausebtn').classList.remove('hidden');
}
function startRoute(n,replay){
  routeIndex=n;
  const rt=n===1?{name:T('routeName1'),questions:shuffledRoute1(),seed:1,n:1}:makeDbRoute(n);
  // chaque route avance dans la journee : plein jour -> fin d'apres-midi -> crepuscule
  beginRun(rt,n);
}
/* Examen blanc et revision : meme moteur, meme rendu, mais une route batie
   pour l'occasion et un mode qui ne compte pas dans la progression. */
function startExam(){
  setMode('exam');routeIndex='exam';
  beginRun(makeExamRoute(),1);          // plein jour : conditions d'examen
}
function startReview(){
  if(!ErrorBook.count()){toast(T('reviewDone'));return;}
  setMode('review');routeIndex='review';
  beginRun(makeRevisionRoute(),1);
}

/* ==================== INTERACTIVE TUTORIAL (first launch) ===============
   Un vrai petit parcours (2 questions) construit avec le systeme normal
   (buildWorld/gantries/voies/questions/score/vies/audio) — pas un second
   moteur de jeu. Une bulle HUD non bloquante guide le joueur etape par
   etape ; on ne passe a l'etape suivante que lorsque l'action reelle a ete
   effectuee (accelerer, changer de voie, freiner). */
function tutorialQuestions(){
  return ROUTE1_QUESTIONS.slice(0,2).map(q=>Object.assign({},q));
}
/* Memes traces que les boutons tactiles : le pictogramme du tutoriel est la
   replique exacte de la commande que le joueur va toucher. */
const TP_ICON={
  up:'<path d="M12 19V6"/><path d="M6 12l6-6 6 6"/>',
  down:'<path d="M12 5v13"/><path d="M6 12l6 6 6-6"/>',
  left:'<path d="M15 5 8 12l7 7"/>',
  right:'<path d="M9 5l7 7-7 7"/>',
};
const TUT_STEPS={
  accelerate:{kbd:['W','↑'],touch:['up'],subKeyT:'tutAccelSubT',
    titleKey:'tutAccelTitle',subKey:'tutAccelSub'},
  steer:{kbd:['A','←'],kbd2:['D','→'],touch:['left','right'],subKeyT:'tutSteerSubT',
    titleKey:'tutSteerTitle',subKey:'tutSteerSub'},
  brake:{kbd:['S','↓'],touch:['down'],subKeyT:'tutBrakeSubT',
    titleKey:'tutBrakeTitle',subKey:'tutBrakeSub'},
  question:{titleKey:'tutQuestionTitle',subKey:'tutQuestionSub'},
  choose:{titleKey:'tutChooseTitle',subKey:'tutChooseSub'},
  score:{titleKey:'tutScoreTitle',subKey:'tutScoreSub'},
};
// Sur ecran tactile on montre les boutons du jeu ; ailleurs, les touches.
function tutGlyphs(cfg){
  if(TOUCH){
    if(!cfg.touch)return '';
    return '<span class="tgkeys">'+cfg.touch.map(k=>
      '<span class="tgtouch'+(k==='down'?' brake':'')+'">'+
      '<svg viewBox="0 0 24 24" aria-hidden="true">'+TP_ICON[k]+'</svg></span>').join('')+'</span>';
  }
  let h='';
  if(cfg.kbd)h+='<span class="tgkeys"><kbd class="key">'+esc(cfg.kbd[0])+'</kbd><kbd class="key">'+esc(cfg.kbd[1])+'</kbd></span>';
  if(cfg.kbd2)h+='<span class="tgkeys"><kbd class="key">'+esc(cfg.kbd2[0])+'</kbd><kbd class="key">'+esc(cfg.kbd2[1])+'</kbd></span>';
  return h;
}
function showTutGuideStep(step){
  const cfg=TUT_STEPS[step];const box=$('tutguide');if(!cfg||!box)return;
  const glyphs=tutGlyphs(cfg);
  const sub=(TOUCH&&cfg.subKeyT)?cfg.subKeyT:cfg.subKey;
  box.innerHTML=(glyphs?'<div class="tgkbdrow">'+glyphs+'</div>':'')+
    '<div class="tgtitle">'+esc(T(cfg.titleKey))+'</div>'+
    '<div class="tgsub">'+esc(T(sub))+'</div>';
  box.classList.add('show');
}
function hideTutGuide(){const box=$('tutguide');if(box)box.classList.remove('show');}
function tutShowScoreLives(){
  showTutGuideStep('score');
  $('hearts').classList.add('tuthl');$('scorebox').classList.add('tuthl');
  setTimeout(()=>{
    $('hearts').classList.remove('tuthl');$('scorebox').classList.remove('tuthl');
    if(G.tutorialActive)hideTutGuide();
  },3400);
}
function updateTutorial(dt){
  const st=G.tutStep;
  if(st==='welcome')return;                          // en attente du bouton "Commencer"
  if(st==='accelerate'){
    if(G.speed>3){G.tutStep='steer';G.tutSteerCount=0;showTutGuideStep('steer');}
  }else if(st==='steer'){
    if(G.tutSteerCount>=2){G.tutStep='brake';showTutGuideStep('brake');}
  }else if(st==='brake'){
    if(G.brakeT>0.3){G.tutStep='drive';hideTutGuide();}
  }else if(st==='drive'){
    if(!G.tutQShown&&gantryPanels[0]&&gantryPanels[0].shown){
      G.tutQShown=true;showTutGuideStep('question');
      setTimeout(()=>{if(G.tutorialActive&&G.tutStep==='drive')showTutGuideStep('choose');},2200);
    }
    if(!G.tutAnswered&&gantryPanels[0]&&gantryPanels[0].locked){
      G.tutAnswered=true;hideTutGuide();
      setTimeout(()=>{if(G.tutorialActive)tutShowScoreLives();},1700);
    }
  }
}
function dismissTutWelcome(){
  $('tutwelcome').classList.remove('show');
  if(G.tutStep==='welcome'){G.tutStep='accelerate';showTutGuideStep('accelerate');}
}
let _tutSavedMode=null;
function restoreTutorialMode(){
  if(_tutSavedMode!==null){gameMode=_tutSavedMode;_tutSavedMode=null;}
}
function startTutorial(){
  if(_tutSavedMode===null)_tutSavedMode=gameMode;
  gameMode='journey';                                 // le tutoriel enseigne toujours vies+score+lecons
  routeIndex='tutorial';
  const rt={name:T('tutRouteName'),questions:tutorialQuestions(),seed:777};
  buildWorld(rt);
  resetRun();
  G.speedTarget=0;G.targetSpeed=0;                    // reste a l'arret tant que le joueur n'accelere pas
  G.tutorialActive=true;G.tutStep='welcome';
  G.tutSteerCount=0;G.tutQShown=false;G.tutAnswered=false;
  fxGrace();
  $('results').classList.remove('show');
  $('tutcomplete').classList.remove('show');
  hideTutGuide();
  applyTutorialTexts();
  $('tutwelcome').classList.add('show');
  G.state='drive';G.moodTarget=1;
  CarAudio.start();
  $('hud').classList.add('show');
  $('pausebtn').classList.remove('hidden');
}
function showTutorialComplete(){
  G.state='results';
  $('hud').classList.remove('show');
  $('pausebtn').classList.add('hidden');
  montrerRuban(false);
  $('lesson').classList.remove('show');
  hideTutGuide();
  restoreTutorialMode();
  TutorialFlag.setDone(true);
  applyTutorialTexts();
  $('tutcomplete').classList.add('show');
  AudioSys.chord&&AudioSys.chord();
}
function applyTutorialTexts(){
  $('tutw_title').textContent=T('tutTitle');
  $('tutw_sub').textContent=T('tutWelcomeSub');
  $('tutw_start').textContent=T('tutStart');
  $('tutc_title').textContent=T('tutCompleteTitle');
  $('tutc_sub').textContent=T('tutCompleteSub');
  $('tutc_go').textContent=T('tutPlayBtn');
  const rb=$('set_tutreplay');if(rb)rb.textContent=T('tutReplayBtn');
  if(G.tutorialActive&&$('tutguide').classList.contains('show')&&TUT_STEPS[G.tutStep])showTutGuideStep(G.tutStep);
}

/* ============================== PAUSE =================================== */
function pauseGame(){
  if(G.state!=='drive'||G.finished||G.paused||G.countdown>0)return;
  G.paused=true;inputAccel=inputBrake=false;G.accelT=0;G.brakeT=0;releaseTouchControls();
  CarAudio.setThrottle(0);CarAudio.update(0,0,false);AudioSys.engine(0,0);
  $('pmscore').textContent=G.score;
  $('pausemenu').classList.add('show');
  $('pausebtn').classList.add('hidden');
}
function resumeGame(){
  if(!G.paused||G.countdown>0)return;
  $('pausemenu').classList.remove('show');
  runCountdown(()=>{
    G.paused=false;G.countdown=0;
    lastT=performance.now()/1000;      // no dt spike after the freeze
    $('pausebtn').classList.remove('hidden');
    CarAudio.start();
  });
}
function runCountdown(done){
  const el=$('countdown'),num=$('cdnum');
  const steps=['3','2','1',T('go')];
  $('cdsafety').textContent=T('safety');
  el.classList.add('show');G.countdown=1;let i=0;
  (function tick(){
    if(i>=steps.length){el.classList.remove('show');G.countdown=0;done&&done();return;}
    const last=i===steps.length-1;
    num.textContent=steps[i];num.classList.toggle('go',last);
    num.classList.remove('cdpop');void num.offsetWidth;num.classList.add('cdpop');
    // audio must never break the chain — schedule the next tick regardless
    try{ last?(AudioSys.chord&&AudioSys.chord()):(AudioSys.tick&&AudioSys.tick()); }catch(e){}
    i++;setTimeout(tick,last?650:720);
  })();
}
function pauseRestart(){
  G.paused=false;G.countdown=0;$('pausemenu').classList.remove('show');
  if(G.tutorialActive)startTutorial();else startRoute(routeIndex,true);
}
function pauseToMenu(){G.paused=false;G.countdown=0;$('pausemenu').classList.remove('show');gotoMenu();}

/* =============================== INPUT ================================== */
function laneMove(dir){
  if(G.state!=='drive'||G.finished||G.paused)return;
  if(G.tutorialActive&&G.tutStep==='steer')G.tutSteerCount++;
  const L=G.laneCount;
  let maxLane=L-1;
  if(routeIndex===1&&G.s>330&&G.s<410)maxLane=0;
  const nl=clamp(G.lane+dir,0,maxLane);
  if(nl!==G.lane){G.lane=nl;AudioSys.tick();}
}
addEventListener('keydown',e=>{
  const k=e.key;
  // saisie de texte : le jeu ne doit capter ni les fleches, ni l'espace, ni R/H
  const ae=document.activeElement;
  if(ae&&(ae.tagName==='INPUT'||ae.tagName==='TEXTAREA')&&ae.type!=='range'){
    if(k==='Escape'){ae.blur();closeAuth();}
    return;
  }
  // ecrans de profil ouverts : Echap ferme, le reste ne conduit pas
  if($('authbox').classList.contains('show')){
    if(k==='Escape'){closeAuth();e.preventDefault();}
    return;
  }
  if($('welcomeacc').classList.contains('show')){
    if(k==='Escape'){closeWelcome();e.preventDefault();}
    return;
  }
  if($('accountui').classList.contains('show')){
    if(k==='Escape'){closeAccount();e.preventDefault();}
    return;
  }
  // reglages ouverts (menu ou pause) : Echap les ferme et rend la main a
  // l'ecran de dessous, au lieu de relancer la partie derriere la carte
  // Les mentions sont au-dessus des reglages : Echap doit les fermer EN
  // PREMIER, sinon la touche fermerait le panneau du dessous en laissant
  // celui du dessus a l'ecran.
  if($('legal').classList.contains('show')){
    if(k==='Escape'){$('legal').classList.remove('show');e.preventDefault();}
    return;
  }
  if($('settings').classList.contains('show')){
    if(k==='Escape'){$('settings').classList.remove('show');e.preventDefault();}
    return;
  }
  // tutoriel interactif : ecran d'accueil / ecran de fin bloquent la conduite
  if($('tutwelcome').classList.contains('show')){
    if(k==='Escape'||k===' '||k==='Enter'){e.preventDefault();dismissTutWelcome();}
    return;
  }
  if($('tutcomplete').classList.contains('show')){
    if(k==='Escape'||k===' '||k==='Enter'){e.preventDefault();$('tutc_go').click();}
    return;
  }
  // empeche les fleches/espace de faire defiler la page (sinon la touche ne
  // "repond" pas dans le jeu) — c'est ce qui bloquait la fleche du bas.
  if(k==='ArrowUp'||k==='ArrowDown'||k==='ArrowLeft'||k==='ArrowRight'||k===' ')e.preventDefault();
  // throttle (hold) — flags survive auto-repeat and are cleared on keyup
  if(k==='w'||k==='W'||k==='ArrowUp')inputAccel=true;
  if(k==='s'||k==='S'||k==='ArrowDown')inputBrake=true;
  if(e.repeat)return;
  if(k==='ArrowLeft'||k==='a'||k==='A')laneMove(-1);
  else if(k==='ArrowRight'||k==='d'||k==='D')laneMove(1);
  else if(k===' '){e.preventDefault();if(G.state==='drive'&&!G.finished){G.paused?resumeGame():pauseGame();}}
  else if(k==='h'||k==='H'){if(G.state==='drive'&&!G.paused)CarAudio.playHorn();}
  else if(k==='r'||k==='R'){if(G.state==='drive'||G.state==='results'){
    if(G.tutorialActive)startTutorial();else startRoute(routeIndex,true);
  }}
  else if(k==='Escape'){
    if(G.state==='drive'&&!G.finished){G.paused?resumeGame():pauseGame();}
    else if(G.state==='results')gotoMenu();
    else if(G.state==='garage')exitGarage();
  }
});
addEventListener('keyup',e=>{
  const k=e.key;
  if(k==='w'||k==='W'||k==='ArrowUp')inputAccel=false;
  if(k==='s'||k==='S'||k==='ArrowDown')inputBrake=false;
});
/* ------------------------ commandes tactiles ---------------------------
   Direction a gauche (un changement de voie par appui, comme au clavier),
   accelerateur et frein a droite (maintien). setPointerCapture : glisser le
   pouce hors du bouton relache quand meme, sinon l'accelerateur reste bloque. */
function releaseTouchControls(){
  ['tp_left','tp_right','tp_accel','tp_brake'].forEach(id=>{
    const b=$(id);if(b)b.classList.remove('on');
  });
}
function initTouchControls(){
  if(!TOUCH)return;
  const bind=(id,press,release)=>{
    const b=$(id);if(!b)return;
    const down=e=>{
      e.preventDefault();e.stopPropagation();
      if(G.state!=='drive'||G.paused||G.countdown>0)return;
      try{b.setPointerCapture(e.pointerId);}catch(_){}
      b.classList.add('on');press();
    };
    const up=e=>{if(e&&e.preventDefault)e.preventDefault();b.classList.remove('on');release&&release();};
    b.addEventListener('pointerdown',down);
    b.addEventListener('pointerup',up);
    b.addEventListener('pointercancel',up);
    b.addEventListener('lostpointercapture',up);
    b.addEventListener('contextmenu',e=>e.preventDefault());
  };
  bind('tp_left', ()=>laneMove(-1));
  bind('tp_right',()=>laneMove(1));
  bind('tp_accel',()=>{inputAccel=true;},()=>{inputAccel=false;});
  bind('tp_brake',()=>{inputBrake=true;},()=>{inputBrake=false;});
}

let touchX=null,touchT=0;
addEventListener('pointerdown',e=>{
  if(e.target.closest&&e.target.closest('#touchpad'))return;   // les pouces ne pilotent pas le balayage
  touchX=e.clientX;touchT=performance.now();
});
addEventListener('pointerup',e=>{
  if(touchX===null)return;
  if(e.target.closest&&e.target.closest('#touchpad')){touchX=null;return;}
  const dx=e.clientX-touchX,dtms=performance.now()-touchT;
  if($('tutwelcome').classList.contains('show')){dismissTutWelcome();touchX=null;return;}
  if($('tutcomplete').classList.contains('show')){$('tutc_go').click();touchX=null;return;}
  if(G.state==='drive'&&!G.paused){
    if(Math.abs(dx)>34)laneMove(dx>0?1:-1);
    else if(dtms<350&&!e.target.closest('button'))laneMove(e.clientX>innerWidth/2?1:-1);
  }
  touchX=null;
});
// garage: drag to rotate the car
addEventListener('pointerdown',e=>{
  if(G.state==='garage'&&!e.target.closest('#garageui .gpanel,#garageui button')){
    garageDragging=true;garageLastX=e.clientX;}
});
addEventListener('pointermove',e=>{
  if(G.state==='garage'&&garageDragging){garageDragRot+=(e.clientX-garageLastX)*0.009;garageLastX=e.clientX;}
});
addEventListener('pointerup',()=>{garageDragging=false;});

/* ============================== GARAGE ================================= */
function gradientTexture(top,bot){
  const c=document.createElement('canvas');c.width=8;c.height=256;const g=c.getContext('2d');
  const gr=g.createLinearGradient(0,0,0,256);gr.addColorStop(0,top);gr.addColorStop(1,bot);
  g.fillStyle=gr;g.fillRect(0,0,8,256);
  const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;return t;
}
function floorPoolTexture(){
  const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
  const gr=g.createRadialGradient(128,128,10,128,128,128);
  gr.addColorStop(0,'rgba(120,140,160,0.5)');gr.addColorStop(0.5,'rgba(40,48,58,0.25)');gr.addColorStop(1,'rgba(20,24,30,0)');
  g.fillStyle=gr;g.fillRect(0,0,256,256);
  return new THREE.CanvasTexture(c);
}
function buildGarageScene(){
  garageScene=new THREE.Scene();
  // dark studio backdrop (deep navy → charcoal, never pure black)
  const dome=new THREE.Mesh(new THREE.SphereGeometry(60,20,12),
    new THREE.MeshBasicMaterial({map:gradientTexture('#1a2436','#0e1620'),side:THREE.BackSide,fog:false}));
  garageScene.add(dome);
  // glossy reflective floor + soft light pool
  const floor=new THREE.Mesh(new THREE.CircleGeometry(16,48),
    new THREE.MeshStandardMaterial({color:0x11161d,roughness:0.22,metalness:0.65,envMap:carEnvMap(),envMapIntensity:0.5}));
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;garageScene.add(floor);
  const pool=new THREE.Mesh(new THREE.CircleGeometry(6,40),
    new THREE.MeshBasicMaterial({map:floorPoolTexture(),transparent:true,depthWrite:false}));
  pool.rotation.x=-Math.PI/2;pool.position.y=0.01;garageScene.add(pool);
  // turntable
  const table=new THREE.Mesh(new THREE.CylinderGeometry(3.1,3.3,0.18,48),
    new THREE.MeshStandardMaterial({color:0x1b2028,roughness:0.4,metalness:0.6}));
  table.position.y=-0.09;table.receiveShadow=true;garageScene.add(table);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(3.15,0.05,8,60),
    new THREE.MeshStandardMaterial({color:0xF2A93B,emissive:0x7a5210,emissiveIntensity:0.5,roughness:0.4,metalness:0.6}));
  ring.rotation.x=Math.PI/2;ring.position.y=0.02;garageScene.add(ring);
  // studio lighting: key + fill + rim
  const key=new THREE.DirectionalLight(0xFFF3E2,1.35);key.position.set(4,7,6);key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);key.shadow.camera.near=1;key.shadow.camera.far=30;
  key.shadow.camera.left=-6;key.shadow.camera.right=6;key.shadow.camera.top=6;key.shadow.camera.bottom=-6;
  key.shadow.bias=-0.0004;garageScene.add(key,key.target);
  const rim=new THREE.DirectionalLight(0x9Fc0FF,0.9);rim.position.set(-6,5,-6);garageScene.add(rim);
  const hemi2=new THREE.HemisphereLight(0x2a3648,0x0c1017,0.7);garageScene.add(hemi2);
  const amb=new THREE.PointLight(0xFFE6C0,0.5,30);amb.position.set(0,5,4);garageScene.add(amb);
  buildGarageProps();
}

/* ========================= DECOR DE L'ATELIER ==========================
   Cones, caisses et pieces detachees du car-kit, disposes autour du plateau
   tournant. Tout partage l'atlas voitures : un seul materiau, geometries
   clonees depuis le cache -> cout negligeable, et le garage cesse d'etre un
   fond vide.                                                                */
let _propMat=null;
function propMaterial(){
  if(_propMat)return _propMat;
  let map=null;
  if(typeof ASSETS_TEX!=='undefined'&&ASSETS_TEX.car_atlas&&_carAtlasImg){
    map=new THREE.CanvasTexture(_carAtlasImg);
    map.encoding=THREE.sRGBEncoding;map.flipY=false;map.anisotropy=4;
  }
  _propMat=new THREE.MeshStandardMaterial({map,color:map?0xffffff:0x8A9099,
    roughness:0.7,metalness:0.1});
  _propMat.userData.keep=true;
  return _propMat;
}
// Pose un prop du kit : cle du modele, position, rotation Y, echelle.
function garageProp(key,x,z,ry,sc,y,lay){
  const src=MODELS[key];
  if(!src)return null;
  const o=src.scene.clone(true);
  const mat=propMaterial();
  o.traverse(m=>{if(m.isMesh){m.material=mat;m.castShadow=true;m.receiveShadow=true;}});
  o.scale.setScalar(sc||1);
  // `lay` couche le modele : l'axe du pneu est le X, il faut donc basculer de
  // 90 deg autour de Z pour le poser a plat et pouvoir l'empiler.
  const g=new THREE.Group();
  if(lay)o.rotation.z=Math.PI/2;
  g.add(o);
  g.position.set(x,y||0,z);
  g.rotation.y=ry||0;
  garageScene.add(g);
  return g;
}
function buildGarageProps(){
  // La camera du garage est serree : le decor est masse DERRIERE le vehicule
  // (z negatif), la ou le cone de vision s'elargit, et rien ne depasse en
  // bord de cadre (|x| <= 5).
  const rnd=mulberry32(4242);
  const TH=0.36;                                 // epaisseur d'un pneu couche
  // --- deux piles de pneus a plat, en fond ---
  for(let i=0;i<4;i++) garageProp('prop_tire',-3.4,-4.4,i*0.9,1,0.02+i*TH,true);
  for(let i=0;i<3;i++) garageProp('prop_tire', 3.5,-4.8,i*0.7,1,0.02+i*TH,true);
  // roue de course posee contre la pile
  garageProp('prop_wheel_race',-4.2,-3.6,0.6,1);
  // --- caisses empilees, fond gauche ---
  garageProp('prop_box',-2.3,-5.5,0.35,1);
  garageProp('prop_box',-2.25,-5.45,0.9,0.78,0.71);
  garageProp('prop_box',-4.5,-5.1,-0.3,1);
  // --- cones : deux en avant-plan lateral, deux au fond ---
  garageProp('prop_cone',-3.1,1.9,0.3,1);
  garageProp('prop_cone', 3.1,1.9,-0.4,1);
  garageProp('prop_cone', 1.5,-5.7,0.8,1);
  garageProp('prop_cone_flat',-1.1,-6.1,0.9,1);
  // --- pieces detachees au sol ---
  garageProp('prop_drive',2.7,-3.3,0.4,1);
  garageProp('prop_spoiler',-1.5,-3.7,-0.35,1,0.05);
  garageProp('prop_bumper',0.8,-5.0,0.25,1,0.05);
  garageProp('prop_door',-4.9,-2.4,1.1,1);       // rentre dans le cadre
  garageProp('prop_plate',4.3,-2.2,0.2,1,0.02);
  // --- menue quincaillerie semee en fond ---
  for(let i=0;i<10;i++){
    const x=(rnd()-0.5)*7.5, z=-2.8-rnd()*3.2;
    garageProp(rnd()<0.5?'prop_nut':'prop_bolt',x,z,rnd()*6.283,1,0.01);
  }
}
function enterGarage(){
  loadCarAtlas();
  if(!garageScene)buildGarageScene();
  garageScene.add(carGroup);      // reparent the shared car into the studio
  carGroup.position.set(0,0.02,0);carGroup.rotation.set(0,garageDragRot,0);
  carBody.position.set(0,0,0);carBody.rotation.set(0,0,0);
  frontWheels.forEach(w=>w.rotation.y=0);
  applyCarConfig();
  // premiere entree : shaders du studio compiles d'un coup, au clic, plutot
  // qu'au fil des premieres images (a-coups visibles sur telephone)
  if(!garageScene.userData.prechauffe){garageScene.userData.prechauffe=true;prechaufferShaders(garageScene);}
  G.state='garage';garageT=0;
  $('menu').classList.remove('show');
  buildGarageUI();
  $('garageui').classList.add('show');
  AudioSys.unlock();
}
function exitGarage(){
  scene.add(carGroup);            // hand the car back to the world
  $('garageui').classList.remove('show');
  gotoMenu();
}
function commitGarage(){applyCarConfig();saveCarConfig();buildGarageUI();}
function changeVehicleInGarage(i){
  const v=VEHICLES[i];if(!vehicleUnlocked(v))return;
  carConfig.vehicle=i;saveCarConfig();
  buildVehicle();                          // rebuild model (adds to main scene)
  garageScene.add(carGroup);               // move into the studio
  carGroup.position.set(0,0.02,0);carGroup.rotation.set(0,garageDragRot,0);
  carBody.position.set(0,0,0);carBody.rotation.set(0,0,0);
  buildGarageUI();
}
function buildGarageUI(){
  const hex=n=>'#'+n.toString(16).padStart(6,'0');
  $('g_backlbl').textContent=T('mainMenu');
  $('g_hint').textContent=T('gHint');
  // driver stats + style meter
  const st=Stats.load();
  const styleScore=carConfig.paint+carConfig.wheel+carConfig.plate+(carConfig.badge?1:0);
  const stylePct=Math.round(clamp(styleScore/18,0,1)*100);
  $('g_stats').innerHTML=
    `<div class="gstat"><span class="gsv">${esc(st.best)}</span><span class="gsl">${T('bestScore')}</span></div>`+
    `<div class="gstat"><span class="gsv">${esc(st.routes)}</span><span class="gsl">${T('routesDone')}</span></div>`+
    `<div class="gstat"><span class="gsv">${st.lastAcc==null?'—':esc(st.lastAcc)+'%'}</span><span class="gsl">${T('accuracy')}</span></div>`+
    `<div class="gstyle"><span class="gsl">${T('gStyle')}</span><div class="gbar"><div style="width:${stylePct}%"></div></div></div>`;
  // customization rows
  const cats=$('g_cats');cats.innerHTML='';
  const row=(label)=>{const r=document.createElement('div');r.className='gpanel';
    const l=document.createElement('div');l.className='glabel';l.textContent=label;r.appendChild(l);
    const opts=document.createElement('div');opts.className='gopts';r.appendChild(opts);cats.appendChild(r);return opts;};
  // --- vehicle selector (with unlock states) ---
  const lockSvg='<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  const vo=row(T('gVehicle'));vo.classList.add('gvehopts');
  /* Affichage par exigence croissante : la berline d'abord, le concept en
     dernier — on lit sa progression de gauche a droite.
     On trie une COPIE indexee, jamais VEHICLES lui-meme : carConfig.vehicle
     retient un index dans ce tableau, le reordonner changerait la voiture de
     tous les joueurs deja sauvegardes. */
  VEHICLES.map((v,i)=>({v,i}))
    .sort((a,b)=>(a.v.unlock||0)-(b.v.unlock||0)||a.i-b.i)
    .forEach(({v,i})=>{
      const unlocked=vehicleUnlocked(v);
      const b=document.createElement('button');
      b.className='gveh'+(carConfig.vehicle===i?' on':'')+(unlocked?'':' locked');
      b.innerHTML=`<span>${v.name[langueUI()]||v.name.en}</span>`+
        (unlocked?'':`<small>${lockSvg} ${v.unlock} ${T('gRoutes')}</small>`);
      if(unlocked)b.onclick=()=>changeVehicleInGarage(i);else b.disabled=true;
      vo.appendChild(b);
    });
  // --- current vehicle stat bars ---
  const cur=VEHICLES[carConfig.vehicle];
  const bardiv=document.createElement('div');bardiv.className='gvbars';
  const bar=(lbl,val,col)=>`<div class="gvbar"><span>${lbl}</span><div class="gvtrack"><div style="width:${Math.round(val*100)}%;background:${col}"></div></div></div>`;
  bardiv.innerHTML=bar(T('gSpeedStat'),cur.bars.speed,'linear-gradient(90deg,#F2A93B,#F2C46B)')+
    bar(T('gGripStat'),cur.bars.grip,'linear-gradient(90deg,#8FBF3F,#3A7D44)')+
    bar(T('gAccelStat'),cur.bars.accel,'linear-gradient(90deg,#2E6E8E,#5AA0BE)');
  cats.appendChild(bardiv);
  const swatches=(cat,key)=>{const o=row(T(key==='paint'?'gPaint':key==='wheel'?'gWheel':key==='plate'?'gPlate':'gCharm'));
    CAROPTS[cat].forEach((p,i)=>{const b=document.createElement('button');
      const none=p[1]==null;
      b.className='gsw'+(carConfig[key]===i?' on':'')+(none?' gnone':'');
      if(!none)b.style.background=hex(p[1]);
      b.setAttribute('aria-label',p[0]);b.title=p[0];
      b.onclick=()=>{carConfig[key]=i;commitGarage();};o.appendChild(b);});};
  swatches('paint','paint');
  swatches('plate','plate');
  // badge L toggle
  let o=row(T('gBadge'));
  [[T('on'),true],[T('off'),false]].forEach(([lab,v])=>{const b=document.createElement('button');
    b.className='gchip'+(carConfig.badge===v?' on':'');b.textContent=lab;
    b.onclick=()=>{carConfig.badge=v;commitGarage();};o.appendChild(b);});
}

/* ======================= ECRANS DES PROFILS ============================
   Hub (choisir / creer) + formulaire (creer / se connecter).
   Regles suivies : label visible par champ, erreur sous le champ concerne
   et annoncee (role=alert), focus renvoye sur le premier champ fautif,
   cibles tactiles >= 44px, sortie possible partout (Annuler / Echap),
   action destructive isolee, en rouge, et confirmee en deux temps.
   ====================================================================== */
const SVG_LOCK='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10.5" width="16" height="10.5" rx="2.2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/></svg>';
const SVG_CHECK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const SVG_WARN='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.6v5.2M12 16.2v.01"/></svg>';
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ======================= ECRANS DE COMPTE ==============================
   Trois etats : pas de session (invite), formulaire, session ouverte.
   Regles d'interface : label visible par champ, erreur sous le champ fautif
   et annoncee, focus renvoye sur la premiere erreur, cibles >= 44 px,
   sortie possible partout, action destructive isolee et confirmee.
   ====================================================================== */
const CLOUD=typeof DutwareCloud!=='undefined'&&DutwareCloud.actif;
let authMode='signup';          // 'signup' | 'login' | 'reset' | 'sent'
let authTarget=null;            // compte vise en connexion directe
let delArmed=false, delTimer=null;

function statsOf(id){
  try{return JSON.parse(PStore.raw(id,'tugende_stats'))||{routes:0,best:0};}
  catch(e){return {routes:0,best:0};}
}
function progressOf(id){
  try{return Object.assign(Progress.vide(),JSON.parse(PStore.raw(id,'tug_progress'))||{});}
  catch(e){return Progress.vide();}
}
function fieldError(inputId,errId,msg){
  const inp=$(inputId),err=$(errId);
  if(err)err.innerHTML=msg?SVG_WARN+'<span>'+esc(msg)+'</span>':'';
  if(inp)inp.setAttribute('aria-invalid',msg?'true':'false');
  return !msg;
}
function clearAuthErrors(){
  ['auth_login|auth_loginerr','auth_name|auth_nameerr','auth_mail|auth_mailerr',
   'auth_pw|auth_pwerr','auth_pw2|auth_pw2err'].forEach(x=>{
    const [a,b]=x.split('|');fieldError(a,b,'');
  });
}

/* ------------------------- panneau de compte ------------------------- */
function dateCourte(ms){
  const d=new Date(ms);
  return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear();
}
function renderAccount(){
  const corps=$('acc_body'),actions=$('acc_actions');
  if(!corps)return;
  const u=Profiles.active();
  $('acc_title').textContent=T('accTitle');
  corps.innerHTML='';actions.innerHTML='';

  if(u){
    /* --- session ouverte : fiche du joueur --- */
    const pr=Progress.load(),st=Stats.load();
    const nv=pr.level, bas=xpDuNiveau(nv), haut=xpDuNiveau(nv+1);
    const pct=Math.max(0,Math.min(100,Math.round(100*(pr.xp-bas)/Math.max(1,haut-bas))));
    corps.innerHTML=
      '<div class="acc-carte">'+
        '<span class="acc-plaque"><i>RW</i><b>'+esc(u.username)+'</b></span>'+
        '<span class="acc-id">'+
          '<span class="acc-mail">'+esc(u.email||T('accNoMail'))+(u.cloud?' · '+esc(T('accOnline')):'')+'</span>'+
          '<span class="acc-niv"><b>'+T('accLevel')+' '+esc(nv)+'</b>'+
            '<small>'+esc(pr.xp)+' XP · '+esc(Math.max(0,haut-pr.xp))+' '+T('accToNext')+'</small></span>'+
          '<span class="acc-jauge"><div style="width:'+(pct||0)+'%"></div></span>'+
        '</span>'+
      '</div>'+
      '<div class="acc-grille">'+
        '<div class="acc-case"><b>'+esc(pr.games_played)+'</b><span>'+esc(T('accGames'))+'</span></div>'+
        '<div class="acc-case"><b>'+esc(Math.max(pr.best_score,st.best||0))+'</b><span>'+esc(T('bestScore'))+'</span></div>'+
        '<div class="acc-case ok"><b>'+esc(pr.correct_answers)+'</b><span>'+esc(T('accRight'))+'</span></div>'+
        '<div class="acc-case ko"><b>'+esc(pr.wrong_answers)+'</b><span>'+esc(T('accWrong'))+'</span></div>'+
        '<div class="acc-case"><b>'+esc(st.routes)+'</b><span>'+esc(T('routesDone'))+'</span></div>'+
        '<div class="acc-case"><b>'+ErrorBook.count()+'</b><span>'+esc(T('accToFix'))+'</span></div>'+
      '</div>'+
      '<div class="acc-sect">'+esc(T('accExams'))+'</div>'+
      (function(){
        const h=ExamHistory.load().slice(-6).reverse();
        if(!h.length)return '<div class="acc-vide">'+esc(T('accNoExam'))+'</div>';
        return '<div class="acc-exam">'+h.map(e=>
          '<div class="acc-ligne '+(e.passed?'reussi':'rate')+'">'+
            (e.passed?SVG_CHECK:'')+
            '<span class="date">'+dateCourte(e.taken_at)+'</span>'+
            '<span class="note">'+esc(e.score)+'/'+esc(e.total)+'</span></div>').join('')+'</div>';
      })();
    const deco=document.createElement('button');
    deco.className='btn abtn ghost';deco.id='acc_logout';deco.textContent=T('accLogout');
    deco.addEventListener('click',logout);
    const fermer=document.createElement('button');
    fermer.className='btn abtn primary';fermer.textContent=T('close');
    fermer.addEventListener('click',closeAccount);
    actions.appendChild(fermer);actions.appendChild(deco);
    $('acc_dangerwrap').hidden=false;
  }else{
    /* --- pas de session : invitation + comptes de l'appareil --- */
    const st=Stats.load();
    corps.innerHTML='<p class="asub">'+esc(T('accSubOut'))+'</p>';
    const liste=Profiles.all();
    if(liste.length){
      const d=document.createElement('div');d.className='acc-sect';
      d.textContent=T('accOnDevice');corps.appendChild(d);
      const box=document.createElement('div');box.className='plist';
      liste.forEach(p=>{
        const pr=progressOf(p.id);
        const b=document.createElement('button');
        b.type='button';b.className='pcell';
        b.innerHTML=
          '<span class="pav" aria-hidden="true">'+esc((p.username.trim()[0]||'?').toUpperCase())+'</span>'+
          '<span class="pinfo"><span class="pnm">'+esc(p.username)+
            (p.password_hash||p.cloud?SVG_LOCK:'')+'</span>'+
          '<span class="pmt">'+T('accLevel')+' '+esc(pr.level)+' · '+esc(pr.xp)+' XP</span></span>';
        b.addEventListener('click',()=>{
          if(p.password_hash||p.cloud)openAuth('login',p); else useProfile(p.id);
        });
        box.appendChild(b);
      });
      corps.appendChild(box);
    }
    if(st.routes)
      corps.insertAdjacentHTML('beforeend',
        '<p class="phint">'+esc(T('accGuestHas'))+' '+esc(st.routes)+' '+esc(T('routesDone'))+'.</p>');
    const creer=document.createElement('button');
    creer.className='btn abtn primary';creer.textContent=T('accSignup');
    creer.addEventListener('click',()=>openAuth('signup'));
    const entrer=document.createElement('button');
    entrer.className='btn abtn ghost';entrer.textContent=T('accLogin');
    entrer.addEventListener('click',()=>openAuth('login'));
    const fermer=document.createElement('button');
    fermer.className='btn abtn ghost';fermer.textContent=T('accGuestPlay');
    fermer.addEventListener('click',closeAccount);
    actions.appendChild(creer);actions.appendChild(entrer);actions.appendChild(fermer);
    $('acc_dangerwrap').hidden=true;
  }
  disarmDelete();
}
function disarmDelete(){
  delArmed=false;clearTimeout(delTimer);
  const b=$('acc_del');if(!b)return;
  b.classList.remove('armed');b.textContent=T('accDelete');
}
function openAccount(){
  renderAccount();
  $('accountui').classList.add('show');
  AudioSys.blip&&AudioSys.blip();
}
function closeAccount(){$('accountui').classList.remove('show');disarmDelete();}

/* Bascule de session : progression, garage et vehicule suivent le joueur. */
function useProfile(id){
  Profiles.setActive(id);
  loadCarConfig();
  const v=VEHICLES[carConfig.vehicle];
  if(!v||!vehicleUnlocked(v)){carConfig.vehicle=0;saveCarConfig();}
  buildVehicle();applyCarConfig();
  refreshPlayerChip();refreshStudyButtons();renderAccount();
  const nm=Profiles.name();
  toast(nm?T('accHello')+' '+nm+' !':T('accGuest'));
}
function logout(){
  if(cloudActive()){clearTimeout(syncTimer);DutwareCloud.deconnecter();}
  Profiles.logout();
  useProfile(null);
  toast(T('accBye'));
}

/* ------------------------- formulaire ------------------------- */
function openAuth(mode,cible){
  authMode=mode;authTarget=cible||null;
  clearAuthErrors();
  ['auth_login','auth_name','auth_mail','auth_pw','auth_pw2'].forEach(id=>{$(id).value='';});
  setPwVisible(false);disarmForgot();
  const inscription=mode==='signup', reinit=mode==='reset';
  const actifLocal=Profiles.active()&&!Profiles.active().cloud;
  $('auth_title').textContent=T(reinit?'accResetTitle':inscription?'accSignup':'accLogin');
  $('auth_sub').textContent=reinit?''
    :inscription
    ?((Profiles.activeId()===null&&guestHasProgress())||(CLOUD&&actifLocal)?T('accWillMove')
       :T(CLOUD?'accSignupSubCloud':'accSignupSub'))
    :(authTarget?authTarget.username+' — '+T('accLoginSub'):T('accLoginSub'));
  $('auth_pw').closest('.field').hidden=false;   // apres un ecran « e-mail envoye »
  $('auth_loginfield').hidden=inscription||reinit||!!authTarget;
  $('auth_namefield').hidden=!inscription;
  $('auth_mailfield').hidden=!inscription;
  $('auth_pw2field').hidden=!(inscription||reinit);
  $('auth_pwhelp').hidden=!(inscription||reinit);
  $('auth_pwhelp').textContent=T(CLOUD?'accPwRuleCloud':'accPwRule');
  $('auth_pw').autocomplete=inscription||reinit?'new-password':'current-password';
  $('auth_go').textContent=T(reinit?'accResetGo':inscription?'accSignupGo':'accLoginGo');
  $('auth_cancel').hidden=false;
  $('auth_swap').textContent=T(inscription?'accHaveOne':'accNoneYet');
  $('auth_swap').hidden=!!authTarget||reinit;
  // anti-robot : inscription, et connexion d'un compte en ligne (pas d'un profil local)
  if(CLOUD&&(inscription||(mode==='login'&&(!authTarget||authTarget.cloud))))Captcha.montrer();
  else Captcha.cacher();
  $('auth_forgot').hidden=!(mode==='login'&&(authTarget
    ?(authTarget.password_hash||(CLOUD&&authTarget.cloud))
    :CLOUD));
  $('authbox').classList.add('show');
  setTimeout(()=>{const f=inscription?$('auth_name'):(authTarget||reinit?$('auth_pw'):$('auth_login'));
    f&&f.focus();},260);
}
/* Lien e-mail a code : on demande un geste avant de le consommer. */
let pendingLink=null;
function showVerify(lien){
  pendingLink=lien;
  authMode='verify';authTarget=null;
  clearAuthErrors();
  $('auth_form').querySelectorAll('.field').forEach(f=>{f.hidden=true;});
  Captcha.cacher();
  $('auth_title').textContent=T({signup:'accVerSignup',recovery:'accVerRecovery',invite:'accVerInvite',
    email_change:'accVerEmail',magiclink:'accVerMagic'}[lien.type]||'accVerSignup');
  $('auth_sub').textContent=T('accVerSub');
  $('auth_go').disabled=false;$('auth_go').textContent=T('accContinue');
  $('auth_cancel').hidden=false;$('auth_swap').hidden=true;$('auth_forgot').hidden=true;
  $('authbox').classList.add('show');
  setTimeout(()=>$('auth_go').focus(),260);
}
function submitVerify(){
  const lien=pendingLink;if(!lien)return closeAuth();
  const b=$('auth_go');b.disabled=true;b.innerHTML='<span class="spin" aria-hidden="true"></span>';
  DutwareCloud.verifierCode(lien).then(res=>{
    pendingLink=null;b.disabled=false;closeAuth();
    if(res.partiel){toast(T('accMailHalf'));return;}
    cloudSignedIn(res.user);
    if(lien.type==='recovery'||lien.type==='invite')setTimeout(()=>openAuth('reset'),400);
    else if(lien.type==='email_change')setTimeout(()=>toast(T('accMailChanged')),1200);
    else if(lien.type==='signup')setTimeout(()=>toast(T('accConfirmed')),1200);
  }).catch(e=>{
    pendingLink=null;b.disabled=false;closeAuth();
    toast(cloudMsg(e.code==='offline'?'offline':'link_expired'));
  });
}
function showAuthSent(msg){
  authMode='sent';
  clearAuthErrors();
  $('auth_form').querySelectorAll('.field').forEach(f=>{f.hidden=true;});
  $('auth_sub').textContent=msg;
  $('auth_go').disabled=false;$('auth_go').textContent=T('close');
  $('auth_cancel').hidden=true;$('auth_swap').hidden=true;$('auth_forgot').hidden=true;
  $('auth_go').focus();
}
function closeAuth(){
  $('authbox').classList.remove('show');
  const a=document.activeElement;if(a&&a.blur)a.blur();
}
function setPwVisible(on){
  ['auth_pw','auth_pw2'].forEach(id=>{const el=$(id);if(el)el.type=on?'text':'password';});
  const t=$('auth_pwtog');
  if(t){t.textContent=on?T('fHide'):T('fShow');t.setAttribute('aria-pressed',on?'true':'false');}
}
function busySubmit(on){
  const b=$('auth_go');if(!b)return;
  b.disabled=on;
  b.innerHTML=on?'<span class="spin" aria-hidden="true"></span>'
                :esc(T(authMode==='reset'?'accResetGo':authMode==='signup'?'accSignupGo':authMode==='verify'?'accContinue':'accLoginGo'));
}
const RE_MAIL=/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;
/* Regle de robustesse : 8 caracteres, au moins une lettre et un chiffre.
   Assez pour ecarter « 1234 », assez simple pour etre tapee au doigt. */
function pwFaible(pw){
  if(pw.length<8)return 'accPwShort';
  if(!/[A-Za-zÀ-ÿ]/.test(pw)||!/[0-9]/.test(pw))return 'accPwMix';
  return null;
}
function submitAuth(){
  if(authMode==='sent'){closeAuth();closeAccount();return;}
  if(authMode==='verify')return submitVerify();
  if(authMode==='reset')return submitReset();
  clearAuthErrors();
  const pw=$('auth_pw').value;
  if(authMode==='signup'&&CLOUD)return submitCloudSignup(pw);
  if(authMode==='login'&&CLOUD){
    // compte en ligne vise depuis la liste, ou e-mail sans profil local
    if(authTarget&&authTarget.cloud)return submitCloudLogin(authTarget.email,pw);
    if(!authTarget){
      const v=$('auth_login').value.trim();
      const loc=Profiles.localByLogin(v);
      if(!v)return fieldError('auth_login','auth_loginerr',T('eLoginNeed'))||$('auth_login').focus();
      if(!loc){
        if(!RE_MAIL.test(v))return fieldError('auth_login','auth_loginerr',T('accUseMail'))||$('auth_login').focus();
        return submitCloudLogin(v,pw);
      }
      // profil local trouve : connexion locale ; mais si le mot de passe ne
      // correspond pas et que c'est une adresse e-mail, on essaie en ligne
      if(loc.password_hash&&pw&&RE_MAIL.test(v)&&hashPw(pw,loc.salt)!==loc.password_hash)
        return submitCloudLogin(v,pw);
    }
  }
  if(authMode==='signup'){
    const nom=$('auth_name').value.trim(), mail=$('auth_mail').value.trim();
    const reserve=['en','fr','rw'].some(l=>I18N.accGuest[l].toLowerCase()===nom.toLowerCase());
    if(nom.length<2||nom.length>16)
      return fieldError('auth_name','auth_nameerr',T('eName'))||$('auth_name').focus();
    if(reserve||Profiles.byName(nom))
      return fieldError('auth_name','auth_nameerr',T('eNameUsed'))||$('auth_name').focus();
    if(!RE_MAIL.test(mail))
      return fieldError('auth_mail','auth_mailerr',T('eMail'))||$('auth_mail').focus();
    if(Profiles.byEmail(mail))
      return fieldError('auth_mail','auth_mailerr',T('eMailUsed'))||$('auth_mail').focus();
    const faible=pwFaible(pw);
    if(faible)return fieldError('auth_pw','auth_pwerr',T(faible))||$('auth_pw').focus();
    if(pw!==$('auth_pw2').value)
      return fieldError('auth_pw2','auth_pw2err',T('ePassMatch'))||$('auth_pw2').focus();
    busySubmit(true);
    // On note l'etat AVANT la creation : Profiles.create ouvre la session,
    // et s'inscrire alors qu'on est deja connecte ne doit rien deplacer.
    const etaitInvite=Profiles.activeId()===null;
    const reprise=etaitInvite&&guestHasProgress();
    setTimeout(()=>{
      const salt=newSalt();
      const id=Profiles.create(nom,mail,salt,hashPw(pw,salt));
      if(reprise)transferGuestTo(id);       // la progression suit le joueur
      busySubmit(false);closeAuth();closeAccount();
      useProfile(id);                       // connexion automatique
      setTimeout(()=>toast(T(reprise?'accMoved':'accCreated')),900);
    },30);
  }else{
    const cible=authTarget||Profiles.localByLogin($('auth_login').value.trim());
    if(!authTarget&&!$('auth_login').value.trim())
      return fieldError('auth_login','auth_loginerr',T('eLoginNeed'))||$('auth_login').focus();
    if(!cible)
      return fieldError('auth_login','auth_loginerr',T('eNoAccount'))||$('auth_login').focus();
    if(!cible.password_hash){                // compte historique sans mot de passe
      closeAuth();closeAccount();useProfile(cible.id);return;
    }
    if(!pw)return fieldError('auth_pw','auth_pwerr',T('ePassNeed'))||$('auth_pw').focus();
    busySubmit(true);
    setTimeout(()=>{
      const ok=hashPw(pw,cible.salt)===cible.password_hash;
      busySubmit(false);
      if(!ok){fieldError('auth_pw','auth_pwerr',T('ePassWrong'));
        $('auth_pw').select();$('auth_pw').focus();return;}
      closeAuth();closeAccount();useProfile(cible.id);
    },30);
  }
}

/* ----------------------- comptes en ligne (Supabase) ----------------------
   Memes ecrans que les profils locaux ; seule la verification change de
   place. Hors ligne / version fichier : CLOUD est faux et rien ne change. */
function cloudMsg(code){
  return T({offline:'accOffline',too_many:'accTooMany',not_confirmed:'accNotConfirmed',
    bad_login:'accBadLogin',session:'accSessionEnded',link_expired:'accLinkExpired',
    link_bad:'accLinkExpired',weak_password:'accPwShort',same_password:'accSamePw',
    bad_email:'eMail',exists:'eMailUsed',not_open:'accNotOpen',captcha:'accCaptcha'}[code]||'accServerErr');
}
/* --------- verification anti-robot : Cloudflare Turnstile ---------------
   Active seulement si une cle de site est configuree (config/public.json).
   Le script de Cloudflare n'est charge qu'a l'ouverture d'un formulaire de
   compte en ligne : un invite qui ne l'ouvre pas ne contacte personne. */
const Captcha={
  id:null,jeton:null,charge:null,
  actif(){return CLOUD&&!!DutwareCloud.turnstile;},
  charger(){
    if(this.charge)return this.charge;
    this.charge=new Promise((ok,ko)=>{
      const sc=document.createElement('script');
      sc.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      sc.async=true;sc.onload=ok;sc.onerror=()=>{this.charge=null;ko(new Error('captcha'));};
      document.head.appendChild(sc);
    });
    return this.charge;
  },
  async montrer(){
    const box=$('auth_captcha');
    if(!this.actif()){box.hidden=true;return;}
    box.hidden=false;
    try{await this.charger();}catch(e){return;}
    if(this.id!==null){this.reset();return;}
    this.id=window.turnstile.render(box,{
      sitekey:DutwareCloud.turnstile,
      appearance:'interaction-only',theme:'light',size:'flexible',
      language:LANG==='fr'?'fr':'en',
      callback:t=>{this.jeton=t;},
      'expired-callback':()=>{this.jeton=null;},
      'error-callback':()=>{this.jeton=null;},
    });
  },
  cacher(){$('auth_captcha').hidden=true;},
  reset(){this.jeton=null;if(this.id!==null&&window.turnstile)window.turnstile.reset(this.id);},
  /* Jeton a usage unique ; attend quelques secondes s'il n'est pas pret. */
  async obtenir(){
    if(!this.actif())return null;
    for(let i=0;i<40&&!this.jeton;i++)await new Promise(r=>setTimeout(r,250));
    if(!this.jeton)throw Object.assign(new Error('captcha'),{code:'captcha'});
    const t=this.jeton;this.jeton=null;
    return t;
  },
};
/* Inscription en attente de confirmation : on retient sur CET appareil
   quelle progression devra suivre le joueur quand il reviendra confirme. */
function readPending(){
  try{const x=JSON.parse(localStorage.getItem('dw_pending'));
    return x&&Date.now()-x.at<7*864e5?x:null;}catch(e){return null;}
}
function submitCloudSignup(pw){
  const nom=$('auth_name').value.trim(), mail=$('auth_mail').value.trim();
  const reserve=['en','fr','rw'].some(l=>I18N.accGuest[l].toLowerCase()===nom.toLowerCase());
  if(nom.length<2||nom.length>16)
    return fieldError('auth_name','auth_nameerr',T('eName'))||$('auth_name').focus();
  if(reserve)
    return fieldError('auth_name','auth_nameerr',T('eNameUsed'))||$('auth_name').focus();
  if(!RE_MAIL.test(mail))
    return fieldError('auth_mail','auth_mailerr',T('eMail'))||$('auth_mail').focus();
  const faible=pwFaible(pw);
  if(faible)return fieldError('auth_pw','auth_pwerr',T(faible))||$('auth_pw').focus();
  if(pw!==$('auth_pw2').value)
    return fieldError('auth_pw2','auth_pw2err',T('ePassMatch'))||$('auth_pw2').focus();
  const act=Profiles.active();
  const from=!act?(guestHasProgress()?null:'none'):(act.cloud?'none':act.id);
  busySubmit(true);
  Captcha.obtenir().then(cap=>DutwareCloud.inscrire(mail,pw,nom,LANG||'en',cap)).then(()=>{
    localStorage.setItem('dw_pending',JSON.stringify({email:mail.toLowerCase(),from,at:Date.now()}));
    busySubmit(false);
    showAuthSent(T('accCheckMail').replace('{mail}',mail));
  }).catch(e=>{
    busySubmit(false);Captcha.reset();
    if(e.code==='bad_email'||e.code==='exists')
      return fieldError('auth_mail','auth_mailerr',cloudMsg(e.code))||$('auth_mail').focus();
    fieldError('auth_pw','auth_pwerr',cloudMsg(e.code));$('auth_pw').focus();
  });
}
function submitCloudLogin(mail,pw){
  if(!pw)return fieldError('auth_pw','auth_pwerr',T('ePassNeed'))||$('auth_pw').focus();
  busySubmit(true);
  Captcha.obtenir().then(cap=>DutwareCloud.connecter(mail,pw,cap)).then(sess=>{
    busySubmit(false);closeAuth();closeAccount();
    cloudSignedIn(sess.user);
  }).catch(e=>{
    busySubmit(false);Captcha.reset();
    fieldError('auth_pw','auth_pwerr',cloudMsg(e.code));
    $('auth_pw').select();$('auth_pw').focus();
  });
}
function submitReset(){
  clearAuthErrors();
  const pw=$('auth_pw').value;
  const faible=pwFaible(pw);
  if(faible)return fieldError('auth_pw','auth_pwerr',T(faible))||$('auth_pw').focus();
  if(pw!==$('auth_pw2').value)
    return fieldError('auth_pw2','auth_pw2err',T('ePassMatch'))||$('auth_pw2').focus();
  busySubmit(true);
  DutwareCloud.changerMotDePasse(pw).then(()=>{
    DutwareCloud.deconnecterAutres();   // les autres appareils devront se reconnecter
    busySubmit(false);closeAuth();toast(T('accResetDone'));
  }).catch(e=>{
    busySubmit(false);
    fieldError('auth_pw','auth_pwerr',cloudMsg(e.code==='session'?'link_expired':e.code));
    $('auth_pw').focus();
  });
}
/* Session en ligne ouverte (connexion, ou retour d'un lien e-mail). */
function cloudSignedIn(user){
  const {id}=Profiles.upsertCloud(user);
  const pend=readPending();
  let suite=false;
  if(pend&&user.email&&pend.email===user.email.toLowerCase()){
    if(pend.from===null){
      if(Profiles.activeId()===null&&guestHasProgress()){transferGuestTo(id);suite=true;}
    }else if(pend.from!=='none'&&Profiles.all().some(x=>x.id===pend.from)){
      copyProfileTo(pend.from,id);suite=true;
    }
    localStorage.removeItem('dw_pending');
  }
  useProfile(id);
  if(suite)setTimeout(()=>toast(T('accMoved')),900);
  cloudSync();
  return suite;
}
function cloudActive(){
  const p=Profiles.active();
  return CLOUD&&p&&p.cloud?p:null;
}
function scheduleCloudSync(){
  if(!cloudActive())return;
  clearTimeout(syncTimer);syncTimer=setTimeout(cloudSync,2500);
}
/* Envoie la progression locale ; le serveur garde le maximum de chaque
   compteur et renvoie le resultat, qu'on reprend ici : rien ne recule,
   ni d'un cote ni de l'autre. Silencieux hors ligne : on reessaiera. */
async function cloudSync(){
  const p=cloudActive();if(!p)return;
  try{
    const srv=await DutwareCloud.synchroniser(Progress.load());
    if(!srv||cloudActive()!==p)return;
    const loc=Progress.load();let change=false;
    ['xp','games_played','best_score','correct_answers','wrong_answers'].forEach(k=>{
      const v=Math.max(loc[k]||0,srv[k]||0);if(v!==loc[k]){loc[k]=v;change=true;}
    });
    if(change){syncMute=true;try{Progress.save(loc);}finally{syncMute=false;}}
    if(srv.username&&srv.username!==p.username){p.username=srv.username;Profiles.save();}
    refreshPlayerChip();
    if($('accountui').classList.contains('show'))renderAccount();
  }catch(e){
    if(e.code==='session')cloudSessionEnded();
  }
}
function cloudSessionEnded(){
  if(!cloudActive())return;
  DutwareCloud.oublierSession();
  Profiles.logout();useProfile(null);
  setTimeout(()=>toast(T('accSessionEnded')),900);
}
/* Au demarrage : retour d'un lien e-mail, ou reprise de la session. */
async function initCloud(){
  if(!CLOUD)return;
  // 1. lien e-mail a code (modeles Phase 5) : verifie apres un geste
  const lien=DutwareCloud.lireLienCode();
  if(lien){
    if(lien.error){toast(T('accLinkExpired'));return;}
    setTimeout(()=>showVerify(lien),1700);   // apres l'ecran d'accueil
    return;
  }
  // 2. ancien format (#access_token=…), pour les liens deja envoyes
  let retour=null;
  try{retour=await DutwareCloud.lireRetour();}catch(e){retour={error:'link_bad'};}
  if(retour){
    if(retour.error){toast(T('accLinkExpired'));return;}
    cloudSignedIn(retour.user);
    if(retour.type==='recovery')setTimeout(()=>openAuth('reset'),600);
    else if(retour.type==='signup')setTimeout(()=>toast(T('accConfirmed')),1800);
    return;
  }
  const p=cloudActive();
  if(!p)return;
  const sess=DutwareCloud.session();
  if(!sess||!sess.user||'sb_'+sess.user.id!==p.id){
    // compte en ligne actif sans session valide pour lui : on le ferme
    Profiles.logout();useProfile(null);return;
  }
  cloudSync();   // renouvelle la session au passage, et met a jour le profil
}
let forgotArmed=false, forgotTimer=null;
function disarmForgot(){
  forgotArmed=false;clearTimeout(forgotTimer);
  const b=$('auth_forgot');if(!b)return;
  b.classList.remove('armed');b.textContent=T('fForgot');
}
function forgotPassword(){
  // compte en ligne : lien de reinitialisation par e-mail (rien n'est efface)
  if(CLOUD&&(!authTarget||authTarget.cloud)){
    const mail=authTarget?authTarget.email:$('auth_login').value.trim();
    if(!RE_MAIL.test(mail||''))
      return fieldError('auth_login','auth_loginerr',T('accNeedMail'))||$('auth_login').focus();
    $('auth_forgot').disabled=true;
    Captcha.obtenir().then(cap=>DutwareCloud.demanderReinitialisation(mail,cap)).then(()=>{
      $('auth_forgot').disabled=false;showAuthSent(T('accResetSent'));
    }).catch(e=>{
      $('auth_forgot').disabled=false;Captcha.reset();
      fieldError('auth_pw','auth_pwerr',cloudMsg(e.code));
    });
    return;
  }
  if(!authTarget)return;
  if(!forgotArmed){
    forgotArmed=true;
    const b=$('auth_forgot');b.classList.add('armed');b.textContent=T('fForgotAsk');
    forgotTimer=setTimeout(disarmForgot,5000);
    return;
  }
  Profiles.remove(authTarget.id);
  disarmForgot();closeAuth();
  useProfile(null);toast(T('accDeleted'));
}
function deleteActiveProfile(){
  const id=Profiles.activeId();if(!id)return;
  if(!delArmed){
    delArmed=true;
    const b=$('acc_del');b.classList.add('armed');b.textContent=T('accDelArm');
    delTimer=setTimeout(disarmDelete,4000);
    return;
  }
  if(cloudActive()){
    // compte en ligne : supprime sur le serveur d'abord ; en cas d'echec,
    // rien n'est efface sur l'appareil
    const b=$('acc_del');b.disabled=true;
    DutwareCloud.supprimerCompte().then(()=>{
      b.disabled=false;clearTimeout(syncTimer);
      Profiles.remove(id);disarmDelete();useProfile(null);toast(T('accDeleted'));
    }).catch(()=>{b.disabled=false;disarmDelete();toast(T('accDelFail'));});
    return;
  }
  Profiles.remove(id);
  disarmDelete();useProfile(null);toast(T('accDeleted'));
}
/* ----------------- premier lancement : compte propose, pas impose -------- */
function maybeWelcomeAccount(){
  if(localStorage.getItem('tug_welcomed')==='1')return false;
  if(Profiles.activeId())return false;
  localStorage.setItem('tug_welcomed','1');
  $('wa_title').textContent=T('accWelcome');
  $('wa_sub').textContent=T('accWelcomeSub');
  $('wa_note').textContent=T('accWelcomeNote');
  $('wa_create').textContent=T('accSignup');
  $('wa_guest').textContent=T('accGuestPlay');
  $('welcomeacc').classList.add('show');
  return true;
}
function closeWelcome(){$('welcomeacc').classList.remove('show');}

function applyAccountTexts(){
  $('stub_account_lbl').textContent=T('accountLbl');
  $('acc_title').textContent=T('accTitle');
  $('acc_del').textContent=T('accDelete');
  $('auth_cancel').textContent=T('fCancel');
  $('auth_pwtog').textContent=$('auth_pw').type==='text'?T('fHide'):T('fShow');
  $('auth_pwhelp').textContent=T(CLOUD?'accPwRuleCloud':'accPwRule');
  if(!forgotArmed)$('auth_forgot').textContent=T('fForgot');
  document.querySelector('label[for=auth_login]').innerHTML=
    esc(T('accIdent'))+' <span class="req" aria-hidden="true">*</span>';
  document.querySelector('label[for=auth_name]').innerHTML=
    esc(T('fName'))+' <span class="req" aria-hidden="true">*</span>';
  document.querySelector('label[for=auth_mail]').innerHTML=
    esc(T('accMail'))+' <span class="req" aria-hidden="true">*</span>';
  document.querySelector('label[for=auth_pw]').textContent=T('fPass');
  document.querySelector('label[for=auth_pw2]').textContent=T('fPass2');
  if($('accountui').classList.contains('show'))renderAccount();
}


/* ============================ MENU / BOOT =============================== */
function gotoMenu(){
  G.state='menu';
  // l'examen et la revision sont des parenthèses : on rend au joueur le mode
  // qu'il avait choisi dans le selecteur, sinon le bouton DUTWARE! relancerait
  // un examen sans l'avoir demande
  if(modeCfg().isExam||modeCfg().isReview){
    const m=localStorage.getItem('tug_mode');
    gameMode=MODE_KEYS.includes(m)?m:'journey';
    refreshModeChips();
  }
  showTouchPad(false);G.moodTarget=0;applyMood(0);G.paused=false;G.countdown=0;
  $('timerbox').classList.remove('show');
  // Le menu part toujours d'une table nette : la bulle du tutoriel et ses
  // deux cartes sont retirees dans tous les cas. Ce nettoyage etait conditionne
  // a tutorialActive, si bien qu'une bulle laissee par une sortie de tutoriel
  // deja desactive flottait par-dessus l'ecran d'accueil.
  hideTutGuide();
  $('tutwelcome').classList.remove('show');
  $('tutcomplete').classList.remove('show');
  $('lesson').classList.remove('show');
  if(G.tutorialActive){
    G.tutorialActive=false;restoreTutorialMode();
  }
  refreshPlayerChip();
  refreshStudyButtons();
  $('hud').classList.remove('show');
  $('results').classList.remove('show');
  montrerRuban(false);
  $('pausemenu').classList.remove('show');
  $('countdown').classList.remove('show');
  $('pausebtn').classList.add('hidden');
  $('menu').classList.add('show');
  CarAudio.stop();AudioSys.engine(0,0);
}
function applyLangTexts(){
  $('menutag').textContent=T('playTag');
  $('stub_garage_lbl').textContent=T('garage');
  $('stub_journey_lbl').textContent=T('journey');
  $('stub_settings_lbl').textContent=T('settings');
  refreshPlayerChip();
  $('btn_replay').textContent=T('replay');
  $('btn_continue').textContent=T('cont');
  $('btn_menu').textContent=T('menuLbl');
  $('set_title').textContent=T('settings');
  $('menu_safety').textContent=T('safety');
  $('lbl_sound').textContent=T('sound');
  $('lbl_music').textContent=T('music');
  $('lbl_vmaster').textContent=T('vMaster');
  $('lbl_vengine').textContent=T('vEngine');
  $('lbl_veffects').textContent=T('vEffects');
  $('lbl_vmusic').textContent=T('vMusic');
  [['vol_master','master'],['vol_engine','engine'],['vol_effects','effects'],['vol_music','music']]
    .forEach(([id,k])=>{const el=$(id);if(el)el.value=Math.round(AudioMix.get(k)*100);});
  $('lbl_cinema').textContent=T('cinema');
  $('mode_lbl').textContent=T('modeLbl');
  MODE_KEYS.forEach(k=>{$('m_'+k).textContent=T('m_'+k);});
  refreshModeChips();
  $('lbl_lang').textContent=T('language');
  $('set_close').textContent=T('close');
  $('set_legal').textContent=T('legal');
  $('lg_title').textContent=T('legal');
  $('lg_h1').textContent=T('lgWarnH'); $('lg_p1').textContent=T('lgWarnP');
  $('lg_h2').textContent=T('lgPrivH'); $('lg_p2').textContent=T('lgPrivP');
  $('lg_h3').textContent=T('lgCredH'); $('lg_p3').textContent=T('lgCredP');
  $('lg_close').textContent=T('close');
  $('cl_signs').textContent=I18N.cats.signs[langueUI()]||I18N.cats.signs.en;
  $('cl_priority').textContent=I18N.cats.priority[langueUI()]||I18N.cats.priority.en;
  $('cl_speed').textContent=I18N.cats.speed[langueUI()]||I18N.cats.speed.en;
  $('cl_safety').textContent=I18N.cats.safety[langueUI()]||I18N.cats.safety.en;
  $('l_dist').textContent=T('distance');
  $('l_acc').textContent=T('accuracy');
  $('l_str').textContent=T('streak');
  $('pm_title').textContent=T('paused');
  $('pm_resume_l').textContent=T('resume');
  $('pm_restart_l').textContent=T('restart');
  $('pm_settings_l').textContent=T('settings');
  $('pm_menu_l').textContent=T('mainMenu');
  document.querySelectorAll('#setlang .chip').forEach(ch=>ch.classList.toggle('on',ch.dataset.l===LANG));
  $('chip_sound').textContent=AudioSys.enabled?T('on'):T('off');
  $('chip_sound').classList.toggle('on',AudioSys.enabled);
  $('chip_music').textContent=Music.enabled?T('on'):T('off');
  $('chip_music').classList.toggle('on',Music.enabled);
  $('lbl_qualite').textContent=T('qualite');
  majChipsQualite();
  applyAccountTexts();
  applyTutorialTexts();
  refreshStudyButtons();
}
/* Reglage de qualite : le choix est en surbrillance ; en Auto, le niveau
   reellement utilise est rappele entre parentheses. Les effets cinema ne
   tournent qu'en Haute : ailleurs leur bouton est grise. */
function majChipsQualite(){
  const nom={low:'qLow',medium:'qMedium',high:'qHigh'};
  ['auto','low','medium','high'].forEach(q=>{
    const ch=$('chip_q_'+q);if(!ch)return;
    ch.textContent=q==='auto'
      ?T('qAuto')+(Qualite.choix==='auto'?' ('+T(nom[Qualite.niveau])+')':'')
      :T(nom[q]);
    ch.classList.toggle('on',Qualite.choix===q);
    ch.setAttribute('aria-pressed',Qualite.choix===q?'true':'false');
  });
  const cin=$('chip_cinema');if(!cin)return;
  const permis=Qualite.p.fx;
  cin.disabled=!permis;
  cin.textContent=(FX.enabled&&permis)?T('on'):T('off');
  cin.classList.toggle('on',FX.enabled&&permis);
  cin.title=permis?'':T('qHighOnly');
}
/* Les deux boutons portent l'etat reel du joueur : record d'examen d'un cote,
   erreurs en attente de l'autre. Sans ce chiffre, « Mes erreurs » n'est
   qu'une porte fermee. */
function refreshStudyButtons(){
  const lbl=$('study_lbl');if(!lbl)return;
  lbl.textContent=T('studyLbl');
  $('exam_lbl').textContent=T('examBtn');
  $('review_lbl').textContent=T('reviewBtn');
  const ex=ExamStore.load();
  $('exam_sub').textContent=EXAM.questions+' Q · '+EXAM.minutes+' min · '+
    (ex.tries?T('examBest')+' '+ex.best+'/'+EXAM.questions:T('examNever'));
  const n=ErrorBook.count();
  $('review_sub').textContent=n?(n+' '+T('toReview')):T('reviewEmpty');
  $('btn_review').classList.toggle('vide',n===0);
}
async function boot(){
  loadCarConfig();
  await loadModels();          // decompresse + parse les .glb embarques
  await new Promise(r=>{loadCarAtlas(r);setTimeout(r,1500);});   // atlas de peinture
  initThree();
  Weather.build();Planes.build();Birds.build();
  // menu world = route 1 world
  buildWorld({name:'',questions:ROUTE1_QUESTIONS,seed:1,n:1});
  G.state='menu';
  if(!LANG){LANG='en';}
  applyLangTexts();
  requestAnimationFrame(frame);
  setTimeout(()=>{$('intro').classList.remove('show');$('intro').style.pointerEvents='none';
    $('menu').classList.add('show');},1500);
  $('intro').classList.add('show');

  $('btn_play').addEventListener('click',()=>{
    AudioSys.unlock();Music.start();AudioSys.chord();
    if(!localStorage.getItem('tugende_lang')){
      $('menu').classList.remove('show');
      $('langbox').classList.add('show');
    }else{
      $('menu').classList.remove('show');
      if(TutorialFlag.isDone())startRoute(1);else startTutorial();
    }
  });
  document.querySelectorAll('.langbtn').forEach(b=>{
    b.addEventListener('click',()=>{
      LANG=b.dataset.l;localStorage.setItem('tugende_lang',LANG);
      applyLangTexts();
      $('langbox').classList.remove('show');
      if(maybeWelcomeAccount()){$('menu').classList.add('show');return;}
      if(TutorialFlag.isDone())startRoute(1);else startTutorial();
    });
  });
  // --- tutoriel interactif ---
  $('tutw_start').addEventListener('click',dismissTutWelcome);
  $('tutc_go').addEventListener('click',()=>{
    $('tutcomplete').classList.remove('show');
    G.tutorialActive=false;
    gotoMenu();
  });
  $('set_tutreplay').addEventListener('click',()=>{
    $('settings').classList.remove('show');
    $('pausemenu').classList.remove('show');
    $('menu').classList.remove('show');
    G.paused=false;G.countdown=0;
    AudioSys.unlock();Music.start();
    startTutorial();
  });
  $('btn_replay').addEventListener('click',()=>startRoute(routeIndex,true));
  $('btn_continue').addEventListener('click',()=>startRoute(routeIndex+1));
  $('btn_menu').addEventListener('click',gotoMenu);
  $('stub_garage').addEventListener('click',enterGarage);
  $('g_back').addEventListener('click',exitGarage);
  $('stub_journey').addEventListener('click',openRoutePick);
  $('rp_close').addEventListener('click',()=>$('routepick').classList.remove('show'));
  document.querySelectorAll('#modes .modebtn').forEach(b=>{
    b.addEventListener('click',()=>{setMode(b.dataset.m);AudioSys.blip&&AudioSys.blip();});
  });
  // --- profils locaux ---
  $('btn_exam').addEventListener('click',()=>{AudioSys.unlock();Music.start();startExam();});
  $('btn_review').addEventListener('click',()=>{AudioSys.unlock();Music.start();startReview();});
  $('stub_account').addEventListener('click',openAccount);
  $('playerchip').addEventListener('click',openAccount);
  $('playerchip').addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();openAccount();}
  });
  $('acc_del').addEventListener('click',deleteActiveProfile);
  $('auth_swap').addEventListener('click',()=>openAuth(authMode==='signup'?'login':'signup'));
  $('wa_create').addEventListener('click',()=>{closeWelcome();openAuth('signup');});
  $('wa_guest').addEventListener('click',closeWelcome);
  $('accountui').addEventListener('click',e=>{if(e.target===$('accountui'))closeAccount();});
  $('auth_cancel').addEventListener('click',closeAuth);
  $('auth_forgot').addEventListener('click',forgotPassword);
  $('auth_form').addEventListener('submit',e=>{e.preventDefault();submitAuth();});
  initCloud();   // retour d'un lien e-mail / reprise d'une session en ligne
  // Entree valide depuis n'importe quel champ (la soumission implicite du
  // navigateur ne part pas de maniere fiable ici)
  $('auth_form').addEventListener('keydown',e=>{
    if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();submitAuth();}
  });
  $('auth_pwtog').addEventListener('click',()=>setPwVisible($('auth_pw').type==='password'));
  // validation a la sortie du champ, pas a chaque frappe
  $('auth_mail').addEventListener('blur',()=>{
    const v=$('auth_mail').value.trim();
    if(authMode!=='signup'||!v)return fieldError('auth_mail','auth_mailerr','');
    if(!RE_MAIL.test(v))return fieldError('auth_mail','auth_mailerr',T('eMail'));
    fieldError('auth_mail','auth_mailerr',!CLOUD&&Profiles.byEmail(v)?T('eMailUsed'):'');
  });
  $('auth_name').addEventListener('blur',()=>{
    if(authMode!=='signup')return;
    const n=$('auth_name').value.trim();
    if(!n)return fieldError('auth_name','auth_nameerr','');
    if(n.length<2||n.length>16)return fieldError('auth_name','auth_nameerr',T('eName'));
    fieldError('auth_name','auth_nameerr',!CLOUD&&Profiles.byName(n)?T('eNameUsed'):'');
  });
  $('auth_pw').addEventListener('blur',()=>{
    const v=$('auth_pw').value;
    if(authMode!=='signup'||!v)return fieldError('auth_pw','auth_pwerr','');
    const f=pwFaible(v);fieldError('auth_pw','auth_pwerr',f?T(f):'');
  });
  $('auth_pw2').addEventListener('blur',()=>{
    const v=$('auth_pw2').value;
    if(authMode!=='signup'||!v)return fieldError('auth_pw2','auth_pw2err','');
    fieldError('auth_pw2','auth_pw2err',v!==$('auth_pw').value?T('ePassMatch'):'');
  });
  $('stub_settings').addEventListener('click',()=>{$('settings').classList.add('show');});
  $('set_close').addEventListener('click',()=>{$('settings').classList.remove('show');});
  // Les mentions se posent PAR-DESSUS les reglages sans les fermer : on y
  // entre depuis les reglages, on doit y revenir en sortant.
  $('set_legal').addEventListener('click',()=>{$('legal').classList.add('show');});
  // Le bouton Passer vit DANS #lesson, qui est en pointer-events:none pour
  // laisser la route cliquable derriere : le bouton le reactive pour lui seul.
  $('lessonskip').addEventListener('click',fermerLecon);
  $('lg_close').addEventListener('click',()=>{$('legal').classList.remove('show');});
  $('chip_sound').addEventListener('click',()=>{AudioSys.setEnabled(!AudioSys.enabled);applyLangTexts();});
  $('chip_music').addEventListener('click',()=>{Music.setEnabled(!Music.enabled);applyLangTexts();});
  [['vol_master','master'],['vol_engine','engine'],['vol_effects','effects'],['vol_music','music']]
    .forEach(([id,k])=>{const el=$(id);if(!el)return;
      el.addEventListener('input',()=>{AudioSys.unlock();AudioMix.set(k,el.value/100);});});
  AudioMix.apply();
  initTouchControls();
  document.querySelectorAll('#setqual .chip').forEach(ch=>{
    ch.addEventListener('click',()=>{Qualite.choisir(ch.dataset.q);majChipsQualite();});
  });
  $('chip_cinema').addEventListener('click',()=>{
    FX.enabled=!FX.enabled;
    localStorage.setItem('tug_fx',FX.enabled?'1':'0');
    applyLangTexts();
  });
  document.querySelectorAll('#setlang .chip').forEach(ch=>{
    ch.addEventListener('click',()=>{
      LANG=ch.dataset.l;localStorage.setItem('tugende_lang',LANG);applyLangTexts();
      rafraichirLangueQuestions();
    });
  });
  // pause system
  $('pausebtn').addEventListener('click',pauseGame);
  $('pm_resume').addEventListener('click',resumeGame);
  $('pm_restart').addEventListener('click',pauseRestart);
  $('pm_settings').addEventListener('click',()=>$('settings').classList.add('show'));
  $('pm_menu').addEventListener('click',pauseToMenu);
  // speed is controlled with W/S (or ↑/↓); on-screen +/- widget removed by request
  addEventListener('blur',()=>{inputAccel=inputBrake=false;G.accelT=0;G.brakeT=0;releaseTouchControls();});
  addEventListener('pointerdown',function once(){AudioSys.unlock();Music.start();removeEventListener('pointerdown',once);});
  // Safari iOS n'accepte de lancer l'audio que sur touchend / click, pas sur
  // pointerdown : sans ce second essai le contexte restait suspendu.
  addEventListener('touchend',function once2(){AudioSys.unlock();Music.start();removeEventListener('touchend',once2);},{passive:true});
}
boot();
