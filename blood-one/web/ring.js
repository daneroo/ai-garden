// Real-time twin of ../films/qcic_ring.blood: same shape, same loop, same colors.
import * as THREE from "three";

export const TAU = Math.PI * 2;
const RIBBONS = 7;
export const LOOP_MS = 10_000; // six loops a minute: slow, calm breathing
export const EARTH_TILT = 23.44; // degrees
const TUBE = 1 / Math.sqrt(5); // outer radius = golden ratio squared x the hole's
const PINCH = 1 / RIBBONS;
const LIDS = 1 - 1 / (2 * RIBBONS);
const OUTER = 1.443;
const HALF_WIDTH = 0.104;
const CROWN = 1.1;
const EDGE = 0.02;
const STEPS = 200;
const FIT = OUTER / (1 + TUBE);
const GOLDEN_SQUARED = ((1 + Math.sqrt(5)) / 2) ** 2;
const BALL = ((1 - TUBE) * FIT) / GOLDEN_SQUARED; // to the hole as the hole is to the ring

const BLUE = new THREE.Color().setRGB(0.01, 0.04, 0.165);
const METAL = new THREE.Color().setRGB(0.72, 0.22, 0.07)
  .lerp(new THREE.Color().setRGB(0.92, 0.64, 0.25), 0.3);
const UNKNOWN = new THREE.Color().setRGB(0.09, 0.09, 0.1);

/** A canvas filling `host`, lit like the film, with the ring's `world` group in it. */
export function createStage(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.environment = studio(renderer);
  scene.add(keyLight());
  const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 50);
  const fit = () => {
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.position.z = 9 * Math.max(1, 1.05 / camera.aspect); // narrow screens: step back
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(fit).observe(host);
  fit();
  return { scene, play: (draw) => renderer.setAnimationLoop((now) => { draw(now); renderer.render(scene, camera); }) };
}

/** The steady loop at `x` (0..1): a slow turn, rocking by Earth's tilt, a pinch at each lean. */
export function calm(x) {
  return { flow: flowAt(x), pinch: 0.5 - 0.5 * Math.cos(2 * TAU * x), lean: EARTH_TILT * Math.sin(TAU * x) };
}

/** Two sevenths of a turn per loop: every ribbon ends where another one began. */
export function flowAt(loops) {
  return ((2 * TAU) / RIBBONS) * loops;
}

/** The ring. `alert` (0..1) grows a metal ball in the pupil, `unknown` turns everything gray. */
export function makeRing() {
  const bend = { uFlow: { value: 0 }, uAlmond: { value: 0 }, uLid: { value: 1 } };
  const enamel = () => bendable(new THREE.MeshPhysicalMaterial({
    color: BLUE, roughness: 0.57, clearcoat: 0.25, clearcoatRoughness: 0.37, side: THREE.DoubleSide,
  }), bend);
  const inside = (material) => { // the far ribbons, seen through the gaps, sit in shade
    const bendIt = material.onBeforeCompile;
    material.onBeforeCompile = (shader) => {
      bendIt(shader);
      shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>",
        "if (!gl_FrontFacing) outgoingLight *= 0.3;\n#include <opaque_fragment>");
    };
    return material;
  };
  const metal = (bent) => {
    const m = new THREE.MeshStandardMaterial({ color: METAL, metalness: 1, roughness: 0.34 });
    return bent ? bendable(m, bend) : m;
  };
  const shadow = bendable(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), bend);

  const bands = new THREE.Mesh(bandGeometry([...Array(RIBBONS).keys()]), inside(enamel()));
  const edges = new THREE.Mesh(edgeGeometry(), metal(true));
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), metal(false));
  const group = new THREE.Group();
  for (const mesh of [bands, edges]) {
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.customDepthMaterial = shadow;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  group.add(ball);

  function pose({ flow, pinch, lean, alert = 0, unknown = 0 }) {
    bend.uFlow.value = flow;
    bend.uAlmond.value = PINCH * pinch;
    bend.uLid.value = 1 - (1 - LIDS) * pinch;
    group.rotation.x = -THREE.MathUtils.degToRad(lean);
    bands.material.color.copy(BLUE).lerp(UNKNOWN, unknown);
    edges.material.color.copy(METAL).lerp(UNKNOWN, unknown);
    ball.visible = alert > 0.01;
    ball.scale.setScalar(Math.max(BALL * alert, 1e-4));
  }
  return { group, pose };
}

