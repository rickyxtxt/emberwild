// EMBERWILD's rules and state, with no drawing and no browser in it: a seeded island of grass,
// sand and water dotted with pines, rocks and berry bushes; the survivor who walks it; the ember
// wolves that hunt at night; and the clock that turns day to dusk to dark. step() advances one
// fixed step from an input record and returns what happened as bit flags, so the shell can play
// sounds and announce changes without the world knowing about screens.
import { BEAST, BUILD, DAY_LENGTH, GATHER, NEEDS, PHASE, PLAYER, WORLD } from './config.js';
import { createRandom, hash2 } from './random.js';

export const TILE_WATER = 0;
export const TILE_SAND = 1;
export const TILE_GRASS = 2;

export const NODE_TREE = 'tree';
export const NODE_ROCK = 'rock';
export const NODE_BUSH = 'bush';

export const EVENT_CHOP = 1;
export const EVENT_CRACK = 2;
export const EVENT_PICKUP = 4;
export const EVENT_HURT = 8;
export const EVENT_BITE = 16;
export const EVENT_BUILD = 32;
export const EVENT_EAT = 64;
export const EVENT_COOK = 128;
export const EVENT_BEAST_DOWN = 256;
export const EVENT_OVER = 512;
export const EVENT_DAWN = 1024;
export const EVENT_DUSK = 2048;
export const EVENT_DENIED = 4096;
export const EVENT_SWING = 8192;

const TAU = Math.PI * 2;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(value, lo, hi) {
  return Math.min(hi, Math.max(lo, value));
}

/** The empty input: stand still, do nothing. Scenes and the title screen start from this. */
export function idleInput() {
  return { moveX: 0, moveY: 0, aimX: 1, aimY: 0, act: false, eat: false, cook: false, buildFire: false, buildWall: false };
}

