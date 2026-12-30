import * as THREE from '/vendor/three.module.js';
import { LX, LZ, CAIXAS, AREAS, ARMAS, COLETE } from '/mapa.js';

const $ = id => document.getElementById(id);
const cena = new THREE.Scene();
cena.background = new THREE.Color(0x9cc4e4);
cena.fog = new THREE.Fog(0x9cc4e4, 40, 90);
const cam = new THREE.PerspectiveCamera(75, innerWidth/innerHeight, 0.05, 200);
cam.rotation.order = 'YXZ';
const ren = new THREE.WebGLRenderer({antialias:true});
ren.setSize(innerWidth, innerHeight);
document.body.prepend(ren.domElement);
addEventListener('resize', ()=>{ cam.aspect=innerWidth/innerHeight; cam.updateProjectionMatrix(); ren.setSize(innerWidth,innerHeight); });

cena.add(new THREE.HemisphereLight(0xffffff, 0x8a7a60, 1.6));
const sol = new THREE.DirectionalLight(0xfff2d8, 1.4); sol.position.set(15,30,10); cena.add(sol);

// texturas feitas em canvas
function textura(cor, borda, rx, ry){
  const c=document.createElement('canvas'); c.width=c.height=64;
  const g=c.getContext('2d'); g.fillStyle=cor; g.fillRect(0,0,64,64);
  for(let i=0;i<220;i++){ g.fillStyle=`rgba(0,0,0,${Math.random()*0.12})`; g.fillRect(Math.random()*64,Math.random()*64,3,3); }
  g.strokeStyle=borda; g.lineWidth=4; g.strokeRect(0,0,64,64);
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(rx,ry); t.colorSpace=THREE.SRGBColorSpace;
  return t;
}
const chao = new THREE.Mesh(new THREE.PlaneGeometry(LX*2,LZ*2), new THREE.MeshLambertMaterial({map:textura('#c2a878','#b29868',LX,LZ)}));
chao.rotation.x=-Math.PI/2; cena.add(chao);
for(const [x,z,w,p,h,tipo] of CAIXAS){
  const mat = tipo==='muro'
    ? new THREE.MeshLambertMaterial({map:textura('#b7a58a','#94836a',Math.max(w,p)/2,h/2)})
    : new THREE.MeshLambertMaterial({map:textura('#9a6b35','#5e3f1d',1,1)});
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,p), mat); m.position.set(x,h/2,z); cena.add(m);
}
for(const [letra,a] of Object.entries(AREAS)){
  const c=document.createElement('canvas'); c.width=c.height=256;
  const g=c.getContext('2d'); g.strokeStyle=g.fillStyle='#d22'; g.lineWidth=8;
  g.beginPath(); g.arc(128,128,120,0,7); g.stroke();
  g.font='bold 110px sans-serif'; g.textAlign='center'; g.textBaseline='middle'; g.fillText(letra,128,128);
  const m=new THREE.Mesh(new THREE.PlaneGeometry(a.r*2,a.r*2), new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,opacity:.7}));
  m.rotation.x=-Math.PI/2; m.position.set(a.x,0.02,a.z); cena.add(m);
}

// bonecos
const bonecos = new Map();
function bloco(w,h,p,cor,x,y,z,pai){
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,p), new THREE.MeshLambertMaterial({color:cor}));
  m.position.set(x,y,z); pai.add(m); return m;
}
function criarBoneco(j){
  const g=new THREE.Group(), cor=j.time==='atk'?0xe07b24:0x2f7fd0;
  bloco(.25,.7,.3,0x333333,-.17,.35,0,g); bloco(.25,.7,.3,0x333333,.17,.35,0,g);
  bloco(.7,.7,.4,cor,0,1.05,0,g); bloco(.4,.4,.4,0xe2b38c,0,1.62,0,g);
  bloco(.44,.14,.44,cor,0,1.85,0,g); bloco(.1,.12,.8,0x222222,.25,1.15,-.45,g);
  if(j.time===meuTime){
    const c=document.createElement('canvas'); c.width=256; c.height=48;
    const x=c.getContext('2d'); x.font='bold 30px sans-serif'; x.textAlign='center'; x.fillStyle='#fff'; x.fillText(j.nome,128,34);
    const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c)}));
    s.scale.set(1.6,.3,1); s.position.y=2.2; g.add(s);
  }
  cena.add(g); return g;
}

