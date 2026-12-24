// The three together: a photo with a sheet of glass rising over it, the glass tab bar across, and a roll of prints
// unrolling in front. Drawn with three.js, with the parts from the brand scenes of the three projects.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';

const PAPER = '#fbf7ef';
const THICK = 0.022;
const icons = {
  home: 'M3.5 10.5 12 3.5l8.5 7V20.5h-6v-6.5h-5v6.5h-6z',
  calendar: 'M4.5 5.5h15v14.5h-15zM4.5 10.5h15M8.5 3v4M15.5 3v4',
  heart: 'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20.5a7 7 0 0 1 14 0',
};
function rounded(w, h, r) {
  const shape = new THREE.Shape();
  const [x, y] = [-w / 2, -h / 2];
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  shape.lineTo(x + w, y + h - r);
  shape.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  shape.lineTo(x + r, y + h);
  shape.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  shape.lineTo(x, y + r);
  shape.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return shape;
}
/** A slab with soft edges, lying around z = 0. */
function slab(w, h, r, depth, bevel) {
  const geometry = new THREE.ExtrudeGeometry(rounded(w - bevel * 2, h - bevel * 2, r - bevel), {
    depth: depth - bevel * 2,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 16,
    curveSegments: 48,
  });
  geometry.translate(0, 0, -depth / 2 + bevel);
  return geometry;
}
const glass = (options) =>
  new THREE.MeshPhysicalMaterial({
    transmission: 1,
    roughness: 0.16,
    thickness: 0.6,
    ior: 1.45,
    dispersion: 2,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.5,
    ...options,
  });
/** An icon as a solid drawing, `size` high. */
function drawing(name, size, filled) {
  const group = new THREE.Group();
  const { paths } = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${icons[name]}"/></svg>`);
  const style = SVGLoader.getStrokeStyle(2.1, '#fff', 'round', 'round');
  const material = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide, toneMapped: false, transparent: true });
  for (const path of paths) {
    if (filled) for (const shape of SVGLoader.createShapes(path)) group.add(new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), material));
    for (const line of path.subPaths) {
      const geometry = SVGLoader.pointsToStroke(line.getPoints(24), style);
      if (geometry) group.add(new THREE.Mesh(geometry, material));
    }
  }
  for (const part of group.children) part.renderOrder = 5;
  group.scale.set(size / 24, -size / 24, 1);
  group.position.set(-size / 2, size / 2, 0);
  const holder = new THREE.Group();
  holder.add(group);
  return holder;
}
/** A soft dark spot, because glass itself would throw a black shadow. */
function shade(w, h, color) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 256 });
  const pen = canvas.getContext('2d');
  pen.filter = 'blur(26px)';
  pen.fillStyle = color;
  pen.beginPath();
  pen.roundRect(62, 70, 388, 116, 50);
  pen.fill();
  return new THREE.Mesh(
    new THREE.PlaneGeometry(w * 1.32, h * 2.2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false }),
  );
}

// The roll ------------------------------------------------------------------------------------------------------------

/** The middle line of the roll seen from above, as points at equal distances. */
function path({ turns, inner, outer, tail, wave, step = 0.012 }) {
  const raw = [];
  const total = turns * Math.PI * 2;
  for (let i = 0; i <= 4000; i++) {
    const angle = (i / 4000 - 1) * total;
    const r = inner + (outer - inner) * (i / 4000);
    raw.push([r * Math.sin(angle), r * Math.cos(angle)]);
  }
  for (let i = 1; i <= 4000; i++) raw.push([(i / 4000) * tail, outer + wave((i / 4000) * tail)]);
  const points = [raw[0]];
  let left = step;
  for (let i = 1; i < raw.length; i++) {
    let [ax, az] = raw[i - 1];
    const [bx, bz] = raw[i];
    let length = Math.hypot(bx - ax, bz - az);
    while (length >= left) {
      const t = left / length;
      ax += (bx - ax) * t;
      az += (bz - az) * t;
      points.push([ax, az]);
      length -= left;
      left = step;
    }
    left -= length;
  }
  return points;
}
/** One stretch of the strip: its printed face, its back, and its edges. */
function piece(points, from, to, face, paper) {
  const group = new THREE.Group();
  const sides = { front: [], back: [], top: [], base: [] };
  const uv = [];
  for (let i = from; i <= to; i++) {
    const [ax, az] = points[Math.max(0, i - 1)];
    const [bx, bz] = points[Math.min(points.length - 1, i + 1)];
    const length = Math.hypot(bx - ax, bz - az) || 1;
    const [nx, nz] = [(-(bz - az) / length) * (THICK / 2), ((bx - ax) / length) * (THICK / 2)];
    const [x, z] = points[i];
    sides.front.push([x + nx, 0, z + nz], [x + nx, 1, z + nz]);
    sides.back.push([x - nx, 1, z - nz], [x - nx, 0, z - nz]);
    sides.top.push([x + nx, 1, z + nz], [x - nx, 1, z - nz]);
    sides.base.push([x - nx, 0, z - nz], [x + nx, 0, z + nz]);
    const u = (i - from) / (to - from);
    uv.push(u, 0, u, 1);
  }
  for (const [name, list] of Object.entries(sides)) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(), 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const index = [];
    for (let i = 0; i < to - from; i++) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, name === 'front' ? face : paper);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