export function createWorld(seed) {
  const random = createRandom(seed);
  const cols = WORLD.width / WORLD.tile;
  const rows = WORLD.height / WORLD.tile;
  const tiles = new Uint8Array(cols * rows);
  const nodes = [];
  const flowers = [];
  const tufts = [];
  const structures = [];
  const beasts = [];

  const player = {
    x: WORLD.width / 2,
    y: WORLD.height / 2,
    radius: PLAYER.radius,
    face: 0,
    health: PLAYER.maxHealth,
    hunger: PLAYER.startHunger,
    wood: 0,
    stone: 0,
    berries: 0,
    meals: 0,
    swingTimer: 0,
    swingCooldown: 0,
    hurtTimer: 0,
    moving: false,
  };

  const state = {
    seed,
    tiles,
    cols,
    rows,
    nodes,
    flowers,
    tufts,
    structures,
    beasts,
    player,
    time: 0.04,
    day: 1,
    daysSurvived: 0,
    elapsed: 0,
    over: false,
    toast: '',
    toastUntil: -1,
    wasNight: false,
  };

  function tileAt(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) return TILE_WATER;
    return tiles[ty * cols + tx];
  }

  function tileAtPoint(x, y) {
    return tileAt(Math.floor(x / WORLD.tile), Math.floor(y / WORLD.tile));
  }

  function isWater(x, y) {
    return tileAtPoint(x, y) === TILE_WATER;
  }

  // ---- island generation: an ellipse of land with a noisy rim, sand at the waterline ----
  function generate() {
    const cx = cols / 2;
    const cy = rows / 2;
    const bumps = [];
    for (let i = 0; i < 7; i += 1) bumps.push({ angle: (i / 7) * TAU, amp: 0.75 + random() * 0.5, speed: 2 + Math.floor(random() * 3) });
    for (let ty = 0; ty < rows; ty += 1) {
      for (let tx = 0; tx < cols; tx += 1) {
        const nx = (tx - cx) / (cols * 0.44);
        const ny = (ty - cy) / (rows * 0.44);
        const base = Math.sqrt(nx * nx + ny * ny);
        const angle = Math.atan2(ny, nx);
        let rim = 0;
        for (const bump of bumps) rim += Math.sin(angle * bump.speed + bump.amp * 6.28) * 0.045 * bump.amp;
        const d = base + rim + (hash2(tx, ty) - 0.5) * 0.03;
        tiles[ty * cols + tx] = d > 1 ? TILE_WATER : d > 0.9 ? TILE_SAND : TILE_GRASS;
      }
    }
    // The spawn clearing: grass underfoot at the island's heart.
    const scx = Math.floor(cx);
    const scy = Math.floor(cy);
    for (let ty = scy - 2; ty <= scy + 2; ty += 1) {
      for (let tx = scx - 2; tx <= scx + 2; tx += 1) {
        if (tileAt(tx, ty) !== TILE_WATER) tiles[ty * cols + tx] = TILE_GRASS;
      }
    }

    function scatter(count, kind) {
      let placed = 0;
      let guard = 0;
      while (placed < count && guard < count * 60) {
        guard += 1;
        const x = 60 + random() * (WORLD.width - 120);
        const y = 60 + random() * (WORLD.height - 120);
        if (tileAtPoint(x, y) !== TILE_GRASS) continue;
        if (distance(x, y, player.x, player.y) < 120) continue;
        let crowded = false;
        for (const node of nodes) {
          if (distance(x, y, node.x, node.y) < 56) { crowded = true; break; }
        }
        if (crowded) continue;
        const hp = kind === NODE_TREE ? GATHER.treeHits : kind === NODE_ROCK ? GATHER.rockHits : 1;
        nodes.push({ kind, x, y, hp, maxHp: hp, gone: false, fruited: kind === NODE_BUSH, regrow: 0, sway: random() * TAU, scale: 0.85 + random() * 0.35 });
        placed += 1;
      }
    }
    scatter(96, NODE_TREE);
    scatter(38, NODE_ROCK);
    scatter(42, NODE_BUSH);

    for (let i = 0; i < 150; i += 1) {
      const x = 40 + random() * (WORLD.width - 80);
      const y = 40 + random() * (WORLD.height - 80);
      if (tileAtPoint(x, y) !== TILE_GRASS) continue;
      flowers.push({ x, y, hue: Math.floor(random() * 3), phase: random() * TAU });
    }
    for (let i = 0; i < 260; i += 1) {
      const x = 30 + random() * (WORLD.width - 60);
      const y = 30 + random() * (WORLD.height - 60);
      if (tileAtPoint(x, y) !== TILE_GRASS) continue;
      tufts.push({ x, y, phase: random() * TAU });
    }
  }

  function say(text, seconds = 2.6) {
    state.toast = text;
    state.toastUntil = state.elapsed + seconds;
  }

  function isNight() {
    return state.time >= PHASE.nightStart && state.time < PHASE.dawnStart;
  }

  function nearestFire(x, y, range) {
    let best = null;
    let bestDistance = range;
    for (const s of structures) {
      if (s.kind !== 'fire') continue;
      const d = distance(x, y, s.x, s.y);
      if (d < bestDistance) { bestDistance = d; best = s; }
    }
    return best;
  }

  /** Solid things a body may not overlap: whole nodes, structures. Water is checked by tile. */
  function blocked(x, y, radius, ignore) {
    if (isWater(x, y)) return true;
    for (const node of nodes) {
      if (node.gone || node === ignore) continue;
      const r = node.kind === NODE_TREE ? 13 : node.kind === NODE_ROCK ? 19 : 15;
      if (distance(x, y, node.x, node.y) < r + radius * 0.7) return true;
    }
    for (const s of structures) {
      if (s === ignore) continue;
      const r = s.kind === 'fire' ? BUILD.fireRadius : BUILD.wallRadius;
      if (distance(x, y, s.x, s.y) < r + radius * 0.7) return true;
    }
    return false;
  }

  function moveBody(body, dx, dy, radius) {
    const nx = clamp(body.x + dx, radius, WORLD.width - radius);
    if (!blocked(nx, body.y, radius, body.ref ?? null)) body.x = nx;
    const ny = clamp(body.y + dy, radius, WORLD.height - radius);
    if (!blocked(body.x, ny, radius, body.ref ?? null)) body.y = ny;
  }

  function spawnBeast(x, y) {
    const beast = {
      x, y,
      radius: BEAST.radius,
      hp: BEAST.maxHealth,
      maxHp: BEAST.maxHealth,
      face: random() * TAU,
      wander: random() * TAU,
      wanderTimer: 1 + random() * 2,
      biteTimer: 0,
      hurtTimer: 0,
      ref: null,
    };
    beast.ref = beast;
    beasts.push(beast);
    return beast;
  }

  function spawnBeastAtEdge() {
    for (let tries = 0; tries < 24; tries += 1) {
      const x = 80 + random() * (WORLD.width - 160);
      const y = 80 + random() * (WORLD.height - 160);
      if (tileAtPoint(x, y) === TILE_WATER) continue;
      if (distance(x, y, player.x, player.y) < 560) continue;
      return spawnBeast(x, y);
    }
    return null;
  }

  function swingHits(events) {
    const reach = PLAYER.reach;
    const arc = 1.25;
    const px = player.x + Math.cos(player.face) * 30;
    const py = player.y + Math.sin(player.face) * 30;
    let struck = false;

    for (const node of nodes) {
      if (node.gone) continue;
      if (distance(px, py, node.x, node.y) > reach) continue;
      const angle = Math.atan2(node.y - player.y, node.x - player.x);
      if (Math.abs(angDiff(angle, player.face)) > arc) continue;
      struck = true;
      node.hp -= 1;
      events |= EVENT_CHOP;
      if (node.kind === NODE_TREE) {
        player.wood += GATHER.treeWoodPerHit;
        events |= EVENT_PICKUP;
        say(`+${GATHER.treeWoodPerHit} Wood`);
        if (node.hp <= 0) { node.gone = true; node.regrow = GATHER.treeRegrow; events |= EVENT_CRACK; say('Timber! The pine falls'); }
      } else if (node.kind === NODE_ROCK) {
        player.stone += GATHER.rockStonePerHit;
        events |= EVENT_PICKUP;
        say(`+${GATHER.rockStonePerHit} Stone`);
        if (node.hp <= 0) { node.gone = true; node.regrow = 0; events |= EVENT_CRACK; say('The rock splits apart'); }
      } else if (node.kind === NODE_BUSH && node.fruited) {
        player.berries += GATHER.bushBerries;
        node.fruited = false;
        node.regrow = GATHER.bushRegrow;
        events |= EVENT_PICKUP;
        say(`+${GATHER.bushBerries} Berries`);
      }
    }

    for (const beast of beasts) {
      if (distance(px, py, beast.x, beast.y) > reach + beast.radius) continue;
      const angle = Math.atan2(beast.y - player.y, beast.x - player.x);
      if (Math.abs(angDiff(angle, player.face)) > arc) continue;
      struck = true;
      beast.hp -= PLAYER.swingDamage;
      beast.hurtTimer = 0.25;
      events |= EVENT_BITE;
      const push = 26;
      const bx = beast.x + Math.cos(angle) * push;
      const by = beast.y + Math.sin(angle) * push;
      if (!blocked(bx, by, beast.radius, beast)) { beast.x = bx; beast.y = by; }
      if (beast.hp <= 0) {
        beast.dead = true;
        player.meals += 1;
        events |= EVENT_BEAST_DOWN | EVENT_PICKUP;
        say('The ember wolf falls — meat claimed');
      }
    }

    for (const s of structures) {
      // Swinging at your own walls does nothing; only beasts tear them down.
      void s;
    }
    if (!struck) events |= EVENT_SWING;
    return events;
  }

  function angDiff(a, b) {
    let d = (a - b) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return d;
  }

  function tryBuild(kind, events) {
    const woodCost = kind === 'fire' ? BUILD.fireWood : BUILD.wallWood;
    const stoneCost = kind === 'fire' ? BUILD.fireStone : 0;
    if (player.wood < woodCost || player.stone < stoneCost) {
      say(kind === 'fire' ? `Campfire needs ${BUILD.fireWood} wood and ${BUILD.fireStone} stone` : `Wall needs ${BUILD.wallWood} wood`);
      return events | EVENT_DENIED;
    }
    const x = player.x + Math.cos(player.face) * BUILD.placeDistance;
    const y = player.y + Math.sin(player.face) * BUILD.placeDistance;
    if (isWater(x, y) || blocked(x, y, 4, null)) {
      say('No room to build there');
      return events | EVENT_DENIED;
    }
    player.wood -= woodCost;
    player.stone -= stoneCost;
    structures.push({ kind, x, y, hp: kind === 'wall' ? BUILD.wallHealth : 9999, maxHp: kind === 'wall' ? BUILD.wallHealth : 9999, seed: random() * TAU });
    say(kind === 'fire' ? 'Campfire built — its light holds the dark back' : 'Wall raised');
    return events | EVENT_BUILD;
  }

  function stepBeasts(dt, events) {
    const night = isNight();
    const wanted = night ? BEAST.nightCount + Math.min(3, state.day - 1) : BEAST.dayCount;
    if (beasts.length < Math.min(wanted, BEAST.maxCount) && random() < dt * 0.7) spawnBeastAtEdge();

    const fire = nearestFire(player.x, player.y, BUILD.fireWard + 60);
    const playerWarded = fire !== null && distance(player.x, player.y, fire.x, fire.y) < BUILD.fireWard;

    for (const beast of beasts) {
      if (beast.dead) continue;
      if (beast.hurtTimer > 0) beast.hurtTimer -= dt;
      if (beast.biteTimer > 0) beast.biteTimer -= dt;
      const toPlayer = distance(beast.x, beast.y, player.x, player.y);
      const sight = night ? BEAST.sightNight : BEAST.sightDay;
      const speed = night ? BEAST.speedNight : BEAST.speedDay;
      let mx = 0;
      let my = 0;

      if (toPlayer < sight && !state.over) {
        const angle = Math.atan2(player.y - beast.y, player.x - beast.x);
        beast.face = angle;
        // The fire's ward: a beast circles the light rather than crossing it, unless the
        // survivor steps out of the glow.
        const beastNearFire = fire !== null && distance(beast.x, beast.y, fire.x, fire.y) < BUILD.fireWard;
        if (playerWarded && beastNearFire && toPlayer > BEAST.biteRange) {
          const orbit = angle + Math.PI / 2;
          mx = Math.cos(orbit) * speed * 0.5;
          my = Math.sin(orbit) * speed * 0.5;
        } else if (toPlayer > BEAST.biteRange * 0.8) {
          mx = Math.cos(angle) * speed;
          my = Math.sin(angle) * speed;
        }
        if (toPlayer <= BEAST.biteRange && beast.biteTimer <= 0 && player.hurtTimer <= 0) {
          // A wall between beast and survivor takes the bite instead.
          let wallHit = null;
          for (const s of structures) {
            if (s.kind !== 'wall') continue;
            if (distance(beast.x, beast.y, s.x, s.y) < BUILD.wallRadius + beast.radius + 6 && distance(player.x, player.y, s.x, s.y) < 90) wallHit = s;
          }
          if (wallHit) {
            wallHit.hp -= BEAST.damage;
            beast.biteTimer = BEAST.biteCooldown;
            events |= EVENT_CHOP;
            if (wallHit.hp <= 0) {
              wallHit.dead = true;
              say('A wall splinters under the fangs');
              events |= EVENT_CRACK;
            }
          } else {
            player.health -= BEAST.biteDamage;
            player.hurtTimer = PLAYER.invulnerable;
            beast.biteTimer = BEAST.biteCooldown;
            events |= EVENT_HURT;
            say('Fangs! The ember wolf bites');
          }
        }
      } else {
        beast.wanderTimer -= dt;
        if (beast.wanderTimer <= 0) {
          beast.wander = random() * TAU;
          beast.wanderTimer = 1.5 + random() * 2.5;
        }
        beast.face = beast.wander;
        mx = Math.cos(beast.wander) * speed * 0.32;
        my = Math.sin(beast.wander) * speed * 0.32;
      }
      moveBody(beast, mx * dt, my * dt, beast.radius);
    }
    for (let i = beasts.length - 1; i >= 0; i -= 1) if (beasts[i].dead) beasts.splice(i, 1);
    for (let i = structures.length - 1; i >= 0; i -= 1) if (structures[i].dead) structures.splice(i, 1);
    return events;
  }

  /**
   * One fixed step. `input` carries steering (-1..1), an aim direction, and the one-shot
   * intentions (act/eat/cook/build) for this step only.
   */
  function step(dt, input) {
    let events = 0;
    if (state.over) return events;
    state.elapsed += dt;

    // The clock: dawn of a new day is the score that matters.
    const before = state.time;
    state.time += dt / DAY_LENGTH;
    if (state.time >= 1) {
      state.time -= 1;
      state.day += 1;
      state.daysSurvived += 1;
      events |= EVENT_DAWN;
      say(`Day ${state.day} — you are still alive`);
    }
    if (before < PHASE.duskStart && state.time >= PHASE.duskStart) {
      events |= EVENT_DUSK;
      say('Dusk. The embers begin to stir…');
    }
    const night = isNight();
    if (night && !state.wasNight) say('Night falls. Stay near the fire');
    state.wasNight = night;

    // Steering and aim.
    const aimAngle = Math.atan2(input.aimY, input.aimX);
    if (input.aimX !== 0 || input.aimY !== 0) player.face = aimAngle;
    const mag = Math.hypot(input.moveX, input.moveY);
    player.moving = mag > 0.01;
    if (player.moving) {
      const scale = PLAYER.speed * dt / Math.max(1, mag);
      moveBody(player, input.moveX * scale, input.moveY * scale, player.radius);
      if (!input.act) player.face = Math.atan2(input.moveY, input.moveX);
    }

    // Timers.
    if (player.swingTimer > 0) player.swingTimer -= dt;
    if (player.swingCooldown > 0) player.swingCooldown -= dt;
    if (player.hurtTimer > 0) player.hurtTimer -= dt;

    // The swing: gather, fight, harvest — one tool, aimed by the mouse.
    if (input.act && player.swingCooldown <= 0) {
      player.swingCooldown = PLAYER.swingCooldown;
      player.swingTimer = PLAYER.swingTime;
      events = swingHits(events);
      if (!(events & (EVENT_CHOP | EVENT_BITE))) events |= EVENT_SWING;
    }

    // Eating and cooking.
    if (input.eat) {
      if (player.meals > 0) {
        player.meals -= 1;
        player.hunger = clamp(player.hunger + NEEDS.mealRestore, 0, PLAYER.maxHunger);
        events |= EVENT_EAT;
        say('A hot meal. Strength returns');
      } else if (player.berries > 0) {
        player.berries -= 1;
        player.hunger = clamp(player.hunger + NEEDS.berryRestore, 0, PLAYER.maxHunger);
        events |= EVENT_EAT;
        say('Berries, tart and quick');
      } else {
        say('Nothing to eat — gather berries or hunt');
        events |= EVENT_DENIED;
      }
    }
    if (input.cook) {
      const fire = nearestFire(player.x, player.y, 110);
      if (fire && player.berries > 0) {
        player.berries -= 1;
        player.meals += 1;
        events |= EVENT_COOK;
        say('Berries roasted over the embers');
      } else if (!fire) {
        say('Cooking needs a campfire, close by');
        events |= EVENT_DENIED;
      } else {
        say('No berries to cook');
        events |= EVENT_DENIED;
      }
    }

    // Building.
    if (input.buildFire) events = tryBuild('fire', events);
    if (input.buildWall) events = tryBuild('wall', events);

    // Hunger, starving, and the small mercy of rest by a fire.
    player.hunger = clamp(player.hunger - NEEDS.hungerDrain * dt, 0, PLAYER.maxHunger);
    if (player.hunger <= 0) {
      player.health -= NEEDS.starveDamage * dt;
    } else if (player.hunger > 65 && nearestFire(player.x, player.y, 120)) {
      player.health = clamp(player.health + NEEDS.restHeal * dt, 0, PLAYER.maxHealth);
    }

    // Regrowth: stumps rise again, bushes fruit again; split rock stays split.
    for (const node of nodes) {
      if (node.gone && node.kind === NODE_TREE) {
        node.regrow -= dt;
        if (node.regrow <= 0) { node.gone = false; node.hp = node.maxHp; }
      } else if (node.kind === NODE_BUSH && !node.fruited) {
        node.regrow -= dt;
        if (node.regrow <= 0) node.fruited = true;
      }
    }

    events = stepBeasts(dt, events);

    if (player.health <= 0) {
      player.health = 0;
      state.over = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  generate();

  return {
    state,
    step,
    isNight,
    tileAtPoint,
    // Staging helpers for the screenshot scenes: they place the world, never play it.
    staging: {
      setTime(t) { state.time = t; },
      setHealth(v) { player.health = v; },
      setHunger(v) { player.hunger = v; },
      placePlayer(x, y) { player.x = x; player.y = y; },
      face(angle) { player.face = angle; },
      spawnBeastAt(x, y) { return spawnBeast(x, y); },
    },
  };
}
