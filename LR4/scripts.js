window.addEventListener("load", main);

let canvas, gl;
let prog_crate, prog_lid;
let loc_crate = {}, loc_lid = {};
let buf_crate_pos, buf_crate_col, buf_lid_pos, buf_lid_col, buf_index;

const ANGLE_STEP = Math.PI / 12;      // 15 градусів за одне натискання
const LID_MAX = (2 * Math.PI) / 3;    // максимальний кут відкриття кришки
let angleX = Math.PI / 6;             // початковий нахил 30 градусів
let angleY = Math.PI / 6;
let lidAngle = 0.0;

// Ящик і кришка мають однакові координати вершин, кришка лише масштабується
const cubePositions = new Float32Array([
  -1, -1,  1,   1, -1,  1,   1,  1,  1,  -1,  1,  1,  // передня
  -1, -1, -1,  -1,  1, -1,   1,  1, -1,   1, -1, -1,  // задня
  -1,  1, -1,  -1,  1,  1,   1,  1,  1,   1,  1, -1,  // верхня
  -1, -1, -1,   1, -1, -1,   1, -1,  1,  -1, -1,  1,  // нижня
   1, -1, -1,   1,  1, -1,   1,  1,  1,   1, -1,  1,  // права
  -1, -1, -1,  -1, -1,  1,  -1,  1,  1,  -1,  1, -1,  // ліва
]);

function faceColors(list) {
  const out = [];
  for (const c of list) out.push(...c, ...c, ...c, ...c);
  return new Float32Array(out);
}

const crateColors = faceColors([
  [1.0, 0.0, 0.0], // червоний
  [0.0, 0.0, 1.0], // синій
  [0.1, 0.1, 0.1], // чорний
  [1.0, 1.0, 0.0], // жовтий
  [0.0, 0.7, 0.0], // зелеий
  [1.0, 0.5, 0.0], // помаранчевий
]);

const lidColors = faceColors([
  [1.0, 0.0, 0.0], // червоний
  [0.0, 0.0, 1.0], // синій
  [1.0, 1.0, 0.0], // жовтий
  [0.1, 0.1, 0.1], // чорний
  [0.0, 0.7, 0.0], // зелений
  [1.0, 0.5, 0.0], // помаранчевий
]);

const cubeIndices = new Uint16Array((() => {
  const idx = [];
  for (let f = 0; f < 6; f++) {
    const o = f * 4;
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  return idx;
})());

const vsSource = `
  attribute vec3 a_coords;
  attribute vec3 a_colors;
  uniform mat4 u_Model;
  uniform mat4 u_RotY;
  uniform mat4 u_RotX;
  uniform mat4 u_Eye;
  uniform mat4 u_Pers;
  varying vec3 v_color;
  void main(void) {
    mat4 M = u_RotX * u_RotY * u_Model;
    mat4 V = u_Eye;
    mat4 P = u_Pers;
    gl_Position = P * V * M * vec4(a_coords, 1.0);
    v_color = a_colors;
  }
`;
const fsCrate = `
  precision mediump float;
  varying vec3 v_color;
  void main(void) {
    gl_FragColor = vec4(v_color, 1.0);
  }
`;
// Для кришки використано окрему шейдерну програму (фрагмент трохи світліший)
const fsLid = `
  precision mediump float;
  varying vec3 v_color;
  void main(void) {
    gl_FragColor = vec4(min(v_color * 1.2, 1.0), 1.0);
  }
`;

function main() {
  canvas = document.querySelector("#canvas-crate");
  gl = canvas.getContext("webgl");
  if (!gl) {
    alert("Unable to initialize WebGL. Your browser or machine may not support it.");
    return;
  }
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(1.0, 1.0, 1.0, 0.0);
  gl.enable(gl.DEPTH_TEST);

  initGL_1();
  initGL_2();
  window.addEventListener("keydown", onKeyDown);
  drawScene();
}

// Ініціалізація програми та буферіів для ящика
function initGL_1() {
  prog_crate = initShaderProgram(gl, vsSource, fsCrate);
  loc_crate = {
    pos: gl.getAttribLocation(prog_crate, "a_coords"),
    col: gl.getAttribLocation(prog_crate, "a_colors"),
    model: gl.getUniformLocation(prog_crate, "u_Model"),
    rotX: gl.getUniformLocation(prog_crate, "u_RotX"),
    rotY: gl.getUniformLocation(prog_crate, "u_RotY"),
    eye: gl.getUniformLocation(prog_crate, "u_Eye"),
    pers: gl.getUniformLocation(prog_crate, "u_Pers"),
  };
  buf_crate_pos = gl.createBuffer();
  buf_crate_col = gl.createBuffer();
  buf_index = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf_index);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cubeIndices, gl.STATIC_DRAW);
}

