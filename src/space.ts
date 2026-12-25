import { config } from './config';
import type { Circle } from './path/dft';
import type { createPen } from './pen';
import { fillRipples, LAGS } from './ripples';
import type { Bodies } from './scene';
import { BROAD, broadTile, FINE, fineTile, RANGE, SPECK } from './speckle';

/** The circles that bend space, then the pen and the cursor. */
const MASSES = config.space.bodies + 2;

const vertex = `#version 300 es
void main() {
  // One triangle that covers the screen.
  gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec3 view;            // CSS px per pixel across and down, and the height
uniform vec4 masses[${MASSES}];  // centre, Einstein radius squared, softening squared
uniform vec4 ripple;          // centre, samples per px, height
uniform vec2 reach;           // size of the calm centre, and distance to fade over
uniform sampler2D past;
uniform sampler2D fine;
uniform sampler2D broad;
uniform vec3 base;
uniform vec4 look;            // tile sizes, then contrasts
out vec4 color;

void main() {
  vec2 seen = vec2(gl_FragCoord.x * view.x, view.z - gl_FragCoord.y * view.y);

  // The gravitational lens equation, beta = theta - thetaE^2 / theta, for every
  // mass at once. The softening keeps it finite, so the grain never tears.
  vec2 source = seen;
  for (int i = 0; i < ${MASSES}; i++) {
    vec2 theta = seen - masses[i].xy;
    source -= theta * masses[i].z / (dot(theta, theta) + masses[i].w);
  }

  // Ripples push the grain gently out and back along the way they travel.
  vec2 away = seen - ripple.xy;
  float square = dot(away, away);
  float soft = square + reach.x * reach.x;
  float distance = sqrt(square);
  float lag = min(distance * ripple.z, ${LAGS - 1}.0);
  int early = min(int(lag), ${LAGS - 2});
  vec4 sent = mix(texelFetch(past, ivec2(early, 0), 0), texelFetch(past, ivec2(early + 1, 0), 0), lag - float(early));
  float spiral = (sent.x * (away.x * away.x - away.y * away.y) + sent.y * 2.0 * away.x * away.y) / soft;
  source -= away / sqrt(soft) * (spiral + sent.z) * ripple.w / (1.0 + distance / reach.y);

  vec3 specks = texture(fine, source / look.x).rgb - 0.5;
  vec3 tones = texture(broad, source / look.y).rgb - 0.5;
  color = vec4(base + (specks * look.z + tones * look.w) * ${(RANGE * 2).toFixed(1)}, 1.0);
}`;

function build(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  [fineTile(), broadTile()].forEach((pixels, i) => {
    const size = i === 0 ? FINE : BROAD;
    gl.activeTexture(gl.TEXTURE1 + i);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    // Keeps specks crisp along an arc while they are squeezed across it.
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  });
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

  const at = (name: string) => gl.getUniformLocation(program, name);
  const { background, grainSize, contrast, softContrast } = config.space;
  gl.uniform1i(at('past'), 0);
  gl.uniform1i(at('fine'), 1);
  gl.uniform1i(at('broad'), 2);
  gl.uniform3fv(at('base'), [1, 3, 5].map((i) => parseInt(background.slice(i, i + 2), 16) / 255));
  // The broad tile is a size that never lines up with the fine one.
  gl.uniform4f(at('look'), (FINE / SPECK) * grainSize, BROAD * 4.3, contrast, softContrast);
  return { view: at('view'), masses: at('masses'), ripple: at('ripple'), reach: at('reach') };
}

type Cursor = { x: number; y: number; strength: number };

/** The grain behind everything, bent by the circles. Null if WebGL is missing. */
export function createSpace(canvas: HTMLCanvasElement, circles: Circle[], redraw: () => void) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  let places = gl && build(gl);
  if (!gl || !places) return null;

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    places = null;
    // Browsers show a white box in place of a lost canvas.
    canvas.style.visibility = 'hidden';
  });
  canvas.addEventListener('webglcontextrestored', () => {
    places = build(gl);
    redraw();
    if (places) canvas.style.visibility = '';
  });

  const masses = new Float32Array(MASSES * 4);
  const past = new Float32Array(LAGS * 4);

  return {
    resize(width: number, height: number): void {
      const { maxPixelRatio, touchPixelRatio } = config.space;
      const cap = matchMedia('(pointer: coarse)').matches ? touchPixelRatio : maxPixelRatio;
      const ratio = Math.min(devicePixelRatio, cap);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    },

    /** Depends only on the moment on the timeline, plus the cursor on the intro page. */
    draw(width: number, height: number, bodies: Bodies, pen: ReturnType<typeof createPen>, time: number, cursor: Cursor): void {
      if (!places) return;
      const { bending, softness, penBending, rippleSpeed, cursorStrength, cursorRadius } = config.space;
      const side = Math.min(width, height);
      // Only the pull weakens as the circles fade. The softening stays, so the grain
      // flattens where it is instead of closing to a point.
      const put = (i: number, x: number, y: number, einstein: number) => {
        const square = einstein * einstein;
        masses.set([x, y, square * bodies.presence, Math.max(square * softness * softness, 1)], i * 4);
      };
      bodies.circles.forEach(({ x, y, r }, i) => put(i, x, y, r * bending));
      put(MASSES - 2, bodies.pen.x, bodies.pen.y, side * penBending);
      const spread = cursorRadius * cursorRadius;
      masses.set([cursor.x, cursor.y, spread * cursorStrength * cursor.strength, spread], (MASSES - 1) * 4);

      // Look far enough back to cover the whole screen.
      const { x, y } = bodies.source;
      const farthest = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
      const speed = (rippleSpeed * Math.hypot(width, height)) / 2;
      fillRipples(past, circles, pen, time, farthest / speed);

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, LAGS, 1, 0, gl.RGBA, gl.FLOAT, past);
      gl.uniform3f(places.view, width / canvas.width, height / canvas.height, height);
      gl.uniform4fv(places.masses, masses);
      gl.uniform4f(places.ripple, x, y, (LAGS - 1) / farthest, side);
      gl.uniform2f(places.reach, side * 0.12, farthest * 0.6);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
