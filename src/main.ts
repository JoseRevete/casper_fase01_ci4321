import './style.css';
import skyboxNocheUrl from './assets/skybox-noche.jpg';
import bedrockUrl from './assets/bedrock.png';
import grassBlockTopUrl from './assets/grass-block-top.png';
import grassBlockSideUrl from './assets/grass-block-side.png';
import shortGrassUrl from './assets/short-grass.png';
import tntSideUrl from './assets/tnt-side.png';
import tntTopUrl from './assets/tnt-top.png';
import { mat3, mat4, vec3 } from 'gl-matrix';
import { crearHud } from './hud';
import { ATTRIB, createFixedFunction, LIGHTING, TEXTURE_2D } from './vendor/ff/ff';
import {
  VELOCIDAD_ANGULAR,
  BARRA_INACTIVA,
  BARRA_ACTIVA,
  BASE_CANON_Y,
  COLOR_CANON,
  LARGO_CANON,
  COLOR_CABINA,
  ALTO_CANVAS,
  ANCHO_CANVAS,
  type Color,
  ELEVACION_INICIAL_GRADOS,
  FUERZA_INICIAL,
  VELOCIDADES_POR_FUERZA,
  GRAVEDAD,
  VELOCIDAD_HORIZONTAL,
  DT_MAXIMO,
  ELEVACION_MAXIMA_GRADOS,
  BRILLO_METAL_INTENSIDAD,
  BRILLO_METAL,
  ELEVACION_MINIMA_GRADOS,
  DESPLAZAMIENTO_NORMAL_BYTES,
  COLOR_PROYECTIL,
  RADIO_PROYECTIL,
  COLOR_CIELO,
  COLOR_ORUGA,
  COLOR_TRAYECTORIA,
} from './constants';

type Graficos = ReturnType<typeof createFixedFunction>;
type Vector3 = [number, number, number];

const GRADOS_A_RADIANES = Math.PI / 180;
const ELEVACION_MINIMA = ELEVACION_MINIMA_GRADOS * GRADOS_A_RADIANES;
const ELEVACION_MAXIMA = ELEVACION_MAXIMA_GRADOS * GRADOS_A_RADIANES;

interface Objeto3D {
  vao: WebGLVertexArrayObject;
  bufferVertices: WebGLBuffer;
  cantidad: number;
  modo: GLenum;
  tipoIndice: GLenum;
}

interface Objetivo {
  posicion: Vector3;
  radio: number;
  activo: boolean;
}

interface AABB {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

const OBSTACULOS: ReadonlyArray<readonly [number, number]> = [[-5, -6], [1.5, -8], [6, -4]];
const RADIO_OBSTACULO = 0.55;
const RADIO_TANQUE = 1.2;

function crearAABB(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number): AABB {
  return { minX: cx - hx, maxX: cx + hx, minY: cy - hy, maxY: cy + hy, minZ: cz - hz, maxZ: cz + hz };
}

// Devuelve [choco, empuje] sobre el eje horizontal con menor solape
function verificarColisionAABB(a: AABB, b: AABB): [boolean, Vector3] {
  const solapeX = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
  const solapeY = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
  const solapeZ = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
  if (solapeX <= 0 || solapeY <= 0 || solapeZ <= 0) return [false, [0, 0, 0]];

  const centroAX = (a.minX + a.maxX) * 0.5;
  const centroBX = (b.minX + b.maxX) * 0.5;
  const centroAZ = (a.minZ + a.maxZ) * 0.5;
  const centroBZ = (b.minZ + b.maxZ) * 0.5;

  if (solapeX < solapeZ) {
    return [true, [centroAX < centroBX ? -solapeX : solapeX, 0, 0]];
  }
  return [true, [0, 0, centroAZ < centroBZ ? -solapeZ : solapeZ]];
}

const estado = {
  torretaX: 0,
  tanqueZ: 3.8,
  giroTanque: 0,
  giroTorreta: 0,
  camara: 0,
  colorTanque: 0,
  puntaje: 0,
  elevacion: ELEVACION_INICIAL_GRADOS * GRADOS_A_RADIANES,
  fuerza: FUERZA_INICIAL,
  proyectilDisponible: true,
  posicionProyectil: [0, 0, 0] as Vector3,
  posicionLanzamientoProyectil: [0, 0, 0] as Vector3,
  velocidadLanzamientoProyectil: [0, 0, 0] as Vector3,
  tiempoVueloProyectil: 0,
  tiempoAterrizajeProyectil: 0,
  objetivos: [] as Objetivo[],
};

const teclas = new Set<string>();
let disparoPresionado = false;
let reinicioPresionado = false;
let camaraPresionada = false;
let colorPresionado = false;

const permutacion = new Uint8Array(512);
{ const p = Array.from({ length: 256 }, (_, i) => i); let semilla = 2026; for (let i = 255; i > 0; i -= 1) { semilla = (semilla * 1664525 + 1013904223) >>> 0; const j = semilla % (i + 1); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i += 1) permutacion[i] = p[i & 255]; }
function ruidoPerlin(x: number, z: number): number { const X = Math.floor(x) & 255, Z = Math.floor(z) & 255, xf = x - Math.floor(x), zf = z - Math.floor(z); const f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10); const g = (h: number, a: number, b: number) => ((h & 1) ? -a : a) + ((h & 2) ? -b : b); const l = (a: number, b: number, t: number) => a + (b - a) * t, a = permutacion[X] + Z, b = permutacion[X + 1] + Z; return l(l(g(permutacion[a], xf, zf), g(permutacion[b], xf - 1, zf), f(xf)), l(g(permutacion[a + 1], xf, zf - 1), g(permutacion[b + 1], xf - 1, zf - 1), f(xf)), f(zf)); }
function alturaTerreno(_x: number, _z: number): number { return 0; }