// Ініціалізація програми та буферів для кришки
function initGL_2() {
  prog_lid = initShaderProgram(gl, vsSource, fsLid);
  loc_lid = {
    pos: gl.getAttribLocation(prog_lid, "a_coords"),
    col: gl.getAttribLocation(prog_lid, "a_colors"),
    model: gl.getUniformLocation(prog_lid, "u_Model"),
    rotX: gl.getUniformLocation(prog_lid, "u_RotX"),
    rotY: gl.getUniformLocation(prog_lid, "u_RotY"),
    eye: gl.getUniformLocation(prog_lid, "u_Eye"),
    pers: gl.getUniformLocation(prog_lid, "u_Pers"),
  };
  buf_lid_pos = gl.createBuffer();
  buf_lid_col = gl.createBuffer();
}

function draw_crate() {
  gl.useProgram(prog_crate);
  passAttribData(cubePositions, buf_crate_pos, loc_crate.pos);
  passAttribData(crateColors, buf_crate_col, loc_crate.col);
  perspective(canvas.width / canvas.height, 45.0, 0.1, 20.0, loc_crate.pers);
  rotate_X(angleX, loc_crate.rotX);
  rotate_Y(angleY, loc_crate.rotY);
  gl.uniformMatrix4fv(loc_crate.eye, false, translation(0, -0.4, -5));
  gl.uniformMatrix4fv(loc_crate.model, false, scaling(0.7, 0.7, 0.7));
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf_index);
  gl.drawElements(gl.TRIANGLES, cubeIndices.length, gl.UNSIGNED_SHORT, 0);
}

function draw_lid() {
  gl.useProgram(prog_lid);
  passAttribData(cubePositions, buf_lid_pos, loc_lid.pos);
  passAttribData(lidColors, buf_lid_col, loc_lid.col);
  perspective(canvas.width / canvas.height, 45.0, 0.1, 20.0, loc_lid.pers);
  rotate_X(angleX, loc_lid.rotX);
  rotate_Y(angleY, loc_lid.rotY);
  gl.uniformMatrix4fv(loc_lid.eye, false, translation(0, -0.4, -5));

  // Кришка - це той самий куб, стиснений по осі Y. Шарнір розташований
  // на задньому верхньому ребрі ящика, тому кришка обертається навколо осі X
  let model = scaling(0.73, 0.07, 0.73);
  model = multiply(translation(0, 0.07, 0.73), model);
  model = multiply(rotationX(-lidAngle), model);
  model = multiply(translation(0, 0.705, -0.73), model);
  gl.uniformMatrix4fv(loc_lid.model, false, model);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf_index);
  gl.drawElements(gl.TRIANGLES, cubeIndices.length, gl.UNSIGNED_SHORT, 0);
}

function drawScene() {
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  draw_crate();
  draw_lid();
}

function onKeyDown(e) {
  if (e.key === "ArrowLeft") angleY -= ANGLE_STEP;
  else if (e.key === "ArrowRight") angleY += ANGLE_STEP;
  else if (e.key === "ArrowUp") lidAngle = Math.min(lidAngle + ANGLE_STEP, LID_MAX);
  else if (e.key === "ArrowDown") lidAngle = Math.max(lidAngle - ANGLE_STEP, 0.0);
  else return;
  e.preventDefault();
  drawScene();
}

// ---- Передача даних та матриць у шейдер ----
function passAttribData(data, att_buffer, loc) {
  gl.bindBuffer(gl.ARRAY_BUFFER, att_buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(loc);
}

function rotate_X(thetaX, loc) {
  gl.uniformMatrix4fv(loc, false, rotationX(thetaX));
}

function rotate_Y(thetaY, loc) {
  gl.uniformMatrix4fv(loc, false, rotationY(thetaY));
}

// fov задається в градусах
function perspective(aspect, fov, near, far, loc) {
  const pb = 1.0 / Math.tan((fov / 2) * Math.PI / 180);
  const pa = pb / aspect;
  const pc = -(far + near) / (far - near);
  const pd = -(2.0 * far * near) / (far - near);
  const persMat = new Float32Array([
    pa, 0.0, 0.0, 0.0,
    0.0, pb, 0.0, 0.0,
    0.0, 0.0, pc, -1.0,
    0.0, 0.0, pd, 0.0,
  ]);
  gl.uniformMatrix4fv(loc, false, persMat);
}

// ---- Матриці 4x4 (column-major) ----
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

function rotationX(b) {
  const c = Math.cos(b), s = Math.sin(b);
  return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
}

function rotationY(b) {
  const c = Math.cos(b), s = Math.sin(b);
  return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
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
