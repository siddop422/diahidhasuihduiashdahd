import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const $ = (id) => document.getElementById(id);
const canvas = $("calc3d");
const stage = $("calcStage");
const hint = $("dragHint");
const modeButton = $("mode3d");
const settingsPanel = $("settingsPanel");

if (!canvas || !stage) throw new Error("3D calculator canvas is missing");

let renderer;
let scene;
let camera;
let calculator;
let screenTexture;
let screenCanvas;
let screenContext;
let screenFrame;
let keyMeshes = [];
let pointer = null;
let moved = false;
let pinchDistance = 0;
let dirty = true;
let raf = 0;
let lastWidth = 0;
let lastHeight = 0;
let wheelTimer = 0;
let draggingTimer = 0;

const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const clock = new THREE.Clock();

const colors = () => {
  const css = getComputedStyle(document.documentElement);
  const read = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  return {
    body: read("--body1", "#3a3e45"),
    bodyDark: read("--body2", "#24272c"),
    num: read("--num", "#e8e9ea"),
    dark: read("--dark", "#17191d"),
    light: read("--light", "#f4f5f6"),
    op: read("--op", "#1f5a96"),
    clear: read("--clr", "#a83a32"),
    lcd: read("--lcd", "#c3cdb6"),
    ink: read("--ink", "#1c2419")
  };
};

const hexColor = (value) => new THREE.Color(value);

function makeTextTexture(text, options = {}) {
  const width = options.width || 512;
  const height = options.height || 256;
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  const ctx = element.getContext("2d");
  ctx.clearRect(0, 0, width, height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = options.color || "#ffffff";
  ctx.font = options.font || "700 92px system-ui, sans-serif";
  ctx.fillText(text, width / 2, height / 2, width * 0.9);
  const texture = new THREE.CanvasTexture(element);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 2;
  return texture;
}

function makePanel(width, height, color, depth = 0.08, radius = 0.12) {
  const mesh = new THREE.Mesh(
    new RoundedBoxGeometry(width, height, depth, 5, radius),
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.44,
      metalness: 0.35
    })
  );
  return mesh;
}

function makePlane(width, height, texture, z, materialOptions = {}) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      side: THREE.DoubleSide,
      ...materialOptions
    })
  );
  mesh.position.z = z;
  return mesh;
}

function getKeyColor(button, palette) {
  const classes = button.classList;
  if (classes.contains("c")) return palette.clear;
  if (classes.contains("o") || classes.contains("eq")) return palette.op;
  if (classes.contains("f")) return palette.dark;
  return palette.num;
}

function keyTextColor(button, palette) {
  const classes = button.classList;
  if (classes.contains("f") || classes.contains("o") || classes.contains("c") || classes.contains("eq")) {
    return palette.light;
  }
  return palette.dark;
}

function createKey(button, x, y, width, height, palette) {
  const group = new THREE.Group();
  group.position.set(x, y, 0.42);

  const base = new THREE.Mesh(
    new RoundedBoxGeometry(width, height, 0.18, 4, Math.min(width, height) * 0.13),
    new THREE.MeshStandardMaterial({
      color: hexColor(getKeyColor(button, palette)),
      roughness: 0.32,
      metalness: 0.08
    })
  );
  base.castShadow = false;
  base.receiveShadow = false;
  group.add(base);

  const labelCanvas = document.createElement("canvas");
  labelCanvas.width = 320;
  labelCanvas.height = 200;
  const ctx = labelCanvas.getContext("2d");
  ctx.clearRect(0, 0, 320, 200);
  const label = (button.textContent || "").trim();
  const fontSize = label.length > 5 ? 48 : label.length > 3 ? 60 : 80;
  ctx.font = "700 " + fontSize + "px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = keyTextColor(button, palette);
  ctx.fillText(label, 160, 99, 294);

  const texture = new THREE.CanvasTexture(labelCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const lettering = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 0.88, height * 0.82),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
  );
  lettering.position.z = 0.096;
  group.add(lettering);

  base.userData.button = button;
  base.userData.group = group;
  base.userData.isCalculatorKey = true;
  keyMeshes.push(base);
  return group;
}

