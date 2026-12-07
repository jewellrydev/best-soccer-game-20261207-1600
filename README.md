# Marrow Bay Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/jewellrydev/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/jewellrydev/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**8 TEAMS • 3 STADIUMS • 4 WEATHER • 3 MODES • CUP + SHOOTOUT + MEDALS** — a complete, original 5-a-side soccer game that runs offline in a desktop browser from static files. No libraries, no network requests, no real teams or music: fictional clubs, a synthesized whistle and crowd, and a match that can end.

Play it: serve `game/` with any static server (`node serve.ts`, then http://localhost:8080) and kick off.

## How to play

You are the home team. The yellow ring marks the player you control — control switches to the home outfield player nearest the ball when it changes hands.

- **Move:** WASD or arrow keys
- **Shoot:** Space, or click toward the goal (aim with the mouse)
- **Pass:** X, Shift, or right-click (passes to the best teammate ahead of the play)
- **Sprint:** hold Shift while moving — it drains stamina, and a tired player runs slower
- **Pause:** P • **Mute:** M

Shape the move instead of chasing the ball: hold your shape, pass forward, shoot when the keeper is beaten — and watch the crowd jump when the ball crosses the line.

## What is in the game

- **8 fictional teams** with distinct kits — Marrow Bay Mariners, Ember Foxes, Harbor Gulls, Ironwood Owls, Copper City Comets, Juniper Wolves, Saltwater Sharks, Highland Falcons
- **3 stadiums** — Marrow Bay Arena, Ember Dome, Highland Bowl, each with its own grass and crowd
- **4 weather conditions** — Clear, Rain, Fog, Night Floodlights (rain streaks, fog banks and floodlight glow change the pitch)
- **3 modes** — Quick Match (one 2-minute game), Penalty Shootout (five kicks each, then sudden death), Cup Tournament (semi-final, final or bronze match, with gold, silver and bronze medals)
- **A real match:** 2-minute clock with halftime and swapped ends, kickoff countdown, goals with crowd eruption and a goal banner, goalkeeper saves, tackles, stamina, extra time by penalties when a cup tie is drawn, and a full-time screen with the result, the match stats and a consequence line
- **Sound:** a synthesized whistle, kick thump and goal cheer, generated in code with WebAudio — no audio files

## Screenshots

1. `1-start.jpg` — title screen with the full content list (`?shot=start&seed=1`)
2. `2-play.jpg` — live mid-match play under floodlights (`?shot=play&seed=1`)
3. `3-shootout.jpg` — penalty shootout, round 3, your kick (`?shot=shootout&seed=1`)
4. `4-end.jpg` — full time, result and consequence (`?shot=end&seed=1`)

Every screenshot is a real render of this game's own code, staged deterministically with `?shot=…&seed=1` — the same seed always gives the same frame.

## Files

- `game/index.html` — the page
- `game/src/config.js` — constants, teams, stadiums, weather, modes
- `game/src/random.js` — seeded RNG so `?seed=N` replays a match
- `game/src/sound.js` — synthesized WebAudio whistle, kick and cheer
- `game/src/input.js` — keyboard + mouse
- `game/src/match.js` — 5v5 players, ball physics, AI pressing/passing/shooting, clock, cup bracket, shootout
- `game/src/render.js` — pitch, stands, crowd, goals, kits, scoreboard, screens, weather
- `game/src/shots.js` — the deterministic `?shot=` staging scenes
- `game/src/main.js` — boot, the fixed-step loop, title-screen picks

Built for the [make.fun bounty "Make the best soccer game"](https://make.fun/bounty/best-soccer-game-20261207-1600) ($100). MIT licensed.