const MATAS_CESPED: Array<[number, number, number]> = [];
for (let fila = 0; fila < 15; fila += 1) for (let columna = 0; columna < 16; columna += 1) {
  const aleatorio = Math.sin((fila + 19) * 73.17 + (columna + 41) * 31.91) * 43758.5453;
  const fraccion = aleatorio - Math.floor(aleatorio);
  const x = -11 + columna * 1.45 + (fraccion - .5) * .35;
  const z = -15 + fila * 1.55 + ((fraccion * 13.7) % 1 - .5) * .35;
  if (ruidoPerlin(x * .28, z * .28) > .23 && Math.hypot(x, z - 3.8) > 3.5) {
    MATAS_CESPED.push([x, z, .52 + fraccion * .22]);
  }
}

function obtenerContexto(lienzo: HTMLCanvasElement): WebGL2RenderingContext {
  const gl = lienzo.getContext('webgl2');
  if (!gl) throw new Error('WebGL2 is not available.');
  return gl;
}

function crearObjeto3D(
  gl: WebGL2RenderingContext,
  vertices: Float32Array,
  indices: Uint16Array,
  modo: GLenum = gl.TRIANGLES,
  uv?: Float32Array,
): Objeto3D {
  const bufferVertices = gl.createBuffer();
  const bufferIndices = gl.createBuffer();
  const vao = gl.createVertexArray();
  if (!bufferVertices || !bufferIndices || !vao) throw new Error('Unable to create WebGL malla.');

  const datosConUV = new Float32Array((vertices.length / 6) * 8);
  for (let origen = 0, destino = 0; origen < vertices.length; origen += 6, destino += 8) {
    datosConUV.set(vertices.subarray(origen, origen + 6), destino);
    datosConUV[destino + 6] = uv ? uv[(origen / 6) * 2] : vertices[origen] * 0.22;
    datosConUV[destino + 7] = uv ? uv[(origen / 6) * 2 + 1] : vertices[origen + 2] * 0.22;
  }
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, bufferVertices);
  gl.bufferData(gl.ARRAY_BUFFER, datosConUV, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(ATTRIB.POSITION);
  gl.vertexAttribPointer(ATTRIB.POSITION, 3, gl.FLOAT, false, 8 * 4, 0);
  gl.enableVertexAttribArray(ATTRIB.NORMAL);
  gl.vertexAttribPointer(ATTRIB.NORMAL, 3, gl.FLOAT, false, 8 * 4, DESPLAZAMIENTO_NORMAL_BYTES);
  gl.enableVertexAttribArray(ATTRIB.UV);
  gl.vertexAttribPointer(ATTRIB.UV, 2, gl.FLOAT, false, 8 * 4, 6 * 4);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufferIndices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, bufferVertices, cantidad: indices.length, modo, tipoIndice: gl.UNSIGNED_SHORT };
}

function crearTexturaTerreno(gl: WebGL2RenderingContext): WebGLTexture {
  const textura = gl.createTexture();
  if (!textura) throw new Error('No se pudo crear la textura del terreno');
  gl.bindTexture(gl.TEXTURE_2D, textura);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([80, 140, 60, 255]));
  const imagen = new Image();
  imagen.onload = () => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 16;
    const contexto = canvas.getContext('2d')!; contexto.imageSmoothingEnabled = false;
    contexto.drawImage(imagen, 0, 0, 16, 16);
    contexto.globalCompositeOperation = 'multiply'; contexto.fillStyle = '#79b847'; contexto.fillRect(0, 0, 16, 16);
    gl.bindTexture(gl.TEXTURE_2D, textura);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
  };
  imagen.src = grassBlockTopUrl;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  return textura;
}

function crearTexturaCesped(gl: WebGL2RenderingContext): WebGLTexture {
  const textura = gl.createTexture();
  if (!textura) throw new Error('No se pudo crear la textura del césped');
  gl.bindTexture(gl.TEXTURE_2D, textura);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
  const imagen = new Image();
  imagen.onload = () => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 16;
    const c = canvas.getContext('2d')!; c.imageSmoothingEnabled = false;
    c.drawImage(imagen, 0, 0, 16, 16);
    c.globalCompositeOperation = 'multiply'; c.fillStyle = '#79b847'; c.fillRect(0, 0, 16, 16);
    c.globalCompositeOperation = 'destination-in'; c.drawImage(imagen, 0, 0, 16, 16);
    gl.bindTexture(gl.TEXTURE_2D, textura);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  };
  imagen.src = shortGrassUrl;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return textura;
}

function crearTexturaCamuflaje(gl: WebGL2RenderingContext): WebGLTexture {
  const textura = gl.createTexture();
  if (!textura) throw new Error('No se pudo crear la textura de bedrock');
  gl.bindTexture(gl.TEXTURE_2D, textura);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([140, 140, 140, 255]));
  const imagen = new Image();
  imagen.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, textura);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imagen);
    gl.generateMipmap(gl.TEXTURE_2D);
  };
  imagen.src = bedrockUrl;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  return textura;
}

function crearTexturaSkyboxNoche(gl: WebGL2RenderingContext): WebGLTexture {
  const textura = gl.createTexture();
  if (!textura) throw new Error('No se pudo crear el skybox nocturno');
  gl.bindTexture(gl.TEXTURE_2D, textura);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([6, 14, 32, 255]));
  const imagen = new Image();
  imagen.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, textura);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imagen);
    gl.generateMipmap(gl.TEXTURE_2D);
  };
  imagen.src = skyboxNocheUrl;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return textura;
}

