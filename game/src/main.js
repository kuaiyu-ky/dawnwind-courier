// Dawnwind Courier — boot and the one loop.
// Screens: title, play, paused, win, loss. The simulation advances in
// fixed 1/60 s steps; rendering and instruments read the state each frame.
// ?shot=title|play|ring|finish stages a frozen scene for screenshots.

import { BEST_TIME_KEY, STEP } from './config.js';
import { createWorld } from './world.js';
import {
  createFlight, EVENT_CRASH, EVENT_FINISH, EVENT_HIT, EVENT_MISS, EVENT_RING,
} from './flight.js';
import {
  ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import {
  createRenderer, SCREEN_LOSS, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN,
} from './render.js';
import { drawHud, drawLoss, drawPaused, drawTitle, drawWin, formatTime } from './hud.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld();
const flight = createFlight(world);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_TIME_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_TIME_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time lasts this visit.
  }
}

function paint(screen, best, isBest, time) {
  const cam = renderer.draw(flight.state, world, time);
  drawHud(renderer.ctx, renderer.width, renderer.height,
    flight.state, world, cam, screen, audio.muted, time);
  if (screen === SCREEN_TITLE) drawTitle(renderer.ctx, renderer.width, renderer.height, best, time);
  if (screen === SCREEN_PAUSED) drawPaused(renderer.ctx, renderer.width, renderer.height);
  if (screen === SCREEN_WIN) {
    drawWin(renderer.ctx, renderer.width, renderer.height, flight.state, best, isBest);
  }
  if (screen === SCREEN_LOSS) drawLoss(renderer.ctx, renderer.width, renderer.height, flight.state);
}

if (shot) {
  const scene = stageShot(shot, flight, world);
  let painted = 0;
  const draw = () => {
    paint(scene.screen, scene.best, scene.isBest, scene.time);
    painted += 1;
    if (painted < 2) requestAnimationFrame(draw);
    else window.__shotReady = true;
  };
  requestAnimationFrame(draw);
} else {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let isBest = false;
  let accumulator = 0;
  let last = performance.now();
  let animTime = 0;
  let stallBeepAt = 0;

  // Compose the title view over the home island, first ring ahead.
  stageShot('title', flight, world);

  const announce = (message) => { status.textContent = message; };

  function startRun() {
    flight.reset();
    isBest = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.click();
    announce('Flying. Thread ring 1 of 12. Mouse or WASD steers, Shift boosts.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) startRun();
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (actions & ACTION_RESTART) startRun();
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Flying.');
      } else if (actions & ACTION_RESTART) startRun();
    } else if (screen === SCREEN_WIN || screen === SCREEN_LOSS) {
      if (actions & (ACTION_CONFIRM | ACTION_RESTART)) startRun();
    }
  }

  function step() {
    const axes = input.axes();
    const events = flight.step(STEP, {
      roll: axes.roll,
      pitch: axes.pitch,
      boost: input.boost(),
      brake: input.brake(),
    });
    const s = flight.state;
    if (events & EVENT_RING) {
      audio.ring(s.combo, s.lastRing?.quality === 'PERFECT');
      announce(s.finished
        ? 'Final ring threaded.'
        : `Ring ${s.ringIndex} of 12. ${s.lastRing?.quality ?? ''}.`);
    }
    if (events & EVENT_MISS) {
      audio.miss();
      announce('Missed the ring. Circle back.');
    }
    if (events & EVENT_HIT) {
      audio.thud();
      announce(`Impact. Hull ${Math.round(s.hull)} percent.`);
    }
    if (events & EVENT_FINISH) {
      screen = SCREEN_WIN;
      audio.fanfare();
      if (best === 0 || s.time < best) {
        best = s.time;
        isBest = true;
        saveBest(best);
      }
      announce(`Delivery complete in ${formatTime(s.time)}. Grade ${s.grade}. Score ${s.score}.`);
    }
    if (events & EVENT_CRASH) {
      screen = SCREEN_LOSS;
      audio.thud();
      announce(`Courier down at ring ${s.ringIndex + 1}. Score ${s.score}.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const frameDt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();

    if (screen === SCREEN_PLAY || screen === SCREEN_WIN || screen === SCREEN_LOSS) {
      accumulator += frameDt;
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen === SCREEN_PAUSED) break;
      }
      animTime += frameDt;
    } else if (screen === SCREEN_TITLE) {
      animTime += frameDt;
      // Gentle sway so the title scene breathes.
      flight.state.bank = 0.27 + Math.sin(animTime * 0.55) * 0.1;
      flight.state.pitch = 0.12 + Math.sin(animTime * 0.8) * 0.04;
    }
    // Ease the title composition lift away once flying.
    const liftTarget = screen === SCREEN_TITLE ? 0.09 : 0;
    flight.state.viewLift += (liftTarget - flight.state.viewLift) * Math.min(1, frameDt * 3);

    const s = flight.state;
    audio.flight(
      Math.min(1, s.speed / 108), s.boosting,
      screen === SCREEN_PLAY || screen === SCREEN_WIN);
    if (screen === SCREEN_PLAY && s.stall && animTime > stallBeepAt) {
      audio.stall();
      stallBeepAt = animTime + 0.55;
    }
    paint(screen, best, isBest, animTime);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Dawnwind Courier. Press Enter or click to fly. Thread 12 rings over the dawn archipelago.');
  requestAnimationFrame(frame);
}
