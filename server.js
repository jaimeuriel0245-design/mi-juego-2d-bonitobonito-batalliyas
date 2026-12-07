const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { transports: ['websocket', 'polling'] });
app.use(express.static('public'));

const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = 4;
const MIN_PLAYERS = 2;
const TICK = 1000 / 60;
const WORLD = { width: 1800, height: 960, floor: 880 };

const WEAPONS = [
  ['Pistola Prisma','pistol',18,340,760,5,0.025,1],
  ['Doble Chispa','dual',12,180,740,4,0.06,1],
  ['Escopeta Truenito','shotgun',10,760,610,4,0.22,6],
  ['Rifle Cometa','rifle',9,115,900,4,0.035,1],
  ['Francotirador Lunar','sniper',58,1050,1250,6,0,1],
  ['Subfusil Avispón','smg',7,75,820,3,0.08,1],
  ['Lanzabolas','launcher',32,850,470,9,0.02,1],
  ['Rayo Solar','beam',13,210,1050,5,0,1],
  ['Arco de Roble','bow',34,700,780,5,0.015,1],
  ['Repetidora Pixel','rifle',11,190,800,4,0.045,1],
  ['Tridente Marino','trident',23,480,760,6,0.025,1],
  ['Bumerán Turbo','boomerang',21,520,600,7,0.04,1],
  ['Lanza Nube','spear',29,620,880,6,0.01,1],
  ['Cañón de Menta','launcher',42,1050,420,11,0.02,1],
  ['Pistola de Chicle','pistol',16,300,580,8,0.09,1],
  ['Ráfaga Volcán','shotgun',8,620,690,4,0.26,7],
  ['Rifle Guardabosque','rifle',13,260,850,5,0.025,1],
  ['Estrella Fugaz','star',25,440,700,7,0.03,1],
  ['Congelador Azul','ice',17,370,740,6,0.015,1],
  ['Láser Arcoíris','beam',20,460,1150,5,0.005,1]
].map(([name,kind,damage,fireRate,speed,size,spread,pellets],i)=>({id:`weapon-${i}`,name,kind,damage,fireRate,speed,size,spread,pellets}));

const MAPS = [
  { id:'bosque', name:'Bosque de los Susurros', sky:'#8fe0ce', far:'#6db9a0', ground:'#397c58', accent:'#f7d76b', platforms:[[250,710,250,24],[630,590,260,24],[1010,690,250,24],[1370,540,230,24],[740,390,300,24]] },
  { id:'dulcelandia', name:'Dulcelandia', sky:'#ffc7df', far:'#d994cb', ground:'#9d4e9a', accent:'#fff08a', platforms:[[220,680,290,24],[590,500,220,24],[900,700,260,24],[1210,510,260,24],[650,330,260,24]] },
  { id:'volcan', name:'Volcán Chisporroteo', sky:'#402d4c', far:'#a34d4d', ground:'#523747', accent:'#ffb347', platforms:[[210,700,270,24],[560,540,250,24],[920,670,240,24],[1250,480,260,24],[720,350,260,24]] },
  { id:'hielo', name:'Cumbres de Algodón', sky:'#b9e8ff', far:'#77aacb', ground:'#527f9f', accent:'#e4fbff', platforms:[[240,710,250,24],[590,560,270,24],[950,710,260,24],[1280,540,260,24],[710,360,300,24]] },
  { id:'ruinas', name:'Ruinas del Sol', sky:'#ffce91', far:'#cb8b55', ground:'#765642', accent:'#ffe076', platforms:[[220,700,280,24],[590,510,230,24],[900,690,280,24],[1270,500,260,24],[700,340,280,24]] },
  { id:'nubes', name:'Islas Flotantes', sky:'#b0c7ff', far:'#839de1', ground:'#605dac', accent:'#fff5b0', platforms:[[190,710,280,24],[540,550,250,24],[900,710,250,24],[1240,540,300,24],[720,350,300,24]] },
  { id:'neon', name:'Ciudad Neón', sky:'#182546', far:'#344879', ground:'#343964', accent:'#57f4ff', platforms:[[220,700,260,24],[570,520,260,24],[930,690,250,24],[1270,500,260,24],[700,340,300,24]] }
];

const players = new Map();
const drops = new Map();
let bullets = [];
let currentMap = MAPS[0];
let matchStarted = false;
let startTimer = null;
let winnerTimer = null;