function crearTexturaBloque(gl: WebGL2RenderingContext): WebGLTexture {
  const textura = gl.createTexture();
  if (!textura) throw new Error('No se pudo crear la textura del bloque');
  gl.bindTexture(gl.TEXTURE_2D, textura);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([110, 75, 45, 255]));
  const lateral = new Image(), superior = new Image();
  let cargadas = 0;
  const cargarAtlas = () => {
    cargadas += 1;
    if (cargadas !== 2) return;
    const atlas = document.createElement('canvas'); atlas.width = 32; atlas.height = 16;
    const c = atlas.getContext('2d')!; c.imageSmoothingEnabled = false;
    c.drawImage(lateral, 0, 0, 16, 16);
    c.drawImage(superior, 16, 0, 16, 16);
    c.save(); c.beginPath(); c.rect(16, 0, 16, 16); c.clip();
    c.globalCompositeOperation = 'multiply'; c.fillStyle = '#79b847'; c.fillRect(16, 0, 16, 16);
    c.restore();
    gl.bindTexture(gl.TEXTURE_2D, textura);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  };
  lateral.onload = cargarAtlas; superior.onload = cargarAtlas;
  lateral.src = grassBlockSideUrl; superior.src = grassBlockTopUrl;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return textura;
}

function crearTexturaTnt(gl: WebGL2RenderingContext): WebGLTexture {
  const textura = gl.createTexture();
  if (!textura) throw new Error('No se pudo crear la textura de TNT');
  gl.bindTexture(gl.TEXTURE_2D, textura);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([200, 45, 35, 255]));
  const lateral = new Image(), superior = new Image();
  let cargadas = 0;
  const cargarAtlas = () => {
    cargadas += 1;
    if (cargadas !== 2) return;
    const atlas = document.createElement('canvas'); atlas.width = 32; atlas.height = 16;
    const c = atlas.getContext('2d')!; c.imageSmoothingEnabled = false;
    c.drawImage(lateral, 0, 0, 16, 16);
    c.drawImage(superior, 16, 0, 16, 16);
    gl.bindTexture(gl.TEXTURE_2D, textura);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  };
  lateral.onload = cargarAtlas; superior.onload = cargarAtlas;
  lateral.src = tntSideUrl; superior.src = tntTopUrl;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return textura;
}

function crearObjeto3DCubo(gl: WebGL2RenderingContext): Objeto3D {
  const vertices: number[] = [];
  const indices: number[] = [];
  const uv: number[] = [];
  const caras: Array<{ normal: Vector3; esquinas: Vector3[] }> = [
    { normal: [0, 0, 1], esquinas: [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]] },
    { normal: [0, 0, -1], esquinas: [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5]] },
    { normal: [1, 0, 0], esquinas: [[0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5]] },
    { normal: [-1, 0, 0], esquinas: [[-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5]] },
    { normal: [0, 1, 0], esquinas: [[-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5]] },
    { normal: [0, -1, 0], esquinas: [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5]] },
  ];
  caras.forEach(({ normal, esquinas }) => {
    const inicio = vertices.length / 6;
    esquinas.forEach(([x, y, z], i) => {
      vertices.push(x, y, z, ...normal);
      uv.push(i === 1 || i === 2 ? 1 : 0, i > 1 ? 0 : 1);
    });
    indices.push(inicio, inicio + 1, inicio + 2, inicio, inicio + 2, inicio + 3);
  });
  return crearObjeto3D(gl, new Float32Array(vertices), new Uint16Array(indices), gl.TRIANGLES, new Float32Array(uv));
}

function crearObjeto3DBloque(gl: WebGL2RenderingContext): Objeto3D {
  const vertices: number[] = [], indices: number[] = [], uv: number[] = [];
  const caras: Array<{ normal: Vector3; esquinas: Vector3[]; superior?: boolean }> = [
    { normal: [0, 0, 1], esquinas: [[-0.5,-0.5,0.5],[0.5,-0.5,0.5],[0.5,0.5,0.5],[-0.5,0.5,0.5]] },
    { normal: [0, 0, -1], esquinas: [[0.5,-0.5,-0.5],[-0.5,-0.5,-0.5],[-0.5,0.5,-0.5],[0.5,0.5,-0.5]] },
    { normal: [1, 0, 0], esquinas: [[0.5,-0.5,0.5],[0.5,-0.5,-0.5],[0.5,0.5,-0.5],[0.5,0.5,0.5]] },
    { normal: [-1, 0, 0], esquinas: [[-0.5,-0.5,-0.5],[-0.5,-0.5,0.5],[-0.5,0.5,0.5],[-0.5,0.5,-0.5]] },
    { normal: [0, 1, 0], esquinas: [[-0.5,0.5,0.5],[0.5,0.5,0.5],[0.5,0.5,-0.5],[-0.5,0.5,-0.5]], superior: true },
    { normal: [0, -1, 0], esquinas: [[-0.5,-0.5,-0.5],[0.5,-0.5,-0.5],[0.5,-0.5,0.5],[-0.5,-0.5,0.5]] },
  ];
  for (const { normal, esquinas, superior } of caras) {
    const inicio = vertices.length / 6;
    const u0 = superior ? 0.5 : 0, u1 = superior ? 1 : 0.5;
    esquinas.forEach(([x, y, z], i) => {
      vertices.push(x, y, z, ...normal);
      uv.push(i === 1 || i === 2 ? u1 : u0, i > 1 ? 1 : 0);
    });
    indices.push(inicio, inicio + 1, inicio + 2, inicio, inicio + 2, inicio + 3);
  }
  return crearObjeto3D(gl, new Float32Array(vertices), new Uint16Array(indices), gl.TRIANGLES, new Float32Array(uv));
}

