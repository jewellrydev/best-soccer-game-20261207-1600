// Marrow Bay Soccer — the match itself: 5v5 players, ball physics, the AI that
// presses, passes and shoots, the 2-minute clock with halftime, extra time and
// penalties for drawn cup ties, and the cup bracket with its medals. The
// renderer only ever reads this state; it never moves a player itself.
import { HALF_SECONDS, MATCH_SECONDS, MEDALS, MODES, PITCH, STEP, TEAMS } from './config.js';
import { intBetween, pick } from './random.js';

export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;
export const EVENT_HALF = 4;
export const EVENT_SAVE = 8;
export const EVENT_KICKOFF = 16;

const CX = PITCH.marginX + PITCH.width / 2; // 640
const CY = PITCH.marginY + PITCH.height / 2; // 360
const LEFT = PITCH.marginX;
const RIGHT = PITCH.marginX + PITCH.width;
const TOP = PITCH.marginY;
const BOTTOM = PITCH.marginY + PITCH.height;
const GOAL_TOP = CY - PITCH.goalHalf;
const GOAL_BOTTOM = CY + PITCH.goalHalf;

// Formation anchors, attacking to the right; mirrored for the other direction.
const FORMATION = [
  { role: 'GK', x: 84, y: CY },
  { role: 'DF', x: 300, y: 215 },
  { role: 'DF', x: 300, y: 505 },
  { role: 'MF', x: 520, y: CY },
  { role: 'FW', x: 760, y: CY },
];

