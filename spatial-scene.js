(() => {
  const canvas = document.getElementById("spatial-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const PALETTE = {
    edge: "#60a5fa",      // Sapphire
    api: "#e2e8f0",       // Brushed Platinum
    data: "#94a3b8",      // Titanium Silver
    live: "#34d399"       // Subtle Live Status Emerald
  };

  let width = 0;
  let height = 0;
  let tiltX = 0.08;
  let tiltY = 0.04;
  let targetTiltX = 0.08;
  let targetTiltY = 0.04;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let activeFlash = 0;
  let liveStatusLabel = "PG 18.7";
  let apiStatusLabel = "200 OK";
  let edgePingLabel = "EDGE READY";
  let pulses = [];
  let frameId = 0;

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    width = rect.width;
    height = rect.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const project = (x, y, z) => {
    const cos = Math.cos(tiltX);
    const sin = Math.sin(tiltX);
    const rx = x * cos - z * sin;
    const rz = x * sin + z * cos;
    return {
      x: width * 0.5 + (rx - rz) * 0.88,
      y: height * 0.49 + (rx + rz) * (0.42 + tiltY * 0.42) - y
    };
  };

  const drawGlassPlane = (y, half, stroke, fillAlpha, title, badge, highlightBoost) => {
    const corners = [
      project(-half, y, -half),
      project(half, y, -half),
      project(half, y, half),
      project(-half, y, half)
    ];

    // Subtle glass thickness edge
    ctx.beginPath();
    ctx.moveTo(corners[3].x, corners[3].y);
    ctx.lineTo(corners[2].x, corners[2].y);
    ctx.lineTo(corners[2].x, corners[2].y + 7);
    ctx.lineTo(corners[3].x, corners[3].y + 7);
    ctx.closePath();
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.fill();

    // Main translucent isometric glass slab
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < corners.length; i += 1) ctx.lineTo(corners[i].x, corners[i].y);
    ctx.closePath();
    const grad = ctx.createLinearGradient(corners[0].x, corners[0].y, corners[2].x, corners[2].y);
    grad.addColorStop(0, `rgba(226, 232, 240, ${fillAlpha + highlightBoost * 0.1})`);
    grad.addColorStop(1, `rgba(96, 165, 250, ${fillAlpha * 0.8 + highlightBoost * 0.14})`);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.45 + highlightBoost * 0.8;
    ctx.stroke();

    // Fine internal blueprint traces
    ctx.strokeStyle = "rgba(226, 232, 240, 0.16)";
    ctx.lineWidth = 1;
    [-0.45, 0, 0.45].forEach((offset) => {
      const a = project(-half * 0.82, y + 1, half * offset);
      const b = project(half * 0.82, y + 1, half * offset);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    });

    // Central silicon processor core on slab
    const coreHalf = half * 0.3;
    const core = [
      project(-coreHalf, y + 3, -coreHalf),
      project(coreHalf, y + 3, -coreHalf),
      project(coreHalf, y + 3, coreHalf),
      project(-coreHalf, y + 3, coreHalf)
    ];
    ctx.beginPath();
    ctx.moveTo(core[0].x, core[0].y);
    for (let i = 1; i < core.length; i += 1) ctx.lineTo(core[i].x, core[i].y);
    ctx.closePath();
    ctx.fillStyle = `rgba(96, 165, 250, ${0.18 + highlightBoost * 0.28})`;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Precision architectural pill label on left side (clear of wireframe)
    ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
    const titleWidth = ctx.measureText(title).width;
    const titleX = Math.max(12, corners[3].x - titleWidth - 16);
    const titleY = corners[3].y + 4;
    ctx.fillStyle = "rgba(10, 11, 14, 0.88)";
    ctx.strokeStyle = "rgba(226, 232, 240, 0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(titleX - 7, titleY - 12, titleWidth + 14, 18, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = stroke;
    ctx.fillText(title, titleX, titleY);

    // Telemetry badge on right corner
    const badgeX = Math.min(width - 78, corners[1].x + 14);
    const badgeY = corners[1].y + 4;
    ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
    const textWidth = ctx.measureText(badge).width;
    ctx.fillStyle = "rgba(10, 11, 14, 0.88)";
    ctx.strokeStyle = "rgba(96, 165, 250, 0.42)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(badgeX - 6, badgeY - 12, textWidth + 12, 18, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = badge === "200 OK" ? PALETTE.live : "#e2e8f0";
    ctx.fillText(badge, badgeX, badgeY);
  };

  const render = (now) => {
    if (!width || !height) resize();
    if (width && height) {
      tiltX += (targetTiltX - tiltX) * 0.08;
      tiltY += (targetTiltY - tiltY) * 0.08;
      if (activeFlash > 0) activeFlash = Math.max(0, activeFlash - 0.018);

      ctx.clearRect(0, 0, width, height);

      // Soft atmospheric sapphire spotlight behind the 3D stack
      const spot = ctx.createRadialGradient(width * 0.5, height * 0.48, 12, width * 0.5, height * 0.48, Math.min(width, height) * 0.52);
      spot.addColorStop(0, `rgba(96, 165, 250, ${0.14 + activeFlash * 0.14})`);
      spot.addColorStop(1, "rgba(10, 11, 14, 0)");
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, width, height);

      const floatY = prefersReducedMotion.matches ? 0 : Math.sin(now * 0.0016) * 4.5;
      const half = Math.min(width * 0.19, 98);
      const layers = [
        { y: -74 + floatY * 0.55, stroke: PALETTE.data, alpha: 0.09, title: "DATA // NEON POSTGRESQL", badge: liveStatusLabel },
        { y: 4 + floatY * 0.8, stroke: PALETTE.api, alpha: 0.11, title: "API // NODE + EXPRESS", badge: apiStatusLabel },
        { y: 82 + floatY, stroke: PALETTE.edge, alpha: 0.13, title: "EDGE // CLOUDFLARE WORKERS", badge: edgePingLabel }
      ];

      // 4 vertical fiber-optic conduits linking all 3 layers
      const conduits = [
        [-half * 0.34, -half * 0.34],
        [half * 0.34, -half * 0.34],
        [half * 0.34, half * 0.34],
        [-half * 0.34, half * 0.34]
      ];
      conduits.forEach(([bx, bz]) => {
        const top = project(bx, layers[2].y, bz);
        const bot = project(bx, layers[0].y, bz);
        const beamGrad = ctx.createLinearGradient(top.x, top.y, bot.x, bot.y);
        beamGrad.addColorStop(0, "rgba(96, 165, 250, 0.55)");
        beamGrad.addColorStop(0.5, "rgba(226, 232, 240, 0.45)");
        beamGrad.addColorStop(1, "rgba(52, 211, 153, 0.5)");
        ctx.strokeStyle = beamGrad;
        ctx.lineWidth = 1.35 + activeFlash * 0.7;
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(bot.x, bot.y);
        ctx.stroke();
      });

      // Draw planes bottom-up
      layers.forEach((layer) => {
        drawGlassPlane(layer.y, half, layer.stroke, layer.alpha, layer.title, layer.badge, activeFlash);
      });

      // Ambient & live-traced glowing data packets
      if (!prefersReducedMotion.matches && Math.random() < 0.032) {
        pulses.push({ progress: 0, speed: 0.011, conduit: Math.floor(Math.random() * 4), boost: false });
      }
      pulses = pulses.filter((p) => p.progress <= 1.05);
      pulses.forEach((pulse) => {
        pulse.progress += pulse.speed;
        if (pulse.progress < 0) return;
        const [bx, bz] = conduits[pulse.conduit];
        const py = layers[2].y + (layers[0].y - layers[2].y) * pulse.progress;
        const pt = project(bx, py, bz);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pulse.boost ? 5 : 3.6, 0, Math.PI * 2);
        const color = pulse.progress < 0.42 ? PALETTE.edge : pulse.progress < 0.76 ? PALETTE.api : PALETTE.live;
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = pulse.boost ? 18 : 11;
        ctx.fill();
        ctx.shadowBlur = 0;
      });
    }

    if (!prefersReducedMotion.matches) {
      frameId = window.requestAnimationFrame(render);
    }
  };

  canvas.addEventListener("pointerdown", (event) => {
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
  });
  window.addEventListener("pointerup", () => { dragging = false; });
  window.addEventListener("pointermove", (event) => {
    const rect = canvas.getBoundingClientRect();
    if (dragging) {
      targetTiltX = Math.max(-0.5, Math.min(0.5, targetTiltX + (event.clientX - lastX) * 0.0045));
      targetTiltY = Math.max(-0.28, Math.min(0.28, targetTiltY + (event.clientY - lastY) * 0.004));
      lastX = event.clientX;
      lastY = event.clientY;
    } else if (rect.width > 0 && event.clientY >= rect.top - 40 && event.clientY <= rect.bottom + 40) {
      targetTiltX = 0.08 + ((event.clientX - rect.left) / rect.width - 0.5) * 0.24;
      targetTiltY = 0.04 + ((event.clientY - rect.top) / rect.height - 0.5) * 0.14;
    }
  }, { passive: true });

  window.addEventListener("resize", resize);
  resize();

  window.PortfolioPipeline = {
    triggerLiveTrace(latencyText, ok) {
      activeFlash = 1;
      if (latencyText) edgePingLabel = latencyText;
      if (typeof ok === "boolean") {
        apiStatusLabel = ok ? "200 OK" : "FALLBACK";
        liveStatusLabel = ok ? "PG 18.7" : "CACHED";
      }
      for (let i = 0; i < 8; i += 1) {
        pulses.push({
          progress: -(i % 4) * 0.12 - Math.floor(i / 4) * 0.2,
          speed: 0.02,
          conduit: i % 4,
          boost: true
        });
      }
      if (prefersReducedMotion.matches) render(performance.now());
    }
  };

  if (prefersReducedMotion.matches) {
    render(0);
  } else {
    frameId = window.requestAnimationFrame(render);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && frameId) {
      window.cancelAnimationFrame(frameId);
      frameId = 0;
    } else if (!document.hidden && !frameId && !prefersReducedMotion.matches) {
      frameId = window.requestAnimationFrame(render);
    }
  });
})();
