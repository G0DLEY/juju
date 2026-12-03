import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const container = document.querySelector("#game-container");
const countdown = document.querySelector("#countdown");
const countdownValue = document.querySelector("#countdown-value");
const raceMessage = document.querySelector("#race-message");
const loadingMessage = document.querySelector("#loading-message");
const ui = {
  lap: document.querySelector("#lap-number"),
  lapProgress: document.querySelector("#lap-progress"),
  position: document.querySelector("#position-number"),
  fieldSize: document.querySelector("#field-size"),
  speed: document.querySelector("#speed-number"),
  gear: document.querySelector("#gear-number"),
  timer: document.querySelector("#race-timer"),
};

const THREE_UP = new THREE.Vector3(0, 1, 0);
const TRACK_WIDTH = 17;
const TOTAL_LAPS = 3;
const SAMPLE_COUNT = 700;
const MAX_SPEED = 67;
const keys = new Set();
const clock = new THREE.Clock();

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ccfdd);
scene.fog = new THREE.Fog(0x9ccfdd, 180, 640);

const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1200);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
container.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xe4f6ff, 0x536d43, 2.1));
const sun = new THREE.DirectionalLight(0xfff0d0, 2.6);
sun.position.set(-110, 150, 70);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -190;
sun.shadow.camera.right = 190;
sun.shadow.camera.top = 190;
sun.shadow.camera.bottom = -190;
sun.shadow.bias = -0.00015;
scene.add(sun);

const route = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-15, 0, 113),
  new THREE.Vector3(49, 0, 105),
  new THREE.Vector3(105, 0, 73),
  new THREE.Vector3(128, 0, 22),
  new THREE.Vector3(109, 0, -30),
  new THREE.Vector3(66, 0, -74),
  new THREE.Vector3(8, 0, -94),
  new THREE.Vector3(-55, 0, -88),
  new THREE.Vector3(-109, 0, -55),
  new THREE.Vector3(-128, 0, -4),
  new THREE.Vector3(-105, 0, 47),
  new THREE.Vector3(-67, 0, 91),
], true, "centripetal");

const samples = [];
const cumulative = [0];
for (let i = 0; i <= SAMPLE_COUNT; i += 1) {
  const t = i / SAMPLE_COUNT;
  const point = route.getPointAt(t);
  const tangent = route.getTangentAt(t).normalize();
  const side = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
  samples.push({ t, point, tangent, side });
  if (i > 0) cumulative.push(cumulative[i - 1] + point.distanceTo(samples[i - 1].point));
}
const trackLength = cumulative[cumulative.length - 1];

function routeAtDistance(distance) {
  const wrapped = ((distance % trackLength) + trackLength) % trackLength;
  let low = 0;
  let high = SAMPLE_COUNT;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (cumulative[middle] < wrapped) low = middle + 1;
    else high = middle;
  }
  const index = Math.max(1, low);
  const span = cumulative[index] - cumulative[index - 1] || 1;
  const blend = (wrapped - cumulative[index - 1]) / span;
  const a = samples[index - 1];
  const b = samples[index];
  return {
    point: a.point.clone().lerp(b.point, blend),
    tangent: a.tangent.clone().lerp(b.tangent, blend).normalize(),
    side: a.side.clone().lerp(b.side, blend).normalize(),
    distance: wrapped,
  };
}

