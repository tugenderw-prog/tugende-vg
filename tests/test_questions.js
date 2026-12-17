/* =========================================================================
   BANC D'ESSAI DES QUESTIONS — n'est JAMAIS dans la version en ligne.

   Charge uniquement par la copie de test (dist/test, voir
   tools/build_test.py), servie en local. Cloudflare ne construit que
   dist/web : ce fichier n'y entre pas.

   Il joue de vraies routes avec les vraies commandes (fleches du clavier) et
   verifie, pour chaque question affichee :
     - qu'elle apparait, et que son bandeau reste visible jusqu'au portique ;
     - que l'image est celle liee a la question (par son identifiant) ;
     - que l'enonce, les reponses et la correction sont dans la langue
       choisie, et que la bonne reponse est la meme dans les trois langues ;
     - que la bonne / mauvaise reponse est comptee correctement ;
     - que le decor ne montre aucun panneau sans rapport ;
     - que le bandeau, l'image, la correction et les panneaux du portique
       sont lisibles a la taille d'ecran courante ;
     - que la partie continue apres la reponse, puis s'arrete apres la
       derniere question (Voyage, Entrainement, tutoriel).

   Les resultats s'accumulent dans DWTEST.rows ; le lanceur
   (tests/run_questions.mjs) les recupere avec DWTEST.drain().
   ========================================================================= */