// arma na tela
const mao = new THREE.Group(); cam.add(mao); cena.add(cam);
let armaDesenhada = '';
function desenharArma(a){
  if(a===armaDesenhada) return; armaDesenhada=a; mao.clear();
  const comp={pistola:.22,smg:.36,fuzil:.55,precisao:.75}[a];
  bloco(.07,.09,comp,0x2b2b2b,.22,-.2,-.35-comp/2,mao);
  bloco(.05,.16,.07,0x4a3826,.22,-.3,-.42,mao);
  if(a==='precisao') bloco(.05,.05,.24,0x111111,.22,-.12,-.6,mao);
}

const bombaObj = new THREE.Group();
bloco(.4,.18,.3,0x3a3a2a,0,.09,0,bombaObj);
const led = bloco(.08,.05,.08,0xff2020,0,.2,0,bombaObj);
bombaObj.visible=false; cena.add(bombaObj);

// som sintetizado
let audio;
function som(freq, dur, vol, tipo='square'){
  if(!audio || vol<0.005) return;
  const o=audio.createOscillator(), g=audio.createGain();
  o.type=tipo; o.frequency.setValueAtTime(freq,audio.currentTime);
  o.frequency.exponentialRampToValueAtTime(freq/4+20,audio.currentTime+dur);
  g.gain.setValueAtTime(vol,audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001,audio.currentTime+dur);
  o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime+dur);
}

let ws, meuId, meuTime, est, travado=false, atirando=false, zoom=false, proxTiro=0;
const eu = {x:0,y:0,z:0,vy:0,yaw:0,pitch:0};
const teclas = {};
const enviar = m => { if(ws?.readyState===1) ws.send(JSON.stringify(m)); };

$('jogar').onclick = ()=>{
  audio ||= new AudioContext(); audio.resume();
  if(!ws || ws.readyState>1){
    ws = new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host);
    ws.onopen = ()=> enviar({t:'entrar', nome:$('nome').value.trim()||'Jogador', time:$('time').value});
    ws.onmessage = e => receber(JSON.parse(e.data));
    ws.onclose = ()=>{ est=null; document.exitPointerLock(); $('menu').style.display='block'; aviso('Conexão com o servidor perdida'); };
  }
  ren.domElement.requestPointerLock();
};
document.addEventListener('pointerlockchange', ()=>{
  travado = document.pointerLockElement===ren.domElement;
  $('menu').style.display = travado?'none':'block';
  $('jogar').textContent = ws?.readyState===1 ? 'Voltar ao jogo' : 'Jogar';
  if(!travado){ for(const k in teclas) teclas[k]=false; atirando=false; enviar({t:'usar',v:false}); }
});

function aviso(texto, onde='avisos'){
  const d=document.createElement('div'); d.textContent=texto; $(onde).append(d);
  while($(onde).children.length>5) $(onde).firstChild.remove();
  setTimeout(()=>d.remove(), 4500);
}
const volume = (x,z)=> 0.12/(1+Math.hypot(x-eu.x,z-eu.z)/8);

function receber(m){
  if(m.t==='ola'){ meuId=m.id; meuTime=m.time; }
  else if(m.t==='nascer'){ Object.assign(eu,{x:m.x,z:m.z,y:0,vy:0,yaw:m.yaw,pitch:0}); zoom=false; }
  else if(m.t==='estado'){
    // não deixa uma resposta atrasada "devolver" balas já disparadas
    if(performance.now()<previsto.ate && m.eu.arma===previsto.arma && !m.eu.recarregando) m.eu.mun.pente=Math.min(m.eu.mun.pente,previsto.pente);
    est=m; hud(); }
  else if(m.t==='aviso') aviso(m.texto);
  else if(m.t==='morte') aviso(m.k?`${m.k} ${m.cabeca?'◉':'▸'} ${m.v}`:`${m.v} morreu`, 'feed');
  else if(m.t==='acerto'){ $('mira').classList.add('acerto'); setTimeout(()=>$('mira').classList.remove('acerto'),120); som(m.cabeca?1400:900,.08,.08,'sine'); }
  else if(m.t==='dano'){ $('dano').style.opacity=1; setTimeout(()=>$('dano').style.opacity=0,150); }
  else if(m.t==='boom') som(120,1.5,.4,'sawtooth');
  else if(m.t==='tiro' && m.id!==meuId){ som(240,.12,volume(m.o[0],m.o[2])); rastro(new THREE.Vector3(...m.o), new THREE.Vector3(...m.f)); }
}