async function print(url, aspect, renderer) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const high = 1000;
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(high * aspect), height: high });
  const pen = canvas.getContext('2d');
  pen.fillStyle = PAPER;
  pen.fillRect(0, 0, canvas.width, high);
  const [side, edge] = [22, 62];
  const [w, h] = [canvas.width - side * 2, high - edge * 2];
  pen.beginPath();
  pen.roundRect(side, edge, w, h, 46);
  pen.clip();
  const scale = Math.max(w / image.width, h / image.height);
  pen.filter = 'saturate(1.12) contrast(1.04)';
  pen.drawImage(image, side + (w - image.width * scale) / 2, edge + (h - image.height * scale) / 2, image.width * scale, image.height * scale);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return new THREE.MeshPhysicalMaterial({ map, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.25, envMapIntensity: 0.55 });
}
async function makeRoll({ photos, size, at, turn, strip, first }, renderer) {
  const wave = (x) => {
    const near = Math.min(1, x / 1.6);
    return near ** 2 * (3 - 2 * near) * strip.swing * Math.sin(x * strip.pace + strip.phase) + strip.lean * x;
  };
  const outer = 0.78;
  const points = path({ turns: 6, inner: 0.34, outer, tail: strip.length, wave });
  const paper = new THREE.MeshStandardMaterial({ color: PAPER, roughness: 0.8, side: THREE.DoubleSide, envMapIntensity: 0.7 });
  const per = Math.round(strip.aspect / 0.012);
  const faces = await Promise.all(photos.map((url) => print(url, strip.aspect, renderer)));
  const start = points.findIndex(([x, z], i) => i > 100 && Math.abs(x) < 0.007 && Math.abs(z - outer) < 0.004) - Math.round(first * per);
  const roll = new THREE.Group();
  for (let from = start, n = 0; from < points.length - 1; from += per, n++)
    roll.add(piece(points, from, Math.min(from + per, points.length - 1), faces[n % faces.length], paper));
  for (let from = start, n = faces.length * 50 - 1; from > 0; from -= per, n--)
    roll.add(piece(points, Math.max(0, from - per), from, faces[n % faces.length], paper));
  roll.scale.setScalar(size);
  roll.position.set(...at);
  roll.rotation.set(...turn);
  return roll;
}

