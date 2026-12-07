const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { transports: ['websocket', 'polling'] });

app.use(express.static('public'));

const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = 4;
const WORLD = { width: 1280, height: 720 };

const WEAPONS = [
  { id: 'pistola', name: 'Pistola', damage: 14, fireRate: 260, speed: 720, size: 5, spread: 0.02 },
  { id: 'escopeta', name: 'Escopeta', damage: 9, fireRate: 800, speed: 620, size: 4, spread: 0.18, pellets: 5 },
  { id: 'rifle', name: 'Rifle', damage: 8, fireRate: 110, speed: 820, size: 4, spread: 0.04 },
  { id: 'sniper', name: 'Francotirador', damage: 55, fireRate: 1300, speed: 1100, size: 6, spread: 0 }
];

const players = new Map();
const drops = new Map();
const bullets = [];

function randomSpawn() {
  return { x: 80 + Math.random() * (WORLD.width - 160), y: 80 + Math.random() * (WORLD.height - 160) };
}

function randomWeapon() {
  return { ...WEAPONS[Math.floor(Math.random() * WEAPONS.length)] };
}

function resetMatch() {
  drops.clear();
  bullets.length = 0;
  for (const player of players.values()) {
    Object.assign(player, randomSpawn(), {
      alive: true,
      health: 100,
      weapon: randomWeapon(),
      lastShot: 0,
      angle: 0,
      kills: 0,
      killsAtStart: 0
    });
  }
  io.emit('matchStarted');
}

function dropWeapon(weapon, x, y) {
  const id = `drop-${Date.now()}-${Math.random()}`;
  drops.set(id, { id, weapon: { ...weapon }, x, y });
}

function connectedCount() {
  return [...players.values()].filter(p => p.connected).length;
}

io.on('connection', socket => {
  if (players.size >= MAX_PLAYERS) {
    socket.emit('serverFull');
    socket.disconnect(true);
    return;
  }

  const player = {
    id: socket.id,
    name: `Jugador ${players.size + 1}`,
    connected: true,
    alive: true,
    health: 100,
    weapon: randomWeapon(),
    lastShot: 0,
    angle: 0,
    kills: 0,
    ...randomSpawn()
  };
  players.set(socket.id, player);

  socket.emit('init', { id: socket.id, world: WORLD, weapons: WEAPONS });

  if (players.size === MAX_PLAYERS) setTimeout(resetMatch, 1000);

  socket.on('name', name => {
    if (typeof name === 'string' && name.trim()) player.name = name.trim().slice(0, 16);
  });

  socket.on('move', state => {
    if (!player.alive) return;
    if (typeof state.x === 'number' && typeof state.y === 'number') {
      player.x = Math.max(20, Math.min(WORLD.width - 20, state.x));
      player.y = Math.max(20, Math.min(WORLD.height - 20, state.y));
    }
    if (typeof state.angle === 'number') player.angle = state.angle;
  });

  socket.on('shoot', angle => {
    if (!player.alive || typeof angle !== 'number') return;
    const now = Date.now();
    if (now - player.lastShot < player.weapon.fireRate) return;
    player.lastShot = now;

    const pellets = player.weapon.pellets || 1;
    for (let i = 0; i < pellets; i++) {
      const spread = (Math.random() - 0.5) * player.weapon.spread * 2;
      const a = angle + spread;
      bullets.push({
        x: player.x,
        y: player.y,
        vx: Math.cos(a) * player.weapon.speed,
        vy: Math.sin(a) * player.weapon.speed,
        damage: player.weapon.damage,
        owner: player.id,
        radius: player.weapon.size,
        life: 1500
      });
    }
  });

  socket.on('pickup', dropId => {
    if (!player.alive) return;
    const drop = drops.get(dropId);
    if (!drop) return;
    const distance = Math.hypot(player.x - drop.x, player.y - drop.y);
    if (distance > 75) return;

    // Reemplaza el arma actual. Se puede cambiar por añadir elegir/descartar aquí.
    player.weapon = { ...drop.weapon };
    drops.delete(dropId);
  });

  socket.on('disconnect', () => {
    player.connected = false;
    players.delete(socket.id);
  });
});

setInterval(() => {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const bullet = bullets[i];
    bullet.x += bullet.vx / 60;
    bullet.y += bullet.vy / 60;
    bullet.life -= 1000 / 60;

    if (bullet.x < 0 || bullet.x > WORLD.width || bullet.y < 0 || bullet.y > WORLD.height || bullet.life <= 0) {
      bullets.splice(i, 1);
      continue;
    }

    for (const target of players.values()) {
      if (!target.alive || target.id === bullet.owner) continue;
      if (Math.hypot(bullet.x - target.x, bullet.y - target.y) < 24 + bullet.radius) {
        bullets.splice(i, 1);
        target.health -= bullet.damage;

        if (target.health <= 0) {
          target.alive = false;
          target.health = 0;
          const killer = players.get(bullet.owner);
          if (killer) killer.kills++;
          dropWeapon(target.weapon, target.x, target.y);
          io.emit('playerDied', { victimId: target.id, killerId: bullet.owner });

          const alive = [...players.values()].filter(p => p.connected && p.alive);
          if (alive.length === 1 && connectedCount() >= 2) {
            io.emit('matchWon', { winnerId: alive[0].id, winnerName: alive[0].name });
            setTimeout(resetMatch, 5000);
          }
        }
        break;
      }
    }
  }

  io.emit('state', {
    players: [...players.values()].map(p => ({
      id: p.id, name: p.name, x: p.x, y: p.y, alive: p.alive,
      health: p.health, weapon: p.weapon, angle: p.angle, kills: p.kills
    })),
    drops: [...drops.values()],
    bullets
  });
}, 1000 / 20);

server.listen(PORT, () => {
  console.log(`Servidor jugando en http://localhost:${PORT}`);
});
