// Headless bot-behaviour probe. Usage (from project root):
//   node botprobe.mjs <warfare|milsim> [bots] [minutes] [map]
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const mode = process.argv[2] || 'warfare';
const BOTS = Number(process.argv[3]) || 40;
const MINUTES = Number(process.argv[4]) || 6;
const MAP = process.argv[5];
const load = (file) => import(pathToFileURL(path.resolve(file)).href);
const server = await load(`server/${mode}/index.js`);
const { SECTORS } = await load(`shared/${mode}/terrain.js`);
const init = server.initWarfare || server.initMilsim || server.initMil;

let now = 1000;
let id = 1;
const kills = [];
const room = { players: new Map(), code: 'SIM', botN: 0, skill: 'normal', score: [0, 0] };
init({
  now: () => now,
  nextId: () => id++,
  send: () => {},
  broadcast: (_room, message) => {
    if (message.t === 'kill' && message.k !== message.v) {
      const killer = room.players.get(message.k);
      const victim = room.players.get(message.v);
      if (killer && victim) {
        kills.push({
          d: Math.hypot(killer.pos[0] - victim.pos[0], killer.pos[2] - victim.pos[2]),
          cls: killer.cls,
          veh: !!killer.veh,
        });
      }
    }
  },
  roomInfo: () => ({}),
  log: () => {},
});
server.setupMilRoom(room, MAP ? { map: MAP } : {});
for (let index = 0; index < BOTS; index++) {
  server.milAddBot(room);
}
const mil = room.mil;
const TICK = 1000 / 30;
const SAMPLE = 500;
const watch = new Map();
const tally = {};
const episodes = [];
const add = (key, amount = 1) => (tally[key] = (tally[key] || 0) + amount);

function reasonOf(bot) {
  const state = bot.bot || {};
  if (bot.downed) {
    return 'downed';
  }
  if (bot.veh) {
    const vehicle = mil.vehicles.get(bot.veh);
    const speed = vehicle
      ? Math.max(Math.abs(vehicle.v || 0), Math.hypot(vehicle.vx || 0, vehicle.vz || 0))
      : 0;
    if (speed > 1) {
      return null;
    }
    const driving = vehicle?.botDrive;
    const flying = vehicle?.botFly;
    let phase = 'nodrive';
    if (flying) {
      phase = 'fly-' + flying.phase;
    } else if (driving) {
      phase = driving.holding
        ? 'holding'
        : driving.leaving
          ? 'leaving'
          : now < driving.departAt
            ? 'predepart'
            : 'drive';
    }
    return `veh:${vehicle?.type}:${bot.seat === 0 ? 'driver' : 'passenger'}:${phase}`;
  }
  if (state.brain?.target) {
    return 'fighting';
  }
  if (bot.reviving) {
    return 'reviving';
  }
  if (bot.reloading) {
    return 'reloading';
  }
  if (state.dugIn) {
    return (state.brain?.takingFireUntil ?? 0) > now ? 'cover-under-fire' : 'cover-idle';
  }
  if (state.targetVehicle) {
    return 'waiting-vehicle';
  }
  if (mil.prepUntil && now < mil.prepUntil) {
    return 'prep';
  }
  if (!state.hasPath) {
    return 'no-path';
  }
  return 'has-path-not-moving';
}

const end = now + MINUTES * 60000;
let nextSample = now + SAMPLE;
while (now < end) {
  now += TICK;
  server.milTick(room, now);
  if (now < nextSample) {
    continue;
  }
  nextSample += SAMPLE;
  for (const bot of room.players.values()) {
    if (!bot.alive) {
      watch.delete(bot.id);
      continue;
    }
    const entry = watch.get(bot.id) || { x: bot.pos[0], z: bot.pos[2], idle: 0, reason: null };
    const moved = Math.hypot(bot.pos[0] - entry.x, bot.pos[2] - entry.z);
    entry.x = bot.pos[0];
    entry.z = bot.pos[2];
    add('samples');
    const reason = moved < 0.4 ? reasonOf(bot) : null;
    if (reason) {
      add('idle:' + reason);
      if (entry.reason === reason) {
        entry.idle += SAMPLE;
      } else {
        entry.idle = SAMPLE;
        entry.reason = reason;
      }
    } else {
      if (entry.idle >= 6000) {
        episodes.push({ reason: entry.reason, s: entry.idle / 1000 });
      }
      entry.idle = 0;
      entry.reason = null;
      if (!bot.veh || moved >= 0.4) {
        add('moving');
      }
    }
    watch.set(bot.id, entry);
  }
}
for (const entry of watch.values()) {
  if (entry.idle >= 6000) {
    episodes.push({ reason: entry.reason, s: entry.idle / 1000 });
  }
}
const percent = (value) => ((100 * value) / tally.samples).toFixed(1) + '%';
console.log(`== ${mode} ${BOTS} bots ${MINUTES} min, sectors=${SECTORS.length}`);
console.log(
  'flags',
  mil.sectors.map((sector) => (sector.owner < 0 ? '-' : sector.owner)).join(''),
  'tickets',
  mil.tickets?.map(Math.round),
);
for (const key of Object.keys(tally).sort((left, right) => tally[right] - tally[left])) {
  if (key !== 'samples') {
    console.log(key.padEnd(28), percent(tally[key]));
  }
}
const byReason = {};
for (const episode of episodes) {
  const slot = (byReason[episode.reason] ||= { n: 0, total: 0, max: 0 });
  slot.n++;
  slot.total += episode.s;
  slot.max = Math.max(slot.max, episode.s);
}
console.log('long idle episodes (>=6s):');
for (const [reason, slot] of Object.entries(byReason)) {
  console.log(
    ' ',
    reason.padEnd(26),
    `n=${slot.n} avg=${(slot.total / slot.n).toFixed(1)}s max=${slot.max}s`,
  );
}
const foot = kills
  .filter((kill) => !kill.veh)
  .map((kill) => kill.d)
  .sort((left, right) => left - right);
const quantile = (list, fraction) =>
  list.length ? Math.round(list[Math.floor((list.length - 1) * fraction)]) : '-';
console.log(
  `kills on foot=${foot.length} (veh=${kills.length - foot.length}) dist p25=${quantile(foot, 0.25)} p50=${quantile(foot, 0.5)} p75=${quantile(foot, 0.75)} p90=${quantile(foot, 0.9)} max=${quantile(foot, 1)}`,
);
const over = (limit) => foot.filter((distance) => distance > limit).length;
console.log(`  >100m: ${over(100)}  >150m: ${over(150)}  >200m: ${over(200)}  >300m: ${over(300)}`);
const byClass = {};
for (const kill of kills.filter((entry) => !entry.veh)) {
  (byClass[kill.cls] ||= []).push(kill.d);
}
for (const [cls, list] of Object.entries(byClass)) {
  list.sort((left, right) => left - right);
  console.log(
    `  ${cls.padEnd(9)} n=${list.length} p50=${quantile(list, 0.5)} p90=${quantile(list, 0.9)}`,
  );
}
process.exit(0);
