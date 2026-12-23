/**
 * Yellara Pustaka — Living Children's Sketchbook Backdrop
 * -------------------------------------------------------
 * Lightweight, zero-dependency HTML5 Canvas backdrop inspired by the
 * children's own picture books and collaborative floor scrolls:
 *   - Sprouting seeds (Beeja), butterflies (Chitte), 5-petal wildflowers
 *     (Lakshmi Hoovu), buzzing bees (Hedarida Jenu), rolling hills & sun
 *     (workshop floor scrolls), paper boats, and open picture books.
 *
 * Mellow, understated, and scroll-reactive:
 *   - Soft watercolor washes shift subtly across the page's chapters.
 *   - Hand-drawn pencil motifs gently drift and sketch into view on scroll.
 *   - Runs ONLY while scrolling or resizing (0% idle CPU) and respects
 *     `prefers-reduced-motion: reduce`.
 */
(function () {
  const canvas = document.getElementById("sketchbook-bg");
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Palette inspired by Yellara Pustaka's books & archival cotton paper
  const COLORS = {
    graphite: [92, 84, 76],
    vermilion: [168, 37, 37],
    indigo: [29, 91, 121],
    forest: [30, 86, 65],
    ochre: [186, 126, 44],
    plum: [134, 76, 118],
    sky: [110, 158, 190],
  };

  function rgba(rgb, alpha) {
    return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(4)})`;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function lerpColor(c1, c2, t) {
    return [
      Math.round(lerp(c1[0], c2[0], t)),
      Math.round(lerp(c1[1], c2[1], t)),
      Math.round(lerp(c1[2], c2[2], t)),
    ];
  }

  /**
   * Hand-drawn double-pass stroke helper for gentle pencil warmth.
   */
  function sketchStroke(drawPathFn, rgb, alpha, lineWidth) {
    if (alpha <= 0.002) return;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Primary graphite/colored-pencil pass
    ctx.strokeStyle = rgba(rgb, alpha);
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    drawPathFn(0, 0);
    ctx.stroke();

    // Faint secondary offset pass for childlike hand-drawn texture
    ctx.strokeStyle = rgba(rgb, alpha * 0.42);
    ctx.lineWidth = lineWidth * 0.72;
    ctx.beginPath();
    drawPathFn(0.9, -0.6);
    ctx.stroke();
  }

  function softWash(x, y, radius, rgb, alpha) {
    if (alpha <= 0.002 || radius <= 0) return;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
    grad.addColorStop(0, rgba(rgb, alpha));
    grad.addColorStop(0.55, rgba(rgb, alpha * 0.45));
    grad.addColorStop(1, rgba(rgb, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // =========================================================================
  // CHILD-DRAWN MOTIFS (mellow pencil & faint watercolor impressions)
  // =========================================================================

  /** Open picture book with gently curved pages */
  function drawOpenBook(x, y, s, rot, alpha, reveal) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(s, s);

    softWash(0, 2, 34, COLORS.ochre, alpha * 0.32);

    sketchStroke(
      (ox, oy) => {
        // Spine
        ctx.moveTo(ox, -10 + oy);
        ctx.lineTo(ox, 16 + oy);
        // Left page
        ctx.moveTo(ox, -10 + oy);
        ctx.quadraticCurveTo(-14 + ox, -17 + oy, -27 + ox, -11 + oy);
        ctx.lineTo(-30 + ox, 14 + oy);
        ctx.quadraticCurveTo(-15 + ox, 9 + oy, ox, 16 + oy);
        // Right page
        ctx.moveTo(ox, -10 + oy);
        ctx.quadraticCurveTo(14 + ox, -17 + oy, 27 + ox, -11 + oy);
        ctx.lineTo(30 + ox, 14 + oy);
        ctx.quadraticCurveTo(15 + ox, 9 + oy, ox, 16 + oy);
      },
      COLORS.graphite,
      alpha,
      1.3
    );

    // Tiny story lines & a tiny sun doodle inside pages as reveal progresses
    if (reveal > 0.35) {
      const a2 = alpha * smoothstep(0.35, 0.9, reveal) * 0.85;
      sketchStroke(
        (ox, oy) => {
          ctx.moveTo(-21 + ox, -4 + oy);
          ctx.lineTo(-7 + ox, -5 + oy);
          ctx.moveTo(-22 + ox, 2 + oy);
          ctx.lineTo(-9 + ox, 1 + oy);
          ctx.moveTo(-20 + ox, 8 + oy);
          ctx.lineTo(-11 + ox, 7 + oy);
        },
        COLORS.vermilion,
        a2 * 0.75,
        1.0
      );
      sketchStroke(
        (ox, oy) => {
          ctx.arc(14 + ox, 1 + oy, 4.5, 0, Math.PI * 2);
        },
        COLORS.ochre,
        a2,
        1.0
      );
    }

    ctx.restore();
  }

  /** Sprouting seed & tender leaves (inspired by 'Beeja') */
  function drawSprout(x, y, s, rot, alpha, reveal) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(s, s);

    softWash(0, -10, 28, COLORS.forest, alpha * 0.35);

    // Little seed & soil arc
    sketchStroke(
      (ox, oy) => {
        ctx.moveTo(-16 + ox, 18 + oy);
        ctx.quadraticCurveTo(0 + ox, 14 + oy, 17 + ox, 19 + oy);
        ctx.ellipse(ox, 15 + oy, 5, 3.2, -0.2, 0, Math.PI * 2);
      },
      COLORS.graphite,
      alpha * 0.85,
      1.2
    );

    // Growing stem + two tender leaves
    const grow = smoothstep(0.05, 0.85, reveal);
    const stemTop = lerp(12, -18, grow);
    sketchStroke(
      (ox, oy) => {
        ctx.moveTo(ox, 12 + oy);
        ctx.quadraticCurveTo(-4 + ox, lerp(12, -3, grow) + oy, 1 + ox, stemTop + oy);
      },
      COLORS.forest,
      alpha,
      1.35
    );

    if (grow > 0.45) {
      const leafS = smoothstep(0.45, 1, grow);
      sketchStroke(
        (ox, oy) => {
          // Left leaf
          ctx.moveTo(ox, stemTop + 7 + oy);
          ctx.quadraticCurveTo(-14 * leafS + ox, stemTop - 3 * leafS + oy, -16 * leafS + ox, stemTop - 10 * leafS + oy);
          ctx.quadraticCurveTo(-4 * leafS + ox, stemTop - 10 * leafS + oy, ox, stemTop + 7 + oy);
          // Right leaf
          ctx.moveTo(1 + ox, stemTop + 3 + oy);
          ctx.quadraticCurveTo(14 * leafS + ox, stemTop - 8 * leafS + oy, 17 * leafS + ox, stemTop - 14 * leafS + oy);
          ctx.quadraticCurveTo(5 * leafS + ox, stemTop - 13 * leafS + oy, 1 + ox, stemTop + 3 + oy);
        },
        COLORS.forest,
        alpha * leafS,
        1.2
      );
    }

    ctx.restore();
  }

  /** Child-drawn butterfly with swirly antennae (inspired by Kaveri's 'Chitte') */
  function drawButterfly(x, y, s, rot, alpha, reveal, tintRgb) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(s, s);

    // Faint watercolor wing blush
    softWash(-12, -5, 16, tintRgb, alpha * 0.48);
    softWash(12, -5, 16, tintRgb, alpha * 0.48);

    sketchStroke(
      (ox, oy) => {
        // Upper wings
        ctx.moveTo(ox, -6 + oy);
        ctx.bezierCurveTo(-16 + ox, -22 + oy, -26 + ox, -4 + oy, -11 + ox, 3 + oy);
        ctx.moveTo(ox, -6 + oy);
        ctx.bezierCurveTo(16 + ox, -22 + oy, 26 + ox, -4 + oy, 11 + ox, 3 + oy);
        // Lower wings
        ctx.moveTo(-2 + ox, 2 + oy);
        ctx.bezierCurveTo(-19 + ox, 5 + oy, -17 + ox, 22 + oy, -2 + ox, 13 + oy);
        ctx.moveTo(2 + ox, 2 + oy);
        ctx.bezierCurveTo(19 + ox, 5 + oy, 17 + ox, 22 + oy, 2 + ox, 13 + oy);
      },
      tintRgb,
      alpha,
      1.25
    );

    // Body + curly antennae + wing dots
    sketchStroke(
      (ox, oy) => {
        ctx.ellipse(ox, 3 + oy, 2.5, 11, 0, 0, Math.PI * 2);
        // Curly left antenna
        ctx.moveTo(-1 + ox, -8 + oy);
        ctx.quadraticCurveTo(-7 + ox, -19 + oy, -11 + ox, -16 + oy);
        // Curly right antenna
        ctx.moveTo(1 + ox, -8 + oy);
        ctx.quadraticCurveTo(7 + ox, -19 + oy, 11 + ox, -16 + oy);
      },
      COLORS.graphite,
      alpha * 0.9,
      1.15
    );

    // Tiny wing spots
    if (reveal > 0.3) {
      sketchStroke(
        (ox, oy) => {
          ctx.arc(-11 + ox, -5 + oy, 2.4, 0, Math.PI * 2);
          ctx.moveTo(13.4 + ox, -5 + oy);
          ctx.arc(11 + ox, -5 + oy, 2.4, 0, Math.PI * 2);
        },
        COLORS.vermilion,
        alpha * 0.75,
        1.0
      );
    }

    ctx.restore();
  }

  /** Starry 5-petal wildflower & leaves (inspired by 'Lakshmi Hoovu') */
  function drawWildflower(x, y, s, rot, alpha, _reveal, tintRgb) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(s, s);

    softWash(0, 0, 22, tintRgb, alpha * 0.42);

    sketchStroke(
      (ox, oy) => {
        for (let i = 0; i < 5; i++) {
          const ang = (i * Math.PI * 2) / 5 - Math.PI / 2;
          const a1 = ang - 0.34;
          const a2 = ang + 0.34;
          const tipX = Math.cos(ang) * 18 + ox;
          const tipY = Math.sin(ang) * 18 + oy;
          ctx.moveTo(Math.cos(a1) * 5 + ox, Math.sin(a1) * 5 + oy);
          ctx.quadraticCurveTo(Math.cos(a1) * 14 + ox, Math.sin(a1) * 14 + oy, tipX, tipY);
          ctx.quadraticCurveTo(Math.cos(a2) * 14 + ox, Math.sin(a2) * 14 + oy, Math.cos(a2) * 5 + ox, Math.sin(a2) * 5 + oy);
        }
      },
      tintRgb,
      alpha,
      1.2
    );

    // Center & two small leaves
    sketchStroke(
      (ox, oy) => {
        ctx.arc(ox, oy, 3.6, 0, Math.PI * 2);
      },
      COLORS.ochre,
      alpha * 0.95,
      1.2
    );

    sketchStroke(
      (ox, oy) => {
        ctx.moveTo(10 + ox, 13 + oy);
        ctx.quadraticCurveTo(21 + ox, 12 + oy, 24 + ox, 20 + oy);
        ctx.quadraticCurveTo(15 + ox, 22 + oy, 10 + ox, 13 + oy);
      },
      COLORS.forest,
      alpha * 0.85,
      1.15
    );

    ctx.restore();
  }

  /** Little buzzing bee with a dashed flight loop (inspired by 'Hedarida Jenu') */
  function drawBee(x, y, s, rot, alpha, reveal) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(s, s);

    // Dashed flight trail behind bee
    ctx.save();
    ctx.setLineDash([3, 5]);
    sketchStroke(
      (ox, oy) => {
        ctx.moveTo(-54 + ox, 14 + oy);
        ctx.bezierCurveTo(-36 + ox, 24 + oy, -26 + ox, -14 + oy, -38 + ox, -10 + oy);
        ctx.bezierCurveTo(-48 + ox, -6 + oy, -26 + ox, 14 + oy, -11 + ox, 3 + oy);
      },
      COLORS.graphite,
      alpha * 0.65 * smoothstep(0.1, 0.85, reveal),
      1.0
    );
    ctx.restore();

    softWash(0, 0, 14, COLORS.ochre, alpha * 0.45);

    // Bee body, stripes & delicate wings
    sketchStroke(
      (ox, oy) => {
        ctx.ellipse(ox, oy, 8.5, 5.5, 0, 0, Math.PI * 2);
        ctx.moveTo(-2 + ox, -5 + oy);
        ctx.lineTo(-2 + ox, 5 + oy);
        ctx.moveTo(2.5 + ox, -5 + oy);
        ctx.lineTo(2.5 + ox, 5 + oy);
      },
      COLORS.graphite,
      alpha,
      1.2
    );
    sketchStroke(
      (ox, oy) => {
        ctx.ellipse(-2 + ox, -8 + oy, 4, 5.5, -0.35, 0, Math.PI * 2);
        ctx.moveTo(6 + ox, -8 + oy);
        ctx.ellipse(3 + ox, -8 + oy, 3.6, 5, 0.3, 0, Math.PI * 2);
      },
      COLORS.indigo,
      alpha * 0.85,
      1.05
    );

    ctx.restore();
  }

  /** Child-drawn village hills, sun & tiny house (echoing the collaborative floor scrolls) */
  function drawScrollHills(x, y, s, rot, alpha, reveal) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(s, s);

    softWash(18, -22, 24, COLORS.ochre, alpha * 0.42);
    softWash(-12, 8, 34, COLORS.forest, alpha * 0.28);

    // Rolling hills
    sketchStroke(
      (ox, oy) => {
        ctx.moveTo(-46 + ox, 18 + oy);
        ctx.quadraticCurveTo(-24 + ox, -12 + oy, -2 + ox, 14 + oy);
        ctx.moveTo(-12 + ox, 16 + oy);
        ctx.quadraticCurveTo(12 + ox, -10 + oy, 42 + ox, 18 + oy);
        ctx.moveTo(-50 + ox, 18 + oy);
        ctx.lineTo(48 + ox, 18 + oy);
      },
      COLORS.graphite,
      alpha,
      1.25
    );

    // Child's sun with short rays
    if (reveal > 0.25) {
      const aSun = alpha * smoothstep(0.25, 0.85, reveal);
      sketchStroke(
        (ox, oy) => {
          ctx.arc(18 + ox, -20 + oy, 7, 0, Math.PI * 2);
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            ctx.moveTo(18 + Math.cos(a) * 10 + ox, -20 + Math.sin(a) * 10 + oy);
            ctx.lineTo(18 + Math.cos(a) * 14.5 + ox, -20 + Math.sin(a) * 14.5 + oy);
          }
        },
        COLORS.ochre,
        aSun,
        1.15
      );
    }

    // Tiny pitched-roof house & lollipop tree
    sketchStroke(
      (ox, oy) => {
        // House
        ctx.moveTo(-26 + ox, 18 + oy);
        ctx.lineTo(-26 + ox, 5 + oy);
        ctx.lineTo(-14 + ox, 5 + oy);
        ctx.lineTo(-14 + ox, 18 + oy);
        ctx.moveTo(-29 + ox, 6 + oy);
        ctx.lineTo(-20 + ox, -3 + oy);
        ctx.lineTo(-11 + ox, 6 + oy);
        // Tiny tree
        ctx.moveTo(28 + ox, 18 + oy);
        ctx.lineTo(28 + ox, 7 + oy);
      },
      COLORS.vermilion,
      alpha * 0.82,
      1.15
    );
    sketchStroke(
      (ox, oy) => {
        ctx.arc(28 + ox, 3 + oy, 5.5, 0, Math.PI * 2);
      },
      COLORS.forest,
      alpha * 0.9,
      1.15
    );

    ctx.restore();
  }

  /** Paper boat on gentle water ripples */
  function drawPaperBoat(x, y, s, rot, alpha, reveal) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(s, s);

    softWash(0, 8, 28, COLORS.sky, alpha * 0.38);

    sketchStroke(
      (ox, oy) => {
        // Boat hull
        ctx.moveTo(-22 + ox, 2 + oy);
        ctx.lineTo(22 + ox, 2 + oy);
        ctx.lineTo(14 + ox, 12 + oy);
        ctx.lineTo(-14 + ox, 12 + oy);
        ctx.closePath();
        // Paper sail triangle
        ctx.moveTo(-10 + ox, 2 + oy);
        ctx.lineTo(0 + ox, -15 + oy);
        ctx.lineTo(10 + ox, 2 + oy);
        ctx.moveTo(0 + ox, -15 + oy);
        ctx.lineTo(0 + ox, 2 + oy);
      },
      COLORS.indigo,
      alpha,
      1.25
    );

    // Gentle wave lines
    if (reveal > 0.2) {
      sketchStroke(
        (ox, oy) => {
          ctx.moveTo(-28 + ox, 16 + oy);
          ctx.quadraticCurveTo(-14 + ox, 13 + oy, 0 + ox, 16 + oy);
          ctx.quadraticCurveTo(14 + ox, 19 + oy, 28 + ox, 16 + oy);
          ctx.moveTo(-18 + ox, 21 + oy);
          ctx.quadraticCurveTo(0 + ox, 18 + oy, 18 + ox, 21 + oy);
        },
        COLORS.sky,
        alpha * 0.9,
        1.1
      );
    }

    ctx.restore();
  }

  /** Soft drifting cloud & soaring V-birds */
  function drawSkyBirds(x, y, s, rot, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(s, s);

    sketchStroke(
      (ox, oy) => {
        // Cloud
        ctx.moveTo(-22 + ox, 6 + oy);
        ctx.quadraticCurveTo(-28 + ox, 6 + oy, -25 + ox, -2 + oy);
        ctx.quadraticCurveTo(-20 + ox, -10 + oy, -10 + ox, -7 + oy);
        ctx.quadraticCurveTo(-2 + ox, -16 + oy, 10 + ox, -8 + oy);
        ctx.quadraticCurveTo(22 + ox, -9 + oy, 24 + ox, 0 + oy);
        ctx.quadraticCurveTo(26 + ox, 6 + oy, 18 + ox, 6 + oy);
        ctx.lineTo(-22 + ox, 6 + oy);
      },
      COLORS.indigo,
      alpha * 0.72,
      1.15
    );

    sketchStroke(
      (ox, oy) => {
        // Two tiny birds
        ctx.moveTo(-18 + ox, -18 + oy);
        ctx.quadraticCurveTo(-13 + ox, -23 + oy, -9 + ox, -18 + oy);
        ctx.quadraticCurveTo(-5 + ox, -23 + oy, 0 + ox, -18 + oy);

        ctx.moveTo(14 + ox, -23 + oy);
        ctx.quadraticCurveTo(18 + ox, -27 + oy, 21 + ox, -23 + oy);
        ctx.quadraticCurveTo(24 + ox, -27 + oy, 28 + ox, -23 + oy);
      },
      COLORS.graphite,
      alpha * 0.9,
      1.15
    );

    ctx.restore();
  }

  // =========================================================================
  // SCROLL CHOREOGRAPHY — MOTIFS PLACED ALONG THE MARGINS
  // Each item lives in a scroll window [pStart..pEnd] and drifts gently.
  // =========================================================================
  const MOTIFS = [
    // Chapter 1: Welcome — Seeds & First Pages
    { type: "book", side: "left", xFrac: 0.045, yBase: 0.24, pStart: -0.05, pEnd: 0.36, scale: 1.28, rot: -0.1, drift: 95 },
    { type: "sprout", side: "right", xFrac: 0.945, yBase: 0.78, pStart: -0.05, pEnd: 0.4, scale: 1.32, rot: 0.06, drift: 110 },
    { type: "butterfly", side: "right", xFrac: 0.93, yBase: 0.19, pStart: -0.02, pEnd: 0.44, scale: 1.22, rot: 0.16, drift: 120, tint: COLORS.ochre },
    { type: "flower", side: "center", xFrac: 0.48, yBase: 0.86, pStart: -0.02, pEnd: 0.32, scale: 1.15, rot: -0.08, drift: 85, tint: COLORS.plum },

    // Chapter 2: Catalogue — Butterflies, Flowers, Bees & Boats
    { type: "flower", side: "left", xFrac: 0.045, yBase: 0.62, pStart: 0.1, pEnd: 0.58, scale: 1.3, rot: -0.14, drift: 115, tint: COLORS.plum },
    { type: "bee", side: "right", xFrac: 0.935, yBase: 0.42, pStart: 0.18, pEnd: 0.66, scale: 1.24, rot: -0.08, drift: 130 },
    { type: "butterfly", side: "left", xFrac: 0.05, yBase: 0.3, pStart: 0.26, pEnd: 0.74, scale: 1.26, rot: -0.18, drift: 125, tint: COLORS.indigo },
    { type: "boat", side: "right", xFrac: 0.935, yBase: 0.74, pStart: 0.34, pEnd: 0.8, scale: 1.24, rot: 0.05, drift: 105 },

    // Chapter 3: Workshops & Collaborations — The Collective Floor Scroll
    { type: "hills", side: "left", xFrac: 0.055, yBase: 0.72, pStart: 0.46, pEnd: 0.94, scale: 1.32, rot: -0.03, drift: 100 },
    { type: "flower", side: "right", xFrac: 0.945, yBase: 0.28, pStart: 0.5, pEnd: 0.96, scale: 1.24, rot: 0.18, drift: 115, tint: COLORS.vermilion },
    { type: "sprout", side: "left", xFrac: 0.045, yBase: 0.24, pStart: 0.6, pEnd: 1.05, scale: 1.22, rot: -0.08, drift: 95 },
    { type: "bee", side: "center", xFrac: 0.82, yBase: 0.18, pStart: 0.54, pEnd: 0.92, scale: 1.12, rot: 0.12, drift: 95 },

    // Chapter 4: Founders & Contact — Warm Horizon & Open Book
    { type: "sky", side: "right", xFrac: 0.915, yBase: 0.24, pStart: 0.7, pEnd: 1.15, scale: 1.28, rot: 0.04, drift: 80 },
    { type: "hills", side: "center", xFrac: 0.76, yBase: 0.52, pStart: 0.74, pEnd: 1.15, scale: 1.22, rot: 0.02, drift: 70 },
    { type: "book", side: "right", xFrac: 0.935, yBase: 0.78, pStart: 0.75, pEnd: 1.15, scale: 1.28, rot: 0.09, drift: 85 },
    { type: "butterfly", side: "left", xFrac: 0.048, yBase: 0.56, pStart: 0.76, pEnd: 1.15, scale: 1.22, rot: 0.12, drift: 90, tint: COLORS.forest },
  ];

  /** Delicate continuous pencil ribbon meandering gently along the viewport margins */
  function drawStoryRibbon(w, h, p, isCompact) {
    if (isCompact) return;
    const baseAlpha = 0.11;
    const drawEdge = (edgeX, phase, direction) => {
      ctx.save();
      ctx.setLineDash([6, 9]);
      ctx.strokeStyle = rgba(COLORS.graphite, baseAlpha);
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const y = frac * h;
        const wave = Math.sin(frac * 5.2 + p * 6.5 + phase) * 16 * direction;
        const x = edgeX + wave;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    };

    drawEdge(w * 0.028, 0.4, 1);
    drawEdge(w * 0.972, 2.6, -1);
  }

  /** Subtle watercolor washes that shift tone smoothly as you scroll through chapters */
  function drawAtmosphereWashes(w, h, p) {
    // Interpolate top-left & bottom-right washes across 4 gentle story chapters
    let washA, washB;
    if (p < 0.35) {
      const t = p / 0.35;
      washA = lerpColor(COLORS.ochre, COLORS.sky, t);
      washB = lerpColor(COLORS.vermilion, COLORS.forest, t);
    } else if (p < 0.72) {
      const t = (p - 0.35) / 0.37;
      washA = lerpColor(COLORS.sky, COLORS.forest, t);
      washB = lerpColor(COLORS.forest, COLORS.ochre, t);
    } else {
      const t = clamp((p - 0.72) / 0.28, 0, 1);
      washA = lerpColor(COLORS.forest, COLORS.vermilion, t);
      washB = lerpColor(COLORS.ochre, COLORS.indigo, t);
    }

    const r = Math.min(w, h) * 0.56;
    const driftY = Math.sin(p * Math.PI * 1.5) * h * 0.1;

    softWash(w * 0.08, h * 0.18 + driftY, r, washA, 0.078);
    softWash(w * 0.92, h * 0.78 - driftY, r * 1.05, washB, 0.072);
    softWash(w * 0.86, h * 0.14 + driftY * 0.6, r * 0.68, COLORS.ochre, 0.048);
  }

  // --- Viewport & Scroll Damping State ---
  let width = 0;
  let height = 0;
  let dpr = 1;
  let targetP = 0;
  let currentP = 0;
  let rafId = null;

  function computeScrollProgress() {
    const doc = document.documentElement;
    const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    return clamp(window.scrollY / maxScroll, 0, 1);
  }

  function resize(force) {
    const nextW = window.innerWidth;
    const nextH = window.innerHeight;
    // Ignore minor height jitter caused by mobile browser address-bar show/hide on scroll
    if (!force && width > 0 && Math.abs(nextW - width) <= 2 && Math.abs(nextH - height) < 150) {
      return;
    }
    width = nextW;
    height = nextH;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    targetP = computeScrollProgress();
    if (prefersReducedMotion) currentP = targetP;
    render(currentP);
  }

  function render(p) {
    ctx.clearRect(0, 0, width, height);

    const isCompact = width < 860;
    const motifScaleMult = isCompact ? 0.68 : width > 1440 ? 1.08 : 0.96;
    const opacityMult = isCompact ? 0.55 : 1.0;

    // 1. Mellow shifting watercolor washes
    drawAtmosphereWashes(width, height, p);

    // 2. Faint dotted story ribbons along left/right margins
    drawStoryRibbon(width, height, p, isCompact);

    // 3. Hand-drawn children's motifs gliding & sketching in their scroll windows
    for (let i = 0; i < MOTIFS.length; i++) {
      const m = MOTIFS[i];
      if (p < m.pStart || p > m.pEnd) continue;

      const localT = clamp((p - m.pStart) / (m.pEnd - m.pStart), 0, 1);
      // Smooth bell envelope so motifs fade in softly and exit softly
      const fadeIn = smoothstep(0, 0.24, localT);
      const fadeOut = 1 - smoothstep(0.76, 1, localT);
      const visibility = fadeIn * fadeOut;
      if (visibility <= 0.01) continue;

      const alpha = 0.27 * visibility * opacityMult;
      const reveal = smoothstep(0, 0.45, localT);

      // Gently drift upward as user scrolls down + subtle sway
      const yOffset = (0.5 - localT) * m.drift;
      const swayX = Math.sin(localT * Math.PI * 2 + i) * 7;
      const x = m.xFrac * width + swayX;
      const y = m.yBase * height + yOffset;
      const s = m.scale * motifScaleMult * (0.94 + 0.06 * reveal);
      const rot = m.rot + Math.sin(localT * Math.PI + i) * 0.05;

      switch (m.type) {
        case "book":
          drawOpenBook(x, y, s, rot, alpha, reveal);
          break;
        case "sprout":
          drawSprout(x, y, s, rot, alpha, reveal);
          break;
        case "butterfly":
          drawButterfly(x, y, s, rot, alpha, reveal, m.tint || COLORS.ochre);
          break;
        case "flower":
          drawWildflower(x, y, s, rot, alpha, reveal, m.tint || COLORS.plum);
          break;
        case "bee":
          drawBee(x, y, s, rot, alpha, reveal);
          break;
        case "hills":
          drawScrollHills(x, y, s, rot, alpha, reveal);
          break;
        case "boat":
          drawPaperBoat(x, y, s, rot, alpha, reveal);
          break;
        case "sky":
          drawSkyBirds(x, y, s, rot, alpha);
          break;
      }
    }
  }

  function tick() {
    const diff = targetP - currentP;
    if (Math.abs(diff) < 0.00025) {
      currentP = targetP;
      render(currentP);
      rafId = null;
      return;
    }
    currentP += diff * 0.14;
    render(currentP);
    rafId = window.requestAnimationFrame(tick);
  }

  function onScroll() {
    targetP = computeScrollProgress();
    if (prefersReducedMotion) {
      currentP = targetP;
      render(currentP);
      return;
    }
    if (!rafId) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  // Initial setup
  targetP = computeScrollProgress();
  currentP = targetP;
  resize(true);

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", () => resize(false), { passive: true });
  window.addEventListener("orientationchange", () => setTimeout(() => resize(true), 120), {
    passive: true,
  });
})();
