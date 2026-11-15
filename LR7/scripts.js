// Ініціалізація
window.addEventListener("load", setup_canvas_texture);

const modeNames = ["Текстура ящика", "Текстура шахматної дошки"];

function setup_canvas_texture() {
  const canvas = document.querySelector("#canvas-tex");
  const gl = canvas.getContext("webgl");
  if (!gl) {
    alert("Unable to initialize WebGL. Your browser or machine may not support it.");
    return;
  }

  gl.viewport(0, 0, canvas.width, canvas.height);

  // Вершинний шейдер
  const vsSource = `
    attribute vec3 a_coords;
    attribute vec2 a_texCoord;
    uniform mat4 u_Model;
    uniform mat4 u_View;
    uniform mat4 u_Pers;
    varying vec2 v_texCoord;
    void main(void) {
      gl_Position = u_Pers * u_View * u_Model * vec4(a_coords, 1.0);
      v_texCoord = a_texCoord;
    }
  `;

  // Фрагментний шейдер
  const fsSource = `
    precision mediump float;
    uniform sampler2D u_Sampler0;
    uniform sampler2D u_Sampler1;
    uniform int u_Mode;
    varying vec2 v_texCoord;
    void main(void) {
      if (u_Mode == 0) {
        gl_FragColor = texture2D(u_Sampler0, v_texCoord);
      } else {
        gl_FragColor = texture2D(u_Sampler1, v_texCoord);
      }
    }
  `;

  const prog = initShaderProgram(gl, vsSource, fsSource);
  gl.useProgram(prog);

  const a_coords = gl.getAttribLocation(prog, "a_coords");
  const a_texCoord = gl.getAttribLocation(prog, "a_texCoord");
  const u_Model = gl.getUniformLocation(prog, "u_Model");
  const u_View = gl.getUniformLocation(prog, "u_View");
  const u_Pers = gl.getUniformLocation(prog, "u_Pers");
  const u_Sampler0 = gl.getUniformLocation(prog, "u_Sampler0");
  const u_Sampler1 = gl.getUniformLocation(prog, "u_Sampler1");
  const u_Mode = gl.getUniformLocation(prog, "u_Mode");

  // Координати вершин куба та координати текстури (s, t)
  const verticesTexCoords = new Float32Array([
    // Передня грань
    -0.7, -0.7,  0.7,   0.0, 0.0,
     0.7, -0.7,  0.7,   1.0, 0.0,
     0.7,  0.7,  0.7,   1.0, 1.0,
    -0.7,  0.7,  0.7,   0.0, 1.0,
    // Задня грань
    -0.7, -0.7, -0.7,   1.0, 0.0,
    -0.7,  0.7, -0.7,   1.0, 1.0,
     0.7,  0.7, -0.7,   0.0, 1.0,
     0.7, -0.7, -0.7,   0.0, 0.0,
    // Верхня грань
    -0.7,  0.7, -0.7,   0.0, 1.0,
    -0.7,  0.7,  0.7,   0.0, 0.0,
     0.7,  0.7,  0.7,   1.0, 0.0,
     0.7,  0.7, -0.7,   1.0, 1.0,
    // Нижня грань
    -0.7, -0.7, -0.7,   0.0, 0.0,
     0.7, -0.7, -0.7,   1.0, 0.0,
     0.7, -0.7,  0.7,   1.0, 1.0,
    -0.7, -0.7,  0.7,   0.0, 1.0,
    // Права грань
     0.7, -0.7, -0.7,   1.0, 0.0,
     0.7,  0.7, -0.7,   1.0, 1.0,
     0.7,  0.7,  0.7,   0.0, 1.0,
     0.7, -0.7,  0.7,   0.0, 0.0,
    // Ліва грань
    -0.7, -0.7, -0.7,   0.0, 0.0,
    -0.7, -0.7,  0.7,   1.0, 0.0,
    -0.7,  0.7,  0.7,   1.0, 1.0,
    -0.7,  0.7, -0.7,   0.0, 1.0,
  ]);

  const indices = new Uint16Array([
     0,  1,  2,   0,  2,  3,
     4,  5,  6,   4,  6,  7,
     8,  9, 10,   8, 10, 11,
    12, 13, 14,  12, 14, 15,
    16, 17, 18,  16, 18, 19,
    20, 21, 22,  20, 22, 23
  ]);

  // Буфер вершин та текстурних координат
  const vertexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, verticesTexCoords, gl.STATIC_DRAW);

  const FSIZE = verticesTexCoords.BYTES_PER_ELEMENT;
  gl.vertexAttribPointer(a_coords, 3, gl.FLOAT, false, FSIZE * 5, 0);
  gl.enableVertexAttribArray(a_coords);

  gl.vertexAttribPointer(a_texCoord, 2, gl.FLOAT, false, FSIZE * 5, FSIZE * 3);
  gl.enableVertexAttribArray(a_texCoord);

  // Буфер індексів
  const indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

  // Ініціалізація двох текстурних блоків
  initTexture(gl, createCrateTexture(), gl.TEXTURE0, u_Sampler0, 0);
  initTexture(gl, createCheckerTexture(), gl.TEXTURE1, u_Sampler1, 1);

  let mode = 0;
  let angleX = 0.5;
  let angleY = 0.5;
  const ANGLE_STEP = Math.PI / 12;

  function draw() {
    gl.clearColor(0.95, 0.95, 0.95, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);

    const model = multiply(rotationX(angleX), rotationY(angleY));
    gl.uniformMatrix4fv(u_Model, false, model);
    gl.uniformMatrix4fv(u_View, false, translation(0, 0, -3.5));
    gl.uniformMatrix4fv(u_Pers, false, perspective(Math.PI / 4, canvas.width / canvas.height, 0.1, 10.0));
    gl.uniform1i(u_Mode, mode);

    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    document.querySelector("#status").textContent = "Режим: " + modeNames[mode];
  }

  // Перемикання текстури натисканням кнопки миші
  canvas.addEventListener("mousedown", () => {
    mode = (mode + 1) % 2;
    draw();
  });

  // Обертання куба стрілками
  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") angleY -= ANGLE_STEP;
    else if (e.key === "ArrowRight") angleY += ANGLE_STEP;
    else if (e.key === "ArrowUp") angleX -= ANGLE_STEP;
    else if (e.key === "ArrowDown") angleX += ANGLE_STEP;
    else return;
    e.preventDefault();
    draw();
  });

  draw();
}

