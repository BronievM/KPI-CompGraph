window.addEventListener("load", setup_canvas_light);

const lightColors = [
  [1.0, 1.0, 1.0], // Білий
  [1.0, 0.9, 0.4], // Жовтий
  [1.0, 0.2, 0.2], // Червоний
  [0.4, 0.9, 1.0], // Блакитний
  [0.0, 0.9, 0.0], // Зелений
];

function setup_canvas_light() {
  const canvas = document.querySelector("#canvas-light");
  const gl = canvas.getContext("webgl");

  if (!gl) {
    alert("Unable to initialize WebGL. Your browser or machine may not support it.");
    return;
  }

  gl.viewport(0, 0, canvas.width, canvas.height);

  // Вершинний шейдер
  const vsSource = `
    attribute vec4 aVertexPosition;
    attribute vec3 aVertexNormal;

    uniform mat4 uModelViewMatrix;
    uniform mat4 uProjectionMatrix;

    varying vec3 vPosition;
    varying vec3 vNormal;

    void main(void) {
      vec4 viewPos = uModelViewMatrix * aVertexPosition;

      vPosition = viewPos.xyz;
      vNormal = mat3(uModelViewMatrix) * aVertexNormal;

      gl_Position = uProjectionMatrix * viewPos;
    }
  `;

  // Фрагментний шейдер: модель освітлення Фонга
  const fsSource = `
    precision mediump float;

    varying vec3 vPosition;
    varying vec3 vNormal;

    uniform vec3 uLightPosition;
    uniform vec3 uLightColor;
    uniform vec3 uMaterialColor;

    uniform float uAmbient;
    uniform float uShininess;

    void main(void) {
      vec3 N = normalize(vNormal);
      vec3 L = normalize(uLightPosition - vPosition);
      vec3 V = normalize(-vPosition);
      vec3 R = reflect(-L, N);

      vec3 ambient = uAmbient * uMaterialColor;

      float diff = max(dot(N, L), 0.0);
      vec3 diffuse = diff * uLightColor * uMaterialColor;

      float spec = 0.0;

      if (diff > 0.0) {
        spec = pow(max(dot(R, V), 0.0), uShininess);
      }

      vec3 specular = spec * uLightColor * 0.8;

      gl_FragColor = vec4(ambient + diffuse + specular, 1.0);
    }
  `;

  const shaderProgram = initShaderProgram(gl, vsSource, fsSource);

  if (!shaderProgram) return;

  const programInfo = {
    program: shaderProgram,

    attribLocations: {
      vertexPosition: gl.getAttribLocation(shaderProgram, "aVertexPosition"),
      vertexNormal: gl.getAttribLocation(shaderProgram, "aVertexNormal"),
    },

    uniformLocations: {
      modelView: gl.getUniformLocation(shaderProgram, "uModelViewMatrix"),
      projection: gl.getUniformLocation(shaderProgram, "uProjectionMatrix"),
      lightPosition: gl.getUniformLocation(shaderProgram, "uLightPosition"),
      lightColor: gl.getUniformLocation(shaderProgram, "uLightColor"),
      materialColor: gl.getUniformLocation(shaderProgram, "uMaterialColor"),
      ambient: gl.getUniformLocation(shaderProgram, "uAmbient"),
      shininess: gl.getUniformLocation(shaderProgram, "uShininess"),
    },
  };

  // Створення сфери
  const sphere = createSphere(1.0, 48, 32);

  const positionBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sphere.positions), gl.STATIC_DRAW);

  const normalBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, normalBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sphere.normals), gl.STATIC_DRAW);

  const indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(sphere.indices), gl.STATIC_DRAW);

  const projection = perspective(Math.PI / 4, canvas.width / canvas.height, 0.1, 30);

  // Камера відсунута від сфери на 5 одиниць
  const cameraOffset = -5;

  // Матриця розташування сфери
  const modelView = translation(0, 0, cameraOffset);

  function draw() {
    // Очищення сцени
    gl.clearColor(0.1, 0.1, 0.2, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);

    gl.useProgram(programInfo.program);

    // Координати вершин
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.vertexAttribPointer(programInfo.attribLocations.vertexPosition, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(programInfo.attribLocations.vertexPosition);

    // Нормалі поверхні
    gl.bindBuffer(gl.ARRAY_BUFFER, normalBuffer);
    gl.vertexAttribPointer(programInfo.attribLocations.vertexNormal, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(programInfo.attribLocations.vertexNormal);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);

    // Положення джерела світла
    const lx = parseFloat(document.querySelector("#light-x").value);
    const ly = parseFloat(document.querySelector("#light-y").value);
    const lz = parseFloat(document.querySelector("#light-z").value);

    const lightColor = lightColors[document.querySelector("#light-color").value];

    // Передавання матриць
    gl.uniformMatrix4fv(programInfo.uniformLocations.modelView, false, modelView);
    gl.uniformMatrix4fv(programInfo.uniformLocations.projection, false, projection);

    // Параметри освітлення
    gl.uniform3f(programInfo.uniformLocations.lightPosition, lx, ly, lz + cameraOffset);
    gl.uniform3fv(programInfo.uniformLocations.lightColor, lightColor);

    // Колір матеріалу сфери
    gl.uniform3f(programInfo.uniformLocations.materialColor, 1.0, 0.8, 0.8);

    gl.uniform1f(programInfo.uniformLocations.ambient, parseFloat(document.querySelector("#ambient").value));
    gl.uniform1f(programInfo.uniformLocations.shininess, parseFloat(document.querySelector("#shininess").value));

    // Малювання сфери
    gl.drawElements(gl.TRIANGLES, sphere.indices.length, gl.UNSIGNED_SHORT, 0);
  }

  // Перемальовування при зміні параметрів
  document.querySelectorAll("input, select").forEach((el) => {
    el.addEventListener("input", draw);
  });

  draw();
}

