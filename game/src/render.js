// Drawing only: the world's state and the current screen in, pixels out. The island is painted
// tile by tile with soft shadows under everything that stands; at night a darkness sheet is
// laid over the world and the light of the survivor and each campfire is punched through it,
// so the fire's glow is a real hole in the dark. The HUD is drawn in the same palette and
// type as the world it sits on.
import { BUILD, FONT, FONT_UI, PALETTE, PHASE, VIEW, WORLD } from './config.js';
import { NODE_BUSH, NODE_ROCK, NODE_TREE, TILE_GRASS, TILE_SAND, TILE_WATER } from './world.js';
import { hash2 } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;

function clamp(value, lo, hi) {
  return Math.min(hi, Math.max(lo, value));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** How dark the world is at a time of day: clear day, a dusk ramp, deep night, a dawn ramp. */
export function darknessAt(time) {
  if (time < PHASE.duskStart) return 0;
  if (time < PHASE.nightStart) return lerp(0, 0.82, (time - PHASE.duskStart) / (PHASE.nightStart - PHASE.duskStart));
  if (time < PHASE.dawnStart) return 0.84;
  return lerp(0.84, 0, (time - PHASE.dawnStart) / (1 - PHASE.dawnStart));
}

function clockText(time) {
  const total = (6 + time * 24) % 24;
  const hours = Math.floor(total);
  const minutes = Math.floor((total - hours) * 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function phaseName(time) {
  if (time < PHASE.duskStart) return 'Daylight';
  if (time < PHASE.nightStart) return 'Dusk';
  if (time < PHASE.dawnStart) return 'Night';
  return 'Dawn';
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dark = document.createElement('canvas');
  dark.width = VIEW.width;
  dark.height = VIEW.height;
  const dctx = dark.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  // The canvas backing store is the fixed 1280x800 logical view (index.html sizes the element
  // with CSS, keeping the 8:5 shape), so the transform is a plain 1:1 mapping.
  function resize() {
    view.scale = canvas.width / VIEW.width;
    view.x = 0;
    view.y = 0;
  }
  resize();

  function font(size, family = FONT_UI, weight = '') {
    const key = `${weight}${size}${family}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${family}`.trim());
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align = 'left', family = FONT_UI, weight = '') {
    ctx.font = font(size, family, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function shadow(x, y, rx, ry) {
    ctx.fillStyle = 'rgba(20, 30, 16, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fill();
  }

  function camera(state) {
    return {
      x: clamp(state.player.x - VIEW.width / 2, 0, Math.max(0, WORLD.width - VIEW.width)),
      y: clamp(state.player.y - VIEW.height / 2, 0, Math.max(0, WORLD.height - VIEW.height)),
    };
  }

  // ---- the island ----

  function drawTiles(state, cam) {
    const tile = WORLD.tile;
    const tx0 = Math.max(0, Math.floor(cam.x / tile) - 1);
    const ty0 = Math.max(0, Math.floor(cam.y / tile) - 1);
    const tx1 = Math.min(state.cols - 1, Math.ceil((cam.x + VIEW.width) / tile) + 1);
    const ty1 = Math.min(state.rows - 1, Math.ceil((cam.y + VIEW.height) / tile) + 1);
    for (let ty = ty0; ty <= ty1; ty += 1) {
      for (let tx = tx0; tx <= tx1; tx += 1) {
        const kind = state.tiles[ty * state.cols + tx];
        const x = tx * tile;
        const y = ty * tile;
        if (kind === TILE_WATER) {
          const nearLand = state.tiles[ty * state.cols + Math.min(state.cols - 1, tx + 1)] !== TILE_WATER
            || state.tiles[ty * state.cols + Math.max(0, tx - 1)] !== TILE_WATER
            || state.tiles[Math.min(state.rows - 1, ty + 1) * state.cols + tx] !== TILE_WATER
            || state.tiles[Math.max(0, ty - 1) * state.cols + tx] !== TILE_WATER;
          ctx.fillStyle = nearLand ? PALETTE.waterShallow : PALETTE.waterDeep;
          ctx.fillRect(x, y, tile + 1, tile + 1);
          const h = hash2(tx, ty);
          if (h > 0.72) {
            const drift = Math.sin(state.elapsed * 0.7 + h * 20) * 4;
            ctx.strokeStyle = 'rgba(220, 245, 250, 0.20)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x + 8 + drift, y + 12 + h * 18);
            ctx.quadraticCurveTo(x + 20 + drift, y + 8 + h * 18, x + 32 + drift, y + 12 + h * 18);
            ctx.stroke();
          }
        } else if (kind === TILE_SAND) {
          ctx.fillStyle = hash2(tx, ty) > 0.5 ? PALETTE.sand : PALETTE.sandDark;
          ctx.fillRect(x, y, tile + 1, tile + 1);
        } else {
          const h = hash2(tx, ty);
          ctx.fillStyle = h > 0.66 ? PALETTE.grassLight : h > 0.3 ? PALETTE.grass : PALETTE.grassDark;
          ctx.fillRect(x, y, tile + 1, tile + 1);
          if (h > 0.86) {
            ctx.fillStyle = 'rgba(46, 92, 40, 0.25)';
            ctx.beginPath();
            ctx.ellipse(x + 20, y + 22, 13, 8, h * 3, 0, TAU);
            ctx.fill();
          }
        }
      }
    }
  }

  function drawTuft(tuft, elapsed) {
    const sway = Math.sin(elapsed * 1.6 + tuft.phase) * 1.6;
    ctx.strokeStyle = 'rgba(43, 96, 38, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = -1; i <= 1; i += 1) {
      ctx.moveTo(tuft.x + i * 3, tuft.y);
      ctx.quadraticCurveTo(tuft.x + i * 3 + sway, tuft.y - 5, tuft.x + i * 4 + sway, tuft.y - 9);
    }
    ctx.stroke();
  }

  function drawFlower(flower, elapsed) {
    const bob = Math.sin(elapsed * 2 + flower.phase) * 0.8;
    const colours = ['#f2f0e6', '#f4c95d', '#e58bb1'];
    ctx.fillStyle = colours[flower.hue];
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * TAU + flower.phase;
      ctx.beginPath();
      ctx.ellipse(flower.x + Math.cos(a) * 2.6, flower.y - 4 + bob + Math.sin(a) * 2.6, 2.2, 2.2, 0, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#e8930c';
    ctx.beginPath();
    ctx.arc(flower.x, flower.y - 4 + bob, 1.7, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(43, 96, 38, 0.7)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(flower.x, flower.y + 2);
    ctx.lineTo(flower.x, flower.y - 3 + bob);
    ctx.stroke();
  }

  function drawTree(node, elapsed) {
    const s = node.scale;
    shadow(node.x, node.y + 4, 17 * s, 6 * s);
    if (node.gone) {
      // A stump with pale rings where the pine stood.
      ctx.fillStyle = '#7d5a38';
      ctx.beginPath();
      ctx.ellipse(node.x, node.y, 11 * s, 8 * s, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#c9a06b';
      ctx.beginPath();
      ctx.ellipse(node.x, node.y - 2, 9 * s, 6 * s, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(109, 74, 47, 0.8)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(node.x, node.y - 2, 5 * s, 3.4 * s, 0, 0, TAU);
      ctx.stroke();
      return;
    }
    const sway = Math.sin(elapsed * 0.9 + node.sway) * 1.4;
    ctx.fillStyle = PALETTE.trunk;
    ctx.fillRect(node.x - 3.4 * s, node.y - 14 * s, 6.8 * s, 15 * s);
    const tiers = [
      { w: 30, top: -34, colour: PALETTE.pineDark },
      { w: 24, top: -48, colour: PALETTE.pine },
      { w: 17, top: -61, colour: PALETTE.pineLight },
    ];
    for (const tier of tiers) {
      ctx.fillStyle = tier.colour;
      ctx.beginPath();
      ctx.moveTo(node.x - tier.w * s + sway, node.y + tier.top * s + 16 * s);
      ctx.lineTo(node.x + sway * 1.6, node.y + (tier.top - 13) * s + 16 * s);
      ctx.lineTo(node.x + tier.w * s + sway, node.y + tier.top * s + 16 * s);
      ctx.closePath();
      ctx.fill();
    }
    if (node.hp < node.maxHp) {
      ctx.strokeStyle = 'rgba(60, 38, 20, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(node.x - 2, node.y - 10);
      ctx.lineTo(node.x + 3, node.y - 3);
      ctx.stroke();
    }
  }

  function drawRock(node) {
    shadow(node.x, node.y + 6, 21 * node.scale, 7 * node.scale);
    if (node.gone) {
      ctx.fillStyle = PALETTE.rockDark;
      for (let i = 0; i < 4; i += 1) {
        const a = hash2(i, Math.floor(node.x)) * TAU;
        ctx.beginPath();
        ctx.arc(node.x + Math.cos(a) * 9, node.y + Math.sin(a) * 4, 3.4, 0, TAU);
        ctx.fill();
      }
      return;
    }
    const s = node.scale;
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath();
    ctx.moveTo(node.x - 20 * s, node.y + 7);
    ctx.lineTo(node.x - 13 * s, node.y - 10 * s);
    ctx.lineTo(node.x + 2 * s, node.y - 16 * s);
    ctx.lineTo(node.x + 16 * s, node.y - 7 * s);
    ctx.lineTo(node.x + 20 * s, node.y + 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.beginPath();
    ctx.moveTo(node.x - 13 * s, node.y - 10 * s);
    ctx.lineTo(node.x + 2 * s, node.y - 16 * s);
    ctx.lineTo(node.x + 5 * s, node.y - 2 * s);
    ctx.lineTo(node.x - 6 * s, node.y - 1 * s);
    ctx.closePath();
    ctx.fill();
    if (node.hp < node.maxHp) {
      ctx.strokeStyle = 'rgba(40, 42, 46, 0.7)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(node.x - 6 * s, node.y - 12 * s);
      ctx.lineTo(node.x + 1 * s, node.y - 4 * s);
      ctx.lineTo(node.x - 3 * s, node.y + 3 * s);
      ctx.stroke();
    }
  }

  function drawBush(node, elapsed) {
    shadow(node.x, node.y + 5, 17 * node.scale, 6 * node.scale);
    const s = node.scale;
    const puff = Math.sin(elapsed * 1.3 + node.sway) * 0.7;
    const blobs = [[-9, -4, 10], [8, -5, 11], [0, -11, 12], [-3, 0, 10]];
    for (const [bx, by, r] of blobs) {
      ctx.fillStyle = PALETTE.pine;
      ctx.beginPath();
      ctx.arc(node.x + bx * s + puff, node.y + by * s, r * s, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.pineLight;
    ctx.beginPath();
    ctx.arc(node.x - 2 * s + puff, node.y - 12 * s, 6.4 * s, 0, TAU);
    ctx.fill();
    if (node.fruited) {
      ctx.fillStyle = PALETTE.berry;
      const spots = [[-8, -8], [5, -13], [10, -3], [-2, -4], [-12, -1]];
      for (const [bx, by] of spots) {
        ctx.beginPath();
        ctx.arc(node.x + bx * s + puff, node.y + by * s, 2.7 * s, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawFire(structure, elapsed) {
    const { x, y } = structure;
    shadow(x, y + 7, 24, 8);
    ctx.fillStyle = PALETTE.rockDark;
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * TAU + structure.seed;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 17, y + Math.sin(a) * 8 + 3, 4.6, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.trunk;
    for (let i = 0; i < 3; i += 1) {
      const a = structure.seed + (i / 3) * TAU;
      ctx.save();
      ctx.translate(x, y + 2);
      ctx.rotate(a);
      ctx.fillRect(-11, -2.6, 22, 5.2);
      ctx.restore();
    }
    const flicker = 1 + Math.sin(elapsed * 11 + structure.seed * 9) * 0.1 + Math.sin(elapsed * 23 + structure.seed) * 0.05;
    const flame = (scale, colour) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(x - 9 * scale, y + 2);
      ctx.quadraticCurveTo(x - 8 * scale, y - 12 * scale * flicker, x, y - 21 * scale * flicker);
      ctx.quadraticCurveTo(x + 8 * scale, y - 12 * scale * flicker, x + 9 * scale, y + 2);
      ctx.quadraticCurveTo(x, y + 6 * scale, x - 9 * scale, y + 2);
      ctx.fill();
    };
    flame(1, PALETTE.fireEdge);
    flame(0.68, PALETTE.fireMid);
    flame(0.4, PALETTE.fireCore);
    // Rising embers, each on its own slow loop.
    ctx.fillStyle = PALETTE.ember;
    for (let i = 0; i < 5; i += 1) {
      const rise = (elapsed * 26 + i * 19 + structure.seed * 40) % 52;
      const wiggle = Math.sin(elapsed * 3 + i * 2.4) * 4;
      ctx.globalAlpha = 1 - rise / 52;
      ctx.beginPath();
      ctx.arc(x + wiggle + (i - 2) * 3, y - 8 - rise, 1.7, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawWall(structure) {
    const { x, y } = structure;
    shadow(x, y + 9, 26, 7);
    const shades = ['#7d5a38', '#8a653f', '#75532f', '#86613a', '#7d5a38'];
    for (let i = 0; i < 5; i += 1) {
      const lx = x - 20 + i * 10;
      ctx.fillStyle = shades[i];
      roundRect(lx, y - 24, 9, 46, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(201, 160, 107, 0.9)';
      ctx.beginPath();
      ctx.ellipse(lx + 4.5, y - 24, 4.4, 2.6, 0, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = '#5d4128';
    ctx.lineWidth = 3;
    for (const bandY of [-12, 8]) {
      ctx.beginPath();
      ctx.moveTo(x - 21, y + bandY);
      ctx.lineTo(x + 21, y + bandY);
      ctx.stroke();
    }
    if (structure.hp < structure.maxHp * 0.55) {
      ctx.strokeStyle = 'rgba(46, 30, 16, 0.8)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x - 8, y - 22);
      ctx.lineTo(x - 3, y - 6);
      ctx.lineTo(x - 9, y + 10);
      ctx.stroke();
    }
  }

  function drawBeast(beast, elapsed) {
    const { x, y } = beast;
    shadow(x, y + 10, 22, 7);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(beast.face);
    const stride = Math.sin(elapsed * 9 + x * 0.05) * 4;
    ctx.fillStyle = PALETTE.wolfDark;
    for (const [lx, ly, ph] of [[-11, -8, 0], [-11, 8, Math.PI], [10, -8, Math.PI], [10, 8, 0]]) {
      ctx.fillRect(lx + Math.sin(elapsed * 9 + ph) * 2.4, ly - 2, 8, 4.4);
    }
    void stride;
    // Tail, lashing.
    ctx.strokeStyle = PALETTE.wolfDark;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.quadraticCurveTo(-27, Math.sin(elapsed * 6 + y) * 5, -33, Math.sin(elapsed * 6 + y) * 7);
    ctx.stroke();
    // Body with ember cracks glowing through the fur.
    ctx.fillStyle = beast.hurtTimer > 0 ? '#6b4a3f' : PALETTE.wolf;
    ctx.beginPath();
    ctx.ellipse(0, 0, 21, 12.5, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = PALETTE.ember;
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.lineTo(-5, -1);
    ctx.lineTo(-9, 4);
    ctx.moveTo(2, -7);
    ctx.lineTo(6, -2);
    ctx.lineTo(3, 4);
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Head: ears, snout, and two ember eyes that give it away in the dark.
    ctx.fillStyle = beast.hurtTimer > 0 ? '#6b4a3f' : PALETTE.wolf;
    ctx.beginPath();
    ctx.ellipse(19, 0, 10.5, 8, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(13, -7);
    ctx.lineTo(16, -13);
    ctx.lineTo(19, -7);
    ctx.moveTo(13, 7);
    ctx.lineTo(16, 13);
    ctx.lineTo(19, 7);
    ctx.fill();
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath();
    ctx.ellipse(28, 0, 4.6, 3.6, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(21, -3.6, 1.9, 0, TAU);
    ctx.arc(21, 3.6, 1.9, 0, TAU);
    ctx.fill();
    ctx.restore();
    if (beast.hp < beast.maxHp) {
      ctx.fillStyle = 'rgba(10, 10, 10, 0.55)';
      ctx.fillRect(x - 16, y - 30, 32, 4.6);
      ctx.fillStyle = '#e5484d';
      ctx.fillRect(x - 16, y - 30, 32 * (beast.hp / beast.maxHp), 4.6);
    }
  }

  function drawPlayer(state) {
    const player = state.player;
    const { x, y } = player;
    shadow(x, y + 11, 15, 5.5);
    const bob = player.moving ? Math.sin(state.elapsed * 11) * 1.6 : Math.sin(state.elapsed * 2.2) * 0.7;
    ctx.save();
    ctx.translate(x, y + bob * 0.4);
    // Backpack.
    ctx.fillStyle = '#8a653f';
    roundRect(-8, -2, 13, 15, 4);
    ctx.fill();
    // Cloak body, tinted red for a heartbeat after a bite.
    ctx.fillStyle = player.hurtTimer > 0.35 ? '#a03a3a' : PALETTE.cloak;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.quadraticCurveTo(11, -6, 9, 8);
    ctx.quadraticCurveTo(4, 14, 0, 14);
    ctx.quadraticCurveTo(-5, 14, -9, 8);
    ctx.quadraticCurveTo(-11, -6, 0, -14);
    ctx.fill();
    ctx.fillStyle = PALETTE.cloakDark;
    ctx.beginPath();
    ctx.ellipse(0, 10, 8.4, 4.4, 0, 0, TAU);
    ctx.fill();
    // Head and hood.
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath();
    ctx.arc(0, -13, 7, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PALETTE.cloakDark;
    ctx.beginPath();
    ctx.arc(0, -14.5, 7.6, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(0, -19, 0, -14.5);
    ctx.fill();
    ctx.restore();

    // The swing: a bright arc sweeping through the aim direction, axe at its leading edge.
    if (player.swingTimer > 0) {
      const progress = 1 - player.swingTimer / 0.2;
      const sweep = lerp(-1.5, 0.9, progress);
      const angle = player.face + sweep;
      // The whole arc the axe will travel, faint; the part already swept, bright.
      ctx.fillStyle = 'rgba(255, 240, 200, 0.16)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, 64, player.face - 1.5, player.face + 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 244, 214, 0.38)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, 64, player.face - 1.5, angle);
      ctx.closePath();
      ctx.fill();
      const hx = x + Math.cos(angle) * 40;
      const hy = y + Math.sin(angle) * 40;
      ctx.strokeStyle = '#6d4a2f';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(angle) * 14, y + Math.sin(angle) * 14);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.fillStyle = '#c8ccd2';
      ctx.beginPath();
      ctx.arc(hx, hy, 6.4, angle, angle + Math.PI * 0.9);
      ctx.fill();
    }
  }

  // ---- light and dark ----

  function drawDarkness(state, cam) {
    const darkness = darknessAt(state.time);
    if (darkness <= 0.01) return;
    dctx.clearRect(0, 0, VIEW.width, VIEW.height);
    dctx.fillStyle = `rgba(9, 13, 38, ${darkness})`;
    dctx.fillRect(0, 0, VIEW.width, VIEW.height);
    dctx.globalCompositeOperation = 'destination-out';
    const hole = (wx, wy, radius, strength) => {
      const sx = wx - cam.x;
      const sy = wy - cam.y;
      const gradient = dctx.createRadialGradient(sx, sy, radius * 0.25, sx, sy, radius);
      gradient.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
      dctx.fillStyle = gradient;
      dctx.beginPath();
      dctx.arc(sx, sy, radius, 0, TAU);
      dctx.fill();
    };
    hole(state.player.x, state.player.y, 128, 0.94);
    for (const s of state.structures) {
      if (s.kind !== 'fire') continue;
      hole(s.x, s.y, BUILD.fireLight + Math.sin(state.elapsed * 9 + s.seed * 8) * 9, 0.97);
    }
    dctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(dark, 0, 0);
  }

  function drawFireGlow(state) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of state.structures) {
      if (s.kind !== 'fire') continue;
      const gradient = ctx.createRadialGradient(s.x, s.y, 8, s.x, s.y, BUILD.fireLight * 0.85);
      gradient.addColorStop(0, 'rgba(255, 156, 54, 0.30)');
      gradient.addColorStop(1, 'rgba(255, 120, 40, 0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(s.x, s.y, BUILD.fireLight * 0.85, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // ---- HUD ----

  function drawBar(x, y, w, h, fraction, fill, darkFill) {
    ctx.fillStyle = 'rgba(8, 10, 8, 0.65)';
    roundRect(x, y, w, h, h / 2);
    ctx.fill();
    if (fraction > 0) {
      ctx.fillStyle = fill;
      roundRect(x + 1.5, y + 1.5, Math.max(h - 3, (w - 3) * clamp(fraction, 0, 1)), h - 3, (h - 3) / 2);
      ctx.fill();
    }
    void darkFill;
  }

  function drawHeart(x, y, s) {
    ctx.fillStyle = PALETTE.health;
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.85);
    ctx.bezierCurveTo(x - s * 1.15, y + s * 0.1, x - s * 0.55, y - s * 0.85, x, y - s * 0.25);
    ctx.bezierCurveTo(x + s * 0.55, y - s * 0.85, x + s * 1.15, y + s * 0.1, x, y + s * 0.85);
    ctx.fill();
  }

  function drawDrumstick(x, y, s) {
    ctx.fillStyle = PALETTE.hunger;
    ctx.beginPath();
    ctx.ellipse(x - s * 0.2, y - s * 0.2, s * 0.72, s * 0.55, -0.7, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#f5efdd';
    ctx.lineWidth = s * 0.3;
    ctx.beginPath();
    ctx.moveTo(x + s * 0.3, y + s * 0.25);
    ctx.lineTo(x + s * 0.75, y + s * 0.7);
    ctx.stroke();
    ctx.fillStyle = '#f5efdd';
    ctx.beginPath();
    ctx.arc(x + s * 0.82, y + s * 0.78, s * 0.24, 0, TAU);
    ctx.fill();
  }

  function drawSlot(x, y, size, drawIcon, count, label) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(x, y, size, size, 9);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.4;
    roundRect(x, y, size, size, 9);
    ctx.stroke();
    drawIcon(x + size / 2, y + size / 2 - 4);
    text(String(count), x + size - 7, y + size - 7, 17, PALETTE.text, 'right', FONT_UI, '700');
    text(label, x + size / 2, y + size + 15, 11.5, PALETTE.muted, 'center');
  }

  function drawHud(state) {
    const player = state.player;
    // Vitals, top left.
    ctx.fillStyle = PALETTE.panel;
    roundRect(16, 16, 264, 96, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.4;
    roundRect(16, 16, 264, 96, 12);
    ctx.stroke();
    drawHeart(38, 40, 11);
    drawBar(58, 31, 200, 15, player.health / 100, PALETTE.health);
    drawDrumstick(38, 66, 10);
    drawBar(58, 57, 200, 15, player.hunger / 100, PALETTE.hunger);
    const night = state.time >= PHASE.nightStart && state.time < PHASE.dawnStart;
    text(`Day ${state.day}`, 30, 100, 16.5, PALETTE.text, 'left', FONT_UI, '700');
    text(`${phaseName(state.time)} · ${clockText(state.time)}`, 118, 100, 15, PALETTE.muted, 'left');
    void night;

    // Inventory, bottom centre.
    const slot = 62;
    const gap = 10;
    const total = slot * 4 + gap * 3;
    const sx = (VIEW.width - total) / 2;
    const sy = VIEW.height - slot - 34;
    drawSlot(sx, sy, slot, (cx, cy) => {
      ctx.fillStyle = '#8a653f';
      roundRect(cx - 13, cy - 6, 26, 12, 6);
      ctx.fill();
      ctx.strokeStyle = '#5d4128';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cx + 12, cy, 3.4, 5.6, 0, 0, TAU);
      ctx.stroke();
    }, player.wood, 'Wood');
    drawSlot(sx + (slot + gap), sy, slot, (cx, cy) => {
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy + 8);
      ctx.lineTo(cx - 7, cy - 7);
      ctx.lineTo(cx + 4, cy - 11);
      ctx.lineTo(cx + 12, cy + 1);
      ctx.lineTo(cx + 10, cy + 8);
      ctx.closePath();
      ctx.fill();
    }, player.stone, 'Stone');
    drawSlot(sx + (slot + gap) * 2, sy, slot, (cx, cy) => {
      ctx.fillStyle = PALETTE.berry;
      for (const [ox, oy] of [[-6, 2], [5, -3], [1, 7]]) {
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, 6.4, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = PALETTE.pineLight;
      ctx.beginPath();
      ctx.ellipse(cx + 2, cy - 9, 5, 2.6, 0.5, 0, TAU);
      ctx.fill();
    }, player.berries, 'Berries');
    drawSlot(sx + (slot + gap) * 3, sy, slot, (cx, cy) => {
      ctx.fillStyle = '#b06a35';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 3, 13, 8, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#e8b04b';
      ctx.beginPath();
      ctx.ellipse(cx, cy - 4, 12, 4.6, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 239, 221, 0.75)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy - 9);
      ctx.quadraticCurveTo(cx - 7, cy - 14, cx - 4, cy - 18);
      ctx.moveTo(cx + 4, cy - 9);
      ctx.quadraticCurveTo(cx + 2, cy - 14, cx + 5, cy - 18);
      ctx.stroke();
    }, player.meals, 'Meals');

    text('1 Campfire · 5 wood 3 stone      2 Wall · 4 wood      E Eat      F Cook at a fire', VIEW.width / 2, VIEW.height - 8, 13.5, 'rgba(245, 239, 221, 0.85)', 'center');
    text('WASD move · Mouse aims · Click gather / fight · P pause', VIEW.width - 18, VIEW.height - 8, 12.5, 'rgba(245, 239, 221, 0.55)', 'right');

    // Toast.
    if (state.elapsed < state.toastUntil && state.toast !== '') {
      const fade = clamp((state.toastUntil - state.elapsed) / 0.4, 0, 1);
      ctx.globalAlpha = fade;
      ctx.font = font(16.5, FONT_UI, '600');
      const w = ctx.measureText(state.toast).width + 34;
      ctx.fillStyle = PALETTE.panel;
      roundRect((VIEW.width - w) / 2, 126, w, 34, 17);
      ctx.fill();
      text(state.toast, VIEW.width / 2, 149, 16.5, PALETTE.text, 'center', FONT_UI, '600');
      ctx.globalAlpha = 1;
    }

    // A heartbeat of red at the edges when the survivor is close to falling.
    if (player.health <= 30 && player.health > 0) {
      const pulse = 0.16 + Math.sin(state.elapsed * 5) * 0.06;
      const gradient = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.42, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.78);
      gradient.addColorStop(0, 'rgba(160, 20, 20, 0)');
      gradient.addColorStop(1, `rgba(160, 20, 20, ${pulse})`);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  // ---- screens ----

  function drawTitle(state, best) {
    const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    gradient.addColorStop(0, 'rgba(8, 14, 10, 0.42)');
    gradient.addColorStop(0.5, 'rgba(8, 14, 10, 0.18)');
    gradient.addColorStop(1, 'rgba(8, 14, 10, 0.55)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('E M B E R W I L D', VIEW.width / 2, 218, 88, '#ffe9b8', 'center', FONT, '700');
    text('Survive the island. Fear the dark.', VIEW.width / 2, 262, 24, PALETTE.text, 'center', FONT, 'italic');
    ctx.fillStyle = PALETTE.panel;
    roundRect(VIEW.width / 2 - 305, 300, 610, 218, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.4;
    roundRect(VIEW.width / 2 - 305, 300, 610, 218, 14);
    ctx.stroke();
    const lines = [
      'WASD or arrows — walk the island      Mouse — aim',
      'Click — swing your axe: chop pines, crack rock,',
      'pick berries, and fight what hunts you',
      '1 — build a campfire (5 wood, 3 stone): light,',
      'cooking and safety      2 — raise a wall (4 wood)',
      'E — eat      F — cook berries at the fire      P — pause',
      'Hunger empties you. Night brings the ember wolves.',
    ];
    lines.forEach((line, i) => text(line, VIEW.width / 2, 340 + i * 27, 16.5, i === lines.length - 1 ? '#ffb37a' : PALETTE.text, 'center'));
    text('Click or press Enter to begin', VIEW.width / 2, 580, 21, '#ffe9b8', 'center', FONT_UI, '700');
    if (best > 0) text(`Best so far: ${best} ${best === 1 ? 'day' : 'days'} survived`, VIEW.width / 2, 618, 15.5, PALETTE.muted, 'center');
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(6, 10, 8, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('PAUSED', VIEW.width / 2, 380, 54, PALETTE.text, 'center', FONT, '700');
    text('Press P or Enter to keep surviving', VIEW.width / 2, 424, 18, PALETTE.muted, 'center');
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(24, 6, 6, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('THE WILD CLAIMS YOU', VIEW.width / 2, 330, 56, '#ff9d8a', 'center', FONT, '700');
    const days = state.daysSurvived;
    text(`You survived ${days} ${days === 1 ? 'day' : 'days'} on the island`, VIEW.width / 2, 386, 23, PALETTE.text, 'center', FONT);
    if (best > 0) text(`Best: ${best} ${best === 1 ? 'day' : 'days'}`, VIEW.width / 2, 420, 16.5, PALETTE.muted, 'center');
    text('Click or press Enter to try again', VIEW.width / 2, 486, 19, '#ffe9b8', 'center', FONT_UI, '700');
  }

  function draw(state, screen, best) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0d1417';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    const cam = camera(state);

    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    drawTiles(state, cam);
    for (const tuft of state.tufts) {
      if (tuft.x < cam.x - 20 || tuft.y < cam.y - 20 || tuft.x > cam.x + VIEW.width + 20 || tuft.y > cam.y + VIEW.height + 20) continue;
      drawTuft(tuft, state.elapsed);
    }
    for (const flower of state.flowers) {
      if (flower.x < cam.x - 20 || flower.y < cam.y - 20 || flower.x > cam.x + VIEW.width + 20 || flower.y > cam.y + VIEW.height + 20) continue;
      drawFlower(flower, state.elapsed);
    }
    // Everything that stands, painted back to front by its feet.
    const standing = [];
    for (const node of state.nodes) standing.push({ y: node.y, draw: () => (node.kind === NODE_TREE ? drawTree(node, state.elapsed) : node.kind === NODE_ROCK ? drawRock(node) : drawBush(node, state.elapsed)) });
    for (const s of state.structures) standing.push({ y: s.y + 6, draw: () => (s.kind === 'fire' ? drawFire(s, state.elapsed) : drawWall(s)) });
    for (const beast of state.beasts) standing.push({ y: beast.y + 8, draw: () => drawBeast(beast, state.elapsed) });
    standing.push({ y: state.player.y + 10, draw: () => drawPlayer(state) });
    standing.sort((a, b) => a.y - b.y);
    for (const item of standing) {
      // Cull off-screen standers cheaply by their sort key is not enough; draw anyway is
      // bounded by the island's few hundred nodes, so keep it simple and correct.
      item.draw();
    }
    drawFireGlow(state);
    ctx.restore();

    // Dusk lays a warm wash over everything before the dark arrives.
    const duskness = state.time >= PHASE.duskStart && state.time < PHASE.nightStart
      ? Math.sin(((state.time - PHASE.duskStart) / (PHASE.nightStart - PHASE.duskStart)) * Math.PI) * 0.16
      : 0;
    if (duskness > 0) {
      ctx.fillStyle = `rgba(255, 138, 60, ${duskness})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    drawDarkness(state, cam);

    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
  }

  return { draw };
}