function choose(list) { return list[Math.floor(Math.random() * list.length)]; }
function publicMap() {
  return { id:currentMap.id, name:currentMap.name, sky:currentMap.sky, far:currentMap.far, ground:currentMap.ground, accent:currentMap.accent, platforms:currentMap.platforms };
}
function spawnPosition(playerIndex = 0) {
  const lanes = [120, 500, 880, 1260, 1640];
  const occupied = [...players.values()].filter(p => p.alive).map(p => p.x);
  const ranked = lanes.map(x => ({x, clearance: occupied.length ? Math.min(...occupied.map(otherX => Math.abs(x - otherX))) : Infinity}));
  ranked.sort((a,b) => b.clearance - a.clearance || a.x - b.x);
  const chosen = ranked[playerIndex % ranked.length];
  return { x: chosen.x, y: WORLD.floor - 54 };
}
function scheduleMatchStart() {
  if (players.size < MIN_PLAYERS || matchStarted || startTimer || winnerTimer) return;
  startTimer = setTimeout(() => {
    startTimer = null;
    if (players.size >= MIN_PLAYERS && !matchStarted) beginMatch();
  }, 1200);
}
function beginMatch() {
  if (players.size < MIN_PLAYERS) return;
  clearTimeout(startTimer);
  startTimer = null;
  clearTimeout(winnerTimer);
  winnerTimer = null;
  matchStarted = true;
  currentMap = choose(MAPS);
  bullets = [];
  drops.clear();
  [...players.values()].forEach((p, i) => {
    const pos = { x: [120, 500, 880, 1260][i], y: WORLD.floor - 54 };
    Object.assign(p, pos, { vx:0, vy:0, health:100, alive:true, grounded:false, weapon:choose(WEAPONS), lastShot:0, angle:0, kills:0, input:{left:false,right:false,jump:false} });
  });
  io.emit('matchStarted', { map:publicMap() });
}
function addLatePlayerToMatch(player) {
  const pos = spawnPosition();
  Object.assign(player, pos, { vx:0, vy:0, health:100, alive:true, grounded:false, weapon:choose(WEAPONS), lastShot:0, angle:0, kills:0, input:{left:false,right:false,jump:false} });
  io.emit('playerJoined', { playerId:player.id, playerName:player.name });
}
function dropWeapon(weapon, x, y) {
  const id = `drop-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  drops.set(id, { id, weapon:{...weapon}, x, y });
}
function alivePlayers() { return [...players.values()].filter(p => p.alive); }
function finishIfNeeded() {
  const alive = alivePlayers();
  if (matchStarted && players.size >= MIN_PLAYERS && alive.length <= 1) {
    matchStarted = false;
    io.emit('matchWon', { winnerId:alive[0]?.id || null, winnerName:alive[0]?.name || 'Nadie' });
    winnerTimer = setTimeout(() => {
      winnerTimer = null;
      if (players.size >= MIN_PLAYERS) beginMatch();
      else scheduleMatchStart();
    }, 6000);
  }
}

io.on('connection', socket => {
  if (players.size >= MAX_PLAYERS) { socket.emit('serverFull'); socket.disconnect(true); return; }
  const index = players.size;
  const pos = { x:[120,500,880,1260][index], y:WORLD.floor-54 };
  const player = { id:socket.id, name:`Jugador ${index+1}`, x:pos.x, y:pos.y, vx:0, vy:0, health:100, alive:true, grounded:false, weapon:choose(WEAPONS), lastShot:0, angle:0, kills:0, input:{left:false,right:false,jump:false} };
  players.set(socket.id, player);
  if (matchStarted) addLatePlayerToMatch(player);
  socket.emit('init', { id:socket.id, world:WORLD, map:publicMap(), waitingFor:Math.max(0,MIN_PLAYERS-players.size), matchStarted });
  scheduleMatchStart();

  socket.on('name', name => {
    if (typeof name === 'string' && name.trim()) player.name = name.trim().slice(0,16);
  });
  socket.on('input', input => {
    if (!player.alive || !input || typeof input !== 'object') return;
    player.input = { left:!!input.left, right:!!input.right, jump:!!input.jump };
    if (Number.isFinite(input.angle)) player.angle = Math.max(-Math.PI, Math.min(Math.PI, input.angle));
    if (input.shoot) shoot(player);
  });
  socket.on('pickup', ({id,accept} = {}) => {
    if (!player.alive) return;
    const drop = drops.get(id);
    if (!drop || Math.hypot(player.x+21-drop.x, player.y+27-drop.y) > 82) return;
    if (accept === true) {
      const old = player.weapon;
      player.weapon = {...drop.weapon};
      drops.delete(id);
      if (old) dropWeapon(old, player.x+21, player.y+27);
    }
  });
  socket.on('disconnect', () => {
    players.delete(socket.id);
    if (players.size < MIN_PLAYERS) {
      matchStarted = false;
      clearTimeout(startTimer); startTimer = null;
      clearTimeout(winnerTimer); winnerTimer = null;
    } else {
      finishIfNeeded();
      scheduleMatchStart();
    }
  });
});

function shoot(player) {
  if (!matchStarted || !player.alive) return;
  const now = Date.now();
  if (now-player.lastShot < player.weapon.fireRate) return;
  player.lastShot = now;
  const w = player.weapon;
  for (let i=0; i<(w.pellets||1); i++) {
    const angle = player.angle + (Math.random()-.5)*w.spread*2;
    bullets.push({ x:player.x+21+Math.cos(angle)*28, y:player.y+27+Math.sin(angle)*20, vx:Math.cos(angle)*w.speed, vy:Math.sin(angle)*w.speed, damage:w.damage, owner:player.id, radius:w.size, kind:w.kind, life:1800 });
  }
}

let last = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = Math.min(.04, (now-last)/1000); last = now;
  if (matchStarted) {
    for (const p of players.values()) {
      if (!p.alive) continue;
      const dir = (p.input.right?1:0) - (p.input.left?1:0);
      p.vx = dir*270;
      p.x = Math.max(0, Math.min(WORLD.width-42, p.x+p.vx*dt));
      if (p.input.jump && p.grounded) { p.vy=-590; p.grounded=false; }
      p.vy = Math.min(900,p.vy+1500*dt);
      const oldBottom = p.y+54;
      p.y += p.vy*dt;
      p.grounded = false;
      if (p.vy >= 0) {
        for (const [x,y,w,h] of currentMap.platforms) {
          if (p.x+42>x && p.x<x+w && oldBottom<=y+8 && p.y+54>=y) { p.y=y-54; p.vy=0; p.grounded=true; }
        }
        if (p.y+54 >= WORLD.floor) { p.y=WORLD.floor-54; p.vy=0; p.grounded=true; }
      }
      if (p.y > WORLD.height+100) {
        p.health=0; p.alive=false; dropWeapon(p.weapon,p.x,p.y);
        io.emit('playerDied',{victimId:p.id,killerId:null});
        finishIfNeeded();
      }
    }
    for (let i=bullets.length-1; i>=0; i--) {
      const b=bullets[i]; b.x+=b.vx*dt; b.y+=b.vy*dt; b.life-=dt*1000;
      if (b.x<0||b.x>WORLD.width||b.y<0||b.y>WORLD.height||b.life<=0) { bullets.splice(i,1); continue; }
      const hitPlatform=currentMap.platforms.some(([x,y,w,h])=>b.x>=x&&b.x<=x+w&&b.y>=y-4&&b.y<=y+h);
      if (hitPlatform) { bullets.splice(i,1); continue; }
      for (const target of players.values()) {
        if (!target.alive||target.id===b.owner) continue;
        if (b.x>target.x-6&&b.x<target.x+48&&b.y>target.y-6&&b.y<target.y+60) {
          bullets.splice(i,1); target.health-=b.damage;
          if (target.health<=0) {
            target.health=0; target.alive=false;
            const killer=players.get(b.owner); if(killer)killer.kills++;
            dropWeapon(target.weapon,target.x+21,target.y+27);
            io.emit('playerDied',{victimId:target.id,killerId:b.owner}); finishIfNeeded();
          }
          break;
        }
      }
    }
  }
  io.emit('state',{players:[...players.values()].map(p=>({id:p.id,name:p.name,x:p.x,y:p.y,alive:p.alive,health:p.health,weapon:p.weapon,angle:p.angle,kills:p.kills,grounded:p.grounded})),drops:[...drops.values()],bullets,map:publicMap(),matchStarted,waitingFor:Math.max(0,MIN_PLAYERS-players.size)});
},TICK);

server.listen(PORT,()=>console.log(`Neon Arena listo en el puerto ${PORT}`));