(function(){
'use strict';

const R={rows:[],log:[],done:false,erreur:null,progress:{},debut:Date.now()};
window.DWTEST=R;
R.drain=function(){const o={rows:R.rows,log:R.log,done:R.done,erreur:R.erreur,progress:R.progress};R.rows=[];R.log=[];return o;};

const el=id=>document.getElementById(id);
const image=()=>new Promise(r=>requestAnimationFrame(()=>r()));
const attendre=ms=>new Promise(r=>setTimeout(r,ms));
async function jusqua(cond,ms){
  const t=performance.now();
  while(performance.now()-t<ms){if(cond())return true;await image();}
  return !!cond();
}
const montre=id=>{const e=el(id);return !!e&&e.classList.contains('show');};
function touche(k,type){
  window.dispatchEvent(new KeyboardEvent(type||'keydown',{key:k,bubbles:true,cancelable:true}));
}
function log(m){R.log.push('['+((Date.now()-R.debut)/1000).toFixed(1)+'s] '+m);}

/* ---------- identifiants : recalcules ici, independamment du jeu ---------- */
function empreinte(q){
  if(q.idStable)return q.idStable;          // identite figee apres une correction de l'anglais
  const t=(q.q&&(q.q.en||q.q.fr))||'';
  const img=q.img||'';
  const opts=(q.a&&q.a.en)?q.a.en.slice().sort().join('\u0001'):'';
  const cle=t+'\u0000'+img+'\u0000'+opts;
  let h=2166136261;
  for(let i=0;i<cle.length;i++){h^=cle.charCodeAt(i);h=Math.imul(h,16777619);}
  return (h>>>0).toString(36);
}
let BANQUE=null;
function banque(){
  if(BANQUE)return BANQUE;
  BANQUE=new Map();
  QUESTIONS_DB.forEach(src=>BANQUE.set(empreinte(src),src));
  return BANQUE;
}
const LANGS=['en','fr','rw'];

/* ---------- audit des images (rempli apres comparaison au PDF) ---------- */
let AUDIT={};
async function chargerAudit(){
  try{const r=await fetch('audit_images.json',{cache:'no-store'});if(r.ok)AUDIT=await r.json();}
  catch(e){AUDIT={};}
}

/* ---------- mesures d'ecran ---------- */
function rect(id){const e=el(id);return e?e.getBoundingClientRect():null;}
function dansEcran(r,marge){
  marge=marge||0;
  return r.top>=-marge&&r.left>=-marge&&r.bottom<=innerHeight+marge&&r.right<=innerWidth+marge;
}
function taillePolice(id){const e=el(id);return e?parseFloat(getComputedStyle(e).fontSize):0;}
function rogne(e){return !!e&&(e.scrollHeight>e.clientHeight+2||e.scrollWidth>e.clientWidth+2);}

/* Meme calcul que drawPanel : taille de police finalement retenue. */
const _cv=document.createElement('canvas');_cv.width=512;_cv.height=256;
function ajustementPanneau(texte){
  const g=_cv.getContext('2d');
  let size=44;const maxW=440;const words=(texte||'').split(' ');let lines,police;
  do{
    police=size;g.font='bold '+size+'px Arial';
    lines=[];let cur='';
    for(const w of words){const t2=cur?cur+' '+w:w;if(g.measureText(t2).width>maxW&&cur){lines.push(cur);cur=w;}else cur=t2;}
    lines.push(cur);
    size-=3;
  }while((lines.length*(size+14)>190||lines.some(l=>g.measureText(l).width>maxW))&&size>17);
  g.font='bold '+police+'px Arial';
  const deborde=lines.some(l=>g.measureText(l).width>480)||lines.length*(size+16)>236;
  return {police,lignes:lines.length,deborde};
}
const _v=new THREE.Vector3();
function versEcran(p){
  _v.copy(p).project(camera);
  return {x:(_v.x+1)/2*innerWidth,y:(1-_v.y)/2*innerHeight,devant:_v.z<1};
}

/* ---------- panneaux de bord de route du monde ---------- */
function panneauxDuMonde(){
  const cles=new Map(Object.entries(signCache).map(([k,c])=>[c,k]));
  const L=[];
  worldGroup.traverse(o=>{
    const m=o.material;
    if(!o.isMesh||!m||!m.map||!m.map.image)return;
    const k=cles.get(m.map.image);
    if(k)L.push({cle:k,z:o.getWorldPosition(new THREE.Vector3()).z});
  });
  return L;
}

/* ---------- textes attendus ---------- */
function ecritureLatine(s){return /[A-Za-zÀ-ÿ]{4}/.test(s||'');}
function correctionAttendue(q){
  const court=MOBILE&&q.lessonCourt&&q.lessonCourt[LANG];
  return court||(q.lesson?q.lesson[LANG]||q.lesson.en:(T('correctIs')+' '+q.opts[q.correct][LANG]));
}
function imageAttendue(q,src){
  if(q.sign)return {src:signCanvas(q.sign).toDataURL(),cle:'panneau:'+q.sign};
  if(src){
    const k=('imgv' in src)?src.imgv:(src.img||null);
    if(k&&QUESTION_IMAGES[k])return {src:QUESTION_IMAGES[k],cle:k};
  }
  return {src:null,cle:null};
}

/* ======================== suivi d'une question ========================= */
function verifierApparition(s){
  const q=s.q,p=s.pb;
  const N=route.questions.length;
  if(!montre('ribbon'))p.push("bandeau absent a l'apparition");
  const attenduNum=T('question')+' '+(s.i+1)+' / '+N;
  if(el('qnum').textContent!==attenduNum)p.push('numero affiche "'+el('qnum').textContent+'" au lieu de "'+attenduNum+'"');
  // enonce dans la langue choisie
  const enonce=q.q[LANG];
  if(!enonce||!enonce.trim())p.push('enonce absent en '+LANG);
  else if(el('qtext').textContent!==enonce)p.push('enonce affiche different de celui de la question');
  if(LANG!=='en'&&enonce&&ecritureLatine(enonce)&&enonce.trim()===(q.q.en||'').trim())p.push('enonce identique a l anglais ('+LANG+')');
  // reponses : presentes dans les trois langues, traduites
  for(let l=0;l<q.lanes;l++){
    const o=q.opts[l];
    if(!o)  {p.push('reponse '+l+' absente');continue;}
    for(const L of LANGS)if(!(o[L]||'').trim())p.push('reponse '+String.fromCharCode(65+l)+' vide en '+L);
    if(LANG!=='en'&&ecritureLatine(o[LANG])&&(o[LANG]||'').trim()===(o.en||'').trim()&&(o.en||'').length>12)
      p.push('reponse '+String.fromCharCode(65+l)+' identique a l anglais ('+LANG+')');
  }
  // lien par identifiant avec la banque (routes 2 et suivantes)
  let src=null;
  if(s.banque){
    src=banque().get(q._id);
    if(!src)p.push('identifiant inconnu de la banque : '+q._id);
    else{
      if(src.q.en!==q.q.en||src.q.fr!==q.q.fr||src.q.rw!==q.q.rw)p.push("enonce different de celui de l'identifiant");
      // la bonne reponse affichee = la bonne reponse de la banque, dans les 3 langues
      for(const L of LANGS){
        if(q.opts[q.correct][L]!==src.a[L][src.c])p.push('bonne reponse ('+L+') differente de la banque');
        q.opts.forEach((o,l)=>{if(!src.a[L].includes(o[L]))p.push('reponse '+String.fromCharCode(65+l)+' ('+L+') etrangere a la question');});
      }
      if(src.masque)p.push('question masquee affichee');
    }
  }else{
    const ref=ROUTE1_QUESTIONS.find(r=>r.q.en===q.q.en);
    if(!ref)p.push('question de la route 1 introuvable');
    else for(const L of LANGS){
      const bon=ref.opts[ref.correct][L];
      if(q.opts[q.correct][L]!==bon)p.push('bonne reponse ('+L+') differente du script');
    }
  }
  // image : celle liee a cette question
  const att=imageAttendue(q,src);s.imageCle=att.cle;
  const img=el('qsign'),visible=img.style.display!=='none';
  if(att.src){
    if(!visible)p.push('image attendue mais absente');
    else if(img.src!==att.src)p.push("image affichee differente de celle de la question");
    if(att.cle&&AUDIT[att.cle]&&AUDIT[att.cle].statut!=='ok')p.push('image non conforme au livre : '+AUDIT[att.cle].note);
  }else if(visible)p.push('image affichee alors que la question n en a pas');
  // decor : aucun panneau sans rapport entre l'apparition et le portique
  const gS=track.gantryS[s.i];
  const permis=new Set();
  if(q.sign)permis.add(q.sign);
  if(q.stage==='sidestreet')permis.add('noentry');
  const autour=s.panneaux.filter(x=>x.z>gS-distanceLecture(q)-20&&x.z<gS+30&&!permis.has(x.cle));
  if(autour.length)p.push('panneau sans rapport pres du portique : '+[...new Set(autour.map(x=>x.cle))].join(','));
  if(q.sign&&!s.panneaux.some(x=>x.cle===q.sign&&x.z>gS-200&&x.z<gS+30))p.push('panneau '+q.sign+' absent du decor');
  if(q.stage==='zebra'||q.stage==='school'){
    if(!actors.some(a=>a.type==='child'&&Math.abs(a.mesh.position.z-gS)<120))p.push('scene '+q.stage+' : pietons absents');
  }
  if(q.stage==='motomerge'&&!actors.some(a=>a.type==='motomerge'&&a.gS===gS))p.push('scene motomerge absente');
  // la correction de la question precedente ne doit plus etre affichee
  if(montre('lesson')&&s.i>0)p.push('correction de la question precedente encore affichee');
}
function verifierMiseEnPage(s){
  const p=s.pb;
  const r=rect('ribbon');
  if(!dansEcran(r,1))p.push('bandeau hors ecran ('+Math.round(r.top)+','+Math.round(r.bottom)+')');
  if(r.bottom>innerHeight*0.62)p.push('bandeau trop haut : couvre '+Math.round(100*r.bottom/innerHeight)+'% de l ecran');
  const fs=taillePolice('qtext');
  if(fs<13)p.push('enonce en '+fs+' px');
  if(rogne(el('qtext'))||rogne(el('ribbon')))p.push('enonce coupe');
  const img=el('qsign');
  if(img.style.display!=='none'){
    const ri=img.getBoundingClientRect();
    if(Math.max(ri.width,ri.height)<56)p.push('image trop petite ('+Math.round(ri.width)+'x'+Math.round(ri.height)+')');
    if(!dansEcran(ri,1))p.push('image hors ecran');
    if(!img.complete||!img.naturalWidth)p.push('image non chargee');
  }
  verifierReponsesBandeau(s);
}
/* Petit ecran : les reponses sont recopiees dans le bandeau. Memes textes,
   meme ordre que les voies, dans la langue courante, lisibles (>= 12 px),
   entierement a l'ecran, et la voie de la voiture surlignee. */
function bandeauAvecReponses(){const b=el('qopts');return !!b&&getComputedStyle(b).display!=='none';}
function verifierReponsesBandeau(s){
  if(!bandeauAvecReponses())return;
  const p=s.pb,q=s.q,kids=[...el('qopts').children];
  s.bandeauRep=true;
  if(kids.length!==q.lanes){p.push('bandeau : '+kids.length+' reponses pour '+q.lanes+' voies');return;}
  let min=99;
  kids.forEach((k,l)=>{
    const lettre=String.fromCharCode(65+l);
    if(k.querySelector('b').textContent!==lettre)p.push('bandeau : lettre '+lettre+' fausse');
    const t=k.querySelector('span');
    if(t.textContent!==q.opts[l][LANG])p.push('bandeau : reponse '+lettre+' differente du portique');
    if(LANG!=='en'&&t.textContent===q.opts[l].en&&ecritureLatine(t.textContent)&&q.opts[l][LANG]!==q.opts[l].en)p.push('bandeau : reponse '+lettre+' en anglais');
    const fs=parseFloat(getComputedStyle(t).fontSize);min=Math.min(min,fs);
    if(!dansEcran(k.getBoundingClientRect(),1))p.push('bandeau : reponse '+lettre+' hors ecran');
    if(rogne(t))p.push('bandeau : reponse '+lettre+' coupee');
  });
  s.policeBandeau=min;
  if(min<12)p.push('bandeau : reponses en '+min+' px');
  const v=Math.max(0,Math.min(q.lanes-1,G.lane));
  if(!kids[v].classList.contains('ici'))p.push('bandeau : voie de la voiture non surlignee');
}
/* Lisibilite des reponses du portique, mesuree a plusieurs distances de
   l'approche (de 60 a 10 m). Chaque reponse doit etre lisible a un moment ou
   le joueur a encore le temps de changer de voie : pour chaque panneau on
   retient sa meilleure mesure ou il est entierement a l'ecran et hors du
   bandeau. Seuil : police apparente de 7 px. */
const DISTANCES=[60,50,40,30,25,20,15,10];
function mesurerPortique(s,distance){
  const gp=gantryPanels[s.i],q=s.q;
  const rb=montre('ribbon')?rect('ribbon'):null;
  const parPanneau=[];
  gp.panels.forEach((pa,l)=>{
    const m=pa.mesh;m.updateMatrixWorld();
    const haut=versEcran(new THREE.Vector3(0,0.775,0).applyMatrix4(m.matrixWorld));
    const bas=versEcran(new THREE.Vector3(0,-0.775,0).applyMatrix4(m.matrixWorld));
    const g=versEcran(new THREE.Vector3(-1.525,0,0).applyMatrix4(m.matrixWorld));
    const d=versEcran(new THREE.Vector3(1.525,0,0).applyMatrix4(m.matrixWorld));
    const hPanneau=Math.abs(bas.y-haut.y);
    const aj=ajustementPanneau(q.opts[l][LANG]);
    if(aj.deborde)s.pb.push('reponse '+String.fromCharCode(65+l)+' deborde du panneau');
    const px=+(aj.police/256*hPanneau).toFixed(1);       // taille de police apparente
    const dehors=Math.min(g.x,d.x)<-2||Math.max(g.x,d.x)>innerWidth+2||Math.min(haut.y,bas.y)<-2||Math.max(haut.y,bas.y)>innerHeight+2||!haut.devant;
    // moitie haute du panneau sous le bandeau de question
    const sous=!!(rb&&(haut.y+bas.y)/2<rb.bottom&&Math.max(g.x,d.x)>rb.left&&Math.min(g.x,d.x)<rb.right);
    // sous la correction (bas de l'ecran) ?
    parPanneau.push({px,dehors,sous});
  });
  s.mesures=s.mesures||[];
  s.mesures.push({d:distance,p:parPanneau});
}
function bilanPortique(s){
  const m=s.mesures||[];
  if(!m.length){s.pb.push('portique non mesure');return;}
  const n=m[0].p.length;let pire=1e9;const faibles=[];
  for(let l=0;l<n;l++){
    const ok=m.map(x=>x.p[l]).filter(p=>p&&!p.dehors&&!p.sous);
    const best=ok.length?Math.max(...ok.map(p=>p.px)):0;
    pire=Math.min(pire,best);
    if(best<7){
      const cause=!ok.length?(m.some(x=>x.p[l].sous)?'toujours sous le bandeau':'jamais entierement a l ecran'):('au mieux '+best+' px');
      faibles.push(String.fromCharCode(65+l)+' '+cause);
    }
  }
  s.texteDuPortique=pire;
  // petit ecran : la lecture se fait dans le bandeau (verifie a part)
  if(faibles.length&&!s.bandeauRep)s.pb.push('reponse du portique illisible : '+faibles.join(', '));
}
function verifierCorrection(s){
  const p=s.pb,q=s.q;
  if(!montre('lesson')){p.push('correction absente apres une mauvaise reponse');return;}
  const att=correctionAttendue(q);
  if(q.lesson&&!q.lesson[LANG])p.push('lecon absente en '+LANG);
  if(el('lessontxt').textContent!==att)p.push('correction affichee differente de celle de la question');
  const r=rect('lesson');
  if(!dansEcran(r,1))p.push('correction hors ecran');
  if(taillePolice('lessontxt')<13)p.push('correction en '+taillePolice('lessontxt')+' px');
  if(rogne(el('lessontxt')))p.push('correction coupee');
  const sk=rect('lessonskip');
  if(sk.height<(TOUCH?44:30))p.push('bouton Passer trop petit');
}

/* ========================= une partie complete ========================= */
/* opts : {faux:Set des indices a rater, attenteFin:'resultats'|'tutoriel'|null,
           saut:indice ou l'on simule un enorme a-coup (voiture teleportee)} */
async function boucleQuestions(contexte,opts){
  const N=route.questions.length;
  const suivis=route.questions.map((q,i)=>({i,q,pb:[],vu:false,verrou:false,banque:contexte.banque,panneaux:null}));
  const panneaux=panneauxDuMonde();
  suivis.forEach(s=>s.panneaux=panneaux);
  let prec={answered:G.answered,correct:G.correct,hearts:G.hearts,score:G.score};
  let derniereTouche=0,tFin=0;
  const t0=performance.now();
  const fps=[];let tPrec=performance.now();
  while(true){
    await image();
    const now=performance.now();fps.push(1000/Math.max(1,now-tPrec));tPrec=now;
    if(G.state==='drive'&&!G.finished&&!G.paused&&!inputAccel&&!(G.tutorialActive&&G.tutStep==='brake'))touche('ArrowUp');
    // le robot ne sait pas eviter la circulation : les chocs sont neutralises
    // pendant le test des questions (ils retiraient des vies sans rapport)
    if(!opts.chocs)crashCool=9;
    for(const s of suivis){
      const gp=gantryPanels[s.i],gS=gp.gS;
      if(opts.saut===s.i&&!s.sautFait&&G.s>gS-distanceLecture(s.q)-40&&G.s<gS-distanceLecture(s.q)){
        s.sautFait=true;G.s=gS+1;                       // a-coup simule : on passe le portique d'un coup
        log('saut simule sur la question '+(s.i+1));
      }
      if(gp.shown&&!s.vu){
        s.vu=true;s.tVu=now;
        verifierApparition(s);
      }
      if(s.vu&&!gp.locked){
        // mise en page : une fois la descente du bandeau terminee
        if(!s.mise&&now-s.tVu>200){
          const r=rect('ribbon');
          if(r.top>=-1||now-s.tVu>3000){
            s.mise=true;
            if(now-s.tVu>3000)s.pb.push('bandeau toujours hors ecran 3 s apres l apparition');
            verifierMiseEnPage(s);
          }
        }
        if(now-s.tVu>700&&!montre('ribbon')&&!s.cache){s.cache=true;s.pb.push('bandeau cache avant le portique');}
        const cible=opts.faux.has(s.i)?(s.q.correct+1)%s.q.lanes:s.q.correct;
        if(G.s>gS-100&&G.laneCount===s.q.lanes&&G.lane!==cible&&now-derniereTouche>110){
          touche(G.lane<cible?'ArrowRight':'ArrowLeft');derniereTouche=now;
        }
        for(const d of DISTANCES)if(!(s.dist||(s.dist={}))[d]&&G.s>=gS-d){s.dist[d]=1;mesurerPortique(s,d);}
      }
      if(gp.locked&&!s.verrou){
        s.verrou=true;s.tVerrou=now;
        const attenduOk=!opts.faux.has(s.i);
        const ok=gp.choix===s.q.correct;
        if(!s.vu)s.pb.push('verrouillee sans avoir ete affichee');
        if(ok!==attenduOk&&opts.saut!==s.i)s.pb.push('[banc] voie visee non atteinte');
        if(G.answered!==prec.answered+1)s.pb.push('reponse non comptee ('+prec.answered+' -> '+G.answered+')');
        if(G.correct!==prec.correct+(ok?1:0))s.pb.push('bonne reponse mal comptee');
        if(ok&&G.score<=prec.score)s.pb.push('score inchange apres une bonne reponse');
        if(!ok&&modeCfg().hearts>0&&G.hearts!==Math.max(0,prec.hearts-1))s.pb.push('vie non retiree');
        s.ok=ok;
        // bandeau : couleurs juste / faux comme sur le portique
        if(s.bandeauRep&&_qoptsI===s.i){
          const kids=el('qopts').children;
          if(!kids[s.q.correct]||!kids[s.q.correct].classList.contains('ok'))s.pb.push('bandeau : bonne reponse non marquee');
          if(!ok&&!(kids[gp.choix]&&kids[gp.choix].classList.contains('ko')))s.pb.push('bandeau : mauvaise reponse non marquee');
        }
        bilanPortique(s);
        if(!ok&&modeCfg().lessons){s.attCorrection=true;}
      }
      if(s.attCorrection&&now-s.tVerrou>650){s.attCorrection=false;s.suiviCorrection=true;verifierCorrection(s);}
      // la correction reste lisible au moins 2,5 s (le banc n'appuie jamais sur « Passer »)
      if(s.suiviCorrection&&!montre('lesson')){
        s.suiviCorrection=false;
        const d=Math.round(now-s.tVerrou);
        if(d<2500&&!G.finished)s.pb.push('correction refermee apres '+d+' ms');
      }
      // la partie continue apres la reponse
      if(s.verrou&&!s.suiteVue&&s.i<N-1&&now-s.tVerrou>1500){
        s.suiteVue=true;
        if(G.finished&&G.endReason!=='hearts')s.pb.push('partie arretee apres la question');
        else if(!G.finished&&G.speed<1)s.pb.push('voiture arretee apres la question');
      }
    }
    prec={answered:G.answered,correct:G.correct,hearts:G.hearts,score:G.score};
    R.progress={...contexte,q:suivis.filter(s=>s.verrou).length,s:Math.round(G.s),fps:Math.round(fps.slice(-30).reduce((a,b)=>a+b,0)/Math.min(30,fps.length))};
    // fin de partie
    if(G.finished&&G.endReason==='hearts')break;
    const dernier=suivis[N-1];
    if(dernier.verrou){
      if(!tFin)tFin=now;
      if(opts.attenteFin==='resultats'&&(montre('results')||G.state==='results'))break;
      if(opts.attenteFin==='tutoriel'&&montre('tutcomplete'))break;
      if(!opts.attenteFin&&G.state==='results')break;
      if(now-tFin>(opts.attenteFin?16000:90000))break;
    }
    if(now-t0>(contexte.limite||300000)){log('route bloquee : '+JSON.stringify(R.progress));break;}
  }
  const finRow={pb:[],dureeFin:tFin?Math.round(performance.now()-tFin):null};
  if(G.finished&&G.endReason==='hearts'&&!opts.vies)finRow.pb.push('partie perdue (vies) pendant le test');
  if(opts.attenteFin==='resultats'){
    if(!montre('results'))finRow.pb.push('resultats non affiches apres la derniere question ('+finRow.dureeFin+' ms)');
    if(G.answered!==N)finRow.pb.push('total '+G.answered+' au lieu de '+N);
    if(N!==10&&contexte.mode!=='review')finRow.pb.push('la route compte '+N+' questions');
    const der=suivis[N-1];
    if(der.verrou&&!der.ok&&modeCfg().lessons&&finRow.dureeFin<2000)finRow.pb.push('resultats avant la fin de la correction');
  }
  if(opts.attenteFin==='tutoriel'&&!montre('tutcomplete'))finRow.pb.push('« Tutoriel termine » non affiche ('+finRow.dureeFin+' ms)');
  const f=fps.slice(10).sort((a,b)=>a-b);
  finRow.fps=f.length?Math.round(f[Math.floor(f.length/2)]):0;
  return {suivis,finRow};
}

function ecrire(contexte,suivis,finRow){
  for(const s of suivis){
    const pb=s.pb.slice();
    if(!s.vu)pb.push("n'est jamais apparue");
    R.rows.push({route:contexte.route,qid:s.q._id||('r1-'+(s.i+1)),num:s.i+1,lang:LANG,device:contexte.device,mode:contexte.mode,
      resultat:pb.length?'FAIL':'PASS',probleme:pb.join(' | '),image:s.imageCle||'',
      texte:(s.q.q[LANG]||'').slice(0,120),portique_px:s.texteDuPortique||'',bandeau_px:s.policeBandeau||''});
  }
  R.rows.push({route:contexte.route,qid:'FIN',num:'',lang:LANG,device:contexte.device,mode:contexte.mode,
    resultat:finRow.pb.length?'FAIL':'PASS',probleme:finRow.pb.join(' | '),image:'',
    texte:'fin de partie : '+(G.endReason||'?')+' apres '+finRow.dureeFin+' ms, '+G.answered+' reponses, fps median '+finRow.fps+(finRow.duree?', route jouee en '+finRow.duree+' s':''),portique_px:'',bandeau_px:''});
}

function choisirLangue(l){
  LANG=l;localStorage.setItem('tugende_lang',l);applyLangTexts();
}
function preparer(){
  ['results','tutcomplete','routepick','settings','pausemenu','legal'].forEach(id=>{const e=el(id);if(e)e.classList.remove('show');});
  if(G.paused)resumeGame();
}

async function jouerRoute(n,cfg){
  const t0=performance.now();
  preparer();
  setMode(cfg.mode);
  startRoute(n);
  await jusqua(()=>G.state==='drive'&&gantryPanels.length===route.questions.length,20000);
  await attendre(300);
  // motif de reponses : 2 erreurs (3 vies en Voyage), la derniere ratee une route sur deux
  const faux=new Set(n%2?[2,9]:[2,7]);
  const contexte={route:n,lang:LANG,device:cfg.device,mode:cfg.mode,banque:n!==1};
  R.progress=contexte;
  const {suivis,finRow}=await boucleQuestions(contexte,{faux,attenteFin:'resultats',saut:cfg.saut&&n===cfg.saut.route?cfg.saut.q:undefined});
  finRow.duree=Math.round((performance.now()-t0)/1000);
  ecrire(contexte,suivis,finRow);
}

async function jouerTutoriel(cfg){
  preparer();
  startTutorial();
  await jusqua(()=>montre('tutwelcome'),8000);
  touche('Enter');                                        // « Commencer »
  const contexte={route:'tutoriel',lang:LANG,device:cfg.device,mode:'tutoriel',banque:false};
  // etapes : accelerer, changer de voie deux fois, freiner
  touche('ArrowUp');
  await jusqua(()=>G.tutStep==='steer',8000);
  for(let k=0;k<12&&G.tutStep==='steer';k++){touche(k%2?'ArrowRight':'ArrowLeft');await attendre(250);}
  await jusqua(()=>G.tutStep==='brake',5000);
  touche('ArrowUp','keyup');touche('ArrowDown');
  await jusqua(()=>G.tutStep==='drive',6000);touche('ArrowDown','keyup');
  if(G.tutStep!=='drive')log('tutoriel : etape '+G.tutStep+' non franchie');
  const {suivis,finRow}=await boucleQuestions(contexte,{faux:new Set([1]),attenteFin:'tutoriel'});
  ecrire(contexte,suivis,finRow);
  if(montre('tutcomplete'))el('tutc_go').click();
}

/* Fins des autres modes : on observe comment la partie se termine. */
async function jouerMode(mode,cfg){
  preparer();
  const contexte={route:mode,lang:LANG,device:cfg.device,mode,banque:true};
  if(mode==='exam')startExam();
  else if(mode==='review'){startReview();contexte.route='review';}
  else{setMode(mode);startRoute(3);}                 // chrono et survie : sur la route 3
  await jusqua(()=>G.state==='drive'&&gantryPanels.length===route.questions.length,20000);
  await attendre(300);
  const faux=new Set(mode==='survival'?[1]:[]);
  const {suivis,finRow}=await boucleQuestions(contexte,{faux,attenteFin:null,vies:true,limite:420000});
  finRow.pb=finRow.pb.filter(x=>!/vies/.test(x));
  ecrire(contexte,suivis.filter(s=>s.vu),finRow);
  if(mode!=='review')gotoMenu();
}

R.run=async function(cfg){
  try{
    await chargerAudit();
    await jusqua(()=>typeof startRoute==='function'&&worldGroup,30000);
    const routes=cfg.routes||Array.from({length:routeCount()},(_,i)=>i+1);
    R.total={routes:routes.length,langs:cfg.langs.length};
    log('debut : '+routes.length+' routes x '+cfg.langs.join(',')+' sur '+cfg.device+(MOBILE?' (mobile)':''));
    for(const l of cfg.langs){
      choisirLangue(l);
      if(cfg.tutoriel)await jouerTutoriel(cfg);
      for(const n of routes){await jouerRoute(n,cfg);}
      for(const m of (cfg.modes||[])){await jouerMode(m,cfg);}
    }
    gotoMenu();
  }catch(e){R.erreur=String(e&&e.stack||e);}
  R.done=true;
};
})();
