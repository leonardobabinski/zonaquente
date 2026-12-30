import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import { WebSocketServer } from 'ws';
import { CAIXAS, AREAS, NASCE, ARMAS, COLETE } from './public/mapa.js';

const PORTA = Number(process.env.PORT || process.env.PORTA || 3000);
const ARQUIVOS = {
  '/':['index.html','text/html'], '/jogo.js':['jogo.js','text/javascript'],
  '/mapa.js':['mapa.js','text/javascript'], '/vendor/three.module.js':['vendor/three.module.js','text/javascript'],
};
const web = http.createServer((req,res)=>{
  const a = ARQUIVOS[req.url.split('?')[0]];
  if(!a){ res.writeHead(404); return res.end(); }
  res.writeHead(200,{'content-type':a[1]+'; charset=utf-8','cache-control':'no-store'});
  fs.createReadStream(new URL('./public/'+a[0], import.meta.url)).pipe(res);
});
const wss = new WebSocketServer({server:web, maxPayload:2048});

const jogadores = new Map();
let prox = 1;
const placar = {atk:0, def:0};
let fase = 'aquecer', fim = 0, bomba = null;   // bomba: {x,z,estado:'chao'|'levada'|'plantada', dono, explode}
const agora = ()=> Date.now()/1000;

const env = (p,m)=>{ if(p.ws.readyState===1) p.ws.send(JSON.stringify(m)); };
const todos = m => jogadores.forEach(p=>env(p,m));
const aviso = texto => todos({t:'aviso',texto});
const time = t => [...jogadores.values()].filter(p=>p.time===t);
const vivos = t => time(t).filter(p=>p.vivo);
const municao = a => ({pente:ARMAS[a].pente, reserva:ARMAS[a].reserva});

function inventario(p){ p.prim=null; p.arma='pistola'; p.colete=false; p.mun={pistola:municao('pistola')}; }
function nascer(p, i=0){
  if(!p.vivo) inventario(p);
  const s = NASCE[p.time];
  p.hist=[];
  Object.assign(p,{vivo:true, vida:100, x:s.x+((i%5)-2)*1.4, y:0, z:s.z+Math.floor(i/5)*1.4, yaw:s.yaw, recarga:0, acao:0, usando:false});
  for(const a in p.mun) p.mun[a]=municao(a);
  env(p,{t:'nascer', x:p.x, z:p.z, yaw:p.yaw});
}

function iniciarRodada(){
  fase='compra'; fim=agora()+8;
  for(const t of ['atk','def']) time(t).forEach(nascer);
  const atk = time('atk');
  const dono = atk[Math.floor(Math.random()*atk.length)];
  bomba = {estado:'levada', dono:dono.id, x:dono.x, z:dono.z};
  env(dono,{t:'aviso', texto:'Você está com a bomba. Leve até A ou B e segure E.'});
}

function encerrar(vencedor, motivo){
  if(fase==='fim') return;
  fase='fim'; fim=agora()+5; placar[vencedor]++;
  for(const p of jogadores.values()) p.dinheiro = Math.min(16000, p.dinheiro + (p.time===vencedor?3250:1900));
  aviso(`${vencedor==='atk'?'Laranja':'Azul'} venceu a rodada: ${motivo}`);
}

function soltarBomba(p){
  if(bomba && bomba.estado==='levada' && bomba.dono===p.id) bomba={estado:'chao', x:p.x, z:p.z};
}

function morrer(v, k, cabeca){
  v.vivo=false; v.vida=0; v.mortes++; v.volta=agora()+3; soltarBomba(v);
  if(k){ k.abates++; k.dinheiro=Math.min(16000,k.dinheiro+300); }
  todos({t:'morte', k:k?k.nome:'', v:v.nome, cabeca});
}

// Distância do raio até uma caixa alinhada aos eixos (método das fatias)
function raioCaixa(o,d,min,max){
  let t0=0, t1=Infinity;
  for(let i=0;i<3;i++){
    if(Math.abs(d[i])<1e-8){ if(o[i]<min[i]||o[i]>max[i]) return Infinity; continue; }
    let a=(min[i]-o[i])/d[i], b=(max[i]-o[i])/d[i];
    if(a>b) [a,b]=[b,a];
    t0=Math.max(t0,a); t1=Math.min(t1,b);
    if(t0>t1) return Infinity;
  }
  return t0;
}