/** Turn the ring and pinch it into a slight eye on the GPU, so the mesh is built once. */
function bendable(material, uniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        uniform float uFlow, uAlmond, uLid;
        vec3 turned(vec3 p) {
          float c = cos(uFlow), s = sin(uFlow);
          return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
        }
        vec3 eyeScale(vec3 p) {
          float reach = p.x / ${OUTER};
          float rim = min(length(p.xy) / ${OUTER}, 1.0);
          float press = 1.0 - (1.0 - uLid) * (0.45 + 0.55 * rim);
          return vec3(1.0 + 0.22 * uAlmond, press * (1.0 - uAlmond * reach * reach), press);
        }`)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
        {
          vec3 p = turned(position), n = turned(objectNormal), e = eyeScale(p);
          float slope = -2.0 * uAlmond * p.x * p.y * e.z / ${OUTER * OUTER};
          float ny = n.y / e.y;
          objectNormal = normalize(vec3((n.x - slope * ny) / e.x, ny, n.z));
        }`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        { vec3 p = turned(position), e = eyeScale(p); transformed = vec3(p.xy * e.xy, p.z); }`);
  };
  return material;
}

/** A point on a ribbon: `t` along it, `across` from its middle, `lift` off its face. */
function onRibbon(ribbon, t, across, lift) {
  const around = (TAU * ribbon) / RIBBONS + t;
  const [ct, st, cp, sp] = [Math.cos(around), Math.sin(around), Math.cos(t), Math.sin(t)];
  const reach = 1 + TUBE * cp;
  const normal = new THREE.Vector3(cp * ct, cp * st, sp);
  const along = new THREE.Vector3(
    -TUBE * sp * ct - reach * st, -TUBE * sp * st + reach * ct, TUBE * cp).normalize();
  const wide = normal.clone().cross(along);
  return new THREE.Vector3(reach * ct, reach * st, TUBE * sp)
    .addScaledVector(wide, across)
    .addScaledVector(normal, lift - CROWN * across * across)
    .multiplyScalar(FIT);
}

function bandGeometry(ribbons) {
  const eps = 0.004;
  return sheets(ribbons, 6, (ribbon, t, f) => {
    const a = HALF_WIDTH * (2 * f - 1);
    const du = onRibbon(ribbon, t + eps, a, 0).sub(onRibbon(ribbon, t - eps, a, 0));
    const da = onRibbon(ribbon, t, a + eps, 0).sub(onRibbon(ribbon, t, a - eps, 0));
    return { point: onRibbon(ribbon, t, a, 0), normal: du.cross(da).normalize() };
  });
}

function edgeGeometry() {
  const sides = [...Array(RIBBONS).keys()].flatMap((ribbon) => [{ ribbon, side: -1 }, { ribbon, side: 1 }]);
  return sheets(sides, 10, ({ ribbon, side }, t, f) => {
    const a = HALF_WIDTH * side;
    const point = onRibbon(ribbon, t, a + EDGE * Math.cos(TAU * f), EDGE * Math.sin(TAU * f));
    return { point, normal: point.clone().sub(onRibbon(ribbon, t, a, 0)).normalize() };
  });
}

/** One grid per item, STEPS long and `cols` wide, all in a single geometry. */
function sheets(items, cols, at) {
  const positions = [], normals = [], index = [];
  const row = cols + 1;
  for (const item of items) {
    const base = positions.length / 3;
    for (let i = 0; i <= STEPS; i++) for (let j = 0; j <= cols; j++) {
      const { point, normal } = at(item, (TAU * i) / STEPS, j / cols);
      positions.push(...point);
      normals.push(...normal);
    }
    for (let i = 0; i < STEPS; i++) for (let j = 0; j < cols; j++) {
      const a = base + i * row + j, b = a + row;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  return geometry.setIndex(index);
}

/** The film's four light panels, baked into what the metal reflects. */
function studio(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color().setRGB(0.010, 0.016, 0.034);
  const panel = (at, w, h, rgb) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    m.material.color.setRGB(...rgb).multiplyScalar(0.035);
    m.position.set(...at);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  panel([-3.6, 3.9, 4.6], 2.6, 2.6, [230, 186, 136]);
  panel([4.6, 1.2, 2.2], 0.8, 4.2, [92, 112, 150]);
  panel([0.6, -4.6, 2.4], 3.6, 0.7, [96, 62, 38]);
  panel([1.8, 2.6, 8.0], 5.0, 4.0, [150, 150, 165]);
  return new THREE.PMREMGenerator(renderer).fromScene(room, 0.02).texture;
}

/** The warm main light again, this time casting shadows between the ribbons. */
function keyLight() {
  const light = new THREE.DirectionalLight(new THREE.Color().setRGB(1, 0.81, 0.59), 1.6);
  light.position.set(-3.6, 3.9, 4.6);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.normalBias = 0.015;
  light.shadow.radius = 4;
  Object.assign(light.shadow.camera, { left: -1.7, right: 1.7, top: 1.7, bottom: -1.7, near: 3, far: 11 });
  return light;
}