function addBackDetails(palette) {
  const back = makePanel(3.25, 3.0, palette.bodyDark, 0.035, 0.18);
  back.position.set(0, -0.6, -0.29);
  calculator.add(back);

  for (const [x, y] of [[-2.05, 3.75], [2.05, 3.75], [-2.05, -3.75], [2.05, -3.75]]) {
    const screw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.028, 18),
      new THREE.MeshStandardMaterial({ color: "#8f98a3", metalness: 0.85, roughness: 0.27 })
    );
    screw.rotation.x = Math.PI / 2;
    screw.position.set(x, y, -0.34);
    calculator.add(screw);
  }

  const brand = makeTextTexture("KHATARNAK  •  SCIENTIFIC", {
    width: 768, height: 128, color: "#aeb6c0", font: "700 34px system-ui, sans-serif"
  });
  calculator.add(makePlane(3.0, 0.5, brand, -0.355));
}

function drawScreen() {
  if (!screenContext) return;
  const palette = colors();
  const width = screenCanvas.width;
  const height = screenCanvas.height;
  const expr = ($("expr")?.textContent || "").replace(/\u200b/g, "");
  const output = $("out")?.textContent || "0";
  const mode = $("mode")?.textContent || "DEG";
  const memory = $("mem")?.textContent || "";
  const note = $("note")?.textContent || "";

  screenContext.clearRect(0, 0, width, height);
  screenContext.fillStyle = palette.lcd;
  screenContext.fillRect(0, 0, width, height);
  screenContext.strokeStyle = "rgba(32,48,31,.2)";
  screenContext.lineWidth = 3;
  for (let y = 0; y < height; y += 10) {
    screenContext.beginPath();
    screenContext.moveTo(0, y);
    screenContext.lineTo(width, y);
    screenContext.stroke();
  }
  screenContext.fillStyle = palette.ink;
  screenContext.font = "600 31px ui-monospace, monospace";
  screenContext.textAlign = "left";
  screenContext.fillText(mode, 34, 48);
  screenContext.textAlign = "right";
  screenContext.fillText(memory.slice(0, 24), width - 34, 48);
  if (note) {
    screenContext.font = "24px ui-monospace, monospace";
    screenContext.textAlign = "left";
    screenContext.fillText(note.slice(0, 40), 34, 91);
  }
  screenContext.textAlign = "right";
  screenContext.font = "38px ui-monospace, monospace";
  screenContext.fillText(expr.slice(-38), width - 34, 128);
  screenContext.font = output.length > 17 ? "600 46px ui-monospace, monospace" : "600 76px ui-monospace, monospace";
  screenContext.fillText(output.slice(-19), width - 34, 230);
  screenTexture.needsUpdate = true;
  requestRender();
}

function updateTheme() {
  const palette = colors();
  if (calculator?.children[0]?.material?.color) {
    calculator.children[0].material.color.set(palette.body);
  }
  for (const mesh of keyMeshes) {
    const button = mesh.userData.button;
    if (!button) continue;
    mesh.material.color.set(getKeyColor(button, palette));
    const label = mesh.parent?.children?.[1];
    if (label?.material?.map) {
      const canvasEl = label.material.map.image;
      const ctx = canvasEl?.getContext?.("2d");
      if (ctx) {
        ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
        const text = (button.textContent || "").trim();
        const fontSize = text.length > 5 ? 48 : text.length > 3 ? 60 : 80;
        ctx.font = "700 " + fontSize + "px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = keyTextColor(button, palette);
        ctx.fillText(text, canvasEl.width / 2, canvasEl.height / 2, canvasEl.width * 0.92);
        label.material.map.needsUpdate = true;
      }
    }
  }
  drawScreen();
  requestRender();
}

function clearKeys() {
  for (const mesh of keyMeshes) {
    const group = mesh.parent;
    if (group) calculator.remove(group);
    group?.traverse((child) => {
      child.geometry?.dispose?.();
      if (child.material) {
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach(material => {
          material.map?.dispose?.();
          material.dispose?.();
        });
      }
    });
  }
  keyMeshes = [];
}

