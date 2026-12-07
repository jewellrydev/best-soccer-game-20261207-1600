// Marrow Bay Soccer — everything the eye sees: the striped pitch with its
// marked areas, the stands and their crowd, the two goals, the players in
// readable kits, the ball with its shadow, the scoreboard and clock, and every
// screen (title, countdown, halftime, shootout, full time). It reads match
// state and draws it; it never moves a player.
import { PITCH, STADIUMS, TEAMS, WEATHERS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_SHOOTOUT = 'shootout';

const W = 1280;
const H = 720;
const LEFT = PITCH.marginX;
const RIGHT = PITCH.marginX + PITCH.width;
const TOP = PITCH.marginY;
const BOTTOM = PITCH.marginY + PITCH.height;
const CX = LEFT + PITCH.width / 2;
const CY = TOP + PITCH.height / 2;
const GOAL_TOP = CY - PITCH.goalHalf;
const GOAL_BOTTOM = CY + PITCH.goalHalf;

function clockText(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = W;
  canvas.height = H;
  let time = 0;

  function fit() {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / W, rect.height / H);
    ctx.setTransform(scale, 0, 0, scale, (rect.width - W * scale) / 2, (rect.height - H * scale) / 2);
  }

  function drawStands(stadium, crowd) {
    // Stands wrap the pitch on all four sides; the crowd is dots that jump
    // higher the more excited they are.
    ctx.fillStyle = '#232a33';
    ctx.fillRect(0, 0, W, H);
    const rows = 5;
    for (let side = 0; side < 4; side += 1) {
      for (let r = 0; r < rows; r += 1) {
        for (let i = 0; i < 46; i += 1) {
          const t = i / 45;
          const jump = crowd > 0.6 ? Math.abs(Math.sin(time * 9 + i * 1.7 + r)) * 7 * crowd : 0;
          const color = stadium.crowd[(i + r * 3 + side) % stadium.crowd.length];
          ctx.fillStyle = color;
          let x;
          let y;
          if (side === 0) {
            x = 14 + t * (W - 28);
            y = 8 + r * 4 - jump;
          } else if (side === 1) {
            x = 14 + t * (W - 28);
            y = H - 12 - r * 4 - jump;
          } else if (side === 2) {
            x = 8 + r * 4;
            y = 24 + t * (H - 48) - jump;
          } else {
            x = W - 12 - r * 4;
            y = 24 + t * (H - 48) - jump;
          }
          ctx.fillRect(x, y, 4, 4);
        }
      }
    }
  }

  function drawPitch(stadium, weather) {
    const night = weather.night;
    ctx.fillStyle = night ? '#1d5c33' : stadium.grass;
    ctx.fillRect(LEFT, TOP, PITCH.width, PITCH.height);
    // Mowing stripes.
    ctx.fillStyle = night ? '#22703c' : stadium.stripe;
    const stripeW = PITCH.width / 12;
    for (let i = 0; i < 12; i += 2) ctx.fillRect(LEFT + i * stripeW, TOP, stripeW, PITCH.height);
    // Touchlines and markings.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.strokeRect(LEFT, TOP, PITCH.width, PITCH.height);
    ctx.beginPath();
    ctx.moveTo(CX, TOP);
    ctx.lineTo(CX, BOTTOM);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CX, CY, PITCH.centreCircle, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CX, CY, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [LEFT, RIGHT]) {
      const dir = side === LEFT ? 1 : -1;
      ctx.strokeRect(Math.min(side, side + dir * PITCH.penaltyDepth), CY - PITCH.penaltyHalf, PITCH.penaltyDepth, PITCH.penaltyHalf * 2);
      ctx.strokeRect(Math.min(side, side + dir * 62), CY - 108, 62, 216);
      ctx.beginPath();
      ctx.arc(side + dir * 108, CY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(side, CY, 92, side === LEFT ? -Math.PI / 2.6 : Math.PI - Math.PI / 2.6, side === LEFT ? Math.PI / 2.6 : Math.PI + Math.PI / 2.6);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [x, y, a0, a1] of [
      [LEFT, TOP, 0, Math.PI / 2],
      [RIGHT, TOP, Math.PI / 2, Math.PI],
      [RIGHT, BOTTOM, Math.PI, Math.PI * 1.5],
      [LEFT, BOTTOM, Math.PI * 1.5, Math.PI * 2],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 14, a0, a1);
      ctx.stroke();
    }
  }

  function drawGoal(x, dir) {
    // The net: white frame and a mesh that reads at a glance.
    ctx.strokeStyle = '#f5f5f5';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, GOAL_TOP);
    ctx.lineTo(x + dir * PITCH.goalDepth, GOAL_TOP);
    ctx.lineTo(x + dir * PITCH.goalDepth, GOAL_BOTTOM);
    ctx.lineTo(x, GOAL_BOTTOM);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i += 1) {
      const y = GOAL_TOP + (i * (GOAL_BOTTOM - GOAL_TOP)) / 6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dir * PITCH.goalDepth, y);
      ctx.stroke();
    }
    for (let i = 1; i < 4; i += 1) {
      const gx = x + dir * (i * PITCH.goalDepth) / 4;
      ctx.beginPath();
      ctx.moveTo(gx, GOAL_TOP);
      ctx.lineTo(gx, GOAL_BOTTOM);
      ctx.stroke();
    }
    ctx.fillStyle = '#e8e8e8';
    ctx.fillRect(x - 3, GOAL_TOP - 4, 6, 8);
    ctx.fillRect(x - 3, GOAL_BOTTOM - 4, 6, 8);
  }

  function drawPlayer(p, isControlled, showRing, kit) {
    const color = kit.home;
    const trim = kit.trim;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 13, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (showRing && isControlled) {
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 21, 0, Math.PI * 2);
      ctx.stroke();
      // "YOU" marker above the controlled player.
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 34);
      ctx.lineTo(p.x - 7, p.y - 46);
      ctx.lineTo(p.x + 7, p.y - 46);
      ctx.closePath();
      ctx.fill();
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('YOU', p.x, p.y - 50);
    }
    // Body: kit circle with trim ring and shirt number.
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Head.
    ctx.fillStyle = '#e8b98a';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 4, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.role === 'GK' ? '#111' : '#fff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(p.num), p.x, p.y + 9);
    // Stamina bar under the controlled player.
    if (isControlled) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(p.x - 16, p.y + 18, 32, 5);
      ctx.fillStyle = p.stamina > 30 ? '#7CFC00' : '#ff5252';
      ctx.fillRect(p.x - 16, p.y + 18, 32 * (p.stamina / 100), 5);
    }
  }

  function drawBall(ball) {
    const lift = ball.z * 1.6;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 8, 10 - Math.min(4, ball.z * 0.2), 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - lift, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(ball.x - 2, ball.y - lift - 2, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x + 4, ball.y - lift + 3, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawWeather(weather) {
    if (weather.rain > 0) {
      ctx.strokeStyle = 'rgba(180,200,255,0.5)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 90; i += 1) {
        const x = ((i * 137 + time * 620) % (W + 40)) - 20;
        const y = (i * 89 + time * 900) % (H + 30);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 7, y + 16);
        ctx.stroke();
      }
    }
    if (weather.night) {
      const g = ctx.createRadialGradient(CX, CY, 80, CX, CY, 720);
      g.addColorStop(0, 'rgba(8,12,40,0)');
      g.addColorStop(1, 'rgba(8,12,40,0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,244,180,0.10)';
      ctx.beginPath();
      ctx.moveTo(60, 0);
      ctx.lineTo(420, 0);
      ctx.lineTo(CX, CY);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(W - 60, 0);
      ctx.lineTo(W - 420, 0);
      ctx.lineTo(CX, CY);
      ctx.closePath();
      ctx.fill();
    }
    if (weather.fog > 0) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, `rgba(220,228,235,${weather.fog * 0.55})`);
      g.addColorStop(0.5, `rgba(220,228,235,${weather.fog * 0.25})`);
      g.addColorStop(1, `rgba(220,228,235,${weather.fog * 0.6})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawScoreboard(match, screen) {
    const s = match.state;
    const home = TEAMS[s.homeIdx];
    const away = TEAMS[s.awayIdx];
    const stadium = STADIUMS[s.stadiumIdx];
    const weather = WEATHERS[s.weatherIdx];
    ctx.fillStyle = 'rgba(10,14,20,0.88)';
    roundRect(340, 8, 600, 64, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${home.short}  ${s.score[0]} — ${s.score[1]}  ${away.short}`, 640, 38);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#ffd23e';
    const clock = s.mode === 'shootout' && s.shoot
      ? `PENALTIES  ${s.shoot.home}–${s.shoot.away}`
      : `${clockText(s.clock)}  •  ${s.half === 1 ? '1ST HALF' : '2ND HALF'}`;
    ctx.fillText(clock, 640, 60);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#c8d2dc';
    ctx.textAlign = 'left';
    ctx.fillText(`${stadium.name}  •  ${weather.name}`, 352, 60);
    ctx.textAlign = 'right';
    const modeName = s.mode === 'cup' ? `CUP — ${s.cup ? s.cup.stage.toUpperCase() : ''}` : s.mode === 'shootout' ? 'SHOOTOUT' : 'QUICK MATCH';
    ctx.fillText(modeName, 928, 60);
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', CX, CY - 10);
      ctx.font = '18px sans-serif';
      ctx.fillText('Press P to resume', CX, CY + 28);
    }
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

  function drawBanner(match) {
    const s = match.state;
    if (s.bannerT > 0 && s.banner) {
      ctx.fillStyle = 'rgba(10,14,20,0.72)';
      roundRect(340, 150, 600, 74, 12);
      ctx.fill();
      ctx.fillStyle = s.banner.startsWith('GOAL') ? '#ffd23e' : '#fff';
      ctx.font = 'bold 40px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(s.banner, CX, 202);
    }
    if (s.phase === 'countdown' && s.screen === 'play') {
      ctx.fillStyle = 'rgba(10,14,20,0.6)';
      ctx.beginPath();
      ctx.arc(CX, CY, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 64px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(s.countdown > 0 ? String(s.countdown) : 'GO!', CX, CY + 22);
    }
    if (s.phase === 'halftime') {
      ctx.fillStyle = 'rgba(10,14,20,0.72)';
      roundRect(390, 300, 500, 90, 12);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HALF TIME', CX, 338);
      ctx.font = '16px sans-serif';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText('Teams swap ends — second half kicks off', CX, 368);
    }
  }

  function drawTitle(match, sel) {
    const s = match.state;
    const home = TEAMS[sel.homeIdx];
    const away = TEAMS[sel.awayIdx];
    const stadium = STADIUMS[sel.stadiumIdx];
    const weather = WEATHERS[sel.weatherIdx];
    const mode = sel.mode;
    ctx.fillStyle = 'rgba(8,12,18,0.78)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('★ MARROW BAY ★', CX, 92);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 72px sans-serif';
    ctx.fillText('SOCCER', CX, 168);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText('8 TEAMS  •  3 STADIUMS  •  4 WEATHER  •  3 MODES  •  CUP + SHOOTOUT + MEDALS', CX, 208);
    ctx.fillStyle = '#dfe7ee';
    ctx.font = '17px sans-serif';
    ctx.fillText('A complete 5-a-side match on the bay — pass, press, shoot, and lift the cup.', CX, 240);
    // Mode picker.
    const modes = ['quick', 'shootout', 'cup'];
    const labels = ['1  QUICK MATCH — one 2-minute game', '2  PENALTY SHOOTOUT — five kicks each', '3  CUP TOURNAMENT — semi, final, medals'];
    labels.forEach((label, i) => {
      const y = 300 + i * 44;
      const active = modes[i] === mode;
      ctx.fillStyle = active ? '#ffd23e' : 'rgba(255,255,255,0.14)';
      roundRect(330, y - 26, 620, 36, 8);
      ctx.fill();
      ctx.fillStyle = active ? '#111' : '#fff';
      ctx.font = (active ? 'bold ' : '') + '18px sans-serif';
      ctx.fillText(label, CX, y);
    });
    ctx.fillStyle = '#fff';
    ctx.font = '18px sans-serif';
    ctx.fillText(`YOU: ${home.name}  vs  ${away.name}   —   T: change team    S: stadium    W: weather`, CX, 470);
    ctx.fillStyle = '#ffd23e';
    ctx.fillText(`${stadium.name}  •  ${weather.name}`, CX, 500);
    ctx.fillStyle = '#dfe7ee';
    ctx.font = '16px sans-serif';
    ctx.fillText('Move: WASD / arrows   •   Shoot: SPACE or click toward the goal   •   Pass: X / Shift / right-click', CX, 556);
    ctx.fillText('Sprint: hold Shift while moving (drains stamina)   •   Pause: P   •   Mute: M', CX, 584);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Press ENTER to kick off', CX, 640);
    ctx.fillStyle = '#9fb0bf';
    ctx.font = '14px sans-serif';
    ctx.fillText('Original game — fictional clubs, synthesized whistle and crowd, no real teams or music.', CX, 676);
  }

  function drawShootout(match) {
    const s = match.state;
    const shoot = s.shoot;
    if (!shoot) return;
    ctx.fillStyle = 'rgba(8,12,18,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('PENALTY SHOOTOUT', CX, 130);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText(`${TEAMS[s.homeIdx].short} ${shoot.home} — ${shoot.away} ${TEAMS[s.awayIdx].short}   •   Round ${shoot.round} of 5`, CX, 164);
    // Kick dots: filled = scored, hollow = missed, grey = to come.
    for (let team = 0; team < 2; team += 1) {
      for (let k = 0; k < 5; k += 1) {
        const taken = shoot.kicks.filter((x) => x.team === team)[k];
        const x = CX - 110 + k * 30 + (team === 1 ? 130 : -130);
        const y = 196;
        ctx.beginPath();
        ctx.arc(x, y, 9, 0, Math.PI * 2);
        if (!taken) {
          ctx.fillStyle = 'rgba(255,255,255,0.25)';
          ctx.fill();
        } else if (taken.scored) {
          ctx.fillStyle = '#7CFC00';
          ctx.fill();
        } else {
          ctx.strokeStyle = '#ff5252';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }
    }
    ctx.fillStyle = '#fff';
    ctx.font = '18px sans-serif';
    ctx.fillText(shoot.message, CX, 250);
    if (shoot.phase === 'aim' && shoot.turn === 0) {
      // Aim marker on the goal.
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(RIGHT - 4, shoot.aimY, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(RIGHT - 4, shoot.aimY - 24);
      ctx.lineTo(RIGHT - 4, shoot.aimY + 24);
      ctx.moveTo(RIGHT - 28, shoot.aimY);
      ctx.lineTo(RIGHT + 20, shoot.aimY);
      ctx.stroke();
    }
  }

  function drawOver(match) {
    const s = match.state;
    const r = s.result || { text: 'FULL TIME', line: '', next: false };
    const home = TEAMS[s.homeIdx];
    const away = TEAMS[s.awayIdx];
    ctx.fillStyle = 'rgba(8,12,18,0.82)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    if (s.medal) {
      ctx.fillStyle = s.medal === 'gold' ? '#ffd23e' : s.medal === 'silver' ? '#cfd8dc' : '#cd7f32';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText(`★ ${s.medal.toUpperCase()} MEDAL ★`, CX, 128);
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText(r.text, CX, 196);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(`${home.short} ${s.score[0]} — ${s.score[1]} ${away.short}`, CX, 252);
    ctx.fillStyle = '#dfe7ee';
    ctx.font = '20px sans-serif';
    wrapText(r.line, CX, 300, 900, 28);
    ctx.fillStyle = '#9fb0bf';
    ctx.font = '16px sans-serif';
    ctx.fillText(`${home.name} vs ${away.name}  •  ${STADIUMS[s.stadiumIdx].name}  •  ${WEATHERS[s.weatherIdx].name}`, CX, 420);
    ctx.fillText(`Shots ${s.stats.shots[0]}–${s.stats.shots[1]}   •   Passes ${s.stats.passes[0]}–${s.stats.passes[1]}   •   Saves ${s.stats.saves[0]}–${s.stats.saves[1]}`, CX, 448);
    if (s.cup) {
      const cup = s.cup;
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('BAY CUP BRACKET', CX, 500);
      ctx.font = '16px sans-serif';
      ctx.fillStyle = '#dfe7ee';
      ctx.fillText(`Semi-final: ${home.short} vs ${TEAMS[cup.semiOpp].short} — ${cup.semiWon === null ? 'to play' : cup.semiWon ? 'WON' : 'LOST'}`, CX, 528);
      if (cup.semiWon !== null) {
        ctx.fillText(`Final: ${home.short} vs ${TEAMS[cup.finalOpp].short} — ${cup.finalWon === null || cup.finalWon === undefined ? 'to play' : cup.finalWon ? 'WON' : 'LOST'}`, CX, 554);
      }
    }
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(r.next ? 'Press ENTER for the next cup match' : 'Press ENTER to play again — R for the title screen', CX, 610);
  }

  function wrapText(text, x, y, maxWidth, lineHeight) {
    const words = text.split(' ');
    let line = '';
    let yy = y;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, yy);
        line = word;
        yy += lineHeight;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, x, yy);
  }

  return {
    draw(match, screen, sel, dt) {
      time += dt;
      const s = match.state;
      const stadium = STADIUMS[s.stadiumIdx];
      const weather = WEATHERS[s.weatherIdx];
      const kitHome = TEAMS[s.homeIdx];
      const kitAway = TEAMS[s.awayIdx];
      fit();
      ctx.clearRect(0, 0, W, H);
      drawStands(stadium, s.crowd);
      drawPitch(stadium, weather);
      drawGoal(LEFT, 1);
      drawGoal(RIGHT, -1);
      // Players and ball (behind the scoreboard, above the pitch).
      for (const p of s.players) {
        drawPlayer(p, s.players.indexOf(p) === s.controlled && screen === SCREEN_PLAY, screen === SCREEN_PLAY, p.team === 0 ? kitHome : kitAway);
      }
      drawBall(s.ball);
      drawWeather(weather);
      if (screen === SCREEN_TITLE) {
        drawTitle(match, sel);
        return;
      }
      drawScoreboard(match, screen);
      drawBanner(match);
      if (screen === SCREEN_SHOOTOUT || s.phase === 'shootout') drawShootout(match);
      if (screen === SCREEN_OVER) drawOver(match);
    },
  };
}
