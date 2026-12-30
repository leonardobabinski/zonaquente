// Mapa e armas: usados pelo servidor e pelo navegador.
export const LX = 22, LZ = 28;
// [x, z, largura, profundidade, altura, tipo]
export const CAIXAS = [
  [-22.5,0,1,58,5,'muro'], [22.5,0,1,58,5,'muro'], [0,-28.5,46,1,5,'muro'], [0,28.5,46,1,5,'muro'],
  // divisórias das três rotas
  [-7,-2,1,8,4,'muro'], [-7,11,1,10,4,'muro'], [7,-2,1,8,4,'muro'], [7,11,1,10,4,'muro'],
  // saídas das bases
  [-14,18,8,1,4,'muro'], [14,18,8,1,4,'muro'], [0,17,8,1,4,'muro'],
  [-11,-19,10,1,4,'muro'], [11,-19,10,1,4,'muro'],
  // meio
  [0,3,3,3,2.4,'caixa'], [-3,-8,2,2,0.9,'caixa'], [3,11,2,2,0.9,'caixa'], [0,-15,6,1,2.4,'muro'],
  // área A
  [-15,-11,2,2,1.8,'caixa'], [-13,-11,2,2,0.9,'caixa'], [-19,-15,3,2,0.9,'caixa'], [-10,-6,2,3,2.4,'caixa'],
  // área B
  [15,-13,2,2,1.8,'caixa'], [17,-13,2,2,0.9,'caixa'], [11,-8,3,2,0.9,'caixa'], [19,-5,3,3,2.4,'caixa'],
  // corredores
  [-18,6,3,3,2.4,'caixa'], [-11,9,2,2,0.9,'caixa'], [18,8,3,3,2.4,'caixa'], [11,2,2,2,0.9,'caixa'],
];
export const AREAS = { A:{x:-14,z:-12,r:5}, B:{x:14,z:-12,r:5} };
export const NASCE = { atk:{x:0,z:24,yaw:0}, def:{x:0,z:-24,yaw:Math.PI} };
export const ARMAS = {
  pistola:{nome:'Pistola', preco:0,    dano:26, cad:0.22, pente:12, reserva:48, recarga:1.6, abre:0.012, auto:false},
  smg:    {nome:'Metralhadora curta', preco:1500, dano:23, cad:0.08, pente:30, reserva:90, recarga:2.2, abre:0.030, auto:true},
  fuzil:  {nome:'Fuzil', preco:2900, dano:34, cad:0.11, pente:30, reserva:90, recarga:2.5, abre:0.018, auto:true},
  precisao:{nome:'Rifle de precisão', preco:4750, dano:110, cad:1.3, pente:5, reserva:20, recarga:3.2, abre:0.001, auto:false},
};
export const COLETE = 650;