function rastro(ini, fim){
  ini.y-=.2;
  const l=new THREE.Line(new THREE.BufferGeometry().setFromPoints([ini,fim]), new THREE.LineBasicMaterial({color:0xffe28a}));
  cena.add(l); setTimeout(()=>{ cena.remove(l); l.geometry.dispose(); l.material.dispose(); },60);
}
// onde o tiro bate no cenário, só para desenhar o rastro (o acerto é decidido no servidor)
const caixas3 = CAIXAS.map(([x,z,w,p,h])=>new THREE.Box3(new THREE.Vector3(x-w/2,0,z-p/2), new THREE.Vector3(x+w/2,h,z+p/2)));
function alcance(o,d){
  const raio=new THREE.Ray(o,d), p=new THREE.Vector3(); let dist=60;
  for(const c of caixas3) if(raio.intersectBox(c,p)) dist=Math.min(dist,o.distanceTo(p));
  return raio.at(dist,new THREE.Vector3());
}
const clarao = new THREE.Mesh(new THREE.BoxGeometry(.09,.09,.09), new THREE.MeshBasicMaterial({color:0xffd24a}));
clarao.position.set(.22,-.2,-1.12); clarao.visible=false; cam.add(clarao);
let previsto={ate:0}, pedido=0;

function hud(){
  const e=est.eu, r=Math.ceil(est.resto);
  $('patk').textContent=est.placar.atk; $('pdef').textContent=est.placar.def;
  $('tempo').textContent = est.fase==='aquecer' ? '∞' : `${Math.floor(r/60)}:${String(r%60).padStart(2,'0')}`;
  $('fase').textContent = {aquecer:'Aquecimento: falta alguém no outro time', compra:'Tempo de compra (B)', jogo:est.bomba?.estado==='plantada'?'BOMBA PLANTADA':'', fim:'Fim da rodada'}[est.fase]
    + `${est.fase==='jogo'&&est.bomba?.estado!=='plantada'?'':'  · '}você é ${meuTime==='atk'?'Laranja':'Azul'}` + (est.bomba?.dono===meuId?' · 💣 com você':'');
  $('vida').textContent = e.vivo ? `✚ ${e.vida}${e.colete?'  🛡':''}` : 'Você morreu';
  $('arma').textContent = e.vivo ? (e.recarregando?'recarregando…':`${e.mun.pente} / ${e.mun.reserva}`) : '';
  const s=document.createElement('small'); s.textContent=`${ARMAS[e.arma].nome} · $${e.dinheiro}`; $('arma').append(s);
  $('usar').style.display = e.pode?'block':'none';
  $('usartxt').textContent = e.pode==='plantar'?'Segure E para plantar':'Segure E para desarmar';
  $('barra').firstChild.style.width = e.prog*100+'%';
  if(!e.vivo || (est.fase!=='compra'&&est.fase!=='aquecer')) $('compra').style.display='none';
  if($('compra').style.display==='block') loja();
  if($('tab').style.display==='block') tabela();
  if(e.vivo) desenharArma(e.arma);
  mao.visible=e.vivo;
}

const ITENS=['smg','fuzil','precisao','colete'];
function loja(){
  $('compra').replaceChildren();
  const linhas=[`Loja · $${est.eu.dinheiro}`, ...ITENS.map((i,n)=>`[${n+1}] ${i==='colete'?'Colete':ARMAS[i].nome} — $${i==='colete'?COLETE:ARMAS[i].preco}`), '[B] fechar'];
  for(const t of linhas){ const d=document.createElement('div'); d.textContent=t; $('compra').append(d); }
}
function tabela(){
  const t=document.createElement('table');
  const linha=(cols,classe)=>{ const tr=t.insertRow(); tr.className=classe||''; for(const c of cols) tr.insertCell().textContent=c; };
  linha(['Jogador','Abates','Mortes','']);
  for(const j of [...est.lista].sort((a,b)=>a.time.localeCompare(b.time)||b.k-a.k)) linha([j.nome,j.k,j.d,j.vivo?'':'✝'], j.time);
  $('tab').replaceChildren(t);
}