function initTexture(gl, image, textureUnit, samplerUniform, unitIndex) {
  const texture = gl.createTexture();
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
  gl.activeTexture(textureUnit);
  gl.bindTexture(gl.TEXTURE_2D, texture);

  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.uniform1i(samplerUniform, unitIndex);
}

// Формування текстури дерев'яного ящика
function createCrateTexture() {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#9a6a35";
  ctx.fillRect(0, 0, size, size);

  // Дошки
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#a5733b" : "#8c5e2d";
    ctx.fillRect(i * 32, 0, 32, size);
    ctx.fillStyle = "#4a2d12";
    ctx.fillRect(i * 32, 0, 2, size);
  }

  // Діагональна планка
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = "#b98550";
  ctx.fillRect(-180, -16, 360, 32);
  ctx.strokeStyle = "#4a2d12";
  ctx.lineWidth = 3;
  ctx.strokeRect(-180, -16, 360, 32);
  ctx.restore();

  // Зовнішня рамка ящика
  ctx.strokeStyle = "#3b210b";
  ctx.lineWidth = 20;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  return c;
}

// Формування текстури шахової дошки
function createCheckerTexture() {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  const cell = 32;
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      ctx.fillStyle = (i + j) % 2 === 0 ? "#f2f2f2" : "#111111";
      ctx.fillRect(i * cell, j * cell, cell, cell);
    }
  }
  return c;
}

// Матриці 4x4 (як у попередніх роботах)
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

function rotationX(b) {
  const c = Math.cos(b), s = Math.sin(b);
  return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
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