function crearObjeto3DEsfera(gl: WebGL2RenderingContext, secciones = 20, niveles = 12): Objeto3D {
  const vertices: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  for (let nivel = 0; nivel <= niveles; nivel += 1) {
    const anguloVertical = (nivel / niveles) * Math.PI;
    const y = Math.cos(anguloVertical);
    const anillo = Math.sin(anguloVertical);
    for (let seccion = 0; seccion <= secciones; seccion += 1) {
      const anguloHorizontal = (seccion / secciones) * Math.PI * 2;
      const x = anillo * Math.cos(anguloHorizontal);
      const z = anillo * Math.sin(anguloHorizontal);
      vertices.push(x, y, z, x, y, z);
      uv.push(seccion / secciones, nivel / niveles);
    }
  }
  for (let nivel = 0; nivel < niveles; nivel += 1) {
    for (let seccion = 0; seccion < secciones; seccion += 1) {
      const row = secciones + 1;
      const a = nivel * row + seccion;
      const b = a + row;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return crearObjeto3D(gl, new Float32Array(vertices), new Uint16Array(indices), gl.TRIANGLES, new Float32Array(uv));
}

// El cilindro queda orientado sobre el eje Z, con radio 0.5 y longitud 1.
function crearObjeto3DCilindro(gl: WebGL2RenderingContext, segmentos = 20): Objeto3D {
  const vertices: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segmentos; i += 1) {
    const anguloHorizontal = (i / segmentos) * Math.PI * 2;
    const nx = Math.cos(anguloHorizontal);
    const ny = Math.sin(anguloHorizontal);
    vertices.push(nx * 0.5, ny * 0.5, -0.5, nx, ny, 0);
    vertices.push(nx * 0.5, ny * 0.5, 0.5, nx, ny, 0);
  }
  for (let i = 0; i < segmentos; i += 1) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }

  const centroTrasero = vertices.length / 6;
  vertices.push(0, 0, -0.5, 0, 0, -1);
  const anilloTrasero = vertices.length / 6;
  for (let i = 0; i <= segmentos; i += 1) {
    const anguloHorizontal = (i / segmentos) * Math.PI * 2;
    vertices.push(Math.cos(anguloHorizontal) * 0.5, Math.sin(anguloHorizontal) * 0.5, -0.5, 0, 0, -1);
  }
  for (let i = 0; i < segmentos; i += 1) indices.push(centroTrasero, anilloTrasero + i + 1, anilloTrasero + i);

  const centroFrontal = vertices.length / 6;
  vertices.push(0, 0, 0.5, 0, 0, 1);
  const anilloFrontal = vertices.length / 6;
  for (let i = 0; i <= segmentos; i += 1) {
    const anguloHorizontal = (i / segmentos) * Math.PI * 2;
    vertices.push(Math.cos(anguloHorizontal) * 0.5, Math.sin(anguloHorizontal) * 0.5, 0.5, 0, 0, 1);
  }
  for (let i = 0; i < segmentos; i += 1) indices.push(centroFrontal, anilloFrontal + i, anilloFrontal + i + 1);

  return crearObjeto3D(gl, new Float32Array(vertices), new Uint16Array(indices));
}

function crearObjeto3DPlano(gl: WebGL2RenderingContext): Objeto3D {
  const vertices: number[] = [], indices: number[] = [], uv: number[] = [], n = 32;
  for (let z = 0; z <= n; z += 1) for (let x = 0; x <= n; x += 1) { const X = -12 + x * 24 / n, Z = -16 + z * 24 / n; vertices.push(X, alturaTerreno(X, Z), Z, 0, 1, 0); uv.push(X * 0.6, Z * 0.6); }
  for (let z = 0; z < n; z += 1) for (let x = 0; x < n; x += 1) { const a = z * (n + 1) + x, b = a + n + 1; indices.push(a, b, a + 1, b, b + 1, a + 1); }
  return crearObjeto3D(gl, new Float32Array(vertices), new Uint16Array(indices), gl.TRIANGLES, new Float32Array(uv));
}

function crearObjeto3DCesped(gl: WebGL2RenderingContext): Objeto3D {
  const vertices = new Float32Array([
    -0.5, 0, 0,  0, 0, 1,
     0.5, 0, 0,  0, 0, 1,
     0.5, 1, 0,  0, 0, 1,
    -0.5, 1, 0,  0, 0, 1,
  ]);
  const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);
  const uv = new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]);
  return crearObjeto3D(gl, vertices, indices, gl.TRIANGLES, uv);
}

function crearObjeto3DSkybox(gl: WebGL2RenderingContext): Objeto3D {
  return crearObjeto3DEsfera(gl, 48, 24);
}

function crearObjeto3DParalelogramo(gl: WebGL2RenderingContext): Objeto3D {
  const vertices: number[] = [];
  const indices: number[] = [];
  const caras: Array<{ normal: Vector3; esquinas: Vector3[] }> = [
    { normal: [0, 0, 1], esquinas: [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.7, 0.5, 0.5], [-0.3, 0.5, 0.5]] },
    { normal: [0, 0, -1], esquinas: [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.3, 0.5, -0.5], [0.7, 0.5, -0.5]] },
    { normal: [0, 1, 0], esquinas: [[-0.3, 0.5, 0.5], [0.7, 0.5, 0.5], [0.7, 0.5, -0.5], [-0.3, 0.5, -0.5]] },
    { normal: [0, -1, 0], esquinas: [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5]] },
    { normal: [1, 0, 0], esquinas: [[0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.7, 0.5, -0.5], [0.7, 0.5, 0.5]] },
    { normal: [-1, 0, 0], esquinas: [[-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.3, 0.5, 0.5], [-0.3, 0.5, -0.5]] },
  ];
  caras.forEach(({ normal, esquinas }) => {
    const inicio = vertices.length / 6;
    esquinas.forEach(([x, y, z]) => vertices.push(x, y, z, ...normal));
    indices.push(inicio, inicio + 1, inicio + 2, inicio, inicio + 2, inicio + 3);
  });
  return crearObjeto3D(gl, new Float32Array(vertices), new Uint16Array(indices));
}

function crearObjeto3DTrayectoria(gl: WebGL2RenderingContext): Objeto3D {
  const vertices = new Float32Array(24 * 6);
  const indices = new Uint16Array(24);
  for (let indice = 0; indice < indices.length; indice += 1) indices[indice] = indice;
  return crearObjeto3D(gl, vertices, indices, gl.LINE_STRIP);
}

function configurarEstado(gl: WebGL2RenderingContext, lienzo: HTMLCanvasElement): void {
  lienzo.width = ANCHO_CANVAS;
  lienzo.height = ALTO_CANVAS;
  gl.viewport(0, 0, lienzo.width, lienzo.height);
  gl.clearColor(...COLOR_CIELO);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
}