addEventListener('keydown', e=>{
  if(!travado || !est) return;
  e.preventDefault();
  if(e.code==='Tab'){ $('tab').style.display='block'; tabela(); return; }
  if(e.repeat) return;
  teclas[e.code]=true;
  const lojaAberta=$('compra').style.display==='block';
  const n=Number(e.code.replace('Digit',''));
  if(e.code==='KeyB'){
    if(lojaAberta) $('compra').style.display='none';
    else if(est.eu.vivo && (est.fase==='compra'||est.fase==='aquecer')){ $('compra').style.display='block'; loja(); }
  }
  else if(lojaAberta && ITENS[n-1]) enviar({t:'comprar', item:ITENS[n-1]});
  else if(n===1||n===2){ zoom=false; pedido=0; previsto.ate=0; enviar({t:'arma', slot:n}); }
  else if(e.code==='KeyR'){ zoom=false; enviar({t:'recarregar'}); }
  else if(e.code==='KeyE') enviar({t:'usar', v:true});
});
addEventListener('keyup', e=>{
  teclas[e.code]=false;
  if(e.code==='Tab') $('tab').style.display='none';
  if(e.code==='KeyE') enviar({t:'usar', v:false});
});
addEventListener('mousemove', e=>{
  if(!travado) return;
  const s=zoom?0.0006:0.0022;
  eu.yaw-=e.movementX*s;
  eu.pitch=Math.max(-1.5,Math.min(1.5,eu.pitch-e.movementY*s));
});
addEventListener('mousedown', e=>{
  if(!travado || !est) return;
  if(e.button===0){ atirando=true; disparar(); }
  if(e.button===2 && est.eu.arma==='precisao') zoom=!zoom;
});
addEventListener('mouseup', e=>{ if(e.button===0) atirando=false; });
addEventListener('contextmenu', e=>e.preventDefault());

function disparar(){
  const e=est?.eu, t=performance.now()/1000;
  if(!e?.vivo || e.recarregando || est.fase==='compra') return;
  if(t<proxTiro){ if(proxTiro-t<0.15) pedido=proxTiro+0.1; return; }   // guarda o clique adiantado
  pedido=0;
  const a=ARMAS[e.arma];
  if(e.mun.pente<=0){ enviar({t:'recarregar'}); return; }
  proxTiro=t+a.cad;
  const andando=teclas.KeyW||teclas.KeyA||teclas.KeyS||teclas.KeyD;
  let abre=a.abre*(andando?2.5:1)*(eu.y>0&&eu.vy!==0?4:1);
  if(e.arma==='precisao'&&!zoom) abre=0.08;
  const d=new THREE.Vector3((Math.random()-.5)*abre*2,(Math.random()-.5)*abre*2,-1).normalize().applyQuaternion(cam.quaternion);
  enviar({t:'tiro', d:[d.x,d.y,d.z]});
  som(320,.12,.1);
  const olho=new THREE.Vector3(eu.x,eu.y+1.6,eu.z); rastro(olho, alcance(olho,d));
  clarao.visible=true; setTimeout(()=>clarao.visible=false,45);
  e.mun.pente--; previsto={arma:e.arma, pente:e.mun.pente, ate:performance.now()+600};
  $('arma').firstChild.textContent=`${e.mun.pente} / ${e.mun.reserva}`;
  eu.pitch+=a.auto?0.006:0.012; mao.position.z=0.05;
}

const R=0.35;
const bate=(x,y,z)=>CAIXAS.find(([cx,cz,w,p,h])=>Math.abs(x-cx)<w/2+R && Math.abs(z-cz)<p/2+R && y<h-0.01);
function mover(dt){
  const parado=est.fase==='compra';
  let f=(teclas.KeyW?1:0)-(teclas.KeyS?1:0), l=(teclas.KeyD?1:0)-(teclas.KeyA?1:0);
  if(!parado && (f||l)){
    const v=(teclas.ShiftLeft||zoom?2.8:5.8)*dt/Math.hypot(f,l);
    const dx=(-Math.sin(eu.yaw)*f+Math.cos(eu.yaw)*l)*v, dz=(-Math.cos(eu.yaw)*f-Math.sin(eu.yaw)*l)*v;
    if(!bate(eu.x+dx,eu.y,eu.z)) eu.x+=dx;
    if(!bate(eu.x,eu.y,eu.z+dz)) eu.z+=dz;
  }
  const solo=eu.vy===0;
  if(!parado && teclas.Space && solo) eu.vy=6.2;
  eu.vy-=18*dt;
  let ny=eu.y+eu.vy*dt;
  const c=bate(eu.x,ny,eu.z);
  if(ny<=0){ ny=0; eu.vy=0; } else if(c && eu.vy<0){ ny=c[4]; eu.vy=0; }
  eu.y=ny;
}