function buildStrip(name, halfWidth, height, material) {
  const vertices = [];
  const indices = [];
  for (const sample of samples) {
    for (const sideAmount of [-halfWidth, halfWidth]) {
      vertices.push(
        sample.point.x + sample.side.x * sideAmount,
        height,
        sample.point.z + sample.side.z * sideAmount,
      );
    }
  }
  for (let i = 0; i < SAMPLE_COUNT; i += 1) {
    const a = i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function addRoadMarkings() {
  const stripeMaterial = new THREE.MeshStandardMaterial({ color: 0xf3eed9, roughness: 0.8 });
  const centerMaterial = new THREE.MeshStandardMaterial({ color: 0xe9e5d3, roughness: 0.8 });
  const stripeGeometry = new THREE.BoxGeometry(0.18, 0.035, 2.3);
  const centerGeometry = new THREE.BoxGeometry(0.16, 0.035, 4.2);
  for (let i = 0; i < SAMPLE_COUNT; i += 1) {
    const sample = samples[i];
    for (const edge of [-1, 1]) {
      const marker = new THREE.Mesh(stripeGeometry, stripeMaterial);
      marker.position.set(sample.point.x + sample.side.x * (TRACK_WIDTH * 0.43), 0.045, sample.point.z + sample.side.z * (TRACK_WIDTH * 0.43));
      marker.rotation.y = Math.atan2(sample.tangent.x, sample.tangent.z);
      marker.receiveShadow = true;
      scene.add(marker);
    }
    if (i % 15 === 0) {
      const dash = new THREE.Mesh(centerGeometry, centerMaterial);
      dash.position.set(sample.point.x, 0.046, sample.point.z);
      dash.rotation.y = Math.atan2(sample.tangent.x, sample.tangent.z);
      scene.add(dash);
    }
  }
}

function addBarriers() {
  const concrete = new THREE.MeshStandardMaterial({ color: 0xddd8c7, roughness: 0.82 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc8443b, roughness: 0.72 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf4eee0, roughness: 0.72 });
  const blockGeo = new THREE.BoxGeometry(2.2, 0.92, 0.72);
  const railGeo = new THREE.BoxGeometry(2.25, 0.26, 0.66);
  for (let i = 0; i < SAMPLE_COUNT; i += 6) {
    const sample = samples[i];
    for (const edge of [-1, 1]) {
      const offset = edge * (TRACK_WIDTH / 2 + 1.65);
      const x = sample.point.x + sample.side.x * offset;
      const z = sample.point.z + sample.side.z * offset;
      const block = new THREE.Mesh(blockGeo, concrete);
      block.position.set(x, 0.49, z);
      block.rotation.y = Math.atan2(sample.tangent.x, sample.tangent.z);
      block.receiveShadow = true;
      block.castShadow = true;
      scene.add(block);
      const cap = new THREE.Mesh(railGeo, (Math.floor(i / 6) % 2) === 0 ? red : white);
      cap.position.set(x, 1.06, z);
      cap.rotation.y = block.rotation.y;
      scene.add(cap);
    }
  }
}

function addTreesAndTrackside() {
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x76513a, roughness: 1 });
  const foliageMaterials = [
    new THREE.MeshStandardMaterial({ color: 0x286548, roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: 0x39784d, roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: 0x1d583d, roughness: 1 }),
  ];
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.2, 7);
  const crownGeo = new THREE.ConeGeometry(2.4, 5.2, 7);
  for (let i = 0; i < 74; i += 1) {
    const sample = samples[Math.floor((i / 74) * SAMPLE_COUNT)];
    const edge = i % 2 === 0 ? 1 : -1;
    const offset = edge * (TRACK_WIDTH / 2 + 13 + (i % 4) * 2.5);
    const x = sample.point.x + sample.side.x * offset;
    const z = sample.point.z + sample.side.z * offset;
    const scale = 0.78 + (i % 5) * 0.11;
    const trunk = new THREE.Mesh(trunkGeo, trunkMaterial);
    trunk.position.set(x, 1.55 * scale, z);
    trunk.scale.setScalar(scale);
    trunk.castShadow = true;
    scene.add(trunk);
    const crown = new THREE.Mesh(crownGeo, foliageMaterials[i % foliageMaterials.length]);
    crown.position.set(x, 5.1 * scale, z);
    crown.scale.setScalar(scale);
    crown.castShadow = true;
    scene.add(crown);
  }

  const poleMaterial = new THREE.MeshStandardMaterial({ color: 0x35434a, metalness: 0.55, roughness: 0.55 });
  const lampMaterial = new THREE.MeshStandardMaterial({ color: 0xfff0b0, emissive: 0xffd66b, emissiveIntensity: 2.2 });
  const poleGeo = new THREE.CylinderGeometry(0.12, 0.18, 8, 8);
  for (let i = 0; i < 18; i += 1) {
    const sample = samples[Math.floor((i / 18) * SAMPLE_COUNT)];
    const edge = i % 2 === 0 ? -1 : 1;
    const offset = edge * (TRACK_WIDTH / 2 + 8.5);
    const x = sample.point.x + sample.side.x * offset;
    const z = sample.point.z + sample.side.z * offset;
    const pole = new THREE.Mesh(poleGeo, poleMaterial);
    pole.position.set(x, 4, z);
    pole.castShadow = true;
    scene.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.14, 0.14), poleMaterial);
    arm.position.set(x + sample.side.x * -edge * 1.15, 7.65, z + sample.side.z * -edge * 1.15);
    arm.rotation.y = Math.atan2(sample.tangent.x, sample.tangent.z);
    scene.add(arm);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.18, 0.4), lampMaterial);
    lamp.position.set(arm.position.x, 7.5, arm.position.z);
    scene.add(lamp);
  }
}

