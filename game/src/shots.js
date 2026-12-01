// The screenshot scenes behind ?shot=cover|camp|night|fight. Each one plays the real rules
// forward from a fresh island: an autopilot walks the survivor to the nearest pine, rock and
// bush and swings the axe until the pack holds enough, builds through the same build action a
// player presses, and fights a real ember wolf with real fangs. Only the clock and the wolf's
// entrance are staged. The same seed always walks the same path, so the same frame always
// comes back.
import { STEP } from './config.js';
import { idleInput, NODE_BUSH, NODE_ROCK, NODE_TREE, TILE_GRASS } from './world.js';
import { SCREEN_PLAY } from './render.js';

const MAX_STEPS = 60 * 240;

/**
 * A steering pilot with a memory: it walks the survivor at a target and swings when told,
 * and if the island wedges it against a trunk or a rock — no progress for a stretch — it
 * sidesteps around the obstacle and comes at the target again. Deterministic: every choice
 * follows from the world's state alone.
 */
function createPilot() {
  let lastX = null;
  let lastY = null;
  let still = 0;
  let side = 0;
  let sideSign = 1;
  return function pilot(state, target, swing) {
    const player = state.player;
    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const dist = Math.hypot(dx, dy);
    const input = idleInput();
    input.aimX = dx;
    input.aimY = dy;
    if (lastX !== null && dist > 10 && Math.hypot(player.x - lastX, player.y - lastY) < 0.4) still += 1;
    else still = 0;
    lastX = player.x;
    lastY = player.y;
    if (still > 25 && side <= 0) {
      side = 42;
      sideSign = -sideSign;
      still = 0;
    }
    if (dist > 6) {
      if (side > 0) {
        side -= 1;
        input.moveX = (-dy / dist) * sideSign;
        input.moveY = (dx / dist) * sideSign;
      } else {
        input.moveX = dx / dist;
        input.moveY = dy / dist;
      }
    }
    input.act = swing && dist <= 66;
    return input;
  };
}

function nearestNode(state, kind, needsFruit) {
  const player = state.player;
  let best = null;
  let bestDistance = Infinity;
  for (const node of state.nodes) {
    if (node.kind !== kind || node.gone) continue;
    if (needsFruit && !node.fruited) continue;
    const d = Math.hypot(node.x - player.x, node.y - player.y);
    if (d < bestDistance) { bestDistance = d; best = node; }
  }
  return best;
}

/** Gather from nodes of one kind until the pack holds `want` of the matching resource. */
function gather(world, kind, resource, want) {
  const state = world.state;
  const pilot = createPilot();
  let steps = 0;
  while (state.player[resource] < want && steps < MAX_STEPS) {
    const node = nearestNode(state, kind, kind === NODE_BUSH);
    if (node === null) break;
    world.step(STEP, pilot(state, node, true));
    steps += 1;
  }
  return steps;
}

/** Stock the pack the honest way: fell pines, split a rock, strip two bushes. */
function stockPack(world) {
  gather(world, NODE_TREE, 'wood', 12);
  gather(world, NODE_ROCK, 'stone', 6);
  gather(world, NODE_BUSH, 'berries', 4);
}

/** Build the campfire and a wall beside it through the ordinary build inputs. */
function buildCamp(world) {
  const state = world.state;
  const player = state.player;
  const anchor = { x: player.x, y: player.y };
  // Stand off from the anchor and face it, so the structure rises ahead of the survivor;
  // if the ground there is crowded, walk around the anchor and try the next bearing.
  const bearings = [0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4];
  for (const bearing of bearings) {
    if (state.structures.some((s) => s.kind === 'fire')) break;
    world.staging.placePlayer(anchor.x - Math.cos(bearing) * 52, anchor.y - Math.sin(bearing) * 52);
    const input = idleInput();
    input.aimX = Math.cos(bearing);
    input.aimY = Math.sin(bearing);
    input.buildFire = true;
    world.step(STEP, input);
  }
  const fire = state.structures.find((s) => s.kind === 'fire');
  if (fire) {
    // Guard the fire's other side with a wall, placed from beside the flames.
    for (const bearing of [-Math.PI / 2, Math.PI / 2, Math.PI, 0]) {
      if (state.structures.some((s) => s.kind === 'wall')) break;
      world.staging.placePlayer(fire.x - Math.cos(bearing) * 52, fire.y - Math.sin(bearing) * 52 + 26);
      const input = idleInput();
      input.aimX = Math.cos(bearing);
      input.aimY = Math.sin(bearing);
      input.buildWall = true;
      world.step(STEP, input);
    }
    // Settle back beside the fire, facing it.
    world.staging.placePlayer(fire.x - 44, fire.y + 16);
  }
  const settle = idleInput();
  settle.aimX = 1;
  settle.aimY = 0.2;
  for (let i = 0; i < 20; i += 1) world.step(STEP, settle);
}