// Створення сфери
function createSphere(radius, segments, rings) {
  const positions = [];
  const normals = [];
  const indices = [];

  for (let i = 0; i <= rings; i++) {
    const theta = (Math.PI * i) / rings;

    for (let j = 0; j <= segments; j++) {
      const phi = (2 * Math.PI * j) / segments;

      const x = Math.sin(theta) * Math.cos(phi);
      const y = Math.cos(theta);
      const z = Math.sin(theta) * Math.sin(phi);

      positions.push(radius * x, radius * y, radius * z);

      // Для сфери одиничного радіуса нормаль збігається
      // з напрямком від центра до вершини
      normals.push(x, y, z);
    }
  }

  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segments; j++) {
      const a = i * (segments + 1) + j;
      const b = a + segments + 1;

      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  return { positions, normals, indices };
}

// ---- Матриці 4x4 (column-major) ----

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
    tx, ty, tz, 1
  ]);
}

function perspective(fov, aspect, n, f) {
  const k = 1 / Math.tan(fov / 2);

  return new Float32Array([
    k / aspect, 0, 0, 0,
    0, k, 0, 0,
    0, 0, (f + n) / (n - f), -1,
    0, 0, (2 * f * n) / (n - f), 0
  ]);
}

function initShaderProgram(gl, vsSource, fsSource) {
  const vertexShader = loadShader(gl, gl.VERTEX_SHADER, vsSource);
  const fragmentShader = loadShader(gl, gl.FRAGMENT_SHADER, fsSource);

  if (!vertexShader || !fragmentShader) return null;

  const shaderProgram = gl.createProgram();

  gl.attachShader(shaderProgram, vertexShader);
  gl.attachShader(shaderProgram, fragmentShader);
  gl.linkProgram(shaderProgram);

  if (!gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) {
    alert("Unable to initialize the shader program: " + gl.getProgramInfoLog(shaderProgram));
    gl.deleteProgram(shaderProgram);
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