function atirar(p, d){
  const arma=ARMAS[p.arma], m=p.mun[p.arma], t=agora();
  if(!p.vivo || fase==='compra' || p.recarga || (p.proxTiro||0)-t>0.25 || m.pente<=0) return;
  if(!Array.isArray(d) || d.length!==3 || !d.every(Number.isFinite)) return;
  const n=Math.hypot(...d); if(n<0.5) return;
  d=d.map(v=>v/n);
  m.pente--; p.proxTiro=Math.max(p.proxTiro||0, t-0.02)+arma.cad*0.9;
  // alvos voltam para onde o atirador os via (ida e volta + suavização)
  const quando=t-Math.min(0.35, (p.lat||0)+0.1);
  const o=[p.x, p.y+1.6, p.z];
  let dist=100;
  for(const [x,z,w,pr,h] of CAIXAS) dist=Math.min(dist, raioCaixa(o,d,[x-w/2,0,z-pr/2],[x+w/2,h,z+pr/2]));
  let alvo=null, cabeca=false;
  for(const q of jogadores.values()){
    if(q===p || !q.vivo || q.time===p.time) continue;
    const a=q.hist?.findLast(r=>r.t<=quando) || q.hist?.[0] || q;
    const corpo=raioCaixa(o,d,[a.x-0.4,a.y,a.z-0.4],[a.x+0.4,a.y+1.4,a.z+0.4]);
    const topo=raioCaixa(o,d,[a.x-0.22,a.y+1.4,a.z-0.22],[a.x+0.22,a.y+1.85,a.z+0.22]);
    const h=Math.min(corpo,topo);
    if(h<dist){ dist=h; alvo=q; cabeca=topo<=corpo; }
  }
  todos({t:'tiro', id:p.id, o, f:[o[0]+d[0]*dist, o[1]+d[1]*dist, o[2]+d[2]*dist]});
  if(!alvo) return;
  let dano=arma.dano*(cabeca?3:1);
  if(alvo.colete && !cabeca) dano*=0.65;
  alvo.vida-=Math.round(dano);
  env(p,{t:'acerto', cabeca}); env(alvo,{t:'dano', x:p.x, z:p.z});
  if(alvo.vida<=0) morrer(alvo,p,cabeca);
}

function comprar(p, item){
  if(!p.vivo || (fase!=='compra' && fase!=='aquecer')) return;
  if(item==='colete'){
    if(!p.colete && p.dinheiro>=COLETE){ p.dinheiro-=COLETE; p.colete=true; }
    return;
  }
  if(!Object.hasOwn(ARMAS,item) || item==='pistola' || p.prim===item || p.dinheiro<ARMAS[item].preco) return;
  p.dinheiro-=ARMAS[item].preco;
  if(p.prim) delete p.mun[p.prim];
  p.prim=p.arma=item; p.mun[item]=municao(item); p.recarga=0;
}

wss.on('connection', ws=>{
  let p=null;
  let enviado=0;
  const medir=setInterval(()=>{ if(ws.readyState===1){ enviado=Date.now(); ws.ping(); } },1000);
  ws.on('pong',()=>{ if(p) p.lat=(Date.now()-enviado)/1000; });
  ws.on('close',()=>clearInterval(medir));
  ws.on('message', bruto=>{
    let m; try{ m=JSON.parse(bruto); }catch{ return; }
    if(!m || typeof m!=='object') return;
    if(m.t==='entrar' && !p){
      const t = m.time==='atk'||m.time==='def' ? m.time : (time('atk').length<=time('def').length?'atk':'def');
      p={id:prox++, ws, time:t, nome:String(m.nome||'Jogador').slice(0,16), vivo:false, vida:0, x:0,y:0,z:0,yaw:0,
         abates:0, mortes:0, dinheiro:800, volta:agora()};
      inventario(p); jogadores.set(p.id,p);
      env(p,{t:'ola', id:p.id, time:t});
      aviso(`${p.nome} entrou no time ${t==='atk'?'Laranja':'Azul'}`);
      return;
    }
    if(!p) return;
    if(m.t==='pos' && p.vivo && fase!=='compra' && [m.x,m.y,m.z,m.yaw].every(Number.isFinite)){
      p.x=Math.max(-21.6,Math.min(21.6,m.x)); p.z=Math.max(-27.6,Math.min(27.6,m.z));
      p.y=Math.max(0,Math.min(6,m.y)); p.yaw=m.yaw;
    }
    else if(m.t==='pos' && Number.isFinite(m.yaw)) p.yaw=m.yaw;
    else if(m.t==='tiro') atirar(p,m.d);
    else if(m.t==='comprar') comprar(p,m.item);
    else if(m.t==='usar') p.usando=!!m.v;
    else if(m.t==='arma' && p.vivo){
      const a = m.slot===1 ? p.prim : 'pistola';
      if(a && a!==p.arma){ p.arma=a; p.recarga=0; p.proxTiro=agora()+0.4; }
    }
    else if(m.t==='recarregar' && p.vivo && !p.recarga){
      const mu=p.mun[p.arma];
      if(mu.pente<ARMAS[p.arma].pente && mu.reserva>0) p.recarga=agora()+ARMAS[p.arma].recarga;
    }
  });
  ws.on('close', ()=>{
    if(!p) return;
    soltarBomba(p); jogadores.delete(p.id); aviso(`${p.nome} saiu`);
  });
});