export async function draw({ width, height, photo, bands, glow = 0.24, turn, view, look, fov, card, rise, bar, roll, alone = false, passes = 32 }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.transmissionResolutionScale = 1;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.55;
  const group = new THREE.Group();
  group.rotation.set(...turn);
  scene.add(group);

  // Any of them can be left out.
  if (card) {
    // The photo, printed on a card.
    const map = await new THREE.TextureLoader().loadAsync(photo);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const { w, h, r, x = 0, y = 0, bite } = card;
    const face = new THREE.ShapeGeometry(rounded(w, h, r), 48);
    const { position, uv } = face.attributes;
    for (let i = 0; i < position.count; i++)
      uv.setXY(i, bite[0] + (position.getX(i) / w + 0.5) * bite[2], bite[1] + (position.getY(i) / h + 0.5) * bite[3]);
    const front = new THREE.Mesh(face, new THREE.MeshStandardMaterial({ map, roughness: 0.6, envMapIntensity: 0.3 }));
    front.position.set(x, y, 0.051);
    front.receiveShadow = true;
    const back = new THREE.Mesh(slab(w, h, r, 0.1, 0.03), new THREE.MeshStandardMaterial({ color: '#eef1f5', roughness: 0.6 }));
    back.position.set(x, y, 0);
    back.castShadow = true;
    group.add(back, front);

    // The sheet.
    const tall = h * rise;
    const low = y - h / 2 + tall / 2 - h * 0.09;
    const sheet = new THREE.Mesh(
      slab(w * 1.12, tall, r * 1.12, 0.28, 0.11),
      glass({ color: '#f3f8ff', roughness: 0.2, thickness: 0.55, ior: 1.42, dispersion: 1.5, attenuationColor: '#cfe2ff', attenuationDistance: 3.2 }),
    );
    sheet.position.set(x, low, 0.42);
    const grabber = new THREE.Mesh(
      slab(w * 0.2, 0.078, 0.039, 0.05, 0.015),
      new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.35, emissive: '#fff', emissiveIntensity: 0.25 }),
    );
    grabber.position.set(x, low + tall / 2 - 0.2, 0.57);
    const under = shade(w, 0.55, 'rgba(6,16,40,.55)');
    under.position.set(x, low + tall / 2 + 0.05, 0.056);
    group.add(under, sheet, grabber);
  }

  if (bar) {
    // The bar.
    const { tabs, size, step, at, on, depth: out = 1.0 } = bar;
    const warm = { color: '#fff8f4', attenuationColor: '#ffe3d6', attenuationDistance: 5 };
    const long = step * tabs.length + size * 0.24;
    const pill = new THREE.Mesh(slab(long, size, size / 2, 0.34, 0.15), glass(warm));
    pill.position.set(at[0], at[1], out);
    const place = (index) => at[0] + (index - (tabs.length - 1) / 2) * step;
    const lens = new THREE.Mesh(
      slab(step * 1.34, size * 1.34, size * 0.67, 0.5, 0.24),
      glass({ ...warm, roughness: 0.02, thickness: 0.9, ior: 1.5, dispersion: 5, envMapIntensity: 1.9 }),
    );
    lens.position.set(place(on), at[1], out + 0.26);
    const below = shade(long, size, 'rgba(40,8,4,.5)');
    below.position.set(at[0], at[1] - size * 0.25, 0.6);
    if (!alone) group.add(below);
    group.add(pill, lens);
    tabs.forEach((name, index) => {
      const icon = drawing(name, size * (index === on ? 0.6 : 0.44), index === on);
      icon.position.set(place(index), at[1], index === on ? out + 0.53 : out + 0.2);
      group.add(icon);
    });
  }

  if (roll) scene.add(await makeRoll(roll, renderer));

  // The ground is part of the scene, so the glass bends it too.
  const paint = Object.assign(document.createElement('canvas'), { width: 1024, height: Math.round((1024 * height) / width) });
  const brush = paint.getContext('2d');
  // A band for each of the three, lit from the same side.
  let top = 0;
  for (const [until, colors] of bands) {
    // The plane is a little larger than what the camera sees.
    const end = until === 1 ? paint.height : paint.height * (0.5 + (until - 0.5) / 1.06);
    const light = brush.createRadialGradient(paint.width * glow, top, 0, paint.width * glow, top, paint.width * 0.95);
    colors.forEach((color, i) => light.addColorStop([0, 0.36, 0.75, 1][i], color));
    brush.fillStyle = light;
    brush.fillRect(0, top, paint.width, end - top);
    top = end;
  }
  const evening = new THREE.CanvasTexture(paint);
  evening.colorSpace = THREE.SRGBColorSpace;
  const far = view[2] + 1.6;
  const high = 2 * far * Math.tan((fov * Math.PI) / 360) * 1.06;
  const sky = new THREE.Mesh(new THREE.PlaneGeometry((high * width) / height, high), new THREE.MeshBasicMaterial({ map: evening, toneMapped: false }));
  sky.position.set(view[0], view[1], -1.6);
  scene.add(sky);

  if (alone) {
    scene.remove(sky);
    scene.background = new THREE.Color(bands[0][1][0]);
  }
  const lamp = new THREE.DirectionalLight('#fff3e6', 1.35);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  Object.assign(lamp.shadow.camera, { left: -7, right: 7, top: 6, bottom: -6, near: 0.1, far: 30 });
  lamp.shadow.bias = -0.0006;
  lamp.shadow.normalBias = 0.012;
  scene.add(lamp);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ color: '#02060c', opacity: 0.42 }));
  wall.position.z = -1.1;
  wall.receiveShadow = true;
  if (!alone) scene.add(wall);
  const rim = new THREE.DirectionalLight('#dfe9ff', 1.1);
  rim.position.set(4, 5, 3);
  scene.add(rim);

  // Many passes with a moving lamp and a shifted grid: soft shadows and smooth edges.
  const camera = new THREE.PerspectiveCamera(fov, width / height, 0.1, 60);
  camera.position.set(...view);
  camera.lookAt(...look);
  const sum = new Float32Array(width * height * 3);
  const bytes = new Uint8Array(width * height * 4);
  const gl = renderer.getContext();
  for (let i = 0; i < passes; i++) {
    const angle = i * 2.39996;
    const wide = Math.sqrt((i + 0.5) / passes) * 1.6;
    lamp.position.set(-3 + Math.cos(angle) * wide, 6 + Math.sin(angle) * wide, 7);
    camera.setViewOffset(width, height, ((i * 0.7549) % 1) - 0.5, ((i * 0.5698) % 1) - 0.5, width, height);
    renderer.render(scene, camera);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    for (let p = 0, s = 0; p < bytes.length; p += 4) for (let c = 0; c < 3; c++) sum[s++] += bytes[p + c];
  }
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const page = canvas.getContext('2d');
  const image = page.createImageData(width, height);
  for (let row = 0; row < height; row++)
    for (let col = 0; col < width; col++) {
      const from = ((height - 1 - row) * width + col) * 3;
      const to = (row * width + col) * 4;
      for (let c = 0; c < 3; c++) image.data[to + c] = sum[from + c] / passes;
      image.data[to + 3] = 255;
    }
  page.putImageData(image, 0, 0);
  return canvas;
}
window.draw = draw;