const PROYECCION_3D = mat4.perspective(mat4.create(), Math.PI / 4, ANCHO_CANVAS / ALTO_CANVAS, 0.1, 100);

function configurarEscena(ff: Graficos): void {
  ff.enable(LIGHTING);
  ff.setGlobalAmbient([0.3, 0.3, 0.3, 1]);
  ff.setLight(0, { position: [-1, 2, 1, 0], diffuse: [1, 1, 1, 1] });
  ff.enableLight(0);
  ff.setViewMatrix(mat4.lookAt(mat4.create(), [0, 7, 13], [0, 0.5, -4], [0, 1, 0]));
  ff.setProjectionMatrix(PROYECCION_3D);
}

function configurarControles(): void {
  window.addEventListener('keydown', (event) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) event.preventDefault();
    if (event.code === 'Space' && !event.repeat) disparoPresionado = true;
    if (event.code === 'KeyR' && !event.repeat) reinicioPresionado = true;
    if (event.code === 'KeyC' && !event.repeat) camaraPresionada = true;
    if (event.code === 'KeyV' && !event.repeat) colorPresionado = true;
    if (!event.repeat && ['Digit1', 'Digit2', 'Digit3'].includes(event.code)) estado.fuerza = Number(event.code.slice(-1));
    if (event.code === 'KeyF' && !event.repeat) estado.fuerza = estado.fuerza % 3 + 1;
    teclas.add(event.code);
  });
  window.addEventListener('keyup', (event) => teclas.delete(event.code));
}

function crearObjetivosIniciales(): Objetivo[] {
  return [
    { posicion: [-3.1, alturaTerreno(-3.1, -1.5) + RADIO_OBSTACULO, -1.5], radio: RADIO_OBSTACULO, activo: true },
    { posicion: [0.4, alturaTerreno(0.4, -4.5) + RADIO_OBSTACULO, -4.5], radio: RADIO_OBSTACULO, activo: true },
    { posicion: [3, alturaTerreno(3, -8) + RADIO_OBSTACULO, -8], radio: RADIO_OBSTACULO, activo: true },
  ];
}

function reiniciarJuego(): void {
  estado.torretaX = 0;
  estado.tanqueZ = 3.8; estado.giroTanque = 0; estado.giroTorreta = 0; estado.camara = 0; estado.colorTanque = 0; estado.puntaje = 0;
  estado.elevacion = ELEVACION_INICIAL_GRADOS * GRADOS_A_RADIANES;
  estado.fuerza = FUERZA_INICIAL;
  estado.proyectilDisponible = true;
  estado.objetivos = crearObjetivosIniciales();
}

function transformarCanon(matriz: mat4): void {
  mat4.translate(matriz, matriz, [estado.torretaX, alturaTerreno(estado.torretaX, estado.tanqueZ), estado.tanqueZ]);
  mat4.rotateY(matriz, matriz, estado.giroTanque);
  mat4.translate(matriz, matriz, [0, BASE_CANON_Y, 0]);
  mat4.rotateY(matriz, matriz, estado.giroTorreta);
  mat4.rotateX(matriz, matriz, estado.elevacion);
}

function direccionCanon(): Vector3 {
  const m = mat4.create(); transformarCanon(m);
  const origen = vec3.transformMat4(vec3.create(), [0, 0, 0], m);
  const punta = vec3.transformMat4(vec3.create(), [0, 0, -1], m);
  const direccion = vec3.normalize(vec3.create(), vec3.subtract(vec3.create(), punta, origen));
  return [direccion[0], direccion[1], direccion[2]];
}

function posicionReposoProyectil(): Vector3 {
  const m = mat4.create(); transformarCanon(m);
  const p = vec3.transformMat4(vec3.create(), [0, 0, -(LARGO_CANON + RADIO_PROYECTIL)], m);
  return [p[0], p[1], p[2]];
}

// Calcula cuándo el proyectil toca el suelo.
function calcularTiempoAterrizaje(alturaLanzamiento: number, velocidadVerticalLanzamiento: number): number {
  const a = 0.5 * GRAVEDAD;
  const b = -velocidadVerticalLanzamiento;
  const c = RADIO_PROYECTIL - alturaLanzamiento;
  return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
}

function disparar(): void {
  if (!estado.proyectilDisponible) return;
  const direccion = direccionCanon();
  const velocidad = VELOCIDADES_POR_FUERZA[estado.fuerza - 1];
  const posicionLanzamiento = posicionReposoProyectil();
  const velocidadLanzamiento = direccion.map((componente) => componente * velocidad) as Vector3;
  estado.posicionLanzamientoProyectil = posicionLanzamiento;
  estado.velocidadLanzamientoProyectil = velocidadLanzamiento;
  estado.tiempoVueloProyectil = 0;
  estado.tiempoAterrizajeProyectil = calcularTiempoAterrizaje(posicionLanzamiento[1], velocidadLanzamiento[1]);
  estado.posicionProyectil = posicionLanzamiento;
  estado.proyectilDisponible = false;
}

function actualizarObjeto3DTrayectoria(gl: WebGL2RenderingContext, objeto3D: Objeto3D): void {
  const direccion = direccionCanon();
  const velocidad = VELOCIDADES_POR_FUERZA[estado.fuerza - 1];
  const inicio = posicionReposoProyectil();
  const puntos = 24;
  const tiempoMaximo = direccion[2] < -0.001 ? Math.min(4, (inicio[2] + 12) / (velocidad * -direccion[2])) : 1.4;
  const vertices = new Float32Array(puntos * 8);
  for (let indice = 0; indice < puntos; indice += 1) {
    const t = (indice / (puntos - 1)) * tiempoMaximo;
    const x = inicio[0] + direccion[0] * velocidad * t;
    const y = Math.max(RADIO_PROYECTIL, inicio[1] + direccion[1] * velocidad * t - 0.5 * GRAVEDAD * t * t);
    const z = inicio[2] + direccion[2] * velocidad * t;
    const desplazamiento = indice * 8;
    vertices.set([x, y, z, 0, 1, 0, 0, 0], desplazamiento);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, objeto3D.bufferVertices);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices);
}