function ciclo(){
  const t=agora();
  for(const p of jogadores.values()){ (p.hist||=[]).push({t,x:p.x,y:p.y,z:p.z}); if(p.hist.length>12) p.hist.shift(); }
  const completo = time('atk').length && time('def').length;
  if(!completo && fase!=='aquecer'){ fase='aquecer'; bomba=null; placar.atk=placar.def=0; }
  if(completo && fase==='aquecer'){
    for(const p of jogadores.values()){ p.dinheiro=800; p.abates=p.mortes=0; p.vivo=false; }
    iniciarRodada();
  }
  if(fase==='aquecer') for(const p of jogadores.values()){
    p.dinheiro=16000;
    if(!p.vivo && t>=p.volta) nascer(p, p.id%5);
  }

  for(const p of jogadores.values()){
    if(p.recarga && t>=p.recarga){
      const m=p.mun[p.arma], q=Math.min(ARMAS[p.arma].pente-m.pente, m.reserva);
      m.pente+=q; m.reserva-=q; p.recarga=0;
    }
  }

  if(fase==='compra' && t>=fim){ fase='jogo'; fim=t+115; aviso('Valendo!'); }
  if(fase==='jogo' && bomba){
    for(const p of vivos('atk')){
      if(bomba.estado==='chao' && Math.hypot(p.x-bomba.x,p.z-bomba.z)<1.3){
        bomba={estado:'levada', dono:p.id}; env(p,{t:'aviso',texto:'Você pegou a bomba'});
      }
    }
    for(const p of jogadores.values()){
      let pode=null;
      if(p.vivo && p.time==='atk' && bomba.estado==='levada' && bomba.dono===p.id &&
         Object.values(AREAS).some(a=>Math.hypot(p.x-a.x,p.z-a.z)<a.r)) pode={tipo:'plantar',dur:3};
      if(p.vivo && p.time==='def' && bomba.estado==='plantada' && Math.hypot(p.x-bomba.x,p.z-bomba.z)<2)
        pode={tipo:'desarmar',dur:5};
      p.pode=pode?.tipo||null;
      if(!pode || !p.usando){ p.acao=0; p.prog=0; continue; }
      if(!p.acao) p.acao=t;
      p.prog=Math.min(1,(t-p.acao)/pode.dur);
      if(p.prog<1) continue;
      p.acao=0; p.prog=0; p.usando=false;
      if(pode.tipo==='plantar'){
        bomba={estado:'plantada', x:p.x, z:p.z, explode:t+40}; p.dinheiro=Math.min(16000,p.dinheiro+300);
        aviso('Bomba plantada!');
      } else { encerrar('def','bomba desarmada'); break; }
    }
    if(fase==='jogo'){
      const plantada=bomba.estado==='plantada';
      if(plantada && t>=bomba.explode){
        for(const p of jogadores.values()) if(p.vivo && Math.hypot(p.x-bomba.x,p.z-bomba.z)<10) morrer(p,null,false);
        todos({t:'boom', x:bomba.x, z:bomba.z}); encerrar('atk','a bomba explodiu');
      }
      else if(!vivos('def').length) encerrar('atk','defesa eliminada');
      else if(!plantada && !vivos('atk').length) encerrar('def','ataque eliminado');
      else if(!plantada && t>=fim) encerrar('def','tempo esgotado');
    }
  } else for(const p of jogadores.values()){ p.pode=null; p.prog=0; }
  if(fase==='fim' && t>=fim) iniciarRodada();

  const lista=[...jogadores.values()].map(p=>({id:p.id,nome:p.nome,time:p.time,vivo:p.vivo,x:p.x,y:p.y,z:p.z,yaw:p.yaw,k:p.abates,d:p.mortes}));
  const resto = fase==='jogo'&&bomba?.estado==='plantada' ? bomba.explode-t : fim-t;
  for(const p of jogadores.values()){
    let b=null;
    if(bomba){
      if(bomba.estado==='plantada') b={estado:'plantada',x:bomba.x,z:bomba.z};
      else if(p.time==='atk') b=bomba.estado==='chao'?{estado:'chao',x:bomba.x,z:bomba.z}:{estado:'levada',dono:bomba.dono};
    }
    env(p,{t:'estado', fase, resto:Math.max(0,resto), placar, bomba:b, lista,
      eu:{vivo:p.vivo, vida:p.vida, colete:p.colete, dinheiro:p.dinheiro, arma:p.arma, prim:p.prim,
          mun:p.mun[p.arma], recarregando:!!p.recarga, pode:p.pode, prog:p.prog||0}});
  }
}
setInterval(ciclo, 50);

web.listen(PORTA,'0.0.0.0',()=>{
  console.log(`\nZona Quente no ar!\n  Neste PC:    http://localhost:${PORTA}`);
  for(const l of Object.values(os.networkInterfaces())) for(const i of l||[])
    if(i.family==='IPv4' && !i.internal) console.log(`  Na rede LAN: http://${i.address}:${PORTA}`);
});