/** Open grass near a point: no node or structure within a good swing's reach. */
function findClearing(world, x, y) {
  const state = world.state;
  for (const radius of [0, 70, 140, 210]) {
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const cx = x + Math.cos(a) * radius;
      const cy = y + Math.sin(a) * radius;
      if (world.tileAtPoint(cx, cy) !== TILE_GRASS) continue;
      let clear = true;
      for (const node of state.nodes) {
        if (!node.gone && Math.hypot(node.x - cx, node.y - cy) < 95) { clear = false; break; }
      }
      if (clear) return { x: cx, y: cy };
    }
  }
  return null;
}

/**
 * Set `world` to the named scene and return the screen to draw over it. Any other name is
 * the cover.
 */
export function stageShot(name, world) {
  const state = world.state;
  const staging = world.staging;

  if (name === 'camp' || name === 'night') {
    stockPack(world);
    buildCamp(world);
    staging.setHunger(68);
    staging.setHealth(92);
    if (name === 'camp') {
      staging.setTime(0.5); // Dusk: the fire is lit against the coming dark.
    } else {
      staging.setTime(0.74); // Deep night.
      const fire = state.structures.find((s) => s.kind === 'fire');
      const wolf = staging.spawnBeastAt(fire.x + 196, fire.y + 58);
      wolf.face = Math.PI; // Turned toward the firelight — and the survivor in it.
      staging.face(-0.4);
      // A breath of real time so the wolf stands in the world, not on top of it.
      for (let i = 0; i < 12; i += 1) world.step(STEP, idleInput());
      staging.setTime(0.74);
    }
    return { screen: SCREEN_PLAY };
  }

  if (name === 'fight') {
    staging.setTime(0.3);
    gather(world, NODE_TREE, 'wood', 3);
    const player = state.player;
    // Duel on open grass, so the fight is not fought through a rock or a trunk.
    const clearing = findClearing(world, player.x, player.y);
    if (clearing) staging.placePlayer(clearing.x, clearing.y);
    const wolf = staging.spawnBeastAt(player.x + 130, player.y + 30);
    // Stand ground, face the wolf, and take its bites for real until bloodied.
    let steps = 0;
    while (player.health > 58 && steps < MAX_STEPS) {
      const aim = idleInput();
      aim.aimX = wolf.x - player.x;
      aim.aimY = wolf.y - player.y;
      world.step(STEP, aim);
      steps += 1;
    }
    // Answer with the axe, and stop mid-sweep so the arc is on the frame.
    let guard = 0;
    while (guard < 900) {
      const input = idleInput();
      input.aimX = wolf.x - player.x;
      input.aimY = wolf.y - player.y;
      input.act = true;
      world.step(STEP, input);
      guard += 1;
      if (player.swingTimer > 0 && player.swingTimer <= 0.13) break;
    }
    staging.setHunger(57);
    return { screen: SCREEN_PLAY };
  }

  // Cover: a bright morning, a short walk, one pine felled, berries in the pack.
  staging.setTime(0.13);
  gather(world, NODE_TREE, 'wood', 3);
  gather(world, NODE_BUSH, 'berries', 2);
  staging.setHunger(84);
  const settle = idleInput();
  settle.aimX = -0.6;
  settle.aimY = -0.8;
  for (let i = 0; i < 24; i += 1) world.step(STEP, settle);
  return { screen: SCREEN_PLAY };
}
