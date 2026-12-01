// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the island. ?shot=cover|camp|night|fight (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createWorld, idleInput, EVENT_BEAST_DOWN, EVENT_BITE, EVENT_BUILD, EVENT_CHOP, EVENT_COOK, EVENT_CRACK, EVENT_DAWN, EVENT_DENIED, EVENT_DUSK, EVENT_EAT, EVENT_HURT, EVENT_OVER, EVENT_PICKUP, EVENT_SWING } from './world.js';
import { ACTION_BUILD_FIRE, ACTION_BUILD_WALL, ACTION_CONFIRM, ACTION_COOK, ACTION_EAT, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { sfx, unlockAudio } from './sound.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let game = world;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    game = createWorld(Math.floor(Math.random() * 4294967296));
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Day 1. Gather, build, and be inside the firelight by dark.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (game.state.daysSurvived > best) {
      best = game.state.daysSurvived;
      saveBest(best);
    }
    announce(`Game over. You survived ${game.state.daysSurvived} days.`);
  }

  function playSounds(events) {
    if (events & EVENT_CHOP) sfx.chop();
    if (events & EVENT_CRACK) sfx.crack();
    if (events & EVENT_SWING) sfx.swing();
    if (events & EVENT_PICKUP) sfx.pickup();
    if (events & EVENT_EAT) sfx.eat();
    if (events & EVENT_COOK) sfx.cook();
    if (events & EVENT_BUILD) sfx.build();
    if (events & EVENT_HURT) sfx.hurt();
    if (events & EVENT_BITE) sfx.swing();
    if (events & EVENT_BEAST_DOWN) sfx.beastDown();
    if (events & EVENT_DAWN) sfx.dawn();
    if (events & EVENT_DUSK) { sfx.dusk(); sfx.growl(); }
    if (events & EVENT_DENIED) sfx.denied();
  }

  function stepOnce() {
    const state = game.state;
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) unlockAudio();

    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      // The island idles behind the panels: time passes, wolves roam, nobody is hunted.
      game.step(STEP, idleInput());
      if (actions & ACTION_CONFIRM) startGame();
      return;
    }
    if (actions & ACTION_PAUSE) {
      screen = screen === SCREEN_PAUSED ? SCREEN_PLAY : SCREEN_PAUSED;
      announce(screen === SCREEN_PAUSED ? 'Paused.' : 'Playing.');
      return;
    }
    if (screen === SCREEN_PAUSED) return;

    const move = input.move();
    const camX = clampCamera(state.player.x, 2400, 1280);
    const camY = clampCamera(state.player.y, 1800, 800);
    const aimX = input.mouse.x + camX - state.player.x;
    const aimY = input.mouse.y + camY - state.player.y;
    const stepInput = idleInput();
    stepInput.moveX = move.x;
    stepInput.moveY = move.y;
    stepInput.aimX = aimX;
    stepInput.aimY = aimY;
    stepInput.act = input.mouse.down;
    stepInput.eat = (actions & ACTION_EAT) !== 0;
    stepInput.cook = (actions & ACTION_COOK) !== 0;
    stepInput.buildFire = (actions & ACTION_BUILD_FIRE) !== 0;
    stepInput.buildWall = (actions & ACTION_BUILD_WALL) !== 0;
    const events = game.step(STEP, stepInput);
    playSounds(events);
    if (events & EVENT_OVER) endGame();
  }

  function clampCamera(playerCoord, worldSize, viewSize) {
    return Math.min(Math.max(playerCoord - viewSize / 2, 0), Math.max(0, worldSize - viewSize));
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    while (accumulator >= STEP) {
      stepOnce();
      accumulator -= STEP;
      if (screen === SCREEN_PAUSED) { accumulator = 0; break; }
    }
    renderer.draw(game.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the night pass unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberwild. Click or press Enter to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
