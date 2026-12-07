// Boot and the one loop: input is read every frame, the match advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between title, play, paused,
// shootout and full time; the title screen picks mode, team, stadium and
// weather before kickoff.
//
// ?seed=N fixes the kickoffs, bounces and weather. ?shot=start|play|shootout|end
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.
import { MODES, STEP, TEAMS } from './config.js';
import { createRandom } from './random.js';
import { createMatch, EVENT_GOAL, EVENT_OVER } from './match.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, createInput } from './input.js';
import { createSound } from './sound.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_SHOOTOUT, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const rng = createRandom(seed);
const sound = createSound();
const match = createMatch(rng, sound);
const renderer = createRenderer(canvas);
const input = createInput(canvas);

function syncInputScale() {
  const rect = canvas.getBoundingClientRect();
  input.setScale(1280 / rect.width, 720 / rect.height);
}
window.addEventListener('resize', syncInputScale);
syncInputScale();

// Title-screen picks; the match itself reads them at kickoff.
const sel = {
  mode: 'quick',
  homeIdx: 0,
  awayIdx: 1,
  stadiumIdx: 0,
  weatherIdx: 0,
};

function announce(message) {
  status.textContent = message;
}

function kickOff() {
  sound.unlock();
  if (sel.mode === 'quick') match.startQuick(sel.homeIdx, sel.awayIdx, sel.stadiumIdx, sel.weatherIdx);
  else if (sel.mode === 'shootout') match.startShootoutMode(sel.homeIdx, sel.awayIdx, sel.stadiumIdx, sel.weatherIdx);
  else match.startCupMode(sel.homeIdx, sel.stadiumIdx, sel.weatherIdx);
  announce(`Kickoff. ${TEAMS[sel.homeIdx].name} versus ${TEAMS[sel.awayIdx].name}.`);
}

function runShot(name) {
  const scene = stageShot(name, match);
  let painted = 0;
  function paint() {
    renderer.draw(match, scene.screen, sel, 1 / 60);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  match.resetToTitle();

  function titleKeys() {
    if (input.takeKey('Digit1')) sel.mode = 'quick';
    if (input.takeKey('Digit2')) sel.mode = 'shootout';
    if (input.takeKey('Digit3')) sel.mode = 'cup';
    if (input.takeKey('KeyT')) {
      sel.homeIdx = (sel.homeIdx + 1) % TEAMS.length;
      sel.awayIdx = (sel.homeIdx + 1) % TEAMS.length;
    }
    if (input.takeKey('KeyS')) sel.stadiumIdx = (sel.stadiumIdx + 1) % 3;
    if (input.takeKey('KeyW')) sel.weatherIdx = (sel.weatherIdx + 1) % 4;
  }

  function handleActions(actions) {
    if (input.takeKey('KeyM')) sound.toggleMute();
    if (screen === SCREEN_TITLE) {
      titleKeys();
      if (actions & ACTION_CONFIRM) {
        kickOff();
        screen = match.state.screen === 'shootout' ? SCREEN_SHOOTOUT : SCREEN_PLAY;
      }
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      return;
    }
    if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) {
        if (match.state.result && match.state.result.next) {
          match.nextCupMatch();
          screen = SCREEN_PLAY;
          announce('Next cup match. Kickoff.');
        } else {
          kickOff();
          screen = match.state.screen === 'shootout' ? SCREEN_SHOOTOUT : SCREEN_PLAY;
        }
      } else if (input.takeKey('KeyR')) {
        match.resetToTitle();
        screen = SCREEN_TITLE;
        announce('Marrow Bay Soccer. Press Enter to kick off.');
      }
    }
  }

  function step(actionBits) {
    if (screen === SCREEN_TITLE) {
      match.step(STEP, { x: 0, y: 0 }, { shoot: false, pass: false, sprint: false }, { x: 0, y: 0, used: false }, false);
      return;
    }
    if (screen === SCREEN_PAUSED) return;
    const actions = actionBits;
    const move = input.moveVector();
    const mouse = input.mouse;
    const mouseAim = {
      x: mouse.x,
      y: mouse.y,
      used: mouse.x !== 0 || mouse.y !== 0,
    };
    const stepActions = {
      shoot: Boolean(actions & ACTION_SHOOT),
      pass: Boolean(actions & ACTION_PASS),
      sprint: input.sprinting(),
    };
    const events = match.step(STEP, move, stepActions, mouseAim, false);
    if (events & EVENT_GOAL) {
      const s = match.state;
      announce(`Goal! ${TEAMS[s.homeIdx].short} ${s.score[0]}, ${TEAMS[s.awayIdx].short} ${s.score[1]}.`);
    }
    if (events & EVENT_OVER) {
      screen = match.state.screen === 'shootout' ? SCREEN_SHOOTOUT : SCREEN_OVER;
      if (screen === SCREEN_OVER && match.state.result) announce(`${match.state.result.text}. ${match.state.result.line}`);
    }
    if (match.state.screen === 'shootout' && screen === SCREEN_PLAY) screen = SCREEN_SHOOTOUT;
    if (match.state.screen === 'over' && screen !== SCREEN_OVER) screen = SCREEN_OVER;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // Actions are read once per frame and handed to both the screen handler
    // and the first fixed step; later steps in the same frame get none, so a
    // single Space press can never shoot twice.
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_SHOOTOUT) {
      let guard = 0;
      let stepActions = actions;
      while (accumulator >= STEP && guard < 8 && (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_SHOOTOUT)) {
        step(stepActions);
        stepActions = 0;
        accumulator -= STEP;
        guard += 1;
      }
      if (guard >= 8) accumulator = 0;
    } else {
      accumulator = 0;
    }
    const dt = 1 / 60;
    renderer.draw(match, screen, sel, dt);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Marrow Bay Soccer. Press Enter to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
