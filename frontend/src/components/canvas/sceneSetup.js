/**
 * canvas/sceneSetup.js
 *
 * Inicializa os objetos Three.js fixos: cena, câmera, renderers, iluminação,
 * pivot, grid inicial, eixos globais e labels de eixo CSS2D.
 *
 * Retorna todos os objetos criados para que o chamador possa registrar refs
 * e fazer cleanup no unmount.
 */

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import {
  CSS2DRenderer,
  CSS2DObject,
} from "three/examples/jsm/renderers/CSS2DRenderer.js";

// Sinais de posição dos 4 cantos do grid: [±1 em X, ±1 em Z]
export const CORNER_SIGNS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];

/**
 * Cria e configura a cena, câmera e os dois renderers (WebGL + CSS2D).
 *
 * @param {HTMLElement} container
 * @returns {{ scene, camera, renderer, labelRenderer, bgTexture }}
 */
export function setupRenderers(container) {
  const scene = new THREE.Scene();

  // Fundo gradiente (céu azul → bege quente)
  const bgCanvas = document.createElement("canvas");
  bgCanvas.width = 2;
  bgCanvas.height = 512;
  const bgCtx = bgCanvas.getContext("2d");
  const grad = bgCtx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, "#9ebfdeff");
  grad.addColorStop(0.5, "#d9dfe5");
  grad.addColorStop(1, "#e3d5c8");
  bgCtx.fillStyle = grad;
  bgCtx.fillRect(0, 0, 2, 512);
  const bgTexture = new THREE.CanvasTexture(bgCanvas);
  bgTexture.colorSpace = THREE.SRGBColorSpace;
  scene.background = bgTexture;

  const width = container.clientWidth;
  const height = container.clientHeight;

  const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
  camera.up.set(0, 0, 1);
  camera.position.set(8, -8, 8);
  camera.lookAt(0, 0, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(width, height);
  renderer.domElement.style.position = "absolute";
  renderer.domElement.style.top = "0";
  container.appendChild(renderer.domElement);

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.setSize(width, height);
  labelRenderer.domElement.style.position = "absolute";
  labelRenderer.domElement.style.top = "0";
  labelRenderer.domElement.style.pointerEvents = "none";
  container.appendChild(labelRenderer.domElement);

  // Iluminação
  scene.add(new THREE.AmbientLight(0x404040, 1.5));
  const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
  dirLight.position.set(5, 10, 7);
  scene.add(dirLight);

  return { scene, camera, renderer, labelRenderer, bgTexture };
}

/**
 * Cria o pivot (plano de trabalho), o grid inicial e os handles de canto.
 *
 * @param {THREE.Scene} scene
 * @param {number} halfSize - semi-extensão inicial do grid
 * @returns {{ pivot, gridVisual, corners }}
 */
export function setupPivotAndGrid(scene, halfSize = 5) {
  const pivot = new THREE.Group();
  pivot.rotation.set(Math.PI / 2, 0, 0);
  scene.add(pivot);

  const gridVisual = new THREE.GridHelper(10, 10, 0x888888, 0x444444);
  pivot.add(gridVisual);

  // AxesHelper global — 5 m para cobrir o grid padrão
  scene.add(new THREE.AxesHelper(5));

  // Labels CSS2D para os eixos globais com unidade métrica
  const axisColors = ["#ff4444", "#44ff44", "#4488ff"];
  ["X", "Y", "Z"].forEach((axis, idx) => {
    const div = document.createElement("div");
    div.innerHTML =
      `<span style="font-size:1em;font-weight:bold">${axis}</span>` +
      `<span style="font-size:0.68em;opacity:0.7;margin-left:2px">m</span>`;
    div.style.fontFamily = "monospace";
    div.style.padding = "2px 5px";
    div.style.background = "rgba(0,0,0,0.55)";
    div.style.color = axisColors[idx];
    div.style.borderRadius = "3px";
    div.style.userSelect = "none";
    div.style.lineHeight = "1";
    const label = new CSS2DObject(div);
    const positions = [[5.5, 0, 0], [0, 5.5, 0], [0, 0, 5.5]];
    label.position.set(...positions[idx]);
    scene.add(label);
  });

  // Marcadores de escala métrica: "1", "2", … "5" ao longo de X e Y (z=0.05 acima do grid)
  const tickData = [
    { axis: "x", color: "rgba(255,100,100,0.6)" },
    { axis: "y", color: "rgba(100,220,100,0.6)" },
  ];
  [1, 2, 3, 4, 5].forEach((dist) => {
    tickData.forEach(({ axis, color }) => {
      const d = document.createElement("div");
      d.textContent = `${dist}`;
      d.style.fontFamily = "monospace";
      d.style.fontSize = "9px";
      d.style.color = color;
      d.style.userSelect = "none";
      const l = new CSS2DObject(d);
      l.position.set(
        axis === "x" ? dist : 0,
        axis === "y" ? dist : 0,
        0.05,
      );
      scene.add(l);
    });
  });

  // Handles de canto (cubos brancos nos 4 cantos do grid)
  const handleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  const handleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const corners = CORNER_SIGNS.map(([sx, sz]) => {
    const h = new THREE.Mesh(handleGeo, handleMat);
    h.position.set(sx * halfSize, 0, sz * halfSize);
    pivot.add(h);
    return h;
  });

  return { pivot, gridVisual, corners };
}

/**
 * Cria OrbitControls e os dois TransformControls (translação + rotação do pivot).
 *
 * @param {THREE.Scene} scene
 * @param {THREE.Camera} camera
 * @param {HTMLElement} domElement
 * @param {THREE.Group} pivot
 * @param {function} onCenterChange - chamado quando o pivot se move
 * @returns {{ orbitControls, translateControls, rotateControls }}
 */
export function setupControls(scene, camera, domElement, pivot, onCenterChange) {
  const orbitControls = new OrbitControls(camera, domElement);
  orbitControls.enableDamping = true;

  const translateControls = new TransformControls(camera, domElement);
  translateControls.setMode("translate");
  translateControls.setSpace("local");
  translateControls.attach(pivot);
  scene.add(translateControls.getHelper());

  translateControls.addEventListener("dragging-changed", (e) => {
    orbitControls.enabled = !e.value;
    // rotateControls pode não existir ainda — referenciado via closure abaixo
  });
  translateControls.addEventListener("change", () => {
    const p = pivot.position;
    onCenterChange({ x: p.x, y: p.y, z: p.z });
  });

  const rotateControls = new TransformControls(camera, domElement);
  rotateControls.setMode("rotate");
  rotateControls.setSpace("local");
  rotateControls.attach(pivot);
  scene.add(rotateControls.getHelper());

  rotateControls.addEventListener("dragging-changed", (e) => {
    orbitControls.enabled = !e.value;
    translateControls.enabled = !e.value;
  });

  // Agora que rotateControls existe, conecta o listener de translateControls
  translateControls.addEventListener("dragging-changed", (e) => {
    rotateControls.enabled = !e.value;
  });

  return { orbitControls, translateControls, rotateControls };
}