function makeCar(color, isPlayer = false) {
  const car = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.48, roughness: 0.27 });
  const darkPaint = new THREE.MeshStandardMaterial({ color: 0x18242c, metalness: 0.35, roughness: 0.42 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x172b37, metalness: 0.35, roughness: 0.2 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 0.92 });
  const rim = new THREE.MeshStandardMaterial({ color: 0xb9c4c0, metalness: 0.8, roughness: 0.3 });
  const headlight = new THREE.MeshStandardMaterial({ color: 0xfff2c9, emissive: 0xffdf8c, emissiveIntensity: 1.15 });
  const taillight = new THREE.MeshStandardMaterial({ color: 0xb3211c, emissive: 0xff1a10, emissiveIntensity: 0.7 });

  function part(geometry, material, position, castShadow = true) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    car.add(mesh);
    return mesh;
  }

  part(new THREE.BoxGeometry(2.16, 0.58, 4.35), paint, [0, 0.83, 0]);
  part(new THREE.BoxGeometry(1.86, 0.2, 1.12), paint, [0, 0.66, 1.62]);
  part(new THREE.BoxGeometry(1.95, 0.67, 2.03), glass, [0, 1.38, -0.18]);
  part(new THREE.BoxGeometry(0.08, 0.61, 1.98), darkPaint, [0, 1.39, -0.18]);
  part(new THREE.BoxGeometry(2.35, 0.13, 0.25), darkPaint, [0, 1.43, -2.04]);
  part(new THREE.BoxGeometry(2.16, 0.2, 0.28), paint, [0, 0.67, -2.03]);

  for (const x of [-1.12, 1.12]) {
    for (const z of [-1.42, 1.42]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.32, 16), rubber);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.53, z);
      wheel.castShadow = true;
      car.add(wheel);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.34, 12), rim);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(x, 0.53, z);
      car.add(hub);
    }
  }
  for (const x of [-0.73, 0.73]) {
    part(new THREE.BoxGeometry(0.42, 0.14, 0.12), headlight, [x, 0.92, 2.22], false);
    part(new THREE.BoxGeometry(0.42, 0.14, 0.12), taillight, [x, 0.92, -2.21], false);
  }
  if (isPlayer) {
    part(new THREE.BoxGeometry(0.15, 0.035, 3.65), new THREE.MeshStandardMaterial({ color: 0xf7f5e9, roughness: 0.5 }), [0, 1.135, 0.04], false);
    const glow = new THREE.PointLight(0x55d7ff, 0.8, 4);
    glow.position.set(0, 2.2, 0);
    car.add(glow);
  }
  scene.add(car);
  return car;
}

function nearestRouteDistance(position) {
  let closest = 0;
  let best = Infinity;
  for (let i = 0; i < SAMPLE_COUNT; i += 1) {
    const dx = position.x - samples[i].point.x;
    const dz = position.z - samples[i].point.z;
    const distanceSquared = dx * dx + dz * dz;
    if (distanceSquared < best) {
      best = distanceSquared;
      closest = i;
    }
  }
  return cumulative[closest];
}

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(1200, 1200),
  new THREE.MeshStandardMaterial({ color: 0x60976c, roughness: 1 }),
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.18;
ground.receiveShadow = true;
scene.add(ground);

buildStrip("Asphalt circuit", TRACK_WIDTH / 2, 0, new THREE.MeshStandardMaterial({ color: 0x343b3c, roughness: 0.92, metalness: 0.02 }));
buildStrip("Runoff shoulders", TRACK_WIDTH / 2 + 3.1, -0.035, new THREE.MeshStandardMaterial({ color: 0xbab9a8, roughness: 1, side: THREE.DoubleSide }));
addRoadMarkings();
addBarriers();
addTreesAndTrackside();

// The start/finish line sits across the route at the initial grid position.
const start = routeAtDistance(0);
const startLine = new THREE.Mesh(
  new THREE.BoxGeometry(TRACK_WIDTH - 0.5, 0.05, 2.2),
  new THREE.MeshStandardMaterial({ color: 0xf1f0df, roughness: 0.9 }),
);
startLine.position.set(start.point.x, 0.055, start.point.z);
startLine.rotation.y = Math.atan2(start.tangent.x, start.tangent.z);
scene.add(startLine);
for (let i = 0; i < 10; i += 1) {
  const tile = new THREE.Mesh(
    new THREE.BoxGeometry((TRACK_WIDTH - 0.5) / 10, 0.057, 1.1),
    new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0x202629 : 0xf7f4e8 }),
  );
  tile.position.set(start.point.x + start.side.x * (-TRACK_WIDTH / 2 + 0.85 + i * 1.63), 0.057, start.point.z + start.side.z * (-TRACK_WIDTH / 2 + 0.85 + i * 1.63));
  tile.rotation.y = startLine.rotation.y;
  scene.add(tile);
}