function mirrorX(x) {
  return LEFT + RIGHT - x;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createMatch(rng, sound) {
  const state = {
    mode: 'quick',
    homeIdx: 0,
    awayIdx: 1,
    stadiumIdx: 0,
    weatherIdx: 0,
    phase: 'countdown', // countdown | play | goal | halftime | fulltime | shootout | cupover
    screen: 'title',
    players: [],
    ball: { x: CX, y: CY, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: 0 },
    score: [0, 0],
    clock: 0,
    half: 1,
    phaseT: 0,
    countdown: 3,
    attackDir: [1, -1],
    controlled: 4, // index into players: the home forward by default
    crowd: 0,
    banner: '',
    bannerT: 0,
    passTarget: null,
    passTargetT: 0,
    cup: null, // { stage: 'semi' | 'final' | 'bronze', semis: [...], finalists: [...] }
    medal: null,
    shoot: null,
    result: null, // { text, line } for the full-time screen
    best: 0,
    stats: { shots: [0, 0], passes: [0, 0], saves: [0, 0] },
  };

  function makePlayers() {
    const players = [];
    for (let team = 0; team < 2; team += 1) {
      for (let i = 0; i < 5; i += 1) {
        const f = FORMATION[i];
        players.push({
          team,
          role: f.role,
          num: i + 1,
          x: f.x,
          y: f.y,
          homeX: f.x,
          homeY: f.y,
          vx: 0,
          vy: 0,
          face: team === 0 ? 1 : -1,
          speed: f.role === 'GK' ? 3.1 : 2.7,
          stamina: 100,
          kickCd: 0,
          shield: 0, // brief immunity from tackles right after winning the ball
        });
      }
    }
    return players;
  }

  function placeKickoff(kickTeam) {
    state.players = makePlayers();
    for (const p of state.players) {
      const dir = state.attackDir[p.team];
      const f = FORMATION[p.num - 1];
      p.x = dir === 1 ? f.x : mirrorX(f.x);
      p.y = f.y;
      p.homeX = p.x;
      p.homeY = p.y;
      p.vx = 0;
      p.vy = 0;
      p.stamina = 100;
    }
    // The kickoff taker stands over the ball; everyone else takes their half.
    const taker = state.players[kickTeam * 5 + 4];
    taker.x = CX - 26 * state.attackDir[kickTeam];
    taker.y = CY;
    const mate = state.players[kickTeam * 5 + 3];
    mate.x = CX - 60 * state.attackDir[kickTeam];
    mate.y = CY + 40;
    state.ball.x = CX;
    state.ball.y = CY;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.z = 0;
    state.ball.vz = 0;
    state.ball.owner = taker;
    state.ball.lastTouch = kickTeam;
    state.controlled = kickTeam === 0 ? kickTeam * 5 + 4 : 4;
  }

  function startClockMatch(mode, homeIdx, awayIdx, stadiumIdx, weatherIdx) {
    state.mode = mode;
    state.homeIdx = homeIdx;
    state.awayIdx = awayIdx;
    state.stadiumIdx = stadiumIdx;
    state.weatherIdx = weatherIdx;
    state.score = [0, 0];
    state.clock = 0;
    state.half = 1;
    state.medal = null;
    state.result = null;
    state.stats = { shots: [0, 0], passes: [0, 0], saves: [0, 0] };
    state.attackDir = [1, -1];
    state.phase = 'countdown';
    state.phaseT = 0;
    state.countdown = 3;
    state.crowd = 0.4;
    placeKickoff(0);
    state.screen = 'play';
  }

  function startShootout(homeIdx, awayIdx, stadiumIdx, weatherIdx) {
    state.mode = 'shootout';
    state.homeIdx = homeIdx;
    state.awayIdx = awayIdx;
    state.stadiumIdx = stadiumIdx;
    state.weatherIdx = weatherIdx;
    state.score = [0, 0];
    state.shoot = {
      round: 1,
      kicks: [],
      home: 0,
      away: 0,
      turn: 0, // 0 = home kicks, 1 = away kicks
      phase: 'aim',
      phaseT: 0,
      aimX: RIGHT - 8,
      aimY: CY - 30,
      gkY: CY,
      gkTarget: CY,
      message: 'Your kick — aim with the mouse or arrows, Space to shoot.',
      winner: null,
    };
    state.phase = 'shootout';
    state.screen = 'shootout';
    state.crowd = 0.5;
    placeShootoutPositions();
  }

  function placeShootoutPositions() {
    state.players = makePlayers();
    for (const p of state.players) {
      p.x = p.team === 0 ? 200 : RIGHT - 200;
      p.y = 120 + p.num * 110;
      p.homeX = p.x;
      p.homeY = p.y;
    }
    // The defending keeper stands on the line; the taker of the current kick is on the spot.
    const defending = state.shoot && state.shoot.turn === 1 ? 0 : 5;
    const gk = state.players[defending];
    gk.x = RIGHT - 46;
    gk.y = CY;
    gk.homeX = gk.x;
    gk.homeY = gk.y;
    const taker = state.players[(state.shoot ? state.shoot.turn : 0) * 5 + 4];
    taker.x = RIGHT - 320;
    taker.y = CY;
    taker.homeX = taker.x;
    taker.homeY = taker.y;
    state.ball.x = RIGHT - 320;
    state.ball.y = CY;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.z = 0;
    state.ball.vz = 0;
    state.ball.owner = taker;
  }

  function startCup(homeIdx, stadiumIdx, weatherIdx) {
    const others = TEAMS.map((_, i) => i).filter((i) => i !== homeIdx);
    const semi = pick(rng, others);
    const rest = others.filter((i) => i !== semi);
    const finalOpp = pick(rng, rest);
    state.cup = {
      stage: 'semi',
      semiOpp: semi,
      finalOpp,
      bronzeOpp: rest.find((i) => i !== finalOpp),
      semiWon: null,
      finalWon: null,
    };
    startClockMatch('cup', homeIdx, semi, stadiumIdx, weatherIdx);
  }

  // ---- ball helpers -------------------------------------------------------

  function kickBall(player, tx, ty, power, lift) {
    const dx = tx - state.ball.x;
    const dy = ty - state.ball.y;
    const len = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / len) * power;
    state.ball.vy = (dy / len) * power;
    state.ball.vz = lift;
    state.ball.owner = null;
    state.ball.lastTouch = player.team;
    player.kickCd = 0.35;
    sound.kick(Math.min(1, power / 12));
  }

  function shootAtGoal(player) {
    const goalX = state.attackDir[player.team] === 1 ? RIGHT : LEFT;
    const spread = (rng() - 0.5) * 110; // wide of the corner and it misses
    kickBall(player, goalX, CY + spread, 10.5 + rng() * 1.5, 5.5 + rng() * 2);
    state.stats.shots[player.team] += 1;
  }

  function shootAtPoint(player, tx, ty) {
    const d = dist(state.ball.x, state.ball.y, tx, ty);
    const power = clamp(6 + d / 90, 7, 13);
    kickBall(player, tx, ty, power, 4 + rng() * 3);
    state.stats.shots[player.team] += 1;
  }

  function passBall(player, moveVec) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of state.players) {
      if (mate.team !== player.team || mate === player) continue;
      const dx = mate.x - player.x;
      const dy = mate.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d < 40 || d > 620) continue;
      // Prefer a mate ahead of the play (toward the attack) and in the move direction.
      let score = -d * 0.4 + dx * state.attackDir[player.team] * 0.9;
      if (moveVec.x !== 0 || moveVec.y !== 0) score += (dx * moveVec.x + dy * moveVec.y) / (d || 1) * 90;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (!best) return false;
    kickBall(player, best.x, best.y, 7.2, 0.5);
    state.stats.passes[player.team] += 1;
    // The intended receiver runs to meet the pass instead of standing still.
    state.passTarget = best;
    state.passTargetT = 2;
    sound.pass();
    return true;
  }

  // ---- AI -----------------------------------------------------------------

  function nearestToBall(team, excludeGk) {
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.team !== team) continue;
      if (excludeGk && p.role === 'GK') continue;
      const d = dist(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return { player: best, dist: bestD };
  }

  function moveToward(p, tx, ty, speedMul) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 2) return;
    const staminaMul = 0.7 + 0.3 * (p.stamina / 100);
    const sp = p.speed * speedMul * staminaMul;
    p.x += (dx / d) * Math.min(sp, d);
    p.y += (dy / d) * Math.min(sp, d);
    p.face = dx >= 0 ? 1 : -1;
  }

  function aiThink(p, dt) {
    const ball = state.ball;
    const myGoalX = state.attackDir[p.team] === 1 ? LEFT : RIGHT;
    const theirGoalX = state.attackDir[p.team] === 1 ? RIGHT : LEFT;
    const dir = state.attackDir[p.team];
    if (p.role === 'GK') {
      // Track the ball along the line; dive across it when a shot is coming;
      // rush out only for a slow ball at the keeper's feet.
      const gx = myGoalX === LEFT ? LEFT + 26 : RIGHT - 26;
      let tx = gx;
      let ty = clamp(ball.y, GOAL_TOP + 14, GOAL_BOTTOM - 14);
      const ballSpeed = Math.hypot(ball.vx, ball.vy);
      const comingAtMe = ball.owner === null && ballSpeed > 3 && Math.sign(ball.vx) === (myGoalX === LEFT ? -1 : 1);
      if (comingAtMe && Math.abs(ball.x - myGoalX) < 340) {
        // Project where the ball crosses the line and dive for it - a step
        // slower than the ball, so a shot placed in the corner beats him.
        const t = Math.abs((myGoalX - ball.x) / (ball.vx || 1));
        ty = clamp(ball.y + ball.vy * t, GOAL_TOP + 10, GOAL_BOTTOM - 10);
        moveToward(p, tx, ty, 1.15);
        return;
      }
      if (ball.owner === null && ballSpeed < 3 && dist(ball.x, ball.y, gx, CY) < 130) {
        tx = ball.x;
        ty = ball.y;
      }
      moveToward(p, tx, ty, 1.05);
      return;
    }
    if (ball.owner === p) {
      // Dribble up the pitch, shoot only when properly in range — or snap a
      // long shot off when a defender is right on top of the carrier.
      const goalDist = Math.abs(theirGoalX - p.x);
      const press = nearestToBall(1 - p.team, true);
      if (goalDist < 220 && Math.abs(p.y - CY) < 190 && p.kickCd <= 0) {
        shootAtGoal(p);
        return;
      }
      if (press.dist < 34 && goalDist < 420 && p.kickCd <= 0 && rng() < 0.08) {
        shootAtGoal(p);
        return;
      }
      // A defender who wins it deep clears it upfield at once.
      if (p.role === 'DF' && Math.abs(myGoalX - p.x) < 320 && p.kickCd <= 0) {
        passBall(p, { x: dir, y: 0 });
        return;
      }
      // Pass if a defender is breathing down the carrier's neck.
      if (press.dist < 34 && rng() < 0.12) {
        passBall(p, { x: dir, y: 0 });
        return;
      }
      moveToward(p, theirGoalX, CY + (p.homeY - CY) * 0.35, 1.1);
      return;
    }
    if (ball.owner !== null && ball.owner.team === p.team) {
      // The rest push up in support only while the ball is already in the
      // attacking half; otherwise they hold their shape.
      const attackingHalf = (ball.x > CX) === (state.attackDir[p.team] === 1);
      const up = attackingHalf ? 130 : 40;
      const tx = clamp(ball.x + dir * up, LEFT + 40, RIGHT - 40);
      const ty = clamp(p.homeY + (ball.y - CY) * 0.3, TOP + 30, BOTTOM - 30);
      moveToward(p, tx, ty, 0.8);
      return;
    }
    // Loose ball or opponent possession: the nearest chases, the rest hold shape.
    // A pass receiver always chases their own pass.
    const near = nearestToBall(p.team, true);
    if (state.passTarget === p && ball.owner === null) {
      moveToward(p, ball.x, ball.y, 1.05);
      return;
    }
    if (near.player === p) {
      moveToward(p, ball.x, ball.y, 0.95);
    } else {
      const tx = clamp(p.homeX + (ball.x - CX) * 0.25, LEFT + 30, RIGHT - 30);
      const ty = clamp(p.homeY + (ball.y - CY) * 0.3, TOP + 30, BOTTOM - 30);
      moveToward(p, tx, ty, 0.75);
    }
  }

  function aiDecideCarrier(p) {
    // The AI carrier occasionally shoots or passes on its own.
    if (p.kickCd > 0) return;
    const theirGoalX = state.attackDir[p.team] === 1 ? RIGHT : LEFT;
    if (Math.abs(theirGoalX - p.x) < 260 && rng() < 0.05) shootAtGoal(p);
  }

  // ---- goals, clock and phases -------------------------------------------

  function concedeKickoff(scoringTeam) {
    placeKickoff(1 - scoringTeam);
    state.phase = 'countdown';
    state.phaseT = 0;
    state.countdown = 2;
    state.banner = `GOAL! ${TEAMS[state.homeIdx].short} ${state.score[0]} — ${state.score[1]} ${TEAMS[state.awayIdx].short}`;
    state.bannerT = 2.2;
    state.crowd = 1;
    sound.goal();
  }

  function checkGoal() {
    const b = state.ball;
    if (b.z > 44) return -1; // over the bar: no goal, whatever the x says
    if (b.x > RIGHT + 6 && b.y > GOAL_TOP && b.y < GOAL_BOTTOM) {
      return state.attackDir[0] === 1 ? 0 : 1;
    }
    if (b.x < LEFT - 6 && b.y > GOAL_TOP && b.y < GOAL_BOTTOM) {
      return state.attackDir[0] === 1 ? 1 : 0;
    }
    return -1;
  }

  function fullTimeLine() {
    const home = TEAMS[state.homeIdx];
    const away = TEAMS[state.awayIdx];
    const [h, a] = state.score;
    if (state.mode === 'cup' && state.medal) {
      if (state.medal === 'gold') return `${home.name} lift the Bay Cup — the harbour fireworks are already lit and the mayor is waiting with the keys to the town.`;
      if (state.medal === 'silver') return `${home.name} take silver — the cup slips away, but the bay still sings their name all the way home.`;
      return `${home.name} take bronze — third place, and the gulls get the last laugh over the runners-up.`;
    }
    if (h > a) return `${home.name} win ${h}–${a} — ${away.name} trudge off while the Mariners' end erupts and the harbour horns sound.`;
    if (h < a) return `${away.name} steal it ${a}–${h} — ${home.name} stare at the turf as the away end dances into the night.`;
    return `It ends ${h}–${a} — a draw, and both sets of fans leave arguing about the one that hit the post.`;
  }

  function finishMatch() {
    state.phase = 'fulltime';
    state.screen = 'over';
    state.banner = '';
    sound.whistle(true);
    if (state.mode === 'cup') {
      const won = state.score[0] > state.score[1];
      const drawn = state.score[0] === state.score[1];
      if (drawn) {
        startShootout(state.homeIdx, state.awayIdx, state.stadiumIdx, state.weatherIdx);
        state.shoot.message = 'Cup tie — penalties decide it. Your kick first.';
        state.cupShootout = true;
        return EVENT_OVER;
      }
      if (state.cup.stage === 'semi') {
        state.cup.semiWon = won;
        const nextOpp = won ? state.cup.finalOpp : state.cup.bronzeOpp;
        state.cup.stage = won ? 'final' : 'bronze';
        state.result = {
          text: won ? 'SEMI-FINAL WON — ON TO THE FINAL' : 'SEMI-FINAL LOST — THE BRONZE MATCH AWAITS',
          line: won
            ? `${TEAMS[state.homeIdx].name} are one win from the Bay Cup — the final kicks off now.`
            : `${TEAMS[state.homeIdx].name} drop to the bronze match — third place is still worth fighting for.`,
          next: true,
        };
        return EVENT_OVER;
      }
      // Final or bronze match: the medal is decided.
      if (state.cup.stage === 'final') state.medal = won ? 'gold' : 'silver';
      else state.medal = won ? 'bronze' : null;
      state.cup.finalWon = won;
      state.phase = 'cupover';
    }
    state.result = {
      text: state.mode === 'cup'
        ? (state.medal === 'gold' ? 'CHAMPIONS — BAY CUP WINNERS' : state.medal === 'silver' ? 'RUNNERS-UP — SILVER MEDAL' : state.medal === 'bronze' ? 'THIRD PLACE — BRONZE MEDAL' : 'THE CUP SLIPS AWAY')
        : (state.score[0] > state.score[1] ? `${TEAMS[state.homeIdx].short} WIN THE MATCH` : state.score[0] < state.score[1] ? `${TEAMS[state.awayIdx].short} WIN THE MATCH` : 'FULL TIME — ALL SQUARE'),
      line: fullTimeLine(),
      next: false,
    };
    return EVENT_OVER;
  }

  function stepPlay(dt, moveVec, actions, mouse, autopilot) {
    const b = state.ball;
    state.clock += dt;
    state.crowd = Math.max(0.25, state.crowd - dt * 0.08);
    if (state.bannerT > 0) state.bannerT -= dt;
    if (state.passTargetT > 0) {
      state.passTargetT -= dt;
      if (state.passTargetT <= 0) state.passTarget = null;
    }
    // Halftime: swap ends, brief pause, second-half kickoff.
    if (state.half === 1 && state.clock >= HALF_SECONDS) {
      state.half = 2;
      state.attackDir = [-state.attackDir[0], -state.attackDir[1]];
      state.phase = 'halftime';
      state.phaseT = 0;
      state.banner = 'HALF TIME — teams swap ends';
      state.bannerT = 2.4;
      sound.whistle();
      return EVENT_HALF;
    }
    if (state.clock >= MATCH_SECONDS) return finishMatch();

    // --- the controlled player (home team) ---
    const ctrl = state.players[state.controlled];
    const sprinting = !autopilot && actions.sprint;
    if (ctrl && ctrl.team === 0 && ctrl.role !== 'GK') {
      const speedMul = sprinting ? 1.45 : 1;
      if (sprinting) ctrl.stamina = Math.max(0, ctrl.stamina - dt * 14);
      else ctrl.stamina = Math.min(100, ctrl.stamina + dt * 7);
      if (moveVec.x !== 0 || moveVec.y !== 0) {
        const staminaMul = 0.7 + 0.3 * (ctrl.stamina / 100);
        const sp = ctrl.speed * speedMul * staminaMul;
        ctrl.x = clamp(ctrl.x + moveVec.x * sp, LEFT + 12, RIGHT - 12);
        ctrl.y = clamp(ctrl.y + moveVec.y * sp, TOP + 12, BOTTOM - 12);
        ctrl.face = moveVec.x >= 0 ? 1 : -1;
      }
      if (b.owner === ctrl) {
        if (actions.shoot) {
          if (mouse.used) shootAtPoint(ctrl, mouse.x, mouse.y);
          else shootAtGoal(ctrl);
        } else if (actions.pass) {
          passBall(ctrl, moveVec);
        }
      }
    }

    // --- AI for everyone else (and for the controlled side in autopilot) ---
    for (const p of state.players) {
      if (p.kickCd > 0) p.kickCd -= dt;
      if (p.shield > 0) p.shield -= dt;
      if (p.stamina < 100) p.stamina = Math.min(100, p.stamina + dt * 5);
      // The controlled player is never AI-driven: a human drives it in play,
      // the autopilot in staged scenes. Driving it twice made it superhuman.
      if (p === ctrl) continue;
      if (p.team === 0 && autopilot) {
        aiThink(p, dt);
        if (b.owner === p) aiDecideCarrier(p);
      } else if (p.team === 1) {
        aiThink(p, dt);
        if (b.owner === p) aiDecideCarrier(p);
      }
    }

    // Switch control to the home outfield player nearest the ball when it changes hands.
    if (b.owner === null || b.owner.team === 0) {
      const near = nearestToBall(0, true);
      if (near.player && near.player !== ctrl) state.controlled = state.players.indexOf(near.player);
    }

    // --- ball ---
    if (b.owner) {
      b.x = b.owner.x + b.owner.face * 16;
      b.y = b.owner.y + 10;
      b.z = 0;
      b.vx = 0;
      b.vy = 0;
      // A close opponent can nick it away — but not in the half-second after
      // the carrier just won it, so possession actually changes hands.
      for (const opp of state.players) {
        if (opp.team === b.owner.team || opp.role === 'GK') continue;
        if (b.owner.shield > 0) break;
        if (dist(opp.x, opp.y, b.x, b.y) < 15 && rng() < 0.004) {
          b.owner = opp;
          b.owner.shield = 0.9;
          b.lastTouch = opp.team;
          sound.bounce();
          break;
        }
      }
    } else {
      b.x += b.vx;
      b.y += b.vy;
      b.z += b.vz;
      b.vz -= 0.55;
      if (b.z < 0) {
        b.z = 0;
        b.vz = 0;
      }
      b.vx *= 0.982;
      b.vy *= 0.982;
      if (Math.hypot(b.vx, b.vy) < 0.12) {
        b.vx = 0;
        b.vy = 0;
      }
      // Walls, except the goal mouths.
      if (b.y < TOP + 8) {
        b.y = TOP + 8;
        b.vy = Math.abs(b.vy) * 0.6;
      }
      if (b.y > BOTTOM - 8) {
        b.y = BOTTOM - 8;
        b.vy = -Math.abs(b.vy) * 0.6;
      }
      const inMouth = b.y > GOAL_TOP && b.y < GOAL_BOTTOM;
      if (b.x < LEFT + 8 && !inMouth) {
        b.x = LEFT + 8;
        b.vx = Math.abs(b.vx) * 0.6;
      }
      if (b.x > RIGHT - 8 && !inMouth) {
        b.x = RIGHT - 8;
        b.vx = -Math.abs(b.vx) * 0.6;
      }
      // Behind the line inside the mouth: into the net.
      if (b.x < LEFT - PITCH.goalDepth + 6) b.x = LEFT - PITCH.goalDepth + 6;
      if (b.x > RIGHT + PITCH.goalDepth - 6) b.x = RIGHT + PITCH.goalDepth - 6;
      // Over the bar and past the line: it flew into the stands. Goal kick
      // for the defending side — never let it drop in behind the goal.
      if (b.z > 44 && (b.x > RIGHT - 2 || b.x < LEFT + 2)) {
        const defendingRight = state.attackDir[0] === 1 ? 1 : 0;
        const defTeam = b.x > RIGHT - 2 ? defendingRight : 1 - defendingRight;
        const gk = state.players[defTeam * 5];
        b.owner = gk;
        b.x = gk.x;
        b.y = gk.y;
        b.vx = 0;
        b.vy = 0;
        b.z = 0;
        b.vz = 0;
        b.lastTouch = defTeam;
        state.banner = 'OVER THE BAR — goal kick';
        state.bannerT = 1.4;
        return 0;
      }
      // Keep players on the pitch.
      for (const p of state.players) {
        p.x = clamp(p.x, LEFT + 10, RIGHT - 10);
        p.y = clamp(p.y, TOP + 10, BOTTOM - 10);
      }
      // A player can trap a slow ball — but must settle it first (a short
      // kick cooldown stops the shoot-save-trap-shoot loop at the goalmouth).
      if (b.z < 14 && Math.hypot(b.vx, b.vy) < 5.5) {
        for (const p of state.players) {
          if (dist(p.x, p.y, b.x, b.y) < 17) {
            b.owner = p;
            b.owner.shield = 0.9;
            b.owner.kickCd = Math.max(b.owner.kickCd, 0.6);
            b.lastTouch = p.team;
            state.passTarget = null;
            break;
          }
        }
      }
      // Goalkeeper save: the keeper claims it and distributes to the nearest
      // outfield teammate, who clears - so a save ends the attack instead of
      // feeding a shoot-save-trap-shoot loop at the goalmouth. The keeper is
      // the one defending the goal the ball is travelling toward, which flips
      // after halftime when the teams swap ends.
      const defendingRight = state.attackDir[0] === 1 ? 1 : 0;
      const gkTeam = b.vx > 0 ? defendingRight : 1 - defendingRight;
      const gk = state.players[gkTeam * 5];
      if (b.owner === null && Math.hypot(b.vx, b.vy) > 2.5 && b.z < 22 && dist(gk.x, gk.y, b.x, b.y) < 40) {
        const outfield = state.players.filter((p) => p.team === gkTeam && p.role !== 'GK');
        let nearest = outfield[0];
        for (const p of outfield) {
          if (dist(p.x, p.y, gk.x, gk.y) < dist(nearest.x, nearest.y, gk.x, gk.y)) nearest = p;
        }
        b.owner = nearest;
        b.x = nearest.x;
        b.y = nearest.y;
        b.vx = 0;
        b.vy = 0;
        b.z = 0;
        b.vz = 0;
        b.owner.shield = 1.0;
        b.owner.kickCd = Math.max(b.owner.kickCd, 0.6);
        b.lastTouch = gkTeam;
        state.stats.saves[gkTeam] += 1;
        state.banner = 'WHAT A SAVE!';
        state.bannerT = 1.2;
        sound.bounce();
        return EVENT_SAVE;
      }
    }

    const scorer = checkGoal();
    if (scorer >= 0) {
      state.score[scorer] += 1;
      concedeKickoff(scorer);
      return EVENT_GOAL;
    }
    return 0;
  }

  // ---- shootout -----------------------------------------------------------

  function shootoutKickResult(isPlayerKick, aimY) {
    const s = state.shoot;
    // The keeper commits to a spot; a well-placed kick beats him.
    const gkGuess = CY + (rng() - 0.5) * 150;
    const placed = Math.abs(aimY - CY) > 26; // into the corners
    const beaten = Math.abs(gkGuess - aimY) > 34 || (placed && rng() < 0.75);
    const miss = rng() < 0.06; // skied it, off the post, into the gulls
    return beaten && !miss;
  }

  function resolveShootoutKick(scored) {
    const s = state.shoot;
    s.kicks.push({ team: s.turn, scored });
    if (s.turn === 0) s.home += scored ? 1 : 0;
    else s.away += scored ? 1 : 0;
    state.score = [s.home, s.away];
    s.phase = 'result';
    s.phaseT = 0;
    s.message = scored ? 'GOAL! The crowd erupts — the net ripples and the bay roars.' : 'SAVED! The keeper reads it — the crowd groans as one.';
    if (scored) {
      state.crowd = 1;
      sound.goal();
    } else {
      state.stats.saves[1 - s.turn] += 1;
      sound.bounce();
    }
  }

  function shootoutDecided() {
    const s = state.shoot;
    const taken = [s.kicks.filter((k) => k.team === 0).length, s.kicks.filter((k) => k.team === 1).length];
    const left = [5 - taken[0], 5 - taken[1]];
    if (s.home > s.away + left[1]) return 0;
    if (s.away > s.home + left[0]) return 1;
    if (taken[0] === 5 && taken[1] === 5) return s.home === s.away ? -1 : s.home > s.away ? 0 : 1;
    return -1;
  }

  function stepShootout(dt, moveVec, actions, mouse) {
    const s = state.shoot;
    // The defending keeper: away keeper while you kick, home keeper while they kick.
    const gk = state.players[s.turn === 1 ? 0 : 5];
    s.phaseT += dt;
    // The away keeper shuffles; the home keeper is steered by the player.
    if (s.turn === 0) {
      gk.y = clamp(CY + Math.sin(s.phaseT * 2.2) * 42, GOAL_TOP + 10, GOAL_BOTTOM - 10);
    } else if (moveVec.y !== 0) {
      gk.y = clamp(gk.y + moveVec.y * 3.4, GOAL_TOP + 10, GOAL_BOTTOM - 10);
    } else if (mouse.used) {
      gk.y += clamp(mouse.y - gk.y, -3.4, 3.4);
    }
    if (s.phase === 'aim') {
      if (s.turn === 0) {
        // Player's kick: aim with mouse or arrows.
        if (mouse.used) s.aimY = clamp(mouse.y, GOAL_TOP + 8, GOAL_BOTTOM - 8);
        if (moveVec.y !== 0) s.aimY = clamp(s.aimY + moveVec.y * 3, GOAL_TOP + 8, GOAL_BOTTOM - 8);
        if (actions.shoot) {
          const scored = shootoutKickResult(true, s.aimY);
          state.ball.vx = 12;
          state.ball.vy = (s.aimY - CY) * 0.09;
          state.ball.vz = 3;
          state.ball.owner = null;
          resolveShootoutKick(scored);
        }
      } else if (s.phaseT > 0.9) {
        // The away taker picks a corner and lets fly.
        const aimY = CY + (rng() < 0.5 ? -1 : 1) * (30 + rng() * 44);
        const saved = Math.abs(gk.y - aimY) < 36 && rng() < 0.8;
        state.ball.vx = 12;
        state.ball.vy = (aimY - CY) * 0.09;
        state.ball.vz = 3;
        state.ball.owner = null;
        resolveShootoutKick(!saved);
      }
      return 0;
    }
    if (s.phase === 'result') {
      state.ball.x += state.ball.vx;
      state.ball.y += state.ball.vy;
      if (s.phaseT > 1.5) {
        const decided = shootoutDecided();
        if (decided >= 0 || (s.kicks.length >= 10 && s.home !== s.away)) {
          s.winner = decided >= 0 ? decided : s.home > s.away ? 0 : 1;
          finishShootout();
          return EVENT_OVER;
        }
        // Next kick.
        s.turn = 1 - s.turn;
        if (s.turn === 0) s.round += 1;
        s.phase = 'aim';
        s.phaseT = 0;
        s.aimY = CY - 30;
        placeShootoutPositions();
        s.message = s.turn === 0
          ? `Round ${s.round} — your kick. Aim, breathe, shoot.`
          : `Round ${s.round} — their kick. Guard the line, keeper.`;
      }
      return 0;
    }
    return 0;
  }

  function finishShootout() {
    const s = state.shoot;
    const won = s.winner === 0;
    const home = TEAMS[state.homeIdx];
    const away = TEAMS[state.awayIdx];
    if (state.cupShootout) {
      // A cup shootout settles the tie that came before it.
      if (state.cup.stage === 'semi') {
        state.cup.semiWon = won;
        const nextOpp = won ? state.cup.finalOpp : state.cup.bronzeOpp;
        state.cup.stage = won ? 'final' : 'bronze';
        state.result = {
          text: won ? 'WON ON PENALTIES — ON TO THE FINAL' : 'LOST ON PENALTIES — THE BRONZE MATCH AWAITS',
          line: won
            ? `${home.name} hold their nerve from the spot and march to the final — the bay is already lighting fireworks.`
            : `${home.name} fall from twelve yards — the bronze match is their last shot at a medal.`,
          next: true,
        };
      } else {
        state.medal = state.cup.stage === 'final' ? (won ? 'gold' : 'silver') : (won ? 'bronze' : null);
        state.result = {
          text: state.medal === 'gold' ? 'CHAMPIONS — BAY CUP WINNERS' : state.medal === 'silver' ? 'RUNNERS-UP — SILVER MEDAL' : state.medal === 'bronze' ? 'THIRD PLACE — BRONZE MEDAL' : 'THE CUP SLIPS AWAY',
          line: fullTimeLine(),
          next: false,
        };
        state.phase = 'cupover';
      }
      state.cupShootout = false;
    } else {
      state.result = {
        text: won ? `${home.short} WIN THE SHOOTOUT ${s.home}–${s.away}` : `${away.short} WIN THE SHOOTOUT ${s.away}–${s.home}`,
        line: won
          ? `${home.name} win the shootout ${s.home}–${s.away} — the keeper is carried off on shoulders and the gulls scatter.`
          : `${away.name} win the shootout ${s.away}–${s.home} — ${home.name} walk off staring at the spot where it all went wrong.`,
        next: false,
      };
    }
    state.phase = 'fulltime';
    state.screen = 'over';
    sound.whistle(true);
  }

  // ---- public API ---------------------------------------------------------

  return {
    state,
    startQuick(home, away, stadium, weather) {
      startClockMatch('quick', home, away, stadium, weather);
    },
    startShootoutMode(home, away, stadium, weather) {
      startShootout(home, away, stadium, weather);
    },
    startCupMode(home, stadium, weather) {
      startCup(home, stadium, weather);
    },
    nextCupMatch() {
      const opp = state.cup.stage === 'final' ? state.cup.finalOpp : state.cup.bronzeOpp;
      startClockMatch('cup', state.homeIdx, opp, state.stadiumIdx, state.weatherIdx);
    },
    resetToTitle() {
      state.screen = 'title';
      state.phase = 'countdown';
      state.mode = 'quick';
      state.cup = null;
      state.medal = null;
      state.result = null;
      state.shoot = null;
      state.score = [0, 0];
      state.clock = 0;
      state.half = 1;
      state.attackDir = [1, -1];
      placeKickoff(0);
    },
    controlledPlayer() {
      return state.players[state.controlled];
    },
    /** Advance one fixed step. `actions` = { shoot, pass, sprint }, `mouse` = { x, y, used }. */
    step(dt, moveVec, actions, mouse, autopilot) {
      let events = 0;
      if (state.phase === 'countdown') {
        state.phaseT += dt;
        state.countdown = Math.max(0, 3 - Math.floor(state.phaseT / 0.6));
        if (state.phaseT >= 1.8) {
          state.phase = 'play';
          state.phaseT = 0;
          sound.whistle();
          events |= EVENT_KICKOFF;
        }
        return events;
      }
      if (state.phase === 'halftime') {
        state.phaseT += dt;
        if (state.phaseT >= 2.4) {
          placeKickoff(1);
          state.phase = 'countdown';
          state.phaseT = 0;
          state.countdown = 2;
        }
        return events;
      }
      if (state.phase === 'goal') {
        state.phaseT += dt;
        if (state.phaseT >= 2.2) {
          state.phase = 'play';
          state.phaseT = 0;
        }
        return events;
      }
      if (state.phase === 'play') return stepPlay(dt, moveVec, actions, mouse, autopilot);
      if (state.phase === 'shootout') return stepShootout(dt, moveVec, actions, mouse);
      return events;
    },
  };
}

export { MEDALS, MODES };
