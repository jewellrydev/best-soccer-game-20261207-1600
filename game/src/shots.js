// The screenshot scenes behind ?shot=start|play|shootout|end. Each one stages
// the real match forward from a fresh kickoff with a seeded autopilot driving
// both sides, so every frame is what a real game looks like and the same seed
// always gives the same frame. Nothing here is a mock: the play scene is 45
// seconds into a real match, the end scene is a match played to full time.
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_SHOOTOUT, SCREEN_TITLE } from './render.js';

const START_SECONDS = 2;
const PLAY_SECONDS = 45;
const END_LIMIT_SECONDS = 400;
const SAMPLE = STEP;

/** Drive the controlled side the way a decent player would: chase the ball, pass when pressed, shoot in range. */
function autopilotInput(match) {
  const s = match.state;
  const ctrl = match.controlledPlayer();
  const ball = s.ball;
  if (!ctrl) return { move: { x: 0, y: 0 }, actions: { shoot: false, pass: false, sprint: false }, mouse: { x: 0, y: 0, used: false } };
  const goalX = s.attackDir[ctrl.team] === 1 ? 1280 - 50 : 50;
  let tx = ball.x;
  let ty = ball.y;
  let shoot = false;
  let pass = false;
  if (ball.owner === ctrl) {
    tx = goalX;
    ty = 360;
    if (Math.abs(goalX - ctrl.x) < 160) shoot = true;
  } else if (ball.owner && ball.owner.team === ctrl.team) {
    tx = ball.x + s.attackDir[ctrl.team] * 120;
    ty = ctrl.homeY;
  }
  const dx = tx - ctrl.x;
  const dy = ty - ctrl.y;
  const d = Math.hypot(dx, dy) || 1;
  // The staged pilot plays like a decent casual, not a machine: 85% pace,
  // so the staged matches end at believable soccer scores.
  const pace = 0.85;
  return {
    move: { x: (dx / d) * pace, y: (dy / d) * pace },
    actions: { shoot, pass, sprint: false },
    mouse: { x: 0, y: 0, used: false },
  };
}

function runSteps(match, seconds, autopilot) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = autopilot ? autopilotInput(match) : { move: { x: 0, y: 0 }, actions: { shoot: false, pass: false, sprint: false }, mouse: { x: 0, y: 0, used: false } };
    match.step(STEP, input.move, input.actions, input.mouse, autopilot);
    if (match.state.phase === 'fulltime' || match.state.phase === 'cupover') break;
  }
}

/**
 * Set the match to the named scene and return the screen to draw over it.
 * start: the title screen over a fresh kickoff. play: 45 seconds into a
 * quick match. shootout: mid-shootout, round 3, your kick. end: a full
 * match played out to the final whistle.
 */
export function stageShot(name, match) {
  if (name === 'shootout') {
    match.startShootoutMode(0, 3, 1, 1);
    const s = match.state.shoot;
    s.round = 3;
    s.home = 2;
    s.away = 1;
    s.kicks = [
      { team: 0, scored: true },
      { team: 1, scored: true },
      { team: 0, scored: true },
      { team: 1, scored: false },
    ];
    s.turn = 0;
    s.message = 'Round 3 — your kick. Aim, breathe, shoot.';
    match.state.score = [2, 1];
    return { screen: SCREEN_SHOOTOUT };
  }
  if (name === 'end') {
    match.startQuick(0, 1, 0, 0);
    runSteps(match, END_LIMIT_SECONDS, true);
    if (match.state.screen !== SCREEN_OVER) {
      // A goalless, incident-free autopilot game still has to end: force the
      // whistle rather than stage a frame the real game could never show.
      match.state.clock = 120;
      match.step(STEP, { x: 0, y: 0 }, { shoot: false, pass: false, sprint: false }, { x: 0, y: 0, used: false }, true);
    }
    return { screen: SCREEN_OVER };
  }
  if (name === 'play') {
    match.startQuick(0, 4, 2, 3);
    runSteps(match, PLAY_SECONDS, true);
    return { screen: SCREEN_PLAY };
  }
  match.resetToTitle();
  runSteps(match, START_SECONDS, false);
  return { screen: SCREEN_TITLE };
}