const player = {
  mesh: makeCar(0xe2ff39, true),
  speed: 0,
  heading: 0,
  routeDistance: 24,
  previousDistance: 24,
  lap: 1,
  finished: false,
};
const playerStart = routeAtDistance(player.routeDistance);
player.mesh.position.copy(playerStart.point);
player.mesh.position.y = 0.1;
player.heading = Math.atan2(playerStart.tangent.x, playerStart.tangent.z);
player.mesh.rotation.y = player.heading;

const opponents = [
  { color: 0xf24f42, speed: 48, offset: -3.4, distance: player.routeDistance - 15, mesh: null },
  { color: 0x35b9e8, speed: 51, offset: 3.4, distance: player.routeDistance - 29, mesh: null },
  { color: 0xa77bff, speed: 46, offset: -3.4, distance: player.routeDistance - 44, mesh: null },
].map((driver) => {
  driver.mesh = makeCar(driver.color);
  return driver;
});

for (const driver of opponents) {
  const spot = routeAtDistance(driver.distance);
  driver.mesh.position.set(spot.point.x + spot.side.x * driver.offset, 0.1, spot.point.z + spot.side.z * driver.offset);
  driver.mesh.rotation.y = Math.atan2(spot.tangent.x, spot.tangent.z);
}
ui.fieldSize.textContent = String(opponents.length + 1).padStart(2, "0");

function resize() {
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}
window.addEventListener("resize", resize);
resize();

function getSteering() {
  return Number(keys.has("ArrowRight") || keys.has("d") || keys.has("D")) -
    Number(keys.has("ArrowLeft") || keys.has("a") || keys.has("A"));
}

function updatePlayer(delta) {
  const accelerating = keys.has("ArrowUp") || keys.has("w") || keys.has("W");
  const braking = keys.has("ArrowDown") || keys.has("s") || keys.has("S");
  const handbrake = keys.has(" ");
  const steer = getSteering();
  if (accelerating) player.speed += 27 * delta;
  if (braking) player.speed -= (player.speed > 0 ? 48 : 19) * delta;
  if (!accelerating && !braking) player.speed *= Math.exp(-0.19 * delta);
  if (handbrake) player.speed *= Math.exp(-1.6 * delta);
  player.speed = THREE.MathUtils.clamp(player.speed, -12, MAX_SPEED);

  const speedRatio = Math.min(Math.abs(player.speed) / 18, 1);
  player.heading += steer * (0.32 + speedRatio * 0.9) * delta * (player.speed >= 0 ? 1 : -1);
  const forward = new THREE.Vector3(Math.sin(player.heading), 0, Math.cos(player.heading));
  player.mesh.position.addScaledVector(forward, player.speed * delta);
  player.mesh.rotation.y = player.heading;

  const distance = nearestRouteDistance(player.mesh.position);
  const trackPoint = routeAtDistance(distance);
  const relative = new THREE.Vector3().subVectors(player.mesh.position, trackPoint.point);
  const lateral = relative.dot(trackPoint.side);
  const absLateral = Math.abs(lateral);
  if (absLateral > TRACK_WIDTH * 0.43) player.speed *= Math.exp(-0.65 * delta);
  if (absLateral > TRACK_WIDTH / 2 + 0.35) {
    const safeOffset = Math.sign(lateral) * (TRACK_WIDTH / 2 + 0.15);
    player.mesh.position.x = trackPoint.point.x + trackPoint.side.x * safeOffset;
    player.mesh.position.z = trackPoint.point.z + trackPoint.side.z * safeOffset;
    player.speed *= -0.22;
    player.speed *= 0.78;
  }

  // Clamp contact between the player and each opponent with a soft arcade-style bounce.
  for (const rival of opponents) {
    const dx = player.mesh.position.x - rival.mesh.position.x;
    const dz = player.mesh.position.z - rival.mesh.position.z;
    const distanceBetween = Math.hypot(dx, dz);
    if (distanceBetween > 0 && distanceBetween < 2.75) {
      const push = (2.75 - distanceBetween) * 0.55;
      player.mesh.position.x += (dx / distanceBetween) * push;
      player.mesh.position.z += (dz / distanceBetween) * push;
      player.speed *= 0.78;
      rival.distance -= push * 0.15;
    }
  }
  player.routeDistance = distance;
  if (player.previousDistance > trackLength * 0.82 && distance < trackLength * 0.18) {
    player.lap += 1;
    if (player.lap > TOTAL_LAPS) player.finished = true;
  }
  player.previousDistance = distance;
}

