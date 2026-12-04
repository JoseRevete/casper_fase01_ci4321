import { mat3, mat4 } from 'gl-matrix';
import fuenteMinecraftUrl from './assets/minecraft-ascii.png';
import iconosMinecraftUrl from './assets/minecraft-icons.png';
import { ANCHO_CANVAS, ALTO_CANVAS, type Color } from './constants';
import { ATTRIB, LIGHTING, TEXTURE_2D, type FixedFunction } from './vendor/ff/ff';

export interface EstadoHud {
  camara: number;
  puntaje: number;
  fuerza: number;
}

interface NodoHud {
  x: number;
  y: number;
  visible?: boolean;
  dibujar?: (m: mat4) => void;
  hijos: NodoHud[];
}

const CELDAS = 16;
const CELDA_PX = 8;
const ICONOS_TAM = 256;
const CAMARAS = ['3RA PERSONA', 'CENITAL', '1RA PERSONA', 'FIJA'] as const;
const CONTROLES_1 = 'W/S: AVANZAR    A/D: GIRAR    FLECHAS: APUNTAR    ESPACIO: DISPARAR';
const CONTROLES_2 = '1-3 / F: FUERZA    C: CAMARA    V: COLOR    R: REINICIAR';

function crearQuad(gl: WebGL2RenderingContext): WebGLVertexArrayObject {
  const vertices = new Float32Array([
    0, 0, 0,  0, 0, 1,  0, 0,
    1, 0, 0,  0, 0, 1,  1, 0,
    1, 1, 0,  0, 0, 1,  1, 1,
    0, 1, 0,  0, 0, 1,  0, 1,
  ]);
  const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);
  const vao = gl.createVertexArray()!;
  const vbo = gl.createBuffer()!;
  const ebo = gl.createBuffer()!;

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(ATTRIB.POSITION);
  gl.vertexAttribPointer(ATTRIB.POSITION, 3, gl.FLOAT, false, 32, 0);
  gl.enableVertexAttribArray(ATTRIB.NORMAL);
  gl.vertexAttribPointer(ATTRIB.NORMAL, 3, gl.FLOAT, false, 32, 12);
  gl.enableVertexAttribArray(ATTRIB.UV);
  gl.vertexAttribPointer(ATTRIB.UV, 2, gl.FLOAT, false, 32, 24);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return vao;
}

function crearTexturaBlanca(gl: WebGL2RenderingContext): WebGLTexture {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  return tex;
}

function cargarTexturaPixel(gl: WebGL2RenderingContext, url: string): WebGLTexture {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
  const img = new Image();
  img.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  };
  img.src = url;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

function crearFuenteMinecraft(gl: WebGL2RenderingContext): { tex: WebGLTexture; anchos: Uint8Array } {
  const tex = gl.createTexture()!;
  const anchos = new Uint8Array(128).fill(6);
  anchos[32] = 4;

  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));

  const img = new Image();
  img.onload = () => {
    // Mide el ancho real de cada letra en ascii.png para que no queden huecos raros
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, 128, 128);

    for (let code = 33; code < 128; code += 1) {
      const col = code % CELDAS;
      const fila = Math.floor(code / CELDAS);
      let maxX = 0;
      for (let py = 0; py < CELDA_PX; py += 1) {
        for (let px = 0; px < CELDA_PX; px += 1) {
          const idx = ((fila * CELDA_PX + py) * 128 + (col * CELDA_PX + px)) * 4;
          if (data[idx + 3] > 0 && px > maxX) maxX = px;
        }
      }
      anchos[code] = maxX + 2;
    }

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  };
  img.src = fuenteMinecraftUrl;

  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return { tex, anchos };
}

