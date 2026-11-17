window.addEventListener("load", setup_canvas_shadow);
const SHADOW_SIZE = 2048;

function setup_canvas_shadow() {
  const canvas = document.querySelector("#canvas-shadow");
  const gl = canvas.getContext("webgl");
  if (!gl) {
    alert("Unable to initialize WebGL. Your browser or machine may not support it.");
    return;
  }

  // Вершинний шейдер для карти тіней (з точки зору джерела світла)
  const vsShadow = `
    attribute vec3 a_coords;
    uniform mat4 u_Model;
    uniform mat4 u_LightVP;
    void main(void) {
      gl_Position = u_LightVP * u_Model * vec4(a_coords, 1.0);
    }
  `;

  // Фрагментний шейдер для карти тіней (записує глибину у червоний канал)
  const fsShadow = `
    precision mediump float;
    void main(void) {
      gl_FragColor = vec4(gl_FragCoord.z, 0.0, 0.0, 1.0);
    }
  `;

  // Вершинний шейдер основної сцени
  const vsScene = `
    attribute vec3 a_coords;
    attribute vec3 a_normal;
    uniform mat4 u_Model;
    uniform mat4 u_View;
    uniform mat4 u_Pers;
    uniform mat4 u_LightVP;
    varying vec3 v_normal;
    varying vec3 v_coords;
    varying vec4 v_shadowCoord;
    void main(void) {
      vec4 worldPos = u_Model * vec4(a_coords, 1.0);
      v_coords = worldPos.xyz;
      v_normal = normalize(mat3(u_Model) * a_normal);
      v_shadowCoord = u_LightVP * worldPos;
      gl_Position = u_Pers * u_View * worldPos;
    }
  `;

  // Фрагментний шейдер основної сцени (освітлення + перевірка тіні)
  const fsScene = `
    precision mediump float;
    uniform sampler2D u_ShadowMap;
    uniform vec3 u_Color;
    uniform vec3 u_LightPosition;
    uniform vec3 u_AmbientLight;
    uniform float u_Z_tolerance;
    uniform float u_IsLight;
    varying vec3 v_normal;
    varying vec3 v_coords;
    varying vec4 v_shadowCoord;

    float in_shadow(vec4 vertex_relative_to_light, sampler2D shadow_map) {
      vec3 ndc = vertex_relative_to_light.xyz / vertex_relative_to_light.w;
      vec3 percentages = ndc * 0.5 + 0.5;
      if (percentages.x < 0.0 || percentages.x > 1.0 || percentages.y < 0.0 || percentages.y > 1.0) {
        return 0.0;
      }

      float texel = 1.0 / 2048.0;
      float shadow = 0.0;
      for (int x = -1; x <= 1; x++) {
        for (int y = -1; y <= 1; y++) {
          vec4 shadow_map_color = texture2D(shadow_map, percentages.xy + vec2(float(x), float(y)) * texel);
          float shadow_map_distance = shadow_map_color.r;
          if (percentages.z > shadow_map_distance + u_Z_tolerance) {
            shadow += 1.0;
          }
        }
      }
      return shadow / 9.0;
    }

    void main(void) {
      if (u_IsLight > 0.5) {
        gl_FragColor = vec4(u_Color, 1.0);
        return;
      }

      vec3 normal = normalize(v_normal);
      vec3 lightDirection = normalize(u_LightPosition - v_coords);
      float nDotL = max(dot(lightDirection, normal), 0.0);

      vec3 ambient = u_AmbientLight * u_Color;
      vec3 diffuse = u_Color * nDotL;

      float shadow = in_shadow(v_shadowCoord, u_ShadowMap);
      vec3 result = ambient + diffuse * (1.0 - 0.75 * shadow);

      gl_FragColor = vec4(result, 1.0);
    }
  `;

  // створення шейдерних програм
  const progShadow = initShaderProgram(gl, vsShadow, fsShadow);
  const progScene = initShaderProgram(gl, vsScene, fsScene);

  // отримання локацій атрибутів і юніформів
  const shLoc = {
    coords: gl.getAttribLocation(progShadow, "a_coords"),
    model: gl.getUniformLocation(progShadow, "u_Model"),
    lightVP: gl.getUniformLocation(progShadow, "u_LightVP"),
  };

  const loc = {
    coords: gl.getAttribLocation(progScene, "a_coords"),
    normal: gl.getAttribLocation(progScene, "a_normal"),
    model: gl.getUniformLocation(progScene, "u_Model"),
    view: gl.getUniformLocation(progScene, "u_View"),
    pers: gl.getUniformLocation(progScene, "u_Pers"),
    lightVP: gl.getUniformLocation(progScene, "u_LightVP"),
    shadowMap: gl.getUniformLocation(progScene, "u_ShadowMap"),
    color: gl.getUniformLocation(progScene, "u_Color"),
    lightPos: gl.getUniformLocation(progScene, "u_LightPosition"),
    ambient: gl.getUniformLocation(progScene, "u_AmbientLight"),
    tolerance: gl.getUniformLocation(progScene, "u_Z_tolerance"),
    isLight: gl.getUniformLocation(progScene, "u_IsLight"),
  };

  // створення Framebuffer та текстури для карти тіней
  const shadowTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadowTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SHADOW_SIZE, SHADOW_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const depthBuffer = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, depthBuffer);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, SHADOW_SIZE, SHADOW_SIZE);

  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shadowTex, 0);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthBuffer);

  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    alert("Framebuffer is not complete");
    return;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  // створення об'єктів сцени (земля та два паралелепіпеди)
  const ground = createBox(9.0, 0.2, 9.0);
  const box1 = createBox(1.4, 1.8, 1.4);
  const box2 = createBox(1.2, 1.0, 1.8);
  const lightMarker = createBox(0.3, 0.3, 0.3);

  const objects = [
    { mesh: ground, model: translation(0, -0.2, 0), color: [0.55, 0.62, 0.5] },
    { mesh: box1, model: translation(-1.8, 0, -0.5), color: [0.85, 0.2, 0.2] },
    { mesh: box2, model: translation(1.6, 0, 0.8), color: [0.2, 0.35, 0.85] },
  ];

  // початкові параметри камери та світла
  let lightPos = [3.0, 5.0, 2.0];
  const MOVE_STEP = 0.5;

  // відмалювання сцени
  function draw() {
    const lightView = lookAt(lightPos, [0, 0, 0], [0, 1, 0]);
    const lightPers = perspective(1.45, 1.0, 1.0, 18.0);
    const lightVP = multiply(lightPers, lightView);

    // Прохід 1. рендер у карту тіней з позиції джерела світла
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.clearColor(1.0, 1.0, 1.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    gl.useProgram(progShadow);
    gl.uniformMatrix4fv(shLoc.lightVP, false, lightVP);

    for (const obj of objects) {
      gl.uniformMatrix4fv(shLoc.model, false, obj.model);
      drawMesh(gl, obj.mesh, shLoc.coords, -1);
    }

    // Прохід 2. рендер основної сцени з позиції камери
    gl.disable(gl.CULL_FACE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.95, 0.95, 0.95, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    gl.useProgram(progScene);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, shadowTex);
    gl.uniform1i(loc.shadowMap, 0);

    const view = multiply(translation(0, -0.6, -15.0), multiply(rotationX(0.55), rotationY(0.5)));
    const pers = perspective(Math.PI / 4, canvas.width / canvas.height, 0.1, 40.0);

    gl.uniformMatrix4fv(loc.view, false, view);
    gl.uniformMatrix4fv(loc.pers, false, pers);
    gl.uniformMatrix4fv(loc.lightVP, false, lightVP);
    gl.uniform3fv(loc.lightPos, lightPos);
    gl.uniform3f(loc.ambient, 0.35, 0.35, 0.35);
    gl.uniform1f(loc.tolerance, 0.005);
    gl.uniform1f(loc.isLight, 0.0);

    for (const obj of objects) {
      gl.uniformMatrix4fv(loc.model, false, obj.model);
      gl.uniform3fv(loc.color, obj.color);
      drawMesh(gl, obj.mesh, loc.coords, loc.normal);
    }

    // маркер джерела світла
    gl.uniformMatrix4fv(loc.model, false, translation(lightPos[0], lightPos[1] - 0.15, lightPos[2]));
    gl.uniform3f(loc.color, 1.0, 0.9, 0.2);
    gl.uniform1f(loc.isLight, 1.0);
    drawMesh(gl, lightMarker, loc.coords, loc.normal);
  }

  // керування положенням джерела світла
  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") lightPos[0] -= MOVE_STEP;
    else if (e.key === "ArrowRight") lightPos[0] += MOVE_STEP;
    else if (e.key === "ArrowUp") lightPos[2] -= MOVE_STEP;
    else if (e.key === "ArrowDown") lightPos[2] += MOVE_STEP;
    else if (e.key === "w" || e.key === "W") lightPos[1] = Math.min(lightPos[1] + MOVE_STEP, 8.0);
    else if (e.key === "s" || e.key === "S") lightPos[1] = Math.max(lightPos[1] - MOVE_STEP, 3.0);
    else return;

    lightPos[0] = Math.max(-4.0, Math.min(4.0, lightPos[0]));
    lightPos[2] = Math.max(-4.0, Math.min(4.0, lightPos[2]));
    e.preventDefault();
    draw();
  });

  draw();
}

