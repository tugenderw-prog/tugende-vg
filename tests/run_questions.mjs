#!/usr/bin/env node
/* Lanceur du banc d'essai des questions.

   Demarre un Chrome sans fenetre (profil jetable, jamais celui de
   l'utilisateur), emule la taille d'ecran demandee (et le tactile pour un
   telephone), ouvre la copie de test servie par tests/serveur_test.py, lance
   DWTEST.run() et recopie les resultats dans un CSV au fil de l'eau.

   Usage :
     node tests/run_questions.mjs --w=390 --h=844 --mobile --port=9301 \
          --langs=rw,fr,en [--routes=1-39] [--tutoriel] [--modes=time,survival,exam,review] \
          [--cpu=4] [--saut=2:4] --out=resultats/telephone.csv
*/
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args=Object.fromEntries(process.argv.slice(2).map(a=>{
  const [k,...v]=a.replace(/^--/,'').split('=');return [k,v.length?v.join('='):true];
}));
const W=+args.w||1440,H=+args.h||900,mobile=!!args.mobile,port=+(args.port||9301);
const url=args.url||'http://127.0.0.1:8801/';
const device=args.device||`${W}x${H}`;
const out=args.out||`resultats_${device}.csv`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
process.on('unhandledRejection',e=>{try{fs.appendFileSync(journal,'ERREUR lanceur '+(e&&e.stack||e)+'\n');}catch(x){}process.exit(3);});
function plage(s){
  if(!s)return null;
  const r=[];
  for(const p of String(s).split(',')){const [a,b]=p.split('-').map(Number);for(let i=a;i<=(b||a);i++)r.push(i);}
  return r;
}
const cfg={device,langs:String(args.langs||'rw,fr,en').split(','),mode:args.mode||'journey',
  routes:plage(args.routes),tutoriel:!!args.tutoriel,modes:args.modes?String(args.modes).split(','):[],
  saut:args.saut?{route:+String(args.saut).split(':')[0],q:+String(args.saut).split(':')[1]-1}:null};

fs.mkdirSync(path.dirname(path.resolve(out)),{recursive:true});
/* Reprise : les routes deja terminees (ligne FIN dans le CSV) ne sont pas
   rejouees. Une route n'est ecrite qu'une fois finie, donc une coupure (mise
   en veille du Mac, Chrome bloque) ne laisse jamais de route a moitie notee. */
if(fs.existsSync(out)){
  // cle : route|langue|mode, lue sur les lignes FIN
  const faites=new Set(fs.readFileSync(out,'utf8').split('\n').filter(l=>/^[^,]+,FIN,/.test(l)).map(l=>{const c=l.split(',');return c[0]+'|'+c[3]+'|'+c[5];}));
  const tout=cfg.routes||Array.from({length:39},(_,i)=>i+1);
  cfg.routes=tout.filter(n=>cfg.langs.some(l=>!faites.has(n+'|'+l+'|journey')));
  if(cfg.langs.every(l=>faites.has('tutoriel|'+l+'|tutoriel')))cfg.tutoriel=false;
  cfg.modes=cfg.modes.filter(m=>cfg.langs.some(l=>!faites.has(m+'|'+l+'|'+m)));
  if(!cfg.routes.length&&!cfg.tutoriel&&!cfg.modes.length){console.log('rien a faire');process.exit(0);}
}
const COLS=['route','qid','num','lang','device','mode','resultat','probleme','image','texte','portique_px','bandeau_px'];
const csvVal=v=>{v=v==null?'':String(v);return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};
if(!fs.existsSync(out))fs.writeFileSync(out,COLS.join(',')+'\n');
const journal=out.replace(/\.csv$/,'.log');
const ecrireLog=m=>fs.appendFileSync(journal,m+'\n');
ecrireLog(`=== ${new Date().toISOString()} ${device} ${mobile?'mobile':''} ${JSON.stringify(cfg)}`);

const profil=fs.mkdtempSync(path.join(os.tmpdir(),'dwtest-'));
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
  '--headless=new',`--remote-debugging-port=${port}`,`--user-data-dir=${profil}`,
  '--no-first-run','--no-default-browser-check','--mute-audio','--autoplay-policy=no-user-gesture-required',
  `--window-size=${W},${H}`,'--disable-background-timer-throttling','--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows','--ignore-gpu-blocklist','about:blank'],{stdio:'ignore'});
const fermer=()=>{try{chrome.kill();}catch(e){}try{fs.rmSync(profil,{recursive:true,force:true});}catch(e){}};
process.on('exit',fermer);process.on('SIGINT',()=>process.exit(1));process.on('SIGTERM',()=>process.exit(1));