function rebuildKeys() {
  if (!calculator || !renderer) return;
  clearKeys();
  const scientific = !$("sci").hidden;
  const buttons = Array.from((scientific ? $("sci") : $("keys")).querySelectorAll("button"));
  const columns = scientific ? 6 : 4;
  const rows = Math.ceil(buttons.length / columns);
  const width = scientific ? 0.68 : 0.92;
  const height = scientific ? 0.56 : 0.76;
  const gapX = scientific ? 0.12 : 0.17;
  const gapY = scientific ? 0.13 : 0.14;
  const totalWidth = columns * width + (columns - 1) * gapX;
  const firstY = scientific ? 0.78 : 0.76;
  const spacingY = height + gapY;

  buttons.forEach((button, index) => {
    const row = Math.floor(index / columns);
    const col = index % columns;
    const x = -totalWidth / 2 + width / 2 + col * (width + gapX);
    const y = firstY - row * spacingY;
    calculator.add(createKey(button, x, y, width, height, colors()));
  });
  modeButton.textContent = scientific ? "Scientific mode" : "Standard mode";
  requestRender();
}

function requestRender() {
  dirty = true;
  if (!raf) raf = requestAnimationFrame(renderIfDirty);
}

function renderIfDirty() {
  raf = 0;
  if (!dirty || !renderer || !scene || !camera) return;
  dirty = false;
  renderer.render(scene, camera);
}

function resetView() {
  calculator.rotation.set(-0.045, 0.0, 0);
  camera.position.set(0, 0, 13.5);
  camera.lookAt(0, 0, 0);
  requestRender();
}

function setPointer(event) {
  const rect = canvas.getBoundingClientRect();
  pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

function pickKey(event) {
  setPointer(event);
  raycaster.setFromCamera(pointerNdc, camera);
  const intersections = raycaster.intersectObjects(keyMeshes, false);
  const hit = intersections.find(item => item.object.userData.isCalculatorKey);
  if (hit?.object?.userData?.button) {
    const button = hit.object.userData.button;
    button.click();
    hint.textContent = "Pressed " + (button.textContent || "key");
    clearTimeout(draggingTimer);
    draggingTimer = setTimeout(() => hint.textContent = "Drag to rotate  ·  Scroll or pinch to zoom  ·  Tap a key", 1400);
    drawScreen();
  }
}

function distanceBetweenTouches() {
  const active = [...canvas.parentElement.querySelectorAll("*")];
  void active;
  return 0;
}

function bindInteraction() {
  canvas.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    canvas.setPointerCapture?.(event.pointerId);
    pointer = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      startRotationX: calculator.rotation.x,
      startRotationY: calculator.rotation.y
    };
    moved = false;
    hint.textContent = "Rotating calculator…";
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!pointer || pointer.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (Math.abs(event.clientX - pointer.startX) + Math.abs(event.clientY - pointer.startY) > 5) moved = true;
    if (moved) {
      calculator.rotation.y += dx * 0.009;
      calculator.rotation.x = THREE.MathUtils.clamp(calculator.rotation.x + dy * 0.007, -1.18, 1.18);
      requestRender();
    }
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  });

  const finish = (event) => {
    if (!pointer || pointer.id !== event.pointerId) return;
    if (!moved) pickKey(event);
    pointer = null;
    if (hint.textContent === "Rotating calculator…") hint.textContent = "Drag to rotate  ·  Scroll or pinch to zoom  ·  Tap a key";
  };
  canvas.addEventListener("pointerup", finish);
  canvas.addEventListener("pointercancel", () => { pointer = null; });

  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    camera.position.z = THREE.MathUtils.clamp(camera.position.z + Math.sign(event.deltaY) * 0.65, 10.5, 19);
    requestRender();
  }, { passive: false });

  $("resetView").addEventListener("click", resetView);
  modeButton.addEventListener("click", () => {
    const scientific = !$("sci").hidden;
    (scientific ? $("m-std") : $("m-sci")).click();
    rebuildKeys();
    drawScreen();
  });
  $("settings3d").addEventListener("click", () => $("gear").click());
  $("fullscreen3d").addEventListener("click", async () => {
    try {
      if (!document.fullscreenElement) await stage.requestFullscreen?.();
      else await document.exitFullscreen?.();
    } catch (error) {
      hint.textContent = "Fullscreen is unavailable in this window";
    }
  });
  $("settingsClose").addEventListener("click", () => {
    $("gear").click();
  });
  $("gear").addEventListener("click", () => {
    settingsPanel.hidden = $("set").hidden;
    requestRender();
  });
  $("set").addEventListener("click", (event) => {
    if (event.target.closest("button")) {
      setTimeout(updateTheme, 0);
    }
  });
}

