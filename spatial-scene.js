(() => {
  const canvas = document.querySelector("#spatial-canvas");
  if (!(canvas instanceof HTMLCanvasElement)) return;
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, depth: true, powerPreference: "high-performance" });
  if (!gl) {
    document.body.classList.add("spatial-fallback");
    return;
  }

  const particleVs = `
    attribute vec3 aPosition;
    attribute vec3 aColor;
    attribute float aAlpha;
    attribute float aSize;
    attribute float aGlow;
    attribute float aProgress;
    uniform mat4 uVP;
    uniform float uPointScale;
    varying vec3 vColor;
    varying float vAlpha;
    varying float vGlow;
    varying float vProgress;
    void main() {
      vec4 clip = uVP * vec4(aPosition, 1.0);
      gl_Position = clip;
      gl_PointSize = aSize * uPointScale / max(1.0, abs(clip.w));
      vColor = aColor;
      vAlpha = aAlpha;
      vGlow = aGlow;
      vProgress = aProgress;
    }`;
  const particleFs = `
    precision mediump float;
    uniform float uIsPoint;
    uniform float uTime;
    varying vec3 vColor;
    varying float vAlpha;
    varying float vGlow;
    varying float vProgress;
    void main() {
      float alpha = vAlpha;
      vec3 color = vColor;
      float edge = 1.0;
      if (uIsPoint > 0.5) {
        float radius = length(gl_PointCoord - vec2(0.5));
        float core = 1.0 - smoothstep(0.02, 0.22, radius);
        float halo = 1.0 - smoothstep(0.12, 0.5, radius);
        edge = clamp(core * 0.78 + halo * (0.08 + vGlow * 0.18), 0.0, 1.0);
      } else if (vGlow > 0.5) {
        float progress = fract(uTime * 0.065 + vGlow - 1.0);
        float pulse = 1.0 - smoothstep(0.0, 0.12, abs(vProgress - progress));
        color = mix(color, vec3(0.851, 0.718, 0.494), pulse * 0.44);
        alpha += pulse * 0.1;
      }
      gl_FragColor = vec4(color, alpha * edge);
    }`;

  let particleProgram;
  let particleLoc;
  let particleBuffer;
  let lineBuffer;
  let frame = 0;
  let visible = false;
  let width = 0;
  let height = 0;
  let px = 0;
  let py = 0;
  let cx = 0;
  let cy = 0;
  let lastFrame = 0;
  let sceneTime = 0;
  let lineVertexCount = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let transitionEffect = null;

  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    gl.deleteShader(shader);
    return null;
  };
  const makeProgram = () => {
    const vertex = compile(gl.VERTEX_SHADER, particleVs);
    const fragment = compile(gl.FRAGMENT_SHADER, particleFs);
    if (!vertex || !fragment) {
      if (vertex) gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
      return null;
    }
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
    gl.deleteProgram(program);
    return null;
  };
  const init = () => {
    particleProgram = makeProgram();
    if (!particleProgram) return false;
    particleLoc = {
      pos: gl.getAttribLocation(particleProgram, "aPosition"),
      color: gl.getAttribLocation(particleProgram, "aColor"),
      alpha: gl.getAttribLocation(particleProgram, "aAlpha"),
      size: gl.getAttribLocation(particleProgram, "aSize"),
      glow: gl.getAttribLocation(particleProgram, "aGlow"),
      progress: gl.getAttribLocation(particleProgram, "aProgress"),
      vp: gl.getUniformLocation(particleProgram, "uVP"),
      pointScale: gl.getUniformLocation(particleProgram, "uPointScale"),
      isPoint: gl.getUniformLocation(particleProgram, "uIsPoint"),
      time: gl.getUniformLocation(particleProgram, "uTime")
    };
    return true;
  };

  const fract = value => value - Math.floor(value);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const random = seed => fract(Math.sin(seed * 127.1 + 311.7) * 43758.5453);
  const normalizeSettings = (settings = {}) => {
    const bounded = (key, fallback, min, max) => {
      const value = Number(settings[key]);
      return Number.isFinite(value) ? clamp(value, min, max) : fallback;
    };
    return {
      particle_count_desktop: Math.round(bounded("particle_count_desktop", 520, 120, 520)),
      particle_count_mobile: Math.round(bounded("particle_count_mobile", 180, 40, 180)),
      particle_speed_multiplier: bounded("particle_speed_multiplier", 1, 0.25, 2),
      connection_distance_multiplier: bounded("connection_distance_multiplier", 1, 0.5, 1.5),
      glow_intensity: bounded("glow_intensity", 0.7, 0, 1),
      parallax_strength: bounded("parallax_strength", 0.5, 0, 1),
      background_opacity: bounded("background_opacity", 1, 0, 1)
    };
  };
  let backgroundSettings = normalizeSettings(window.PORTFOLIO_BACKGROUND_SETTINGS);
  document.addEventListener("portfolio:settings-updated", event => {
    backgroundSettings = normalizeSettings(event.detail?.background);
    schedule();
  });
  document.addEventListener("portfolio:transition-start", event => {
    const detail = event.detail;
    if (
      reduced.matches ||
      !detail ||
      !Number.isFinite(detail.originX) ||
      !Number.isFinite(detail.originY) ||
      !Number.isFinite(detail.duration)
    ) return;
    transitionEffect = {
      originX: clamp(detail.originX / Math.max(1, innerWidth), 0, 1),
      originY: clamp(detail.originY / Math.max(1, innerHeight), 0, 1),
      duration: clamp(detail.duration / 1000, 0.1, 2),
      elapsed: 0,
      settling: false
    };
    schedule();
  });
  document.addEventListener("portfolio:transition-end", () => {
    if (!transitionEffect || transitionEffect.settling) return;
    transitionEffect.settling = true;
    transitionEffect.elapsed = 0;
    transitionEffect.duration = 0.36;
    schedule();
  });
  const particlePalette = [
    [0.851, 0.718, 0.494],
    [0.780, 0.482, 0.322],
    [0.314, 0.839, 0.910],
    [0.941, 0.471, 0.533],
    [0.145, 0.404, 0.416],
  ];
  const MAX_PARTICLES = 520;
  const MOBILE_PARTICLES = 180;
  const MAX_CONNECTIONS = 640;
  const MOBILE_CONNECTIONS = 210;
  const CAMERA_EYE_Z = 14;
  const CAMERA_TARGET_Z = -9;
  const MIN_DEPTH = 11;
  const MAX_DEPTH = 51;
  const HALF_FOV_TANGENT = Math.tan(20 * Math.PI / 180);
  const particles = Array.from({ length: MAX_PARTICLES }, (_, i) => {
    const seed = i + 1;
    const hue = random(seed + 13);
    const colorIndex = hue < 0.28 ? 0 : hue < 0.51 ? 2 : hue < 0.76 ? 4 : hue < 0.91 ? 1 : 3;
    const glowRoll = random(seed + 17);
    const depth = MIN_DEPTH + random(seed + 2) * (MAX_DEPTH - MIN_DEPTH);
    return {
      x: random(seed + 3) * 1.9 - 0.95,
      y: random(seed + 4) * 1.64 - 0.82,
      z: CAMERA_EYE_Z - depth,
      phase: random(seed + 5) * Math.PI * 2,
      speedX: 0.035 + random(seed + 6) * 0.09,
      speedY: 0.032 + random(seed + 7) * 0.085,
      speedZ: 0.025 + random(seed + 8) * 0.055,
      driftX: 0.022 + random(seed + 9) * 0.052,
      driftY: 0.018 + random(seed + 10) * 0.048,
      driftZ: 0.28 + random(seed + 11) * 0.92,
      size: 0.76 + random(seed + 12) * 1.02,
      alpha: 0.56 + random(seed + 14) * 0.36,
      glow: glowRoll > 0.95 ? 1 : glowRoll > 0.84 ? 0.52 : 0,
      color: particlePalette[colorIndex],
      reflection: particlePalette[(colorIndex + 2) % particlePalette.length],
      currentX: 0,
      currentY: 0,
      currentZ: 0,
      depthDistance: depth,
      foreground: 0,
      connectionRadius: 0,
      cellX: 0,
      cellY: 0,
      cellZ: 0
    };
  });
  const particleData = new Float32Array(MAX_PARTICLES * 10);
  const lineData = new Float32Array(MAX_CONNECTIONS * 2 * 10);
  const gridWidth = 28;
  const gridHeight = 10;
  const gridDepth = 9;
  const cellSize = 5.5;
  const gridOriginX = -77;
  const gridOriginY = -27.5;
  const gridOriginZ = -44;
  const gridHeads = new Int16Array(gridWidth * gridHeight * gridDepth);
  const nextParticle = new Int16Array(MAX_PARTICLES);
  const particleDegree = new Uint8Array(MAX_PARTICLES);
  const viewProjection = new Float32Array(16);
  const projection = new Float32Array(16);
  const view = new Float32Array(16);
  const eye = [0, 0, CAMERA_EYE_Z];
  const target = [0, 0, CAMERA_TARGET_Z];

  const rebuild = () => {
    if (particleBuffer) gl.deleteBuffer(particleBuffer);
    if (lineBuffer) gl.deleteBuffer(lineBuffer);
    particleBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, particleBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, particleData, gl.DYNAMIC_DRAW);
    lineBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, lineData, gl.DYNAMIC_DRAW);
  };
  const perspective = (fov, aspect, near, far, out) => {
    const f = 1 / Math.tan(fov / 2);
    const range = 1 / (near - far);
    out[0] = f / aspect; out[1] = 0; out[2] = 0; out[3] = 0;
    out[4] = 0; out[5] = f; out[6] = 0; out[7] = 0;
    out[8] = 0; out[9] = 0; out[10] = (near + far) * range; out[11] = -1;
    out[12] = 0; out[13] = 0; out[14] = near * far * 2 * range; out[15] = 0;
  };
  const look = (position, focus, out) => {
    let zx = position[0] - focus[0];
    let zy = position[1] - focus[1];
    let zz = position[2] - focus[2];
    let distance = Math.hypot(zx, zy, zz) || 1;
    zx /= distance; zy /= distance; zz /= distance;
    let xx = zz; let xz = -zx;
    distance = Math.hypot(xx, xz) || 1;
    xx /= distance; xz /= distance;
    const yx = zy * xz;
    const yz = zz * xx - zx * xz;
    const yz0 = zx * 0 - zy * xx;
    const dotX = xx * position[0] + xz * position[2];
    const dotY = yx * position[0] + yz * position[1] + yz0 * position[2];
    const dotZ = zx * position[0] + zy * position[1] + zz * position[2];
    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = 0; out[5] = yz; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz0; out[10] = zz; out[11] = 0;
    out[12] = -dotX; out[13] = -dotY; out[14] = -dotZ; out[15] = 1;
  };
  const multiply = (a, b, out) => {
    for (let column = 0; column < 4; column++) {
      for (let row = 0; row < 4; row++) {
        out[column * 4 + row] = a[row] * b[column * 4]
          + a[4 + row] * b[column * 4 + 1]
          + a[8 + row] * b[column * 4 + 2]
          + a[12 + row] * b[column * 4 + 3];
      }
    }
  };
  const updateParticles = (time, inputX, inputY, mobile, transitionStrength, transitionOriginX, transitionOriginY) => {
    const count = mobile ? backgroundSettings.particle_count_mobile : backgroundSettings.particle_count_desktop;
    const maxConnections = mobile
      ? Math.round(MOBILE_CONNECTIONS * count / MOBILE_PARTICLES)
      : Math.round(MAX_CONNECTIONS * count / MAX_PARTICLES);
    const maxDegree = 3;
    const aspect = width / Math.max(1, height);
    const speedBoost = 1 + transitionStrength * 1.1;
    gridHeads.fill(-1);
    particleDegree.fill(0);

    let offset = 0;
    for (let i = 0; i < count; i++) {
      const particle = particles[i];
      const zBase = particle.z + Math.sin(time * particle.speedZ * speedBoost + particle.phase * 0.83) * particle.driftZ;
      const depthDistance = Math.max(1, eye[2] - zBase);
      const halfHeight = depthDistance * HALF_FOV_TANGENT;
      const halfWidth = halfHeight * aspect;
      const foreground = 1 - clamp((depthDistance - MIN_DEPTH) / (MAX_DEPTH - MIN_DEPTH), 0, 1);
      const oscillationX = Math.sin(time * particle.speedX * speedBoost + particle.phase) * particle.driftX
        + Math.sin(time * particle.speedX * speedBoost * 0.47 + particle.phase * 1.73) * particle.driftX * 0.38;
      const oscillationY = Math.cos(time * particle.speedY * speedBoost + particle.phase * 1.17) * particle.driftY
        + Math.sin(time * particle.speedY * speedBoost * 0.53 + particle.phase * 0.61) * particle.driftY * 0.42;
      const parallax = (0.025 + foreground * 0.11) * backgroundSettings.parallax_strength * 2;
      const unpulledX = (particle.x + oscillationX + inputX * parallax) * halfWidth;
      const unpulledY = (particle.y + oscillationY - inputY * parallax) * halfHeight;
      const portalX = transitionOriginX * halfWidth;
      const portalY = transitionOriginY * halfHeight;
      const distanceToPortal = Math.hypot(portalX - unpulledX, portalY - unpulledY);
      const attraction = transitionStrength * (0.16 + 0.14 * (1 - clamp(distanceToPortal / Math.max(halfWidth, halfHeight), 0, 1)));
      const x = unpulledX + (portalX - unpulledX) * attraction;
      const y = unpulledY + (portalY - unpulledY) * attraction;
      const z = zBase + (CAMERA_TARGET_Z - zBase) * attraction * 0.12;
      const shimmer = Math.sin(time * particle.speedX * speedBoost + particle.phase) * 0.5 + 0.5;
      const reflectionMix = 0.04 + shimmer * 0.12;
      const accent = i % 5 === 0 ? particlePalette[2] : particlePalette[0];
      const accentMix = transitionStrength * 0.2;
      particle.depthDistance = eye[2] - z;
      particle.foreground = foreground;
      particle.connectionRadius = clamp(particle.depthDistance * 0.06 + 0.3, 1.05, 3.35)
        * backgroundSettings.connection_distance_multiplier;
      particle.currentX = x;
      particle.currentY = y;
      particle.currentZ = z;
      particleData[offset] = x;
      particleData[offset + 1] = y;
      particleData[offset + 2] = z;
      for (let channel = 0; channel < 3; channel++) {
        const reflected = particle.color[channel] + (particle.reflection[channel] - particle.color[channel]) * reflectionMix;
        particleData[offset + 3 + channel] = reflected + (accent[channel] - reflected) * accentMix;
      }
      particleData[offset + 6] = particle.alpha * (0.52 + foreground * 0.48)
        * (0.92 + shimmer * 0.08) * (1 + transitionStrength * 0.22)
        * backgroundSettings.background_opacity;
      particleData[offset + 7] = particle.size * (0.82 + foreground * 0.85) * (1 + transitionStrength * 0.12);
      particleData[offset + 8] = particle.glow * (0.45 + foreground * 0.55)
        * backgroundSettings.glow_intensity;
      particleData[offset + 9] = 0;
      offset += 10;

      particle.cellX = clamp(Math.floor((x - gridOriginX) / cellSize), 0, gridWidth - 1);
      particle.cellY = clamp(Math.floor((y - gridOriginY) / cellSize), 0, gridHeight - 1);
      particle.cellZ = clamp(Math.floor((z - gridOriginZ) / cellSize), 0, gridDepth - 1);
      const cell = (particle.cellZ * gridHeight + particle.cellY) * gridWidth + particle.cellX;
      nextParticle[i] = gridHeads[cell];
      gridHeads[cell] = i;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, particleBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, particleData);

    lineVertexCount = 0;
    let lineOffset = 0;
    let connections = 0;
    for (let i = 0; i < count && connections < maxConnections; i++) {
      const a = particles[i];
      for (let dz = -1; dz <= 1 && connections < maxConnections && particleDegree[i] < maxDegree; dz++) {
        const cellZ = a.cellZ + dz;
        if (cellZ < 0 || cellZ >= gridDepth) continue;
        for (let dy = -1; dy <= 1 && connections < maxConnections && particleDegree[i] < maxDegree; dy++) {
          const cellY = a.cellY + dy;
          if (cellY < 0 || cellY >= gridHeight) continue;
          for (let dx = -1; dx <= 1 && connections < maxConnections && particleDegree[i] < maxDegree; dx++) {
            const cellX = a.cellX + dx;
            if (cellX < 0 || cellX >= gridWidth) continue;
            const cell = (cellZ * gridHeight + cellY) * gridWidth + cellX;
            for (let j = gridHeads[cell]; j !== -1 && connections < maxConnections && particleDegree[i] < maxDegree; j = nextParticle[j]) {
              if (j <= i || particleDegree[j] >= maxDegree) continue;
              const b = particles[j];
              const deltaX = a.currentX - b.currentX;
              const deltaY = a.currentY - b.currentY;
              const deltaZ = a.currentZ - b.currentZ;
              const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY + deltaZ * deltaZ);
              const radius = (a.connectionRadius + b.connectionRadius) * 0.5;
              if (distance >= radius) continue;
              const proximity = 1 - distance / radius;
              const fade = proximity * proximity * (3 - 2 * proximity);
              const alpha = fade * (0.12 + Math.min(a.foreground, b.foreground) * 0.22 + transitionStrength * 0.18)
                * backgroundSettings.background_opacity;
              const colorA = a.color;
              const colorB = b.color;
              const pulseSelected = (i * 17 + j * 31) % 5 === 0 || (transitionStrength > 0.35 && (i + j) % 3 === 0);
              const pulsePhase = pulseSelected ? 1 + fract((i * 37 + j * 19) * 0.031) : 0;
              for (let endpoint = 0; endpoint < 2; endpoint++) {
                const point = endpoint === 0 ? a : b;
                const color = endpoint === 0 ? colorA : colorB;
                lineData[lineOffset] = point.currentX;
                lineData[lineOffset + 1] = point.currentY;
                lineData[lineOffset + 2] = point.currentZ;
                lineData[lineOffset + 3] = color[0];
                lineData[lineOffset + 4] = color[1];
                lineData[lineOffset + 5] = color[2];
                lineData[lineOffset + 6] = alpha;
                lineData[lineOffset + 7] = 1;
                lineData[lineOffset + 8] = pulsePhase;
                lineData[lineOffset + 9] = endpoint;
                lineOffset += 10;
              }
              particleDegree[i]++;
              particleDegree[j]++;
              connections++;
              lineVertexCount += 2;
            }
          }
        }
      }
    }
    if (lineVertexCount) {
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, lineData);
    }
    return count;
  };
  const bindParticleLayout = buffer => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(particleLoc.pos);
    gl.enableVertexAttribArray(particleLoc.color);
    gl.enableVertexAttribArray(particleLoc.alpha);
    gl.enableVertexAttribArray(particleLoc.size);
    gl.enableVertexAttribArray(particleLoc.glow);
    gl.enableVertexAttribArray(particleLoc.progress);
    gl.vertexAttribPointer(particleLoc.pos, 3, gl.FLOAT, false, 40, 0);
    gl.vertexAttribPointer(particleLoc.color, 3, gl.FLOAT, false, 40, 12);
    gl.vertexAttribPointer(particleLoc.alpha, 1, gl.FLOAT, false, 40, 24);
    gl.vertexAttribPointer(particleLoc.size, 1, gl.FLOAT, false, 40, 28);
    gl.vertexAttribPointer(particleLoc.glow, 1, gl.FLOAT, false, 40, 32);
    gl.vertexAttribPointer(particleLoc.progress, 1, gl.FLOAT, false, 40, 36);
  };
  const drawParticles = count => {
    gl.useProgram(particleProgram);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniformMatrix4fv(particleLoc.vp, false, viewProjection);
    gl.uniform1f(particleLoc.pointScale, height * 0.12);
    gl.uniform1f(particleLoc.time, sceneTime);
    if (lineVertexCount) {
      bindParticleLayout(lineBuffer);
      gl.uniform1f(particleLoc.isPoint, 0);
      gl.drawArrays(gl.LINES, 0, lineVertexCount);
    }
    bindParticleLayout(particleBuffer);
    gl.uniform1f(particleLoc.isPoint, 1);
    gl.drawArrays(gl.POINTS, 0, count);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  };
  const resize = () => {
    width = innerWidth;
    height = innerHeight;
    const ratio = Math.min(devicePixelRatio || 1, width < 760 ? 1 : 1.25);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    gl.viewport(0, 0, canvas.width, canvas.height);
    schedule();
  };
  const schedule = () => {
    if (visible && !document.hidden && !frame) frame = requestAnimationFrame(render);
  };
  function render(time) {
    frame = 0;
    if (!visible || document.hidden || gl.isContextLost()) return;
    if (!reduced.matches && time - lastFrame < 32) {
      schedule();
      return;
    }
    const dt = lastFrame ? Math.min((time - lastFrame) * 0.001, 0.05) : 1 / 30;
    lastFrame = time;
    if (!reduced.matches) sceneTime += dt * backgroundSettings.particle_speed_multiplier;
    const t = reduced.matches ? 0 : sceneTime;
    let transitionStrength = 0;
    if (transitionEffect && !reduced.matches) {
      transitionEffect.elapsed += dt;
      const progress = clamp(transitionEffect.elapsed / transitionEffect.duration, 0, 1);
      transitionStrength = transitionEffect.settling
        ? 1 - progress * progress * (3 - 2 * progress)
        : 1 - Math.pow(1 - progress, 3);
      if (transitionEffect.settling && progress >= 1) transitionEffect = null;
    }
    const mobile = width < 760;
    const transitionOriginX = transitionEffect
      ? transitionEffect.originX * 2 - 1
      : 0;
    const transitionOriginY = transitionEffect
      ? 1 - transitionEffect.originY * 2
      : 0;
    const targetX = reduced.matches ? 0 : mobile ? Math.sin(t * 0.13) * 0.32 : px;
    const targetY = reduced.matches ? 0 : mobile ? Math.sin(t * 0.11 + 0.8) * 0.23 : py;
    const easing = reduced.matches ? 1 : 1 - Math.exp(-dt / 0.34);
    cx += (targetX - cx) * easing;
    cy += (targetY - cy) * easing;

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    perspective(40 * Math.PI / 180, width / Math.max(1, height), 0.1, 100, projection);
    look(eye, target, view);
    multiply(projection, view, viewProjection);
    const particleCount = updateParticles(t, cx, cy, mobile, transitionStrength, transitionOriginX, transitionOriginY);
    drawParticles(particleCount);
    gl.disable(gl.BLEND);
    if (!reduced.matches) schedule();
  }

  if (!init()) {
    document.body.classList.add("spatial-fallback");
    return;
  }
  rebuild();
  resize();
  document.body.classList.remove("spatial-fallback");
  document.body.classList.add("spatial-scene-ready");
  addEventListener("resize", resize, { passive: true });
  addEventListener("pointermove", event => {
    if (reduced.matches || event.pointerType === "touch" || width < 760) return;
    px = (event.clientX / width - 0.5) * 2;
    py = (event.clientY / height - 0.5) * 2;
    schedule();
  }, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && frame) cancelAnimationFrame(frame);
    frame = 0;
    if (!document.hidden) schedule();
  });
  const observer = new IntersectionObserver(entries => {
    visible = entries.some(entry => entry.isIntersecting);
    if (visible) schedule();
  }, { threshold: 0.08 });
  const pageContent = document.querySelector("main.page-content");
  if (pageContent) observer.observe(pageContent);
  reduced.addEventListener("change", () => {
    cx = 0;
    cy = 0;
    px = 0;
    py = 0;
    transitionEffect = null;
    schedule();
  });
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    visible = false;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    particleBuffer = null;
    lineBuffer = null;
    particleProgram = null;
    document.body.classList.add("spatial-fallback");
    document.body.classList.remove("spatial-scene-ready");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    if (!init()) {
      document.body.classList.add("spatial-fallback");
      return;
    }
    rebuild();
    resize();
    document.body.classList.remove("spatial-fallback");
    document.body.classList.add("spatial-scene-ready");
    visible = true;
    schedule();
  });
})();