async function json(p){
  for(let i=0;i<150;i++){try{const r=await fetch(`http://127.0.0.1:${port}${p}`);return await r.json();}catch(e){await sleep(200);}}
  throw new Error('Chrome ne repond pas');
}
const cible=(await json('/json/list')).find(t=>t.type==='page');
const ws=new WebSocket(cible.webSocketDebuggerUrl);
let nid=0;const attente=new Map();
ws.onmessage=e=>{
  const m=JSON.parse(e.data);
  if(m.id&&attente.has(m.id)){const {res,rej}=attente.get(m.id);attente.delete(m.id);m.error?rej(new Error(JSON.stringify(m.error))):res(m.result);return;}
  if(m.method==='Runtime.exceptionThrown')ecrireLog('EXCEPTION '+JSON.stringify(m.params.exceptionDetails).slice(0,600));
  if(m.method==='Runtime.consoleAPICalled'&&(m.params.type==='error'||m.params.type==='warning'))
    ecrireLog('CONSOLE '+m.params.type+' '+m.params.args.map(a=>a.value||a.description||'').join(' ').slice(0,400));
};
const send=(method,params={})=>new Promise((res,rej)=>{const i=++nid;attente.set(i,{res,rej});ws.send(JSON.stringify({id:i,method,params}));});
await new Promise(r=>ws.onopen=r);
// Chrome qui ne repond plus (apres une mise en veille) : on abandonne, le
// lanceur relance et reprend a la route suivante
const delai=(p,ms)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error('Chrome ne repond plus ('+ms+' ms)')),ms))]);
const evaluer=async expr=>{const r=await delai(send('Runtime.evaluate',{expression:expr,returnByValue:true}),60000);
  if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails).slice(0,500));return r.result.value;};

await send('Runtime.enable');await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride',{width:W,height:H,deviceScaleFactor:mobile?3:1,mobile});
if(mobile){
  await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await send('Emulation.setEmulatedMedia',{features:[{name:'pointer',value:'coarse'},{name:'hover',value:'none'}]});
}
if(args.cpu)await send('Emulation.setCPUThrottlingRate',{rate:+args.cpu});
await send('Page.navigate',{url});
// premier chargement : langue choisie et tutoriel marque comme vu, sinon les
// ecrans de premier lancement bloqueraient les commandes
for(let i=0;i<90;i++){
  await sleep(1000);
  try{if(await evaluer(`typeof PStore!=='undefined'`)){await evaluer(`localStorage.setItem('tugende_lang','en');PStore.set('tugende_tutorial','1');1`);break;}}catch(e){}
}
let pret=false;
for(let essai=0;essai<3&&!pret;essai++){
  await send('Page.navigate',{url});
  for(let i=0;i<90;i++){await sleep(1000);try{if(await evaluer(`typeof DWTEST!=='undefined'&&!!worldGroup`)){pret=true;break;}}catch(e){}}
  if(!pret)ecrireLog('chargement trop long, nouvel essai');
}
if(!pret){ecrireLog('ERREUR page jamais prete');process.exit(2);}
const info=await evaluer(`JSON.stringify({tactile:document.documentElement.classList.contains('tactile'),mobile:MOBILE,w:innerWidth,h:innerHeight,qualite:document.documentElement.dataset.qualite,gpu:(()=>{try{const g=renderer.getContext();const e=g.getExtension('WEBGL_debug_renderer_info');return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):'?';}catch(x){return '?';}})()})`);
ecrireLog('page : '+info);
await evaluer(`DWTEST.run(${JSON.stringify(cfg)});1`);

const statut=out.replace(/\.csv$/,'.statut.json');
let lignes=0,echecs=0,erreurBanc=false;
while(true){
  await sleep(3000);
  let d;
  try{d=JSON.parse(await evaluer('JSON.stringify(DWTEST.drain())'));}
  catch(e){ecrireLog('lecture impossible : '+e.message);continue;}
  for(const r of d.rows){fs.appendFileSync(out,COLS.map(c=>csvVal(r[c])).join(',')+'\n');lignes++;if(r.resultat==='FAIL')echecs++;}
  for(const l of d.log)ecrireLog(l);
  fs.writeFileSync(statut,JSON.stringify({device,lignes,echecs,progress:d.progress,done:d.done,erreur:d.erreur,heure:new Date().toISOString()}));
  if(d.erreur){ecrireLog('ERREUR '+d.erreur);erreurBanc=true;}
  if(d.done)break;
}
ecrireLog(`fin : ${lignes} lignes, ${echecs} echecs`);
process.exit(erreurBanc?5:0);