function updateOpponents(delta) {
  for (const rival of opponents) {
    const targetSpeed = rival.speed * (Math.sin(rival.distance * 0.009 + rival.offset) > 0.88 ? 0.83 : 1);
    rival.distance += targetSpeed * delta;
    const spot = routeAtDistance(rival.distance);
    rival.mesh.position.set(
      spot.point.x + spot.side.x * rival.offset,
      0.1,
      spot.point.z + spot.side.z * rival.offset,
    );
    rival.mesh.rotation.y = Math.atan2(spot.tangent.x, spot.tangent.z);
  }
}

function updateCamera(delta) {
  const forward = new THREE.Vector3(Math.sin(player.heading), 0, Math.cos(player.heading));
  const desired = player.mesh.position.clone().addScaledVector(forward, -10.5);
  desired.y += 5.5;
  camera.position.lerp(desired, 1 - Math.exp(-3.2 * delta));
  const look = player.mesh.position.clone().addScaledVector(forward, 8);
  look.y += 1.1;
  camera.lookAt(look);
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${remainder.toFixed(1).padStart(4, "0")}`;
}

let countdownStart = performance.now();
let raceStarted = false;
let elapsed = 0;
let lastFrame = performance.now();
let messageTimeout = 0;

function updateUI() {
  const order = [
    { index: 0, progress: player.routeDistance + (player.lap - 1) * trackLength },
    ...opponents.map((rival, index) => ({ index: index + 1, progress: rival.distance })),
  ]
    .sort((a, b) => b.progress - a.progress);
  const position = order.findIndex((entry) => entry.index === 0) + 1;
  ui.position.textContent = String(position);
  ui.position.nextElementSibling.textContent = position === 1 ? "ST" : position === 2 ? "ND" : position === 3 ? "RD" : "TH";
  ui.lap.textContent = String(Math.min(player.lap, TOTAL_LAPS)).padStart(2, "0");
  ui.lapProgress.style.width = `${Math.max(0, Math.min(100, (player.routeDistance / trackLength) * 100))}%`;
  ui.speed.textContent = String(Math.round(Math.abs(player.speed) * 3.6)).padStart(3, "0");
  ui.gear.textContent = player.speed < 0 ? "R" : String(Math.max(1, Math.min(6, Math.floor(Math.abs(player.speed) / 11) + 1)));
  ui.timer.textContent = formatTime(elapsed);
}

function animate(now) {
  requestAnimationFrame(animate);
  const delta = Math.min((now - lastFrame) / 1000, 0.04);
  lastFrame = now;
  const countdownElapsed = (now - countdownStart) / 1000;

  if (!raceStarted) {
    const shown = Math.max(0, 3 - Math.floor(countdownElapsed));
    if (countdownElapsed < 3) {
      countdownValue.textContent = String(shown || 1);
    } else if (countdownElapsed < 3.75) {
      countdown.classList.add("go");
      countdownValue.textContent = "GO!";
      countdown.querySelector(".countdown-kicker").textContent = "GREEN LIGHT";
    } else {
      raceStarted = true;
      countdown.classList.add("is-hidden");
    }
  } else if (!player.finished) {
    elapsed += delta;
    updatePlayer(delta);
    updateOpponents(delta);
  } else {
    player.speed *= Math.exp(-1.1 * delta);
    updateOpponents(delta);
    raceMessage.textContent = "FINISH!";
    raceMessage.classList.add("visible");
  }

  updateCamera(delta);
  updateUI();
  renderer.render(scene, camera);
}

window.addEventListener("keydown", (event) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(event.key)) event.preventDefault();
  keys.add(event.key);
});
window.addEventListener("keyup", (event) => keys.delete(event.key));
window.addEventListener("blur", () => keys.clear());
document.querySelector("#restart-button").addEventListener("click", () => window.location.reload());

// A rendering error should be visible instead of leaving a blank game surface.
renderer.domElement.addEventListener("webglcontextlost", (event) => {
  event.preventDefault();
  loadingMessage.textContent = "GRAPHICS CONTEXT LOST — RELOAD TO CONTINUE";
  loadingMessage.style.display = "block";
});
loadingMessage.style.display = "none";
requestAnimationFrame(animate);