export function crearHud(gl: WebGL2RenderingContext) {
  const quad = crearQuad(gl);
  const texBlanca = crearTexturaBlanca(gl);
  const texIconos = cargarTexturaPixel(gl, iconosMinecraftUrl);
  const fuente = crearFuenteMinecraft(gl);

  const proyOrtho = mat4.ortho(mat4.create(), 0, ANCHO_CANVAS, ALTO_CANVAS, 0, -1, 1);
  const id4 = mat4.create();
  const id3 = mat3.create();
  const uvMat = mat3.create();
  const tmpMat = mat4.create();

  function cuadro(ff: FixedFunction, base: mat4, ancho: number, alto: number, color: Color): void {
    gl.bindTexture(gl.TEXTURE_2D, texBlanca);
    ff.setTextureMatrix(id3);
    ff.setColor(color);
    mat4.scale(tmpMat, base, [ancho, alto, 1]);
    ff.setModelMatrix(tmpMat);
    ff.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  }

  function icono(
    ff: FixedFunction,
    base: mat4,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    ancho: number,
    alto: number,
    color: Color = [1, 1, 1, 1],
  ): void {
    gl.bindTexture(gl.TEXTURE_2D, texIconos);
    mat3.set(
      uvMat,
      sw / ICONOS_TAM, 0, 0,
      0, sh / ICONOS_TAM, 0,
      sx / ICONOS_TAM, sy / ICONOS_TAM, 1,
    );
    ff.setTextureMatrix(uvMat);
    ff.setColor(color);
    mat4.scale(tmpMat, base, [ancho, alto, 1]);
    ff.setModelMatrix(tmpMat);
    ff.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  }

  function medirTexto(str: string, escala: number): number {
    let total = 0;
    for (let i = 0; i < str.length; i += 1) {
      const code = str.charCodeAt(i);
      if (code >= 32 && code < 128) total += fuente.anchos[code] * escala;
    }
    return total;
  }

  function texto(ff: FixedFunction, base: mat4, str: string, escala: number, color: Color): void {
    const tam = CELDA_PX * escala;
    const uStep = 1 / CELDAS;
    gl.bindTexture(gl.TEXTURE_2D, fuente.tex);
    ff.setColor(color);

    let cursorX = 0;
    for (let i = 0; i < str.length; i += 1) {
      const code = str.charCodeAt(i);
      if (code < 32 || code >= 128) continue;
      if (code !== 32) {
        const col = code % CELDAS;
        const fila = Math.floor(code / CELDAS);
        mat3.set(uvMat, uStep, 0, 0, 0, uStep, 0, col * uStep, fila * uStep, 1);
        ff.setTextureMatrix(uvMat);

        mat4.translate(tmpMat, base, [cursorX, 0, 0]);
        mat4.scale(tmpMat, tmpMat, [tam, tam, 1]);
        ff.setModelMatrix(tmpMat);
        ff.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
      }
      cursorX += fuente.anchos[code] * escala;
    }
  }

  function recorrer(nodo: NodoHud, padre: mat4): void {
    if (nodo.visible === false) return;
    const m = mat4.translate(mat4.create(), padre, [nodo.x, nodo.y, 0]);
    if (nodo.dibujar) nodo.dibujar(m);
    for (const hijo of nodo.hijos) recorrer(hijo, m);
  }

  function renderizar(ff: FixedFunction, estado: EstadoHud, proyeccion3D: mat4): void {
    const fondo: Color = [0, 0, 0, 0.45];
    const blanco: Color = [1, 1, 1, 1];

    const txtCam = `CAM: ${CAMARAS[estado.camara] ?? CAMARAS[0]}`;
    const txtPuntos = `PUNTOS ${String(estado.puntaje).padStart(4, '0')}`;
    const anchoCam = medirTexto(txtCam, 2) + 24;
    const anchoPuntos = medirTexto(txtPuntos, 2) + 24;
    const anchoControles1 = medirTexto(CONTROLES_1, 2);
    const anchoControles2 = medirTexto(CONTROLES_2, 2);
    const anchoPanelControles = Math.max(anchoControles1, anchoControles2) + 36;
    const anchoBarraLlena = Math.round((182 * estado.fuerza) / 3);

    const raiz: NodoHud = {
      x: 0,
      y: 0,
      hijos: [
        {
          x: 14,
          y: 14,
          dibujar: (m) => cuadro(ff, m, anchoCam, 38, fondo),
          hijos: [
            { x: 12, y: 11, dibujar: (m) => texto(ff, m, txtCam, 2, blanco), hijos: [] },
          ],
        },
        {
          x: Math.round(ANCHO_CANVAS / 2 - anchoPuntos / 2),
          y: 14,
          dibujar: (m) => cuadro(ff, m, anchoPuntos, 38, fondo),
          hijos: [
            { x: 12, y: 11, dibujar: (m) => texto(ff, m, txtPuntos, 2, blanco), hijos: [] },
          ],
        },
        {
          x: ANCHO_CANVAS - 294,
          y: 14,
          dibujar: (m) => cuadro(ff, m, 280, 38, fondo),
          hijos: [
            { x: 12, y: 11, dibujar: (m) => texto(ff, m, 'FUERZA', 2, blanco), hijos: [] },
            { x: 88, y: 14, dibujar: (m) => icono(ff, m, 0, 64, 182, 5, 182, 10), hijos: [] },
            { x: 88, y: 14, dibujar: (m) => icono(ff, m, 0, 69, anchoBarraLlena, 5, anchoBarraLlena, 10), hijos: [] },
          ],
        },
        {
          x: ANCHO_CANVAS / 2 - 15,
          y: ALTO_CANVAS / 2 - 15,
          visible: estado.camara === 2,
          dibujar: (m) => icono(ff, m, 0, 0, 15, 15, 30, 30),
          hijos: [],
        },
        {
          x: Math.round((ANCHO_CANVAS - anchoPanelControles) / 2),
          y: ALTO_CANVAS - 70,
          dibujar: (m) => cuadro(ff, m, anchoPanelControles, 56, fondo),
          hijos: [
            { x: Math.round((anchoPanelControles - anchoControles1) / 2), y: 10, dibujar: (m) => texto(ff, m, CONTROLES_1, 2, blanco), hijos: [] },
            { x: Math.round((anchoPanelControles - anchoControles2) / 2), y: 32, dibujar: (m) => texto(ff, m, CONTROLES_2, 2, blanco), hijos: [] },
          ],
        },
      ],
    };

    // Cámara ortográfica encima de la escena 3D sin limpiar el buffer de color
    ff.setProjectionMatrix(proyOrtho);
    ff.setViewMatrix(id4);
    ff.disable(LIGHTING);
    ff.enable(TEXTURE_2D);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(quad);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    recorrer(raiz, id4);

    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(null);
    ff.setTextureMatrix(id3);
    ff.setColor(blanco);
    ff.disable(TEXTURE_2D);
    ff.enable(LIGHTING);
    ff.setProjectionMatrix(proyeccion3D);
  }

  return { renderizar };
}