const radar=$('radar').getContext('2d');
function desenharRadar(){
  const e=3.2, px=x=>75+x*e, pz=z=>95+z*e;
  radar.clearRect(0,0,150,190);
  radar.fillStyle='#9998';
  for(const [x,z,w,p] of CAIXAS) radar.fillRect(px(x-w/2),pz(z-p/2),w*e,p*e);
  radar.fillStyle='#f55'; radar.font='bold 12px sans-serif';
  for(const [n,a] of Object.entries(AREAS)) radar.fillText(n,px(a.x)-4,pz(a.z)+4);
  const ponto=(x,z,cor,r=3)=>{ radar.fillStyle=cor; radar.beginPath(); radar.arc(px(x),pz(z),r,0,7); radar.fill(); };
  for(const j of est.lista) if(j.time===meuTime && j.vivo && j.id!==meuId) ponto(j.x,j.z,j.time==='atk'?'#ff9d3c':'#5cb3ff');
  if(est.bomba && est.bomba.x!==undefined) ponto(est.bomba.x,est.bomba.z,'#f22',4);
  if(est.eu.vivo){ ponto(eu.x,eu.z,'#fff'); radar.strokeStyle='#fff'; radar.beginPath(); radar.moveTo(px(eu.x),pz(eu.z)); radar.lineTo(px(eu.x)-Math.sin(eu.yaw)*10,pz(eu.z)-Math.cos(eu.yaw)*10); radar.stroke(); }
}

let antes=performance.now(), envio=0, bip=0;
function quadro(agora){
  requestAnimationFrame(quadro);
  const dt=Math.min(0.05,(agora-antes)/1000); antes=agora;
  if(!est){ cam.position.set(0,32,34); cam.rotation.set(-0.85,0,0); ren.render(cena,cam); return; }
  const vivo=est.eu.vivo;
  if(vivo){
    mover(dt);
    if((atirando && ARMAS[est.eu.arma].auto) || (pedido && agora/1000>=proxTiro && agora/1000<pedido)) disparar();
    if(agora-envio>45){ enviar({t:'pos',x:eu.x,y:eu.y,z:eu.z,yaw:eu.yaw}); envio=agora; }
  }
  for(const j of est.lista){
    if(j.id===meuId) continue;
    let g=bonecos.get(j.id);
    if(!g){ g=criarBoneco(j); bonecos.set(j.id,g); g.position.set(j.x,j.y,j.z); }
    g.visible=j.vivo;
    g.position.lerp(new THREE.Vector3(j.x,j.y,j.z), Math.min(1,dt*18));
    g.rotation.y=j.yaw;
  }
  for(const [id,g] of bonecos) if(!est.lista.some(j=>j.id===id)){ cena.remove(g); bonecos.delete(id); }
  const b=est.bomba;
  bombaObj.visible=!!b && b.x!==undefined;
  if(bombaObj.visible){
    bombaObj.position.set(b.x,0,b.z); led.visible=(agora%600)<300;
    if(b.estado==='plantada' && agora-bip>Math.max(150,est.resto*25)){ bip=agora; som(1800,.05,volume(b.x,b.z),'sine'); }
  }
  if(!vivo) zoom=false;
  if(est.eu.arma!=='precisao'||est.eu.recarregando) zoom=false;
  cam.fov=zoom?22:75; cam.updateProjectionMatrix();
  $('luneta').style.display=zoom?'block':'none';
  mao.visible=vivo&&!zoom; mao.position.z*=0.85;
  const amigo=!vivo && est.lista.find(j=>j.time===meuTime&&j.vivo);
  if(vivo){ cam.position.set(eu.x,eu.y+1.6,eu.z); cam.rotation.set(eu.pitch,eu.yaw,0); }
  else if(amigo){ const g=bonecos.get(amigo.id); if(g){ cam.position.set(g.position.x+Math.sin(amigo.yaw)*2.5, g.position.y+2.6, g.position.z+Math.cos(amigo.yaw)*2.5); cam.rotation.set(-0.3,amigo.yaw,0); } }
  else { cam.position.set(0,32,34); cam.rotation.set(-0.85,0,0); }
  desenharRadar();
  ren.render(cena,cam);
}
requestAnimationFrame(quadro);