function actualizar(deltaTiempo: number): void {
  if (teclas.has('KeyA')) estado.giroTanque += VELOCIDAD_ANGULAR * deltaTiempo;
  if (teclas.has('KeyD')) estado.giroTanque -= VELOCIDAD_ANGULAR * deltaTiempo;
  const avance = (teclas.has('KeyW') ? 1 : 0) - (teclas.has('KeyS') ? 1 : 0);
  let nx = estado.torretaX - Math.sin(estado.giroTanque) * avance * VELOCIDAD_HORIZONTAL * deltaTiempo;
  let nz = estado.tanqueZ - Math.cos(estado.giroTanque) * avance * VELOCIDAD_HORIZONTAL * deltaTiempo;

  const resolverColisionTanque = (cajaObjetivo: AABB) => {
    const cajaTanque = crearAABB(nx, 0.75, nz, RADIO_TANQUE, 0.75, RADIO_TANQUE);
    const [choco, empuje] = verificarColisionAABB(cajaTanque, cajaObjetivo);
    if (choco) {
      nx += empuje[0];
      nz += empuje[2];
    }
  };
  for (const [ox, oz] of OBSTACULOS) {
    resolverColisionTanque(crearAABB(ox, RADIO_OBSTACULO, oz, RADIO_OBSTACULO, RADIO_OBSTACULO, RADIO_OBSTACULO));
  }
  for (const objetivo of estado.objetivos) {
    if (!objetivo.activo) continue;
    const [ox, oy, oz] = objetivo.posicion;
    resolverColisionTanque(crearAABB(ox, oy, oz, objetivo.radio, objetivo.radio, objetivo.radio));
  }

  if (Math.abs(nx) < 9 && Math.abs(nz) < 14) { estado.torretaX = nx; estado.tanqueZ = nz; }
  if (teclas.has('ArrowLeft')) estado.giroTorreta += VELOCIDAD_ANGULAR * deltaTiempo;
  if (teclas.has('ArrowRight')) estado.giroTorreta -= VELOCIDAD_ANGULAR * deltaTiempo;
  if (teclas.has('ArrowUp')) estado.elevacion += VELOCIDAD_ANGULAR * deltaTiempo;
  if (teclas.has('ArrowDown')) estado.elevacion -= VELOCIDAD_ANGULAR * deltaTiempo;
  estado.torretaX = Math.max(-10, Math.min(10, estado.torretaX));
  estado.tanqueZ = Math.max(-14, Math.min(8, estado.tanqueZ));
  estado.elevacion = Math.max(ELEVACION_MINIMA, Math.min(ELEVACION_MAXIMA, estado.elevacion));

  if (disparoPresionado) disparar();
  disparoPresionado = false;
  if (reinicioPresionado) reiniciarJuego();
  reinicioPresionado = false;
  if (camaraPresionada) estado.camara = (estado.camara + 1) % 4;
  camaraPresionada = false;
  if (colorPresionado) estado.colorTanque = (estado.colorTanque + 1) % 3;
  colorPresionado = false;

  if (estado.proyectilDisponible) return;
  estado.tiempoVueloProyectil = Math.min(estado.tiempoVueloProyectil + deltaTiempo, estado.tiempoAterrizajeProyectil);
  const t = estado.tiempoVueloProyectil;
  const [lx, ly, lz] = estado.posicionLanzamientoProyectil;
  const [vx, vy, vz] = estado.velocidadLanzamientoProyectil;
  estado.posicionProyectil = [lx + vx * t, ly + vy * t - 0.5 * GRAVEDAD * t * t, lz + vz * t];
  if (estado.posicionProyectil[1] <= alturaTerreno(estado.posicionProyectil[0], estado.posicionProyectil[2]) + RADIO_PROYECTIL || estado.tiempoVueloProyectil >= estado.tiempoAterrizajeProyectil) {
    estado.proyectilDisponible = true;
    return;
  }
  const cajaProyectil = crearAABB(
    estado.posicionProyectil[0],
    estado.posicionProyectil[1],
    estado.posicionProyectil[2],
    RADIO_PROYECTIL,
    RADIO_PROYECTIL,
    RADIO_PROYECTIL,
  );
  for (const [ox, oz] of OBSTACULOS) {
    const cajaObstaculo = crearAABB(ox, RADIO_OBSTACULO, oz, RADIO_OBSTACULO, RADIO_OBSTACULO, RADIO_OBSTACULO);
    const [choco] = verificarColisionAABB(cajaProyectil, cajaObstaculo);
    if (choco) {
      estado.proyectilDisponible = true;
      return;
    }
  }
  for (const objetivo of estado.objetivos) {
    if (!objetivo.activo) continue;
    const [ox, oy, oz] = objetivo.posicion;
    const cajaObjetivo = crearAABB(ox, oy, oz, objetivo.radio, objetivo.radio, objetivo.radio);
    const [choco] = verificarColisionAABB(cajaProyectil, cajaObjetivo);
    if (choco) {
      objetivo.activo = false;
      estado.puntaje += 100;
      estado.proyectilDisponible = true;
      return;
    }
  }
}

const modelo = mat4.create();
const matrizNormal = mat3.create();

const MATERIAL_MATE: { specular: Color; shininess: number } = { specular: [0, 0, 0, 1], shininess: 0 };

