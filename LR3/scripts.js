window.addEventListener("load", () => setup_canvas_cube("#canvas-ortho", "ortho", false));
window.addEventListener("load", () => setup_canvas_cube("#canvas-persp", "persp", false));
window.addEventListener("load", () => setup_canvas_cube("#canvas-anim", "persp", true));

function setup_canvas_cube(selector, projectionType, animate) {
  const canvas = document.querySelector(selector);
  const gl = canvas.getContext("webgl");
  if (!gl) {
    alert("Unable to initialize WebGL. Your browser or machine may not support it.");
    return;
  }

  gl.viewport(0, 0, canvas.width, canvas.height);

  const vsSource = `
    attribute vec4 aVertexPosition;
    attribute vec4 aVertexColor;
    uniform mat4 uMatrix;
    varying lowp vec4 vColor;
    void main(void) {
      gl_Position = uMatrix * aVertexPosition;
      vColor = aVertexColor;
    }
  `;

  const fsSource = `
    varying lowp vec4 vColor;
    void main(void) {
      gl_FragColor = vColor;
    }
  `;

  const shaderProgram = initShaderProgram(gl, vsSource, fsSource);
  const programInfo = {
    program: shaderProgram,
    attribLocations: {
      vertexPosition: gl.getAttribLocation(shaderProgram, "aVertexPosition"),
      vertexColor: gl.getAttribLocation(shaderProgram, "aVertexColor"),
    },
    uniformLocations: {
      uMatrix: gl.getUniformLocation(shaderProgram, "uMatrix"),
    },
  };

  // Куб зі стороною 2, по 4 вершини на кожну грань
  const positions = [
    // Передня
    -1, -1,  1,   1, -1,  1,   1,  1,  1,  -1,  1,  1,
    // Задня
    -1, -1, -1,  -1,  1, -1,   1,  1, -1,   1, -1, -1,
    // Верхня
    -1,  1, -1,  -1,  1,  1,   1,  1,  1,   1,  1, -1,
    // Нижня
    -1, -1, -1,   1, -1, -1,   1, -1,  1,  -1, -1,  1,
    // Права
     1, -1, -1,   1,  1, -1,   1,  1,  1,   1, -1,  1,
    // Ліва
    -1, -1, -1,  -1, -1,  1,  -1,  1,  1,  -1,  1, -1,
  ];

  const faceColors = [
    [1.0, 0.0, 0.0, 1.0], // Червоний
    [0.0, 1.0, 0.0, 1.0], // Зелений
    [0.0, 0.0, 1.0, 1.0], // Синій
    [1.0, 1.0, 0.0, 1.0], // Жовтий
    [1.0, 0.0, 1.0, 1.0], // Фіолетовий
    [0.0, 1.0, 1.0, 1.0], // Блакитний
  ];
  let colors = [];
  for (const c of faceColors) {
    colors = colors.concat(c, c, c, c);
  }

  const indices = [];
  for (let f = 0; f < 6; f++) {
    const o = f * 4;
    indices.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }

  const positionBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);

  const colorBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, colorBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(colors), gl.STATIC_DRAW);

  const indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);

  const aspect = canvas.width / canvas.height;
  let projection;
  if (projectionType === "ortho") {
    projection = orthographic(-2.4 * aspect, 2.4 * aspect, -2.4, 2.4, 0.1, 20);
  } else {
    projection = perspective(Math.PI / 4, aspect, 0.1, 20);
  }
  const view = translation(0, 0, -7);

  function draw(model) {
    gl.clearColor(0.0, 0.0, 0.0, 0.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(programInfo.program);

    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.vertexAttribPointer(programInfo.attribLocations.vertexPosition, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(programInfo.attribLocations.vertexPosition);
    gl.bindBuffer(gl.ARRAY_BUFFER, colorBuffer);
    gl.vertexAttribPointer(programInfo.attribLocations.vertexColor, 4, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(programInfo.attribLocations.vertexColor);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);

    const matrix = multiply(projection, multiply(view, model));
    gl.uniformMatrix4fv(programInfo.uniformLocations.uMatrix, false, matrix);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
  }

  if (!animate) {
    // Статична сцена: куб, повернутий навколо осей x та y
    draw(multiply(rotationX(0.6), rotationY(-0.7)));
    return;
  }

  let time = 0.0;
  function render() {
    time += 0.008;
    const offsetY = Math.sin(time) * 0.5;
    const scale = 1.0 + 0.2 * Math.sin(time * 2.0);
    let model = translation(0, offsetY, 0);
    model = multiply(model, rotationX(time));
    model = multiply(model, rotationY(time * 1.5));
    model = multiply(model, scaling(scale, scale, scale));
    draw(model);
    requestAnimationFrame(render);
  }
  render();
}

// Матриці 4x4
function multiply(a, b) {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        sum += a[k * 4 + row] * b[col * 4 + k];
      }
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

function translation(tx, ty, tz) {
  return new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    tx, ty, tz, 1,
  ]);
}

function scaling(sx, sy, sz) {
  return new Float32Array([
    sx, 0, 0, 0,
    0, sy, 0, 0,
    0, 0, sz, 0,
    0, 0, 0, 1,
  ]);
}

function rotationX(b) {
  const c = Math.cos(b), s = Math.sin(b);
  return new Float32Array([
    1, 0, 0, 0,
    0, c, s, 0,
    0, -s, c, 0,
    0, 0, 0, 1,
  ]);
}

function rotationY(b) {
  const c = Math.cos(b), s = Math.sin(b);
  return new Float32Array([
    c, 0, -s, 0,
    0, 1, 0, 0,
    s, 0, c, 0,
    0, 0, 0, 1,
  ]);
}

function orthographic(l, r, b, t, n, f) {
  return new Float32Array([
    2 / (r - l), 0, 0, 0,
    0, 2 / (t - b), 0, 0,
    0, 0, -2 / (f - n), 0,
    -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1,
  ]);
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
