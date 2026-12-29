(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // UI Elements
  const hud = document.getElementById("hud");
  const hudLevel = document.getElementById("hud-level");
  const hudLocation = document.getElementById("hud-location");
  const hudObjective = document.getElementById("hud-objective");
  const hudScore = document.getElementById("hud-score");
  const hudTimer = document.getElementById("hud-timer");
  const hudStatus = document.getElementById("hud-status");
  const barHp = document.getElementById("bar-hp");
  const barBat = document.getElementById("bar-bat");
  const barStm = document.getElementById("bar-stm");
  const btnMute = document.getElementById("btn-mute");

  const screens = {
    start: document.getElementById("screen-start"),
    quitConfirm: document.getElementById("screen-quit-confirm"),
    levelSelect: document.getElementById("screen-level-select"),
    level: document.getElementById("screen-level"),
    pause: document.getElementById("screen-pause"),
    gameover: document.getElementById("screen-gameover"),
    victory: document.getElementById("screen-victory"),
  };
  const levelGrid = document.getElementById("level-grid");

  const transitionTag = document.getElementById("transition-tag");
  const transitionTitle = document.getElementById("transition-title");
  const transitionDesc = document.getElementById("transition-desc");
  const gameoverReason = document.getElementById("gameover-reason");
  const victoryStats = document.getElementById("victory-stats");

  // =========================================================================
  // 1. PROCEDURAL WEB AUDIO ENGINE
  // =========================================================================
  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.lastHeartbeat = 0;
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume();
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      btnMute.textContent = this.muted ? "🔇" : "🔊";
    }

    playTone(freq, duration, type = "sine", volume = 0.12, slideTo = null) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      }
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    click() {
      this.playTone(620, 0.05, "square", 0.06, 280);
    }

    pickupKeycard() {
      this.playTone(520, 0.12, "triangle", 0.12, 880);
      setTimeout(() => this.playTone(880, 0.16, "triangle", 0.1, 1180), 80);
    }

    pickupItem() {
      this.playTone(360, 0.1, "sine", 0.1, 580);
    }

    hurt() {
      this.playTone(130, 0.28, "sawtooth", 0.22, 48);
    }

    levelClear() {
      this.playTone(440, 0.14, "triangle", 0.12, 660);
      setTimeout(() => this.playTone(660, 0.22, "triangle", 0.12, 880), 120);
    }

    teleport() {
      this.playTone(300, 0.18, "sine", 0.14, 920);
    }

    checkpoint() {
      this.playTone(540, 0.12, "triangle", 0.12, 720);
    }

    gameOver() {
      this.playTone(220, 0.35, "sawtooth", 0.18, 55);
    }

    heartbeat(nowMs, intensity) {
      if (this.muted || !this.ctx || intensity <= 0) return;
      const interval = Math.max(320, 950 - intensity * 600);
      if (nowMs - this.lastHeartbeat > interval) {
        this.lastHeartbeat = nowMs;
        this.playTone(58, 0.12, "sine", 0.08 + intensity * 0.12, 38);
      }
    }
  }

  const audio = new AudioEngine();

  // =========================================================================
  // 2. 15-LEVEL CAMPAIGN DEFINITIONS
  // =========================================================================
  const LEVEL_DEFS = [
    { name: "SECTOR 01 — LOBBY", desc: "Routine sweep. Power is out. Find the keycard and reach the exit.", cols: 19, rows: 13, keys: 1, bats: 2, meds: 1, enemies: ["stalker"] },
    { name: "SECTOR 02 — RECEPTION", desc: "Scratching behind the desk. Keep your beam steady.", cols: 19, rows: 13, keys: 2, bats: 2, meds: 1, enemies: ["stalker", "stalker"] },
    { name: "SECTOR 03 — EAST WING", desc: "Long corridors. Sprinting will draw them to you.", cols: 21, rows: 13, keys: 2, bats: 2, meds: 1, enemies: ["stalker", "crawler"] },
    { name: "SECTOR 04 — RECORDS ROOM", desc: "Tight aisles between filing cabinets.", cols: 21, rows: 15, keys: 3, bats: 2, meds: 1, enemies: ["stalker", "stalker", "crawler"] },
    { name: "SECTOR 05 — BASEMENT", desc: "Damp concrete. Watch your battery.", cols: 23, rows: 15, keys: 3, bats: 3, meds: 2, enemies: ["stalker", "crawler", "crawler"] },
    { name: "SECTOR 06 — BOILER ROOM", desc: "Something fast lurks near the pipes.", cols: 23, rows: 15, keys: 3, bats: 2, meds: 1, enemies: ["crawler", "crawler", "watcher"] },
    { name: "SECTOR 07 — MORGUE", desc: "Cold air. The Watchers spot you from afar.", cols: 25, rows: 15, keys: 3, bats: 3, meds: 2, enemies: ["stalker", "watcher", "crawler"] },
    { name: "SECTOR 08 — LABS", desc: "Broken glass and flickering emergency lights.", cols: 25, rows: 17, keys: 4, bats: 3, meds: 2, enemies: ["stalker", "stalker", "watcher", "crawler"] },
    { name: "SECTOR 09 — CONTAINMENT", desc: "Multiple breaches reported on this floor.", cols: 27, rows: 17, keys: 4, bats: 3, meds: 2, enemies: ["stalker", "crawler", "crawler", "watcher"] },
    { name: "SECTOR 10 — SERVER VAULT", desc: "Darkness is absolute. Conserve every percent of charge.", cols: 27, rows: 17, keys: 4, bats: 3, meds: 2, enemies: ["stalker", "watcher", "watcher", "crawler"] },
    { name: "SECTOR 11 — SUB-LEVEL B", desc: "They are hunting in packs now.", cols: 29, rows: 19, keys: 4, bats: 3, meds: 2, enemies: ["stalker", "stalker", "crawler", "crawler", "watcher"] },
    { name: "SECTOR 12 — CRYPT", desc: "No backup is coming. Keep moving.", cols: 29, rows: 19, keys: 5, bats: 4, meds: 2, enemies: ["stalker", "crawler", "crawler", "watcher", "watcher"] },
    { name: "SECTOR 13 — REACTOR", desc: "High alert. Every corner hides a threat.", cols: 31, rows: 19, keys: 5, bats: 4, meds: 3, enemies: ["stalker", "stalker", "crawler", "crawler", "watcher", "watcher"] },
    { name: "SECTOR 14 — THE CORE", desc: "Almost out. Grab the override cards.", cols: 31, rows: 21, keys: 5, bats: 4, meds: 3, enemies: ["stalker", "stalker", "crawler", "crawler", "crawler", "watcher", "watcher"] },
    { name: "SECTOR 15 — FINAL ESCAPE", desc: "Last floor. Unlock the surface door and survive!", cols: 33, rows: 21, keys: 6, bats: 5, meds: 3, enemies: ["stalker", "stalker", "stalker", "crawler", "crawler", "watcher", "watcher"] },
  ];

  // =========================================================================
  // 3. DETERMINISTIC MAZE / FACILITY GENERATOR
  // =========================================================================
  function createRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  const HANDCRAFTED_LEVELS = {
    0: [
      "###################",
      "#P....#.....#....K#",
      "#.##..#..#..#..##.#",
      "#.#......#......#.#",
      "#.#..####.####..#.#",
      "#.................#",
      "###..#..###..#..###",
      "#....#...S...#....#",
      "#.##.###...###.##.#",
      "#..B...........M..#",
      "#.##..#######..##.#",
      "#....B...........E#",
      "###################",
    ],
    1: [
      "###################",
      "#P..#.......#....K#",
      "#.#.#.#####.#.###.#",
      "#.#...#...#.#.....#",
      "#.###.#.#.#.###.#.#",
      "#...#...#...#...#.#",
      "###.#####.###.###.#",
      "#...S.....#...S...#",
      "#.#######.#.#####.#",
      "#K..B.....#....M..#",
      "#.#####.#####.###.#",
      "#.....B..........E#",
      "###################",
    ],
    2: [
      "#####################",
      "#P....#.......#....K#",
      "#.###.#.#####.#.###.#",
      "#...#...#...#...#...#",
      "###.###.#.#.###.#.###",
      "#...#.....#.....#...#",
      "#.###.#########.###.#",
      "#..S..#...C...#..B..#",
      "#####.#.#####.#.#####",
      "#K....#...M...#.....#",
      "#.#######.#.#######.#",
      "#....B....#........E#",
      "#####################",
    ],
    3: [
      "#####################",
      "#P..#...K.....#....K#",
      "#.#.#.#######.#.###.#",
      "#.#...#.....#...#...#",
      "#.###.#.###.###.#.###",
      "#...#...#S..G...#...#",
      "###.#####.#####.###.#",
      "#..B..#...H...#..C..#",
      "#.###.#.#####.#.###.#",
      "#.#K..#...S...#..M..#",
      "#.#.#####.###.#####.#",
      "#.....B...G........E#",
      "#####################",
    ],
    4: [
      "#######################",
      "#P....#...K.....#....K#",
      "#.###.#.#######.#.###.#",
      "#...#...#..C..#...#...#",
      "###.###.#.###.###.#.###",
      "#..B..G.#..H..#.G..M..#",
      "#.#####.#####.#.#####.#",
      "#..S..#...C...#..B....#",
      "#.###.#.#####.#.#####.#",
      "#.#K..#...B...#...M...#",
      "#.#.#####.###.#######.#",
      "#.......G............E#",
      "#######################",
    ],
    5: [
      "#######################",
      "#P..#....K......#....K#",
      "#.#.#.#########.#.###.#",
      "#.#...#...C...#.#.....#",
      "#.###.#.#####.#.###.###",
      "#...G...#..H..#...G...#",
      "###.#####.###.#####.###",
      "#..C..#...W...#..B....#",
      "#.###.#.#####.#.#####.#",
      "#.#K..#...B...#...M...#",
      "#.#.#####.###.#######.#",
      "#.......G............E#",
      "#######################",
    ],
    6: [
      "#########################",
      "#P..#....K......#......K#",
      "#.#.#.#########.#.#####.#",
      "#.#...#...~.~.#.#.....#.#",
      "#.###.#.#####.#.###.#.#.#",
      "#...L...#..H..#...L.#...#",
      "###.#####.###.#####.###.#",
      "#..S..#...W...#..B..#C..#",
      "#.###.#.#####.#.###.#.###",
      "#.#K..#..~.~..#..M..#...#",
      "#.#.#####.###.#####.###.#",
      "#...B...L............L.E#",
      "#########################",
    ],
    7: [
      "#########################",
      "#P....#...K.....#......K#",
      "#.###.#.#######.#.#####.#",
      "#...#...#..~..#...#.....#",
      "###.###.#.###.###.#.###.#",
      "#..B..L.#..H..#.L..M..#.#",
      "#.#####.#####.#.#####.#.#",
      "#..S..#...W...#..C..#S..#",
      "#.###.#.#####.#.###.#.###",
      "#.#K..#..~.~..#..B..#K..#",
      "#.#.#####.###.#####.###.#",
      "#.......L.....B........E#",
      "#########################",
    ],
    8: [
      "###########################",
      "#P..#....K........#......K#",
      "#.#.#.###########.#.#####.#",
      "#.#...#...~.~...#.#.....#.#",
      "#.###.#.#######.#.###.#.#.#",
      "#...L...#..H..#...L...#...#",
      "###.#####.###.#####.#####.#",
      "#..S..#...W...#..C..#..C..#",
      "#.###.#.#####.#.###.#.###.#",
      "#.#K..#..~.~..#..M..#..K..#",
      "#.#.#####.###.#####.#####.#",
      "#...B...L.....B.....L....E#",
      "###########################",
    ],
    9: [
      "###########################",
      "#P..#....K........#......K#",
      "#.#.#.###########.#.#####.#",
      "#.#...L...L...L.#.#..T..#.#",
      "#.###.#.#######.#.###.#.#.#",
      "#..T..#...H...#...L...#...#",
      "###.#####.###.#####.#####.#",
      "#..S..#...W...#..W..#..C..#",
      "#.###.#.#####.#.###.#.###.#",
      "#.#K..#..B....#..M..#..K..#",
      "#.#.#####.###.#####.#####.#",
      "#...B...L.....L.....B....E#",
      "###########################",
    ],
    10: [
      "#############################",
      "#P..#.....K.........#......K#",
      "#.#.#.#############.#.#####.#",
      "#.#...L...L...L...#.#..T..#.#",
      "#.###.#.#########.#.###.#.#.#",
      "#..T..#....H....#...L...#...#",
      "###.#####.#####.#####.#####.#",
      "#..S..#...W...#..S..#..C..C.#",
      "#.###.#.#####.#.###.#.#####.#",
      "#.#K..#..B....#..M..#..K....#",
      "#.#.#####.###.#####.#######.#",
      "#...B...L.....L.....B......E#",
      "#############################",
    ],
    11: [
      "#############################",
      "#P..#.....K.........#......K#",
      "#.#.#.#############.#.#####.#",
      "#.#...L...L...L...#.#..T..#.#",
      "#.###.#.#########.#.###.#.#.#",
      "#..T..#....H....#...L...#...#",
      "###.#####.#####.#####.#####.#",
      "#..S..#...W...#..W..#..C..C.#",
      "#.###.#.#####.#.###.#.#####.#",
      "#.#K..#..B..K.#..M..#..K....#",
      "#.#.#####.###.#####.#######.#",
      "#...B...L.....L.....B......E#",
      "#############################",
    ],
    12: [
      "###############################",
      "#P..#.....K...........#......K#",
      "#.#.#.###############.#.#####.#",
      "#.#...L...~.~...L...#.#..G..#.#",
      "#.###.#.###########.#.###.#.#.#",
      "#..B..#.....H.....#...L...#...#",
      "###.#####.#####.#####.#####.###",
      "#..S..#...W...#..W..#..C..C...#",
      "#.###.#.#####.#.###.#.#####.###",
      "#.#K..#..S..K.#..M..#..K....M.#",
      "#.#.#####.###.#####.#########.#",
      "#...B...G.....L.....B........E#",
      "###############################",
    ],
    13: [
      "###############################",
      "#P..#.....K...........#......K#",
      "#.#.#.###############.#.#####.#",
      "#.#...L...L...L...L.#.#..T..#.#",
      "#.###.#.###########.#.###.#.#.#",
      "#..T..#.....H.....#...G...#...#",
      "###.#####.#####.#####.#####.###",
      "#..S..#...W...#..W..#..C..C.C.#",
      "#.###.#.#####.#.###.#.#####.###",
      "#.#K..#..S..K.#..M..#..K....M.#",
      "#.#.#####.###.#####.#########.#",
      "#...B...G.....L.....B........E#",
      "###############################",
    ],
    14: [
      "#################################",
      "#P..#......K............#......K#",
      "#.#.#.#################.#.#####.#",
      "#.#...L...~.~...L...L.#.#..T..#.#",
      "#.###.#.#############.#.###.#.#.#",
      "#..T..#......H......#...G...#...#",
      "###.#####.#######.#####.#####.###",
      "#..S..#...W.....#..W..#..C..C...#",
      "#.###.#.#######.#.###.#.#####.###",
      "#.#K..#..S..K...#..M..#..K..S...#",
      "#.#.#####.#####.#.###.#########.#",
      "#...B...G.....L.....K....B.....E#",
      "#################################",
    ],
  };

  function parseHandcraftedLevel(levelIndex) {
    const rows = HANDCRAFTED_LEVELS[levelIndex];
    const def = LEVEL_DEFS[levelIndex];
    const h = rows.length;
    const w = rows[0].length;
    const grid = Array.from({ length: h }, () => Array(w).fill(1));
    const items = [];
    const enemies = [];
    const gates = [];
    const checkpoints = [];
    const lasers = [];
    const mudTiles = [];
    const teleporters = [];
    let exitTile = { x: w - 2, y: h - 2 };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ch = rows[y][x];
        if (ch !== "#") grid[y][x] = 0;
        if (ch === "E") exitTile = { x, y };
        else if (ch === "K") items.push({ type: "keycard", gx: x, gy: y, collected: false });
        else if (ch === "B") items.push({ type: "battery", gx: x, gy: y, collected: false });
        else if (ch === "M") items.push({ type: "medkit", gx: x, gy: y, collected: false });
        else if (ch === "S") enemies.push({ type: "stalker", gx: x, gy: y });
        else if (ch === "C") enemies.push({ type: "crawler", gx: x, gy: y });
        else if (ch === "W") enemies.push({ type: "watcher", gx: x, gy: y });
        else if (ch === "G") gates.push({ gx: x, gy: y, closed: false, timer: (x + y) % 5 });
        else if (ch === "H") checkpoints.push({ gx: x, gy: y, activated: false });
        else if (ch === "L") lasers.push({ gx: x, gy: y, active: true, timer: (x + y) % 4 });
        else if (ch === "~") mudTiles.push({ gx: x, gy: y });
        else if (ch === "T") teleporters.push({ gx: x, gy: y });
      }
    }

    return { grid, cols: w, rows: h, exitTile, items, enemies, gates, checkpoints, lasers, mudTiles, teleporters, def };
  }

  function generateLevelMap(levelIndex) {
    if (HANDCRAFTED_LEVELS[levelIndex]) {
      return parseHandcraftedLevel(levelIndex);
    }
    const def = LEVEL_DEFS[levelIndex];
    const cols = def.cols;
    const rows = def.rows;
    const rng = createRng((levelIndex + 1) * 9187 + 1337);

    // 1 = wall, 0 = floor
    const grid = Array.from({ length: rows }, () => Array(cols).fill(1));

    // Carve maze using randomized DFS on odd cells
    const stack = [[1, 1]];
    grid[1][1] = 0;

    const dirs = [
      [0, -2],
      [2, 0],
      [0, 2],
      [-2, 0],
    ];

    while (stack.length > 0) {
      const [cx, cy] = stack[stack.length - 1];
      const neighbors = [];
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx > 0 && nx < cols - 1 && ny > 0 && ny < rows - 1 && grid[ny][nx] === 1) {
          neighbors.push([nx, ny, cx + dx / 2, cy + dy / 2]);
        }
      }
      if (neighbors.length === 0) {
        stack.pop();
      } else {
        const pick = neighbors[Math.floor(rng() * neighbors.length)];
        grid[pick[3]][pick[2]] = 0;
        grid[pick[1]][pick[0]] = 0;
        stack.push([pick[0], pick[1]]);
      }
    }

    // Add extra loops/doorways so the player can outmaneuver enemies
    const extraOpenings = Math.floor((cols * rows) * 0.08);
    for (let i = 0; i < extraOpenings; i++) {
      const rx = 1 + Math.floor(rng() * (cols - 2));
      const ry = 1 + Math.floor(rng() * (rows - 2));
      if (grid[ry][rx] === 1) {
        const horiz = grid[ry][rx - 1] === 0 && grid[ry][rx + 1] === 0;
        const vert = grid[ry - 1][rx] === 0 && grid[ry + 1][rx] === 0;
        if (horiz || vert) {
          grid[ry][rx] = 0;
        }
      }
    }

    // Collect all open floor tiles
    const floors = [];
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        if (grid[y][x] === 0) floors.push({ x, y });
      }
    }

    // Player starts at (1, 1); Exit is at the furthest open tile
    const exitTile = floors.reduce((best, t) => {
      const d = Math.hypot(t.x - 1, t.y - 1);
      return d > best.d ? { ...t, d } : best;
    }, { x: cols - 2, y: rows - 2, d: -1 });

    // Helper to pick a random floor tile away from player start
    const used = new Set([`1,1`, `${exitTile.x},${exitTile.y}`]);
    const pickFloor = (minDist = 4) => {
      for (let tries = 0; tries < 200; tries++) {
        const t = floors[Math.floor(rng() * floors.length)];
        const key = `${t.x},${t.y}`;
        if (!used.has(key) && Math.hypot(t.x - 1, t.y - 1) >= minDist) {
          used.add(key);
          return t;
        }
      }
      const fallback = floors.find((t) => !used.has(`${t.x},${t.y}`)) || { x: 2, y: 1 };
      used.add(`${fallback.x},${fallback.y}`);
      return fallback;
    };

    const items = [];
    for (let i = 0; i < def.keys; i++) {
      const t = pickFloor(5);
      items.push({ type: "keycard", gx: t.x, gy: t.y, collected: false });
    }
    for (let i = 0; i < def.bats; i++) {
      const t = pickFloor(3);
      items.push({ type: "battery", gx: t.x, gy: t.y, collected: false });
    }
    for (let i = 0; i < def.meds; i++) {
      const t = pickFloor(4);
      items.push({ type: "medkit", gx: t.x, gy: t.y, collected: false });
    }

    const enemies = def.enemies.map((etype) => {
      const t = pickFloor(7);
      return { type: etype, gx: t.x, gy: t.y };
    });

    return { grid, cols, rows, exitTile, items, enemies, gates: [], checkpoints: [], lasers: [], mudTiles: [], teleporters: [], def };
  }

  // =========================================================================
  // 4. GAME STATE & ENTITIES
  // =========================================================================
  const TILE = 48;

  const state = {
    mode: "start", // start | transition | playing | paused | gameover | victory
    levelIndex: 0,
    score: 0,
    timeLeft: 75,
    totalDeaths: 0,
    startTime: 0,
    map: null,
    player: null,
    enemies: [],
    items: [],
    gates: [],
    checkpoints: [],
    lasers: [],
    mudTiles: [],
    teleporters: [],
    activeCheckpoint: null,
    keysCollected: 0,
    keysTotal: 0,
    camera: { x: 0, y: 0 },
    keys: {},
    mouse: { x: canvas.width / 2, y: canvas.height / 2 },
    lastTime: 0,
    damageFlash: 0,
  };

  function createPlayer() {
    return {
      x: 1.5 * TILE,
      y: 1.5 * TILE,
      radius: 13,
      angle: 0,
      hp: 100,
      maxHp: 100,
      battery: 100,
      maxBattery: 100,
      stamina: 100,
      maxStamina: 100,
      flashlightOn: true,
      sprinting: false,
      invulnTimer: 0,
      teleportCooldown: 0,
      walkPhase: 0,
    };
  }

  function createEnemy(spawn, levelIndex) {
    const speedScale = 1 + levelIndex * 0.03;
    const configs = {
      stalker: { speed: 88 * speedScale, radius: 14, sight: 230, color: "#d9383a", damage: 28 },
      crawler: { speed: 122 * speedScale, radius: 11, sight: 185, color: "#e67e22", damage: 20 },
      watcher: { speed: 74 * speedScale, radius: 15, sight: 310, color: "#a855f7", damage: 34 },
    };
    const cfg = configs[spawn.type] || configs.stalker;
    return {
      type: spawn.type,
      x: (spawn.gx + 0.5) * TILE,
      y: (spawn.gy + 0.5) * TILE,
      radius: cfg.radius,
      speed: cfg.speed,
      sight: cfg.sight,
      color: cfg.color,
      damage: cfg.damage,
      angle: Math.random() * Math.PI * 2,
      patrolTimer: 0,
      alerted: false,
      alertTimer: 0,
      lastSeen: null,
    };
  }

  function loadLevel(index) {
    state.levelIndex = index;
    const generated = generateLevelMap(index);
    state.map = generated;
    state.player = createPlayer();
    state.items = generated.items.map((it) => ({
      ...it,
      x: (it.gx + 0.5) * TILE,
      y: (it.gy + 0.5) * TILE,
    }));
    state.enemies = generated.enemies.map((e) => createEnemy(e, index));
    state.gates = (generated.gates || []).map((g) => ({ ...g }));
    state.checkpoints = (generated.checkpoints || []).map((c) => ({ ...c }));
    state.lasers = (generated.lasers || []).map((l) => ({ ...l }));
    state.mudTiles = (generated.mudTiles || []).map((m) => ({ ...m }));
    state.teleporters = (generated.teleporters || []).map((t) => ({ ...t }));
    if (state.activeCheckpoint && state.activeCheckpoint.level === index) {
      state.player.x = state.activeCheckpoint.x;
      state.player.y = state.activeCheckpoint.y;
    } else {
      state.activeCheckpoint = null;
    }
    state.keysCollected = 0;
    state.keysTotal = generated.def.keys;
    state.timeLeft = 75 + index * 10;
    state.damageFlash = 0;

    updateHud();
  }

  // =========================================================================
  // 5. COLLISION & LINE-OF-SIGHT HELPERS
  // =========================================================================
  function isWallAt(px, py) {
    const gx = Math.floor(px / TILE);
    const gy = Math.floor(py / TILE);
    if (gy < 0 || gy >= state.map.rows || gx < 0 || gx >= state.map.cols) return true;
    if (state.map.grid[gy][gx] === 1) return true;
    return state.gates.some((g) => g.closed && g.gx === gx && g.gy === gy);
  }

  function moveWithCollision(entity, dx, dy) {
    const r = entity.radius;
    const maxW = state.map.cols * TILE - r;
    const maxH = state.map.rows * TILE - r;

    // X axis (wall collision + arena boundaries)
    const nx = Math.max(r, Math.min(maxW, entity.x + dx));
    if (
      !isWallAt(nx - r, entity.y - r) &&
      !isWallAt(nx + r, entity.y - r) &&
      !isWallAt(nx - r, entity.y + r) &&
      !isWallAt(nx + r, entity.y + r)
    ) {
      entity.x = nx;
    }

    // Y axis (wall collision + arena boundaries)
    const ny = Math.max(r, Math.min(maxH, entity.y + dy));
    if (
      !isWallAt(entity.x - r, ny - r) &&
      !isWallAt(entity.x + r, ny - r) &&
      !isWallAt(entity.x - r, ny + r) &&
      !isWallAt(entity.x + r, ny + r)
    ) {
      entity.y = ny;
    }
  }

  function hasLineOfSight(x1, y1, x2, y2) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.ceil(dist / 16);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (isWallAt(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)) {
        return false;
      }
    }
    return true;
  }

  // =========================================================================
  // 6. UPDATE LOOP
  // =========================================================================
  function update(dt, nowMs) {
    if (state.mode !== "playing") return;

    const p = state.player;
    if (p.invulnTimer > 0) p.invulnTimer -= dt;
    if (p.teleportCooldown > 0) p.teleportCooldown -= dt;
    if (state.damageFlash > 0) state.damageFlash = Math.max(0, state.damageFlash - dt * 2.5);

    // Per-level countdown timer
    state.timeLeft = Math.max(0, state.timeLeft - dt);
    if (state.timeLeft <= 0) {
      audio.hurt();
      showGameOver(`Time expired in ${LEVEL_DEFS[state.levelIndex].name}.`);
      return;
    }

    // Player movement input
    let mx = 0;
    let my = 0;
    if (state.keys["KeyW"] || state.keys["ArrowUp"]) my -= 1;
    if (state.keys["KeyS"] || state.keys["ArrowDown"]) my += 1;
    if (state.keys["KeyA"] || state.keys["ArrowLeft"]) mx -= 1;
    if (state.keys["KeyD"] || state.keys["ArrowRight"]) mx += 1;

    const moving = mx !== 0 || my !== 0;
    const wantsSprint = state.keys["ShiftLeft"] || state.keys["ShiftRight"];
    p.sprinting = moving && wantsSprint && p.stamina > 2;

    if (p.sprinting) {
      p.stamina = Math.max(0, p.stamina - 34 * dt);
    } else {
      p.stamina = Math.min(p.maxStamina, p.stamina + 20 * dt);
    }

    if (moving) {
      const len = Math.hypot(mx, my);
      const pgx = Math.floor(p.x / TILE);
      const pgy = Math.floor(p.y / TILE);
      const inMud = state.mudTiles.some((m) => m.gx === pgx && m.gy === pgy);
      const speed = (p.sprinting ? 215 : 138) * (inMud ? 0.55 : 1);
      p.walkPhase += dt * (p.sprinting ? 14 : 9);
      moveWithCollision(p, (mx / len) * speed * dt, (my / len) * speed * dt);
    }

    // Flashlight battery
    if (p.flashlightOn) {
      p.battery = Math.max(0, p.battery - 3.2 * dt);
      if (p.battery <= 0) {
        p.flashlightOn = false;
        audio.click();
      }
    }

    // Aim angle toward mouse in world space
    const worldMouseX = state.mouse.x + state.camera.x;
    const worldMouseY = state.mouse.y + state.camera.y;
    p.angle = Math.atan2(worldMouseY - p.y, worldMouseX - p.x);

    // Moving gates cycle (3s open, 2s closed)
    for (const g of state.gates) {
      g.timer = (g.timer + dt) % 5;
      g.closed = g.timer >= 3;
    }

    // Lasers cycle (2.2s active, 1.8s off) & damage
    for (const l of state.lasers) {
      l.timer = (l.timer + dt) % 4;
      l.active = l.timer < 2.2;
      if (l.active && p.invulnTimer <= 0) {
        const lx = (l.gx + 0.5) * TILE;
        const ly = (l.gy + 0.5) * TILE;
        if (Math.hypot(p.x - lx, p.y - ly) < p.radius + 14) {
          p.hp = Math.max(0, p.hp - 25);
          p.invulnTimer = 1.0;
          state.damageFlash = 1.0;
          audio.hurt();
          updateHud();
          if (p.hp <= 0) {
            showGameOver(`Vaporized by a security laser in ${LEVEL_DEFS[state.levelIndex].name}.`);
            return;
          }
        }
      }
    }

    // Checkpoints
    for (const cp of state.checkpoints) {
      if (cp.activated) continue;
      const cx = (cp.gx + 0.5) * TILE;
      const cy = (cp.gy + 0.5) * TILE;
      if (Math.hypot(p.x - cx, p.y - cy) < p.radius + 16) {
        cp.activated = true;
        state.activeCheckpoint = { level: state.levelIndex, x: cx, y: cy };
        audio.checkpoint();
      }
    }

    // Teleporters (paired in order: 0<->1, 2<->3, ...)
    if (p.teleportCooldown <= 0 && state.teleporters.length >= 2) {
      for (let i = 0; i < state.teleporters.length; i++) {
        const t = state.teleporters[i];
        const tx = (t.gx + 0.5) * TILE;
        const ty = (t.gy + 0.5) * TILE;
        if (Math.hypot(p.x - tx, p.y - ty) < p.radius + 12) {
          const partnerIdx = i % 2 === 0 ? i + 1 : i - 1;
          const dest = state.teleporters[partnerIdx];
          if (dest) {
            p.x = (dest.gx + 0.5) * TILE;
            p.y = (dest.gy + 0.5) * TILE;
            p.teleportCooldown = 1.0;
            audio.teleport();
          }
          break;
        }
      }
    }

    // Camera follow
    const mapW = state.map.cols * TILE;
    const mapH = state.map.rows * TILE;
    state.camera.x = Math.max(0, Math.min(mapW - canvas.width, p.x - canvas.width / 2));
    state.camera.y = Math.max(0, Math.min(mapH - canvas.height, p.y - canvas.height / 2));

    // Item pickups
    for (const item of state.items) {
      if (item.collected) continue;
      if (Math.hypot(p.x - item.x, p.y - item.y) < p.radius + 14) {
        item.collected = true;
        if (item.type === "keycard") {
          state.keysCollected += 1;
          state.score += 150;
          audio.pickupKeycard();
        } else if (item.type === "battery") {
          p.battery = Math.min(p.maxBattery, p.battery + 45);
          state.score += 50;
          audio.pickupItem();
        } else if (item.type === "medkit") {
          p.hp = Math.min(p.maxHp, p.hp + 35);
          state.score += 50;
          audio.pickupItem();
        }
        updateHud();
      }
    }

    // Exit door check
    const exitX = (state.map.exitTile.x + 0.5) * TILE;
    const exitY = (state.map.exitTile.y + 0.5) * TILE;
    if (
      state.keysCollected >= state.keysTotal &&
      Math.hypot(p.x - exitX, p.y - exitY) < p.radius + 18
    ) {
      audio.levelClear();
      state.score += 500;
      unlockNextLevel(state.levelIndex);
      if (state.levelIndex + 1 >= LEVEL_DEFS.length) {
        showVictory();
      } else {
        showLevelTransition(state.levelIndex + 1);
      }
      return;
    }

    // Enemy AI
    let closestEnemyDist = Infinity;
    for (const e of state.enemies) {
      const dist = Math.hypot(p.x - e.x, p.y - e.y);
      if (dist < closestEnemyDist) closestEnemyDist = dist;

      const noiseRadius = p.sprinting ? 260 : 75;
      const effectiveSight = p.flashlightOn ? e.sight * 1.15 : e.sight;
      const canSee = dist < effectiveSight && hasLineOfSight(e.x, e.y, p.x, p.y);
      const canHear = dist < noiseRadius;

      if (canSee || canHear) {
        e.alerted = true;
        e.alertTimer = 2.5;
        e.lastSeen = { x: p.x, y: p.y };
      } else if (e.alertTimer > 0) {
        e.alertTimer -= dt;
        if (e.alertTimer <= 0) {
          e.alerted = false;
          e.lastSeen = null;
        }
      }

      if (e.alerted && e.lastSeen) {
        const targetX = canSee || canHear ? p.x : e.lastSeen.x;
        const targetY = canSee || canHear ? p.y : e.lastSeen.y;
        e.angle = Math.atan2(targetY - e.y, targetX - e.x);
        moveWithCollision(
          e,
          Math.cos(e.angle) * e.speed * dt,
          Math.sin(e.angle) * e.speed * dt
        );
        if (!canSee && !canHear && Math.hypot(targetX - e.x, targetY - e.y) < 12) {
          e.alerted = false;
          e.alertTimer = 0;
          e.lastSeen = null;
        }
      } else {
        e.patrolTimer -= dt;
        if (e.patrolTimer <= 0) {
          e.angle += (Math.random() - 0.5) * 2.2;
          e.patrolTimer = 1.4 + Math.random() * 1.8;
        }
        const prevX = e.x;
        const prevY = e.y;
        moveWithCollision(
          e,
          Math.cos(e.angle) * (e.speed * 0.45) * dt,
          Math.sin(e.angle) * (e.speed * 0.45) * dt
        );
        if (Math.hypot(e.x - prevX, e.y - prevY) < 0.2) {
          e.angle += Math.PI * 0.65 + (Math.random() - 0.5) * 0.5;
        }
      }

      // Damage player on contact
      if (dist < p.radius + e.radius && p.invulnTimer <= 0) {
        p.hp = Math.max(0, p.hp - e.damage);
        p.invulnTimer = 1.0;
        state.damageFlash = 1.0;
        audio.hurt();
        updateHud();
        if (p.hp <= 0) {
          showGameOver(`Eliminated by a ${e.type.toUpperCase()} in ${LEVEL_DEFS[state.levelIndex].name}.`);
          return;
        }
      }
    }

    // Heartbeat audio when enemy is close
    if (closestEnemyDist < 260) {
      audio.heartbeat(nowMs, 1 - closestEnemyDist / 260);
    }

    updateHudBars();
  }

  // =========================================================================
  // 7. RENDERING
  // =========================================================================
  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!state.map || !state.player) return;

    const cam = state.camera;
    const p = state.player;

    ctx.save();
    ctx.translate(-cam.x, -cam.y);

    // Draw visible tiles
    const startCol = Math.max(0, Math.floor(cam.x / TILE));
    const endCol = Math.min(state.map.cols - 1, Math.ceil((cam.x + canvas.width) / TILE));
    const startRow = Math.max(0, Math.floor(cam.y / TILE));
    const endRow = Math.min(state.map.rows - 1, Math.ceil((cam.y + canvas.height) / TILE));

    for (let y = startRow; y <= endRow; y++) {
      for (let x = startCol; x <= endCol; x++) {
        const px = x * TILE;
        const py = y * TILE;
        if (state.map.grid[y][x] === 1) {
          ctx.fillStyle = "#141824";
          ctx.fillRect(px, py, TILE, TILE);
          ctx.strokeStyle = "#1e2436";
          ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
        } else {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#0c0f16" : "#0e121a";
          ctx.fillRect(px, py, TILE, TILE);
        }
      }
    }

    // Draw Mud / Speed Obstacles
    for (const m of state.mudTiles) {
      ctx.fillStyle = "rgba(68, 48, 30, 0.78)";
      ctx.fillRect(m.gx * TILE + 2, m.gy * TILE + 2, TILE - 4, TILE - 4);
    }

    // Draw Lasers
    for (const l of state.lasers) {
      const lx = l.gx * TILE;
      const ly = l.gy * TILE;
      if (l.active) {
        ctx.fillStyle = "rgba(239, 68, 68, 0.25)";
        ctx.fillRect(lx, ly, TILE, TILE);
        ctx.strokeStyle = "#ff3b3b";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(lx + 4, ly + TILE / 2);
        ctx.lineTo(lx + TILE - 4, ly + TILE / 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = "rgba(239, 68, 68, 0.25)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(lx + 4, ly + TILE / 2);
        ctx.lineTo(lx + TILE - 4, ly + TILE / 2);
        ctx.stroke();
      }
    }

    // Draw Moving Gates
    for (const g of state.gates) {
      const gx = g.gx * TILE;
      const gy = g.gy * TILE;
      ctx.fillStyle = g.closed ? "rgba(217, 56, 58, 0.72)" : "rgba(56, 184, 124, 0.16)";
      ctx.fillRect(gx + 2, gy + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = g.closed ? "#ff6b6b" : "#38b87c";
      ctx.lineWidth = 2;
      ctx.strokeRect(gx + 2, gy + 2, TILE - 4, TILE - 4);
    }

    // Draw Teleporters
    for (const t of state.teleporters) {
      const tx = (t.gx + 0.5) * TILE;
      const ty = (t.gy + 0.5) * TILE;
      ctx.strokeStyle = "#a855f7";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx, ty, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(168, 85, 247, 0.25)";
      ctx.fill();
    }

    // Draw Checkpoints
    for (const cp of state.checkpoints) {
      const cx = (cp.gx + 0.5) * TILE;
      const cy = (cp.gy + 0.5) * TILE;
      ctx.strokeStyle = cp.activated ? "#38b87c" : "#60a5fa";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = cp.activated ? "rgba(56, 184, 124, 0.35)" : "rgba(96, 165, 250, 0.2)";
      ctx.fill();
    }

    // Draw Exit Door
    const exitX = state.map.exitTile.x * TILE;
    const exitY = state.map.exitTile.y * TILE;
    const exitUnlocked = state.keysCollected >= state.keysTotal;
    ctx.fillStyle = exitUnlocked ? "rgba(56, 184, 124, 0.25)" : "rgba(217, 56, 58, 0.2)";
    ctx.fillRect(exitX + 4, exitY + 4, TILE - 8, TILE - 8);
    ctx.strokeStyle = exitUnlocked ? "#38b87c" : "#d9383a";
    ctx.lineWidth = 2;
    ctx.strokeRect(exitX + 4, exitY + 4, TILE - 8, TILE - 8);
    ctx.fillStyle = exitUnlocked ? "#38b87c" : "#d9383a";
    ctx.font = "bold 10px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(exitUnlocked ? "EXIT" : "LOCKED", exitX + TILE / 2, exitY + TILE / 2 + 4);

    // Draw Items (with smooth bobbing animation)
    const pulse = Math.sin(performance.now() * 0.006);
    for (const item of state.items) {
      if (item.collected) continue;
      const iy = item.y + pulse * 2.5;
      if (item.type === "keycard") {
        // Ground shadow
        ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
        ctx.beginPath();
        ctx.ellipse(item.x, item.y + 10, 9 - pulse * 1.2, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Warm metallic glow
        const keyGlow = ctx.createRadialGradient(item.x, iy, 2, item.x, iy, 18);
        keyGlow.addColorStop(0, "rgba(251, 191, 36, 0.32)");
        keyGlow.addColorStop(1, "rgba(251, 191, 36, 0)");
        ctx.fillStyle = keyGlow;
        ctx.beginPath();
        ctx.arc(item.x, iy, 18, 0, Math.PI * 2);
        ctx.fill();

        // Metallic key gradient
        const metal = ctx.createLinearGradient(item.x - 10, iy - 6, item.x + 10, iy + 6);
        metal.addColorStop(0, "#fef08a");
        metal.addColorStop(0.45, "#f59e0b");
        metal.addColorStop(1, "#92400e");
        ctx.fillStyle = metal;
        ctx.strokeStyle = "#78350f";
        ctx.lineWidth = 1;

        // Key bow (ring)
        ctx.beginPath();
        ctx.arc(item.x - 6, iy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#0c0f16";
        ctx.beginPath();
        ctx.arc(item.x - 6, iy, 2, 0, Math.PI * 2);
        ctx.fill();

        // Key shaft & teeth
        ctx.fillStyle = metal;
        ctx.fillRect(item.x - 1, iy - 1.5, 11, 3);
        ctx.fillRect(item.x + 5, iy + 1.5, 2, 3);
        ctx.fillRect(item.x + 8, iy + 1.5, 2, 4);
      } else if (item.type === "battery") {
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(item.x - 6, iy - 8, 12, 16);
        ctx.fillStyle = "#e0f2fe";
        ctx.fillRect(item.x - 3, iy - 11, 6, 3);
      } else if (item.type === "medkit") {
        ctx.fillStyle = "#ef4444";
        ctx.fillRect(item.x - 8, iy - 8, 16, 16);
        ctx.fillStyle = "#fff";
        ctx.fillRect(item.x - 2, iy - 5, 4, 10);
        ctx.fillRect(item.x - 5, iy - 2, 10, 4);
      }
    }

    // Draw Enemies (detailed horror silhouettes + animations)
    const nowSec = performance.now() * 0.001;
    for (let idx = 0; idx < state.enemies.length; idx++) {
      const e = state.enemies[idx];
      const stride = Math.sin(nowSec * (e.alerted ? 11 : 5) + idx * 1.7);
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.angle);

      // Horror aura
      const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, e.radius * 2.1);
      aura.addColorStop(0, e.alerted ? "rgba(217, 56, 58, 0.36)" : "rgba(0, 0, 0, 0.38)");
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 2.1, 0, Math.PI * 2);
      ctx.fill();

      if (e.type === "crawler") {
        // Animated skittering legs
        ctx.strokeStyle = "#9a3412";
        ctx.lineWidth = 2.2;
        for (let leg = -1; leg <= 1; leg += 2) {
          for (let k = -1; k <= 1; k++) {
            const swing = stride * 3 * (k % 2 === 0 ? 1 : -1);
            ctx.beginPath();
            ctx.moveTo(k * 4, leg * 5);
            ctx.lineTo(k * 7 + swing, leg * 14);
            ctx.stroke();
          }
        }
        ctx.fillStyle = "#c2410c";
        ctx.beginPath();
        ctx.ellipse(0, 0, e.radius + 2, e.radius - 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === "watcher") {
        // Cloaked floating silhouette
        ctx.fillStyle = "#3b0764";
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + stride * 0.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#a855f7";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        // Stalker: hunched shoulders + reaching claws
        ctx.strokeStyle = "#7f1d1d";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(2, -9);
        ctx.lineTo(e.radius + 5 + stride * 2, -6);
        ctx.moveTo(2, 9);
        ctx.lineTo(e.radius + 5 - stride * 2, 6);
        ctx.stroke();

        ctx.fillStyle = "#991b1b";
        ctx.beginPath();
        ctx.ellipse(-2, 0, e.radius - 1, e.radius + 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Glowing eyes
      ctx.fillStyle = e.alerted ? "#ffffff" : "#fca5a5";
      ctx.shadowColor = e.color;
      ctx.shadowBlur = e.alerted ? 10 : 5;
      ctx.fillRect(5, -5, 4, 3);
      ctx.fillRect(5, 2, 4, 3);
      ctx.shadowBlur = 0;
      ctx.restore();
    }

    // Draw Player (patrol officer + horror-style flashlight beam)
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    // Subtle horror-style flashlight glow cone
    if (p.flashlightOn && p.battery > 0) {
      const beam = ctx.createRadialGradient(12, 0, 6, 12, 0, 220);
      beam.addColorStop(0, "rgba(255, 244, 214, 0.28)");
      beam.addColorStop(1, "rgba(255, 244, 214, 0)");
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.arc(8, 0, 220, -0.42, 0.42);
      ctx.closePath();
      ctx.fill();
    }

    const stepBob = Math.sin(p.walkPhase) * 1.6;
    const hitFlash = p.invulnTimer > 0 && Math.floor(p.invulnTimer * 12) % 2 === 0;

    // Shoulders / tactical vest
    ctx.fillStyle = hitFlash ? "#fca5a5" : "#1e3a5f";
    ctx.beginPath();
    ctx.ellipse(-1, stepBob * 0.4, 10, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Flashlight arm
    ctx.fillStyle = "#334155";
    ctx.fillRect(4, 5, 11, 4);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(13, 5, 4, 4);

    // Head / patrol cap
    ctx.fillStyle = hitFlash ? "#fecaca" : "#60a5fa";
    ctx.beginPath();
    ctx.arc(1, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(4, -5, 5, 10);

    ctx.restore();

    ctx.restore();

    // Arena is kept fully bright (no darkness or flashlight overlay)

    // Damage red vignette
    if (state.damageFlash > 0) {
      ctx.fillStyle = `rgba(217, 56, 58, ${state.damageFlash * 0.35})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  // =========================================================================
  // 8. HUD & SCREEN MANAGEMENT
  // =========================================================================
  function hideAllScreens() {
    Object.values(screens).forEach((s) => s.classList.add("hidden"));
  }

  function updateHud() {
    const def = LEVEL_DEFS[state.levelIndex];
    hudLevel.textContent = state.levelIndex + 1;
    hudLocation.textContent = def.name;
    if (state.keysCollected >= state.keysTotal) {
      hudObjective.textContent = "EXIT UNLOCKED — REACH THE DOOR";
      hudObjective.classList.add("ready");
    } else {
      hudObjective.textContent = `KEYCARDS: ${state.keysCollected} / ${state.keysTotal}`;
      hudObjective.classList.remove("ready");
    }
    updateHudBars();
  }

  function formatTime(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const m = String(Math.floor(totalSec / 60)).padStart(2, "0");
    const s = String(totalSec % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function updateHudBars() {
    if (!state.player) return;
    barHp.style.width = `${(state.player.hp / state.player.maxHp) * 100}%`;
    barBat.style.width = `${(state.player.battery / state.player.maxBattery) * 100}%`;
    barStm.style.width = `${(state.player.stamina / state.player.maxStamina) * 100}%`;
    if (hudScore) hudScore.textContent = state.score;
    if (hudTimer) hudTimer.textContent = formatTime(state.timeLeft * 1000);
    if (hudStatus) {
      const anyAlerted = state.enemies.some((e) => e.alerted);
      hudStatus.textContent = anyAlerted ? "DANGER!" : "STEALTH";
      hudStatus.classList.toggle("danger", anyAlerted);
    }
  }

  function showLevelTransition(index) {
    state.mode = "transition";
    state.levelIndex = index;
    const def = LEVEL_DEFS[index];
    transitionTag.textContent = `LEVEL ${index + 1} OF ${LEVEL_DEFS.length}`;
    transitionTitle.textContent = def.name;
    transitionDesc.textContent = def.desc;
    hideAllScreens();
    screens.level.classList.remove("hidden");
  }

  function showGameOver(reason) {
    state.mode = "gameover";
    state.totalDeaths += 1;
    audio.gameOver();
    gameoverReason.textContent = reason;
    hideAllScreens();
    screens.gameover.classList.remove("hidden");
  }

  function showVictory() {
    state.mode = "victory";
    const elapsedSec = Math.round((performance.now() - state.startTime) / 1000);
    victoryStats.textContent = `Score: ${state.score}  |  Time: ${elapsedSec}s  |  Deaths: ${state.totalDeaths}`;
    hideAllScreens();
    hud.classList.add("hidden");
    screens.victory.classList.remove("hidden");
  }

  // =========================================================================
  // 9. INPUT & BUTTON LISTENERS
  // =========================================================================
  window.addEventListener("keydown", (e) => {
    state.keys[e.code] = true;
    if (e.code === "KeyF" && state.mode === "playing") {
      if (state.player.battery > 0) {
        state.player.flashlightOn = !state.player.flashlightOn;
        audio.click();
      }
    }
    if ((e.code === "KeyP" || e.code === "Escape") && (state.mode === "playing" || state.mode === "paused")) {
      if (state.mode === "playing") {
        state.mode = "paused";
        screens.pause.classList.remove("hidden");
      } else {
        state.mode = "playing";
        screens.pause.classList.add("hidden");
      }
    }
    if (e.code === "KeyM") {
      audio.toggleMute();
    }
  });

  window.addEventListener("keyup", (e) => {
    state.keys[e.code] = false;
  });

  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    state.mouse.x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    state.mouse.y = ((e.clientY - rect.top) / rect.height) * canvas.height;
  });

  canvas.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    if (state.mode === "playing" && state.player.battery > 0) {
      state.player.flashlightOn = !state.player.flashlightOn;
      audio.click();
    }
  });

  const STORAGE_KEY = "patrol_horror_unlocked";

  function getUnlockedLevel() {
    const saved = parseInt(localStorage.getItem(STORAGE_KEY) || "1", 10);
    return Number.isFinite(saved) ? Math.max(1, Math.min(LEVEL_DEFS.length, saved)) : 1;
  }

  function unlockNextLevel(completedIndex) {
    const nextLevel = Math.min(LEVEL_DEFS.length, completedIndex + 2);
    if (nextLevel > getUnlockedLevel()) {
      localStorage.setItem(STORAGE_KEY, String(nextLevel));
    }
  }

  function showLevelSelect() {
    const unlockedUpTo = getUnlockedLevel();
    levelGrid.innerHTML = "";
    LEVEL_DEFS.forEach((def, idx) => {
      const isUnlocked = idx + 1 <= unlockedUpTo;
      const card = document.createElement("div");
      card.className = `level-card ${isUnlocked ? "unlocked" : "locked"}`;

      const shortName = def.name.split("—")[1]?.trim() || def.name;
      const statusText = isUnlocked ? "UNLOCKED" : "🔒 LOCKED";

      card.innerHTML = `
        <span class="lvl-num">LEVEL ${String(idx + 1).padStart(2, "0")}</span>
        <span class="lvl-name" title="${shortName}">${shortName}</span>
        <span class="lvl-status">${statusText}</span>
        <button class="lvl-play-btn" ${isUnlocked ? "" : "disabled"}>${isUnlocked ? "PLAY" : "LOCKED"}</button>
      `;

      if (isUnlocked) {
        card.querySelector(".lvl-play-btn").addEventListener("click", () => {
          audio.init();
          state.totalDeaths = 0;
          state.startTime = performance.now();
          showLevelTransition(idx);
        });
      }

      levelGrid.appendChild(card);
    });
    hideAllScreens();
    screens.levelSelect.classList.remove("hidden");
  }

  document.getElementById("btn-start").addEventListener("click", () => {
    audio.init();
    showLevelSelect();
  });

  document.getElementById("btn-quit").addEventListener("click", () => {
    hideAllScreens();
    screens.quitConfirm.classList.remove("hidden");
  });

  document.getElementById("btn-quit-no").addEventListener("click", () => {
    hideAllScreens();
    screens.start.classList.remove("hidden");
  });

  document.getElementById("btn-quit-yes").addEventListener("click", () => {
    window.close();
    document.getElementById("quit-confirm-text").textContent = "Session ended. You may close this browser tab.";
    document.getElementById("quit-confirm-actions").classList.add("hidden");
  });

  document.getElementById("btn-back-home").addEventListener("click", () => {
    hideAllScreens();
    screens.start.classList.remove("hidden");
    state.mode = "start";
  });

  document.getElementById("btn-next-level").addEventListener("click", () => {
    audio.init();
    loadLevel(state.levelIndex);
    hideAllScreens();
    hud.classList.remove("hidden");
    state.mode = "playing";
  });

  document.getElementById("btn-resume").addEventListener("click", () => {
    hideAllScreens();
    state.mode = "playing";
  });

  document.getElementById("btn-restart-level").addEventListener("click", () => {
    loadLevel(state.levelIndex);
    hideAllScreens();
    state.mode = "playing";
  });

  document.getElementById("btn-retry").addEventListener("click", () => {
    loadLevel(state.levelIndex);
    hideAllScreens();
    state.mode = "playing";
  });

  document.getElementById("btn-menu").addEventListener("click", () => {
    hideAllScreens();
    hud.classList.add("hidden");
    screens.start.classList.remove("hidden");
    state.mode = "start";
  });

  document.getElementById("btn-play-again").addEventListener("click", () => {
    state.totalDeaths = 0;
    state.startTime = performance.now();
    showLevelTransition(0);
  });

  btnMute.addEventListener("click", () => {
    audio.init();
    audio.toggleMute();
  });

  // =========================================================================
  // 10. MAIN ANIMATION LOOP
  // =========================================================================
  function loop(now) {
    const dt = Math.min(0.05, (now - state.lastTime) / 1000);
    state.lastTime = now;

    update(dt, now);
    render();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame((now) => {
    state.lastTime = now;
    loop(now);
  });
})();