// Esta función evita repetir la misma configuración cada vez que dibujo una pieza.
function dibujarObjeto(
  gl: WebGL2RenderingContext,
  ff: Graficos,
  objeto3D: Objeto3D,
  color: Color,
  transformacion: (matriz: mat4) => void,
  material: { specular: Color; shininess: number } = MATERIAL_MATE,
): void {
  ff.setMaterial({ ambient: color, diffuse: color, specular: material.specular, shininess: material.shininess });
  mat4.identity(modelo);
  transformacion(modelo);
  ff.setModelMatrix(modelo);
  ff.setNormalMatrix(mat3.normalFromMat4(matrizNormal, modelo));
  gl.bindVertexArray(objeto3D.vao);
  ff.drawElements(objeto3D.modo, objeto3D.cantidad, objeto3D.tipoIndice, 0);
}

function dibujandoAMondonguito(
  gl: WebGL2RenderingContext,
  ff: Graficos,
  cubo: Objeto3D,
  barra: Objeto3D,
  esfera: Objeto3D,
  cilindro: Objeto3D,
): void {
  const x = estado.torretaX;
  const z = estado.tanqueZ;
  const y = alturaTerreno(x, z);
  const metal = { specular: BRILLO_METAL, shininess: BRILLO_METAL_INTENSIDAD };
  const base = (m: mat4) => { mat4.translate(m, m, [x, y, z]); mat4.rotateY(m, m, estado.giroTanque); };
  const coloresCasco: Color[] = [[0.55, 0.78, 0.45, 1], [0.40, 0.65, 1.0, 1], [0.98, 0.50, 0.32, 1]];

  for (const lado of [-0.9, 0.9]) {
    dibujarObjeto(gl, ff, cubo, COLOR_ORUGA, (m) => {
      base(m); mat4.translate(m, m, [lado, 0.3, 0]);
      mat4.scale(m, m, [0.45, 0.55, 1.5]);
    });
  }

  ff.enable(TEXTURE_2D);
  dibujarObjeto(gl, ff, cubo, coloresCasco[estado.colorTanque], (m) => { base(m); mat4.translate(m, m, [0, 0.65, 0]); mat4.scale(m, m, [2.4, 0.65, 1.8]); }, metal);
  dibujarObjeto(gl, ff, cubo, COLOR_CABINA, (m) => { base(m); mat4.translate(m, m, [0, 1.15, 0]); mat4.rotateY(m, m, estado.giroTorreta); mat4.scale(m, m, [1.35, 0.45, 1.25]); }, metal);
  ff.disable(TEXTURE_2D);
  dibujarObjeto(gl, ff, cilindro, COLOR_CANON, (m) => {
    transformarCanon(m);
    mat4.translate(m, m, [0, 0, -LARGO_CANON / 2]);
    mat4.scale(m, m, [0.28, 0.28, LARGO_CANON]);
  }, metal);
  dibujarObjeto(gl, ff, cilindro, COLOR_CANON, (m) => {
    transformarCanon(m);
    mat4.translate(m, m, [0, 0, -LARGO_CANON]);
    mat4.scale(m, m, [0.38, 0.38, 0.3]);
  }, metal);

  for (let nivel = 0; nivel < 3; nivel += 1) {
    dibujarObjeto(gl, ff, barra, nivel < estado.fuerza ? BARRA_ACTIVA : BARRA_INACTIVA, (m) => {
      base(m); mat4.translate(m, m, [1.15, 0.85 + nivel * 0.22, 0.93]);
      mat4.scale(m, m, [0.45, 0.12, 0.08]);
    });
  }
  if (estado.proyectilDisponible && estado.camara !== 2) {
    dibujarObjeto(gl, ff, esfera, COLOR_PROYECTIL, (m) => {
      const [px, py, pz] = posicionReposoProyectil();
      mat4.translate(m, m, [px, py, pz]);
      mat4.scale(m, m, [RADIO_PROYECTIL, RADIO_PROYECTIL, RADIO_PROYECTIL]);
    });
  }
}

