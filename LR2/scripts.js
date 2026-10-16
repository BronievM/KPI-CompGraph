window.addEventListener("load", setup_canvas_draw);

// Палітра для меню вибору кольору фігур та фону
const shapeColors = [
  [1.0, 0.0, 0.0, 1.0], // Червоний
  [0.0, 1.0, 0.0, 1.0], // Зелений
  [0.0, 0.0, 1.0, 1.0], // Синій
  [1.0, 1.0, 0.0, 1.0], // Жовтий
  [1.0, 0.0, 1.0, 1.0], // Фіолетовий
  [1.0, 1.0, 1.0, 1.0], // Білий
];
const bgColors = [
  [0.0, 0.0, 0.0, 1.0], // Чорний
  [0.5, 0.5, 0.5, 1.0], // Сірий
  [0.0, 0.0, 0.3, 1.0], // Темно-синій
  [1.0, 1.0, 1.0, 1.0], // Білий
];

const MODE_POINTS = 0;
const MODE_TRIANGLES = 1;
const MODE_CIRCLES = 2;
const CIRCLE_SEGMENTS = 40;

function setup_canvas_draw() {
  const canvas = document.querySelector("#canvas-draw");
  const gl = canvas.getContext("webgl");
  if (!gl) {
    alert("Unable to initialize WebGL. Your browser or machine may not support it.");
    return;
  }

  gl.viewport(0, 0, canvas.width, canvas.height);

  const vsSource = `
    attribute vec4 aVertexPosition;
    attribute vec4 aVertexColor;
    varying lowp vec4 vColor;
    void main(void) {
      gl_Position = aVertexPosition;
      gl_PointSize = 8.0;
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
  };

  // Усі вершини зберігаються в плоских масивах, фігури описуються індексами
  let positions = [];
  let colors = [];
  let pointIndices = [];     // індекси вершин, що малюються як точки
  let triangleIndices = [];  // індекси вершин, що малюються як трикутники
  let circles = [];          // кожне коло: { center, count } (вершини йдуть підряд)

  let mode = MODE_POINTS;
  let currentColor = shapeColors[0];
  let bgColor = bgColors[0];
  let trianglePending = [];  // індекси вершин незавершеного трикутника
  let circleCenter = -1;     // індекс центра кола, що очікує другого кліку

  const positionBuffer = gl.createBuffer();
  const colorBuffer = gl.createBuffer();
  const pointIndexBuffer = gl.createBuffer();
  const triangleIndexBuffer = gl.createBuffer();

  // Координати кліку з урахуванням положення canvas у вікні
  function getMousePosition(event) {
    const rect = event.target.getBoundingClientRect();
    const px = event.clientX - rect.left - canvas.clientLeft;
    const py = event.clientY - rect.top - canvas.clientTop;
    return {
      px: px,
      py: py,
      x: 2 * px / canvas.width - 1,
      y: 1 - 2 * py / canvas.height,
    };
  }

  function addVertex(x, y) {
    positions.push(x, y);
    colors.push(...currentColor);
    return positions.length / 2 - 1;
  }

  function render() {
    gl.clearColor(bgColor[0], bgColor[1], bgColor[2], bgColor[3]);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(programInfo.program);

    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(programInfo.attribLocations.vertexPosition, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(programInfo.attribLocations.vertexPosition);

    gl.bindBuffer(gl.ARRAY_BUFFER, colorBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(colors), gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(programInfo.attribLocations.vertexColor, 4, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(programInfo.attribLocations.vertexColor);

    // Усі трикутники одним викликом
    if (triangleIndices.length > 0) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangleIndexBuffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(triangleIndices), gl.DYNAMIC_DRAW);
      gl.drawElements(gl.TRIANGLES, triangleIndices.length, gl.UNSIGNED_SHORT, 0);
    }

    // Кожне коло — окремий TRIANGLE_FAN
    for (const circle of circles) {
      gl.drawArrays(gl.TRIANGLE_FAN, circle.center, circle.count);
    }

    // Усі точки одним викликом
    if (pointIndices.length > 0) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, pointIndexBuffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(pointIndices), gl.DYNAMIC_DRAW);
      gl.drawElements(gl.POINTS, pointIndices.length, gl.UNSIGNED_SHORT, 0);
    }
  }

  function removeFromPoints(indices) {
    pointIndices = pointIndices.filter((i) => !indices.includes(i));
  }

  function onCanvasClick(event) {
    const pos = getMousePosition(event);

    if (mode === MODE_POINTS) {
      pointIndices.push(addVertex(pos.x, pos.y));
    }

    else if (mode === MODE_TRIANGLES) {
      const idx = addVertex(pos.x, pos.y);
      pointIndices.push(idx);
      trianglePending.push(idx);
      if (trianglePending.length === 3) {
        // Три вершини зібрано: прибираємо їх з точок і додаємо як трикутник
        removeFromPoints(trianglePending);
        triangleIndices.push(...trianglePending);
        trianglePending = [];
      }
    }

    else if (mode === MODE_CIRCLES) {
      if (circleCenter < 0) {
        // Перший клік — центр кола
        circleCenter = addVertex(pos.x, pos.y);
        pointIndices.push(circleCenter);
      } else {
        // Другий клік задає радіус (у пікселях), щоб коло не сплющувалось
        const cx = positions[circleCenter * 2];
        const cy = positions[circleCenter * 2 + 1];
        const cpx = (cx + 1) * canvas.width / 2;
        const cpy = (1 - cy) * canvas.height / 2;
        const radius = Math.hypot(pos.px - cpx, pos.py - cpy);

        for (let i = 0; i <= CIRCLE_SEGMENTS; i++) {
          const a = 2 * Math.PI * i / CIRCLE_SEGMENTS;
          addVertex(
            cx + radius * Math.cos(a) * 2 / canvas.width,
            cy + radius * Math.sin(a) * 2 / canvas.height
          );
        }
        circles.push({ center: circleCenter, count: CIRCLE_SEGMENTS + 2 });
        removeFromPoints([circleCenter]);
        circleCenter = -1;
      }
    }

    render();
  }

  function setMode(newMode, name) {
    mode = newMode;
    // Незавершені фігури скасовуються, вершини лишаються точками
    trianglePending = [];
    circleCenter = -1;
    document.querySelector("#status").textContent = "Режим: " + name;
    document.querySelector("#btn-points").classList.toggle("active", mode === MODE_POINTS);
    document.querySelector("#btn-triangles").classList.toggle("active", mode === MODE_TRIANGLES);
    document.querySelector("#btn-circles").classList.toggle("active", mode === MODE_CIRCLES);
  }

  function clearCanvas() {
    positions = [];
    colors = [];
    pointIndices = [];
    triangleIndices = [];
    circles = [];
    trianglePending = [];
    circleCenter = -1;
    render();
  }

  canvas.addEventListener("mousedown", onCanvasClick);

  document.querySelector("#btn-points").addEventListener("click", () => setMode(MODE_POINTS, "точки"));
  document.querySelector("#btn-triangles").addEventListener("click", () => setMode(MODE_TRIANGLES, "трикутники"));
  document.querySelector("#btn-circles").addEventListener("click", () => setMode(MODE_CIRCLES, "кола"));
  document.querySelector("#btn-clear").addEventListener("click", clearCanvas);
  document.querySelector("#select-color").addEventListener("change", (e) => {
    currentColor = shapeColors[e.target.value];
  });
  // Колір фону застосовується при очищенні канвасу
  document.querySelector("#select-bg").addEventListener("change", (e) => {
    bgColor = bgColors[e.target.value];
  });

  setMode(MODE_POINTS, "точки");
  render();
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
