// Ініціаілізація
window.addEventListener("load", setup_canvas_shading);

function setup_canvas_shading() {
  const canvas = document.querySelector("#canvas-shade");
  const gl = canvas.getContext("webgl");
  if (!gl) {
    alert("Unable to initialize WebGL. Your browser or machine may not support it.");
    return;
  }
  gl.viewport(0, 0, canvas.width, canvas.height);

  // Вершинний шейдер (перетворює координати й передає нормаль у фрагментний шейдер)
  const vsSource = `
    attribute vec3 a_coords;
    attribute vec3 a_colors;
    attribute vec3 a_normal;
    uniform mat4 u_Model;
    uniform mat4 u_View;
    uniform mat4 u_Pers;
    varying vec3 v_normal;
    varying vec3 v_coords;
    varying vec3 v_color;
    void main(void) {
      mat4 MV = u_View * u_Model;
      gl_Position = u_Pers * MV * vec4(a_coords, 1.0);
      v_normal = normalize(mat3(MV) * a_normal);
      v_coords = (MV * vec4(a_coords, 1.0)).xyz;
      v_color = a_colors;
    }
  `;

  // Фрагментний шейдер 
  // ambient + diffuse + specular (затінення Фонга)
  const fsSource = `
    precision mediump float;
    uniform vec3 u_LightColor;
    uniform vec3 u_LightPosition;
    uniform vec3 u_AmbientLight;
    uniform float u_Shininess;
    varying vec3 v_normal;
    varying vec3 v_coords;
    varying vec3 v_color;
    void main(void) {
      vec3 normal = normalize(v_normal);
      vec3 lightDirection = normalize(u_LightPosition - v_coords);
      // фонова та дифизна складові
      float nDotL = max(dot(lightDirection, normal), 0.0);
      vec3 ambient = u_AmbientLight * v_color;
      vec3 diffuse = u_LightColor * v_color * nDotL;
      vec3 result = ambient + diffuse;
      // дзеркальна складова (r - відбитий промінь; e - напрямок на спостерігача)
      vec3 r = reflect(-lightDirection, normal);
      vec3 e = normalize(-v_coords);
      float spec = pow(max(dot(e, r), 0.0), u_Shininess);
      result += u_LightColor * 1.0 * spec;
      gl_FragColor = vec4(result, 1.0);
    }
  `;

  // створення шейдерної програми
  const prog = initShaderProgram(gl, vsSource, fsSource);
  gl.useProgram(prog);

  // отримання локацій атрибутів і юніформів
  const loc = {
    coords: gl.getAttribLocation(prog, "a_coords"),
    colors: gl.getAttribLocation(prog, "a_colors"),
    normal: gl.getAttribLocation(prog, "a_normal"),
    model: gl.getUniformLocation(prog, "u_Model"),
    view: gl.getUniformLocation(prog, "u_View"),
    pers: gl.getUniformLocation(prog, "u_Pers"),
    lightColor: gl.getUniformLocation(prog, "u_LightColor"),
    lightPos: gl.getUniformLocation(prog, "u_LightPosition"),
    ambient: gl.getUniformLocation(prog, "u_AmbientLight"),
    shininess: gl.getUniformLocation(prog, "u_Shininess"),
  };

  // створення циліндра
  const mesh = createCylinder(0.8, 2.0, 48);
  bindAttribute(gl, loc.coords, mesh.positions, 3);
  bindAttribute(gl, loc.colors, mesh.colors, 3);
  bindAttribute(gl, loc.normal, mesh.normals, 3);

  // буфер індексів (вершини утворюють трикутники)
  const indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.indices), gl.STATIC_DRAW);

  // початкові кути обертання й крок зміни
  let angleX = 0.6;
  let angleY = 0.5;
  const ANGLE_STEP = Math.PI / 12;
  const cameraZ = -4.5;

  // відмалювання сцени
  function draw() {
    gl.clearColor(0.95, 0.95, 0.95, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    // матриці моделі, виду й перспективи 
    const model = multiply(rotationX(angleX), rotationY(angleY));
    gl.uniformMatrix4fv(loc.model, false, model);
    gl.uniformMatrix4fv(loc.view, false, translation(0, 0, cameraZ));
    gl.uniformMatrix4fv(loc.pers, false, perspective(Math.PI / 4, canvas.width / canvas.height, 0.1, 30));
    // параметри джерела світла
    gl.uniform3f(loc.lightColor, 1.0, 1.0, 1.0);
    gl.uniform3f(loc.lightPos, 1.0, 2.2, cameraZ + 2.0);
    gl.uniform3f(loc.ambient, 0.2, 0.2, 0.2);
    gl.uniform1f(loc.shininess, 24.0);
    gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
  }

  // керування обертанням циліндра стрілками вгору/вниз
  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp") angleX -= ANGLE_STEP;
    else if (e.key === "ArrowDown") angleX += ANGLE_STEP;
    else return;
    e.preventDefault();
    draw();
  });
  draw(); 
}

// Передача даних атрибута у буфер
function bindAttribute(gl, location, data, size) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
  gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(location);
}

// створення циліндра (координати, нормалі, кольори й індекси)
function createCylinder(radius, height, segments) {
  const positions = [], normals = [], colors = [], indices = [];
  const h = height / 2;
  const green = [0.45, 0.9, 0.1];

  // Бічна поверхня 
  for (let i = 0; i <= segments; i++) {
    const a = 2 * Math.PI * i / segments;
    const c = Math.cos(a), s = Math.sin(a);
    positions.push(radius * c, h, radius * s, radius * c, -h, radius * s);
    normals.push(c, 0, s, c, 0, s);
    colors.push(...green, ...green);
  }

  // кожен сегмент бічної поверхні - два трикутники
  for (let i = 0; i < segments; i++) {
    const t0 = i * 2, b0 = t0 + 1, t1 = t0 + 2, b1 = t0 + 3;
    indices.push(t0, b0, t1, t1, b0, b1);
  }
  // Верхня й нижня основи
  for (const side of [1, -1]) {
    const center = positions.length / 3;
    positions.push(0, side * h, 0);
    normals.push(0, side, 0);
    colors.push(...green);
    for (let i = 0; i <= segments; i++) {
      const a = 2 * Math.PI * i / segments;
      positions.push(radius * Math.cos(a), side * h, radius * Math.sin(a));
      normals.push(0, side, 0);
      colors.push(...green);
    }
    for (let i = 0; i < segments; i++) {
      const p0 = center + 1 + i, p1 = p0 + 1;
      if (side === 1) indices.push(center, p1, p0);
      else indices.push(center, p0, p1);
    }
  }
  document.querySelector("#status").textContent = "Модель: ambient + diffuse + specular";
  return { positions, normals, colors, indices };
}

// Матриці 4x4 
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

// матриця переносу
function translation(tx, ty, tz) {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, tx, ty, tz, 1]);
}

// матриці обертання навколо осей X та Y
function rotationX(b) {
  const c = Math.cos(b), s = Math.sin(b);
  return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
}

function rotationY(b) {
  const c = Math.cos(b), s = Math.sin(b);
  return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
}

// матриця перспективи
function perspective(fov, aspect, n, f) {
  const k = 1 / Math.tan(fov / 2);
  return new Float32Array([
    k / aspect, 0, 0, 0,
    0, k, 0, 0,
    0, 0, (f + n) / (n - f), -1,
    0, 0, 2 * f * n / (n - f), 0,
  ]);
}

// компіляції шейдерів і лінкування шейдерної програми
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

// компіляція шейдера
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