// Відмалювання мешу з прив'язкою атрибутів
function drawMesh(gl, mesh, locCoords, locNormal) {
  bindAttribute(gl, locCoords, mesh.positions, 3);
  if (locNormal >= 0) {
    bindAttribute(gl, locNormal, mesh.normals, 3);
  }

  const indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.indices), gl.STATIC_DRAW);

  gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
}

// Передача даних атрибута у буфер 
function bindAttribute(gl, location, data, size) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
  gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(location);
}

// створення паралелепіпеда (координати, нормалі й індекси)
function createBox(w, h, d) {
  const positions = [], normals = [], indices = [];
  const x = w / 2, z = d / 2;

  const faces = [
    { n: [0, 0, 1],  v: [[-x, 0, z], [x, 0, z], [x, h, z], [-x, h, z]] },
    { n: [0, 0, -1], v: [[x, 0, -z], [-x, 0, -z], [-x, h, -z], [x, h, -z]] },
    { n: [0, 1, 0],  v: [[-x, h, z], [x, h, z], [x, h, -z], [-x, h, -z]] },
    { n: [0, -1, 0], v: [[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z]] },
    { n: [1, 0, 0],  v: [[x, 0, z], [x, 0, -z], [x, h, -z], [x, h, z]] },
    { n: [-1, 0, 0], v: [[-x, 0, -z], [-x, 0, z], [-x, h, z], [-x, h, -z]] },
  ];

  for (let i = 0; i < faces.length; i++) {
    const f = faces[i];
    for (let j = 0; j < 4; j++) {
      positions.push(...f.v[j]);
      normals.push(...f.n);
    }
    const o = i * 4;
    indices.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }

  return { positions, normals, indices };
}

// матриця виду (камера в точці eye дивиться на target)
function lookAt(eye, target, up) {
  const fx = target[0] - eye[0], fy = target[1] - eye[1], fz = target[2] - eye[2];
  const fl = Math.hypot(fx, fy, fz);
  const f = [fx / fl, fy / fl, fz / fl];

  const sx = f[1] * up[2] - f[2] * up[1];
  const sy = f[2] * up[0] - f[0] * up[2];
  const sz = f[0] * up[1] - f[1] * up[0];
  const sl = Math.hypot(sx, sy, sz);
  const s = [sx / sl, sy / sl, sz / sl];

  const u = [
    s[1] * f[2] - s[2] * f[1],
    s[2] * f[0] - s[0] * f[2],
    s[0] * f[1] - s[1] * f[0],
  ];

  return new Float32Array([
    s[0], u[0], -f[0], 0,
    s[1], u[1], -f[1], 0,
    s[2], u[2], -f[2], 0,
    -(s[0] * eye[0] + s[1] * eye[1] + s[2] * eye[2]),
    -(u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2]),
    (f[0] * eye[0] + f[1] * eye[1] + f[2] * eye[2]),
    1,
  ]);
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