function resize() {
  const width = Math.max(1, stage.clientWidth);
  const height = Math.max(1, stage.clientHeight);
  if (width === lastWidth && height === lastHeight) return;
  lastWidth = width;
  lastHeight = height;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.fov = width < 480 ? 43 : 39;
  camera.position.z = width < 480 ? 13.8 : 13.5;
  camera.updateProjectionMatrix();
  requestRender();
}

function boot() {
  try {
    scene = new THREE.Scene();
    scene.background = new THREE.Color("#17191d");
    camera = new THREE.PerspectiveCamera(39, 1, 0.1, 100);
    camera.position.set(0, 0, 13.5);
    camera.lookAt(0, 0, 0);

    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: "low-power"
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    scene.add(new THREE.HemisphereLight("#eef3ff", "#252a33", 2.0));
    const keyLight = new THREE.DirectionalLight("#ffffff", 2.5);
    keyLight.position.set(-4.5, 7.5, 8);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight("#668ec4", 1.3);
    rimLight.position.set(5, 1, -5);
    scene.add(rimLight);

    calculator = new THREE.Group();
    scene.add(calculator);

    const palette = colors();
    const body = makePanel(5.0, 9.0, palette.body, 0.62, 0.3);
    body.material.metalness = 0.55;
    body.material.roughness = 0.34;
    calculator.add(body);

    const innerTrim = makePanel(4.72, 8.7, palette.bodyDark, 0.045, 0.26);
    innerTrim.position.z = 0.315;
    calculator.add(innerTrim);

    const logo = makeTextTexture("KHATARNAK", {
      width: 768, height: 128, color: "#e5e9ee", font: "700 54px system-ui, sans-serif"
    });
    calculator.add(makePlane(2.8, 0.46, logo, 0.345));

    const solar = makePanel(1.05, 0.31, "#181311", 0.045, 0.035);
    solar.position.set(1.55, 3.82, 0.36);
    calculator.add(solar);
    for (let i = 0; i < 5; i++) {
      const cell = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.22, 0.012),
        new THREE.MeshStandardMaterial({ color: i % 2 ? "#261a18" : "#49302a", roughness: 0.65 })
      );
      cell.position.set(1.2 + i * 0.18, 3.82, 0.39);
      calculator.add(cell);
    }

    const lcdFrame = makePanel(4.4, 1.55, "#111519", 0.13, 0.13);
    lcdFrame.position.set(0, 2.65, 0.39);
    calculator.add(lcdFrame);

    screenCanvas = document.createElement("canvas");
    screenCanvas.width = 1024;
    screenCanvas.height = 512;
    screenContext = screenCanvas.getContext("2d");
    screenTexture = new THREE.CanvasTexture(screenCanvas);
    screenTexture.colorSpace = THREE.SRGBColorSpace;
    screenTexture.anisotropy = 4;
    const screen = makePlane(4.06, 1.27, screenTexture, 0.468);
    screen.position.set(0, 2.65, 0);
    calculator.add(screen);

    const screenRim = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 1.38, 0.025),
      new THREE.MeshBasicMaterial({ color: "#394247", wireframe: true })
    );
    screenRim.position.set(0, 2.65, 0.47);
    calculator.add(screenRim);

    addBackDetails(palette);
    bindInteraction();
    rebuildKeys();
    updateTheme();
    drawScreen();

    const observer = new MutationObserver(() => {
      rebuildKeys();
      updateTheme();
    });
    observer.observe($("sci"), { attributes: true, attributeFilter: ["hidden"] });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
    for (const id of ["expr", "out", "mode", "mem", "note"]) {
      new MutationObserver(drawScreen).observe($(id), { childList: true, characterData: true, subtree: true });
    }

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) requestRender();
    });
    resize();
    hint.textContent = "Drag to rotate  ·  Scroll or pinch to zoom  ·  Tap a key";
    requestRender();
  } catch (error) {
    console.error("3D calculator could not start:", error);
    document.body.classList.add("no-3d");
    hint.textContent = "3D graphics unavailable — showing the standard calculator";
    document.querySelector(".device").style.display = "block";
  }
}

boot();