function renderizar(
  gl: WebGL2RenderingContext,
  ff: Graficos,
  figuras: { cubo: Objeto3D; bloque: Objeto3D; barra: Objeto3D; plano: Objeto3D; cesped: Objeto3D; esfera: Objeto3D; trayectoria: Objeto3D; cilindro: Objeto3D; skybox: Objeto3D },
  texturaTerreno: WebGLTexture,
  texturaCamuflaje: WebGLTexture,
  texturaSkybox: WebGLTexture,
  texturaBloque: WebGLTexture,
  texturaCesped: WebGLTexture,
  texturaTnt: WebGLTexture,
): void {
  const y = alturaTerreno(estado.torretaX, estado.tanqueZ);
  let centroSkybox: Vector3;
  if (estado.camara === 0) {
    const sinG = Math.sin(estado.giroTanque);
    const cosG = Math.cos(estado.giroTanque);
    centroSkybox = [estado.torretaX + sinG * 9.5, y + 5.5, estado.tanqueZ + cosG * 9.5];
    ff.setViewMatrix(mat4.lookAt(mat4.create(), centroSkybox, [estado.torretaX - sinG * 4, y + 1.2, estado.tanqueZ - cosG * 4], [0, 1, 0]));
  } else if (estado.camara === 1) {
    centroSkybox = [estado.torretaX, y + 18, estado.tanqueZ + 1];
    ff.setViewMatrix(mat4.lookAt(mat4.create(), centroSkybox, [estado.torretaX, y, estado.tanqueZ], [0, 0, -1]));
  } else if (estado.camara === 2) {
    const p = posicionReposoProyectil();
    const d = direccionCanon();
    const ojo: Vector3 = [p[0] + d[0] * 0.25, p[1] + d[1] * 0.25, p[2] + d[2] * 0.25];
    const arriba: Vector3 = Math.abs(d[1]) > 0.99 ? [0, 0, -1] : [0, 1, 0];
    centroSkybox = ojo;
    ff.setViewMatrix(mat4.lookAt(mat4.create(), ojo, [ojo[0] + d[0] * 6, ojo[1] + d[1] * 6, ojo[2] + d[2] * 6], arriba));
  } else {
    centroSkybox = [0, 7, 13];
    ff.setViewMatrix(mat4.lookAt(mat4.create(), centroSkybox, [0, 1, -3], [0, 1, 0]));
  }
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texturaSkybox);
  ff.disable(LIGHTING); ff.enable(TEXTURE_2D);
  // La esfera sigue a la cámara y no escribe en profundidad para quedar siempre al fondo
  gl.depthMask(false);
  gl.disable(gl.CULL_FACE);
  dibujarObjeto(gl, ff, figuras.skybox, [1, 1, 1, 1], (m) => {
    mat4.translate(m, m, centroSkybox);
    mat4.rotateY(m, m, -0.5);
    mat4.scale(m, m, [60, 60, 60]);
  });
  gl.enable(gl.CULL_FACE);
  gl.depthMask(true);
  ff.disable(TEXTURE_2D); ff.enable(LIGHTING);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texturaTerreno);
  ff.enable(TEXTURE_2D);
  dibujarObjeto(gl, ff, figuras.plano, [1, 1, 1, 1], (m) => mat4.identity(m));
  ff.disable(TEXTURE_2D);
  gl.bindTexture(gl.TEXTURE_2D, texturaCesped);
  ff.disable(LIGHTING); ff.enable(TEXTURE_2D);
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.disable(gl.CULL_FACE); gl.depthMask(false);
  // Billboard cilíndrico: gira solo en Y para mirar siempre a la cámara
  for (const [x, z, escala] of MATAS_CESPED) {
    const anguloBillboard = Math.atan2(centroSkybox[0] - x, centroSkybox[2] - z);
    dibujarObjeto(gl, ff, figuras.cesped, [1, 1, 1, 1], (m) => {
      mat4.translate(m, m, [x, alturaTerreno(x, z), z]);
      mat4.rotateY(m, m, anguloBillboard);
      mat4.scale(m, m, [escala, escala, escala]);
    });
  }
  gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
  ff.disable(TEXTURE_2D); ff.enable(LIGHTING);
  gl.bindTexture(gl.TEXTURE_2D, texturaBloque);
  ff.enable(TEXTURE_2D);
  for (const [x, z] of OBSTACULOS) {
    dibujarObjeto(gl, ff, figuras.bloque, [1, 1, 1, 1], (m) => {
      mat4.translate(m, m, [x, alturaTerreno(x, z) + RADIO_OBSTACULO, z]);
      mat4.scale(m, m, [RADIO_OBSTACULO * 2, RADIO_OBSTACULO * 2, RADIO_OBSTACULO * 2]);
    });
  }
  ff.disable(TEXTURE_2D);
  gl.bindTexture(gl.TEXTURE_2D, texturaCamuflaje);
  dibujandoAMondonguito(gl, ff, figuras.cubo, figuras.barra, figuras.esfera, figuras.cilindro);
  if (estado.proyectilDisponible) {
    actualizarObjeto3DTrayectoria(gl, figuras.trayectoria);
    dibujarObjeto(gl, ff, figuras.trayectoria, COLOR_TRAYECTORIA, (m) => mat4.identity(m));
  }
  if (!estado.proyectilDisponible) {
    dibujarObjeto(gl, ff, figuras.esfera, COLOR_PROYECTIL, (m) => {
      mat4.translate(m, m, estado.posicionProyectil);
      mat4.scale(m, m, [RADIO_PROYECTIL, RADIO_PROYECTIL, RADIO_PROYECTIL]);
    });
  }
  gl.bindTexture(gl.TEXTURE_2D, texturaTnt);
  ff.enable(TEXTURE_2D);
  for (const objetivo of estado.objetivos) {
    if (!objetivo.activo) continue;
    dibujarObjeto(gl, ff, figuras.bloque, [1, 1, 1, 1], (m) => {
      mat4.translate(m, m, objetivo.posicion);
      mat4.scale(m, m, [objetivo.radio * 2, objetivo.radio * 2, objetivo.radio * 2]);
    });
  }
  ff.disable(TEXTURE_2D);
}

function ejecutar(lienzo: HTMLCanvasElement): void {
  const gl = obtenerContexto(lienzo);
  const ff = createFixedFunction(gl, { debug: true });
  const figuras = {
    cubo: crearObjeto3DCubo(gl),
    bloque: crearObjeto3DBloque(gl),
    barra: crearObjeto3DParalelogramo(gl),
    plano: crearObjeto3DPlano(gl),
    cesped: crearObjeto3DCesped(gl),
    skybox: crearObjeto3DSkybox(gl),
    esfera: crearObjeto3DEsfera(gl),
    trayectoria: crearObjeto3DTrayectoria(gl),
    cilindro: crearObjeto3DCilindro(gl),
  };
  const texturaTerreno = crearTexturaTerreno(gl);
  const texturaCamuflaje = crearTexturaCamuflaje(gl);
  const texturaSkybox = crearTexturaSkyboxNoche(gl);
  const texturaBloque = crearTexturaBloque(gl);
  const texturaCesped = crearTexturaCesped(gl);
  const texturaTnt = crearTexturaTnt(gl);
  const hud = crearHud(gl);
  configurarEstado(gl, lienzo);
  configurarEscena(ff);
  configurarControles();
  reiniciarJuego();

  let ultimoTiempo: number | null = null;
  function cuadro(ahora: number): void {
    if (ultimoTiempo === null) ultimoTiempo = ahora;
    const deltaTiempo = Math.min((ahora - ultimoTiempo) / 1000, DT_MAXIMO);
    ultimoTiempo = ahora;
    actualizar(deltaTiempo);
    renderizar(gl, ff, figuras, texturaTerreno, texturaCamuflaje, texturaSkybox, texturaBloque, texturaCesped, texturaTnt);
    hud.renderizar(ff, estado, PROYECCION_3D);
    requestAnimationFrame(cuadro);
  }
  requestAnimationFrame(cuadro);
}

const lienzo = document.createElement('canvas');
document.getElementById('stage')!.append(lienzo);
ejecutar(lienzo);
