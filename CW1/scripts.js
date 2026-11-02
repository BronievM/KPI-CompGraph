window.addEventListener("load", setup_canvas_letters);

const TEXT = ["К", "М", "М"];

const GLYPHS = {
  "К": { width: 1.4, strokes: [[0.15, 0.0, 0.15, 2.0], [0.3, 1.0, 1.2, 2.0], [0.5, 1.2, 1.25, 0.0]] },
  "М": { width: 1.5, strokes: [[0.15, 0.0, 0.15, 2.0], [1.35, 0.0, 1.35, 2.0], [0.2, 1.95, 0.75, 0.9], [1.3, 1.95, 0.75, 0.9]] },
};

const THICKNESS = 0.3;  
const DEPTH = 0.2;       
const GAP = 0.4;   
 
const palette = [
  [1.0, 0.3, 0.3],
  [1.0, 0.8, 0.2],
  [0.3, 0.9, 0.5],
  [0.3, 0.6, 1.0],
  [0.8, 0.4, 1.0],
  [1.0, 0.5, 0.1],
];

function setup_canvas_letters() {
  const canvas = document.querySelector("#canvas-letters");
  const gl = canvas.getContext("webgl");

  if (!gl) {
    alert("Unable to initialize WebGL. Your browser or machine may not support it.");
    return;
  }

  gl.viewport(0, 0, canvas.width, canvas.height);

  const vsSource = `
    attribute vec3 aVertexPosition;
    attribute vec3 aVertexColor;
    uniform mat4 uMatrix;
    varying lowp vec3 vColor;
    void main(void) {
      gl_Position = uMatrix * vec4(aVertexPosition, 1.0);
      vColor = aVertexColor;
    }
  `;
  const fsSource = `
    varying lowp vec3 vColor;
    void main(void) {
      gl_FragColor = vec4(vColor, 1.0);
    }
  `;
 
  const shaderProgram = initShaderProgram(gl, vsSource, fsSource);
  if (!shaderProgram) return;
  const programInfo = {
    program: shaderProgram,
    attribLocations: {
      vertexPosition: gl.getAttribLocation(shaderProgram, "aVertexPosition"),
      vertexColor: gl.getAttribLocation(shaderProgram, "aVertexColor"),
    },
    uniformLocations: {
      matrix: gl.getUniformLocation(shaderProgram, "uMatrix"),
    },
  };
 
  // Геометрія літер (кожен штрих - призма)
  const mesh = createLetters(TEXT);
  const positionBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.positions), gl.STATIC_DRAW);
  const colorBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, colorBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.colors), gl.STATIC_DRAW);
  const indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.indices), gl.STATIC_DRAW);
 
  gl.enable(gl.DEPTH_TEST);

  const projection = perspective(Math.PI / 4, canvas.width / canvas.height, 0.1, 30);
  const view = translation(0, 0, -6);
  let time = 0.0;
 
  function render() {
    time += 0.02;
 
    // Колір фону
    gl.clearColor(0.12, 0.14, 0.25, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(programInfo.program);
 
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.vertexAttribPointer(programInfo.attribLocations.vertexPosition, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(programInfo.attribLocations.vertexPosition);
    gl.bindBuffer(gl.ARRAY_BUFFER, colorBuffer);
    gl.vertexAttribPointer(programInfo.attribLocations.vertexColor, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(programInfo.attribLocations.vertexColor);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
 
    // Анімація (рівномірне обертання навколо осі Y і плавне збільшення/зменшення)
    const model = rotationY(time);
    const scale = 1.0 + 0.15 * Math.sin(time * 1.5);
    const scaleMatrix = scaling(scale, scale, scale);
    const transform = multiply(model, scaleMatrix);
    const matrix = multiply(projection, multiply(view, transform));

    gl.uniformMatrix4fv(programInfo.uniformLocations.matrix, false, matrix);
    gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
    requestAnimationFrame(render);
  }
  render();
}
 
// Створення вершин, кольорів та індексів для всіх літер
function createLetters(text) {
  const positions = [], colors = [], indices = [];
  let totalWidth = 0;
  text.forEach((ch) => { totalWidth += GLYPHS[ch].width; });
  totalWidth += GAP * (text.length - 1);
 
  let offsetX = -totalWidth / 2;
  let strokeIndex = 0;
  for (const ch of text) {
    for (const s of GLYPHS[ch].strokes) {
      const color = palette[strokeIndex % palette.length];
      const d = DEPTH + 0.002 * strokeIndex;
      addPrism(positions, colors, indices, offsetX + s[0], s[1] - 1.0, offsetX + s[2], s[3] - 1.0, d, color);
      strokeIndex++;
    }
    offsetX += GLYPHS[ch].width + GAP;
  }
  return { positions, colors, indices };
}
 
function addPrism(positions, colors, indices, x1, y1, x2, y2, d, color) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const nx = -dy / len * THICKNESS / 2;
  const ny = dx / len * THICKNESS / 2;
  const corners = [
    [x1 + nx, y1 + ny], [x2 + nx, y2 + ny],
    [x2 - nx, y2 - ny], [x1 - nx, y1 - ny],
  ];
  const side = color.map((c) => c * 0.6);
 
  const base = positions.length / 3;
  for (const z of [d, -d]) {
    for (const c of corners) {
      positions.push(c[0], c[1], z);
      colors.push(...color);
    }
  }
  indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  indices.push(base + 4, base + 6, base + 5, base + 4, base + 7, base + 6);
 
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const b = positions.length / 3;
    positions.push(corners[i][0], corners[i][1], d, corners[j][0], corners[j][1], d,
                   corners[j][0], corners[j][1], -d, corners[i][0], corners[i][1], -d);
    for (let k = 0; k < 4; k++) colors.push(...side);
    indices.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
}
 
// Матриці 4x4 (column-major)
function multiply(a, b) {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[col * 4 + k];
      out[col * 4 + row] = sum;
    }
  }
  return out;
}
 
function translation(tx, ty, tz) {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, tx, ty, tz, 1]);
}
 
function scaling(sx, sy, sz) {
  return new Float32Array([sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, 0, 0, 0, 1]);
}
 
function rotationY(b) {
  const c = Math.cos(b), s = Math.sin(b);
  return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
}
 
function perspective(fov, aspect, n, f) {
  const k = 1 / Math.tan(fov / 2);
  return new Float32Array([
    k / aspect, 0, 0, 0,
    0, k, 0, 0,
    0, 0, (f + n) / (n - f), -1,
    0, 0, 2 * f * n / (n - f), 0,
  ]);
}
 
function initShaderProgram(gl, vsSource, fsSource) {
  const vertexShader = loadShader(gl, gl.VERTEX_SHADER, vsSource);
  const fragmentShader = loadShader(gl, gl.FRAGMENT_SHADER, fsSource);
  const shaderProgram = gl.createProgram();
  gl.attachShader(shaderProgram, vertexShader);
  gl.attachShader(shaderProgram, fragmentShader);
  gl.linkProgram(shaderProgram);
  if (!gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) {
    alert("Unable to initialize the shader program: " + gl.getProgramInfoLog(shaderProgram));
    return null;
  }
  return shaderProgram;
}
 
function loadShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    alert("An error occurred compiling the shaders: " + gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}