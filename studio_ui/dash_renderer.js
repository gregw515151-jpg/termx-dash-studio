/**
 * TermX Dash Studio — Commercial-Grade Automotive Gauge & Artwork Renderer
 * =========================================================================
 * Features:
 *  - 9 Procedural Artwork Backgrounds (3K Carbon Weave, Brushed Billet, 70s Walnut Woodgrain,
 *    Crimson Halo, Gunmetal Hex, Cobalt Titanium, 80s Synthwave Grid, Motorsport Mesh, OLED Black)
 *    + Custom Uploaded Background Artwork with dimmer
 *  - 4 Card Housing Styles (Motorsport Bevel, Classic Chrome Bezel, Smoked Glass Glow, Stealth Matte)
 *  - Photorealistic Classic Analog Dial (3D chrome bezel, scale numbers, redline wedge, glowing needle, hub cap)
 *  - Curved Swept Hockey-Stick RPM Tachometer (Holley Pro Dash / F1 style)
 *  - 180° Half-Moon Arch Gauge
 *  - Pro Neon 270° Arc Gauge, Fuel E-F Segmented Bar, Dual Target Delta Bar, Shift Light Lens Bar,
 *    Live Waveform Chart, Drag Timer, Custom Video Player, and Fullscreen Boot Preview
 *  - 8-handle Figma-style mouse resizing with live WxH pixel badge
 */
class DashCanvasRenderer {
  constructor(canvas, channelsById) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.channelsById = channelsById;
    this.mediaElements = new Map();
    this.bgCacheKey = "";
    this.bgOffscreen = null;
    this.staticBgs = {};
    this._loadStaticBg("usa_bald_eagle_claw", "/static/board_photos/bg_eagle_claw.jpg");
    this._loadStaticBg("vice_beach_day", "/static/board_photos/bg_vice_beach.jpg");
  }

  _loadStaticBg(key, url) {
    const img = new Image();
    img.onload = () => {
      this.staticBgs[key] = img;
      this.bgCacheKey = ""; // Force clean redraw once art finishes loading
    };
    img.src = url;
  }

  fmtValue(chId, val) {
    if (chId === "gear") {
      const g = Math.round(val);
      return g <= 0 ? "N" : String(g);
    }
    const meta = this.channelsById[chId];
    const dec = meta ? meta.decimals : 1;
    return Number(val || 0).toFixed(dec);
  }

  roundRect(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  static getResizeHandles(w) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    return [
      { id: "nw", x: w.x,       y: w.y,       cursor: "nwse-resize" },
      { id: "n",  x: cx,        y: w.y,       cursor: "ns-resize" },
      { id: "ne", x: w.x + w.w, y: w.y,       cursor: "nesw-resize" },
      { id: "e",  x: w.x + w.w, y: cy,        cursor: "ew-resize" },
      { id: "se", x: w.x + w.w, y: w.y + w.h, cursor: "nwse-resize" },
      { id: "s",  x: cx,        y: w.y + w.h, cursor: "ns-resize" },
      { id: "sw", x: w.x,       y: w.y + w.h, cursor: "nesw-resize" },
      { id: "w",  x: w.x,       y: cy,        cursor: "ew-resize" },
    ];
  }

  getOrLoadMedia(mediaObj) {
    if (!mediaObj || !mediaObj.url) return null;
    if (this.mediaElements.has(mediaObj.url)) return this.mediaElements.get(mediaObj.url);
    if (mediaObj.kind === "video") {
      const vid = document.createElement("video");
      vid.src = mediaObj.url;
      vid.muted = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.autoplay = true;
      vid.play().catch(() => {});
      const rec = { el: vid, kind: "video" };
      this.mediaElements.set(mediaObj.url, rec);
      return rec;
    } else {
      const img = new Image();
      img.src = mediaObj.url;
      const rec = { el: img, kind: "image" };
      this.mediaElements.set(mediaObj.url, rec);
      return rec;
    }
  }

  drawCoverMedia(ctx, mediaRec, x, y, w, h) {
    if (!mediaRec || !mediaRec.el) return false;
    const el = mediaRec.el;
    const sw = mediaRec.kind === "video" ? el.videoWidth : el.naturalWidth;
    const sh = mediaRec.kind === "video" ? el.videoHeight : el.naturalHeight;
    if (!sw || !sh) return false;
    const scale = Math.max(w / sw, h / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    ctx.drawImage(el, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    return true;
  }

  /* ==================== PROCEDURAL AUTOMOTIVE ARTWORK BACKGROUNDS ==================== */
  _ensureBackgroundCache(W, H, settings) {
    const bgStyle = settings.bg_style || "carbon_weave";
    const key = `${W}x${H}_${bgStyle}_${settings.theme_bg}_${settings.theme_accent}`;
    if (this.bgCacheKey === key && this.bgOffscreen) return this.bgOffscreen;

    const off = document.createElement("canvas");
    off.width = W;
    off.height = H;
    const c = off.getContext("2d");

    c.fillStyle = settings.theme_bg || "#07090D";
    c.fillRect(0, 0, W, H);

    if (bgStyle === "carbon_weave") {
      // Realistic 3K diagonal twill carbon fiber weave
      const patC = document.createElement("canvas");
      patC.width = 16; patC.height = 16;
      const p = patC.getContext("2d");
      p.fillStyle = "#0A0D12";
      p.fillRect(0, 0, 16, 16);
      for (let i = 0; i < 4; i++) {
        const x = (i * 4) % 16;
        const y = (i * 4) % 16;
        const g1 = p.createLinearGradient(x, y, x + 8, y + 4);
        g1.addColorStop(0, "#1E2532");
        g1.addColorStop(0.5, "#11161F");
        g1.addColorStop(1, "#080A0F");
        p.fillStyle = g1;
        p.fillRect(x, y, 8, 4);
        p.fillRect((x + 8) % 16, (y + 8) % 16, 8, 4);
      }
      c.fillStyle = c.createPattern(patC, "repeat");
      c.fillRect(0, 0, W, H);

      // Subtle top spotlight + red ambient under-rim
      const spot = c.createRadialGradient(W * 0.5, -H * 0.1, 20, W * 0.5, H * 0.35, W * 0.72);
      spot.addColorStop(0, "rgba(255,255,255,0.08)");
      spot.addColorStop(1, "rgba(0,0,0,0.45)");
      c.fillStyle = spot;
      c.fillRect(0, 0, W, H);
    } else if (bgStyle === "brushed_billet") {
      // Machined horizontal brushed billet aluminum
      const metal = c.createLinearGradient(0, 0, W, H);
      metal.addColorStop(0, "#1D2430");
      metal.addColorStop(0.32, "#2E3848");
      metal.addColorStop(0.55, "#171D27");
      metal.addColorStop(0.82, "#27303F");
      metal.addColorStop(1, "#11161E");
      c.fillStyle = metal;
      c.fillRect(0, 0, W, H);

      // Fine brushed metallic hairlines
      for (let y = 0; y < H; y += 2) {
        const a = ((Math.sin(y * 12.7) * 43758.5) % 1) * 0.045;
        c.fillStyle = y % 4 === 0 ? `rgba(255,255,255,${Math.abs(a)})` : `rgba(0,0,0,${Math.abs(a) * 1.4})`;
        c.fillRect(0, y, W, 1);
      }
      // Recessed machined perimeter groove
      c.strokeStyle = "rgba(255,255,255,0.16)";
      c.lineWidth = 2;
      c.strokeRect(5, 5, W - 10, H - 44);
    } else if (bgStyle === "walnut_wood") {
      // Classic 1970s American Wagon Burled Walnut Woodgrain + Chrome Molding
      const base = c.createLinearGradient(0, 0, 0, H);
      base.addColorStop(0, "#3D2111");
      base.addColorStop(0.45, "#2A150A");
      base.addColorStop(0.75, "#361B0D");
      base.addColorStop(1, "#1D0E06");
      c.fillStyle = base;
      c.fillRect(0, 0, W, H);

      // Flowing organic woodgrain fibers
      for (let i = 0; i < 95; i++) {
        const y0 = (i / 95) * H;
        c.beginPath();
        c.moveTo(0, y0);
        for (let x = 0; x <= W; x += 28) {
          const wave = Math.sin(x * 0.008 + i * 0.45) * 11 + Math.cos(x * 0.022 - i * 0.25) * 4;
          c.lineTo(x, y0 + wave);
        }
        c.strokeStyle = i % 3 === 0 ? "rgba(18, 7, 2, 0.42)" : "rgba(185, 118, 52, 0.14)";
        c.lineWidth = i % 5 === 0 ? 3.2 : 1.4;
        c.stroke();
      }
      // Glossy satin varnish sheen
      const sheen = c.createLinearGradient(0, 0, W * 0.7, H);
      sheen.addColorStop(0, "rgba(255,235,200,0.09)");
      sheen.addColorStop(0.5, "rgba(0,0,0,0.05)");
      sheen.addColorStop(1, "rgba(0,0,0,0.45)");
      c.fillStyle = sheen;
      c.fillRect(0, 0, W, H);

      // Polished chrome dash trim molding
      const chrome = c.createLinearGradient(0, 0, W, H);
      chrome.addColorStop(0, "#E5E7EB");
      chrome.addColorStop(0.35, "#71717A");
      chrome.addColorStop(0.65, "#F4F4F5");
      chrome.addColorStop(1, "#52525B");
      c.strokeStyle = chrome;
      c.lineWidth = 4;
      c.strokeRect(4, 4, W - 8, H - 42);
    } else if (bgStyle === "crimson_halo") {
      c.fillStyle = "#05060A";
      c.fillRect(0, 0, W, H);
      const halo = c.createRadialGradient(W * 0.5, H * 0.12, 20, W * 0.5, H * 0.35, W * 0.65);
      halo.addColorStop(0, "rgba(239, 68, 68, 0.32)");
      halo.addColorStop(0.45, "rgba(127, 29, 29, 0.12)");
      halo.addColorStop(1, "rgba(5, 6, 10, 0)");
      c.fillStyle = halo;
      c.fillRect(0, 0, W, H);
      // Glowing racing arc horizon
      c.strokeStyle = "rgba(239, 68, 68, 0.32)";
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(W / 2, H * 0.92, W * 0.56, H * 0.45, 0, Math.PI, Math.PI * 2);
      c.stroke();
    } else if (bgStyle === "cobalt_titanium") {
      const g = c.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#071428");
      g.addColorStop(0.5, "#0B1E3D");
      g.addColorStop(1, "#040A14");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 3) {
        c.fillStyle = "rgba(56, 189, 248, 0.03)";
        c.fillRect(0, y, W, 1);
      }
      const glow = c.createRadialGradient(W / 2, H * 0.25, 10, W / 2, H * 0.35, W * 0.6);
      glow.addColorStop(0, "rgba(56, 189, 248, 0.24)");
      glow.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = glow;
      c.fillRect(0, 0, W, H);
    } else if (bgStyle === "synthwave_grid") {
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#0A0418");
      g.addColorStop(0.55, "#190833");
      g.addColorStop(1, "#070312");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      // Perspective neon horizon grid
      const horY = H * 0.52;
      c.strokeStyle = "rgba(232, 121, 249, 0.22)";
      c.lineWidth = 1;
      for (let i = -10; i <= 10; i++) {
        c.beginPath();
        c.moveTo(W / 2 + i * 26, horY);
        c.lineTo(W / 2 + i * 110, H);
        c.stroke();
      }
      for (let r = 0; r < 10; r++) {
        const yy = horY + Math.pow(r / 9, 1.8) * (H - horY);
        c.beginPath();
        c.moveTo(0, yy);
        c.lineTo(W, yy);
        c.stroke();
      }
      const sun = c.createRadialGradient(W / 2, horY, 10, W / 2, horY, W * 0.4);
      sun.addColorStop(0, "rgba(34, 211, 238, 0.22)");
      sun.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = sun;
      c.fillRect(0, 0, W, H);
    } else if (bgStyle === "gunmetal_hex" || bgStyle === "hex_mesh") {
      const baseCol = bgStyle === "hex_mesh" ? "#070D09" : "#101216";
      const lineCol = bgStyle === "hex_mesh" ? "rgba(132, 204, 22, 0.13)" : "rgba(251, 146, 60, 0.12)";
      c.fillStyle = baseCol;
      c.fillRect(0, 0, W, H);
      const r = 16;
      const dx = r * 1.5;
      const dy = r * Math.sqrt(3);
      c.strokeStyle = lineCol;
      c.lineWidth = 1;
      for (let col = -1; col < W / dx + 2; col++) {
        for (let row = -1; row < H / dy + 2; row++) {
          const cx = col * dx;
          const cy = row * dy + (col % 2 ? dy / 2 : 0);
          c.beginPath();
          for (let s = 0; s < 6; s++) {
            const a = (Math.PI / 3) * s;
            const px = cx + r * Math.cos(a);
            const py = cy + r * Math.sin(a);
            if (s === 0) c.moveTo(px, py);
            else c.lineTo(px, py);
          }
          c.closePath();
          c.stroke();
        }
      }
      const vig = c.createRadialGradient(W / 2, H / 2, W * 0.15, W / 2, H / 2, W * 0.65);
      vig.addColorStop(0, "rgba(0,0,0,0)");
      vig.addColorStop(1, "rgba(0,0,0,0.68)");
      c.fillStyle = vig;
      c.fillRect(0, 0, W, H);
    } else if (bgStyle === "engine_turned_machined") {
      // Bugatti / Pagani / Trans Am "Perlage" Engine-Turned Jewelled Aluminum
      const base = c.createLinearGradient(0, 0, W, H);
      base.addColorStop(0, "#1A202B");
      base.addColorStop(0.5, "#252D3A");
      base.addColorStop(1, "#121720");
      c.fillStyle = base;
      c.fillRect(0, 0, W, H);

      const swirlR = 17;
      const stepX = 24;
      const stepY = 18;
      for (let row = -1; row <= Math.ceil(H / stepY) + 1; row++) {
        for (let col = -1; col <= Math.ceil(W / stepX) + 1; col++) {
          const sx = col * stepX + (row % 2 === 0 ? 0 : stepX * 0.5);
          const sy = row * stepY;
          const sg = c.createRadialGradient(sx - 4, sy - 4, 1, sx, sy, swirlR);
          sg.addColorStop(0, "rgba(255,255,255,0.20)");
          sg.addColorStop(0.32, "rgba(148,163,184,0.06)");
          sg.addColorStop(0.62, "rgba(226,232,240,0.16)");
          sg.addColorStop(0.85, "rgba(15,23,42,0.22)");
          sg.addColorStop(1, "rgba(255,255,255,0.08)");
          c.fillStyle = sg;
          c.beginPath();
          c.arc(sx, sy, swirlR, 0, Math.PI * 2);
          c.fill();
          c.strokeStyle = "rgba(255,255,255,0.09)";
          c.lineWidth = 0.7;
          c.beginPath();
          c.arc(sx, sy, swirlR * 0.68, 0, Math.PI * 2);
          c.stroke();
        }
      }
      // Overhead metallic sheen & recessed machined edge
      const sheen = c.createLinearGradient(0, 0, W, H * 0.8);
      sheen.addColorStop(0, "rgba(255,255,255,0.10)");
      sheen.addColorStop(0.45, "rgba(0,0,0,0.18)");
      sheen.addColorStop(1, "rgba(0,0,0,0.52)");
      c.fillStyle = sheen;
      c.fillRect(0, 0, W, H);
      c.strokeStyle = "rgba(226,232,240,0.22)";
      c.lineWidth = 2;
      c.strokeRect(5, 5, W - 10, H - 44);
    } else if (bgStyle === "alcantara_red_stitch") {
      // Porsche GT3 / Ferrari Matte Charcoal Alcantara Suede + Crimson Double-Stitching
      const patC = document.createElement("canvas");
      patC.width = 48; patC.height = 48;
      const p = patC.getContext("2d");
      p.fillStyle = "#121317";
      p.fillRect(0, 0, 48, 48);
      for (let i = 0; i < 420; i++) {
        const rx = ((i * 73) % 48);
        const ry = ((i * 37 + Math.floor(i / 48) * 11) % 48);
        const light = i % 3 === 0;
        p.fillStyle = light ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.24)";
        p.fillRect(rx, ry, 2, 1);
      }
      c.fillStyle = c.createPattern(patC, "repeat");
      c.fillRect(0, 0, W, H);

      const spot = c.createRadialGradient(W * 0.5, H * 0.35, 30, W * 0.5, H * 0.45, W * 0.68);
      spot.addColorStop(0, "rgba(255,255,255,0.06)");
      spot.addColorStop(1, "rgba(0,0,0,0.52)");
      c.fillStyle = spot;
      c.fillRect(0, 0, W, H);

      // Authentic crimson twin-needle French dash seam stitching top & bottom
      const drawStitchRow = (yy) => {
        c.strokeStyle = "rgba(0,0,0,0.65)";
        c.lineWidth = 2;
        c.beginPath(); c.moveTo(0, yy); c.lineTo(W, yy); c.stroke();
        c.strokeStyle = "#DC2626";
        c.lineWidth = 1.6;
        c.setLineDash([7, 5]);
        c.beginPath(); c.moveTo(6, yy - 3.5); c.lineTo(W - 6, yy - 3.5); c.stroke();
        c.beginPath(); c.moveTo(10, yy + 3.5); c.lineTo(W - 6, yy + 3.5); c.stroke();
        c.setLineDash([]);
      };
      drawStitchRow(12);
      drawStitchRow(H - 44);
    } else if (bgStyle === "quilted_diamond_leather") {
      // Bentley / Pagani Padded Diamond-Quilted Luxury Leather + Gold Stitching
      const tile = document.createElement("canvas");
      const tw = 64, th = 56;
      tile.width = tw; tile.height = th;
      const p = tile.getContext("2d");
      p.fillStyle = "#17110E";
      p.fillRect(0, 0, tw, th);

      // Soft puffed radial cushion highlight in each diamond cell
      const drawPuff = (cx, cy) => {
        const g = p.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, 26);
        g.addColorStop(0, "rgba(180, 130, 88, 0.17)");
        g.addColorStop(0.55, "rgba(65, 42, 28, 0.08)");
        g.addColorStop(1, "rgba(0, 0, 0, 0.35)");
        p.fillStyle = g;
        p.beginPath();
        p.moveTo(cx, cy - th / 2);
        p.lineTo(cx + tw / 2, cy);
        p.lineTo(cx, cy + th / 2);
        p.lineTo(cx - tw / 2, cy);
        p.closePath();
        p.fill();
      };
      drawPuff(tw / 2, th / 2);
      drawPuff(0, 0);
      drawPuff(tw, 0);
      drawPuff(0, th);
      drawPuff(tw, th);

      // Deep leather seam creases
      p.strokeStyle = "rgba(0, 0, 0, 0.72)";
      p.lineWidth = 2.4;
      p.beginPath();
      p.moveTo(0, th / 2); p.lineTo(tw / 2, 0); p.lineTo(tw, th / 2);
      p.lineTo(tw / 2, th); p.closePath();
      p.stroke();

      // Champagne gold stitch dashes along seams
      p.strokeStyle = "rgba(229, 193, 123, 0.34)";
      p.lineWidth = 1.0;
      p.setLineDash([4, 4]);
      p.beginPath();
      p.moveTo(0, th / 2); p.lineTo(tw / 2, 0); p.lineTo(tw, th / 2);
      p.lineTo(tw / 2, th); p.closePath();
      p.stroke();
      p.setLineDash([]);

      // Tufted intersection dimples
      for (const [bx, by] of [[0, th / 2], [tw, th / 2], [tw / 2, 0], [tw / 2, th]]) {
        p.fillStyle = "#080504";
        p.beginPath(); p.arc(bx, by, 2.8, 0, Math.PI * 2); p.fill();
        p.fillStyle = "rgba(245, 208, 138, 0.45)";
        p.beginPath(); p.arc(bx - 0.8, by - 0.8, 1.1, 0, Math.PI * 2); p.fill();
      }

      c.fillStyle = c.createPattern(tile, "repeat");
      c.fillRect(0, 0, W, H);
      const vig = c.createRadialGradient(W * 0.5, H * 0.45, W * 0.14, W * 0.5, H * 0.5, W * 0.68);
      vig.addColorStop(0, "rgba(255,235,200,0.05)");
      vig.addColorStop(1, "rgba(0,0,0,0.58)");
      c.fillStyle = vig;
      c.fillRect(0, 0, W, H);
    } else if (bgStyle === "forged_gold_carbon") {
      // Lamborghini Marbled Forged Composite Carbon + 24K Gold-Leaf Flakes
      c.fillStyle = "#0A0908";
      c.fillRect(0, 0, W, H);
      let seed = 1337;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
      // Layered angular forged carbon chips
      for (let i = 0; i < 420; i++) {
        const px = rnd() * W;
        const py = rnd() * H;
        const sz = 14 + rnd() * 34;
        const ang = rnd() * Math.PI * 2;
        const shade = Math.floor(14 + rnd() * 30);
        c.save();
        c.translate(px, py);
        c.rotate(ang);
        c.fillStyle = `rgb(${shade},${shade},${shade + 2})`;
        c.beginPath();
        c.moveTo(-sz * 0.5, -sz * 0.22);
        c.lineTo(sz * 0.45, -sz * 0.32);
        c.lineTo(sz * 0.52, sz * 0.25);
        c.lineTo(-sz * 0.35, sz * 0.34);
        c.closePath();
        c.fill();
        c.restore();
      }
      // Subtle gleaming 24K gold-leaf shards embedded in resin
      for (let i = 0; i < 95; i++) {
        const px = rnd() * W;
        const py = rnd() * H;
        const sz = 4 + rnd() * 11;
        const ang = rnd() * Math.PI * 2;
        c.save();
        c.translate(px, py);
        c.rotate(ang);
        const gg = c.createLinearGradient(-sz, 0, sz, 0);
        gg.addColorStop(0, "rgba(217, 119, 6, 0.25)");
        gg.addColorStop(0.5, "rgba(253, 224, 71, 0.62)");
        gg.addColorStop(1, "rgba(161, 98, 7, 0.22)");
        c.fillStyle = gg;
        c.beginPath();
        c.moveTo(-sz * 0.5, -sz * 0.2);
        c.lineTo(sz * 0.5, -sz * 0.15);
        c.lineTo(sz * 0.35, sz * 0.28);
        c.lineTo(-sz * 0.4, sz * 0.18);
        c.closePath();
        c.fill();
        c.restore();
      }
      const vig = c.createRadialGradient(W * 0.5, H * 0.32, 30, W * 0.5, H * 0.48, W * 0.68);
      vig.addColorStop(0, "rgba(250, 204, 21, 0.08)");
      vig.addColorStop(1, "rgba(0,0,0,0.62)");
      c.fillStyle = vig;
      c.fillRect(0, 0, W, H);
    } else if (bgStyle === "ferrari_rosso_carbon" || bgStyle === "pagani_blue_carbon") {
      // Exposed Tinted 3K Twill Carbon Fiber (Rosso Corsa Red or Pagani Sapphire Blue)
      const isRed = bgStyle === "ferrari_rosso_carbon";
      const patC = document.createElement("canvas");
      patC.width = 16; patC.height = 16;
      const p = patC.getContext("2d");
      p.fillStyle = isRed ? "#140406" : "#040A16";
      p.fillRect(0, 0, 16, 16);
      for (let i = 0; i < 4; i++) {
        const x = (i * 4) % 16;
        const y = (i * 4) % 16;
        const g1 = p.createLinearGradient(x, y, x + 8, y + 4);
        if (isRed) {
          g1.addColorStop(0, "#5C1118");
          g1.addColorStop(0.5, "#2C080C");
          g1.addColorStop(1, "#120305");
        } else {
          g1.addColorStop(0, "#153A75");
          g1.addColorStop(0.5, "#0B1E42");
          g1.addColorStop(1, "#040A18");
        }
        p.fillStyle = g1;
        p.fillRect(x, y, 8, 4);
        p.fillRect((x + 8) % 16, (y + 8) % 16, 8, 4);
      }
      c.fillStyle = c.createPattern(patC, "repeat");
      c.fillRect(0, 0, W, H);
      const spot = c.createRadialGradient(W * 0.5, H * 0.2, 20, W * 0.5, H * 0.42, W * 0.7);
      spot.addColorStop(0, isRed ? "rgba(239, 68, 68, 0.22)" : "rgba(56, 189, 248, 0.20)");
      spot.addColorStop(1, "rgba(0,0,0,0.58)");
      c.fillStyle = spot;
      c.fillRect(0, 0, W, H);
    } else if (bgStyle === "porsche_racing_green") {
      // Aston Martin / Porsche British Racing Green Metallic Lacquer + Gold Pinstripes
      const bg = c.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, "#052013");
      bg.addColorStop(0.45, "#0B3620");
      bg.addColorStop(0.8, "#062315");
      bg.addColorStop(1, "#021009");
      c.fillStyle = bg;
      c.fillRect(0, 0, W, H);
      // Subtle metallic lacquer flake
      for (let i = 0; i < 600; i++) {
        const fx = (i * 197) % W;
        const fy = (i * 113) % H;
        c.fillStyle = i % 4 === 0 ? "rgba(245, 208, 138, 0.08)" : "rgba(134, 239, 172, 0.06)";
        c.fillRect(fx, fy, 1.5, 1.5);
      }
      // Classic racing gold pinstripe frame
      c.strokeStyle = "rgba(245, 208, 138, 0.45)";
      c.lineWidth = 1.5;
      c.strokeRect(7, 7, W - 14, H - 48);
      c.strokeStyle = "rgba(245, 208, 138, 0.16)";
      c.lineWidth = 1;
      c.strokeRect(11, 11, W - 22, H - 56);
    } else if (bgStyle === "champagne_rose_gold") {
      // McLaren / Rolls-Royce Satin Champagne & Smoked Bronze Metallic
      const bg = c.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, "#1D1713");
      bg.addColorStop(0.35, "#332820");
      bg.addColorStop(0.62, "#19130F");
      bg.addColorStop(1, "#0E0B09");
      c.fillStyle = bg;
      c.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 2) {
        const a = Math.abs((Math.sin(y * 9.3) * 43758.5) % 1) * 0.04;
        c.fillStyle = y % 4 === 0 ? `rgba(245, 208, 138, ${a})` : `rgba(0,0,0,${a * 1.4})`;
        c.fillRect(0, y, W, 1);
      }
      const glow = c.createRadialGradient(W * 0.5, H * 0.25, 20, W * 0.5, H * 0.4, W * 0.65);
      glow.addColorStop(0, "rgba(245, 208, 138, 0.14)");
      glow.addColorStop(1, "rgba(0,0,0,0.45)");
      c.fillStyle = glow;
      c.fillRect(0, 0, W, H);
    } else if (bgStyle === "m_stripe_obsidian") {
      // Deep Obsidian Carbon + Crisp Diagonal Motorsport Tri-Color Stripes
      c.fillStyle = "#06080E";
      c.fillRect(0, 0, W, H);
      // Fine subtle diagonal carbon lines
      c.strokeStyle = "rgba(255,255,255,0.025)";
      c.lineWidth = 1;
      for (let x = -H; x < W + H; x += 10) {
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x + H, H); c.stroke();
      }
      // Iconic diagonal 3-color motorsport stripes in upper-right & lower-left accent
      const drawTriSlash = (xStart, width, alpha) => {
        const cols = [
          `rgba(56, 189, 248, ${alpha})`,
          `rgba(29, 78, 216, ${alpha})`,
          `rgba(239, 68, 68, ${alpha})`,
        ];
        cols.forEach((col, idx) => {
          const sx = xStart + idx * (width + 3);
          c.fillStyle = col;
          c.beginPath();
          c.moveTo(sx, 0);
          c.lineTo(sx + width, 0);
          c.lineTo(sx + width - H * 0.42, H);
          c.lineTo(sx - H * 0.42, H);
          c.closePath();
          c.fill();
        });
      };
      drawTriSlash(W - 140, 22, 0.26);
      const vig = c.createRadialGradient(W * 0.5, H * 0.5, W * 0.18, W * 0.5, H * 0.5, W * 0.72);
      vig.addColorStop(0, "rgba(0,0,0,0)");
      vig.addColorStop(1, "rgba(0,0,0,0.62)");
      c.fillStyle = vig;
      c.fillRect(0, 0, W, H);
    } else if (bgStyle === "checkered_paddock") {
      // Dark Anodized Checkered Flag Fade
      c.fillStyle = "#080A0F";
      c.fillRect(0, 0, W, H);
      const sq = 26;
      for (let row = 0; row < Math.ceil(H / sq); row++) {
        for (let col = 0; col < Math.ceil(W / sq); col++) {
          if ((row + col) % 2 === 0) {
            c.fillStyle = "rgba(226, 232, 240, 0.065)";
            c.fillRect(col * sq, row * sq, sq, sq);
          }
        }
      }
      const vig = c.createRadialGradient(W * 0.5, H * 0.45, W * 0.08, W * 0.5, H * 0.5, W * 0.65);
      vig.addColorStop(0, "rgba(8,10,15,0.68)");
      vig.addColorStop(0.65, "rgba(8,10,15,0.22)");
      vig.addColorStop(1, "rgba(4,6,10,0.86)");
      c.fillStyle = vig;
      c.fillRect(0, 0, W, H);
    } else if (bgStyle === "rd_ice_horizon" || bgStyle === "rd_cyber_teal_mist") {
      // RealDash Electric Ice-Blue / Aqua-Cyan OLED Virtual Cockpit Horizon Bloom
      const isCyan = bgStyle === "rd_cyber_teal_mist";
      c.fillStyle = "#010306";
      c.fillRect(0, 0, W, H);

      // Luminous floating center nebula bloom bridging the two glass dials
      const bloom = c.createRadialGradient(W * 0.5, H * 0.46, 12, W * 0.5, H * 0.46, W * 0.44);
      if (isCyan) {
        bloom.addColorStop(0, "rgba(34, 211, 238, 0.36)");
        bloom.addColorStop(0.35, "rgba(6, 182, 212, 0.16)");
        bloom.addColorStop(0.7, "rgba(8, 51, 68, 0.06)");
        bloom.addColorStop(1, "rgba(1, 3, 6, 0)");
      } else {
        bloom.addColorStop(0, "rgba(56, 189, 248, 0.42)");
        bloom.addColorStop(0.34, "rgba(2, 132, 199, 0.20)");
        bloom.addColorStop(0.68, "rgba(12, 74, 110, 0.07)");
        bloom.addColorStop(1, "rgba(1, 3, 6, 0)");
      }
      c.fillStyle = bloom;
      c.fillRect(0, 0, W, H);

      // Subtle micro dot-grid shimmer inside the center light bloom
      for (let gx = Math.round(W * 0.24); gx < W * 0.76; gx += 12) {
        for (let gy = Math.round(H * 0.18); gy < H * 0.78; gy += 12) {
          const d = Math.hypot((gx - W * 0.5) / (W * 0.28), (gy - H * 0.46) / (H * 0.34));
          if (d < 1.0) {
            c.fillStyle = `rgba(186, 230, 253, ${(1 - d) * 0.12})`;
            c.fillRect(gx, gy, 1.4, 1.4);
          }
        }
      }

      // Razor-thin luminous horizontal laser beam across the center horizon
      const beamY = H * 0.44;
      const beamG = c.createLinearGradient(W * 0.12, beamY, W * 0.88, beamY);
      beamG.addColorStop(0, "rgba(56, 189, 248, 0)");
      beamG.addColorStop(0.35, isCyan ? "rgba(34, 211, 238, 0.45)" : "rgba(56, 189, 248, 0.48)");
      beamG.addColorStop(0.5, "rgba(224, 242, 254, 0.85)");
      beamG.addColorStop(0.65, isCyan ? "rgba(34, 211, 238, 0.45)" : "rgba(56, 189, 248, 0.48)");
      beamG.addColorStop(1, "rgba(56, 189, 248, 0)");
      c.strokeStyle = beamG;
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(W * 0.12, beamY);
      c.lineTo(W * 0.88, beamY);
      c.stroke();

      // Subtle curved cockpit bottom hairline
      const footG = c.createLinearGradient(W * 0.18, 0, W * 0.82, 0);
      footG.addColorStop(0, "rgba(56,189,248,0)");
      footG.addColorStop(0.5, "rgba(125,211,252,0.28)");
      footG.addColorStop(1, "rgba(56,189,248,0)");
      c.strokeStyle = footG;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(W * 0.18, H - 116);
      c.lineTo(W * 0.82, H - 116);
      c.stroke();
    } else if (bgStyle === "rd_crimson_eclipse") {
      // RealDash Crimson Velvet Eclipse OLED + Sculpted Chrome Brow Arcs
      c.fillStyle = "#020203";
      c.fillRect(0, 0, W, H);
      const glow = c.createRadialGradient(W * 0.5, H * 0.46, 20, W * 0.5, H * 0.46, W * 0.52);
      glow.addColorStop(0, "rgba(220, 38, 38, 0.30)");
      glow.addColorStop(0.45, "rgba(127, 29, 29, 0.12)");
      glow.addColorStop(1, "rgba(2, 2, 3, 0)");
      c.fillStyle = glow;
      c.fillRect(0, 0, W, H);

      // Sculpted thin metallic top & bottom cluster canopy arcs
      const arcG = c.createLinearGradient(W * 0.08, 0, W * 0.92, 0);
      arcG.addColorStop(0, "rgba(226,232,240,0)");
      arcG.addColorStop(0.25, "rgba(226,232,240,0.38)");
      arcG.addColorStop(0.5, "rgba(239,68,68,0.55)");
      arcG.addColorStop(0.75, "rgba(226,232,240,0.38)");
      arcG.addColorStop(1, "rgba(226,232,240,0)");
      c.strokeStyle = arcG;
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(W * 0.06, 44);
      c.quadraticCurveTo(W * 0.5, 4, W * 0.94, 44);
      c.stroke();

      c.beginPath();
      c.moveTo(W * 0.08, H - 56);
      c.quadraticCurveTo(W * 0.5, H - 22, W * 0.92, H - 56);
      c.stroke();
    } else if (bgStyle === "rd_champagne_aura") {
      // RealDash Minimalist Champagne Gold Halo on Pure OLED Black
      c.fillStyle = "#010102";
      c.fillRect(0, 0, W, H);
      const aura = c.createRadialGradient(W * 0.5, H * 0.47, 15, W * 0.5, H * 0.47, W * 0.42);
      aura.addColorStop(0, "rgba(245, 158, 11, 0.22)");
      aura.addColorStop(0.45, "rgba(180, 83, 9, 0.09)");
      aura.addColorStop(1, "rgba(1, 1, 2, 0)");
      c.fillStyle = aura;
      c.fillRect(0, 0, W, H);

      // Ultra-refined thin gold vertical separator hairlines framing the center halo
      const drawVLine = (lx) => {
        const lg = c.createLinearGradient(lx, 56, lx, H - 72);
        lg.addColorStop(0, "rgba(245,158,11,0)");
        lg.addColorStop(0.5, "rgba(245,158,11,0.28)");
        lg.addColorStop(1, "rgba(245,158,11,0)");
        c.strokeStyle = lg;
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(lx, 56);
        c.lineTo(lx, H - 72);
        c.stroke();
      };
      drawVLine(204);
      drawVLine(W - 204);
    } else if (bgStyle === "usa_patriotic_flag") {
      // Waving Old Glory American Flag — Deep Patriotic Red, White & Blue with Cloth Folds
      c.fillStyle = "#060B18";
      c.fillRect(0, 0, W, H);
      const stripes = 13;
      const sh = H / stripes;
      for (let i = 0; i < stripes; i++) {
        c.beginPath();
        const y0 = i * sh;
        c.moveTo(0, y0);
        for (let x = 0; x <= W; x += 24) {
          const wave = Math.sin((x / W) * Math.PI * 2.6 + 0.5) * 9;
          c.lineTo(x, y0 + wave);
        }
        for (let x = W; x >= 0; x -= 24) {
          const wave = Math.sin((x / W) * Math.PI * 2.6 + 0.5) * 9;
          c.lineTo(x, y0 + sh + 1 + wave);
        }
        c.closePath();
        c.fillStyle = i % 2 === 0 ? "#B91C1C" : "#E2E8F0";
        c.fill();
      }
      // Navy Canton (top-left) following cloth wave
      const cw = W * 0.41;
      const ch = sh * 7;
      c.beginPath();
      c.moveTo(0, 0);
      for (let x = 0; x <= cw; x += 20) c.lineTo(x, Math.sin((x / W) * Math.PI * 2.6 + 0.5) * 9);
      for (let x = cw; x >= 0; x -= 20) c.lineTo(x, ch + Math.sin((x / W) * Math.PI * 2.6 + 0.5) * 9);
      c.closePath();
      c.fillStyle = "#0F2459";
      c.fill();

      // Crisp 5-pointed stars inside the blue canton
      const drawStar = (sx, sy, r) => {
        c.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = -Math.PI / 2 + (k * Math.PI) / 5;
          const rr = k % 2 === 0 ? r : r * 0.42;
          if (k === 0) c.moveTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
          else c.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
        }
        c.closePath();
        c.fill();
      };
      c.fillStyle = "#FFFFFF";
      for (let row = 0; row < 9; row++) {
        const cols = row % 2 === 0 ? 6 : 5;
        const yBase = 16 + row * ((ch - 28) / 8);
        for (let col = 0; col < cols; col++) {
          const xBase = (row % 2 === 0 ? 22 : 48) + col * 52;
          if (xBase < cw - 12) {
            const wy = Math.sin((xBase / W) * Math.PI * 2.6 + 0.5) * 9;
            drawStar(xBase, yBase + wy, 7.2);
          }
        }
      }
      // Realistic cloth ripple shadow & highlight overlay + readability vignette
      const foldG = c.createLinearGradient(0, 0, W, 0);
      foldG.addColorStop(0.0, "rgba(0,0,0,0.28)");
      foldG.addColorStop(0.18, "rgba(255,255,255,0.10)");
      foldG.addColorStop(0.36, "rgba(0,0,0,0.42)");
      foldG.addColorStop(0.56, "rgba(255,255,255,0.12)");
      foldG.addColorStop(0.76, "rgba(0,0,0,0.40)");
      foldG.addColorStop(0.92, "rgba(255,255,255,0.08)");
      foldG.addColorStop(1.0, "rgba(0,0,0,0.45)");
      c.fillStyle = foldG;
      c.fillRect(0, 0, W, H);
      const vig = c.createRadialGradient(W * 0.5, H * 0.5, W * 0.12, W * 0.5, H * 0.5, W * 0.65);
      vig.addColorStop(0, "rgba(6, 10, 22, 0.34)");
      vig.addColorStop(1, "rgba(4, 7, 15, 0.78)");
      c.fillStyle = vig;
      c.fillRect(0, 0, W, H);
    } else if (bgStyle === "usa_bald_eagle_claw") {
      // SAVAGE SCREAMING BALD EAGLE + SHREDDED CLAW-MARK AMERICAN FLAG ARTWORK
      c.fillStyle = "#06080D";
      c.fillRect(0, 0, W, H);
      const art = this.staticBgs && this.staticBgs.usa_bald_eagle_claw;
      if (art && art.complete && art.naturalWidth > 0) {
        // Cover-fit crisp edge-to-edge so the screaming Bald Eagle sits dead-center between left/right gauges!
        const ir = art.naturalWidth / art.naturalHeight;
        const cr = W / H;
        let dw = W, dh = H, dx = 0, dy = 0;
        if (ir > cr) {
          dw = H * ir;
          dx = (W - dw) / 2;
        } else {
          dh = W / ir;
          dy = (H - dh) / 2 - 10;
        }
        c.drawImage(art, dx, dy, dw, dh);
        // Subtle dark lower/edge vignette so gauges pop cleanly while keeping the screaming eagle razor sharp!
        const vig = c.createRadialGradient(W * 0.5, H * 0.36, W * 0.14, W * 0.5, H * 0.48, W * 0.68);
        vig.addColorStop(0, "rgba(0, 0, 0, 0.04)");
        vig.addColorStop(0.62, "rgba(4, 7, 14, 0.28)");
        vig.addColorStop(1, "rgba(3, 5, 10, 0.65)");
        c.fillStyle = vig;
        c.fillRect(0, 0, W, H);
      } else {
        // Instant dark fallback during first ~30ms image load
        const g = c.createRadialGradient(W * 0.5, H * 0.4, 20, W * 0.5, H * 0.5, W * 0.6);
        g.addColorStop(0, "#1E293B");
        g.addColorStop(1, "#06080D");
        c.fillStyle = g;
        c.fillRect(0, 0, W, H);
      }
    } else if (bgStyle === "solo_jazz_90s") {
      // ICONIC 1990s SOLO "JAZZ" PAPER CUP — Crisp White Base + Sweeping Electric Teal & Hot Pink/Purple Brushstrokes!
      const cupG = c.createLinearGradient(0, 0, 0, H);
      cupG.addColorStop(0, "#FAFCFF");
      cupG.addColorStop(0.55, "#F0F7FB");
      cupG.addColorStop(1, "#DCEBF3");
      c.fillStyle = cupG;
      c.fillRect(0, 0, W, H);

      // Sweeping Electric TEAL Dry-Brush Wave (Signature 90s Cup Swipe!)
      c.save();
      c.lineCap = "round";
      c.lineJoin = "round";
      for (let b = 0; b < 5; b++) {
        c.beginPath();
        const oy = b * 14 - 28;
        c.moveTo(-20, H * 0.64 + oy);
        c.bezierCurveTo(W * 0.22, H * 0.34 + oy, W * 0.36, H * 0.78 + oy, W * 0.56, H * 0.42 + oy);
        c.bezierCurveTo(W * 0.72, H * 0.16 + oy, W * 0.86, H * 0.68 + oy, W + 20, H * 0.30 + oy);
        c.strokeStyle = b % 2 === 0 ? "rgba(0, 206, 201, 0.82)" : "rgba(6, 182, 212, 0.52)";
        c.lineWidth = 28 - b * 3;
        c.stroke();
      }
      // Subtle turquoise dry-brush texture streaks
      for (let s = 0; s < 14; s++) {
        const sy = H * 0.26 + s * 18;
        c.strokeStyle = "rgba(0, 180, 195, 0.22)";
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(0, sy + Math.sin(s) * 20);
        c.quadraticCurveTo(W * 0.5, sy - 35 + (s % 3) * 18, W, sy + 15);
        c.stroke();
      }

      // Iconic Jagged HOT PINK & NEON PURPLE Zig-Zag Lightning Slash!
      const drawZig = (ox, oy, col, lw) => {
        c.beginPath();
        c.moveTo(20 + ox, H * 0.68 + oy);
        c.lineTo(135 + ox, H * 0.42 + oy);
        c.lineTo(185 + ox, H * 0.56 + oy);
        c.lineTo(310 + ox, H * 0.22 + oy);
        c.lineTo(355 + ox, H * 0.44 + oy);
        c.lineTo(485 + ox, H * 0.18 + oy);
        c.lineTo(525 + ox, H * 0.48 + oy);
        c.lineTo(665 + ox, H * 0.26 + oy);
        c.lineTo(710 + ox, H * 0.42 + oy);
        c.lineTo(815 + ox, H * 0.18 + oy);
        c.strokeStyle = col;
        c.lineWidth = lw;
        c.stroke();
      };
      drawZig(8, 12, "rgba(124, 58, 237, 0.78)", 22);
      drawZig(0, 0, "rgba(255, 42, 133, 0.92)", 16);
      drawZig(-6, -8, "rgba(244, 114, 182, 0.55)", 7);
      c.restore();

      // Subtle glossy top-edge cup highlight & soft bottom fade
      const gloss = c.createLinearGradient(0, 0, 0, 60);
      gloss.addColorStop(0, "rgba(255,255,255,0.65)");
      gloss.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = gloss;
      c.fillRect(0, 0, W, 60);
    } else if (bgStyle === "brick_graffiti") {
      // URBAN BRICK WALL & VIBRANT NEON SPRAY-PAINT GRAFFITI
      c.fillStyle = "#181110";
      c.fillRect(0, 0, W, H);
      const bw = 62;
      const bh = 26;
      const mortar = 3.5;
      for (let row = 0; row * bh < H + bh; row++) {
        const offset = (row % 2) * (bw / 2);
        for (let col = -1; col * bw < W + bw; col++) {
          const bx = col * bw + offset;
          const by = row * bh;
          const shade = ((row * 37 + col * 19) % 5);
          const tones = ["#3B1D1A", "#4A221D", "#2E1715", "#522822", "#351A18"];
          c.fillStyle = tones[Math.abs(shade)];
          c.fillRect(bx + mortar / 2, by + mortar / 2, bw - mortar, bh - mortar);
          // Subtle brick top highlight
          c.fillStyle = "rgba(255,255,255,0.04)";
          c.fillRect(bx + mortar / 2, by + mortar / 2, bw - mortar, 2.5);
        }
      }

      // Neon Spray-Paint Airbrush Bursts across the brick wall!
      const sprays = [
        [155, 165, 145, "rgba(34, 211, 238, 0.42)"],
        [390, 210, 170, "rgba(236, 72, 153, 0.44)"],
        [645, 160, 150, "rgba(250, 204, 21, 0.36)"],
        [240, 355, 140, "rgba(163, 230, 53, 0.34)"],
        [620, 345, 155, "rgba(249, 115, 22, 0.38)"],
      ];
      sprays.forEach(([sx, sy, sr, col]) => {
        const sg = c.createRadialGradient(sx, sy, 8, sx, sy, sr);
        sg.addColorStop(0, col);
        sg.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = sg;
        c.fillRect(0, 0, W, H);
      });

      // Stylized Wildstyle Graffiti Tags & Spray Drips on the Bricks!
      c.save();
      c.globalAlpha = 0.42;
      c.font = "900 italic 82px Impact, 'Arial Black', sans-serif";
      c.lineWidth = 5;
      c.strokeStyle = "#000000";
      c.fillStyle = "#22D3EE";
      c.save();
      c.translate(58, 172);
      c.rotate(-0.11);
      c.strokeText("TURBO", 0, 0);
      c.fillText("TURBO", 0, 0);
      c.restore();

      c.fillStyle = "#EC4899";
      c.save();
      c.translate(390, 268);
      c.rotate(0.08);
      c.strokeText("BOOST", 0, 0);
      c.fillText("BOOST", 0, 0);
      c.restore();

      c.fillStyle = "#FACC15";
      c.font = "900 italic 62px Impact, 'Arial Black', sans-serif";
      c.save();
      c.translate(150, 392);
      c.rotate(-0.06);
      c.strokeText("STREET V8", 0, 0);
      c.fillText("STREET V8", 0, 0);
      c.restore();

      // Realistic spray-paint vertical drips & splatter dots
      const dripCols = ["#22D3EE", "#EC4899", "#FACC15", "#A3E635", "#F97316"];
      for (let d = 0; d < 28; d++) {
        const dx = 28 + ((d * 97) % (W - 56));
        const dy = 48 + ((d * 61) % (H - 130));
        const len = 18 + (d % 5) * 14;
        const dc = dripCols[d % dripCols.length];
        c.strokeStyle = dc;
        c.lineWidth = 2.5 + (d % 3);
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(dx, dy);
        c.lineTo(dx, dy + len);
        c.stroke();
        c.fillStyle = dc;
        c.beginPath();
        c.arc(dx + 14, dy - 6, 2.5 + (d % 3), 0, Math.PI * 2);
        c.fill();
      }
      c.restore();

      // Subtle dark outer vignette so gauges remain super sharp
      const vig = c.createRadialGradient(W * 0.5, H * 0.5, W * 0.16, W * 0.5, H * 0.5, W * 0.65);
      vig.addColorStop(0, "rgba(10, 6, 12, 0.18)");
      vig.addColorStop(1, "rgba(6, 4, 8, 0.72)");
      c.fillStyle = vig;
      c.fillRect(0, 0, W, H);
    } else if (bgStyle === "claw_monster_slash") {
      // SAVAGE CLAW MARKS & TORN DARK ARMOR METAL WITH GLOWING GREEN/EMBER RIPS
      c.fillStyle = "#06080B";
      c.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 2) {
        c.fillStyle = y % 4 === 0 ? "rgba(255,255,255,0.022)" : "rgba(0,0,0,0.22)";
        c.fillRect(0, y, W, 1);
      }
      const rips = [
        { pts: [[135, 34], [250, 175], [355, 340], [420, 452], [392, 454], [326, 355], [222, 198], [118, 52]], col: "#22C55E" },
        { pts: [[255, 18], [378, 170], [492, 338], [552, 460], [520, 462], [456, 352], [346, 192], [234, 38]], col: "#22C55E" },
        { pts: [[385, 22], [508, 174], [615, 335], [678, 454], [648, 456], [585, 348], [478, 195], [364, 42]], col: "#FF4500" },
        { pts: [[510, 48], [625, 192], [720, 340], [768, 440], [744, 442], [696, 352], [600, 212], [494, 66]], col: "#FF4500" },
      ];
      rips.forEach((r) => {
        c.beginPath();
        c.moveTo(r.pts[0][0], r.pts[0][1]);
        for (let i = 1; i < r.pts.length; i++) c.lineTo(r.pts[i][0], r.pts[i][1]);
        c.closePath();
        const rg = c.createLinearGradient(r.pts[0][0], r.pts[0][1], r.pts[3][0], r.pts[3][1]);
        rg.addColorStop(0, "#052E16");
        rg.addColorStop(0.5, r.col);
        rg.addColorStop(1, "#FEF08A");
        c.fillStyle = rg;
        c.shadowColor = r.col;
        c.shadowBlur = 22;
        c.fill();
        c.shadowBlur = 0;
        c.strokeStyle = "#E2E8F0";
        c.lineWidth = 2;
        c.stroke();
      });
      // Flying sparks along the tears
      for (let k = 0; k < 42; k++) {
        const sx = 120 + ((k * 73) % (W - 220));
        const sy = 30 + ((k * 59) % (H - 60));
        c.fillStyle = k % 2 === 0 ? "#86EFAC" : "#FDE047";
        c.fillRect(sx, sy, 2.5, 2.5);
      }
      c.fillStyle = "rgba(4, 6, 10, 0.36)";
      c.fillRect(0, 0, W, H);
    } else if (bgStyle === "american_muscle_stars") {
      // VINTAGE DISTRESSED USA BARN-WOOD / BRUSHED SLATS & CHROME STARS
      c.fillStyle = "#080C15";
      c.fillRect(0, 0, W, H);
      const planks = 13;
      const ph = H / planks;
      for (let i = 0; i < planks; i++) {
        c.fillStyle = i % 2 === 0 ? "#4C1016" : "#1C2434";
        c.fillRect(0, i * ph, W, ph - 2);
        // Wood / brushed grain streaks
        c.fillStyle = "rgba(255,255,255,0.03)";
        c.fillRect(0, i * ph + 4, W, 2);
        c.fillStyle = "rgba(0,0,0,0.45)";
        c.fillRect(0, (i + 1) * ph - 2, W, 2);
      }
      // Deep Vintage Navy Canton + Metallic Chrome Stars
      c.fillStyle = "#0B1B3D";
      c.fillRect(0, 0, W * 0.40, ph * 7);
      const drawChromeStar = (sx, sy, r) => {
        c.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = -Math.PI / 2 + (k * Math.PI) / 5;
          const rr = k % 2 === 0 ? r : r * 0.44;
          if (k === 0) c.moveTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
          else c.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
        }
        c.closePath();
        const sg = c.createLinearGradient(sx, sy - r, sx, sy + r);
        sg.addColorStop(0, "#FFFFFF");
        sg.addColorStop(0.5, "#CBD5E1");
        sg.addColorStop(1, "#64748B");
        c.fillStyle = sg;
        c.fill();
      };
      for (let r = 0; r < 5; r++) {
        for (let k = 0; k < 6; k++) {
          drawChromeStar(30 + k * 52 + (r % 2) * 24, 24 + r * 48, 8.5);
        }
      }
      // Vintage red & white pinstripe border
      c.strokeStyle = "rgba(239, 68, 68, 0.55)";
      c.lineWidth = 2;
      c.strokeRect(8, 8, W - 16, H - 16);
      c.strokeStyle = "rgba(226, 232, 240, 0.30)";
      c.lineWidth = 1;
      c.strokeRect(13, 13, W - 26, H - 26);
    } else if (bgStyle === "carbon_dot_matrix") {
      // IMAGE 1 (1-FOR-1 CLONE): Jet-black outer field + centered perforated silver dot-matrix panel + vertical chrome dividers + corner SPEED/RPM/ODO + 4 bottom OEM warning lamps
      c.fillStyle = "#000000";
      c.fillRect(0, 0, W, H);
      for (let gx = 128; gx < W - 128; gx += 11) {
        for (let gy = 14; gy < H - 46; gy += 9) {
          const dx = (gx - W * 0.5) / (W * 0.34);
          const dy = (gy - H * 0.48) / (H * 0.46);
          const fade = Math.max(0, 1 - (dx * dx * 0.92 + dy * dy * 0.72));
          if (fade > 0.03) {
            c.fillStyle = `rgba(210, 222, 238, ${(fade * 0.36).toFixed(3)})`;
            c.beginPath();
            c.ellipse(gx, gy, 3.0, 1.7, 0, 0, Math.PI * 2);
            c.fill();
          }
        }
      }
      // Two crisp vertical silver divider hairlines framing the 7 red LED bars
      const drawFrame = (lx) => {
        const lg = c.createLinearGradient(lx, 54, lx, H - 72);
        lg.addColorStop(0, "rgba(203,213,225,0)");
        lg.addColorStop(0.15, "rgba(203,213,225,0.45)");
        lg.addColorStop(0.85, "rgba(203,213,225,0.45)");
        lg.addColorStop(1, "rgba(203,213,225,0)");
        c.strokeStyle = lg;
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(lx, 54);
        c.lineTo(lx, H - 72);
        c.stroke();
      };
      drawFrame(294);
      drawFrame(506);

      // Authentic corner captions: SPEED (top-left), RPM (top-right), ODO (bottom-left)
      c.fillStyle = "#94A3B8";
      c.font = "700 12px Inter, sans-serif";
      c.textAlign = "left";
      c.textBaseline = "top";
      c.fillText("SPEED", 18, 16);
      c.textAlign = "right";
      c.fillText("RPM", W - 18, 16);
      c.textAlign = "left";
      c.fillText("ODO", 18, H - 80);
      c.fillStyle = "#F8FAFC";
      c.font = "900 15px 'Cascadia Code', Consolas, monospace";
      c.fillText("124251.5", 18, H - 62);

      // Authentic 4 bottom-center OEM warning lamp icons (Battery, Hi-Beam, CEL, Brake!)
      const wy = H - 56;
      // 1. Red Battery icon
      c.strokeStyle = "#EF4444"; c.lineWidth = 1.7;
      c.strokeRect(334, wy - 7, 20, 13);
      c.fillStyle = "#EF4444";
      c.fillRect(337, wy - 10, 4, 3); c.fillRect(347, wy - 10, 4, 3);
      c.font = "900 9px Inter, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText("-", 339, wy); c.fillText("+", 349, wy);
      // 2. Blue High-Beam headlight icon
      c.strokeStyle = "#3B82F6"; c.lineWidth = 1.8;
      c.beginPath(); c.arc(384, wy, 7, -Math.PI * 0.5, Math.PI * 0.5); c.closePath(); c.stroke();
      for (let b = -4; b <= 4; b += 4) {
        c.beginPath(); c.moveTo(371, wy + b); c.lineTo(379, wy + b); c.stroke();
      }
      // 3. Red Check Engine icon
      c.strokeStyle = "#EF4444"; c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(412, wy - 5); c.lineTo(426, wy - 5); c.lineTo(429, wy - 2); c.lineTo(432, wy - 2);
      c.lineTo(432, wy + 5); c.lineTo(428, wy + 5); c.lineTo(426, wy + 7); c.lineTo(414, wy + 7);
      c.lineTo(411, wy + 4); c.lineTo(409, wy + 4); c.lineTo(409, wy - 2); c.closePath(); c.stroke();
      // 4. Amber Brake (!) icon
      c.strokeStyle = "#FACC15"; c.lineWidth = 1.8;
      c.beginPath(); c.arc(458, wy, 7, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.arc(458, wy, 10, -0.8, 0.8); c.stroke();
      c.beginPath(); c.arc(458, wy, 10, Math.PI - 0.8, Math.PI + 0.8); c.stroke();
      c.fillStyle = "#FACC15"; c.font = "900 10px Inter, sans-serif";
      c.fillText("!", 458, wy + 0.5);
    } else if (bgStyle === "euro_matte_bezel") {
      // IMAGE 2 (1-FOR-1 CLONE): Molded Matte-Charcoal Textured 1980s Euro 6-Pod Bezel + Recessed OEM Tell-Tale Lamps
      c.fillStyle = "#020305";
      c.fillRect(0, 0, W, H);
      this.roundRect(c, 8, 8, W - 16, H - 46, 22);
      const pg = c.createLinearGradient(0, 8, 0, H - 38);
      pg.addColorStop(0, "#434850");
      pg.addColorStop(0.08, "#2C3037");
      pg.addColorStop(0.5, "#23262C");
      pg.addColorStop(0.92, "#1C1F24");
      pg.addColorStop(1, "#30343C");
      c.fillStyle = pg;
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = "#0C0E11";
      c.stroke();
      // Authentic fine matte pebble texture across the molded housing
      for (let i = 0; i < 3200; i++) {
        const sx = 14 + ((i * 197 + (i >> 3) * 13) % (W - 28));
        const sy = 14 + ((i * 131 + (i >> 2) * 7) % (H - 58));
        c.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.032)" : "rgba(0,0,0,0.095)";
        c.fillRect(sx, sy, 1.4, 1.4);
      }
      // Subtle molded inner bevel ridge
      this.roundRect(c, 13, 13, W - 26, H - 56, 18);
      c.strokeStyle = "rgba(255,255,255,0.09)";
      c.lineWidth = 1.2;
      c.stroke();

      // 5 authentic recessed matte-black OEM warning lenses matching Photo 2 (HI BEAM is live widget top-center!)
      const drawEuroLens = (lx, ly, lw, lh, lines) => {
        this.roundRect(c, lx - 2, ly - 2, lw + 4, lh + 4, 5);
        c.fillStyle = "#121519";
        c.fill();
        this.roundRect(c, lx, ly, lw, lh, 4);
        const lg = c.createLinearGradient(lx, ly, lx, ly + lh);
        lg.addColorStop(0, "#1D2025");
        lg.addColorStop(1, "#0B0D10");
        c.fillStyle = lg;
        c.fill();
        c.strokeStyle = "rgba(255,255,255,0.08)";
        c.lineWidth = 1;
        c.stroke();
        c.fillStyle = "#CBD5E1";
        c.font = "800 8.5px Inter, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        if (lines.length === 1) {
          c.fillText(lines[0], lx + lw / 2, ly + lh / 2 + 0.5);
        } else {
          c.fillText(lines[0], lx + lw / 2, ly + lh * 0.34);
          c.fillText(lines[1], lx + lw / 2, ly + lh * 0.70);
        }
      };
      drawEuroLens(164, 22, 68, 30, ["PARK", "BRAKE"]);
      drawEuroLens(568, 22, 68, 30, ["BRAKE", "FAIL"]);
      drawEuroLens(164, 372, 68, 30, ["REAR", "DEMIST"]);
      drawEuroLens(366, 372, 68, 30, ["LIGHTS ON"]);
      drawEuroLens(568, 372, 68, 30, ["ALT"]);
    } else if (bgStyle === "vice_sunset_strip") {
      // IMAGE 3A (1-FOR-1 CLONE): Iconic 1980s Miami Vice Sunset Strip — Starry Sky, Striped Retro Sun, Lush Palms & Neon Laser Grid
      const sky = c.createLinearGradient(0, 0, 0, H * 0.62);
      sky.addColorStop(0, "#0A0420");
      sky.addColorStop(0.28, "#290852");
      sky.addColorStop(0.58, "#831868");
      sky.addColorStop(0.84, "#EC4899");
      sky.addColorStop(1, "#FDBA74");
      c.fillStyle = sky;
      c.fillRect(0, 0, W, H * 0.64);

      // Crisp starfield in upper sky
      for (let i = 0; i < 95; i++) {
        const sx = (i * 173 + 23) % W;
        const sy = (i * 47 + 9) % (H * 0.36);
        const r = i % 5 === 0 ? 1.8 : 1.1;
        c.fillStyle = i % 4 === 0 ? "rgba(103,232,249,0.75)" : "rgba(255,255,255,0.68)";
        c.fillRect(sx, sy, r, r);
      }

      // Giant Striped Synthwave Horizon Sun centered between dials
      const sunX = W * 0.5, sunY = H * 0.60, sunR = 112;
      c.save();
      c.beginPath();
      c.arc(sunX, sunY, sunR, Math.PI, 0);
      c.closePath();
      c.clip();
      const sunG = c.createLinearGradient(sunX, sunY - sunR, sunX, sunY);
      sunG.addColorStop(0, "#FEF08A");
      sunG.addColorStop(0.38, "#FDBA74");
      sunG.addColorStop(0.72, "#FB7185");
      sunG.addColorStop(1, "#DB2777");
      c.fillStyle = sunG;
      c.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR);
      // Iconic widening horizontal violet synthwave slices
      c.fillStyle = "#4A0E4E";
      const slices = [
        [10, 6.5], [24, 5.5], [38, 4.5], [52, 3.5], [66, 2.6], [80, 1.8]
      ];
      slices.forEach(([off, sh]) => {
        c.fillRect(sunX - sunR, sunY - off, sunR * 2, sh);
      });
      c.restore();

      // Detailed curved Miami Palm Tree Silhouettes flanking both sides of sun
      const drawPalm = (px, baseY, h, flip) => {
        c.save();
        c.strokeStyle = "#120420";
        c.fillStyle = "#120420";
        c.lineCap = "round";
        c.lineWidth = 8;
        c.beginPath();
        c.moveTo(px, baseY);
        c.quadraticCurveTo(px + flip * 14, baseY - h * 0.52, px + flip * 28, baseY - h);
        c.stroke();
        const tx = px + flip * 28, ty = baseY - h;
        [-2.75, -2.25, -1.65, -0.95, -0.35, 0.25, 0.8].forEach((a) => {
          c.beginPath();
          c.moveTo(tx, ty);
          const mx = tx + Math.cos(a) * 34;
          const my = ty + Math.sin(a) * 22 - 12;
          const ex = tx + Math.cos(a) * 66;
          const ey = ty + Math.sin(a) * 38 + 18;
          c.quadraticCurveTo(mx, my, ex, ey);
          c.lineWidth = 5.5;
          c.stroke();
          // Leaflets along frond
          for (let t = 0.25; t <= 0.85; t += 0.15) {
            const fx = (1 - t) * (1 - t) * tx + 2 * (1 - t) * t * mx + t * t * ex;
            const fy = (1 - t) * (1 - t) * ty + 2 * (1 - t) * t * my + t * t * ey;
            c.beginPath();
            c.moveTo(fx, fy);
            c.lineTo(fx + Math.cos(a + 0.9) * 10, fy + 11);
            c.lineWidth = 2.2;
            c.stroke();
          }
        });
        c.restore();
      };
      drawPalm(292, H * 0.62, 165, 1);
      drawPalm(508, H * 0.62, 158, -1);

      // Lower Neon Laser Perspective Grid Floor
      const floorY = H * 0.60;
      const flg = c.createLinearGradient(0, floorY, 0, H);
      flg.addColorStop(0, "#240744");
      flg.addColorStop(0.5, "#120426");
      flg.addColorStop(1, "#060112");
      c.fillStyle = flg;
      c.fillRect(0, floorY, W, H - floorY);

      c.strokeStyle = "rgba(236, 72, 153, 0.58)";
      c.lineWidth = 1.25;
      for (let i = 0; i <= 11; i++) {
        const gy = floorY + Math.pow(i / 11, 1.65) * (H - floorY);
        c.beginPath(); c.moveTo(0, gy); c.lineTo(W, gy); c.stroke();
      }
      for (let j = -12; j <= 12; j++) {
        c.beginPath();
        c.moveTo(W * 0.5 + j * 24, floorY);
        c.lineTo(W * 0.5 + j * 135, H);
        c.stroke();
      }
      // Crisp glowing horizon glow line
      c.strokeStyle = "#F472B6";
      c.shadowColor = "#EC4899";
      c.shadowBlur = 10;
      c.lineWidth = 2.2;
      c.beginPath(); c.moveTo(0, floorY); c.lineTo(W, floorY); c.stroke();
      c.shadowBlur = 0;
    } else if (bgStyle === "vice_ocean_drive") {
      // IMAGE 3C (NEW 1-FOR-1 CLONE): Ocean Drive Neon — Art-Deco Cyan Double-Pinstripe Frame, "Flat Out!" Neon Plaque & Stepped Archway
      const bg = c.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#050B16");
      bg.addColorStop(0.5, "#071322");
      bg.addColorStop(1, "#040A14");
      c.fillStyle = bg;
      c.fillRect(0, 0, W, H);

      // Subtle architectural grid lines
      c.strokeStyle = "rgba(34, 211, 238, 0.05)";
      c.lineWidth = 1;
      for (let x = 24; x < W; x += 28) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
      for (let y = 24; y < H; y += 28) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }

      // Art-Deco outer cyan neon frame with double lines
      c.strokeStyle = "#22D3EE";
      c.shadowColor = "#22D3EE";
      c.shadowBlur = 8;
      c.lineWidth = 2;
      c.strokeRect(10, 10, W - 20, H - 50);
      c.shadowBlur = 0;
      c.strokeStyle = "rgba(34, 211, 238, 0.35)";
      c.lineWidth = 1;
      c.strokeRect(16, 16, W - 32, H - 62);

      // Center top area kept open for the live editable Custom Text / Neon Font Sign widget!
      // Art-Deco stepped cyan neon archway framing the center BOOST / GEAR / ODO tower
      c.strokeStyle = "#22D3EE";
      c.shadowColor = "#22D3EE";
      c.shadowBlur = 8;
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(324, H - 40);
      c.lineTo(324, 206);
      c.lineTo(342, 206);
      c.lineTo(342, 184);
      c.lineTo(360, 184);
      c.lineTo(360, 164);
      c.lineTo(440, 164);
      c.lineTo(440, 184);
      c.lineTo(458, 184);
      c.lineTo(458, 206);
      c.lineTo(476, 206);
      c.lineTo(476, H - 40);
      c.stroke();
      c.shadowBlur = 0;
    } else if (bgStyle === "vice_beach_day") {
      // IMAGE 3D (GTA VICE CITY ARTWORK): Lush GTA Vice City Miami Beach Day illustration!
      const beachImg = this.staticBgs["vice_beach_day"];
      if (beachImg && beachImg.complete && beachImg.naturalWidth) {
        c.drawImage(beachImg, 0, 0, W, H);
      } else {
        const sky = c.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, "#5EEAD4");
        sky.addColorStop(0.55, "#FEF3C7");
        sky.addColorStop(0.76, "#22D3EE");
        sky.addColorStop(1, "#FDE68A");
        c.fillStyle = sky;
        c.fillRect(0, 0, W, H);
      }
    } else if (bgStyle === "vice_city_night") {
      // IMAGE 3B (1-FOR-1 CLONE): GTA Vice Heat Level Dark Night Skyline HUD + Top Police Siren Bar
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#050712");
      g.addColorStop(0.65, "#0A0C1D");
      g.addColorStop(1, "#180C2B");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);

      // Iconic GTA Red/Blue translucent Police Heat Siren Bar at top center
      this.roundRect(c, 314, 14, 240, 14, 7);
      const pg = c.createLinearGradient(314, 0, 554, 0);
      pg.addColorStop(0, "rgba(239, 68, 68, 0.45)");
      pg.addColorStop(0.48, "rgba(239, 68, 68, 0.16)");
      pg.addColorStop(0.52, "rgba(59, 130, 246, 0.16)");
      pg.addColorStop(1, "rgba(59, 130, 246, 0.45)");
      c.fillStyle = pg;
      c.fill();
      c.strokeStyle = "rgba(148, 163, 184, 0.25)";
      c.lineWidth = 1;
      c.stroke();

      // Detailed Miami night skyline silhouette + twinkling skyscraper windows
      const bldgs = [
        [238, 300, 34], [276, 268, 42], [322, 312, 32], [358, 250, 48],
        [410, 286, 38], [452, 242, 52], [508, 280, 42], [554, 308, 38],
      ];
      bldgs.forEach(([bx, by, bw]) => {
        c.fillStyle = "rgba(15, 23, 42, 0.90)";
        c.fillRect(bx, by, bw, H - by);
        for (let wy = by + 9; wy < H - 44; wy += 10) {
          for (let wx = bx + 5; wx < bx + bw - 7; wx += 8) {
            if ((wx * 3 + wy) % 4 !== 0) {
              c.fillStyle = (wx * wy) % 7 === 0 ? "rgba(236,72,153,0.42)" : "rgba(56,189,248,0.30)";
              c.fillRect(wx, wy, 3.5, 4.5);
            }
          }
        }
      });
    } else if (bgStyle === "carbon_purple_chev") {
      // IMAGE 4 (1-FOR-1 CLONE): High-Def 3K Diagonal Twill Carbon Fiber + Precision Silver & Electric-Purple CNC Rails + Top OEM Icon Row + Trapezoid MI Bar + CHEVROLET Emblem!
      c.fillStyle = "#07080B";
      c.fillRect(0, 0, W, H);
      // True diagonal 3K carbon twill weave pattern
      for (let y = 0; y < H; y += 6) {
        for (let x = 0; x < W; x += 6) {
          const band = ((Math.floor(x / 6) + Math.floor(y / 6)) % 4);
          if (band === 0 || band === 1) {
            c.fillStyle = band === 0 ? "#1C2029" : "#12151C";
            c.fillRect(x, y, 5, 5);
            c.fillStyle = "rgba(255,255,255,0.08)";
            c.fillRect(x, y, 5, 1.5);
          } else {
            c.fillStyle = band === 2 ? "#0D0F14" : "#080A0E";
            c.fillRect(x, y, 5, 5);
          }
        }
      }

      // Precision Silver-White & Glowing Electric-Purple Upper Frame Rails
      c.strokeStyle = "#F1F5F9";
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(10, 82); c.lineTo(54, 44); c.lineTo(206, 44); c.lineTo(226, 56);
      c.lineTo(574, 56); c.lineTo(594, 44); c.lineTo(746, 44); c.lineTo(790, 82);
      c.stroke();
      c.strokeStyle = "#A855F7";
      c.shadowColor = "#9333EA";
      c.shadowBlur = 8;
      c.lineWidth = 3.2;
      c.beginPath();
      c.moveTo(10, 88); c.lineTo(56, 50); c.lineTo(202, 50);
      c.moveTo(598, 50); c.lineTo(744, 50); c.lineTo(790, 88);
      c.stroke();
      c.shadowBlur = 0;

      // Top center OEM indicator bar with crisp silver vertical divider pipes & icons (matches Photo 4!)
      const iy = 28;
      c.strokeStyle = "rgba(226, 232, 240, 0.7)";
      c.lineWidth = 1.6;
      [296, 350, 400, 450, 504].forEach((px) => {
        c.beginPath(); c.moveTo(px, 14); c.lineTo(px, 42); c.stroke();
      });
      // Center 4 crisp white OEM outline icons: Hi-Beam, Check Engine, BRAKE (!), Seatbelt
      // 1. Hi-Beam
      c.strokeStyle = "#E2E8F0"; c.lineWidth = 1.6;
      c.beginPath(); c.arc(328, iy, 6, -Math.PI / 2, Math.PI / 2); c.closePath(); c.stroke();
      [-3, 0, 3].forEach((dy) => { c.beginPath(); c.moveTo(315, iy + dy); c.lineTo(323, iy + dy); c.stroke(); });
      // 2. Check Engine
      c.beginPath();
      c.moveTo(366, iy - 5); c.lineTo(380, iy - 5); c.lineTo(383, iy - 2); c.lineTo(386, iy - 2);
      c.lineTo(386, iy + 5); c.lineTo(382, iy + 5); c.lineTo(380, iy + 7); c.lineTo(368, iy + 7);
      c.lineTo(365, iy + 4); c.lineTo(363, iy + 4); c.lineTo(363, iy - 2); c.closePath(); c.stroke();
      // 3. BRAKE (!)
      c.beginPath(); c.arc(425, iy - 3, 5.5, 0, Math.PI * 2); c.stroke();
      c.fillStyle = "#E2E8F0"; c.font = "900 7.5px Inter, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText("!", 425, iy - 3);
      c.fillText("BRAKE", 425, iy + 9);
      // 4. Seatbelt icon
      c.beginPath(); c.arc(477, iy - 7, 3, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(471, iy + 6); c.lineTo(474, iy - 2); c.lineTo(481, iy - 2); c.lineTo(483, iy + 6); c.stroke();
      c.beginPath(); c.moveTo(470, iy - 5); c.lineTo(484, iy + 7); c.stroke();

      // Center purple tapered accent laser bars + "MPH" header + bottom chrome Trapezoid MI bar
      const drawLaser = (lx, ly, lw) => {
        const lg = c.createLinearGradient(lx, ly, lx + lw, ly);
        lg.addColorStop(0, "rgba(147,51,234,0)");
        lg.addColorStop(0.2, "#A855F7");
        lg.addColorStop(0.5, "#D8B4FE");
        lg.addColorStop(0.8, "#A855F7");
        lg.addColorStop(1, "rgba(147,51,234,0)");
        c.fillStyle = lg;
        c.fillRect(lx, ly, lw, 4);
      };
      drawLaser(348, 108, 104);
      drawLaser(358, 224, 84);

      c.fillStyle = "#F8FAFC";
      c.font = "italic 900 13px Inter, sans-serif";
      c.textAlign = "center";
      c.fillText("MPH", 400, 212);

      // Authentic silver-outlined bottom trapezoid MI odometer box
      c.beginPath();
      c.moveTo(352, 316); c.lineTo(448, 316); c.lineTo(462, 344); c.lineTo(338, 344); c.closePath();
      c.fillStyle = "#06070A";
      c.fill();
      c.strokeStyle = "#E2E8F0";
      c.lineWidth = 1.8;
      c.stroke();
      c.fillStyle = "#F8FAFC";
      c.font = "800 12px 'Cascadia Code', monospace";
      c.textAlign = "center";
      c.fillText("042143", 388, 331);
      c.fillStyle = "#94A3B8";
      c.font = "800 10px Inter, sans-serif";
      c.fillText("MI", 436, 331);

      // Bottom Silver & Electric-Purple Framing Lines + Bold Metallic CHEVROLET Nameplate
      c.strokeStyle = "#F1F5F9";
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(10, 376); c.lineTo(54, 404); c.lineTo(290, 404);
      c.moveTo(510, 404); c.lineTo(746, 404); c.lineTo(790, 376);
      c.stroke();
      c.strokeStyle = "#A855F7";
      c.shadowColor = "#9333EA";
      c.shadowBlur = 8;
      c.lineWidth = 3.2;
      c.beginPath();
      c.moveTo(56, 412); c.lineTo(282, 412);
      c.moveTo(518, 412); c.lineTo(744, 412);
      c.stroke();
      c.shadowBlur = 0;

      c.fillStyle = "#F8FAFC";
      c.font = "900 italic 21px Inter, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("C H E V R O L E T", W * 0.5, 408);
    } else if (bgStyle === "supra_mk4_hood") {
      // IMAGE 5 (FACTORY-PLUS SCULPTED 3D OEM+ SUPRA BINNACLE): Deep sculpted 3-pod wave hood, metallic character lines, subtle carbon side bolsters, recessed pod tunnels & brushed-aluminum warning rail!
      c.fillStyle = "#050608";
      c.fillRect(0, 0, W, H);
      c.save();
      this.roundRect(c, 8, 8, W - 16, H - 46, 36);
      const hg = c.createLinearGradient(0, 8, 0, H - 38);
      hg.addColorStop(0, "#3A3E47");
      hg.addColorStop(0.14, "#24272E");
      hg.addColorStop(0.55, "#191C22");
      hg.addColorStop(0.88, "#12151A");
      hg.addColorStop(1, "#272B33");
      c.fillStyle = hg;
      c.fill();
      c.clip();

      // Subtle micro-weave carbon / dark brushed titanium grain across the sculpted binnacle
      for (let y = 10; y < H - 40; y += 6) {
        for (let x = 10; x < W - 10; x += 6) {
          const b = ((Math.floor(x / 6) + Math.floor(y / 6)) % 4);
          if (b === 0) {
            c.fillStyle = "rgba(255,255,255,0.028)";
            c.fillRect(x, y, 5, 2);
          } else if (b === 2) {
            c.fillStyle = "rgba(0,0,0,0.12)";
            c.fillRect(x, y, 5, 5);
          }
        }
      }

      // Sculpted overhead metallic spotlight & recessed inner dashboard brow shadow
      const brow = c.createLinearGradient(0, 8, 0, 120);
      brow.addColorStop(0, "rgba(255,255,255,0.12)");
      brow.addColorStop(0.35, "rgba(255,255,255,0.03)");
      brow.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = brow;
      c.fillRect(8, 8, W - 16, 120);

      // Deep sculpted 3D recessed pod wells casting real shadow pockets behind all 3 dials!
      [[140, 206, 134], [400, 188, 160], [660, 206, 134]].forEach(([px, py, pr]) => {
        const well = c.createRadialGradient(px, py - 8, pr * 0.72, px, py, pr + 12);
        well.addColorStop(0, "rgba(0,0,0,0.85)");
        well.addColorStop(0.65, "rgba(0,0,0,0.52)");
        well.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = well;
        c.beginPath(); c.arc(px, py, pr + 12, 0, Math.PI * 2); c.fill();
        // Outer machined bevel halo around each pod well
        c.beginPath(); c.arc(px, py, pr, 0, Math.PI * 2);
        c.strokeStyle = "rgba(148, 163, 184, 0.24)";
        c.lineWidth = 2;
        c.stroke();
      });

      // Flowing OEM+ sculpted metallic-silver & dark-groove character contour lines across upper visor & flanks!
      const drawSculptLine = (pts, strokeTop, strokeBot, width = 2.2) => {
        const trace = (dy) => {
          c.beginPath();
          c.moveTo(pts[0][0], pts[0][1] + dy);
          for (let i = 1; i < pts.length; i++) {
            const p = pts[i];
            if (p.length === 4) c.quadraticCurveTo(p[0], p[1] + dy, p[2], p[3] + dy);
            else c.lineTo(p[0], p[1] + dy);
          }
        };
        trace(2.2);
        c.strokeStyle = strokeBot;
        c.lineWidth = width + 1;
        c.stroke();
        trace(0);
        c.strokeStyle = strokeTop;
        c.lineWidth = width;
        c.stroke();
      };

      // Top twin-wave visor crest line arching cleanly over Left Pod -> Center Tach -> Right Pod
      drawSculptLine(
        [[18, 92], [72, 46, 154, 46], [202, 46], [250, 20, 400, 18], [550, 20, 598, 46], [646, 46], [728, 46, 782, 92]],
        "rgba(226, 232, 240, 0.42)", "rgba(0, 0, 0, 0.72)", 2.2
      );
      // Secondary subtle orange-accent sport pinstripe tracing the visor shoulder
      drawSculptLine(
        [[24, 98], [74, 54, 152, 54], [198, 54], [252, 26, 400, 24], [548, 26, 602, 54], [648, 54], [726, 54, 776, 98]],
        "rgba(255, 90, 31, 0.42)", "rgba(0, 0, 0, 0.55)", 1.3
      );

      // Lower sculpted sweeping character shoulder lines tying the outer pods into the center warning console!
      drawSculptLine(
        [[16, 336], [56, 366], [190, 366], [218, 348], [582, 348], [610, 366], [744, 366], [784, 336]],
        "rgba(203, 213, 225, 0.34)", "rgba(0, 0, 0, 0.78)", 2.0
      );
      drawSculptLine(
        [[22, 384], [68, 402], [186, 402]],
        "rgba(148, 163, 184, 0.25)", "rgba(0, 0, 0, 0.65)", 1.5
      );
      drawSculptLine(
        [[614, 402], [732, 402], [778, 384]],
        "rgba(148, 163, 184, 0.25)", "rgba(0, 0, 0, 0.65)", 1.5
      );

      // Precision angled machined accent strakes on far left & right lower corners
      [0, 1, 2].forEach((k) => {
        const dy = k * 9;
        c.strokeStyle = "rgba(148, 163, 184, 0.22)";
        c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(32 + k * 8, 380 + dy); c.lineTo(148 - k * 6, 380 + dy); c.stroke();
        c.beginPath(); c.moveTo(652 + k * 6, 380 + dy); c.lineTo(768 - k * 8, 380 + dy); c.stroke();
      });

      c.restore();
      // Crisp outer molded bezel border
      this.roundRect(c, 8, 8, W - 16, H - 46, 36);
      c.strokeStyle = "#090B0E";
      c.lineWidth = 3;
      c.stroke();
      this.roundRect(c, 11, 11, W - 22, H - 52, 33);
      c.strokeStyle = "rgba(255,255,255,0.12)";
      c.lineWidth = 1.2;
      c.stroke();

      // Authentic recessed curved OEM warning-lamp trough beneath center tach (6 crisp OEM tell-tale icons!)
      this.roundRect(c, 196, 376, 408, 40, 19);
      c.fillStyle = "#07080B";
      c.fill();
      c.strokeStyle = "rgba(203, 213, 225, 0.26)";
      c.lineWidth = 1.8;
      c.stroke();

      const wy = 396;
      // 1. Red Battery
      c.strokeStyle = "#DC2626"; c.lineWidth = 1.7;
      c.strokeRect(224, wy - 6, 18, 12);
      c.fillStyle = "#DC2626"; c.fillRect(227, wy - 9, 4, 3); c.fillRect(235, wy - 9, 4, 3);
      // 2. Red Oil Can
      c.strokeStyle = "#DC2626"; c.lineWidth = 1.7;
      c.beginPath();
      c.moveTo(254, wy + 4); c.lineTo(270, wy + 4); c.lineTo(278, wy - 3); c.lineTo(272, wy - 3);
      c.lineTo(268, wy - 1); c.lineTo(258, wy - 1); c.lineTo(254, wy + 4); c.stroke();
      // 3. Red Brake (!)
      c.strokeStyle = "#DC2626"; c.lineWidth = 1.8;
      c.beginPath(); c.arc(348, wy, 7, 0, Math.PI * 2); c.stroke();
      c.fillStyle = "#DC2626"; c.font = "900 10px Inter, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText("!", 348, wy + 0.5);
      // 4. Amber Check Engine
      c.strokeStyle = "#F59E0B"; c.lineWidth = 1.7;
      c.beginPath();
      c.moveTo(378, wy - 5); c.lineTo(392, wy - 5); c.lineTo(395, wy - 2); c.lineTo(398, wy - 2);
      c.lineTo(398, wy + 5); c.lineTo(394, wy + 5); c.lineTo(392, wy + 7); c.lineTo(380, wy + 7);
      c.lineTo(377, wy + 4); c.lineTo(375, wy + 4); c.lineTo(375, wy - 2); c.closePath(); c.stroke();
      // 5. Blue High-Beam
      c.strokeStyle = "#3B82F6"; c.lineWidth = 1.8;
      c.beginPath(); c.arc(426, wy, 6.5, -Math.PI / 2, Math.PI / 2); c.closePath(); c.stroke();
      [-3.5, 0, 3.5].forEach((dy) => { c.beginPath(); c.moveTo(414, wy + dy); c.lineTo(421, wy + dy); c.stroke(); });
      // 6. Amber Low Fuel Pump
      c.strokeStyle = "#F59E0B"; c.lineWidth = 1.7;
      c.strokeRect(528, wy - 8, 12, 15);
      c.strokeRect(530, wy - 6, 8, 5);
      c.beginPath(); c.moveTo(540, wy - 4); c.lineTo(544, wy - 2); c.lineTo(544, wy + 5); c.lineTo(540, wy + 5); c.stroke();
    } else if (bgStyle === "vfd_80s_glass") {
      // IMAGE 6 (1-FOR-1 CLONE): Authentic 1980s Smoked Trapezoidal VFD Instrument Glass + Oscilloscope Grid + Crisp OEM Icons, Scale Ruler & Labels!
      c.fillStyle = "#010203";
      c.fillRect(0, 0, W, H);
      c.save();
      c.beginPath();
      c.moveTo(132, 10);
      c.lineTo(W - 132, 10);
      c.quadraticCurveTo(W - 102, 10, W - 88, 34);
      c.lineTo(W - 22, 160);
      c.quadraticCurveTo(W - 14, 176, W - 14, 198);
      c.lineTo(W - 14, H - 46);
      c.lineTo(14, H - 46);
      c.lineTo(14, 198);
      c.quadraticCurveTo(14, 176, 22, 160);
      c.lineTo(88, 34);
      c.quadraticCurveTo(102, 10, 132, 10);
      c.closePath();
      const gg = c.createLinearGradient(0, 10, 0, H - 46);
      gg.addColorStop(0, "#1E2624");
      gg.addColorStop(0.28, "#0E1412");
      gg.addColorStop(0.85, "#090E0C");
      gg.addColorStop(1, "#050807");
      c.fillStyle = gg;
      c.fill();
      c.strokeStyle = "#2E3A36";
      c.lineWidth = 2.2;
      c.stroke();
      c.clip();

      // Authentic fine 1980s emerald oscilloscope grid
      c.strokeStyle = "rgba(52, 211, 153, 0.065)";
      c.lineWidth = 1;
      for (let gx = 16; gx < W - 16; gx += 13) {
        c.beginPath(); c.moveTo(gx, 10); c.lineTo(gx, H - 46); c.stroke();
      }
      for (let gy = 10; gy < H - 46; gy += 13) {
        c.beginPath(); c.moveTo(16, gy); c.lineTo(W - 16, gy); c.stroke();
      }

      // Authentic OEM white divider hairlines separating Fuel, Right Vitals & Bottom Strip
      c.strokeStyle = "rgba(226, 232, 240, 0.55)";
      c.lineWidth = 1.3;
      c.beginPath();
      c.moveTo(32, 168); c.lineTo(202, 168);  // Above FUEL bars
      c.moveTo(594, 168); c.lineTo(772, 168); // Above TEMP/OIL/VOLTS bars
      c.moveTo(24, 372); c.lineTo(W - 24, 372); // Above bottom ODO/TRIP strip
      c.stroke();

      // Crisp OEM white section captions
      c.fillStyle = "#F1F5F9";
      c.font = "800 13px Inter, sans-serif";
      c.textAlign = "right";
      c.textBaseline = "middle";
      c.fillText("SPEED", 224, 68);
      c.fillText("TACH", 206, 336);

      // Left side "FUEL" + white Gas Pump icon + "PERCENTAGE / UNLEADED FUEL ONLY"
      c.fillStyle = "#F1F5F9";
      c.font = "800 11px Inter, sans-serif";
      c.textAlign = "left";
      c.fillText("FUEL", 72, 152);
      // White Gas Pump icon
      c.fillRect(156, 140, 11, 18);
      c.fillStyle = "#0E1412"; c.fillRect(158, 142, 7, 5);
      c.strokeStyle = "#F1F5F9"; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(167, 144); c.lineTo(171, 146); c.lineTo(171, 155); c.lineTo(167, 155); c.stroke();

      c.fillStyle = "#E2E8F0";
      c.font = "800 9.5px Inter, sans-serif";
      c.fillText("PERCENTAGE", 34, 336);
      c.fillStyle = "#94A3B8";
      c.font = "700 7.5px Inter, sans-serif";
      c.fillText("UNLEADED FUEL ONLY", 34, 349);

      // Right side 3 crisp ISO OEM automotive icons (Coolant Thermometer, Oil Can + Drop, Battery) above TEMP/OIL/VOLTS!
      const iy = 149;
      this._drawOemIcon(c, "coolant", 624, iy, 22, "#F1F5F9");
      this._drawOemIcon(c, "oil",     685, iy, 24, "#F1F5F9");
      this._drawOemIcon(c, "battery", 745, iy, 22, "#F1F5F9");

      // Unified recessed dark glass frame behind the 3 right-hand VFD vertical bars!
      c.fillStyle = "#040A08";
      c.fillRect(594, 180, 178, 166);
      c.strokeStyle = "#223830";
      c.lineWidth = 1.4;
      c.strokeRect(594, 180, 178, 166);
      c.restore();
    }

    this.bgCacheKey = key;
    this.bgOffscreen = off;
    return off;
  }

  /* ==================== CARD HOUSING STYLES ==================== */
  _drawCardHousing(ctx, w, settings, accent, isLitPill = false) {
    const style = settings.card_style || "motorsport_bevel";
    const cardBg = w.bg_color || settings.theme_card || "#111622";
    const borderCol = w.bezel_color || settings.theme_border || "#243044";
    const bezelCol = w.bezel_color || settings.theme_bezel || "#94A3B8";
    const isPill = w.type === "status_pill";
    const radius = isPill ? Math.min(18, w.h / 2) : 11;

    this.roundRect(ctx, w.x, w.y, w.w, w.h, radius);

    if (isLitPill) {
      ctx.fillStyle = accent;
      ctx.shadowColor = accent;
      ctx.shadowBlur = 16;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#FFFFFF";
      ctx.stroke();
      return;
    }

    if (style === "realdash_floating") {
      // RealDash Borderless Glass — NO clunky box, just an ultra-subtle hairline bottom accent!
      const lineG = ctx.createLinearGradient(w.x, w.y + w.h, w.x + w.w, w.y + w.h);
      lineG.addColorStop(0, "rgba(255,255,255,0)");
      lineG.addColorStop(0.5, (w.bezel_color || accent) + "66");
      lineG.addColorStop(1, "rgba(255,255,255,0)");
      ctx.strokeStyle = lineG;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(w.x + 8, w.y + w.h - 2);
      ctx.lineTo(w.x + w.w - 8, w.y + w.h - 2);
      ctx.stroke();
      return;
    }

    if (style === "chrome_bezel") {
      // Deep instrument well (or custom per-gauge face color) + metallic rim
      const faceG = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.h);
      if (w.bg_color) {
        faceG.addColorStop(0, w.bg_color);
        faceG.addColorStop(1, "#07090E");
      } else {
        faceG.addColorStop(0, "#1A1E26");
        faceG.addColorStop(1, "#0B0D12");
      }
      ctx.fillStyle = faceG;
      ctx.fill();

      const rim = ctx.createLinearGradient(w.x, w.y, w.x + w.w, w.y + w.h);
      rim.addColorStop(0, "#F4F4F5");
      rim.addColorStop(0.35, bezelCol);
      rim.addColorStop(0.7, "#3F3F46");
      rim.addColorStop(1, bezelCol);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = rim;
      ctx.stroke();
    } else if (style === "glass_glow") {
      ctx.fillStyle = cardBg + (cardBg.length === 7 ? "CC" : "");
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = (w.bezel_color || accent) + "AA";
      ctx.shadowColor = w.bezel_color || accent;
      ctx.shadowBlur = 9;
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (style === "minimal_flat") {
      ctx.fillStyle = cardBg + (cardBg.length === 7 ? "EB" : "");
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = borderCol;
      ctx.stroke();
    } else {
      const bgG = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.h);
      bgG.addColorStop(0, cardBg);
      bgG.addColorStop(1, "#080B12");
      ctx.fillStyle = bgG;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = borderCol;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(w.x + radius, w.y + 1);
      ctx.lineTo(w.x + w.w - radius, w.y + 1);
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  /* ==================== MAIN RENDER ENTRY ==================== */
  render(project, pageIdx, sim, selectedWidgetId, opts = {}) {
    const ctx = this.ctx;
    const W = project.width || 800;
    const H = project.height || 480;
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
    }

    const now = performance.now();
    const settings = project.settings || {};

    // Fullscreen Custom Boot Preview
    if (opts.bootPreview && now < opts.bootPreview.endAt) {
      this._drawBootPreview(ctx, W, H, project, opts.bootPreview, now);
      return;
    }

    // 1. Background Artwork
    const bgCanvas = this._ensureBackgroundCache(W, H, settings);
    ctx.drawImage(bgCanvas, 0, 0);

    // Custom uploaded background wallpaper artwork (if selected)
    if (settings.bg_style === "custom_image" && settings.bg_media_id && opts.mediaLibrary) {
      const bgItem = opts.mediaLibrary.find((m) => m.id === settings.bg_media_id);
      if (bgItem) {
        const rec = this.getOrLoadMedia(bgItem);
        if (this.drawCoverMedia(ctx, rec, 0, 0, W, H)) {
          const dim = Math.max(0, Math.min(0.88, (settings.bg_dim ?? 45) / 100));
          ctx.fillStyle = `rgba(5, 7, 12, ${dim})`;
          ctx.fillRect(0, 0, W, H);
        }
      }
    }

    // Optional snap grid in edit mode
    if (opts.showGrid) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
      ctx.lineWidth = 1;
      for (let gx = 0; gx < W; gx += 16) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H - 36); ctx.stroke();
      }
      for (let gy = 0; gy < H - 36; gy += 16) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
      }
    }

    const page = project.pages?.[pageIdx];
    const widgets = page?.widgets || [];

    for (const w of widgets) {
      this._drawWidget(ctx, w, project, sim, settings, now, { ...opts, selectedWidgetId });

      const isSel = w.id === selectedWidgetId;
      if (isSel || opts.showBounds) {
        ctx.save();
        ctx.strokeStyle = isSel ? "#38BDF8" : "rgba(148,163,184,0.18)";
        ctx.lineWidth = isSel ? 2 : 1;
        if (!isSel) ctx.setLineDash([4, 4]);
        this.roundRect(ctx, w.x - 1, w.y - 1, w.w + 2, w.h + 2, 10);
        ctx.stroke();

        if (isSel) {
          ctx.setLineDash([]);
          const handles = DashCanvasRenderer.getResizeHandles(w);
          for (const hnd of handles) {
            ctx.fillStyle = "#FFFFFF";
            ctx.strokeStyle = "#0284C7";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.rect(hnd.x - 5, hnd.y - 5, 10, 10);
            ctx.fill();
            ctx.stroke();
          }

          if (opts.activeDragMode) {
            const label = `${Math.round(w.w)} × ${Math.round(w.h)}  (${Math.round(w.x)}, ${Math.round(w.y)})`;
            ctx.font = "800 11px Inter, system-ui, sans-serif";
            const tw = ctx.measureText(label).width + 14;
            const bx = Math.max(4, Math.min(W - tw - 4, w.x + w.w / 2 - tw / 2));
            const by = w.y > 26 ? w.y - 24 : w.y + w.h + 6;
            this.roundRect(ctx, bx, by, tw, 20, 5);
            ctx.fillStyle = "#0284C7";
            ctx.fill();
            ctx.fillStyle = "#FFFFFF";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(label, bx + tw / 2, by + 10);
          }
        }
        ctx.restore();
      }
    }

    this._drawFooter(ctx, W, H, page?.name || "PAGE 1", settings);

    // Night-Mode Headlights-On Auto-Dimmer & Night-Vision Tint Overlay
    if (opts.nightMode) {
      const tint = settings.night_tint || "dim_only";
      const nightBr = Math.max(15, Math.min(85, Number(settings.night_brightness ?? 35)));
      const dimAlpha = Math.max(0.18, Math.min(0.72, 1.0 - nightBr / 100));
      ctx.save();
      if (tint === "red_cockpit") {
        ctx.fillStyle = `rgba(38, 4, 8, ${dimAlpha * 0.85})`;
      } else if (tint === "warm_amber") {
        ctx.fillStyle = `rgba(28, 14, 4, ${dimAlpha * 0.82})`;
      } else {
        ctx.fillStyle = `rgba(4, 6, 14, ${dimAlpha * 0.82})`;
      }
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    // Critical Safety Alert Banner Overlay
    const activeAlert = sim.evaluateAlerts(project.alerts);
    if (activeAlert) {
      const flash = activeAlert.flash_screen && Math.floor(now / 170) % 2 === 0;
      ctx.save();
      this.roundRect(ctx, 20, 12, W - 40, Math.min(58, H * 0.16), 10);
      ctx.fillStyle = flash ? "#EF4444" : activeAlert.severity === "critical" ? "#991B1B" : "#B45309";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#FEF08A";
      ctx.stroke();

      const meta = this.channelsById[activeAlert.channel] || { unit: "", decimals: 1 };
      const valStr = Number(activeAlert.value).toFixed(meta.decimals);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `900 ${W >= 600 ? 22 : 13}px Inter, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`⚠  ${activeAlert.name}:  ${valStr} ${meta.unit}  ⚠`, W / 2, 12 + Math.min(58, H * 0.16) / 2);
      ctx.restore();
    }
  }

  _drawBootPreview(ctx, W, H, project, bootPreview, now) {
    ctx.fillStyle = "#04060A";
    ctx.fillRect(0, 0, W, H);
    const pct = Math.max(0, Math.min(1, (now - bootPreview.startAt) / (bootPreview.endAt - bootPreview.startAt)));

    let drewMedia = false;
    if (bootPreview.media) {
      const rec = this.getOrLoadMedia(bootPreview.media);
      if (rec && rec.kind === "video" && rec.el.paused) {
        rec.el.currentTime = 0;
        rec.el.play().catch(() => {});
      }
      drewMedia = this.drawCoverMedia(ctx, rec, 0, 0, W, H);
    }

    if (!drewMedia) {
      const grad = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, W * 0.6);
      grad.addColorStop(0, "#24121A");
      grad.addColorStop(1, "#05070B");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = project.settings?.theme_accent || "#EF4444";
      ctx.font = `italic 900 ${W >= 600 ? 44 : 22}px Inter, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText((project.name || "TERMX WAGON DASH").toUpperCase(), W / 2, H / 2 - 18);
      ctx.fillStyle = "#94A3B8";
      ctx.font = `700 ${W >= 600 ? 15 : 11}px Inter, system-ui, sans-serif`;
      ctx.fillText("HOLLEY TERMINATOR X MAX · LINKING 1Mbps CAN BUS...", W / 2, H / 2 + 26);
    }

    ctx.fillStyle = "rgba(0,0,0,0.65)";
    ctx.fillRect(0, H - 36, W, 36);
    this.roundRect(ctx, 24, H - 22, W - 48, 8, 4);
    ctx.fillStyle = "#1E293B";
    ctx.fill();
    this.roundRect(ctx, 24, H - 22, (W - 48) * pct, 8, 4);
    ctx.fillStyle = project.settings?.theme_accent || "#EF4444";
    ctx.fill();
    ctx.fillStyle = "#E2E8F0";
    ctx.font = "800 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText("BOOT SEQUENCE PREVIEW (CLICK TO SKIP)", W - 26, H - 26);
  }

  _drawWidget(ctx, w, project, sim, settings, now, opts) {
    const meta = this.channelsById[w.channel] || { short: w.channel, unit: "", min: 0, max: 100, decimals: 1 };
    let val = sim.values[w.channel] ?? 0;

    // Key-On Needle Sweep Ceremony! Smoothly sweeps every gauge 0 -> MAX -> Live!
    if (opts.sweepFrac !== null && opts.sweepFrac !== undefined) {
      const f = opts.sweepFrac; // 0 -> 1 -> 0 sine bell
      if (meta.is_flag) {
        val = f > 0.15 ? 1 : 0; // Lamp test!
      } else {
        const wMin = w.min ?? meta.min;
        const wMax = w.max ?? meta.max;
        val = wMin + f * (wMax - wMin);
      }
    }
    const accent = w.color || settings.theme_accent || meta.default_color || "#38BDF8";

    ctx.save();
    // Round standalone bezel gauges draw their own metallic/recessed housing directly on carbon/walnut!
    if (w.type === "analog_dial") {
      this._drawAnalogDial(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "vintage_ivory") {
      this._drawVintageIvoryDial(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "muscle_69") {
      this._drawMuscle69Pod(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "autometer_white") {
      this._drawAutoMeterWhite(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "ribbon_sweep") {
      this._drawRibbonSweep(ctx, w, meta, val, accent, settings, sim);
      ctx.restore();
      return;
    }
    if (w.type === "vintage_pod") {
      this._drawVintageMiniPod(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "gnx_square") {
      this._drawSquare80sPod(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "gauge_3d_chrono") {
      this._draw3DChronoDial(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "gauge_3d_turbine") {
      this._draw3DTurbineGauge(ctx, w, meta, val, accent, settings, now);
      ctx.restore();
      return;
    }
    if (w.type === "gauge_3d_bar") {
      this._draw3DExtrudedBar(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "gauge_3d_pod") {
      this._draw3DExtrudedPod(ctx, w, meta, val, sim.peaks[w.channel] ?? val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "mustang_65") {
      this._drawMustang65(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "mustang_fox") {
      this._drawMustangFox(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "mustang_cobra") {
      this._drawMustangCobra(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "mustang_s550") {
      this._drawMustangS550(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "knight_kitt") {
      this._drawKnightKittVfd(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "retro_nixie") {
      this._drawRetroNixieTube(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "retro_drum") {
      this._drawRetroRevolvingDrum(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "retro_aircraft") {
      this._drawRetroAircraftP51(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "retro_vfd_80s") {
      this._drawRetroVfd80s(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "retro_gto") {
      this._drawRetroGtoHood(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "g_meter") {
      this._drawGForceMeter(ctx, w, sim.gforce, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "anim_pistons") {
      this._drawAnimPistons(ctx, w, meta, val, accent, settings, now);
      ctx.restore();
      return;
    }
    if (w.type === "anim_blower") {
      this._drawAnimBlower(ctx, w, meta, val, accent, settings, now);
      ctx.restore();
      return;
    }
    if (w.type === "anim_liquid_tank") {
      this._drawAnimLiquidTank(ctx, w, meta, val, sim.gforce, accent, settings, now);
      ctx.restore();
      return;
    }
    if (w.type === "logo_badge") {
      this._drawLogoBadge(ctx, w, accent, settings, opts.mediaLibrary || []);
      ctx.restore();
      return;
    }
    if (w.type === "touch_btn") {
      this._drawTouchButton(ctx, w, accent, settings, opts);
      ctx.restore();
      return;
    }
    if (w.type === "combo_lfa_ring") {
      this._drawComboLfaRing(ctx, w, sim, accent, settings, opts.sweepFrac);
      ctx.restore();
      return;
    }
    if (w.type === "combo_bugatti_chrono") {
      this._drawComboBugattiChrono(ctx, w, meta, val, sim, accent, settings, opts.sweepFrac);
      ctx.restore();
      return;
    }
    if (w.type === "combo_porsche_pod") {
      this._drawComboPorschePod(ctx, w, meta, val, sim, accent, settings, opts.sweepFrac);
      ctx.restore();
      return;
    }
    if (w.type === "combo_lambo_core") {
      this._drawComboLamboCore(ctx, w, sim, accent, settings, opts.sweepFrac);
      ctx.restore();
      return;
    }
    if (w.type === "rd_glass_dial") {
      this._drawRdGlassDial(ctx, w, meta, val, sim, accent, settings, opts.sweepFrac);
      ctx.restore();
      return;
    }
    if (w.type === "rd_center_shroud") {
      this._drawRdCenterShroud(ctx, w, meta, val, sim, accent, settings, opts.sweepFrac);
      ctx.restore();
      return;
    }
    if (w.type === "rd_gold_halo") {
      this._drawRdGoldHalo(ctx, w, meta, val, sim, accent, settings, opts.sweepFrac);
      ctx.restore();
      return;
    }
    if (w.type === "rd_center_hud") {
      this._drawRdCenterHud(ctx, w, sim, accent, settings, opts.sweepFrac);
      ctx.restore();
      return;
    }
    if (w.type === "rd_clean_stack") {
      this._drawRdCleanStack(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "carbon_diamond_dial") {
      this._drawCarbonDiamondDial(ctx, w, meta, val, accent, settings, opts.sweepFrac);
      ctx.restore();
      return;
    }
    if (w.type === "led_bar_slim") {
      this._drawLedBarSlim(ctx, w, meta, val, accent);
      ctx.restore();
      return;
    }
    if (w.type === "euro_analog_dial") {
      this._drawEuroAnalogDial(ctx, w, meta, val, sim, accent, settings, opts.sweepFrac);
      ctx.restore();
      return;
    }
    if (w.type === "vice_neon_dial") {
      this._drawViceNeonDial(ctx, w, meta, val, sim, accent, settings, opts.sweepFrac);
      ctx.restore();
      return;
    }
    if (w.type === "vice_stars_bar") {
      this._drawViceStarsBar(ctx, w, sim, accent);
      ctx.restore();
      return;
    }
    if (w.type === "vice_vert_bar") {
      this._drawViceVertBar(ctx, w, meta, val, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "vice_radar_rpm") {
      this._drawViceRadarRpm(ctx, w, sim, accent, opts.sweepFrac);
      ctx.restore();
      return;
    }
    if (w.type === "silver_purple_dial") {
      this._drawSilverPurpleDial(ctx, w, meta, val, accent, settings, opts.sweepFrac);
      ctx.restore();
      return;
    }
    if (w.type === "silver_hex_pod") {
      this._drawSilverHexPod(ctx, w, meta, val, accent);
      ctx.restore();
      return;
    }
    if (w.type === "supra_center_dial") {
      this._drawSupraCenterDial(ctx, w, meta, val, sim, accent, settings, opts.sweepFrac);
      ctx.restore();
      return;
    }
    if (w.type === "supra_dual_pod") {
      this._drawSupraDualPod(ctx, w, sim, accent, opts.sweepFrac);
      ctx.restore();
      return;
    }
    if (w.type === "vfd_curve_tach") {
      this._drawVfdCurveTach(ctx, w, sim, accent, opts.sweepFrac);
      ctx.restore();
      return;
    }
    if (w.type === "vfd_7seg_box") {
      this._drawVfd7SegBox(ctx, w, meta, val, accent);
      ctx.restore();
      return;
    }
    if (w.type === "vfd_vert_bar") {
      this._drawVfdVertBar(ctx, w, meta, val, accent);
      ctx.restore();
      return;
    }
    if (w.type === "neon_sign") {
      this._drawNeonSign(ctx, w, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "black_box") {
      this._drawBlackBox(ctx, w, sim, accent, settings);
      ctx.restore();
      return;
    }
    if (w.type === "drag_tree") {
      this._drawDragTree(ctx, w, sim, accent, now);
      ctx.restore();
      return;
    }

    // Hidden-until-lit Pop-Up Indicator (Turn Signals, High Beam, Warnings!)
    if (w.type === "status_pill" && w.popup_only && val <= 0.5) {
      if (opts.showBounds || w.id === opts.selectedWidgetId) {
        ctx.save();
        ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
        ctx.setLineDash([4, 4]);
        this.roundRect(ctx, w.x, w.y, w.w, w.h, 12);
        ctx.stroke();
        ctx.fillStyle = "rgba(148, 163, 184, 0.45)";
        ctx.font = "700 9.5px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`(POP-UP: ${(w.label || meta.short).toUpperCase()})`, w.x + w.w / 2, w.y + w.h / 2);
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    const isLitPill = w.type === "status_pill" && val > 0.5;
    if (w.type === "status_pill" && w.indicator_style) {
      this._drawReplicaIndicator(ctx, w, val, accent);
      ctx.restore();
      return;
    }
    if (w.type === "status_pill" && w.popup_only && isLitPill) {
      this._drawPopupOemIndicator(ctx, w, val, accent);
      ctx.restore();
      return;
    }
    if (!w.borderless) {
      this._drawCardHousing(ctx, w, settings, accent, isLitPill);
    }

    if (w.type === "shift_bar") {
      this._drawShiftBar(ctx, w, project.shift_light, sim.values.rpm || 0, now);
    } else if (w.type === "swept_tach") {
      this._drawSweptTach(ctx, w, meta, val, accent, settings, now);
    } else if (w.type === "semi_gauge") {
      this._drawSemiGauge(ctx, w, meta, val, accent, settings);
    } else if (w.type === "arc_gauge") {
      this._drawArcGauge(ctx, w, meta, val, accent, settings);
    } else if (w.type === "bar_gauge") {
      this._drawBarGauge(ctx, w, meta, val, accent, settings);
    } else if (w.type === "chart") {
      this._drawChart(ctx, w, meta, val, sim.history[w.channel] || [], accent);
    } else if (w.type === "status_pill") {
      this._drawPill(ctx, w, val);
    } else if (w.type === "drag_timer") {
      this._drawDragTimer(ctx, w, sim.drag, accent);
    } else if (w.type === "dual_compare") {
      this._drawDualCompare(ctx, w, meta, val, sim.values[w.secondary_channel] ?? 0, accent);
    } else if (w.type === "media_video") {
      this._drawMediaWidget(ctx, w, project, opts.mediaLibrary || [], accent);
    } else {
      this._drawDigital(ctx, w, meta, val, sim.peaks[w.channel] ?? val, accent, settings);
    }

    ctx.restore();
  }

  /* ==================== 1. PHOTOREALISTIC CLASSIC ANALOG DIAL ==================== */
  _drawAnalogDial(ctx, w, meta, val, accent, settings) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.max(36, Math.min(w.w, w.h) / 2 - 4);
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const redline = w.redline ?? max * 0.85;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const startA = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const endA = startA + sweep;
    const needleA = startA + pct * sweep;

    // Outer drop shadow
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.75)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = "#090C12";
    ctx.fill();
    ctx.restore();

    // Brushed metallic / custom bezel ring
    const bezelBase = w.bezel_color || settings.theme_bezel || "#94A3B8";
    const bezelG = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    bezelG.addColorStop(0, "#F8FAFC");
    bezelG.addColorStop(0.28, bezelBase);
    bezelG.addColorStop(0.55, "#1E293B");
    bezelG.addColorStop(0.82, bezelBase);
    bezelG.addColorStop(1, "#334155");
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = bezelG;
    ctx.fill();

    // Inner dial face (supports custom per-gauge face color, e.g. vintage white, carbon black, navy!)
    const faceR = R * 0.90;
    const faceG = ctx.createRadialGradient(cx, cy - faceR * 0.2, faceR * 0.08, cx, cy, faceR);
    if (w.bg_color) {
      faceG.addColorStop(0, w.bg_color);
      faceG.addColorStop(0.78, w.bg_color);
      faceG.addColorStop(1, "#04060A");
    } else {
      faceG.addColorStop(0, "#1E2534");
      faceG.addColorStop(0.7, "#0B0F17");
      faceG.addColorStop(1, "#04060A");
    }
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.fillStyle = faceG;
    ctx.fill();

    // Glowing backlit perimeter accent halo
    ctx.beginPath();
    ctx.arc(cx, cy, faceR * 0.95, startA, needleA);
    ctx.strokeStyle = accent + "88";
    ctx.lineWidth = Math.max(3, R * 0.045);
    ctx.shadowColor = accent;
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Redline wedge arc
    const redCol = w.redline_color || "#EF4444";
    if (redline < max) {
      const redStart = startA + Math.max(0, (redline - min) / (max - min)) * sweep;
      ctx.beginPath();
      ctx.arc(cx, cy, faceR * 0.87, redStart, endA);
      ctx.strokeStyle = redCol;
      ctx.lineWidth = Math.max(4, R * 0.06);
      ctx.stroke();
    }

    // Crisp major & minor tick marks + scale numbers!
    const isRpm = w.channel === "rpm";
    const isFuel = w.channel === "fuel_level";
    const majorCount = isFuel ? 4 : R >= 90 ? 8 : 5;
    const subDiv = R >= 90 ? 4 : 2;
    const totalTicks = majorCount * subDiv;
    const tickCol = w.tick_color || settings.theme_text || "#F8FAFC";

    for (let i = 0; i <= totalTicks; i++) {
      const tFrac = i / totalTicks;
      const a = startA + tFrac * sweep;
      const isMajor = i % subDiv === 0;
      const tickVal = min + tFrac * (max - min);
      const inRed = tickVal >= redline && redline < max;

      const rOut = faceR * 0.90;
      const rIn = faceR * (isMajor ? 0.74 : 0.82);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      ctx.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
      ctx.strokeStyle = inRed ? redCol : isMajor ? tickCol : "rgba(148,163,184,0.55)";
      ctx.lineWidth = isMajor ? Math.max(1.8, R * 0.022) : 1;
      ctx.stroke();

      if (isMajor && R >= 58) {
        let numTxt = "";
        if (isFuel) {
          numTxt = ["E", "¼", "½", "¾", "F"][Math.round(tFrac * 4)] || "";
        } else if (isRpm) {
          numTxt = String(Math.round(tickVal / 1000));
        } else {
          numTxt = Math.abs(max - min) <= 20 ? tickVal.toFixed(0) : String(Math.round(tickVal));
        }
        const rNum = faceR * 0.58;
        ctx.fillStyle = inRed ? redCol : tickCol;
        ctx.font = `800 ${Math.max(8, Math.round(R * 0.135))}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(numTxt, cx + Math.cos(a) * rNum, cy + Math.sin(a) * rNum);
      }
    }

    // Dial Label above center
    ctx.fillStyle = accent;
    ctx.font = `800 ${Math.max(8, Math.round(R * 0.11))}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((w.label || meta.short).toUpperCase(), cx, cy - faceR * 0.25);

    // Recessed mini digital OLED window tucked cleanly in bottom opening between 0 and max ticks
    const winW = faceR * 0.64;
    const winH = Math.max(16, faceR * 0.24);
    const winY = cy + faceR * 0.48;
    this.roundRect(ctx, cx - winW / 2, winY, winW, winH, 5);
    ctx.fillStyle = "#05070B";
    ctx.fill();
    ctx.strokeStyle = "rgba(148,163,184,0.28)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = w.text_color || settings.theme_text || "#F8FAFC";
    ctx.font = `900 ${Math.max(11, Math.round(winH * 0.66))}px Cascadia Code, Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(this.fmtValue(w.channel, val), cx, winY + winH / 2 + 1);

    // 3D Tapered Glowing Needle
    const needleCol = w.needle_color || settings.theme_needle || "#EF4444";
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleA);
    ctx.shadowColor = needleCol;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(-faceR * 0.18, -Math.max(2.5, R * 0.032));
    ctx.lineTo(faceR * 0.84, 0);
    ctx.lineTo(-faceR * 0.18, Math.max(2.5, R * 0.032));
    ctx.closePath();
    ctx.fillStyle = needleCol;
    ctx.fill();
    // Bright needle spine highlight
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(faceR * 0.78, 0);
    ctx.strokeStyle = "rgba(255,255,255,0.65)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // Machined metallic center hub cap
    const capR = Math.max(7, R * 0.12);
    const capG = ctx.createRadialGradient(cx - capR * 0.3, cy - capR * 0.3, 1, cx, cy, capR);
    capG.addColorStop(0, "#F8FAFC");
    capG.addColorStop(0.5, "#64748B");
    capG.addColorStop(1, "#0F172A");
    ctx.beginPath();
    ctx.arc(cx, cy, capR, 0, Math.PI * 2);
    ctx.fillStyle = capG;
    ctx.fill();
  }

  /* ==================== OLD-SCHOOL 1: 1950s–60s VINTAGE CREAM / IVORY DIAL ==================== */
  _drawVintageIvoryDial(ctx, w, meta, val, accent, settings) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.max(36, Math.min(w.w, w.h) / 2 - 4);
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const redline = w.redline ?? max * 0.85;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const startA = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const endA = startA + sweep;
    const needleA = startA + pct * sweep;

    // Deep drop shadow
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.75)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = "#18181B";
    ctx.fill();
    ctx.restore();

    // Double-stepped mirror chrome bezel
    const bezelBase = w.bezel_color || "#E4E4E7";
    const chromeG = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    chromeG.addColorStop(0, "#FFFFFF");
    chromeG.addColorStop(0.28, bezelBase);
    chromeG.addColorStop(0.52, "#52525B");
    chromeG.addColorStop(0.76, "#FAFAFA");
    chromeG.addColorStop(1, "#3F3F46");
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = chromeG;
    ctx.fill();

    // Inner dark brass step ring
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.90, 0, Math.PI * 2);
    ctx.fillStyle = "#27272A";
    ctx.fill();

    // Warm antique cream / ivory dial face (or custom bg_color!)
    const faceR = R * 0.86;
    const faceCol = w.bg_color || "#F4E9D2";
    const faceG = ctx.createRadialGradient(cx, cy - faceR * 0.15, faceR * 0.1, cx, cy, faceR);
    faceG.addColorStop(0, faceCol);
    faceG.addColorStop(0.75, faceCol);
    faceG.addColorStop(1, "#B8A47E");
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.fillStyle = faceG;
    ctx.fill();

    // Classic art-deco concentric inner ring
    ctx.beginPath();
    ctx.arc(cx, cy, faceR * 0.72, startA, endA);
    ctx.strokeStyle = "rgba(30, 22, 14, 0.32)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Redline stripe
    const redCol = w.redline_color || "#B91C1C";
    if (redline < max) {
      const rs = startA + Math.max(0, (redline - min) / (max - min)) * sweep;
      ctx.beginPath();
      ctx.arc(cx, cy, faceR * 0.88, rs, endA);
      ctx.strokeStyle = redCol;
      ctx.lineWidth = Math.max(4, R * 0.055);
      ctx.stroke();
    }

    // Classic serif/bold black ticks & numbers
    const isRpm = w.channel === "rpm";
    const isFuel = w.channel === "fuel_level";
    const majorCount = isFuel ? 4 : R >= 90 ? 8 : 5;
    const subDiv = R >= 90 ? 4 : 2;
    const total = majorCount * subDiv;
    const tickCol = w.tick_color || "#1C1917";

    for (let i = 0; i <= total; i++) {
      const f = i / total;
      const a = startA + f * sweep;
      const isMaj = i % subDiv === 0;
      const tv = min + f * (max - min);
      const inRed = tv >= redline && redline < max;
      const rOut = faceR * 0.91;
      const rIn = faceR * (isMaj ? 0.74 : 0.83);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      ctx.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
      ctx.strokeStyle = inRed ? redCol : tickCol;
      ctx.lineWidth = isMaj ? Math.max(2, R * 0.024) : 1;
      ctx.stroke();

      if (isMaj && R >= 56) {
        const txt = isFuel
          ? ["E", "¼", "½", "¾", "F"][Math.round(f * 4)] || ""
          : isRpm
          ? String(Math.round(tv / 1000))
          : String(Math.round(tv));
        const rNum = faceR * 0.56;
        ctx.fillStyle = inRed ? redCol : tickCol;
        ctx.font = `bold ${Math.max(9, Math.round(R * 0.145))}px Georgia, "Times New Roman", serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(txt, cx + Math.cos(a) * rNum, cy + Math.sin(a) * rNum);
      }
    }

    // Classic italic script-style label cleanly above center cap
    ctx.fillStyle = "#57534E";
    ctx.font = `italic bold ${Math.max(8, Math.round(R * 0.105))}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((w.label || meta.short).toUpperCase(), cx, cy - faceR * 0.34);

    // Vintage mechanical rolling-drum readout window at bottom
    const winW = faceR * 0.58;
    const winH = Math.max(15, faceR * 0.22);
    const winY = cy + faceR * 0.48;
    this.roundRect(ctx, cx - winW / 2, winY, winW, winH, 3);
    ctx.fillStyle = "#1C1917";
    ctx.fill();
    ctx.strokeStyle = "#78716C";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = w.text_color || "#FEF3C7";
    ctx.font = `bold ${Math.max(10, Math.round(winH * 0.68))}px "Courier New", monospace`;
    ctx.fillText(this.fmtValue(w.channel, val), cx, winY + winH / 2 + 1);

    // Classic Dagger / Sword Needle with counterweight teardrop
    const needleCol = w.needle_color || "#B91C1C";
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleA);
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    ctx.beginPath();
    ctx.moveTo(-faceR * 0.24, -Math.max(3, R * 0.038));
    ctx.lineTo(faceR * 0.12, -Math.max(4, R * 0.048));
    ctx.lineTo(faceR * 0.84, 0);
    ctx.lineTo(faceR * 0.12, Math.max(4, R * 0.048));
    ctx.lineTo(-faceR * 0.24, Math.max(3, R * 0.038));
    ctx.closePath();
    ctx.fillStyle = needleCol;
    ctx.fill();
    ctx.restore();

    // Brass / chrome center cap
    const capR = Math.max(7, R * 0.125);
    const capG = ctx.createRadialGradient(cx - capR * 0.3, cy - capR * 0.3, 1, cx, cy, capR);
    capG.addColorStop(0, "#FEF9C3");
    capG.addColorStop(0.55, "#CA8A04");
    capG.addColorStop(1, "#422006");
    ctx.beginPath();
    ctx.arc(cx, cy, capR, 0, Math.PI * 2);
    ctx.fillStyle = capG;
    ctx.fill();
  }

  /* ==================== OLD-SCHOOL 2: 1969 MUSCLE CAR DEEP-DISH POD ==================== */
  _drawMuscle69Pod(ctx, w, meta, val, accent, settings) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.max(36, Math.min(w.w, w.h) / 2 - 4);
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const redline = w.redline ?? max * 0.85;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const startA = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const endA = startA + sweep;
    const needleA = startA + pct * sweep;

    // Deep-dish matte black tunnel rim
    const bezelBase = w.bezel_color || "#D4D4D8";
    const rimG = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    rimG.addColorStop(0, bezelBase);
    rimG.addColorStop(0.4, "#27272A");
    rimG.addColorStop(0.75, bezelBase);
    rimG.addColorStop(1, "#09090B");
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = rimG;
    ctx.fill();

    // Recessed deep-dish tunnel walls
    const tunnelG = ctx.createRadialGradient(cx, cy, R * 0.72, cx, cy, R * 0.94);
    tunnelG.addColorStop(0, "#050708");
    tunnelG.addColorStop(0.7, "#1F2429");
    tunnelG.addColorStop(1, "#090A0D");
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.93, 0, Math.PI * 2);
    ctx.fillStyle = tunnelG;
    ctx.fill();

    // Matte-black muscle dial face with iconic 69 GM seafoam-green bulb perimeter glow!
    const faceR = R * 0.82;
    const glowTint = w.tick_color || "#5EEAD4"; // Classic 1969 GM teal-green backlight!
    const faceG = ctx.createRadialGradient(cx, cy, faceR * 0.15, cx, cy, faceR);
    faceG.addColorStop(0, w.bg_color || "#0A0C0E");
    faceG.addColorStop(0.82, w.bg_color || "#0D1214");
    faceG.addColorStop(1, glowTint + "30");
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.fillStyle = faceG;
    ctx.fill();

    // Redline hash wedge
    const redCol = w.redline_color || "#F97316";
    if (redline < max) {
      const rs = startA + Math.max(0, (redline - min) / (max - min)) * sweep;
      ctx.beginPath();
      ctx.arc(cx, cy, faceR * 0.86, rs, endA);
      ctx.strokeStyle = redCol;
      ctx.lineWidth = Math.max(6, R * 0.08);
      ctx.stroke();
    }

    // Thick 60s muscle block hashes & glowing teal/white numerals
    const isRpm = w.channel === "rpm";
    const isFuel = w.channel === "fuel_level";
    const majorCount = isFuel ? 4 : R >= 90 ? 8 : 5;
    const subDiv = R >= 90 ? 4 : 2;
    const total = majorCount * subDiv;

    for (let i = 0; i <= total; i++) {
      const f = i / total;
      const a = startA + f * sweep;
      const isMaj = i % subDiv === 0;
      const tv = min + f * (max - min);
      const inRed = tv >= redline && redline < max;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * faceR * (isMaj ? 0.72 : 0.82), cy + Math.sin(a) * faceR * (isMaj ? 0.72 : 0.82));
      ctx.lineTo(cx + Math.cos(a) * faceR * 0.93, cy + Math.sin(a) * faceR * 0.93);
      ctx.strokeStyle = inRed ? redCol : glowTint;
      ctx.lineWidth = isMaj ? Math.max(2.4, R * 0.028) : 1.2;
      ctx.stroke();

      if (isMaj && R >= 56) {
        const txt = isFuel
          ? ["E", "¼", "½", "¾", "F"][Math.round(f * 4)] || ""
          : isRpm
          ? String(Math.round(tv / 1000))
          : String(Math.round(tv));
        ctx.fillStyle = inRed ? redCol : glowTint;
        ctx.shadowColor = glowTint;
        ctx.shadowBlur = 5;
        ctx.font = `900 ${Math.max(9, Math.round(R * 0.14))}px Impact, "Arial Black", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(txt, cx + Math.cos(a) * faceR * 0.56, cy + Math.sin(a) * faceR * 0.56);
        ctx.shadowBlur = 0;
      }
    }

    ctx.fillStyle = glowTint;
    ctx.font = `800 ${Math.max(8, Math.round(R * 0.105))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((w.label || meta.short).toUpperCase(), cx, cy - faceR * 0.39);

    // Classic blunt-tip Chevelle SS orange-red needle!
    const needleCol = w.needle_color || "#FF4D1A";
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleA);
    ctx.shadowColor = needleCol;
    ctx.shadowBlur = 10;
    ctx.fillStyle = needleCol;
    ctx.fillRect(0, -Math.max(2.5, R * 0.032), faceR * 0.84, Math.max(5, R * 0.064));
    ctx.restore();

    // Huge iconic 69 Camaro/Chevelle brushed-steel center cone cap with digital readout inside!
    const capR = Math.max(16, R * 0.26);
    const capG = ctx.createRadialGradient(cx - capR * 0.35, cy - capR * 0.35, 2, cx, cy, capR);
    capG.addColorStop(0, "#52525B");
    capG.addColorStop(0.55, "#18181B");
    capG.addColorStop(1, "#09090B");
    ctx.beginPath();
    ctx.arc(cx, cy, capR, 0, Math.PI * 2);
    ctx.fillStyle = capG;
    ctx.fill();
    ctx.strokeStyle = bezelBase;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = w.text_color || "#F8FAFC";
    ctx.font = `900 ${Math.max(10, Math.round(capR * 0.62))}px Cascadia Code, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(this.fmtValue(w.channel, val), cx, cy + 1);
  }

  /* ==================== OLD-SCHOOL 3: AUTOMETER PRO-COMP WHITE FACE ==================== */
  _drawAutoMeterWhite(ctx, w, meta, val, accent, settings) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.max(36, Math.min(w.w, w.h) / 2 - 4);
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const redline = w.redline ?? max * 0.85;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const startA = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const endA = startA + sweep;
    const needleA = startA + pct * sweep;

    // Satin black Pro-Comp stepped outer bezel
    const bezelBase = w.bezel_color || "#18181B";
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = bezelBase;
    ctx.fill();
    ctx.strokeStyle = "#52525B";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Brushed silver-white Ultra-Lite face!
    const faceR = R * 0.88;
    const faceBase = w.bg_color || "#EEF2F6";
    const faceG = ctx.createRadialGradient(cx, cy - faceR * 0.25, faceR * 0.05, cx, cy, faceR);
    faceG.addColorStop(0, "#FFFFFF");
    faceG.addColorStop(0.75, faceBase);
    faceG.addColorStop(1, "#CBD5E1");
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.fillStyle = faceG;
    ctx.fill();

    // Redline stripe
    const redCol = w.redline_color || "#DC2626";
    if (redline < max) {
      const rs = startA + Math.max(0, (redline - min) / (max - min)) * sweep;
      ctx.beginPath();
      ctx.arc(cx, cy, faceR * 0.88, rs, endA);
      ctx.strokeStyle = redCol;
      ctx.lineWidth = Math.max(5, R * 0.065);
      ctx.stroke();
    }

    const isRpm = w.channel === "rpm";
    const isFuel = w.channel === "fuel_level";
    const majorCount = isFuel ? 4 : R >= 90 ? 8 : 5;
    const subDiv = R >= 90 ? 4 : 2;
    const total = majorCount * subDiv;
    const tickCol = w.tick_color || "#0F172A";

    for (let i = 0; i <= total; i++) {
      const f = i / total;
      const a = startA + f * sweep;
      const isMaj = i % subDiv === 0;
      const tv = min + f * (max - min);
      const inRed = tv >= redline && redline < max;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * faceR * (isMaj ? 0.72 : 0.82), cy + Math.sin(a) * faceR * (isMaj ? 0.72 : 0.82));
      ctx.lineTo(cx + Math.cos(a) * faceR * 0.92, cy + Math.sin(a) * faceR * 0.92);
      ctx.strokeStyle = inRed ? redCol : tickCol;
      ctx.lineWidth = isMaj ? Math.max(2.4, R * 0.028) : 1.1;
      ctx.stroke();

      if (isMaj && R >= 56) {
        const txt = isFuel
          ? ["E", "¼", "½", "¾", "F"][Math.round(f * 4)] || ""
          : isRpm
          ? String(Math.round(tv / 1000))
          : String(Math.round(tv));
        ctx.fillStyle = inRed ? redCol : tickCol;
        ctx.font = `italic 900 ${Math.max(9, Math.round(R * 0.145))}px Inter, "Arial Black", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(txt, cx + Math.cos(a) * faceR * 0.56, cy + Math.sin(a) * faceR * 0.56);
      }
    }

    // Pro-Comp badge cleanly above center cap
    ctx.fillStyle = "#0F172A";
    ctx.font = `900 ${Math.max(8, Math.round(R * 0.105))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((w.label || meta.short).toUpperCase(), cx, cy - faceR * 0.34);

    const winW = faceR * 0.60;
    const winH = Math.max(15, faceR * 0.22);
    const winY = cy + faceR * 0.48;
    this.roundRect(ctx, cx - winW / 2, winY, winW, winH, 4);
    ctx.fillStyle = "#0F172A";
    ctx.fill();
    ctx.fillStyle = w.text_color || "#F8FAFC";
    ctx.font = `900 ${Math.max(10, Math.round(winH * 0.66))}px Cascadia Code, monospace`;
    ctx.fillText(this.fmtValue(w.channel, val), cx, winY + winH / 2 + 1);

    // Iconic fat fluorescent red-orange AutoMeter race needle!
    const needleCol = w.needle_color || "#FF3B00";
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleA);
    ctx.beginPath();
    ctx.moveTo(-faceR * 0.2, -Math.max(3.5, R * 0.044));
    ctx.lineTo(faceR * 0.85, -1.5);
    ctx.lineTo(faceR * 0.85, 1.5);
    ctx.lineTo(-faceR * 0.2, Math.max(3.5, R * 0.044));
    ctx.closePath();
    ctx.fillStyle = needleCol;
    ctx.fill();
    ctx.restore();

    // Brushed aluminum Pro-Comp center cap
    const capR = Math.max(8, R * 0.14);
    const capG = ctx.createRadialGradient(cx - capR * 0.3, cy - capR * 0.3, 1, cx, cy, capR);
    capG.addColorStop(0, "#FFFFFF");
    capG.addColorStop(0.6, "#94A3B8");
    capG.addColorStop(1, "#334155");
    ctx.beginPath();
    ctx.arc(cx, cy, capR, 0, Math.PI * 2);
    ctx.fillStyle = capG;
    ctx.fill();
  }

  /* ==================== OLD-SCHOOL 4: 1960s WAGON HORIZONTAL RIBBON SWEEP SPEEDO ==================== */
  _drawRibbonSweep(ctx, w, meta, val, accent, settings, sim) {
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const bezelCol = w.bezel_color || "#D4D4D8";
    const needleCol = w.needle_color || "#EF4444";
    const tickCol = w.tick_color || "#FEF3C7";

    // Classic wide chrome-hooded rectangular instrument housing
    this.roundRect(ctx, w.x, w.y, w.w, w.h, 12);
    const bgG = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.h);
    bgG.addColorStop(0, w.bg_color || "#0D1014");
    bgG.addColorStop(1, "#1A1F28");
    ctx.fillStyle = bgG;
    ctx.fill();

    const chromeRim = ctx.createLinearGradient(w.x, w.y, w.x + w.w, w.y + w.h);
    chromeRim.addColorStop(0, "#FFFFFF");
    chromeRim.addColorStop(0.35, bezelCol);
    chromeRim.addColorStop(0.65, "#3F3F46");
    chromeRim.addColorStop(1, "#FAFAFA");
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = chromeRim;
    ctx.stroke();

    // Recessed ribbon track window
    const padX = 22;
    const trackX = w.x + padX;
    const trackW = w.w - padX * 2;
    const trackY = w.y + Math.max(28, w.h * 0.36);
    const trackH = Math.max(14, w.h * 0.24);

    this.roundRect(ctx, trackX, trackY, trackW, trackH, 4);
    ctx.fillStyle = "#06080B";
    ctx.fill();
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Glowing rolling red-orange ribbon bar sweeping left -> right!
    if (pct > 0.005) {
      const rw = Math.max(4, trackW * pct);
      this.roundRect(ctx, trackX + 1, trackY + 1, rw - 2, trackH - 2, 3);
      const ribG = ctx.createLinearGradient(trackX, trackY, trackX, trackY + trackH);
      ribG.addColorStop(0, "#FDBA74");
      ribG.addColorStop(0.45, needleCol);
      ribG.addColorStop(1, "#7F1D1D");
      ctx.fillStyle = ribG;
      ctx.shadowColor = needleCol;
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowBlur = 0;

      // Vertical glowing pointer bar at leading edge
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(trackX + rw - 2, trackY - 5, 3, trackH + 10);
    }

    // Printed vintage horizontal scale ticks & numbers above ribbon
    const isFuel = w.channel === "fuel_level";
    const steps = isFuel ? 4 : Math.min(8, Math.max(5, Math.floor(trackW / 65)));
    for (let i = 0; i <= steps * 2; i++) {
      const f = i / (steps * 2);
      const x = trackX + f * trackW;
      const isMaj = i % 2 === 0;
      ctx.beginPath();
      ctx.moveTo(x, trackY - 2);
      ctx.lineTo(x, trackY - (isMaj ? 10 : 5));
      ctx.strokeStyle = tickCol;
      ctx.lineWidth = isMaj ? 2 : 1;
      ctx.stroke();

      if (isMaj) {
        const tv = min + f * (max - min);
        const txt = isFuel ? ["E", "¼", "½", "¾", "F"][Math.round(f * 4)] : String(Math.round(tv));
        ctx.fillStyle = tickCol;
        ctx.font = `900 ${Math.min(15, Math.max(10, w.h * 0.14))}px Georgia, serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillText(txt, x, trackY - 12);
      }
    }

    // Bottom row: Vintage Label + Mechanical Rolling-Drum Odometer / Readout!
    const botY = trackY + trackH + (w.y + w.h - (trackY + trackH)) / 2;
    ctx.fillStyle = accent;
    ctx.font = `italic 800 ${Math.min(13, w.h * 0.13)}px Georgia, serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText((w.label || meta.short).toUpperCase(), trackX, botY);

    // Classic mechanical rolling-drum odometer digits!
    const drumStr = w.channel === "vss"
      ? `ODO ${String(Math.floor(42100 + (sim?.values?.trip_miles || 42))).padStart(6, "0")}  ·  ${this.fmtValue(w.channel, val)} ${meta.unit}`
      : `${this.fmtValue(w.channel, val)} ${meta.unit}`;
    ctx.fillStyle = w.text_color || "#FEF3C7";
    ctx.font = `900 ${Math.min(16, Math.max(11, w.h * 0.16))}px "Courier New", monospace`;
    ctx.textAlign = "right";
    ctx.fillText(drumStr, trackX + trackW, botY);
  }

  /* ==================== OLD-SCHOOL 5: VINTAGE 120° AUXILIARY MINI-POD (FUEL/OIL/WATER/VOLTS) ==================== */
  _drawVintageMiniPod(ctx, w, meta, val, accent, settings) {
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const bezelCol = w.bezel_color || "#D4D4D8";
    const tickCol = w.tick_color || "#FEF3C7";
    const needleCol = w.needle_color || "#EF4444";

    // Classic vintage square-rounded chrome pod
    this.roundRect(ctx, w.x, w.y, w.w, w.h, 12);
    const bgG = ctx.createRadialGradient(w.x + w.w / 2, w.y + w.h * 0.3, 6, w.x + w.w / 2, w.y + w.h * 0.5, w.w * 0.75);
    bgG.addColorStop(0, w.bg_color || "#181C22");
    bgG.addColorStop(1, "#06080B");
    ctx.fillStyle = bgG;
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = bezelCol;
    ctx.stroke();

    // Bottom-pivot 100° fan sweep (fits E/F and C/H cleanly inside chrome pod frame!)
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h * 0.90;
    const R = Math.min(w.w * 0.44, w.h * 0.62);
    const startA = -Math.PI * 0.77;
    const endA = -Math.PI * 0.23;
    const needleA = startA + pct * (endA - startA);

    // Vintage arc line
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.86, startA, endA);
    ctx.strokeStyle = tickCol + "66";
    ctx.lineWidth = 2;
    ctx.stroke();

    // 5 vintage ticks + E/1/2/F or C/H or numeric labels
    const isFuel = w.channel === "fuel_level";
    const isTemp = w.channel === "clt" || w.channel === "trans_temp";
    for (let i = 0; i <= 4; i++) {
      const f = i / 4;
      const a = startA + f * (endA - startA);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * R * 0.76, cy + Math.sin(a) * R * 0.76);
      ctx.lineTo(cx + Math.cos(a) * R * 0.92, cy + Math.sin(a) * R * 0.92);
      ctx.strokeStyle = (isFuel && i === 0) || (isTemp && i === 4) ? (w.redline_color || "#EF4444") : tickCol;
      ctx.lineWidth = i % 2 === 0 ? 2.2 : 1.2;
      ctx.stroke();

      if (i % 2 === 0) {
        let lbl = String(Math.round(min + f * (max - min)));
        if (isFuel) lbl = i === 0 ? "E" : i === 2 ? "½" : "F";
        else if (isTemp) lbl = i === 0 ? "C" : i === 2 ? "190" : "H";
        ctx.fillStyle = tickCol;
        ctx.font = `800 ${Math.max(9, Math.round(w.h * 0.12))}px Georgia, serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(lbl, cx + Math.cos(a) * R * 1.07, cy + Math.sin(a) * R * 1.07);
      }
    }

    // Label at top-center
    ctx.fillStyle = accent;
    ctx.font = `800 ${Math.max(9, Math.round(w.h * 0.115))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText((w.label || meta.short).toUpperCase(), cx, w.y + 6);

    // Classic slim fan needle
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleA);
    ctx.strokeStyle = needleCol;
    ctx.shadowColor = needleCol;
    ctx.shadowBlur = 8;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(R * 0.88, 0);
    ctx.stroke();
    ctx.restore();

    // Small value readout tucked at bottom-right
    ctx.fillStyle = w.text_color || "#F8FAFC";
    ctx.font = `900 ${Math.max(10, Math.round(w.h * 0.14))}px Cascadia Code, monospace`;
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText(this.fmtValue(w.channel, val), w.x + w.w - 8, w.y + w.h - 5);
  }

  /* ==================== OLD-SCHOOL 6: 1980s SQUARE-POD ANALOG (GNX / SQUAREBODY / G-BODY) ==================== */
  _drawSquare80sPod(ctx, w, meta, val, accent, settings) {
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const redline = w.redline ?? max * 0.85;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const bezelCol = w.bezel_color || "#52525B";
    const tickCol = w.tick_color || "#FDBA74"; // Iconic 80s GM/Ford amber-orange night-backlit ticks!
    const needleCol = w.needle_color || "#FF5500";

    // Chamfered 80s square instrument bezel
    this.roundRect(ctx, w.x, w.y, w.w, w.h, 6);
    ctx.fillStyle = w.bg_color || "#0A0A0C";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = bezelCol;
    ctx.stroke();

    // Inner recessed pinstripe
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 1;
    ctx.strokeRect(w.x + 5, w.y + 5, w.w - 10, w.h - 10);

    const cx = w.x + w.w / 2;
    const cy = w.y + w.h * 0.54;
    const R = Math.min(w.w, w.h) * 0.42;
    const startA = Math.PI * 0.78;
    const sweep = Math.PI * 1.44;
    const endA = startA + sweep;
    const needleA = startA + pct * sweep;

    // 80s crisp radial tick marks
    const steps = R >= 55 ? 16 : 8;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const a = startA + f * sweep;
      const isMaj = i % 2 === 0;
      const tv = min + f * (max - min);
      const inRed = tv >= redline && redline < max;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * R * (isMaj ? 0.72 : 0.82), cy + Math.sin(a) * R * (isMaj ? 0.72 : 0.82));
      ctx.lineTo(cx + Math.cos(a) * R * 0.96, cy + Math.sin(a) * R * 0.96);
      ctx.strokeStyle = inRed ? (w.redline_color || "#EF4444") : tickCol;
      ctx.lineWidth = isMaj ? 2.2 : 1.1;
      ctx.stroke();
    }

    // 80s boxy top-left label + top-right value
    ctx.fillStyle = tickCol;
    ctx.font = `900 ${Math.max(9, Math.round(w.h * 0.105))}px "Courier New", monospace`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText((w.label || meta.short).toUpperCase(), w.x + 10, w.y + 8);

    ctx.fillStyle = w.text_color || "#FFFFFF";
    ctx.textAlign = "right";
    ctx.fillText(this.fmtValue(w.channel, val), w.x + w.w - 10, w.y + 8);

    // Fluorescent 80s orange needle
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleA);
    ctx.fillStyle = needleCol;
    ctx.shadowColor = needleCol;
    ctx.shadowBlur = 8;
    ctx.fillRect(-R * 0.15, -2, R * 1.04, 4);
    ctx.restore();

    // Matte black 80s cap
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(5, R * 0.14), 0, Math.PI * 2);
    ctx.fillStyle = "#27272A";
    ctx.fill();
    ctx.strokeStyle = "#71717A";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  /* ==================== 3D GAUGE 1: 3D DEEP-WELL BILLET CHRONOMETER (SAPPHIRE DOME + NEEDLE SHADOW) ==================== */
  _draw3DChronoDial(ctx, w, meta, val, accent, settings) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.max(38, Math.min(w.w, w.h) / 2 - 5);
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const redline = w.redline ?? max * 0.85;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const startA = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const endA = startA + sweep;
    const needleA = startA + pct * sweep;

    const bezelCol = w.bezel_color || "#CBD5E1";
    const tickCol = w.tick_color || "#F8FAFC";
    const redCol = w.redline_color || "#EF4444";
    const needleCol = w.needle_color || "#FF2E2E";

    // 1. Heavy 3D ambient drop shadow under housing
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.88)";
    ctx.shadowBlur = 22;
    ctx.shadowOffsetX = 4;
    ctx.shadowOffsetY = 9;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = "#090B10";
    ctx.fill();
    ctx.restore();

    // 2. Outer 3D sloped CNC billet flange
    const outerG = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    outerG.addColorStop(0, "#FFFFFF");
    outerG.addColorStop(0.22, bezelCol);
    outerG.addColorStop(0.48, "#1E293B");
    outerG.addColorStop(0.75, bezelCol);
    outerG.addColorStop(1, "#0F172A");
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = outerG;
    ctx.fill();

    // 3. Second stepped metallic chamfer ring (reversed gradient creates real 3D ridge!)
    const midR = R * 0.91;
    const midG = ctx.createLinearGradient(cx + midR, cy + midR, cx - midR, cy - midR);
    midG.addColorStop(0, "#F8FAFC");
    midG.addColorStop(0.35, "#334155");
    midG.addColorStop(0.7, bezelCol);
    midG.addColorStop(1, "#090D16");
    ctx.beginPath();
    ctx.arc(cx, cy, midR, 0, Math.PI * 2);
    ctx.fillStyle = midG;
    ctx.fill();

    // 4. Deep recessed 3D inner barrel wall (cone illusion!)
    const barrelR = R * 0.85;
    const barrelG = ctx.createRadialGradient(cx + barrelR * 0.12, cy + barrelR * 0.16, barrelR * 0.62, cx, cy, barrelR);
    barrelG.addColorStop(0, w.bg_color || "#0B0F18");
    barrelG.addColorStop(0.78, "#1E293B");
    barrelG.addColorStop(0.92, "#06080D");
    barrelG.addColorStop(1, "#000000");
    ctx.beginPath();
    ctx.arc(cx, cy, barrelR, 0, Math.PI * 2);
    ctx.fillStyle = barrelG;
    ctx.fill();

    // 5. Recessed concave dial plate with subtle concentric lathe rings
    const faceR = R * 0.77;
    const faceG = ctx.createRadialGradient(cx, cy - faceR * 0.25, faceR * 0.05, cx, cy, faceR);
    if (w.bg_color) {
      faceG.addColorStop(0, w.bg_color);
      faceG.addColorStop(0.85, w.bg_color);
      faceG.addColorStop(1, "#04060A");
    } else {
      faceG.addColorStop(0, "#1C2434");
      faceG.addColorStop(0.65, "#0B1019");
      faceG.addColorStop(1, "#04060A");
    }
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.fillStyle = faceG;
    ctx.fill();

    // Concentric machined vinyl-grooves on face
    for (let r = faceR * 0.35; r < faceR * 0.92; r += 6) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,255,0.025)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Inner glowing 3D recessed LED trough arc
    ctx.beginPath();
    ctx.arc(cx, cy, faceR * 0.94, startA, needleA);
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(4, R * 0.05);
    ctx.shadowColor = accent;
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 3D Raised Redline Track
    if (redline < max) {
      const rs = startA + Math.max(0, (redline - min) / (max - min)) * sweep;
      ctx.beginPath();
      ctx.arc(cx, cy, faceR * 0.87, rs, endA);
      ctx.strokeStyle = redCol;
      ctx.lineWidth = Math.max(5, R * 0.065);
      ctx.stroke();
    }

    // 6. Raised 3D Embossed Metallic Tick Blocks & Numbers
    const isRpm = w.channel === "rpm";
    const isFuel = w.channel === "fuel_level";
    const majorCount = isFuel ? 4 : R >= 90 ? 8 : 5;
    const subDiv = R >= 90 ? 4 : 2;
    const total = majorCount * subDiv;
    for (let i = 0; i <= total; i++) {
      const f = i / total;
      const a = startA + f * sweep;
      const isMaj = i % subDiv === 0;
      const tv = min + f * (max - min);
      const inRed = tv >= redline && redline < max;

      // Shadow under raised tick
      if (isMaj) {
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * faceR * 0.72 + 1.5, cy + Math.sin(a) * faceR * 0.72 + 2);
        ctx.lineTo(cx + Math.cos(a) * faceR * 0.92 + 1.5, cy + Math.sin(a) * faceR * 0.92 + 2);
        ctx.strokeStyle = "rgba(0,0,0,0.75)";
        ctx.lineWidth = Math.max(3, R * 0.032);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * faceR * (isMaj ? 0.72 : 0.82), cy + Math.sin(a) * faceR * (isMaj ? 0.72 : 0.82));
      ctx.lineTo(cx + Math.cos(a) * faceR * 0.92, cy + Math.sin(a) * faceR * 0.92);
      ctx.strokeStyle = inRed ? redCol : isMaj ? tickCol : "rgba(148,163,184,0.5)";
      ctx.lineWidth = isMaj ? Math.max(2.6, R * 0.028) : 1;
      ctx.stroke();

      if (isMaj && R >= 58) {
        const txt = isFuel
          ? ["E", "¼", "½", "¾", "F"][Math.round(f * 4)] || ""
          : isRpm
          ? String(Math.round(tv / 1000))
          : String(Math.round(tv));
        const nx = cx + Math.cos(a) * faceR * 0.56;
        const ny = cy + Math.sin(a) * faceR * 0.56;
        ctx.font = `900 ${Math.max(9, Math.round(R * 0.135))}px Inter, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "rgba(0,0,0,0.85)";
        ctx.fillText(txt, nx + 1.5, ny + 2);
        ctx.fillStyle = inRed ? redCol : tickCol;
        ctx.fillText(txt, nx, ny);
      }
    }

    // Label + Recessed 3D beveled digital OLED window
    ctx.fillStyle = accent;
    ctx.font = `800 ${Math.max(8, Math.round(R * 0.105))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((w.label || meta.short).toUpperCase(), cx, cy - faceR * 0.34);

    const winW = faceR * 0.64;
    const winH = Math.max(16, faceR * 0.25);
    const winY = cy + faceR * 0.48;
    this.roundRect(ctx, cx - winW / 2, winY, winW, winH, 5);
    ctx.fillStyle = "#030508";
    ctx.fill();
    ctx.strokeStyle = bezelCol + "88";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = w.text_color || "#F8FAFC";
    ctx.font = `900 ${Math.max(11, Math.round(winH * 0.65))}px Cascadia Code, monospace`;
    ctx.fillText(this.fmtValue(w.channel, val), cx, winY + winH / 2 + 1);

    // 7. TRUE 3D FLOATING NEEDLE + REAL OFFSET CAST SHADOW ON DIAL FACE!
    ctx.save();
    ctx.translate(cx + 4, cy + 7);
    ctx.rotate(needleA);
    ctx.beginPath();
    ctx.moveTo(-faceR * 0.22, -Math.max(3, R * 0.038));
    ctx.lineTo(faceR * 0.86, 0);
    ctx.lineTo(-faceR * 0.22, Math.max(3, R * 0.038));
    ctx.closePath();
    ctx.fillStyle = "rgba(0,0,0,0.62)";
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleA);
    ctx.shadowColor = needleCol;
    ctx.shadowBlur = 12;
    // Upper lit facet of 3D needle blade
    ctx.beginPath();
    ctx.moveTo(-faceR * 0.22, -Math.max(3.2, R * 0.04));
    ctx.lineTo(faceR * 0.86, 0);
    ctx.lineTo(-faceR * 0.22, 0);
    ctx.closePath();
    ctx.fillStyle = needleCol;
    ctx.fill();
    // Lower shaded facet of 3D needle blade (gives real faceted 3D prism!)
    ctx.beginPath();
    ctx.moveTo(-faceR * 0.22, 0);
    ctx.lineTo(faceR * 0.86, 0);
    ctx.lineTo(-faceR * 0.22, Math.max(3.2, R * 0.04));
    ctx.closePath();
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fill();
    ctx.fillStyle = needleCol;
    ctx.globalAlpha = 0.72;
    ctx.fill();
    ctx.globalAlpha = 1;
    // White-hot ridge highlight
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(faceR * 0.82, 0);
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();

    // 8. 3D Machined Billet Center Boss Cap
    const capR = Math.max(9, R * 0.15);
    const capG = ctx.createRadialGradient(cx - capR * 0.35, cy - capR * 0.35, 1, cx, cy, capR);
    capG.addColorStop(0, "#FFFFFF");
    capG.addColorStop(0.42, bezelCol);
    capG.addColorStop(0.75, "#1E293B");
    capG.addColorStop(1, "#020617");
    ctx.beginPath();
    ctx.arc(cx, cy, capR, 0, Math.PI * 2);
    ctx.fillStyle = capG;
    ctx.fill();

    // 9. Curved Convex Sapphire Glass Dome Specular Glare!
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, barrelR - 1, 0, Math.PI * 2);
    ctx.clip();
    const glassG = ctx.createLinearGradient(cx - barrelR, cy - barrelR, cx + barrelR * 0.3, cy + barrelR * 0.15);
    glassG.addColorStop(0, "rgba(255,255,255,0.28)");
    glassG.addColorStop(0.45, "rgba(255,255,255,0.06)");
    glassG.addColorStop(0.50, "rgba(255,255,255,0.0)");
    ctx.beginPath();
    ctx.ellipse(cx - barrelR * 0.12, cy - barrelR * 0.42, barrelR * 0.92, barrelR * 0.56, -0.25, 0, Math.PI * 2);
    ctx.fillStyle = glassG;
    ctx.fill();
    ctx.restore();
  }

  /* ==================== 3D GAUGE 2: 3D TURBO / JET TURBINE GAUGE ==================== */
  _draw3DTurbineGauge(ctx, w, meta, val, accent, settings, now) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.max(38, Math.min(w.w, w.h) / 2 - 4);
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const bezelCol = w.bezel_color || "#64748B";

    // Heavy 3D turbine compressor housing
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.85)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = "#080B12";
    ctx.fill();
    ctx.restore();

    const rimG = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    rimG.addColorStop(0, "#E2E8F0");
    rimG.addColorStop(0.35, bezelCol);
    rimG.addColorStop(0.7, "#0F172A");
    rimG.addColorStop(1, bezelCol);
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = rimG;
    ctx.fill();

    // Deep dark intake housing
    const innerR = R * 0.88;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.fillStyle = w.bg_color || "#070B12";
    ctx.fill();

    // Spinning 3D Turbo Compressor Wheel Blades recessed behind the HUD! (Speed scales with boost/RPM!)
    const spinSpeed = 0.0006 + pct * 0.006;
    const spinA = (now * spinSpeed) % (Math.PI * 2);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, innerR * 0.82, 0, Math.PI * 2);
    ctx.clip();
    const blades = 10;
    for (let i = 0; i < blades; i++) {
      const a = spinA + (i / blades) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      const bladeG = ctx.createLinearGradient(0, -10, innerR * 0.8, 12);
      bladeG.addColorStop(0, "#475569");
      bladeG.addColorStop(0.5, "#1E293B");
      bladeG.addColorStop(1, "#0B1120");
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.quadraticCurveTo(innerR * 0.42, -16, innerR * 0.84, -4);
      ctx.lineTo(innerR * 0.84, 7);
      ctx.quadraticCurveTo(innerR * 0.38, -2, 0, 5);
      ctx.closePath();
      ctx.fillStyle = bladeG;
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // 3D Floating Glowing Segmented Power Ring
    const startA = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const segs = 28;
    for (let i = 0; i < segs; i++) {
      const f = i / segs;
      const a0 = startA + f * sweep;
      const a1 = a0 + (sweep / segs) * 0.72;
      const lit = pct >= (i + 0.3) / segs;
      const col = lit ? (f > 0.82 ? (w.redline_color || "#EF4444") : accent) : "rgba(30,41,59,0.55)";
      ctx.beginPath();
      ctx.arc(cx, cy, innerR * 0.86, a0, a1);
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(7, R * 0.12);
      if (lit) { ctx.shadowColor = col; ctx.shadowBlur = 12; }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // Floating 3D Center Hub Pod with Value
    const hubR = innerR * 0.56;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.85)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
    const hubG = ctx.createRadialGradient(cx, cy - hubR * 0.3, 4, cx, cy, hubR);
    hubG.addColorStop(0, "#1E293B");
    hubG.addColorStop(1, "#05070C");
    ctx.fillStyle = hubG;
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = w.text_color || "#FFFFFF";
    ctx.font = `italic 900 ${Math.max(16, Math.round(hubR * 0.62))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(this.fmtValue(w.channel, val), cx, cy - 3);

    ctx.fillStyle = accent;
    ctx.font = `800 ${Math.max(9, Math.round(hubR * 0.24))}px Inter, sans-serif`;
    ctx.fillText((w.label || meta.short).toUpperCase(), cx, cy + hubR * 0.48);

    // Curved glass glint across top
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.clip();
    const gl = ctx.createLinearGradient(cx, cy - innerR, cx, cy);
    gl.addColorStop(0, "rgba(255,255,255,0.22)");
    gl.addColorStop(1, "rgba(255,255,255,0)");
    ctx.beginPath();
    ctx.ellipse(cx, cy - innerR * 0.55, innerR * 0.85, innerR * 0.45, 0, 0, Math.PI * 2);
    ctx.fillStyle = gl;
    ctx.fill();
    ctx.restore();
  }

  /* ==================== 3D GAUGE 3: 3D EXTRUDED ISOMETRIC LED BLOCK BAR ==================== */
  _draw3DExtrudedBar(ctx, w, meta, val, accent, settings) {
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const redline = w.redline ?? max * 0.85;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const isFuel = w.channel === "fuel_level";

    // Deep 3D beveled tray housing
    this.roundRect(ctx, w.x, w.y, w.w, w.h, 11);
    const trayG = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.h);
    trayG.addColorStop(0, w.bg_color || "#182030");
    trayG.addColorStop(1, "#05070B");
    ctx.fillStyle = trayG;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = w.bezel_color || "#475569";
    ctx.stroke();

    // Header
    ctx.fillStyle = "#CBD5E1";
    ctx.font = "800 11px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText((isFuel ? "⛽ " : "") + (w.label || meta.short).toUpperCase(), w.x + 12, w.y + 7);

    ctx.fillStyle = w.text_color || "#FFFFFF";
    ctx.font = `italic 900 ${Math.max(14, Math.min(24, w.h * 0.34))}px Inter, sans-serif`;
    ctx.textAlign = "right";
    const sep = meta.unit === "%" ? "" : " ";
    ctx.fillText(`${this.fmtValue(w.channel, val)}${meta.unit ? sep + meta.unit : ""}`, w.x + w.w - 12, w.y + 4);

    // 3D Extruded Acrylic LED Cubes!
    const padX = 14;
    const barY = w.y + Math.max(28, w.h * 0.46);
    const barW = w.w - padX * 2;
    const barH = Math.max(12, w.h - (barY - w.y) - 12);
    const segs = Math.max(10, Math.min(30, Math.floor(barW / 18)));
    const gap = 5;
    const segW = (barW - gap * (segs - 1)) / segs;
    const depthX = 4;
    const depthY = 5;

    for (let i = 0; i < segs; i++) {
      const f = (i + 1) / segs;
      const segVal = min + f * (max - min);
      const lit = pct >= (i + 0.3) / segs;
      let col = "#1E293B";
      if (lit) {
        if (isFuel) col = pct < 0.2 ? "#EF4444" : pct < 0.35 ? "#F59E0B" : accent;
        else if (segVal >= redline) col = w.redline_color || "#EF4444";
        else if (f > 0.72) col = "#F59E0B";
        else col = accent;
      }

      const sx = w.x + padX + i * (segW + gap);
      const sy = barY;

      // Top 3D beveled face
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + depthX, sy - depthY);
      ctx.lineTo(sx + segW + depthX, sy - depthY);
      ctx.lineTo(sx + segW, sy);
      ctx.closePath();
      ctx.fillStyle = lit ? "#FFFFFF" : "#334155";
      ctx.globalAlpha = lit ? 0.65 : 0.4;
      ctx.fill();
      ctx.globalAlpha = 1;

      // Right 3D shaded side wall
      ctx.beginPath();
      ctx.moveTo(sx + segW, sy);
      ctx.lineTo(sx + segW + depthX, sy - depthY);
      ctx.lineTo(sx + segW + depthX, sy + barH - depthY);
      ctx.lineTo(sx + segW, sy + barH);
      ctx.closePath();
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fill();

      // Glowing Front Face
      ctx.fillStyle = col;
      if (lit) { ctx.shadowColor = col; ctx.shadowBlur = 10; }
      ctx.fillRect(sx, sy, segW, barH);
      ctx.shadowBlur = 0;
    }
  }

  /* ==================== 3D GAUGE 4: 3D EXTRUDED METALLIC DIGITAL POD ==================== */
  _draw3DExtrudedPod(ctx, w, meta, val, peak, accent, settings) {
    const bezelCol = w.bezel_color || "#94A3B8";
    // Deep drop shadow
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.85)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 7;
    this.roundRect(ctx, w.x, w.y, w.w, w.h, 12);
    ctx.fillStyle = "#080B12";
    ctx.fill();
    ctx.restore();

    // Thick 3D chamfered metallic outer frame
    this.roundRect(ctx, w.x, w.y, w.w, w.h, 12);
    const frameG = ctx.createLinearGradient(w.x, w.y, w.x + w.w, w.y + w.h);
    frameG.addColorStop(0, "#F8FAFC");
    frameG.addColorStop(0.3, bezelCol);
    frameG.addColorStop(0.65, "#1E293B");
    frameG.addColorStop(1, bezelCol);
    ctx.fillStyle = frameG;
    ctx.fill();

    // Recessed 3D inner OLED well
    const inset = 5;
    this.roundRect(ctx, w.x + inset, w.y + inset, w.w - inset * 2, w.h - inset * 2, 8);
    const wellG = ctx.createLinearGradient(w.x, w.y + inset, w.x, w.y + w.h - inset);
    wellG.addColorStop(0, "#030508");
    wellG.addColorStop(0.4, w.bg_color || "#0D131F");
    wellG.addColorStop(1, "#06090F");
    ctx.fillStyle = wellG;
    ctx.fill();

    // Glowing LED top edge bar
    ctx.fillStyle = accent;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 10;
    this.roundRect(ctx, w.x + 12, w.y + inset + 3, w.w - 24, 3, 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Label & Unit
    ctx.fillStyle = "#94A3B8";
    ctx.font = `800 ${w.h < 60 ? 9 : 10.5}px Inter, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText((w.label || meta.short).toUpperCase(), w.x + 12, w.y + inset + 10);

    if (meta.unit) {
      ctx.fillStyle = accent;
      ctx.textAlign = "right";
      ctx.fillText(meta.unit, w.x + w.w - 12, w.y + inset + 10);
    }

    // 3D Shadowed Floating Value Text
    const valStr = this.fmtValue(w.channel, val);
    const fsz = Math.max(15, Math.min(54, Math.min(w.h * 0.50, (w.w - 24) / Math.max(2.1, valStr.length * 0.62))));
    ctx.font = `italic 900 ${fsz}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(0,0,0,0.8)";
    ctx.fillText(valStr, w.x + w.w / 2 + 2, w.y + w.h * 0.59 + 3);
    ctx.fillStyle = w.text_color || "#FFFFFF";
    ctx.shadowColor = accent;
    ctx.shadowBlur = 8;
    ctx.fillText(valStr, w.x + w.w / 2, w.y + w.h * 0.59);
    ctx.shadowBlur = 0;

    // Curved glass diagonal shine overlay
    ctx.save();
    this.roundRect(ctx, w.x + inset, w.y + inset, w.w - inset * 2, w.h - inset * 2, 8);
    ctx.clip();
    const sheen = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.h * 0.55);
    sheen.addColorStop(0, "rgba(255,255,255,0.16)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(w.x + inset, w.y + inset, w.w - inset * 2, (w.h - inset * 2) * 0.45);
    ctx.restore();
  }

  /* ==================== OEM POP-UP TURN SIGNAL & HIGH BEAM ICONS (HIDDEN UNTIL LIT!) ==================== */
  _drawPopupOemIndicator(ctx, w, val, accent) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const ch = w.channel;

    // Glowing floating dark-halo pill behind icon so it pops cleanly over ANY background/woodgrain!
    this.roundRect(ctx, w.x, w.y, w.w, w.h, Math.min(14, w.h / 2));
    ctx.fillStyle = "rgba(5, 8, 14, 0.88)";
    ctx.shadowColor = accent;
    ctx.shadowBlur = 18;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = accent;
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.strokeStyle = accent;

    if (ch === "turn_left" || ch === "turn_right") {
      const dir = ch === "turn_left" ? -1 : 1;
      const aw = Math.min(w.w * 0.48, w.h * 1.15);
      const ah = Math.min(w.h * 0.62, 24);
      ctx.beginPath();
      ctx.moveTo(cx + dir * (aw * 0.55), cy);                    // Tip
      ctx.lineTo(cx + dir * (aw * 0.02), cy - ah * 0.55);        // Top barb
      ctx.lineTo(cx + dir * (aw * 0.02), cy - ah * 0.22);        // Top shaft
      ctx.lineTo(cx - dir * (aw * 0.52), cy - ah * 0.22);        // Back top
      ctx.lineTo(cx - dir * (aw * 0.52), cy + ah * 0.22);        // Back bottom
      ctx.lineTo(cx + dir * (aw * 0.02), cy + ah * 0.22);        // Bottom shaft
      ctx.lineTo(cx + dir * (aw * 0.02), cy + ah * 0.55);        // Bottom barb
      ctx.closePath();
      ctx.fill();
    } else if (ch === "high_beam") {
      // Iconic OEM Blue Headlight High-Beam Symbol (dome + 5 horizontal rays!)
      const r = Math.min(w.h * 0.34, 13);
      const dx = cx + r * 0.45;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(dx, cy, r, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.lineTo(dx - r * 0.25, cy + r);
      ctx.quadraticCurveTo(dx - r * 0.55, cy, dx - r * 0.25, cy - r);
      ctx.closePath();
      ctx.fill();
      // 5 bright beam rays pointing left
      for (let i = -2; i <= 2; i++) {
        const ry = cy + i * (r * 0.42);
        ctx.beginPath();
        ctx.moveTo(dx - r * 0.72, ry);
        ctx.lineTo(dx - r * 1.85, ry);
        ctx.stroke();
      }
    } else {
      ctx.font = "900 12px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText((w.label || "ACTIVE").toUpperCase(), cx, cy);
    }
    ctx.shadowBlur = 0;
  }

  /* ==================== FORD 1: 1965–66 MUSTANG GT RALLY-PAC 5-DIAL ==================== */
  _drawMustang65(ctx, w, meta, val, accent, settings) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.max(36, Math.min(w.w, w.h) / 2 - 4);
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const redline = w.redline ?? max * 0.85;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const startA = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const endA = startA + sweep;
    const needleA = startA + pct * sweep;

    // Slim classic 65 Mustang mirror-chrome ring bezel
    const bezelCol = w.bezel_color || "#E4E4E7";
    const rimG = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    rimG.addColorStop(0, "#FFFFFF");
    rimG.addColorStop(0.35, bezelCol);
    rimG.addColorStop(0.65, "#3F3F46");
    rimG.addColorStop(1, "#FAFAFA");
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = rimG;
    ctx.fill();

    // Matte classic Ford jet-black dial face
    const faceR = R * 0.90;
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.fillStyle = w.bg_color || "#0D0E10";
    ctx.fill();

    // Iconic 1965 Mustang bright brushed-silver inner decorative ring!
    ctx.beginPath();
    ctx.arc(cx, cy, faceR * 0.44, 0, Math.PI * 2);
    ctx.strokeStyle = "#D4D4D8";
    ctx.lineWidth = Math.max(1.5, R * 0.022);
    ctx.stroke();

    // Crisp white classic Ford ticks & clean sans numbers
    const isRpm = w.channel === "rpm";
    const isFuel = w.channel === "fuel_level";
    const majorCount = isFuel ? 4 : R >= 85 ? 8 : 4;
    const subDiv = R >= 85 ? 4 : 2;
    const total = majorCount * subDiv;
    const tickCol = w.tick_color || "#F8FAFC";
    const redCol = w.redline_color || "#EF4444";

    for (let i = 0; i <= total; i++) {
      const f = i / total;
      const a = startA + f * sweep;
      const isMaj = i % subDiv === 0;
      const tv = min + f * (max - min);
      const inRed = tv >= redline && redline < max;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * faceR * (isMaj ? 0.78 : 0.85), cy + Math.sin(a) * faceR * (isMaj ? 0.78 : 0.85));
      ctx.lineTo(cx + Math.cos(a) * faceR * 0.94, cy + Math.sin(a) * faceR * 0.94);
      ctx.strokeStyle = inRed ? redCol : tickCol;
      ctx.lineWidth = isMaj ? 2.2 : 1.1;
      ctx.stroke();

      if (isMaj && R >= 52) {
        const txt = isFuel
          ? ["E", "", "½", "", "F"][Math.round(f * 4)]
          : isRpm
          ? String(Math.round(tv / 1000))
          : String(Math.round(tv));
        if (txt) {
          ctx.fillStyle = inRed ? redCol : tickCol;
          ctx.font = `700 ${Math.max(9, Math.round(R * 0.135))}px "Bahnschrift", Inter, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(txt, cx + Math.cos(a) * faceR * 0.62, cy + Math.sin(a) * faceR * 0.62);
        }
      }
    }

    ctx.fillStyle = "#E4E4E7";
    ctx.font = `700 ${Math.max(8, Math.round(R * 0.10))}px "Bahnschrift", Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((w.label || meta.short).toUpperCase(), cx, cy - faceR * 0.24);

    // Classic bottom cutout value
    ctx.fillStyle = w.text_color || "#F8FAFC";
    ctx.font = `800 ${Math.max(10, Math.round(R * 0.14))}px "Courier New", monospace`;
    ctx.fillText(this.fmtValue(w.channel, val), cx, cy + faceR * 0.66);

    // 65 Mustang sharp orange-red flat pointer needle
    const needleCol = w.needle_color || "#F97316";
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleA);
    ctx.beginPath();
    ctx.moveTo(-faceR * 0.16, -2.5);
    ctx.lineTo(faceR * 0.86, 0);
    ctx.lineTo(-faceR * 0.16, 2.5);
    ctx.closePath();
    ctx.fillStyle = needleCol;
    ctx.fill();
    ctx.restore();

    // Small chrome dome hub button
    const capR = Math.max(7, R * 0.13);
    const capG = ctx.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, capR);
    capG.addColorStop(0, "#FFFFFF");
    capG.addColorStop(0.6, "#A1A1AA");
    capG.addColorStop(1, "#27272A");
    ctx.beginPath();
    ctx.arc(cx, cy, capR, 0, Math.PI * 2);
    ctx.fillStyle = capG;
    ctx.fill();
  }

  /* ==================== FORD 2: 1987–93 FOX BODY MUSTANG 5.0 GT ==================== */
  _drawMustangFox(ctx, w, meta, val, accent, settings) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.max(36, Math.min(w.w, w.h) / 2 - 4);
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const redline = w.redline ?? max * 0.84;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const startA = Math.PI * 0.76;
    const sweep = Math.PI * 1.48;
    const endA = startA + sweep;
    const needleA = startA + pct * sweep;

    // Matte dark charcoal Fox Body dash surround
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = w.bezel_color || "#262930";
    ctx.fill();
    ctx.strokeStyle = "#3F444E";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Fox Body dark charcoal dial face with soft vintage Ford green backlight glow
    const faceR = R * 0.90;
    const faceG = ctx.createRadialGradient(cx, cy, faceR * 0.1, cx, cy, faceR);
    faceG.addColorStop(0, w.bg_color || "#15171B");
    faceG.addColorStop(0.84, w.bg_color || "#111317");
    faceG.addColorStop(1, "rgba(74, 222, 128, 0.22)");
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.fillStyle = faceG;
    ctx.fill();

    // Iconic Fox Body orange-red thick redline hatched bar
    const redCol = w.redline_color || "#F97316";
    if (redline < max) {
      const rs = startA + Math.max(0, (redline - min) / (max - min)) * sweep;
      ctx.beginPath();
      ctx.arc(cx, cy, faceR * 0.87, rs, endA);
      ctx.strokeStyle = redCol;
      ctx.lineWidth = Math.max(5, R * 0.065);
      ctx.stroke();
    }

    const isRpm = w.channel === "rpm";
    const isFuel = w.channel === "fuel_level";
    const majorCount = isFuel ? 4 : R >= 85 ? 7 : 4;
    const subDiv = R >= 85 ? 4 : 2;
    const total = majorCount * subDiv;
    const tickCol = w.tick_color || "#F1F5F9";

    for (let i = 0; i <= total; i++) {
      const f = i / total;
      const a = startA + f * sweep;
      const isMaj = i % subDiv === 0;
      const tv = min + f * (max - min);
      const inRed = tv >= redline && redline < max;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * faceR * (isMaj ? 0.74 : 0.83), cy + Math.sin(a) * faceR * (isMaj ? 0.74 : 0.83));
      ctx.lineTo(cx + Math.cos(a) * faceR * 0.93, cy + Math.sin(a) * faceR * 0.93);
      ctx.strokeStyle = inRed ? redCol : isMaj ? tickCol : "#F97316";
      ctx.lineWidth = isMaj ? 2.5 : 1.2;
      ctx.stroke();

      if (isMaj && R >= 52) {
        const txt = isFuel
          ? ["E", "", "½", "", "F"][Math.round(f * 4)]
          : isRpm
          ? String(Math.round(tv / 1000))
          : String(Math.round(tv));
        if (txt) {
          ctx.fillStyle = inRed ? redCol : tickCol;
          ctx.font = `italic 900 ${Math.max(9, Math.round(R * 0.145))}px "Arial Black", Inter, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(txt, cx + Math.cos(a) * faceR * 0.57, cy + Math.sin(a) * faceR * 0.57);
        }
      }
    }

    ctx.fillStyle = "#94A3B8";
    ctx.font = `italic 800 ${Math.max(8, Math.round(R * 0.10))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((w.label || meta.short).toUpperCase(), cx, cy - faceR * 0.31);

    // Classic 80s rectangular black odometer/readout slot
    const winW = faceR * 0.62;
    const winH = Math.max(15, faceR * 0.22);
    const winY = cy + faceR * 0.48;
    ctx.fillStyle = "#08090B";
    ctx.fillRect(cx - winW / 2, winY, winW, winH);
    ctx.strokeStyle = "#3F444E";
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - winW / 2, winY, winW, winH);
    ctx.fillStyle = w.text_color || "#E2E8F0";
    ctx.font = `800 ${Math.max(10, Math.round(winH * 0.68))}px "Courier New", monospace`;
    ctx.fillText(this.fmtValue(w.channel, val), cx, winY + winH / 2 + 1);

    // Iconic Fox Body fluorescent red-orange needle + flat black center hub
    const needleCol = w.needle_color || "#FF4500";
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleA);
    ctx.shadowColor = needleCol;
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.moveTo(-faceR * 0.14, -3.2);
    ctx.lineTo(faceR * 0.85, -1);
    ctx.lineTo(faceR * 0.85, 1);
    ctx.lineTo(-faceR * 0.14, 3.2);
    ctx.closePath();
    ctx.fillStyle = needleCol;
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(8, R * 0.15), 0, Math.PI * 2);
    ctx.fillStyle = "#181A1F";
    ctx.fill();
    ctx.strokeStyle = "#3F444E";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  /* ==================== FORD 3: 2003–04 SVT TERMINATOR COBRA ELECTROLUMINESCENT ==================== */
  _drawMustangCobra(ctx, w, meta, val, accent, settings) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.max(36, Math.min(w.w, w.h) / 2 - 4);
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const redline = w.redline ?? max * 0.84;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const startA = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const endA = startA + sweep;
    const needleA = startA + pct * sweep;

    // Charcoal-black Cobra pod bezel
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = w.bezel_color || "#1E2229";
    ctx.fill();
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Signature SVT Terminator Cobra Electroluminescent White-Aqua glowing face!
    const faceR = R * 0.89;
    const elGlow = w.bg_color || "#CCFBF1"; // Iconic 03-04 Cobra electroluminescent aqua-white!
    const faceG = ctx.createRadialGradient(cx, cy, faceR * 0.1, cx, cy, faceR);
    faceG.addColorStop(0, "#F0FDFA");
    faceG.addColorStop(0.68, elGlow);
    faceG.addColorStop(1, "#2DD4BF");
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.shadowColor = "#2DD4BF";
    ctx.shadowBlur = 12;
    ctx.fillStyle = faceG;
    ctx.fill();
    ctx.shadowBlur = 0;

    // Crisp black SVT redline & ticks
    const redCol = w.redline_color || "#DC2626";
    if (redline < max) {
      const rs = startA + Math.max(0, (redline - min) / (max - min)) * sweep;
      ctx.beginPath();
      ctx.arc(cx, cy, faceR * 0.88, rs, endA);
      ctx.strokeStyle = redCol;
      ctx.lineWidth = Math.max(5, R * 0.06);
      ctx.stroke();
    }

    const isRpm = w.channel === "rpm";
    const isFuel = w.channel === "fuel_level";
    const majorCount = isFuel ? 4 : R >= 85 ? 8 : 4;
    const subDiv = R >= 85 ? 4 : 2;
    const total = majorCount * subDiv;
    const tickCol = w.tick_color || "#0F172A";

    for (let i = 0; i <= total; i++) {
      const f = i / total;
      const a = startA + f * sweep;
      const isMaj = i % subDiv === 0;
      const tv = min + f * (max - min);
      const inRed = tv >= redline && redline < max;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * faceR * (isMaj ? 0.74 : 0.83), cy + Math.sin(a) * faceR * (isMaj ? 0.74 : 0.83));
      ctx.lineTo(cx + Math.cos(a) * faceR * 0.93, cy + Math.sin(a) * faceR * 0.93);
      ctx.strokeStyle = inRed ? redCol : tickCol;
      ctx.lineWidth = isMaj ? 2.4 : 1.1;
      ctx.stroke();

      if (isMaj && R >= 52) {
        const txt = isFuel
          ? ["E", "", "½", "", "F"][Math.round(f * 4)]
          : isRpm
          ? String(Math.round(tv / 1000))
          : String(Math.round(tv));
        if (txt) {
          ctx.fillStyle = inRed ? redCol : tickCol;
          ctx.font = `italic 900 ${Math.max(9, Math.round(R * 0.145))}px Inter, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(txt, cx + Math.cos(a) * faceR * 0.56, cy + Math.sin(a) * faceR * 0.56);
        }
      }
    }

    // Iconic SVT emblem badge!
    ctx.fillStyle = "#0F172A";
    ctx.font = `italic 900 ${Math.max(8, Math.round(R * 0.11))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`SVT ${(w.label || meta.short).toUpperCase()}`, cx, cy - faceR * 0.31);

    // Green LCD odometer/value window
    const winW = faceR * 0.62;
    const winH = Math.max(15, faceR * 0.22);
    const winY = cy + faceR * 0.48;
    this.roundRect(ctx, cx - winW / 2, winY, winW, winH, 4);
    ctx.fillStyle = "#042F2E";
    ctx.fill();
    ctx.fillStyle = w.text_color || "#5EEAD4";
    ctx.font = `900 ${Math.max(10, Math.round(winH * 0.66))}px Cascadia Code, monospace`;
    ctx.fillText(this.fmtValue(w.channel, val), cx, winY + winH / 2 + 1);

    // Razor-sharp SVT red needle + black center cap
    const needleCol = w.needle_color || "#DC2626";
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleA);
    ctx.beginPath();
    ctx.moveTo(-faceR * 0.16, -3);
    ctx.lineTo(faceR * 0.86, 0);
    ctx.lineTo(-faceR * 0.16, 3);
    ctx.closePath();
    ctx.fillStyle = needleCol;
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(8, R * 0.14), 0, Math.PI * 2);
    ctx.fillStyle = "#0F172A";
    ctx.fill();
  }

  /* ==================== FORD 4: 2015–23 S550 MUSTANG GT / SHELBY GT350 MYCOLOR ==================== */
  _drawMustangS550(ctx, w, meta, val, accent, settings) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.max(36, Math.min(w.w, w.h) / 2 - 4);
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const redline = w.redline ?? max * 0.85;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const startA = Math.PI * 0.74;
    const sweep = Math.PI * 1.52;
    const endA = startA + sweep;
    const needleA = startA + pct * sweep;

    // Brushed satin aluminum S550 deep-barrel ring
    const bezelCol = w.bezel_color || "#CBD5E1";
    const rimG = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    rimG.addColorStop(0, "#FFFFFF");
    rimG.addColorStop(0.3, bezelCol);
    rimG.addColorStop(0.65, "#334155");
    rimG.addColorStop(1, bezelCol);
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = rimG;
    ctx.fill();

    // Deep pitch-black Shelby barrel face
    const faceR = R * 0.89;
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.fillStyle = w.bg_color || "#07090E";
    ctx.fill();

    // Signature Mustang MyColor customizable glowing outer ring!
    ctx.beginPath();
    ctx.arc(cx, cy, faceR * 0.94, 0, Math.PI * 2);
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(3, R * 0.04);
    ctx.shadowColor = accent;
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Redline sector
    const redCol = w.redline_color || "#EF4444";
    if (redline < max) {
      const rs = startA + Math.max(0, (redline - min) / (max - min)) * sweep;
      ctx.beginPath();
      ctx.arc(cx, cy, faceR * 0.84, rs, endA);
      ctx.strokeStyle = redCol;
      ctx.lineWidth = Math.max(5, R * 0.065);
      ctx.stroke();
    }

    const isRpm = w.channel === "rpm";
    const isFuel = w.channel === "fuel_level";
    const majorCount = isFuel ? 4 : R >= 85 ? 8 : 4;
    const subDiv = R >= 85 ? 4 : 2;
    const total = majorCount * subDiv;
    const tickCol = w.tick_color || "#FFFFFF";

    for (let i = 0; i <= total; i++) {
      const f = i / total;
      const a = startA + f * sweep;
      const isMaj = i % subDiv === 0;
      const tv = min + f * (max - min);
      const inRed = tv >= redline && redline < max;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * faceR * (isMaj ? 0.72 : 0.82), cy + Math.sin(a) * faceR * (isMaj ? 0.72 : 0.82));
      ctx.lineTo(cx + Math.cos(a) * faceR * 0.90, cy + Math.sin(a) * faceR * 0.90);
      ctx.strokeStyle = inRed ? redCol : tickCol;
      ctx.lineWidth = isMaj ? 2.4 : 1.1;
      ctx.stroke();

      if (isMaj && R >= 52) {
        const txt = isFuel
          ? ["E", "", "½", "", "F"][Math.round(f * 4)]
          : isRpm
          ? String(Math.round(tv / 1000))
          : String(Math.round(tv));
        if (txt) {
          ctx.fillStyle = inRed ? redCol : tickCol;
          ctx.font = `italic 900 ${Math.max(9, Math.round(R * 0.14))}px Inter, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(txt, cx + Math.cos(a) * faceR * 0.56, cy + Math.sin(a) * faceR * 0.56);
        }
      }
    }

    // Iconic S550 "GROUND SPEED" / "RPM x1000" label
    const lblText = w.channel === "vss" && w.label === "GROUND SPEED" ? "GROUND SPEED" : (w.label || meta.short).toUpperCase();
    ctx.fillStyle = accent;
    ctx.font = `italic 800 ${Math.max(7.5, Math.round(R * 0.095))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(lblText, cx, cy - faceR * 0.34);

    // Sleek digital readout at bottom
    ctx.fillStyle = w.text_color || "#FFFFFF";
    ctx.font = `italic 900 ${Math.max(11, Math.round(R * 0.18))}px Inter, sans-serif`;
    ctx.fillText(this.fmtValue(w.channel, val), cx, cy + faceR * 0.62);

    // S550 Illuminated White-to-Red Glowing Needle!
    const needleCol = w.needle_color || "#FFFFFF";
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleA);
    ctx.shadowColor = accent;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(-faceR * 0.14, -3);
    ctx.lineTo(faceR * 0.86, 0);
    ctx.lineTo(-faceR * 0.14, 3);
    ctx.closePath();
    ctx.fillStyle = needleCol;
    ctx.fill();
    ctx.restore();

    // Machined S550 aluminum hub cap with MyColor center ring
    const capR = Math.max(9, R * 0.15);
    ctx.beginPath();
    ctx.arc(cx, cy, capR, 0, Math.PI * 2);
    ctx.fillStyle = "#0F172A";
    ctx.fill();
    ctx.strokeStyle = bezelCol;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  /* ==================== RETRO EXOTIC 1: 1984 C4 CORVETTE / KNIGHT RIDER KITT VFD ==================== */
  _drawKnightKittVfd(ctx, w, meta, val, accent, settings) {
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));

    // Smoked black 80s digital glass bezel
    this.roundRect(ctx, w.x, w.y, w.w, w.h, 8);
    ctx.fillStyle = w.bg_color || "#04080A";
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = w.bezel_color || "#1E3A3A";
    ctx.stroke();

    // Subtle VFD phosphor scanlines
    ctx.fillStyle = "rgba(0, 255, 180, 0.03)";
    for (let y = w.y + 4; y < w.y + w.h - 4; y += 4) ctx.fillRect(w.x + 4, y, w.w - 8, 1);

    // Curved rising 80s C4 Corvette / KITT VFD bar graph!
    const padX = 14;
    const segs = Math.max(12, Math.min(28, Math.floor((w.w - 28) / 13)));
    const graphW = w.w - padX * 2;
    const segW = (graphW - (segs - 1) * 3) / segs;
    const baseLineY = w.y + w.h - 26;
    const maxBarH = Math.max(24, w.h - 56);

    for (let i = 0; i < segs; i++) {
      const f = i / Math.max(1, segs - 1);
      const lit = pct >= (i + 0.25) / segs;
      // Exponential sweeping C4 Corvette torque-curve profile!
      const hFrac = 0.24 + 0.76 * Math.pow(f, 0.72);
      const bh = maxBarH * hFrac;
      const sx = w.x + padX + i * (segW + 3);
      const sy = baseLineY - bh;

      let col = "#0D1F22";
      if (lit) {
        if (f > 0.80) col = w.redline_color || "#FF2A2A";
        else if (f > 0.56) col = "#FACC15";
        else col = accent === "#EF4444" ? "#00FF9D" : accent;
      }
      ctx.fillStyle = col;
      if (lit) { ctx.shadowColor = col; ctx.shadowBlur = 10; }
      ctx.fillRect(sx, sy, segW, bh);
      ctx.shadowBlur = 0;
    }

    // Retro 80s glowing digital VFD label + readout in top-left pocket
    ctx.fillStyle = "#22D3EE";
    ctx.font = "900 11px 'Courier New', monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText((w.label || meta.short).toUpperCase(), w.x + 12, w.y + 8);

    ctx.fillStyle = w.text_color || "#00FF9D";
    ctx.shadowColor = w.text_color || "#00FF9D";
    ctx.shadowBlur = 12;
    ctx.font = `900 ${Math.min(40, Math.max(18, w.h * 0.28))}px 'Courier New', monospace`;
    ctx.fillText(`${this.fmtValue(w.channel, val)}`, w.x + 12, w.y + 22);
    ctx.shadowBlur = 0;

    // Bottom numeric scale markers
    ctx.fillStyle = "#67E8F9";
    ctx.font = "700 10px 'Courier New', monospace";
    ctx.textBaseline = "bottom";
    ctx.textAlign = "left";   ctx.fillText(String(Math.round(min)), w.x + padX, w.y + w.h - 6);
    ctx.textAlign = "center"; ctx.fillText(String(Math.round((min + max) / 2)), w.x + w.w / 2, w.y + w.h - 6);
    ctx.textAlign = "right";  ctx.fillText(`${Math.round(max)} ${meta.unit}`, w.x + w.w - padX, w.y + w.h - 6);
  }

  /* ==================== RETRO EXOTIC 2: GLOWING VACUUM NIXIE TUBE READOUT ==================== */
  _drawRetroNixieTube(ctx, w, meta, val, accent, settings) {
    // Dark brushed steel/brass hot-rod enclosure
    this.roundRect(ctx, w.x, w.y, w.w, w.h, 10);
    const encG = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.h);
    encG.addColorStop(0, w.bg_color || "#1A1410");
    encG.addColorStop(1, "#090706");
    ctx.fillStyle = encG;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = w.bezel_color || "#B45309";
    ctx.stroke();

    // Brass title plaque at top
    ctx.fillStyle = "#FDBA74";
    ctx.font = "800 10px Georgia, serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText((w.label || meta.short).toUpperCase(), w.x + 10, w.y + 6);
    ctx.textAlign = "right";
    ctx.fillText(meta.unit || "", w.x + w.w - 10, w.y + 6);

    const str = this.fmtValue(w.channel, val);
    const chars = str.split("");
    const padX = 10;
    const topY = w.y + 22;
    const tubeH = Math.max(28, w.h - 32);
    const gap = 5;
    const tubeW = Math.max(16, (w.w - padX * 2 - gap * (chars.length - 1)) / Math.max(1, chars.length));
    const glowCol = w.text_color || "#FF6B1A";

    chars.forEach((ch, idx) => {
      const tx = w.x + padX + idx * (tubeW + gap);
      // Curved vacuum glass tube cylinder
      this.roundRect(ctx, tx, topY, tubeW, tubeH, Math.min(12, tubeW * 0.42));
      const tg = ctx.createLinearGradient(tx, topY, tx + tubeW, topY);
      tg.addColorStop(0, "#24140B");
      tg.addColorStop(0.3, "#140A05");
      tg.addColorStop(0.75, "#0B0604");
      tg.addColorStop(1, "#2A160B");
      ctx.fillStyle = tg;
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 190, 130, 0.25)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Subtle dark hexagonal wire anode mesh inside tube
      ctx.strokeStyle = "rgba(255, 140, 60, 0.12)";
      for (let my = topY + 6; my < topY + tubeH - 4; my += 6) {
        ctx.beginPath(); ctx.moveTo(tx + 3, my); ctx.lineTo(tx + tubeW - 3, my); ctx.stroke();
      }

      // Warm neon-orange vacuum glow behind filament digit!
      const radG = ctx.createRadialGradient(tx + tubeW / 2, topY + tubeH / 2, 2, tx + tubeW / 2, topY + tubeH / 2, tubeH * 0.55);
      radG.addColorStop(0, glowCol + "88");
      radG.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = radG;
      ctx.fillRect(tx, topY, tubeW, tubeH);

      // Glowing Nixie cathode filament digit
      ctx.fillStyle = "#FFF7ED";
      ctx.shadowColor = glowCol;
      ctx.shadowBlur = 14;
      ctx.font = `700 ${Math.max(14, Math.min(tubeH * 0.72, tubeW * 1.15))}px "Courier New", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(ch, tx + tubeW / 2, topY + tubeH / 2 + 1);
      ctx.shadowBlur = 0;

      // Vertical glass highlight reflection on left of cylinder
      ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
      ctx.fillRect(tx + 3, topY + 5, Math.max(2, tubeW * 0.1), tubeH - 10);
    });
  }

  /* ==================== RETRO EXOTIC 3: 1960s REVOLVING DRUM / BARREL SPEEDO (TORONADO STYLE!) ==================== */
  _drawRetroRevolvingDrum(ctx, w, meta, val, accent, settings) {
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const bezelCol = w.bezel_color || "#E4E4E7";
    const needleCol = w.needle_color || "#EF4444";

    // Chrome rectangular slot bezel
    this.roundRect(ctx, w.x, w.y, w.w, w.h, 12);
    ctx.fillStyle = "#18181B";
    ctx.fill();
    const rim = ctx.createLinearGradient(w.x, w.y, w.x + w.w, w.y + w.h);
    rim.addColorStop(0, "#FFFFFF");
    rim.addColorStop(0.35, bezelCol);
    rim.addColorStop(0.65, "#3F3F46");
    rim.addColorStop(1, "#FAFAFA");
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = rim;
    ctx.stroke();

    // Inner revolving drum window clipped cleanly
    const padX = 12, padY = 12;
    const dx = w.x + padX, dy = w.y + padY, dw = w.w - padX * 2, dh = w.h - padY * 2;
    ctx.save();
    this.roundRect(ctx, dx, dy, dw, dh, 7);
    ctx.clip();

    // Cylindrical curved drum shading (dark top & bottom rolling away in 3D!)
    const drumG = ctx.createLinearGradient(0, dy, 0, dy + dh);
    drumG.addColorStop(0, "#050608");
    drumG.addColorStop(0.22, w.bg_color || "#1E222A");
    drumG.addColorStop(0.5, w.bg_color || "#2B313C");
    drumG.addColorStop(0.78, w.bg_color || "#1E222A");
    drumG.addColorStop(1, "#050608");
    ctx.fillStyle = drumG;
    ctx.fillRect(dx, dy, dw, dh);

    // Moving numbered tape scrolling horizontally past the fixed center hairline!
    const span = Math.max(10, max - min);
    const stepUnit = span > 1000 ? 500 : span > 80 ? 10 : 5;
    const pxPerUnit = dw / (stepUnit * 5.2);
    const centerX = dx + dw / 2;
    const tickCol = w.tick_color || "#FEF3C7";

    const firstMark = Math.floor((val - stepUnit * 4) / stepUnit) * stepUnit;
    const lastMark = Math.ceil((val + stepUnit * 4) / stepUnit) * stepUnit;
    for (let m = firstMark; m <= lastMark; m += stepUnit / 2) {
      if (m < min || m > max) continue;
      const mx = centerX + (m - val) * pxPerUnit;
      if (mx < dx - 20 || mx > dx + dw + 20) continue;
      const isMaj = Math.abs(m % stepUnit) < 0.001;
      ctx.beginPath();
      ctx.moveTo(mx, dy + dh * (isMaj ? 0.56 : 0.68));
      ctx.lineTo(mx, dy + dh * 0.88);
      ctx.strokeStyle = tickCol;
      ctx.lineWidth = isMaj ? 2.4 : 1.2;
      ctx.stroke();

      if (isMaj) {
        ctx.fillStyle = tickCol;
        ctx.font = `900 ${Math.max(13, Math.min(26, dh * 0.34))}px Georgia, serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(span > 1000 ? (m / 1000).toFixed(1) : String(Math.round(m)), mx, dy + dh * 0.34);
      }
    }

    // Fixed glowing red Toronado vertical center indicator wire + triangle pointer!
    ctx.strokeStyle = needleCol;
    ctx.shadowColor = needleCol;
    ctx.shadowBlur = 10;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(centerX, dy);
    ctx.lineTo(centerX, dy + dh);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = needleCol;
    ctx.beginPath();
    ctx.moveTo(centerX, dy + 11);
    ctx.lineTo(centerX - 7, dy);
    ctx.lineTo(centerX + 7, dy);
    ctx.closePath();
    ctx.fill();

    // Label corner badge
    ctx.fillStyle = "rgba(0,0,0,0.68)";
    ctx.fillRect(dx + 4, dy + 4, 86, 18);
    ctx.fillStyle = accent;
    ctx.font = "800 10px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText((w.label || meta.short).toUpperCase(), dx + 8, dy + 13);

    ctx.restore();
  }

  /* ==================== RETRO EXOTIC 4: WWII P-51 MUSTANG AIRCRAFT INSTRUMENT ==================== */
  _drawRetroAircraftP51(ctx, w, meta, val, accent, settings) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const side = Math.min(w.w, w.h);
    const sx = cx - side / 2;
    const sy = cy - side / 2;
    const R = side * 0.44;
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const redline = w.redline ?? max * 0.85;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const startA = Math.PI * 0.72;
    const sweep = Math.PI * 1.56;
    const needleA = startA + pct * sweep;

    // Matte black anodized aircraft square flange + 4 corner hex screws!
    this.roundRect(ctx, sx + 2, sy + 2, side - 4, side - 4, 14);
    ctx.fillStyle = "#141618";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = w.bezel_color || "#3F434A";
    ctx.stroke();

    const screwOff = side * 0.10;
    for (const [bx, by] of [
      [sx + screwOff, sy + screwOff],
      [sx + side - screwOff, sy + screwOff],
      [sx + screwOff, sy + side - screwOff],
      [sx + side - screwOff, sy + side - screwOff],
    ]) {
      ctx.beginPath();
      ctx.arc(bx, by, Math.max(4, side * 0.032), 0, Math.PI * 2);
      ctx.fillStyle = "#52525B";
      ctx.fill();
      ctx.strokeStyle = "#18181B";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(bx - 3, by - 2);
      ctx.lineTo(bx + 3, by + 2);
      ctx.stroke();
    }

    // Deep aviation matte black dial well
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = w.bg_color || "#090B0C";
    ctx.fill();
    ctx.strokeStyle = "#27272A";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Radium-mint / crisp white aviation stencil ticks & green/red operational arcs
    const tickCol = w.tick_color || "#D9F99D"; // Classic radium-green tritium aviation paint!
    const redCol = w.redline_color || "#EF4444";
    // Safe operating green arc
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.90, startA + sweep * 0.18, startA + sweep * 0.80);
    ctx.strokeStyle = "#22C55E";
    ctx.lineWidth = 4;
    ctx.stroke();
    if (redline < max) {
      const rs = startA + Math.max(0, (redline - min) / (max - min)) * sweep;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.90, rs, startA + sweep);
      ctx.strokeStyle = redCol;
      ctx.lineWidth = 5;
      ctx.stroke();
    }

    const isRpm = w.channel === "rpm";
    const isFuel = w.channel === "fuel_level";
    const maj = isFuel ? 4 : R >= 72 ? 8 : 5;
    const total = maj * 4;
    for (let i = 0; i <= total; i++) {
      const f = i / total;
      const a = startA + f * sweep;
      const isM = i % 4 === 0;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * R * (isM ? 0.72 : 0.82), cy + Math.sin(a) * R * (isM ? 0.72 : 0.82));
      ctx.lineTo(cx + Math.cos(a) * R * 0.93, cy + Math.sin(a) * R * 0.93);
      ctx.strokeStyle = tickCol;
      ctx.lineWidth = isM ? 2.4 : 1.1;
      ctx.stroke();

      if (isM && R >= 48) {
        const tv = min + f * (max - min);
        const txt = isFuel ? ["E", "¼", "½", "¾", "F"][Math.round(f * 4)] : isRpm ? String(Math.round(tv / 1000)) : String(Math.round(tv));
        ctx.fillStyle = tickCol;
        ctx.font = `900 ${Math.max(8, Math.round(R * 0.15))}px "Courier New", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(txt, cx + Math.cos(a) * R * 0.56, cy + Math.sin(a) * R * 0.56);
      }
    }

    ctx.fillStyle = tickCol;
    ctx.font = `800 ${Math.max(7.5, Math.round(R * 0.11))}px "Courier New", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((w.label || meta.short).toUpperCase(), cx, cy - R * 0.32);
    ctx.fillStyle = w.text_color || tickCol;
    ctx.font = `900 ${Math.max(10, Math.round(R * 0.18))}px "Courier New", monospace`;
    ctx.fillText(this.fmtValue(w.channel, val), cx, cy + R * 0.54);

    // Classic broad white aviation instrument pointer with counterweight!
    const needleCol = w.needle_color || "#F8FAFC";
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleA);
    ctx.fillStyle = needleCol;
    ctx.beginPath();
    ctx.moveTo(-R * 0.25, -4);
    ctx.lineTo(R * 0.65, -3);
    ctx.lineTo(R * 0.86, 0);
    ctx.lineTo(R * 0.65, 3);
    ctx.lineTo(-R * 0.25, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(6, R * 0.13), 0, Math.PI * 2);
    ctx.fillStyle = "#18181B";
    ctx.fill();
  }

  /* ==================== RETRO EXOTIC 5: 1980s JDM DIGITAL VFD GRAPH (300ZX Z31 STYLE) ==================== */
  _drawRetroVfd80s(ctx, w, meta, val, accent, settings) {
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    this.roundRect(ctx, w.x, w.y, w.w, w.h, 8);
    ctx.fillStyle = w.bg_color || "#030B0D";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = w.bezel_color || "#155E75";
    ctx.stroke();

    const cols = 20;
    const padX = 12;
    const barW = w.w - padX * 2;
    const cellW = (barW - (cols - 1) * 3) / cols;
    const cellH = Math.max(10, w.h * 0.24);
    const barY = w.y + w.h - cellH - 12;

    for (let i = 0; i < cols; i++) {
      const f = (i + 1) / cols;
      const lit = pct >= (i + 0.3) / cols;
      const col = lit ? (f > 0.8 ? "#FF3B30" : f > 0.55 ? "#FACC15" : "#22D3EE") : "#0C2229";
      ctx.fillStyle = col;
      if (lit) { ctx.shadowColor = col; ctx.shadowBlur = 9; }
      ctx.fillRect(w.x + padX + i * (cellW + 3), barY, cellW, cellH);
      ctx.shadowBlur = 0;
    }

    ctx.fillStyle = "#67E8F9";
    ctx.font = "800 10.5px 'Courier New', monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText((w.label || meta.short).toUpperCase(), w.x + 12, w.y + 8);

    ctx.fillStyle = w.text_color || "#22D3EE";
    ctx.shadowColor = "#22D3EE";
    ctx.shadowBlur = 10;
    ctx.font = `900 ${Math.min(34, Math.max(16, w.h * 0.36))}px 'Courier New', monospace`;
    ctx.textAlign = "right";
    ctx.fillText(`${this.fmtValue(w.channel, val)} ${meta.unit}`, w.x + w.w - 12, w.y + 6);
    ctx.shadowBlur = 0;
  }

  /* ==================== RETRO EXOTIC 6: 1968 PONTIAC GTO / FIREBIRD HOOD TACH ==================== */
  _drawRetroGtoHood(ctx, w, meta, val, accent, settings) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.max(36, Math.min(w.w, w.h) / 2 - 4);
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const redline = w.redline ?? max * 0.82;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const startA = Math.PI * 0.78;
    const sweep = Math.PI * 1.44;
    const needleA = startA + pct * sweep;

    // Thick matte-black Pontiac hood-tach bucket housing
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = w.bezel_color || "#18181B";
    ctx.fill();
    ctx.strokeStyle = "#3F3F46";
    ctx.lineWidth = 3;
    ctx.stroke();

    const faceR = R * 0.88;
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.fillStyle = w.bg_color || "#08090B";
    ctx.fill();

    // Thick orange-red Pontiac striped redline zone
    const redCol = w.redline_color || "#EA580C";
    if (redline < max) {
      const rs = startA + Math.max(0, (redline - min) / (max - min)) * sweep;
      ctx.beginPath();
      ctx.arc(cx, cy, faceR * 0.86, rs, startA + sweep);
      ctx.strokeStyle = redCol;
      ctx.lineWidth = Math.max(7, R * 0.09);
      ctx.stroke();
    }

    const tickCol = w.tick_color || "#F8FAFC";
    const isRpm = w.channel === "rpm";
    const maj = R >= 80 ? 8 : 5;
    for (let i = 0; i <= maj * 2; i++) {
      const f = i / (maj * 2);
      const a = startA + f * sweep;
      const isM = i % 2 === 0;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * faceR * (isM ? 0.72 : 0.82), cy + Math.sin(a) * faceR * (isM ? 0.72 : 0.82));
      ctx.lineTo(cx + Math.cos(a) * faceR * 0.94, cy + Math.sin(a) * faceR * 0.94);
      ctx.strokeStyle = tickCol;
      ctx.lineWidth = isM ? 3 : 1.5;
      ctx.stroke();

      if (isM && R >= 52) {
        const tv = min + f * (max - min);
        const txt = isRpm ? String(Math.round(tv / 1000)) : String(Math.round(tv));
        ctx.fillStyle = tickCol;
        ctx.font = `900 ${Math.max(10, Math.round(R * 0.165))}px "Arial Black", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(txt, cx + Math.cos(a) * faceR * 0.55, cy + Math.sin(a) * faceR * 0.55);
      }
    }

    ctx.fillStyle = "#A1A1AA";
    ctx.font = `800 ${Math.max(8, Math.round(R * 0.105))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((w.label || meta.short).toUpperCase(), cx, cy - faceR * 0.32);

    ctx.fillStyle = w.text_color || "#F8FAFC";
    ctx.font = `900 ${Math.max(10, Math.round(R * 0.17))}px Cascadia Code, monospace`;
    ctx.fillText(this.fmtValue(w.channel, val), cx, cy + faceR * 0.62);

    // Classic fat flat-white Pontiac hood-tach needle!
    const needleCol = w.needle_color || "#FFFFFF";
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleA);
    ctx.fillStyle = needleCol;
    ctx.fillRect(-faceR * 0.12, -3.5, faceR * 0.94, 7);
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(8, R * 0.16), 0, Math.PI * 2);
    ctx.fillStyle = "#27272A";
    ctx.fill();
  }

  /* ==================== SHOWSTOPPER WIDGET: 3D G-FORCE RADAR METER ==================== */
  _drawGForceMeter(ctx, w, gforce, accent, settings) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2 + 4;
    const R = Math.max(36, Math.min(w.w, w.h) / 2 - 14);
    const gf = gforce || { latG: 0, lonG: 0, peakG: 0, trail: [] };

    // Sleek radar housing
    this.roundRect(ctx, w.x, w.y, w.w, w.h, 12);
    ctx.fillStyle = w.bg_color || "#080C14";
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = w.bezel_color || "#334155";
    ctx.stroke();

    // Header + Peak G badge
    ctx.fillStyle = accent;
    ctx.font = "800 10px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText((w.label || "G-FORCE").toUpperCase(), w.x + 10, w.y + 7);
    ctx.fillStyle = "#F8FAFC";
    ctx.textAlign = "right";
    ctx.fillText(`PK ${gf.peakG.toFixed(2)}G`, w.x + w.w - 10, w.y + 7);

    // Concentric 0.5G, 1.0G, 1.5G target rings + crosshairs
    for (const ring of [0.33, 0.66, 1.0]) {
      ctx.beginPath();
      ctx.arc(cx, cy, R * ring, 0, Math.PI * 2);
      ctx.strokeStyle = ring === 1.0 ? accent + "66" : "rgba(148,163,184,0.22)";
      ctx.lineWidth = ring === 1.0 ? 1.5 : 1;
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(148,163,184,0.22)";
    ctx.beginPath();
    ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy);
    ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R);
    ctx.stroke();

    // Plasma trail of recent G-force vector
    const scaleG = R / 1.5;
    if (gf.trail && gf.trail.length > 1) {
      gf.trail.forEach((pt, idx) => {
        const px = cx + Math.max(-R, Math.min(R, pt.x * scaleG));
        const py = cy + Math.max(-R, Math.min(R, pt.y * scaleG));
        const a = (idx + 1) / gf.trail.length;
        ctx.beginPath();
        ctx.arc(px, py, 3 + a * 3, 0, Math.PI * 2);
        ctx.fillStyle = accent + Math.round(a * 110).toString(16).padStart(2, "0");
        ctx.fill();
      });
    }

    // Glowing live G-ball
    const bx = cx + Math.max(-R, Math.min(R, gf.latG * scaleG));
    const by = cy + Math.max(-R, Math.min(R, gf.lonG * scaleG));
    ctx.beginPath();
    ctx.arc(bx, by, 7, 0, Math.PI * 2);
    ctx.fillStyle = w.needle_color || "#EF4444";
    ctx.shadowColor = w.needle_color || "#EF4444";
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Live total G bottom-left
    const tot = Math.hypot(gf.latG, gf.lonG);
    ctx.fillStyle = w.text_color || "#F8FAFC";
    ctx.font = "900 11px Cascadia Code, monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(`${tot.toFixed(2)} G`, w.x + 10, w.y + w.h - 6);
  }

  /* ==================== ANIMATED MECHANICAL 1: 3D PUMPING V8 PISTONS & SPARK FLASH ==================== */
  _drawAnimPistons(ctx, w, meta, val, accent, settings, now) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.max(40, Math.min(w.w, w.h) / 2 - 4);
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const bezelCol = w.bezel_color || "#94A3B8";

    // Outer 3D billet engine block housing
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.85)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = "#080B12";
    ctx.fill();
    ctx.restore();

    const rimG = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    rimG.addColorStop(0, "#FFFFFF");
    rimG.addColorStop(0.32, bezelCol);
    rimG.addColorStop(0.68, "#1E293B");
    rimG.addColorStop(1, bezelCol);
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = rimG;
    ctx.fill();

    const innerR = R * 0.88;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.fillStyle = w.bg_color || "#070A10";
    ctx.fill();
    ctx.clip();

    // Crankshaft angle advances faster as RPM rises!
    const crankSpeed = 0.0025 + pct * 0.018;
    const crankA = (now * crankSpeed) % (Math.PI * 2);
    const crankY = cy + innerR * 0.24;
    const crankR = innerR * 0.19;

    // Draw V8 90-degree left & right cylinder bores + pumping aluminum pistons!
    for (const side of [-1, 1]) {
      const bankAng = side * (Math.PI * 0.25); // 45° left & right V8 banks!
      const phase = side === -1 ? crankA : crankA + Math.PI * 0.85;
      const stroke = Math.sin(phase); // -1 (BDC) -> +1 (TDC!)
      const pDist = innerR * 0.44 + stroke * (innerR * 0.20);

      ctx.save();
      ctx.translate(cx, crankY);
      ctx.rotate(bankAng);

      // Cylinder sleeve walls
      const cylW = innerR * 0.34;
      const cylTop = -innerR * 0.84;
      ctx.fillStyle = "#111827";
      ctx.fillRect(-cylW / 2, cylTop, cylW, innerR * 0.72);
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 2;
      ctx.strokeRect(-cylW / 2, cylTop, cylW, innerR * 0.72);

      // Combustion chamber spark & fire flash near TDC!
      if (stroke > 0.72) {
        const intensity = (stroke - 0.72) / 0.28;
        const fireG = ctx.createRadialGradient(0, cylTop + 6, 2, 0, cylTop + 10, cylW * 0.75);
        fireG.addColorStop(0, `rgba(255, 250, 210, ${intensity})`);
        fireG.addColorStop(0.5, `rgba(255, 115, 20, ${intensity * 0.85})`);
        fireG.addColorStop(1, "rgba(239, 68, 68, 0)");
        ctx.fillStyle = fireG;
        ctx.fillRect(-cylW / 2, cylTop, cylW, innerR * 0.34);
      }

      // Connecting rod from crankpin to piston wrist pin
      const pinX = Math.cos(phase) * crankR * 0.65;
      const pinY = Math.sin(phase) * crankR * 0.65;
      ctx.strokeStyle = "#94A3B8";
      ctx.lineWidth = Math.max(4, innerR * 0.065);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(pinX, pinY);
      ctx.lineTo(0, -pDist);
      ctx.stroke();

      // Machined Billet Aluminum Piston Crown + 2 Piston Rings!
      const pH = innerR * 0.22;
      const pG = ctx.createLinearGradient(-cylW / 2, 0, cylW / 2, 0);
      pG.addColorStop(0, "#64748B");
      pG.addColorStop(0.35, "#F8FAFC");
      pG.addColorStop(0.7, "#94A3B8");
      pG.addColorStop(1, "#334155");
      ctx.fillStyle = pG;
      ctx.fillRect(-cylW * 0.45, -pDist - pH * 0.6, cylW * 0.9, pH);
      // Dark compression rings
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(-cylW * 0.45, -pDist - pH * 0.42, cylW * 0.9, 2);
      ctx.fillRect(-cylW * 0.45, -pDist - pH * 0.22, cylW * 0.9, 2);

      ctx.restore();
    }

    // Spinning steel crankshaft counterweight disk
    ctx.beginPath();
    ctx.arc(cx, crankY, crankR * 1.15, 0, Math.PI * 2);
    const ckG = ctx.createRadialGradient(cx - 4, crankY - 4, 2, cx, crankY, crankR * 1.15);
    ckG.addColorStop(0, "#94A3B8");
    ckG.addColorStop(1, "#1E293B");
    ctx.fillStyle = ckG;
    ctx.fill();
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();

    // Glowing perimeter progress arc
    const startA = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR * 0.94, startA, startA + pct * sweep);
    ctx.strokeStyle = pct > 0.84 ? (w.redline_color || "#EF4444") : accent;
    ctx.lineWidth = Math.max(4, R * 0.055);
    ctx.shadowColor = accent;
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Floating value banner at bottom
    const boxW = innerR * 1.05;
    const boxH = Math.max(26, innerR * 0.34);
    const boxY = cy + innerR * 0.34;
    this.roundRect(ctx, cx - boxW / 2, boxY, boxW, boxH, 7);
    ctx.fillStyle = "rgba(4, 7, 13, 0.88)";
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = w.text_color || "#FFFFFF";
    ctx.font = `italic 900 ${Math.max(13, Math.round(boxH * 0.62))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(this.fmtValue(w.channel, val), cx, boxY + boxH * 0.45);

    ctx.fillStyle = accent;
    ctx.font = `800 ${Math.max(8, Math.round(boxH * 0.28))}px Inter, sans-serif`;
    ctx.fillText((w.label || meta.short).toUpperCase(), cx, cy - innerR * 0.72);
  }

  /* ==================== ANIMATED MECHANICAL 2: 3D ROOTS SUPERCHARGER BLOWER ROTORS ==================== */
  _drawAnimBlower(ctx, w, meta, val, accent, settings, now) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const bezelCol = w.bezel_color || "#CBD5E1";

    // Polished 3D blower case housing
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.85)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    this.roundRect(ctx, w.x, w.y, w.w, w.h, Math.min(28, w.h * 0.26));
    ctx.fillStyle = "#080B12";
    ctx.fill();
    ctx.restore();

    this.roundRect(ctx, w.x, w.y, w.w, w.h, Math.min(28, w.h * 0.26));
    const caseG = ctx.createLinearGradient(w.x, w.y, w.x + w.w, w.y + w.h);
    caseG.addColorStop(0, "#FFFFFF");
    caseG.addColorStop(0.3, bezelCol);
    caseG.addColorStop(0.65, "#1E293B");
    caseG.addColorStop(1, bezelCol);
    ctx.fillStyle = caseG;
    ctx.fill();

    // Inner dark Roots blower chamber
    const inset = 6;
    ctx.save();
    this.roundRect(ctx, w.x + inset, w.y + inset, w.w - inset * 2, w.h - inset * 2, Math.min(22, w.h * 0.22));
    ctx.fillStyle = w.bg_color || "#070B12";
    ctx.fill();
    ctx.clip();

    // Twin counter-rotating 3-lobe polished billet Roots blower rotors!
    const spin = (now * (0.0012 + pct * 0.011)) % (Math.PI * 2);
    const rotR = Math.min(w.w * 0.23, w.h * 0.36);
    const sep = rotR * 1.38;

    const drawRotor = (rx, ry, ang) => {
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(ang);
      for (let lobe = 0; lobe < 3; lobe++) {
        ctx.save();
        ctx.rotate((lobe * Math.PI * 2) / 3);
        const lg = ctx.createLinearGradient(-rotR * 0.35, -rotR, rotR * 0.35, 0);
        lg.addColorStop(0, "#F8FAFC");
        lg.addColorStop(0.45, "#64748B");
        lg.addColorStop(1, "#1E293B");
        ctx.beginPath();
        ctx.ellipse(0, -rotR * 0.48, rotR * 0.33, rotR * 0.56, 0, 0, Math.PI * 2);
        ctx.fillStyle = lg;
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.28)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, rotR * 0.26, 0, Math.PI * 2);
      ctx.fillStyle = "#0F172A";
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    };

    drawRotor(cx - sep / 2, cy, spin);
    drawRotor(cx + sep / 2, cy, -spin + Math.PI / 3);

    // Glowing manifold pressure bar along bottom
    const bw = w.w - 28;
    ctx.fillStyle = "rgba(15,23,42,0.85)";
    ctx.fillRect(w.x + 14, w.y + w.h - 18, bw, 7);
    ctx.fillStyle = pct > 0.8 ? (w.redline_color || "#EF4444") : accent;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 10;
    ctx.fillRect(w.x + 14, w.y + w.h - 18, bw * pct, 7);
    ctx.shadowBlur = 0;

    // Floating center HUD badge
    const badgeW = Math.min(126, w.w * 0.54);
    const badgeH = Math.max(38, w.h * 0.32);
    this.roundRect(ctx, cx - badgeW / 2, cy - badgeH / 2, badgeW, badgeH, 8);
    ctx.fillStyle = "rgba(5, 8, 15, 0.86)";
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = w.text_color || "#FFFFFF";
    ctx.font = `italic 900 ${Math.max(15, Math.round(badgeH * 0.56))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${this.fmtValue(w.channel, val)} ${meta.unit}`, cx, cy - 3);

    ctx.fillStyle = accent;
    ctx.font = "800 9.5px Inter, sans-serif";
    ctx.fillText((w.label || meta.short).toUpperCase(), cx, cy + badgeH * 0.33);

    ctx.restore();
  }

  /* ==================== ANIMATED MECHANICAL 3: 3D SLOSHING LIQUID FUEL / COOLANT TANK ==================== */
  _drawAnimLiquidTank(ctx, w, meta, val, gforce, accent, settings, now) {
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const pct = Math.max(0.03, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const isFuel = w.channel === "fuel_level";
    const isLowFuel = isFuel && val < 18;
    const liqCol = isLowFuel ? "#EF4444" : (isFuel && val < 32 ? "#F59E0B" : accent);

    // 3D Machined sight-glass frame
    this.roundRect(ctx, w.x, w.y, w.w, w.h, 12);
    const frameG = ctx.createLinearGradient(w.x, w.y, w.x + w.w, w.y + w.h);
    frameG.addColorStop(0, "#E2E8F0");
    frameG.addColorStop(0.4, w.bezel_color || "#475569");
    frameG.addColorStop(1, "#0F172A");
    ctx.fillStyle = frameG;
    ctx.fill();

    const inset = 5;
    const gx = w.x + inset, gy = w.y + inset, gw = w.w - inset * 2, gh = w.h - inset * 2;
    ctx.save();
    this.roundRect(ctx, gx, gy, gw, gh, 8);
    ctx.fillStyle = w.bg_color || "#070B12";
    ctx.fill();
    ctx.clip();

    // Real sloshing liquid wave driven by G-force tilt + live time ripple!
    const tilt = (gforce?.latG || 0) * 14 + (gforce?.lonG || 0) * 6;
    const baseLiqY = gy + gh * (1 - pct);
    const waveT = now * 0.0045;

    ctx.beginPath();
    ctx.moveTo(gx, gy + gh);
    for (let x = 0; x <= gw; x += 6) {
      const xf = x / gw;
      const slosh = (xf - 0.5) * tilt + Math.sin(xf * 7 + waveT) * 4 + Math.cos(xf * 11 - waveT * 1.3) * 2;
      ctx.lineTo(gx + x, baseLiqY + slosh);
    }
    ctx.lineTo(gx + gw, gy + gh);
    ctx.closePath();

    const liqG = ctx.createLinearGradient(0, baseLiqY - 8, 0, gy + gh);
    liqG.addColorStop(0, liqCol);
    liqG.addColorStop(0.35, liqCol + "CC");
    liqG.addColorStop(1, liqCol + "55");
    ctx.fillStyle = liqG;
    ctx.fill();

    // Glowing meniscus surface line
    ctx.beginPath();
    for (let x = 0; x <= gw; x += 6) {
      const xf = x / gw;
      const slosh = (xf - 0.5) * tilt + Math.sin(xf * 7 + waveT) * 4 + Math.cos(xf * 11 - waveT * 1.3) * 2;
      if (x === 0) ctx.moveTo(gx + x, baseLiqY + slosh);
      else ctx.lineTo(gx + x, baseLiqY + slosh);
    }
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2;
    ctx.shadowColor = liqCol;
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Rising tiny bubbles inside liquid
    for (let b = 0; b < 7; b++) {
      const bx = gx + ((b * 37 + 19) % Math.max(20, gw - 16)) + 8;
      const by = gy + gh - (((now * 0.025 + b * 29) % Math.max(12, gh * pct)));
      if (by > baseLiqY + 6) {
        ctx.beginPath();
        ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.45)";
        ctx.fill();
      }
    }

    // Sight-glass tick markings on left wall
    for (let t = 1; t <= 3; t++) {
      const ty = gy + (gh * t) / 4;
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(gx + 3, ty); ctx.lineTo(gx + 13, ty); ctx.stroke();
    }

    // Crisp label + huge readout
    ctx.fillStyle = "#F8FAFC";
    ctx.font = "800 10.5px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText((isFuel ? "⛽ " : "") + (w.label || meta.short).toUpperCase(), gx + 10, gy + 7);

    ctx.font = `italic 900 ${Math.max(18, Math.min(34, gh * 0.34))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(0,0,0,0.65)";
    ctx.fillText(`${this.fmtValue(w.channel, val)}${meta.unit === "%" ? "%" : " " + meta.unit}`, gx + gw / 2 + 1.5, gy + gh * 0.56 + 2);
    ctx.fillStyle = w.text_color || "#FFFFFF";
    ctx.fillText(`${this.fmtValue(w.channel, val)}${meta.unit === "%" ? "%" : " " + meta.unit}`, gx + gw / 2, gy + gh * 0.56);

    // Curved vertical glass reflection shine
    const gl = ctx.createLinearGradient(gx, 0, gx + gw * 0.35, 0);
    gl.addColorStop(0, "rgba(255,255,255,0.22)");
    gl.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gl;
    ctx.fillRect(gx, gy, gw * 0.35, gh);
    ctx.restore();
  }

  /* ==================== CUSTOM & BAKED-IN AUTOMOTIVE LOGO BADGES ==================== */
  _drawLogoBadge(ctx, w, accent, settings, mediaLibrary) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const preset = w.badge_preset || "wagon_crest";

    // Optional uploaded custom PNG/JPG logo!
    if (preset === "custom_upload" && w.media_id) {
      const item = mediaLibrary.find((m) => m.id === w.media_id);
      if (item) {
        const rec = this.getOrLoadMedia(item);
        ctx.save();
        this.roundRect(ctx, w.x, w.y, w.w, w.h, 10);
        ctx.clip();
        if (this.drawCoverMedia(ctx, rec, w.x, w.y, w.w, w.h)) {
          ctx.restore();
          return;
        }
        ctx.restore();
      }
    }

    const col = w.color || "#F59E0B";
    const chrome = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.h);
    chrome.addColorStop(0, "#FFFFFF");
    chrome.addColorStop(0.45, "#CBD5E1");
    chrome.addColorStop(0.55, "#475569");
    chrome.addColorStop(1, "#F8FAFC");

    ctx.save();
    if (preset === "bowtie_retro") {
      // Classic Gold & Chrome Street Bowtie Emblem!
      const bw = w.w * 0.88, bh = Math.min(w.h * 0.72, bw * 0.36);
      ctx.beginPath();
      ctx.moveTo(cx - bw * 0.5, cy - bh * 0.28);
      ctx.lineTo(cx - bw * 0.16, cy - bh * 0.28);
      ctx.lineTo(cx - bw * 0.12, cy - bh * 0.5);
      ctx.lineTo(cx + bw * 0.16, cy - bh * 0.5);
      ctx.lineTo(cx + bw * 0.12, cy - bh * 0.28);
      ctx.lineTo(cx + bw * 0.5, cy - bh * 0.28);
      ctx.lineTo(cx + bw * 0.42, cy + bh * 0.28);
      ctx.lineTo(cx + bw * 0.14, cy + bh * 0.28);
      ctx.lineTo(cx + bw * 0.10, cy + bh * 0.5);
      ctx.lineTo(cx - bw * 0.18, cy + bh * 0.5);
      ctx.lineTo(cx - bw * 0.14, cy + bh * 0.28);
      ctx.lineTo(cx - bw * 0.42, cy + bh * 0.28);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 3;
      ctx.strokeStyle = chrome;
      ctx.stroke();
    } else if (preset === "ford_oval") {
      // Classic Blue & Chrome Oval Emblem!
      const rx = w.w * 0.44, ry = Math.min(w.h * 0.42, rx * 0.48);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      const ovG = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
      ovG.addColorStop(0, "#2563EB");
      ovG.addColorStop(1, "#1E3A8A");
      ctx.fillStyle = ovG;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = chrome;
      ctx.stroke();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `italic 900 ${Math.max(13, Math.round(ry * 0.95))}px Georgia, serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(w.label || "FORD V8", cx, cy + 1);
    } else if (preset === "holley_efi") {
      // Holley Terminator X Max Crimson/Chrome Shield
      this.roundRect(ctx, w.x + 2, w.y + 2, w.w - 4, w.h - 4, 10);
      ctx.fillStyle = "#18090C";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#EF4444";
      ctx.stroke();
      ctx.fillStyle = "#EF4444";
      ctx.font = `italic 900 ${Math.max(12, Math.round(w.h * 0.36))}px Impact, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("TERMINATOR X MAX", cx, cy - w.h * 0.14);
      ctx.fillStyle = "#E2E8F0";
      ctx.font = `800 ${Math.max(8, Math.round(w.h * 0.20))}px Inter, sans-serif`;
      ctx.fillText("HOLLEY EFI · 1Mbps CAN", cx, cy + w.h * 0.24);
    } else if (preset === "turbo_snail") {
      // Chrome Turbocharger Snail Crest
      const r = Math.min(w.w, w.h) * 0.38;
      ctx.beginPath();
      ctx.arc(cx - r * 0.15, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = "#0F172A";
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = chrome;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - r * 0.15, cy, r * 0.45, 0, Math.PI * 2);
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = chrome;
      ctx.fillRect(cx - r * 0.15, cy - r, r * 1.25, r * 0.42);
      ctx.fillStyle = "#F8FAFC";
      ctx.font = `italic 900 ${Math.max(9, Math.round(r * 0.42))}px Inter, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(w.label || "BOOSTED", cx, cy + r + 8);
    } else if (preset === "checkered_flags") {
      // Crossed Checkered Racing Flags
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(cx, cy + w.h * 0.12);
        ctx.rotate(side * 0.42);
        ctx.strokeStyle = chrome;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, w.h * 0.32); ctx.lineTo(0, -w.h * 0.45); ctx.stroke();
        const fw = w.w * 0.28, fh = w.h * 0.36;
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 4; c++) {
            ctx.fillStyle = (r + c) % 2 === 0 ? "#F8FAFC" : "#090D16";
            ctx.fillRect(side > 0 ? c * (fw / 4) : -(c + 1) * (fw / 4), -w.h * 0.45 + r * (fh / 3), fw / 4, fh / 3);
          }
        }
        ctx.restore();
      }
    } else if (preset === "v8_shield") {
      // Classic Chrome V8 Shield
      const sw = Math.min(w.w * 0.85, w.h * 1.05), sh = w.h * 0.88;
      ctx.beginPath();
      ctx.moveTo(cx - sw / 2, cy - sh * 0.45);
      ctx.lineTo(cx + sw / 2, cy - sh * 0.45);
      ctx.lineTo(cx + sw * 0.42, cy + sh * 0.12);
      ctx.lineTo(cx, cy + sh * 0.5);
      ctx.lineTo(cx - sw * 0.42, cy + sh * 0.12);
      ctx.closePath();
      ctx.fillStyle = "#180A0C";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = chrome;
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.font = `italic 900 ${Math.max(16, Math.round(sh * 0.52))}px Impact, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(w.label || "V8", cx, cy - 2);
    } else {
      // Default: WAGON V8 Winged Chrome Crest!
      const wingW = w.w * 0.46;
      ctx.strokeStyle = chrome;
      ctx.lineWidth = 2.6;
      for (let i = 0; i < 3; i++) {
        const yy = cy - 6 + i * 7;
        ctx.beginPath(); ctx.moveTo(cx - wingW, yy); ctx.lineTo(cx - wingW * 0.38, yy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + wingW * 0.38, yy); ctx.lineTo(cx + wingW, yy); ctx.stroke();
      }
      ctx.fillStyle = chrome;
      ctx.shadowColor = col;
      ctx.shadowBlur = 12;
      ctx.font = `italic 900 ${Math.max(14, Math.min(34, w.h * 0.55))}px Impact, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText((w.label || "WAGON").toUpperCase(), cx, cy);
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  /* ==================== INTERACTIVE TOUCH RELAY / FUNCTION SWITCHES (5 REAL STYLES!) ==================== */
  _drawTouchButton(ctx, w, accent, settings, opts) {
    const isOn = !!w.btn_active || (w.btn_action === "night_mode" && opts.nightMode);
    const col = w.color || "#EF4444";
    const style = w.btn_style || "tactile_pad";
    const isLog = w.btn_action === "holley_log" || w.btn_action === "sd_log";
    const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 220);
    const onWord = isLog ? "● REC" : "● ON";
    const offWord = "○ OFF";
    const title = (w.label || "SWITCH").toUpperCase();
    const cx = w.x + w.w / 2;

    // 1) 3D BILLET CHROME BAT-HANDLE TOGGLE SWITCH
    if (style === "billet_toggle") {
      this.roundRect(ctx, w.x, w.y, w.w, w.h, 10);
      const plateG = ctx.createLinearGradient(w.x, w.y, w.x + w.w, w.y + w.h);
      plateG.addColorStop(0, "#2B3444");
      plateG.addColorStop(0.5, "#141A24");
      plateG.addColorStop(1, "#0B0F17");
      ctx.fillStyle = plateG;
      ctx.fill();
      ctx.lineWidth = isOn ? 2 : 1.4;
      ctx.strokeStyle = isOn ? col : "#475569";
      if (isOn) { ctx.shadowColor = col; ctx.shadowBlur = 12; }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // 4 corner billet hex screws
      const sp = 7;
      [[w.x + sp, w.y + sp], [w.x + w.w - sp, w.y + sp], [w.x + sp, w.y + w.h - sp], [w.x + w.w - sp, w.y + w.h - sp]].forEach(([sx, sy]) => {
        ctx.beginPath();
        ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
        ctx.fillStyle = "#64748B";
        ctx.fill();
      });

      // Top Label
      ctx.fillStyle = isOn ? "#FFFFFF" : "#CBD5E1";
      ctx.font = `900 ${Math.max(9, Math.min(12, w.w * 0.105))}px Inter, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(title, cx, w.y + 13);

      // Left-side Jewel Indicator LED + Right-side ON/OFF pill
      const midY = w.y + w.h * 0.54;
      const ledX = w.x + Math.max(18, w.w * 0.2);
      ctx.beginPath();
      ctx.arc(ledX, midY, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = isOn ? col : "#1E293B";
      if (isOn) { ctx.shadowColor = col; ctx.shadowBlur = 14 * pulse; }
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = isOn ? "#FFFFFF" : "#475569";
      ctx.stroke();

      // Chrome Hex Nut Collar in center
      const nutR = Math.min(12, w.h * 0.19);
      ctx.beginPath();
      ctx.arc(cx, midY, nutR, 0, Math.PI * 2);
      const nutG = ctx.createRadialGradient(cx - 3, midY - 3, 2, cx, midY, nutR);
      nutG.addColorStop(0, "#F8FAFC");
      nutG.addColorStop(0.6, "#94A3B8");
      nutG.addColorStop(1, "#334155");
      ctx.fillStyle = nutG;
      ctx.fill();
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 3D Chrome Bat Handle — FLIPS UP when ON, FLIPS DOWN when OFF!
      const tipY = isOn ? (midY - Math.min(18, w.h * 0.28)) : (midY + Math.min(18, w.h * 0.28));
      const batG = ctx.createLinearGradient(cx - 6, midY, cx + 6, tipY);
      batG.addColorStop(0, "#475569");
      batG.addColorStop(0.5, "#F8FAFC");
      batG.addColorStop(1, isOn ? "#FFFFFF" : "#94A3B8");
      ctx.beginPath();
      ctx.moveTo(cx - 3.5, midY);
      ctx.lineTo(cx - 6, tipY);
      ctx.arc(cx, tipY, 6, Math.PI, 0, !isOn);
      ctx.lineTo(cx + 3.5, midY);
      ctx.closePath();
      ctx.fillStyle = batG;
      ctx.fill();
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Crisp ON / OFF Badge at bottom
      const badgeW = Math.min(54, w.w * 0.52);
      this.roundRect(ctx, cx - badgeW / 2, w.y + w.h - 17, badgeW, 13, 4);
      ctx.fillStyle = isOn ? col : "#1E293B";
      ctx.fill();
      ctx.fillStyle = isOn ? "#FFFFFF" : "#94A3B8";
      ctx.font = "900 8.5px Inter, sans-serif";
      ctx.fillText(isOn ? onWord : offWord, cx, w.y + w.h - 10.5);
      return;
    }

    // 2) FIGHTER-JET RED MISSILE SAFETY GUARD SWITCH
    if (style === "missile_guard") {
      this.roundRect(ctx, w.x, w.y, w.w, w.h, 10);
      ctx.fillStyle = "#0B0F17";
      ctx.fill();
      ctx.lineWidth = isOn ? 2.2 : 1.5;
      ctx.strokeStyle = isOn ? col : "#475569";
      if (isOn) { ctx.shadowColor = col; ctx.shadowBlur = 14; }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Yellow/black hazard stripe strip at top
      ctx.save();
      this.roundRect(ctx, w.x + 4, w.y + 4, w.w - 8, 15, 5);
      ctx.fillStyle = isOn ? col : "#1E293B";
      ctx.fill();
      ctx.fillStyle = isOn ? "#FFFFFF" : "#CBD5E1";
      ctx.font = `900 ${Math.max(8.5, Math.min(11, w.w * 0.095))}px Inter, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(title, cx, w.y + 11.5);
      ctx.restore();

      const bodyY = w.y + 23;
      const bodyH = w.h - 42;
      const guardW = Math.min(46, w.w * 0.44);

      if (isOn) {
        // Guard flipped OPEN (parked upright glow at top) + glowing ARMED toggle exposed!
        this.roundRect(ctx, cx - guardW / 2, bodyY, guardW, Math.max(10, bodyH * 0.34), 4);
        ctx.fillStyle = "rgba(239, 68, 68, 0.85)";
        ctx.strokeStyle = "#FCA5A5";
        ctx.lineWidth = 1.5;
        ctx.fill();
        ctx.stroke();
        // Exposed glowing toggle bat
        ctx.beginPath();
        ctx.arc(cx, bodyY + bodyH * 0.68, 8, 0, Math.PI * 2);
        ctx.fillStyle = "#F8FAFC";
        ctx.shadowColor = col;
        ctx.shadowBlur = 14 * pulse;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(cx, bodyY + bodyH * 0.68, 4, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
      } else {
        // Red safety flip cover CLOSED over switch
        this.roundRect(ctx, cx - guardW / 2, bodyY + 2, guardW, Math.max(18, bodyH - 4), 6);
        const cg = ctx.createLinearGradient(cx - guardW / 2, bodyY, cx + guardW / 2, bodyY + bodyH);
        cg.addColorStop(0, "#B91C1C");
        cg.addColorStop(0.5, "#DC2626");
        cg.addColorStop(1, "#7F1D1D");
        ctx.fillStyle = cg;
        ctx.fill();
        ctx.strokeStyle = "#F87171";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.font = "900 8px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("SAFE", cx, bodyY + bodyH * 0.5);
      }

      // Bottom ARMED/ON vs OFF pill
      const pw = Math.min(72, w.w - 16);
      this.roundRect(ctx, cx - pw / 2, w.y + w.h - 17, pw, 13, 4);
      ctx.fillStyle = isOn ? col : "#1E293B";
      ctx.fill();
      ctx.fillStyle = isOn ? "#FFFFFF" : "#94A3B8";
      ctx.font = "900 8.5px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(isOn ? (isLog ? "● REC ON" : "● ARMED ON") : "○ SAFE OFF", cx, w.y + w.h - 10.5);
      return;
    }

    // 3) 3D ILLUMINATED CAR ROCKER SWITCH
    if (style === "rocker") {
      this.roundRect(ctx, w.x, w.y, w.w, w.h, 10);
      ctx.fillStyle = "#0A0E17";
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = isOn ? col : "#334155";
      if (isOn) { ctx.shadowColor = col; ctx.shadowBlur = 12; }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Left Title + Status, Right 3D Illuminated Rocker Paddle
      const padW = Math.min(34, w.w * 0.30);
      const padH = Math.max(28, w.h - 16);
      const padX = w.x + w.w - padW - 9;
      const padY = w.y + (w.h - padH) / 2;

      // Recessed socket
      this.roundRect(ctx, padX - 2, padY - 2, padW + 4, padH + 4, 6);
      ctx.fillStyle = "#020617";
      ctx.fill();

      // Rocker paddle gradient tilts visibly UP (ON) vs DOWN (OFF)
      this.roundRect(ctx, padX, padY, padW, padH, 5);
      const rg = ctx.createLinearGradient(padX, padY, padX, padY + padH);
      if (isOn) {
        rg.addColorStop(0, col);
        rg.addColorStop(0.52, "#1E293B");
        rg.addColorStop(1, "#090D16");
      } else {
        rg.addColorStop(0, "#0F172A");
        rg.addColorStop(0.48, "#1E293B");
        rg.addColorStop(1, "#334155");
      }
      ctx.fillStyle = rg;
      ctx.fill();
      ctx.strokeStyle = isOn ? "#FFFFFF" : "#475569";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Illuminated I / O symbols on rocker
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "900 10px Inter, sans-serif";
      ctx.fillStyle = isOn ? "#FFFFFF" : "#475569";
      ctx.fillText("I", padX + padW / 2, padY + padH * 0.25);
      ctx.fillStyle = isOn ? "#64748B" : "#CBD5E1";
      ctx.fillText("O", padX + padW / 2, padY + padH * 0.76);

      // Left side label & bold ON/OFF pill
      const leftCx = w.x + (padX - w.x) / 2;
      ctx.fillStyle = isOn ? "#FFFFFF" : "#CBD5E1";
      ctx.font = `900 ${Math.max(9.5, Math.min(13, w.w * 0.105))}px Inter, sans-serif`;
      ctx.fillText(title, leftCx, w.y + w.h * 0.34);

      const pillW = Math.min(58, (padX - w.x) - 14);
      this.roundRect(ctx, leftCx - pillW / 2, w.y + w.h * 0.56, pillW, 16, 8);
      ctx.fillStyle = isOn ? col : "#1E293B";
      ctx.fill();
      ctx.fillStyle = isOn ? "#FFFFFF" : "#94A3B8";
      ctx.font = "900 9px Inter, sans-serif";
      ctx.fillText(isOn ? onWord : offWord, leftCx, w.y + w.h * 0.56 + 8);
      return;
    }

    // 4) BILLET ROUND / HALO MOTORSPORT PUSH-BUTTON (GREAT FOR HOLLEY LOG!)
    if (style === "race_push") {
      this.roundRect(ctx, w.x, w.y, w.w, w.h, 12);
      const bg = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.h);
      bg.addColorStop(0, isOn ? "#261015" : "#151C29");
      bg.addColorStop(1, "#070A10");
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.lineWidth = isOn ? 2.2 : 1.4;
      ctx.strokeStyle = isOn ? col : "#334155";
      if (isOn) { ctx.shadowColor = col; ctx.shadowBlur = 16 * pulse; }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Billet LED Halo Ring Button on left
      const r = Math.min(18, w.h * 0.34);
      const bx = w.x + r + 12;
      const by = w.y + w.h / 2;

      // Outer chrome ring
      ctx.beginPath();
      ctx.arc(bx, by, r + 3, 0, Math.PI * 2);
      ctx.fillStyle = "#475569";
      ctx.fill();

      // Glowing LED Halo Ring
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fillStyle = isOn ? col : "#1E293B";
      if (isOn) { ctx.shadowColor = col; ctx.shadowBlur = 16 * pulse; }
      ctx.fill();
      ctx.shadowBlur = 0;

      // Inner brushed push face
      ctx.beginPath();
      ctx.arc(bx, by, r * 0.72, 0, Math.PI * 2);
      const fg = ctx.createRadialGradient(bx - 3, by - 3, 1, bx, by, r * 0.72);
      fg.addColorStop(0, isOn ? "#FFFFFF" : "#64748B");
      fg.addColorStop(0.5, isOn ? col : "#1E293B");
      fg.addColorStop(1, "#090D16");
      ctx.fillStyle = fg;
      ctx.fill();

      // Right-side Title + Clear ON / OFF status badge
      const textX = bx + r + 10;
      const availW = w.x + w.w - textX - 8;
      const textCx = textX + availW / 2;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = isOn ? "#FFFFFF" : "#E2E8F0";
      ctx.font = `900 ${Math.max(9.5, Math.min(13, availW * 0.14))}px Inter, sans-serif`;
      ctx.fillText(title, textCx, w.y + w.h * 0.34);

      const bw = Math.min(64, availW);
      this.roundRect(ctx, textCx - bw / 2, w.y + w.h * 0.56, bw, 16, 8);
      ctx.fillStyle = isOn ? col : "#1E293B";
      ctx.fill();
      ctx.fillStyle = isOn ? "#FFFFFF" : "#94A3B8";
      ctx.font = "900 9px Inter, sans-serif";
      ctx.fillText(isOn ? onWord : offWord, textCx, w.y + w.h * 0.56 + 8);
      return;
    }

    // 5) DEFAULT: MOTEC / PRO-DASH BACKLIT LED TACTILE KEYPAD BUTTON
    this.roundRect(ctx, w.x, w.y, w.w, w.h, 10);
    const bgG = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.h);
    if (isOn) {
      bgG.addColorStop(0, col);
      bgG.addColorStop(1, "#180A0C");
    } else {
      bgG.addColorStop(0, "#1E2636");
      bgG.addColorStop(1, "#0B0F17");
    }
    ctx.fillStyle = bgG;
    if (isOn) { ctx.shadowColor = col; ctx.shadowBlur = 14; }
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = isOn ? 2.2 : 1.5;
    ctx.strokeStyle = isOn ? "#FFFFFF" : (w.bezel_color || "#475569");
    ctx.stroke();

    // Glowing Top Status LED bar
    const ledW = Math.min(44, w.w * 0.42);
    this.roundRect(ctx, cx - ledW / 2, w.y + 6, ledW, 4.5, 2.5);
    ctx.fillStyle = isOn ? "#FFFFFF" : "#334155";
    ctx.fill();

    // Button Title
    ctx.fillStyle = isOn ? "#FFFFFF" : "#E2E8F0";
    ctx.font = `900 ${Math.max(10, Math.min(13.5, w.h * 0.25))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(title, cx, w.y + w.h * 0.46);

    // Clear High-Contrast ON / OFF Badge Pill
    const pw = Math.min(62, w.w - 18);
    this.roundRect(ctx, cx - pw / 2, w.y + w.h - 19, pw, 14, 7);
    ctx.fillStyle = isOn ? "rgba(0,0,0,0.45)" : "#0F172A";
    ctx.fill();
    ctx.strokeStyle = isOn ? "#FEF08A" : "#334155";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = isOn ? "#FEF08A" : "#94A3B8";
    ctx.font = "900 8.8px Inter, sans-serif";
    ctx.fillText(isOn ? onWord : offWord, cx, w.y + w.h - 12);
  }

  /* ==================== 2. ICONIC HOLLEY / F1 SWEPT HOCKEY-STICK TACH ==================== */
  _drawSweptTach(ctx, w, meta, val, accent, settings, now) {
    const min = w.min ?? 0;
    const max = w.max ?? 7500;
    const redline = w.redline ?? 6500;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const segs = 38;
    const padX = 18;
    const padY = 14;
    const innerW = w.w - padX * 2;
    const innerH = w.h - padY * 2;
    const flash = val >= redline && Math.floor(now / 85) % 2 === 0;

    for (let i = 0; i < segs; i++) {
      const f = i / (segs - 1);
      const segVal = min + f * (max - min);
      const lit = pct >= (i + 0.3) / segs;

      // Hockey-stick rising curve on left 35%, flattening smoothly across top!
      const rise = f < 0.35 ? Math.pow(f / 0.35, 0.65) : 1.0;
      const sx = w.x + padX + f * innerW;
      const topY = w.y + padY + (1 - rise) * (innerH * 0.55);
      const barH = Math.max(18, innerH * (0.34 + 0.14 * f));
      const barW = Math.max(6, (innerW / segs) - 4);

      let col = "rgba(30, 41, 59, 0.72)";
      let glow = false;
      if (lit) {
        glow = true;
        if (flash) col = "#FF2A2A";
        else if (segVal >= redline) col = "#EF4444";
        else if (f > 0.72) col = "#F59E0B";
        else if (f > 0.42) col = "#22C55E";
        else col = accent === "#EF4444" ? "#38BDF8" : accent;
      }

      ctx.save();
      ctx.beginPath();
      // Slight italic racing slant on each segment!
      const slant = 6;
      ctx.moveTo(sx + slant, topY);
      ctx.lineTo(sx + barW + slant, topY);
      ctx.lineTo(sx + barW, topY + barH);
      ctx.lineTo(sx, topY + barH);
      ctx.closePath();
      ctx.fillStyle = col;
      if (glow) {
        ctx.shadowColor = col;
        ctx.shadowBlur = 10;
      }
      ctx.fill();
      ctx.restore();

      // Scale ticks every 1000 RPM
      if (i % 5 === 0) {
        ctx.fillStyle = segVal >= redline ? "#EF4444" : "#94A3B8";
        ctx.font = "800 10.5px Inter, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(String(Math.round(segVal / 1000)), sx + barW / 2, topY + barH + 13);
      }
    }

    // Huge italic racing RPM readout nestled in bottom-right pocket under the sweep
    ctx.fillStyle = w.text_color || settings.theme_text || "#FFFFFF";
    ctx.font = `italic 900 ${Math.min(54, w.h * 0.40)}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText(this.fmtValue(w.channel, val), w.x + w.w - 58, w.y + w.h - 8);

    ctx.fillStyle = accent;
    ctx.font = "900 13px Inter, system-ui, sans-serif";
    ctx.fillText(meta.unit || "RPM", w.x + w.w - 16, w.y + w.h - 15);
  }

  /* ==================== 3. 180° HALF-MOON ARCH GAUGE ==================== */
  _drawSemiGauge(ctx, w, meta, val, accent, settings) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h * 0.78;
    const R = Math.max(30, Math.min(w.w * 0.45, w.h * 0.68));
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const redline = w.redline ?? max * 0.85;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const startA = Math.PI;
    const endA = Math.PI * 2;
    const valA = startA + pct * Math.PI;

    // Background track
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(9, R * 0.18);
    ctx.strokeStyle = "#1E293B";
    ctx.beginPath();
    ctx.arc(cx, cy, R, startA, endA);
    ctx.stroke();

    // Redzone
    if (redline < max) {
      const ra = startA + ((redline - min) / (max - min)) * Math.PI;
      ctx.strokeStyle = "rgba(239, 68, 68, 0.35)";
      ctx.beginPath();
      ctx.arc(cx, cy, R, ra, endA);
      ctx.stroke();
    }

    // Active glowing sweep
    const col = val >= redline && redline < max ? (w.redline_color || "#EF4444") : accent;
    ctx.strokeStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, R, startA, valA);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Value + label
    ctx.fillStyle = w.text_color || settings.theme_text || "#F8FAFC";
    ctx.font = `italic 900 ${Math.max(18, Math.round(R * 0.44))}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(this.fmtValue(w.channel, val), cx, cy - R * 0.24);

    ctx.fillStyle = accent;
    ctx.font = "800 10.5px Inter, system-ui, sans-serif";
    ctx.fillText((w.label || meta.short).toUpperCase(), cx, w.y + w.h - 11);
  }

  /* ==================== 4. PRO NEON 270° ARC GAUGE ==================== */
  _drawArcGauge(ctx, w, meta, val, accent, settings) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2 + 4;
    const radius = Math.max(24, Math.min(w.w, w.h) / 2 - 20);
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const startA = Math.PI * 0.75;
    const endA = Math.PI * 2.25;
    const valA = startA + pct * (endA - startA);

    // Inner tech ring
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.74, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(148,163,184,0.14)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Tick marks along outer ring
    for (let i = 0; i <= 24; i++) {
      const a = startA + (i / 24) * (endA - startA);
      const isMaj = i % 4 === 0;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (radius + 7), cy + Math.sin(a) * (radius + 7));
      ctx.lineTo(cx + Math.cos(a) * (radius + (isMaj ? 13 : 10)), cy + Math.sin(a) * (radius + (isMaj ? 13 : 10)));
      ctx.strokeStyle = i >= 20 ? "#EF4444" : isMaj ? "rgba(248,250,252,0.6)" : "rgba(148,163,184,0.28)";
      ctx.lineWidth = isMaj ? 1.8 : 1;
      ctx.stroke();
    }

    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(9, radius * 0.17);
    ctx.strokeStyle = "#1E293B";
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startA, endA);
    ctx.stroke();

    ctx.strokeStyle = "rgba(239, 68, 68, 0.35)";
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startA + 0.85 * (endA - startA), endA);
    ctx.stroke();

    const col = pct > 0.86 ? (w.redline_color || "#EF4444") : accent;
    ctx.strokeStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startA, valA);
    ctx.stroke();
    ctx.shadowBlur = 0;

    const fontSize = Math.max(16, Math.min(44, radius * 0.48));
    ctx.fillStyle = w.text_color || settings.theme_text || "#F8FAFC";
    ctx.font = `italic 900 ${fontSize}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(this.fmtValue(w.channel, val), cx, cy - 2);

    ctx.fillStyle = "#94A3B8";
    ctx.font = `700 ${Math.max(10, fontSize * 0.32)}px Inter, system-ui, sans-serif`;
    ctx.fillText(meta.unit || "", cx, cy + fontSize * 0.56);

    ctx.fillStyle = accent;
    ctx.font = `800 ${Math.max(11, Math.min(14, w.w * 0.065))}px Inter, system-ui, sans-serif`;
    ctx.fillText((w.label || meta.short).toUpperCase(), cx, w.y + w.h - 13);
  }

  /* ==================== 5. RECESSED SHIFT LIGHT LENS BAR ==================== */
  _drawShiftBar(ctx, w, sh, rpm, now) {
    const startRpm = sh?.start_rpm ?? 4800;
    const shiftRpm = sh?.shift_rpm ?? 6600;
    const count = Math.max(6, Math.min(20, sh?.led_count ?? 14));
    const padX = 12;
    const step = (w.w - padX * 2) / count;
    const rad = Math.max(4, Math.min(step * 0.36, (w.h - 10) / 2));
    const cy = w.y + w.h / 2;
    const flashAll = rpm >= shiftRpm && Math.floor(now / 85) % 2 === 0;

    for (let i = 0; i < count; i++) {
      const frac = (i + 1) / count;
      const thresh = startRpm + frac * (shiftRpm - startRpm);
      let col = "#182030";
      let lit = false;
      if (flashAll) {
        col = "#FF2A2A";
        lit = true;
      } else if (rpm >= thresh) {
        col = frac < 0.5 ? "#22C55E" : frac < 0.8 ? "#F59E0B" : "#EF4444";
        lit = true;
      }
      const cx = w.x + padX + step * (i + 0.5);

      // Chrome housing bezel ring
      ctx.beginPath();
      ctx.arc(cx, cy, rad + 1.5, 0, Math.PI * 2);
      ctx.fillStyle = "#334155";
      ctx.fill();

      // LED lens
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fillStyle = col;
      if (lit) {
        ctx.shadowColor = col;
        ctx.shadowBlur = 14;
      }
      ctx.fill();
      ctx.shadowBlur = 0;

      // Specular glass glint
      ctx.beginPath();
      ctx.arc(cx - rad * 0.28, cy - rad * 0.28, rad * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = lit ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.12)";
      ctx.fill();
    }
  }

  /* ==================== 6. SEGMENTED LED BAR / FUEL E-F GAUGE ==================== */
  _drawBarGauge(ctx, w, meta, val, accent, settings) {
    const pad = 10;
    const min = w.min ?? meta.min;
    const max = w.max ?? meta.max;
    const redline = w.redline ?? max * 0.85;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const isFuel = w.channel === "fuel_level";

    ctx.fillStyle = settings.theme_muted || "#94A3B8";
    ctx.font = "800 10.5px Inter, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText((isFuel ? "⛽ " : "") + (w.label || meta.short).toUpperCase(), w.x + pad, w.y + 6);

    ctx.fillStyle = isFuel && val < 18 ? "#EF4444" : (w.text_color || settings.theme_text || "#F8FAFC");
    ctx.font = `italic 900 ${Math.max(13, Math.min(22, w.h * 0.34))}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "right";
    const sep = meta.unit === "%" ? "" : " ";
    ctx.fillText(`${this.fmtValue(w.channel, val)}${meta.unit ? sep + meta.unit : ""}`, w.x + w.w - pad, w.y + 4);

    const barX = w.x + pad;
    const barY = w.y + Math.max(22, w.h * 0.44);
    const barW = w.w - pad * 2;
    const barH = Math.max(9, w.h - (barY - w.y) - (isFuel && w.h >= 56 ? 15 : 8));
    const segs = Math.max(10, Math.min(44, Math.floor(barW / 12)));
    const gap = 3;
    const segW = (barW - gap * (segs - 1)) / segs;

    for (let i = 0; i < segs; i++) {
      const segPct = (i + 1) / segs;
      const segVal = min + segPct * (max - min);
      const lit = pct >= (i + 0.3) / segs;
      let col = "#1B2435";
      if (lit) {
        if (isFuel) col = pct < 0.2 ? "#EF4444" : pct < 0.35 ? "#F59E0B" : accent;
        else if (segVal >= redline) col = "#EF4444";
        else if (segPct > 0.72) col = "#F59E0B";
        else col = accent;
      }
      this.roundRect(ctx, barX + i * (segW + gap), barY, segW, barH, 3);
      ctx.fillStyle = col;
      if (lit) {
        ctx.shadowColor = col;
        ctx.shadowBlur = 6;
      }
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    if (isFuel && w.h >= 56) {
      ctx.fillStyle = "#94A3B8";
      ctx.font = "800 9.5px Inter, system-ui, sans-serif";
      ctx.textBaseline = "bottom";
      ctx.textAlign = "left";   ctx.fillText("E", barX, w.y + w.h - 3);
      ctx.textAlign = "center"; ctx.fillText("1/2", barX + barW / 2, w.y + w.h - 3);
      ctx.textAlign = "right";  ctx.fillText("F", barX + barW, w.y + w.h - 3);
    }
  }

  /* ==================== 7. PRO DIGITAL MOTORSPORT CARD ==================== */
  _drawDigital(ctx, w, meta, val, peak, accent, settings) {
    const rawLbl = (w.label !== undefined && w.label !== null) ? String(w.label).trim() : (meta.short || "");
    const lbl = rawLbl.toUpperCase();
    const compact = w.h < 52;
    const hasHeader = lbl.length > 0;

    // Auto-contrast text color when widget sets an explicit dark or light bg_color
    let autoText = settings.theme_text || "#F8FAFC";
    let autoMuted = settings.theme_muted || "#94A3B8";
    if (w.bg_color && /^#[0-9a-f]{6}$/i.test(w.bg_color)) {
      const hex = w.bg_color.slice(1);
      const lum = (parseInt(hex.slice(0, 2), 16) * 299 + parseInt(hex.slice(2, 4), 16) * 587 + parseInt(hex.slice(4, 6), 16) * 114) / 1000;
      autoText = lum < 128 ? "#F8FAFC" : "#0F172A";
      autoMuted = lum < 128 ? "#94A3B8" : "#475569";
    }

    if (hasHeader) {
      if (!w.borderless) {
        // Glowing top accent stripe (slim & clean on compact cards)
        ctx.fillStyle = accent;
        ctx.shadowColor = accent;
        ctx.shadowBlur = compact ? 4 : 6;
        this.roundRect(ctx, w.x + 9, w.y + (compact ? 2.5 : 4), Math.min(42, w.w * 0.30), compact ? 2 : 3, 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      ctx.fillStyle = autoMuted;
      ctx.font = `800 ${compact ? 8.5 : 10.5}px Inter, system-ui, sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(lbl, w.x + 10, w.y + (compact ? 6.5 : 10));

      const unitStr = (meta.unit || "").trim();
      const dupUnit = unitStr.toUpperCase() === lbl || lbl.endsWith(" " + unitStr.toUpperCase());
      if (unitStr && !dupUnit && w.w >= 78) {
        ctx.fillStyle = "#64748B";
        ctx.font = `700 ${compact ? 8.5 : 10.5}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "right";
        ctx.fillText(unitStr, w.x + w.w - 10, w.y + (compact ? 6.5 : 10));
      }
    }

    const valStr = this.fmtValue(w.channel, val);
    const heightRatio = !hasHeader ? 0.68 : compact ? 0.44 : 0.54;
    const maxFont = Math.min(w.h * heightRatio, (w.w - 14) / Math.max(1.9, valStr.length * 0.62));
    const fsz = Math.max(14, Math.min(64, maxFont));
    ctx.fillStyle = w.text_color || autoText;
    ctx.font = `italic 900 ${fsz}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const valY = !hasHeader
      ? w.y + w.h * 0.53
      : compact
      ? w.y + w.h * 0.67
      : w.y + w.h * (w.show_peak ? 0.52 : 0.59);
    ctx.fillText(valStr, w.x + w.w / 2, valY);

    // Mini bottom live level bar for larger tiles
    if (w.h >= 66 && w.channel !== "gear") {
      const pct = Math.max(0, Math.min(1, (val - meta.min) / Math.max(0.001, meta.max - meta.min)));
      const bx = w.x + 10;
      const bw = w.w - 20;
      const by = w.y + w.h - 7;
      ctx.fillStyle = "rgba(30,41,59,0.7)";
      ctx.fillRect(bx, by, bw, 3);
      ctx.fillStyle = accent;
      ctx.fillRect(bx, by, bw * pct, 3);
    }

    if (w.show_peak && w.h >= 68) {
      ctx.fillStyle = accent;
      ctx.font = "800 10px Inter, system-ui, sans-serif";
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.fillText(`PK ${this.fmtValue(w.channel, peak)}`, w.x + w.w - 10, w.y + w.h - 10);
    }
  }

  /* ==================== 8. DUAL COMPARE WITH CENTER-ZERO DELTA BAR ==================== */
  _drawDualCompare(ctx, w, meta, val, tgt, accent) {
    const diff = val - tgt;
    const isAfr = w.channel.startsWith("afr");
    const bad = isAfr ? diff > 0.7 : Math.abs(diff) > 3.5;

    ctx.fillStyle = "#94A3B8";
    ctx.font = "800 10.5px Inter, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText((w.label || meta.short).toUpperCase(), w.x + 10, w.y + 7);

    const fsz = Math.max(17, Math.min(40, w.h * 0.36));
    ctx.fillStyle = bad ? "#EF4444" : accent;
    ctx.font = `italic 900 ${fsz}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(this.fmtValue(w.channel, val), w.x + w.w / 2, w.y + w.h * 0.45);

    // Center-zero deviation bar
    const bx = w.x + 14;
    const bw = w.w - 28;
    const by = w.y + w.h - 21;
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(bx, by, bw, 4);
    const maxSpan = isAfr ? 2.5 : 8.0;
    const norm = Math.max(-1, Math.min(1, diff / maxSpan));
    ctx.fillStyle = bad ? "#EF4444" : "#22C55E";
    if (norm >= 0) ctx.fillRect(bx + bw / 2, by, (bw / 2) * norm, 4);
    else ctx.fillRect(bx + bw / 2 + (bw / 2) * norm, by, -(bw / 2) * norm, 4);
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(bx + bw / 2 - 1, by - 1, 2, 6);

    const sign = diff >= 0 ? "+" : "";
    ctx.fillStyle = bad ? "#FCA5A5" : "#94A3B8";
    ctx.font = "700 10px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(`TGT ${tgt.toFixed(meta.decimals)} (${sign}${diff.toFixed(meta.decimals)})`, w.x + w.w / 2, w.y + w.h - 4);
  }

  _drawChart(ctx, w, meta, val, hist, accent) {
    const pad = 10;
    ctx.fillStyle = accent;
    ctx.font = "800 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText((w.label || meta.short).toUpperCase(), w.x + pad, w.y + 7);

    ctx.fillStyle = "#F8FAFC";
    ctx.font = "italic 900 15px Inter, system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(`${this.fmtValue(w.channel, val)} ${meta.unit || ""}`, w.x + w.w - pad, w.y + 5);

    const gx = w.x + pad;
    const gy = w.y + 26;
    const gw = w.w - pad * 2;
    const gh = w.h - 34;

    ctx.fillStyle = "#06090F";
    this.roundRect(ctx, gx, gy, gw, gh, 6);
    ctx.fill();

    ctx.strokeStyle = "rgba(148,163,184,0.12)";
    ctx.lineWidth = 1;
    for (let r = 1; r <= 3; r++) {
      const yy = gy + (gh * r) / 4;
      ctx.beginPath(); ctx.moveTo(gx, yy); ctx.lineTo(gx + gw, yy); ctx.stroke();
    }

    if (hist.length > 1) {
      const min = w.min ?? meta.min;
      const max = w.max ?? meta.max;
      ctx.beginPath();
      hist.forEach((v, idx) => {
        const px = gx + (idx / Math.max(1, hist.length - 1)) * gw;
        const norm = Math.max(0, Math.min(1, (v - min) / Math.max(0.001, max - min)));
        const py = gy + gh - norm * gh;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.4;
      ctx.shadowColor = accent;
      ctx.shadowBlur = 8;
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.lineTo(gx + gw, gy + gh);
      ctx.lineTo(gx, gy + gh);
      ctx.closePath();
      const fillG = ctx.createLinearGradient(0, gy, 0, gy + gh);
      fillG.addColorStop(0, accent + "48");
      fillG.addColorStop(1, accent + "04");
      ctx.fillStyle = fillG;
      ctx.fill();
    }
  }

  _drawPill(ctx, w, val) {
    const on = val > 0.5;
    ctx.fillStyle = on ? "#05070B" : "#64748B";
    ctx.font = "900 11.5px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((w.label || "STATUS").toUpperCase(), w.x + w.w / 2, w.y + w.h / 2);
  }

  _drawDragTimer(ctx, w, drag, accent) {
    ctx.fillStyle = accent;
    ctx.font = "800 12px Inter, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText((w.label || "0-60 / DRAG SLIP").toUpperCase(), w.x + 12, w.y + 10);

    const badgeCol = drag.status === "RUNNING" ? "#22C55E" : drag.status === "ARMED" ? "#F59E0B" : "#38BDF8";
    ctx.fillStyle = badgeCol;
    ctx.font = "900 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(drag.status, w.x + w.w - 12, w.y + 10);

    const rows = [
      ["0 - 60 MPH", drag.t0_60 ? `${drag.t0_60.toFixed(2)} s` : "--.-- s"],
      ["60 - 130 MPH", drag.t60_130 ? `${drag.t60_130.toFixed(2)} s` : "--.-- s"],
      ["60 FT", drag.t60 ? `${drag.t60.toFixed(2)} s` : "--.-- s"],
      ["1/8 MILE", drag.tEighth ? `${drag.tEighth.toFixed(2)}s @ ${drag.mphEighth.toFixed(0)}` : "--.--s"],
      ["1/4 MILE", drag.tQuarter ? `${drag.tQuarter.toFixed(2)}s @ ${drag.mphQuarter.toFixed(0)}` : "--.--s"],
    ];

    const startY = w.y + 38;
    const rowH = Math.max(24, (w.h - 48) / rows.length);
    rows.forEach(([k, v], i) => {
      const y = startY + i * rowH;
      ctx.fillStyle = "#94A3B8";
      ctx.font = "700 13px Inter, system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(k, w.x + 14, y);

      ctx.fillStyle = "#F8FAFC";
      ctx.font = "900 17px Cascadia Code, Consolas, monospace";
      ctx.textAlign = "right";
      ctx.fillText(v, w.x + w.w - 14, y - 2);
    });
  }

  _drawMediaWidget(ctx, w, project, mediaLibrary, accent) {
    ctx.save();
    this.roundRect(ctx, w.x + 1, w.y + 1, w.w - 2, w.h - 2, 9);
    ctx.clip();

    const targetId = w.media_id || project.settings?.boot_media_id;
    const item = mediaLibrary.find((m) => m.id === targetId) || mediaLibrary[0];
    let drew = false;
    if (item) {
      const rec = this.getOrLoadMedia(item);
      drew = this.drawCoverMedia(ctx, rec, w.x, w.y, w.w, w.h);
    }

    if (!drew) {
      const grad = ctx.createLinearGradient(w.x, w.y, w.x + w.w, w.y + w.h);
      grad.addColorStop(0, "#111827");
      grad.addColorStop(1, "#24101A");
      ctx.fillStyle = grad;
      ctx.fillRect(w.x, w.y, w.w, w.h);

      ctx.fillStyle = accent;
      ctx.font = "900 34px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("▶", w.x + w.w / 2, w.y + w.h / 2 - 20);

      ctx.fillStyle = "#F8FAFC";
      ctx.font = "800 14px Inter, system-ui, sans-serif";
      ctx.fillText("CUSTOM VIDEO / SHOW LOOP", w.x + w.w / 2, w.y + w.h / 2 + 16);

      ctx.fillStyle = "#94A3B8";
      ctx.font = "600 11.5px Inter, system-ui, sans-serif";
      ctx.fillText("Upload MP4 / GIF / Image in Tab 2 to play here!", w.x + w.w / 2, w.y + w.h / 2 + 38);
    }

    ctx.fillStyle = "rgba(5, 8, 14, 0.72)";
    ctx.fillRect(w.x, w.y, w.w, 26);
    ctx.fillStyle = "#F8FAFC";
    ctx.font = "800 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`▶  ${(w.label || (item ? item.name : "VIDEO PLAYER")).toUpperCase()}`, w.x + 10, w.y + 13);
    ctx.restore();
  }

  /* ==================== SUPERCAR COMPOUND GAUGES (GAUGES INSIDE GAUGES) ==================== */
  _comboVal(sim, chId, minV, maxV, sweepFrac) {
    if (sweepFrac !== null && sweepFrac !== undefined) {
      return minV + sweepFrac * (maxV - minV);
    }
    return sim.values[chId] ?? minV;
  }

  _drawComboLfaRing(ctx, w, sim, accent, settings, sweepFrac) {
    // Lexus LFA / Ferrari All-In-One Moving-Ring Dial:
    // Outer 270° RPM Ring + Inner Left Curved Fuel Arc + Inner Right Curved Coolant Arc
    // + Center Floating Metallic Ring with Huge Digital MPH, Gear Badge & Boost Micro-Pill
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.min(w.w, w.h) / 2 - 4;
    if (R < 34) return;

    const minV = w.min ?? 0;
    const maxV = w.max ?? 8500;
    const redline = w.redline ?? 7000;
    const rpm = this._comboVal(sim, "rpm", minV, maxV, sweepFrac);
    const vss = this._comboVal(sim, "vss", 0, 160, sweepFrac);
    const fuel = this._comboVal(sim, "fuel_level", 0, 100, sweepFrac);
    const clt = this._comboVal(sim, "clt", 100, 250, sweepFrac);
    const boost = this._comboVal(sim, "boost_psi", -15, 25, sweepFrac);
    const gear = Math.round(sim.values.gear ?? 0);

    const frac = Math.max(0, Math.min(1, (rpm - minV) / Math.max(1, maxV - minV)));
    const redFrac = Math.max(0, Math.min(1, (redline - minV) / Math.max(1, maxV - minV)));
    const inRed = rpm >= redline;
    const redCol = w.redline_color || "#EF4444";
    const ringCol = inRed ? redCol : accent;
    const bezelCol = w.bezel_color || "#94A3B8";
    const textCol = w.text_color || "#FFFFFF";
    const tickCol = w.tick_color || "#E2E8F0";

    // Outer deep shadow & machined titanium ring bezel
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.75)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 5;
    const rimG = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    rimG.addColorStop(0, "#F8FAFC");
    rimG.addColorStop(0.28, bezelCol);
    rimG.addColorStop(0.55, "#1E293B");
    rimG.addColorStop(0.82, "#CBD5E1");
    rimG.addColorStop(1, "#0F172A");
    ctx.fillStyle = rimG;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Inner recessed obsidian carbon dial dish
    const faceR = R * 0.92;
    const faceG = ctx.createRadialGradient(cx, cy - faceR * 0.2, faceR * 0.08, cx, cy, faceR);
    faceG.addColorStop(0, w.bg_color || "#141A24");
    faceG.addColorStop(0.75, "#090C12");
    faceG.addColorStop(1, "#04060A");
    ctx.fillStyle = faceG;
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.fill();

    // Subtle redline ambient halo when near/above redline (classic LFA shift mood!)
    if (frac > redFrac - 0.08) {
      const halo = ctx.createRadialGradient(cx, cy, faceR * 0.45, cx, cy, faceR);
      halo.addColorStop(0, "rgba(0,0,0,0)");
      halo.addColorStop(1, inRed ? "rgba(239,68,68,0.42)" : "rgba(250,204,21,0.18)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Outer 270° RPM Swept Track (135° -> 405°)
    const startA = (135 * Math.PI) / 180;
    const sweepA = (270 * Math.PI) / 180;
    const rpmR = faceR * 0.87;
    const rpmW = Math.max(7, R * 0.082);

    ctx.lineCap = "butt";
    ctx.strokeStyle = "rgba(148,163,184,0.14)";
    ctx.lineWidth = rpmW;
    ctx.beginPath();
    ctx.arc(cx, cy, rpmR, startA, startA + sweepA);
    ctx.stroke();

    // Redline zone band
    ctx.strokeStyle = redCol + "66";
    ctx.lineWidth = rpmW;
    ctx.beginPath();
    ctx.arc(cx, cy, rpmR, startA + sweepA * redFrac, startA + sweepA);
    ctx.stroke();

    // Active glowing RPM sweep arc
    if (frac > 0.004) {
      ctx.save();
      ctx.strokeStyle = ringCol;
      ctx.shadowColor = ringCol;
      ctx.shadowBlur = inRed ? 16 : 10;
      ctx.lineWidth = rpmW;
      ctx.beginPath();
      ctx.arc(cx, cy, rpmR, startA, startA + sweepA * frac);
      ctx.stroke();
      ctx.restore();
    }

    // RPM Ticks & Numerals (0..8)
    const maxK = Math.max(6, Math.min(10, Math.floor(maxV / 1000)));
    const numTicks = maxK;
    const fontSz = Math.max(9, Math.round(R * 0.092));
    for (let i = 0; i <= numTicks * 2; i++) {
      const f = i / (numTicks * 2);
      const a = startA + sweepA * f;
      const isMaj = i % 2 === 0;
      const isRedT = f >= redFrac;
      const r1 = rpmR + rpmW * 0.5;
      const r2 = isMaj ? rpmR - rpmW * 0.72 : rpmR - rpmW * 0.36;
      ctx.strokeStyle = isRedT ? redCol : tickCol;
      ctx.lineWidth = isMaj ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      ctx.stroke();

      if (isMaj) {
        const nr = rpmR - rpmW * 1.28;
        ctx.fillStyle = isRedT ? redCol : tickCol;
        ctx.font = `800 ${fontSz}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(Math.round((minV + (maxK * 1000 - minV) * f) / 1000)), cx + Math.cos(a) * nr, cy + Math.sin(a) * nr);
      }
    }

    // Glowing moving LFA cursor needle tip on outer ring
    const curA = startA + sweepA * frac;
    ctx.save();
    ctx.strokeStyle = w.needle_color || "#FFFFFF";
    ctx.shadowColor = ringCol;
    ctx.shadowBlur = 12;
    ctx.lineWidth = Math.max(2.6, R * 0.022);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(curA) * (rpmR - rpmW * 0.9), cy + Math.sin(curA) * (rpmR - rpmW * 0.9));
    ctx.lineTo(cx + Math.cos(curA) * (rpmR + rpmW * 0.65), cy + Math.sin(curA) * (rpmR + rpmW * 0.65));
    ctx.stroke();
    ctx.restore();

    // ===== INNER-LEFT CURVED SUB-GAUGE: FUEL TANK (E -> F) =====
    const subR = faceR * 0.64;
    const subW = Math.max(5, R * 0.044);
    const fuelStart = (146 * Math.PI) / 180; // bottom-left (E)
    const fuelEnd = (214 * Math.PI) / 180;   // top-left (F)
    const fuelFrac = Math.max(0, Math.min(1, fuel / 100));
    const fuelSegs = 10;
    for (let s = 0; s < fuelSegs; s++) {
      const sf0 = s / fuelSegs;
      const sf1 = (s + 0.78) / fuelSegs;
      const a0 = fuelStart + (fuelEnd - fuelStart) * sf0;
      const a1 = fuelStart + (fuelEnd - fuelStart) * sf1;
      const lit = fuelFrac >= (s + 0.3) / fuelSegs;
      const col = fuel <= 18 ? "#EF4444" : s < 2 ? "#F59E0B" : "#22C55E";
      ctx.strokeStyle = lit ? col : "rgba(148,163,184,0.16)";
      ctx.lineWidth = subW;
      ctx.beginPath();
      ctx.arc(cx, cy, subR, a0, a1);
      ctx.stroke();
    }
    const subLblSz = Math.max(8, Math.round(R * 0.066));
    ctx.font = `800 ${subLblSz}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#22C55E";
    ctx.fillText("F", cx + Math.cos(fuelEnd + 0.14) * subR, cy + Math.sin(fuelEnd + 0.14) * subR);
    ctx.fillStyle = fuel <= 18 ? "#EF4444" : "#94A3B8";
    ctx.fillText("E", cx + Math.cos(fuelStart - 0.14) * subR, cy + Math.sin(fuelStart - 0.14) * subR);
    ctx.fillStyle = "#94A3B8";
    ctx.font = `700 ${Math.max(6.5, Math.round(R * 0.052))}px Inter, sans-serif`;
    ctx.fillText(`FUEL`, cx - faceR * 0.505, cy - 6);
    ctx.fillStyle = "#E2E8F0";
    ctx.font = `800 ${Math.max(7.5, Math.round(R * 0.06))}px Cascadia Code, Consolas, monospace`;
    ctx.fillText(`${Math.round(fuel)}%`, cx - faceR * 0.505, cy + 6);

    // ===== INNER-RIGHT CURVED SUB-GAUGE: COOLANT TEMP (C -> H) =====
    const cltStart = (34 * Math.PI) / 180;   // bottom-right (C)
    const cltEnd = (-34 * Math.PI) / 180;    // top-right (H)
    const cltFrac = Math.max(0, Math.min(1, (clt - 100) / 150));
    for (let s = 0; s < fuelSegs; s++) {
      const sf0 = s / fuelSegs;
      const sf1 = (s + 0.78) / fuelSegs;
      const a0 = cltStart + (cltEnd - cltStart) * sf0;
      const a1 = cltStart + (cltEnd - cltStart) * sf1;
      const lit = cltFrac >= (s + 0.3) / fuelSegs;
      const col = s >= 8 ? "#EF4444" : s >= 6 ? "#F59E0B" : "#38BDF8";
      ctx.strokeStyle = lit ? col : "rgba(148,163,184,0.16)";
      ctx.lineWidth = subW;
      ctx.beginPath();
      ctx.arc(cx, cy, subR, a1, a0);
      ctx.stroke();
    }
    ctx.font = `800 ${subLblSz}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = clt >= 215 ? "#EF4444" : "#FB923C";
    ctx.fillText("H", cx + Math.cos(cltEnd - 0.14) * subR, cy + Math.sin(cltEnd - 0.14) * subR);
    ctx.fillStyle = "#38BDF8";
    ctx.fillText("C", cx + Math.cos(cltStart + 0.14) * subR, cy + Math.sin(cltStart + 0.14) * subR);
    ctx.fillStyle = "#94A3B8";
    ctx.font = `700 ${Math.max(6.5, Math.round(R * 0.052))}px Inter, sans-serif`;
    ctx.fillText(`CLT`, cx + faceR * 0.505, cy - 6);
    ctx.fillStyle = clt >= 215 ? "#EF4444" : "#E2E8F0";
    ctx.font = `800 ${Math.max(7.5, Math.round(R * 0.06))}px Cascadia Code, Consolas, monospace`;
    ctx.fillText(`${Math.round(clt)}°`, cx + faceR * 0.505, cy + 6);

    // ===== FLOATING METALLIC CENTER LFA RING (HUGE MPH + GEAR + BOOST) =====
    const coreR = faceR * 0.39;
    const coreRim = ctx.createLinearGradient(cx - coreR, cy - coreR, cx + coreR, cy + coreR);
    coreRim.addColorStop(0, "#E2E8F0");
    coreRim.addColorStop(0.5, "#334155");
    coreRim.addColorStop(1, "#94A3B8");
    ctx.strokeStyle = coreRim;
    ctx.lineWidth = Math.max(2.4, R * 0.022);
    ctx.fillStyle = "#06090F";
    ctx.beginPath();
    ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Digital RPM tiny header at top of center ring
    ctx.fillStyle = ringCol;
    ctx.font = `800 ${Math.max(8, Math.round(R * 0.07))}px Cascadia Code, Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${Math.round(rpm)} RPM`, cx, cy - coreR * 0.56);

    // Giant Italic Digital MPH
    ctx.fillStyle = textCol;
    ctx.font = `italic 900 ${Math.max(22, Math.round(R * 0.34))}px Inter, system-ui, sans-serif`;
    ctx.fillText(String(Math.round(vss)), cx, cy - coreR * 0.06);

    ctx.fillStyle = "#94A3B8";
    ctx.font = `800 ${Math.max(8, Math.round(R * 0.072))}px Inter, sans-serif`;
    ctx.fillText("MPH", cx, cy + coreR * 0.34);

    // Glowing Gear Pill tucked cleanly at bottom of center ring
    const gBoxW = coreR * 0.56;
    const gBoxH = coreR * 0.42;
    this.roundRect(ctx, cx - gBoxW / 2, cy + coreR * 0.52, gBoxW, gBoxH, 5);
    ctx.fillStyle = inRed ? redCol : ringCol + "28";
    ctx.fill();
    ctx.strokeStyle = inRed ? "#FFFFFF" : ringCol;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = inRed ? "#FFFFFF" : ringCol;
    ctx.font = `900 ${Math.max(10, Math.round(R * 0.11))}px Inter, sans-serif`;
    ctx.fillText(gear <= 0 ? "N" : `G${gear}`, cx, cy + coreR * 0.52 + gBoxH / 2);

    // Bottom open-arch Boost PSI badge inside outer rim (6 o'clock)
    const bPillW = R * 0.66;
    const bPillH = Math.max(18, R * 0.145);
    const bPillY = cy + faceR * 0.68;
    this.roundRect(ctx, cx - bPillW / 2, bPillY - bPillH / 2, bPillW, bPillH, 6);
    ctx.fillStyle = "rgba(10, 15, 24, 0.92)";
    ctx.fill();
    ctx.strokeStyle = boost > 0.5 ? ringCol : "#334155";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = boost > 0.5 ? ringCol : "#94A3B8";
    ctx.font = `800 ${Math.max(8.5, Math.round(R * 0.078))}px Cascadia Code, Consolas, monospace`;
    ctx.fillText(`${boost >= 0 ? "+" : ""}${boost.toFixed(1)} PSI`, cx, bPillY);

    // Curved sapphire glass specular highlight
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.clip();
    const gloss = ctx.createLinearGradient(cx, cy - faceR, cx, cy);
    gloss.addColorStop(0, "rgba(255,255,255,0.12)");
    gloss.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gloss;
    ctx.beginPath();
    ctx.ellipse(cx, cy - faceR * 0.58, faceR * 0.85, faceR * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawComboBugattiChrono(ctx, w, meta, val, sim, accent, settings, sweepFrac) {
    // Bugatti Chiron / Pagani Watchmaker Triple-Subdial Chronometer:
    // Outer sweeping main dial (RPM or MPH) + Top Digital Jewel Aperture + 3 Embedded Sweeping Mini-Subdials INSIDE!
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.min(w.w, w.h) / 2 - 4;
    if (R < 36) return;

    const minV = w.min ?? meta.min ?? 0;
    const maxV = w.max ?? meta.max ?? 100;
    const redline = w.redline ?? maxV * 0.85;
    const isRpm = w.channel === "rpm";
    const isVss = w.channel === "vss";
    const frac = Math.max(0, Math.min(1, (val - minV) / Math.max(1e-5, maxV - minV)));
    const redFrac = Math.max(0, Math.min(1, (redline - minV) / Math.max(1e-5, maxV - minV)));

    const bezelCol = w.bezel_color || settings.theme_bezel || "#E2E8F0";
    const faceCol = w.bg_color || "#0E131D";
    const tickCol = w.tick_color || "#F8FAFC";
    const textCol = w.text_color || "#FFFFFF";
    const needleCol = w.needle_color || settings.theme_needle || "#EF4444";
    const redCol = w.redline_color || "#EF4444";

    // Multi-stepped Swiss Horology Bezel
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.78)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 5;
    const bG = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    bG.addColorStop(0, "#FFFFFF");
    bG.addColorStop(0.22, bezelCol);
    bG.addColorStop(0.5, "#334155");
    bG.addColorStop(0.78, bezelCol);
    bG.addColorStop(1, "#0F172A");
    ctx.fillStyle = bG;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Inner chamfer ring
    const innerRimR = R * 0.93;
    ctx.strokeStyle = "rgba(0,0,0,0.65)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, innerRimR, 0, Math.PI * 2);
    ctx.stroke();

    // Guilloché concentric watch dial face
    const faceR = R * 0.91;
    const fG = ctx.createRadialGradient(cx, cy - faceR * 0.25, faceR * 0.05, cx, cy, faceR);
    fG.addColorStop(0, faceCol);
    fG.addColorStop(0.8, "#090D14");
    fG.addColorStop(1, "#04060A");
    ctx.fillStyle = fG;
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.fill();

    // Fine concentric watchmaker guilloché grooves
    ctx.strokeStyle = "rgba(255,255,255,0.03)";
    ctx.lineWidth = 0.8;
    for (let rr = faceR * 0.22; rr < faceR * 0.95; rr += 5) {
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Outer scale ticks (135° to 405°)
    const startA = (135 * Math.PI) / 180;
    const sweepA = (270 * Math.PI) / 180;
    const majorCount = isRpm ? Math.max(6, Math.round(maxV / 1000)) : 8;
    const totalMinor = majorCount * 5;
    for (let i = 0; i <= totalMinor; i++) {
      const f = i / totalMinor;
      const a = startA + sweepA * f;
      const isMaj = i % 5 === 0;
      const isRedT = f >= redFrac;
      const rOut = faceR * 0.95;
      const rIn = isMaj ? faceR * 0.83 : faceR * 0.89;
      ctx.strokeStyle = isRedT ? redCol : isMaj ? tickCol : "rgba(226,232,240,0.35)";
      ctx.lineWidth = isMaj ? 2.1 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
      ctx.lineTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      ctx.stroke();

      if (isMaj) {
        const valAt = minV + (maxV - minV) * f;
        const lbl = isRpm ? String(Math.round(valAt / 1000)) : String(Math.round(valAt));
        const nr = faceR * 0.72;
        ctx.fillStyle = isRedT ? redCol : tickCol;
        ctx.font = `800 ${Math.max(9, Math.round(R * 0.09))}px Georgia, Inter, serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(lbl, cx + Math.cos(a) * nr, cy + Math.sin(a) * nr);
      }
    }

    // Top 12 o'clock Jewel Aperture (shows opposite primary metric: MPH/RPM + Gear)
    const apW = faceR * 0.56;
    const apH = Math.max(18, faceR * 0.17);
    const apY = cy - faceR * 0.42;
    this.roundRect(ctx, cx - apW / 2, apY - apH / 2, apW, apH, 4);
    ctx.fillStyle = "#04060A";
    ctx.fill();
    ctx.strokeStyle = bezelCol;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    const altVal = isVss
      ? `${Math.round(this._comboVal(sim, "rpm", 0, 8000, sweepFrac))} RPM`
      : `${Math.round(this._comboVal(sim, "vss", 0, 160, sweepFrac))} MPH`;
    ctx.fillStyle = accent;
    ctx.font = `800 ${Math.max(8.5, Math.round(R * 0.082))}px Cascadia Code, Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(altVal, cx, apY);

    // ===== 3 EMBEDDED SWEEPING WATCHMAKER MINI-SUBDIALS =====
    const drawMiniSubdial = (sx, sy, sr, title, chId, sMin, sMax, loLbl, hiLbl, unitStr, dangerHigh, dangerVal) => {
      const sv = this._comboVal(sim, chId, sMin, sMax, sweepFrac);
      const sf = Math.max(0, Math.min(1, (sv - sMin) / Math.max(1e-5, sMax - sMin)));
      const inWarn = dangerHigh ? sv >= dangerVal : sv <= dangerVal;

      // Recessed subdial well & silver micro-bezel
      const sg = ctx.createRadialGradient(sx, sy, 1, sx, sy, sr);
      sg.addColorStop(0, "#151B27");
      sg.addColorStop(1, "#05070B");
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = inWarn ? "#EF4444" : bezelCol;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Subdial mini ticks (140° to 400°)
      const sa0 = (140 * Math.PI) / 180;
      const ssw = (260 * Math.PI) / 180;
      for (let t = 0; t <= 8; t++) {
        const tf = t / 8;
        const ta = sa0 + ssw * tf;
        const maj = t % 2 === 0;
        ctx.strokeStyle = (t === 0 && !dangerHigh) || (t === 8 && dangerHigh) ? "#EF4444" : "rgba(226,232,240,0.65)";
        ctx.lineWidth = maj ? 1.3 : 0.8;
        ctx.beginPath();
        ctx.moveTo(sx + Math.cos(ta) * (sr * 0.90), sy + Math.sin(ta) * (sr * 0.90));
        ctx.lineTo(sx + Math.cos(ta) * (sr * (maj ? 0.68 : 0.78)), sy + Math.sin(ta) * (sr * (maj ? 0.68 : 0.78)));
        ctx.stroke();
      }

      // Title + E/F or C/H markers
      ctx.fillStyle = "#94A3B8";
      ctx.font = `800 ${Math.max(6.5, Math.round(sr * 0.27))}px Inter, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(title, sx, sy - sr * 0.32);

      ctx.fillStyle = "#CBD5E1";
      ctx.font = `800 ${Math.max(6.5, Math.round(sr * 0.25))}px Inter, sans-serif`;
      ctx.fillText(loLbl, sx - sr * 0.44, sy + sr * 0.45);
      ctx.fillText(hiLbl, sx + sr * 0.44, sy + sr * 0.45);

      // Sweeping micro-needle
      const na = sa0 + ssw * sf;
      ctx.strokeStyle = inWarn ? "#EF4444" : accent;
      ctx.lineWidth = Math.max(1.5, sr * 0.085);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sx - Math.cos(na) * (sr * 0.16), sy - Math.sin(na) * (sr * 0.16));
      ctx.lineTo(sx + Math.cos(na) * (sr * 0.72), sy + Math.sin(na) * (sr * 0.72));
      ctx.stroke();

      ctx.fillStyle = bezelCol;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(2.2, sr * 0.13), 0, Math.PI * 2);
      ctx.fill();

      // Tiny digital live readout at 6 o'clock of subdial
      ctx.fillStyle = inWarn ? "#FCA5A5" : textCol;
      ctx.font = `800 ${Math.max(7, Math.round(sr * 0.28))}px Cascadia Code, Consolas, monospace`;
      ctx.fillText(`${Math.round(sv)}${unitStr}`, sx, sy + sr * 0.56);
    };

    const subR = faceR * 0.225;
    const subOff = faceR * 0.44;
    if (isVss) {
      drawMiniSubdial(cx - subOff, cy + faceR * 0.04, subR, "FUEL", "fuel_level", 0, 100, "E", "F", "%", false, 16);
      drawMiniSubdial(cx + subOff, cy + faceR * 0.04, subR, "OIL", "oil_psi", 0, 90, "0", "90", "", false, 22);
      drawMiniSubdial(cx, cy + subOff * 1.04, subR, "TEMP", "clt", 100, 250, "C", "H", "°", true, 215);
    } else {
      drawMiniSubdial(cx - subOff, cy + faceR * 0.04, subR, "BOOST", "boost_psi", -15, 28, "-", "+", "", true, 22);
      drawMiniSubdial(cx + subOff, cy + faceR * 0.04, subR, "OIL", "oil_psi", 0, 90, "0", "90", "", false, 22);
      drawMiniSubdial(cx, cy + subOff * 1.04, subR, "FUEL", "fuel_level", 0, 100, "E", "F", "%", false, 16);
    }

    // Center Label above pivot
    ctx.fillStyle = "rgba(226,232,240,0.68)";
    ctx.font = `700 ${Math.max(7.5, Math.round(R * 0.068))}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((w.label || meta.short).toUpperCase(), cx, cy - faceR * 0.19);

    // Main Watchmaker Sweeping Lancet Needle with Shadow
    const nAng = startA + sweepA * frac;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(nAng);
    ctx.shadowColor = "rgba(0,0,0,0.75)";
    ctx.shadowBlur = 7;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = needleCol;
    ctx.beginPath();
    ctx.moveTo(-faceR * 0.22, -3.2);
    ctx.lineTo(faceR * 0.86, -0.8);
    ctx.lineTo(faceR * 0.86, 0.8);
    ctx.lineTo(-faceR * 0.22, 3.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 3D Machined Jeweled Center Cap
    const capR = Math.max(7, R * 0.082);
    const capG = ctx.createRadialGradient(cx - capR * 0.3, cy - capR * 0.3, 1, cx, cy, capR);
    capG.addColorStop(0, "#FFFFFF");
    capG.addColorStop(0.5, bezelCol);
    capG.addColorStop(1, "#1E293B");
    ctx.fillStyle = capG;
    ctx.beginPath();
    ctx.arc(cx, cy, capR, 0, Math.PI * 2);
    ctx.fill();

    // Sapphire dome top reflection
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.clip();
    const gl = ctx.createLinearGradient(cx, cy - faceR, cx, cy);
    gl.addColorStop(0, "rgba(255,255,255,0.13)");
    gl.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gl;
    ctx.beginPath();
    ctx.ellipse(cx, cy - faceR * 0.62, faceR * 0.84, faceR * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawComboPorschePod(ctx, w, meta, val, sim, accent, settings, sweepFrac) {
    // Porsche 911 GT3 RS Center Tachometer Pod:
    // Signature Speed-Yellow (or custom color) analog tach + sweeping crimson needle
    // + Recessed Bottom OLED Multifunction Display (Digital MPH + Gear + Fuel/Oil/Water!)
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.min(w.w, w.h) / 2 - 3;
    if (R < 34) return;

    const minV = w.min ?? 0;
    const maxV = w.max ?? 8500;
    const redline = w.redline ?? 7000;
    const frac = Math.max(0, Math.min(1, (val - minV) / Math.max(1e-5, maxV - minV)));
    const redFrac = Math.max(0, Math.min(1, (redline - minV) / Math.max(1e-5, maxV - minV)));

    const vss = this._comboVal(sim, "vss", 0, 180, sweepFrac);
    const fuel = this._comboVal(sim, "fuel_level", 0, 100, sweepFrac);
    const oil = this._comboVal(sim, "oil_psi", 0, 90, sweepFrac);
    const clt = this._comboVal(sim, "clt", 100, 250, sweepFrac);
    const gear = Math.round(sim.values.gear ?? 0);

    const faceHex = w.bg_color || "#EAB308";
    const tickCol = w.tick_color || "#09090B";
    const needleCol = w.needle_color || "#DC2626";
    const redCol = w.redline_color || "#DC2626";
    const bezelCol = w.bezel_color || "#D4D4D8";

    // Outer stepped satin-chrome Porsche pod ring
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.8)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 4;
    const rimG = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    rimG.addColorStop(0, "#FFFFFF");
    rimG.addColorStop(0.3, bezelCol);
    rimG.addColorStop(0.6, "#27272A");
    rimG.addColorStop(1, "#A1A1AA");
    ctx.fillStyle = rimG;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Inner dark recessed bezel lip
    ctx.fillStyle = "#111318";
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.93, 0, Math.PI * 2);
    ctx.fill();

    // Speed-Yellow (or custom) Porsche Dial Face
    const faceR = R * 0.89;
    const fG = ctx.createRadialGradient(cx, cy - faceR * 0.25, faceR * 0.08, cx, cy, faceR);
    fG.addColorStop(0, faceHex);
    fG.addColorStop(0.86, faceHex);
    fG.addColorStop(1, "#18181B");
    ctx.fillStyle = fG;
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.fill();

    // Scale 145° to 395° (leaves clean space at bottom for recessed OLED screen!)
    const startA = (145 * Math.PI) / 180;
    const sweepA = (250 * Math.PI) / 180;
    const maxK = Math.max(6, Math.round(maxV / 1000));

    // Redline wedge band
    ctx.strokeStyle = redCol;
    ctx.lineWidth = Math.max(5, R * 0.055);
    ctx.beginPath();
    ctx.arc(cx, cy, faceR * 0.91, startA + sweepA * redFrac, startA + sweepA);
    ctx.stroke();

    // Bold Porsche ticks & numerals
    for (let i = 0; i <= maxK * 5; i++) {
      const f = i / (maxK * 5);
      const a = startA + sweepA * f;
      const isMaj = i % 5 === 0;
      const isRedT = f >= redFrac;
      const rOut = faceR * 0.95;
      const rIn = isMaj ? faceR * 0.80 : faceR * 0.87;
      ctx.strokeStyle = isRedT ? redCol : tickCol;
      ctx.lineWidth = isMaj ? 2.6 : 1.2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
      ctx.lineTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      ctx.stroke();

      if (isMaj) {
        const nr = faceR * 0.67;
        ctx.fillStyle = isRedT ? redCol : tickCol;
        ctx.font = `900 ${Math.max(10, Math.round(R * 0.125))}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(Math.round((minV + (maxV - minV) * f) / 1000)), cx + Math.cos(a) * nr, cy + Math.sin(a) * nr);
      }
    }

    // GT3 / WAGON emblem script under 12 o'clock
    ctx.fillStyle = tickCol;
    ctx.font = `italic 900 ${Math.max(8, Math.round(R * 0.075))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((w.label || "GT3 TACH").toUpperCase(), cx, cy - faceR * 0.34);
    ctx.font = `700 ${Math.max(7, Math.round(R * 0.056))}px Inter, sans-serif`;
    ctx.fillText("1/min x 1000", cx, cy - faceR * 0.21);

    // ===== RECESSED BOTTOM OLED MULTIFUNCTION WINDOW (MPH + GEAR + FUEL/OIL/CLT) =====
    const oledW = faceR * 1.18;
    const oledH = faceR * 0.56;
    const oledX = cx - oledW / 2;
    const oledY = cy + faceR * 0.22;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, faceR * 0.96, 0, Math.PI * 2);
    ctx.clip();

    this.roundRect(ctx, oledX, oledY, oledW, oledH, 7);
    ctx.fillStyle = "#06080E";
    ctx.fill();
    ctx.strokeStyle = "#3F3F46";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Top half of OLED: Digital MPH + Gear badge
    ctx.fillStyle = w.text_color || "#FFFFFF";
    ctx.font = `900 ${Math.max(15, Math.round(R * 0.21))}px Cascadia Code, Consolas, monospace`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(String(Math.round(vss)), cx + oledW * 0.08, oledY + oledH * 0.32);

    ctx.fillStyle = "#94A3B8";
    ctx.font = `800 ${Math.max(7, Math.round(R * 0.065))}px Inter, sans-serif`;
    ctx.textAlign = "left";
    ctx.fillText("MPH", cx + oledW * 0.11, oledY + oledH * 0.36);

    // Gear square pill
    const gpS = Math.max(16, oledH * 0.44);
    this.roundRect(ctx, oledX + 8, oledY + oledH * 0.10, gpS, gpS, 4);
    ctx.fillStyle = "#FACC15";
    ctx.fill();
    ctx.fillStyle = "#09090B";
    ctx.font = `900 ${Math.max(10, Math.round(gpS * 0.65))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(gear <= 0 ? "N" : String(gear), oledX + 8 + gpS / 2, oledY + oledH * 0.10 + gpS / 2 + 0.5);

    // Divider line
    ctx.strokeStyle = "rgba(148,163,184,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(oledX + 6, oledY + oledH * 0.62);
    ctx.lineTo(oledX + oledW - 6, oledY + oledH * 0.62);
    ctx.stroke();

    // Bottom OLED row: FUEL % | OIL PSI | CLT °F
    const rowY = oledY + oledH * 0.81;
    const microSz = Math.max(7, Math.round(R * 0.066));
    ctx.font = `800 ${microSz}px Cascadia Code, Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.fillStyle = fuel <= 18 ? "#EF4444" : "#22C55E";
    ctx.fillText(`F:${Math.round(fuel)}%`, oledX + oledW * 0.21, rowY);
    ctx.fillStyle = oil <= 22 ? "#EF4444" : "#F59E0B";
    ctx.fillText(`O:${Math.round(oil)}`, cx, rowY);
    ctx.fillStyle = clt >= 215 ? "#EF4444" : "#38BDF8";
    ctx.fillText(`${Math.round(clt)}°`, oledX + oledW * 0.79, rowY);
    ctx.restore();

    // Sweeping Razor-Sharp Crimson Porsche Needle
    const nAng = startA + sweepA * frac;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(nAng);
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = needleCol;
    ctx.beginPath();
    ctx.moveTo(-faceR * 0.16, -3.2);
    ctx.lineTo(faceR * 0.88, -1.0);
    ctx.lineTo(faceR * 0.88, 1.0);
    ctx.lineTo(-faceR * 0.16, 3.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Matte Black Porsche Center Hub Cap
    const capR = Math.max(8, R * 0.105);
    ctx.fillStyle = "#18181B";
    ctx.beginPath();
    ctx.arc(cx, cy, capR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#52525B";
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  _drawComboLamboCore(ctx, w, sim, accent, settings, sweepFrac) {
    // Lamborghini Aventador / McLaren Fighter Hex Core:
    // Angular chamfered hex bezel + Sweeping Segmented RPM Wing Arch
    // + Giant Center Italic MPH & Hex Gear + Integrated Bottom Fuel & Boost Wing Bars + Vitals Strip!
    const x = w.x, y = w.y, W = w.w, H = w.h;
    const cx = x + W / 2;
    const ch = Math.min(28, W * 0.085, H * 0.11);

    const minV = w.min ?? 0;
    const maxV = w.max ?? 8500;
    const redline = w.redline ?? 7000;
    const rpm = this._comboVal(sim, "rpm", minV, maxV, sweepFrac);
    const vss = this._comboVal(sim, "vss", 0, 180, sweepFrac);
    const fuel = this._comboVal(sim, "fuel_level", 0, 100, sweepFrac);
    const boost = this._comboVal(sim, "boost_psi", -15, 28, sweepFrac);
    const oil = this._comboVal(sim, "oil_psi", 0, 90, sweepFrac);
    const clt = this._comboVal(sim, "clt", 100, 250, sweepFrac);
    const batt = this._comboVal(sim, "batt", 10, 16, sweepFrac);
    const gear = Math.round(sim.values.gear ?? 0);

    const frac = Math.max(0, Math.min(1, (rpm - minV) / Math.max(1, maxV - minV)));
    const redFrac = Math.max(0, Math.min(1, (redline - minV) / Math.max(1, maxV - minV)));
    const inRed = rpm >= redline;
    const redCol = w.redline_color || "#EF4444";
    const textCol = w.text_color || "#FFFFFF";
    const bezelCol = w.bezel_color || "#475569";

    const traceHex = (ox, oy, ow, oh, c) => {
      ctx.beginPath();
      ctx.moveTo(ox + c, oy);
      ctx.lineTo(ox + ow - c, oy);
      ctx.lineTo(ox + ow, oy + c);
      ctx.lineTo(ox + ow, oy + oh - c);
      ctx.lineTo(ox + ow - c, oy + oh);
      ctx.lineTo(ox + c, oy + oh);
      ctx.lineTo(ox, oy + oh - c);
      ctx.lineTo(ox, oy + c);
      ctx.closePath();
    };

    // Fighter Hex Housing
    ctx.save();
    traceHex(x, y, W, H, ch);
    const bgG = ctx.createLinearGradient(x, y, x, y + H);
    bgG.addColorStop(0, w.bg_color || "#101726");
    bgG.addColorStop(0.55, "#070B13");
    bgG.addColorStop(1, "#04060B");
    ctx.fillStyle = bgG;
    ctx.shadowColor = "rgba(0,0,0,0.75)";
    ctx.shadowBlur = 16;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = inRed ? redCol : bezelCol;
    ctx.stroke();

    // Inner glowing accent hex outline
    traceHex(x + 4, y + 4, W - 8, H - 8, ch * 0.85);
    ctx.lineWidth = 1;
    ctx.strokeStyle = (inRed ? redCol : accent) + "66";
    ctx.stroke();
    ctx.restore();

    // ===== UPPER SWEPT SEGMENTED FIGHTER RPM ARCH =====
    const archCy = y + H * 0.56;
    const archRx = W * 0.41;
    const archRy = H * 0.44;
    const segs = 34;
    const startA = (196 * Math.PI) / 180;
    const endA = (344 * Math.PI) / 180;

    for (let i = 0; i < segs; i++) {
      const f0 = i / segs;
      const f1 = (i + 0.72) / segs;
      const a0 = startA + (endA - startA) * f0;
      const a1 = startA + (endA - startA) * f1;
      const lit = frac >= (i + 0.35) / segs;
      const isR = f0 >= redFrac;
      const isWarn = f0 >= redFrac - 0.14 && !isR;
      const col = isR ? redCol : isWarn ? "#F59E0B" : accent;

      const thick = 0.84 + f0 * 0.04;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a0) * archRx, archCy + Math.sin(a0) * archRy);
      ctx.lineTo(cx + Math.cos(a1) * archRx, archCy + Math.sin(a1) * archRy);
      ctx.lineTo(cx + Math.cos(a1) * (archRx * thick), archCy + Math.sin(a1) * (archRy * thick));
      ctx.lineTo(cx + Math.cos(a0) * (archRx * thick), archCy + Math.sin(a0) * (archRy * thick));
      ctx.closePath();

      if (lit) {
        ctx.fillStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = isR ? 12 : 6;
        ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        ctx.fillStyle = isR ? "rgba(239,68,68,0.18)" : "rgba(148,163,184,0.14)";
        ctx.fill();
      }
    }

    // RPM Scale Numbers along inner arch
    const maxK = Math.max(6, Math.round(maxV / 1000));
    for (let k = 0; k <= maxK; k++) {
      const f = k / maxK;
      const a = startA + (endA - startA) * f;
      const nx = cx + Math.cos(a) * (archRx * 0.74);
      const ny = archCy + Math.sin(a) * (archRy * 0.72);
      ctx.fillStyle = f >= redFrac ? redCol : (w.tick_color || "#CBD5E1");
      ctx.font = `italic 800 ${Math.max(9, Math.round(H * 0.046))}px Inter, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(k), nx, ny);
    }

    // Drive mode header badge
    ctx.fillStyle = accent;
    ctx.font = `italic 900 ${Math.max(9, Math.round(H * 0.042))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((w.label || "CORSA MODE").toUpperCase(), cx, y + H * 0.365);

    // ===== CENTER FIGHTER HUD: GIANT HEX GEAR + GIANT ITALIC MPH =====
    const centerY = y + H * 0.52;
    const hexS = Math.max(24, Math.min(40, H * 0.145));
    const gCx = cx - W * 0.19;
    ctx.beginPath();
    for (let s = 0; s < 6; s++) {
      const a = (Math.PI / 3) * s - Math.PI / 6;
      const px = gCx + Math.cos(a) * hexS;
      const py = centerY + Math.sin(a) * hexS;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = inRed ? redCol : accent + "24";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = inRed ? "#FFFFFF" : accent;
    ctx.stroke();

    ctx.fillStyle = "#94A3B8";
    ctx.font = `800 8px Inter, sans-serif`;
    ctx.fillText("GEAR", gCx, centerY - hexS * 0.52);
    ctx.fillStyle = inRed ? "#FFFFFF" : accent;
    ctx.font = `italic 900 ${Math.round(hexS * 0.92)}px Inter, sans-serif`;
    ctx.fillText(gear <= 0 ? "N" : String(gear), gCx, centerY + 3);

    // Giant Italic Digital MPH
    ctx.fillStyle = textCol;
    ctx.font = `italic 900 ${Math.max(34, Math.round(H * 0.255))}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(String(Math.round(vss)), cx + W * 0.07, centerY - 2);

    ctx.fillStyle = "#94A3B8";
    ctx.font = `800 ${Math.max(10, Math.round(H * 0.048))}px Inter, sans-serif`;
    ctx.textAlign = "left";
    ctx.fillText("MPH", cx + W * 0.24, centerY - 10);
    ctx.fillStyle = inRed ? redCol : accent;
    ctx.font = `800 ${Math.max(10, Math.round(H * 0.046))}px Cascadia Code, Consolas, monospace`;
    ctx.fillText(`${Math.round(rpm)}`, cx + W * 0.24, centerY + 10);

    // ===== INTEGRATED BOTTOM TWIN WING BARS (FUEL LEFT + BOOST RIGHT) =====
    const barY = y + H * 0.72;
    const barH = Math.max(14, H * 0.068);
    const padX = Math.max(18, ch * 0.85);
    const halfW = (W - padX * 2 - 16) / 2;

    const drawWingBar = (bx, label, valTxt, fracBar, barCol, warnLow) => {
      ctx.fillStyle = "#94A3B8";
      ctx.font = `800 ${Math.max(8.5, Math.round(H * 0.038))}px Inter, sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText(label, bx, barY - 3);
      ctx.fillStyle = warnLow ? "#EF4444" : "#F8FAFC";
      ctx.font = `800 ${Math.max(9.5, Math.round(H * 0.042))}px Cascadia Code, Consolas, monospace`;
      ctx.textAlign = "right";
      ctx.fillText(valTxt, bx + halfW, barY - 3);

      const nSeg = 14;
      const sw = (halfW - (nSeg - 1) * 2) / nSeg;
      for (let i = 0; i < nSeg; i++) {
        const lit = fracBar >= (i + 0.35) / nSeg;
        const sx = bx + i * (sw + 2);
        ctx.fillStyle = lit ? (warnLow ? "#EF4444" : barCol) : "rgba(148,163,184,0.14)";
        ctx.beginPath();
        ctx.moveTo(sx + 3, barY);
        ctx.lineTo(sx + sw + 3, barY);
        ctx.lineTo(sx + sw, barY + barH);
        ctx.lineTo(sx, barY + barH);
        ctx.closePath();
        ctx.fill();
      }
    };

    drawWingBar(
      x + padX,
      "FUEL TANK",
      `${Math.round(fuel)}%`,
      Math.max(0, Math.min(1, fuel / 100)),
      "#22C55E",
      fuel <= 18
    );
    drawWingBar(
      x + padX + halfW + 16,
      "BOOST PSI",
      `${boost >= 0 ? "+" : ""}${boost.toFixed(1)}`,
      Math.max(0, Math.min(1, (boost + 15) / 43)),
      boost >= 20 ? redCol : accent,
      boost >= 24
    );

    // Bottom micro-telemetry strip inside core
    const footY = y + H * 0.90;
    ctx.strokeStyle = "rgba(148,163,184,0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + padX, footY - 12);
    ctx.lineTo(x + W - padX, footY - 12);
    ctx.stroke();

    ctx.font = `800 ${Math.max(8.5, Math.round(H * 0.04))}px Cascadia Code, Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#CBD5E1";
    ctx.fillText(
      `OIL ${Math.round(oil)} PSI   ·   CLT ${Math.round(clt)}°F   ·   ${batt.toFixed(1)}V`,
      cx,
      footY
    );
  }

  /* ==================== REALDASH / OEM VIRTUAL COCKPIT GLASS GAUGES ==================== */
  _drawRdGlassDial(ctx, w, meta, val, sim, accent, settings, sweepFrac) {
    // RealDash Mercedes / Audi Virtual Cockpit Edge-Lit Glass Dial:
    // Zero clunky bezel — luminous edge-lit dark acrylic disc, razor-thin OEM ticks,
    // comet-glow arc sweep, hollow-ring glowing laser needle, AND integrated bottom curved Fuel / Temp sub-arc!
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.min(w.w, w.h) / 2 - 4;
    if (R < 34) return;

    const minV = w.min ?? meta.min ?? 0;
    const maxV = w.max ?? meta.max ?? 100;
    const redline = w.redline ?? maxV * 0.85;
    const isRpm = w.channel === "rpm";
    const isVss = w.channel === "vss";
    const frac = Math.max(0, Math.min(1, (val - minV) / Math.max(1e-5, maxV - minV)));
    const redFrac = Math.max(0, Math.min(1, (redline - minV) / Math.max(1e-5, maxV - minV)));
    const needleCol = w.needle_color || settings.theme_needle || "#EF4444";
    const redCol = w.redline_color || "#EF4444";
    const tickCol = w.tick_color || "#E2E8F0";
    const textCol = w.text_color || "#FFFFFF";

    // Subtle smoked glass disc with glowing inner optical edge rim
    const discG = ctx.createRadialGradient(cx, cy, R * 0.35, cx, cy, R);
    discG.addColorStop(0, "rgba(3, 8, 16, 0.72)");
    discG.addColorStop(0.76, "rgba(5, 14, 28, 0.82)");
    discG.addColorStop(0.95, accent + "28");
    discG.addColorStop(1, accent + "55");
    ctx.fillStyle = discG;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();

    // Scale 136° -> 404° (268° sweep, leaves a sleek 92° lower bay for the integrated Fuel / Coolant sub-arc!)
    const startA = (136 * Math.PI) / 180;
    const sweepA = (268 * Math.PI) / 180;

    // Outer razor-thin luminous chrome/glass rim along the upper 268°
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 10;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, R - 1, startA, startA + sweepA);
    ctx.stroke();
    ctx.restore();

    // Comet-tail soft inner light bloom sweeping behind the live needle
    if (frac > 0.01) {
      const trailSteps = 18;
      for (let s = 0; s < trailSteps; s++) {
        const f0 = Math.max(0, frac - ((trailSteps - s) / trailSteps) * 0.28);
        const f1 = Math.max(0, frac - ((trailSteps - s - 1) / trailSteps) * 0.28);
        if (f1 <= f0) continue;
        const alpha = Math.pow((s + 1) / trailSteps, 2) * 0.32;
        ctx.strokeStyle = (frac >= redFrac ? redCol : accent) + Math.round(alpha * 255).toString(16).padStart(2, "0");
        ctx.lineWidth = R * 0.16;
        ctx.beginPath();
        ctx.arc(cx, cy, R * 0.87, startA + sweepA * f0, startA + sweepA * f1);
        ctx.stroke();
      }
    }

    // Subtle redline edge arc
    if (redFrac < 0.99) {
      ctx.strokeStyle = redCol;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(cx, cy, R - 2.5, startA + sweepA * redFrac, startA + sweepA);
      ctx.stroke();
    }

    // Delicate OEM ticks & light-weight numerals
    const majorCount = isRpm ? Math.max(6, Math.round(maxV / 1000)) : 8;
    const minorPer = 5;
    const totalMinor = majorCount * minorPer;
    const numSz = Math.max(10, Math.round(R * 0.118));

    for (let i = 0; i <= totalMinor; i++) {
      const f = i / totalMinor;
      const a = startA + sweepA * f;
      const isMaj = i % minorPer === 0;
      const isRedT = f >= redFrac;
      const rOut = R - 4;
      const rIn = isMaj ? R * 0.855 : R * 0.915;
      ctx.strokeStyle = isRedT ? redCol : isMaj ? tickCol : "rgba(226,232,240,0.34)";
      ctx.lineWidth = isMaj ? 1.8 : 0.9;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
      ctx.lineTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      ctx.stroke();

      if (isMaj) {
        const valAt = minV + (maxV - minV) * f;
        const lbl = isRpm ? String(Math.round(valAt / 1000)) : String(Math.round(valAt));
        const nr = R * 0.725;
        ctx.fillStyle = isRedT ? redCol : tickCol;
        ctx.font = `500 ${numSz}px "Segoe UI", Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(lbl, cx + Math.cos(a) * nr, cy + Math.sin(a) * nr);
      }
    }

    // Subtle unit caption under 12 o'clock (exact Mercedes/RealDash typography)
    ctx.fillStyle = "rgba(186, 230, 253, 0.72)";
    ctx.font = `600 ${Math.max(8.5, Math.round(R * 0.082))}px "Segoe UI", Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(w.label || meta.unit || meta.short, cx, cy - R * 0.42);

    // ===== INTEGRATED CURVED BOTTOM SUB-GAUGE (FUEL ON SPEEDO / COOLANT ON TACH) =====
    const subA0 = (122 * Math.PI) / 180; // bottom-left
    const subA1 = (58 * Math.PI) / 180;  // bottom-right (counter-clockwise sweep from left->right at bottom!)
    const subR = R * 0.91;
    let subFrac = 0.5, subLo = "E", subHi = "F", subMid = "1/2", subCol = accent, subRead = "";
    if (isRpm || w.channel === "boost_psi") {
      const clt = this._comboVal(sim, "clt", 100, 250, sweepFrac);
      subFrac = Math.max(0, Math.min(1, (clt - 100) / 150));
      subLo = "C"; subMid = ""; subHi = "H";
      subCol = clt >= 215 ? "#EF4444" : accent;
      subRead = `${Math.round(clt)}°F`;
    } else {
      const fuel = this._comboVal(sim, "fuel_level", 0, 100, sweepFrac);
      subFrac = Math.max(0, Math.min(1, fuel / 100));
      subLo = "E"; subMid = "1/2"; subHi = "F";
      subCol = fuel <= 18 ? "#EF4444" : accent;
      subRead = `${Math.round(fuel)}%`;
    }

    // Track
    ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
    ctx.lineWidth = Math.max(3, R * 0.032);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, cy, subR, subA1, subA0);
    ctx.stroke();

    // Lit fill from bottom-left (subA0) toward bottom-right (subA1)
    if (subFrac > 0.01) {
      const fillEnd = subA0 - (subA0 - subA1) * subFrac;
      ctx.save();
      ctx.strokeStyle = subCol;
      ctx.shadowColor = subCol;
      ctx.shadowBlur = 8;
      ctx.lineWidth = Math.max(3.4, R * 0.034);
      ctx.beginPath();
      ctx.arc(cx, cy, subR, fillEnd, subA0);
      ctx.stroke();
      ctx.restore();
    }

    const subFont = Math.max(8, Math.round(R * 0.075));
    ctx.font = `600 ${subFont}px "Segoe UI", Inter, sans-serif`;
    ctx.fillStyle = "#94A3B8";
    ctx.fillText(subLo, cx + Math.cos(subA0 + 0.05) * (subR - 13), cy + Math.sin(subA0 + 0.05) * (subR - 13));
    ctx.fillText(subHi, cx + Math.cos(subA1 - 0.05) * (subR - 13), cy + Math.sin(subA1 - 0.05) * (subR - 13));
    if (subMid) ctx.fillText(subMid, cx, cy + subR - 13);

    // Tiny clean sub-gauge readout right above the bottom arc
    ctx.fillStyle = "rgba(241, 245, 249, 0.85)";
    ctx.font = `600 ${Math.max(8.5, Math.round(R * 0.082))}px "Segoe UI", Inter, sans-serif`;
    ctx.fillText((isRpm || w.channel === "boost_psi") ? `TEMP ${subRead}` : `FUEL ${subRead}`, cx, cy + R * 0.56);

    // ===== HOLLOW-RING LASER NEEDLE (EXACT IMAGE 2 SIGNATURE!) =====
    const nAng = startA + sweepA * frac;
    const hubR = Math.max(10, R * 0.125);
    ctx.save();
    ctx.strokeStyle = needleCol;
    ctx.shadowColor = needleCol;
    ctx.shadowBlur = 12;
    ctx.lineWidth = Math.max(2.2, R * 0.02);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(nAng) * hubR, cy + Math.sin(nAng) * hubR);
    ctx.lineTo(cx + Math.cos(nAng) * (R * 0.89), cy + Math.sin(nAng) * (R * 0.89));
    ctx.stroke();

    // Hollow glowing center ring hub
    ctx.fillStyle = "rgba(2, 6, 12, 0.88)";
    ctx.beginPath();
    ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(2.2, R * 0.022);
    ctx.strokeStyle = needleCol;
    ctx.stroke();
    ctx.restore();

    // For non-RPM/VSS dials (like Boost), display crisp digital value inside hollow ring!
    if (!isRpm && !isVss) {
      ctx.fillStyle = textCol;
      ctx.font = `700 ${Math.max(12, Math.round(R * 0.17))}px "Segoe UI", Inter, sans-serif`;
      ctx.fillText(this.fmtValue(w.channel, val), cx, cy + R * 0.30);
    }
  }

  _drawRdCenterShroud(ctx, w, meta, val, sim, accent, settings, sweepFrac) {
    // RealDash Iconic 3D Chrome-Shroud & Glowing Color-Ring Center Tachometer (Image 3 Hero!)
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.min(w.w, w.h) / 2 - 4;
    if (R < 40) return;

    const minV = w.min ?? 0;
    const maxV = w.max ?? 8000;
    const redline = w.redline ?? 6500;
    const frac = Math.max(0, Math.min(1, (val - minV) / Math.max(1e-5, maxV - minV)));
    const redFrac = Math.max(0, Math.min(1, (redline - minV) / Math.max(1e-5, maxV - minV)));
    const vss = this._comboVal(sim, "vss", 0, 160, sweepFrac);
    const fuel = this._comboVal(sim, "fuel_level", 0, 100, sweepFrac);
    const clt = this._comboVal(sim, "clt", 100, 250, sweepFrac);
    const gear = Math.round(sim.values.gear ?? 0);

    // 1. Sculpted 3D Brushed-Chrome Outer Shroud Ring
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.88)";
    ctx.shadowBlur = 24;
    const chromeG = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    chromeG.addColorStop(0, "#FFFFFF");
    chromeG.addColorStop(0.20, "#CBD5E1");
    chromeG.addColorStop(0.45, "#334155");
    chromeG.addColorStop(0.68, "#F8FAFC");
    chromeG.addColorStop(0.88, "#64748B");
    chromeG.addColorStop(1, "#0F172A");
    ctx.fillStyle = chromeG;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Inner recessed dark metallic channel
    ctx.fillStyle = "#08090C";
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.89, 0, Math.PI * 2);
    ctx.fill();

    // 2. Iconic Deep Glowing Anodized Color Ring (Red / Gold / Ice-Blue!)
    const ringOuter = R * 0.86;
    const ringInner = R * 0.56;
    const ringMid = (ringOuter + ringInner) / 2;
    const ringW = ringOuter - ringInner;
    ctx.save();
    const colG = ctx.createRadialGradient(cx, cy - R * 0.25, ringInner * 0.7, cx, cy, ringOuter);
    colG.addColorStop(0, accent);
    colG.addColorStop(0.65, accent + "CC");
    colG.addColorStop(1, "#1C0507");
    ctx.strokeStyle = colG;
    ctx.lineWidth = ringW;
    ctx.beginPath();
    ctx.arc(cx, cy, ringMid, 0, Math.PI * 2);
    ctx.stroke();

    // Glossy metallic sheen highlight across upper half of colored ring
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = ringW * 0.35;
    ctx.beginPath();
    ctx.arc(cx, cy, ringOuter - ringW * 0.25, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.restore();

    // 3. Outer Scale Ticks & Numerals (135° -> 405°) right on the glowing ring
    const startA = (135 * Math.PI) / 180;
    const sweepA = (270 * Math.PI) / 180;
    const maxK = Math.max(6, Math.round(maxV / 1000));

    // Active white/luminous sweep highlight riding the outer track
    if (frac > 0.01) {
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.shadowColor = "#FFFFFF";
      ctx.shadowBlur = 10;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, ringOuter - 3, startA, startA + sweepA * frac);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i <= maxK * 5; i++) {
      const f = i / (maxK * 5);
      const a = startA + sweepA * f;
      const isMaj = i % 5 === 0;
      const r1 = ringOuter - 2;
      const r2 = isMaj ? ringOuter - ringW * 0.42 : ringOuter - ringW * 0.22;
      ctx.strokeStyle = isMaj ? "#FFFFFF" : "rgba(255,255,255,0.55)";
      ctx.lineWidth = isMaj ? 2.2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      ctx.stroke();

      if (isMaj) {
        const nr = ringMid - ringW * 0.05;
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `800 ${Math.max(10, Math.round(R * 0.095))}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(Math.round((minV + (maxV - minV) * f) / 1000)), cx + Math.cos(a) * nr, cy + Math.sin(a) * nr);
      }
    }

    // Glowing needle pointer tip riding the anodized ring
    const curA = startA + sweepA * frac;
    ctx.save();
    ctx.strokeStyle = w.needle_color || "#FFFFFF";
    ctx.shadowColor = "#FFFFFF";
    ctx.shadowBlur = 14;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(curA) * (ringInner + 2), cy + Math.sin(curA) * (ringInner + 2));
    ctx.lineTo(cx + Math.cos(curA) * (ringOuter + 2), cy + Math.sin(curA) * (ringOuter + 2));
    ctx.stroke();
    ctx.restore();

    // 4. Deep Jet-Black Center Core with Thin Chrome Ring (Digital MPH + Giant GEAR + Vitals)
    ctx.fillStyle = "#040508";
    ctx.beginPath();
    ctx.arc(cx, cy, ringInner, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Digital MPH (top inside core)
    ctx.fillStyle = w.text_color || "#FFFFFF";
    ctx.font = `800 ${Math.max(16, Math.round(R * 0.21))}px "Segoe UI", Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(Math.round(vss)), cx, cy - ringInner * 0.42);
    ctx.fillStyle = "#94A3B8";
    ctx.font = `700 ${Math.max(8, Math.round(R * 0.068))}px Inter, sans-serif`;
    ctx.fillText("MPH", cx, cy - ringInner * 0.16);

    // Massive Center GEAR
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `900 ${Math.max(24, Math.round(R * 0.34))}px Inter, system-ui, sans-serif`;
    ctx.fillText(gear <= 0 ? "N" : String(gear), cx, cy + ringInner * 0.22);

    // Bottom micro-vitals inside core (Fuel % · CLT °)
    ctx.fillStyle = "#94A3B8";
    ctx.font = `700 ${Math.max(7.5, Math.round(R * 0.066))}px Cascadia Code, Consolas, monospace`;
    ctx.fillText(`FUEL ${Math.round(fuel)}% · ${Math.round(clt)}°`, cx, cy + ringInner * 0.64);
  }

  _drawRdGoldHalo(ctx, w, meta, val, sim, accent, settings, sweepFrac) {
    // RealDash Minimalist Luxury Champagne-Gold Concentric Halo (Images 1 & 2 Gold Center Dash!)
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.min(w.w, w.h) / 2 - 6;
    if (R < 40) return;

    const minV = w.min ?? 0;
    const maxV = w.max ?? 8000;
    const redline = w.redline ?? 6500;
    const frac = Math.max(0, Math.min(1, (val - minV) / Math.max(1e-5, maxV - minV)));
    const redFrac = Math.max(0, Math.min(1, (redline - minV) / Math.max(1e-5, maxV - minV)));
    const vss = this._comboVal(sim, "vss", 0, 160, sweepFrac);
    const fuel = this._comboVal(sim, "fuel_level", 0, 100, sweepFrac);
    const gear = Math.round(sim.values.gear ?? 0);
    const redCol = w.redline_color || "#EF4444";

    const startA = (135 * Math.PI) / 180;
    const sweepA = (270 * Math.PI) / 180;

    // Soft ambient radial glow inside pure OLED black
    const halo = ctx.createRadialGradient(cx, cy, R * 0.45, cx, cy, R * 1.04);
    halo.addColorStop(0, "rgba(0,0,0,0)");
    halo.addColorStop(0.72, accent + "14");
    halo.addColorStop(0.92, accent + "28");
    halo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.04, 0, Math.PI * 2);
    ctx.fill();

    // Ultra-thin concentric luxury rings
    ctx.strokeStyle = accent + "40";
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = accent + "26";
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.72, 0, Math.PI * 2); ctx.stroke();

    // Smooth luminous comet-trail arc sweep behind live RPM!
    const segs = 48;
    const litSegs = Math.floor(frac * segs);
    for (let i = 0; i < litSegs; i++) {
      const f0 = i / segs;
      const f1 = (i + 1.05) / segs;
      const distFromTip = (litSegs - i) / Math.max(8, litSegs);
      const alpha = Math.max(0.10, Math.pow(1 - distFromTip * 0.82, 1.5));
      const cCol = f0 >= redFrac ? redCol : accent;
      ctx.strokeStyle = cCol + Math.round(alpha * 230).toString(16).padStart(2, "0");
      ctx.lineWidth = R * 0.145;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.87, startA + sweepA * f0, startA + sweepA * f1);
      ctx.stroke();
    }

    // Crisp leading light edge
    const tipA = startA + sweepA * frac;
    ctx.save();
    ctx.strokeStyle = frac >= redFrac ? "#FCA5A5" : "#FEF3C7";
    ctx.shadowColor = frac >= redFrac ? redCol : accent;
    ctx.shadowBlur = 14;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(tipA) * (R * 0.76), cy + Math.sin(tipA) * (R * 0.76));
    ctx.lineTo(cx + Math.cos(tipA) * (R * 0.99), cy + Math.sin(tipA) * (R * 0.99));
    ctx.stroke();
    ctx.restore();

    // Ultra-delicate laser ticks & numerals
    const maxK = Math.max(6, Math.round(maxV / 1000));
    for (let i = 0; i <= maxK * 5; i++) {
      const f = i / (maxK * 5);
      const a = startA + sweepA * f;
      const isMaj = i % 5 === 0;
      const isRedT = f >= redFrac;
      ctx.strokeStyle = isRedT ? redCol : isMaj ? "#FEF3C7" : "rgba(253,230,138,0.28)";
      ctx.lineWidth = isMaj ? 1.6 : 0.8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (R * 0.98), cy + Math.sin(a) * (R * 0.98));
      ctx.lineTo(cx + Math.cos(a) * (R * (isMaj ? 0.88 : 0.93)), cy + Math.sin(a) * (R * (isMaj ? 0.88 : 0.93)));
      ctx.stroke();

      if (isMaj) {
        const nr = R * 0.78;
        ctx.fillStyle = isRedT ? redCol : "rgba(254,243,199,0.88)";
        ctx.font = `500 ${Math.max(9.5, Math.round(R * 0.088))}px "Segoe UI", Inter, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(Math.round((minV + (maxV - minV) * f) / 1000)), cx + Math.cos(a) * nr, cy + Math.sin(a) * nr);
      }
    }

    // Minimalist Floating Center Typography (MPH above, Giant thin GEAR center, RPM + Fuel below)
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FEF3C7";
    ctx.font = `300 ${Math.max(16, Math.round(R * 0.175))}px "Segoe UI", Inter, sans-serif`;
    ctx.fillText(`${Math.round(vss)} MPH`, cx, cy - R * 0.36);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = `300 ${Math.max(36, Math.round(R * 0.44))}px "Segoe UI", Inter, sans-serif`;
    ctx.fillText(gear <= 0 ? "N" : String(gear), cx, cy + R * 0.02);

    ctx.fillStyle = accent;
    ctx.font = `600 ${Math.max(8.5, Math.round(R * 0.072))}px "Segoe UI", Inter, sans-serif`;
    ctx.fillText("GEAR", cx, cy + R * 0.28);

    ctx.fillStyle = "rgba(214,211,209,0.75)";
    ctx.font = `500 ${Math.max(9, Math.round(R * 0.08))}px Cascadia Code, Consolas, monospace`;
    ctx.fillText(`${Math.round(val)} RPM  ·  FUEL ${Math.round(fuel)}%`, cx, cy + R * 0.46);
  }

  _drawRdCenterHud(ctx, w, sim, accent, settings, sweepFrac) {
    // RealDash Floating Center Bridge (Image 2 Center Column — ZERO Clunky Box!)
    const cx = w.x + w.w / 2;
    const y = w.y, W = w.w, H = w.h;
    const vss = this._comboVal(sim, "vss", 0, 160, sweepFrac);
    const rpm = this._comboVal(sim, "rpm", 0, 8000, sweepFrac);
    const trip = sim.values.trip_miles ?? 421.4;
    const iat = this._comboVal(sim, "iat", 60, 180, sweepFrac);
    const gear = Math.round(sim.values.gear ?? 0);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Top tiny ambient header (Temp & Mode)
    ctx.fillStyle = "rgba(226, 232, 240, 0.72)";
    ctx.font = `500 11px "Segoe UI", Inter, sans-serif`;
    ctx.fillText(`IAT ${Math.round(iat)}°F   ·   HOLLEY`, cx, y + 18);

    // Giant Ultra-Clean Lightweight Digital MPH (Image 2 Signature!)
    ctx.fillStyle = w.text_color || "#FFFFFF";
    ctx.font = `300 ${Math.max(36, Math.round(H * 0.22))}px "Segoe UI", Inter, system-ui, sans-serif`;
    ctx.fillText(String(Math.round(vss)), cx, y + H * 0.28);

    ctx.fillStyle = "rgba(186, 230, 253, 0.78)";
    ctx.font = `600 11px "Segoe UI", Inter, sans-serif`;
    ctx.fillText("MPH", cx, y + H * 0.43);

    // Subtle glowing horizon separator
    const sepY = y + H * 0.51;
    const sg = ctx.createLinearGradient(w.x + 8, sepY, w.x + W - 8, sepY);
    sg.addColorStop(0, "rgba(255,255,255,0)");
    sg.addColorStop(0.5, accent);
    sg.addColorStop(1, "rgba(255,255,255,0)");
    ctx.strokeStyle = sg;
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(w.x + 8, sepY); ctx.lineTo(w.x + W - 8, sepY); ctx.stroke();

    // Trip Miles + Live Digital RPM
    ctx.fillStyle = "#E2E8F0";
    ctx.font = `500 14px "Segoe UI", Inter, sans-serif`;
    ctx.fillText(`${Number(trip).toFixed(1)} mi`, cx, y + H * 0.60);

    ctx.fillStyle = "rgba(148, 163, 184, 0.85)";
    ctx.font = `500 12px Cascadia Code, Consolas, monospace`;
    ctx.fillText(`${Math.round(rpm)} RPM`, cx, y + H * 0.69);

    // Sleek OEM Gear Ladder (P  R  N  [4])
    const ladderY = y + H * 0.83;
    const activeGearStr = gear <= 0 ? "N" : String(gear);
    const items = ["P", "R", "N", activeGearStr === "N" ? "D" : activeGearStr];
    const activeIdx = activeGearStr === "N" ? 2 : 3;
    const spacing = Math.min(34, W / 4.8);
    const startX = cx - spacing * 1.5;
    items.forEach((lbl, idx) => {
      const gx = startX + idx * spacing;
      const isAct = idx === activeIdx;
      if (isAct) {
        this.roundRect(ctx, gx - 13, ladderY - 13, 26, 26, 4);
        ctx.fillStyle = accent + "26";
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.fillStyle = isAct ? "#FFFFFF" : "rgba(148,163,184,0.45)";
      ctx.font = `${isAct ? "700 14px" : "500 12px"} "Segoe UI", Inter, sans-serif`;
      ctx.fillText(lbl, gx, ladderY + 0.5);
    });

    // Bottom subtle mode underline (CLASSIC / SPORT)
    const modeY = y + H - 12;
    ctx.fillStyle = "rgba(226, 232, 240, 0.8)";
    ctx.font = `600 9.5px "Segoe UI", Inter, sans-serif`;
    ctx.fillText((w.label || "CLASSIC").toUpperCase(), cx, modeY);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 26, modeY + 8);
    ctx.lineTo(cx + 26, modeY + 8);
    ctx.stroke();
  }

  _drawRdCleanStack(ctx, w, meta, val, accent, settings) {
    // RealDash Borderless Floating Telemetry Readout (Zero Clunky Box — Pure Clean Typography + Hairline Bar!)
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const minV = w.min ?? meta.min ?? 0;
    const maxV = w.max ?? meta.max ?? 100;
    const frac = Math.max(0, Math.min(1, (val - minV) / Math.max(1e-5, maxV - minV)));
    const valStr = this.fmtValue(w.channel, val);

    // Subtle floating label above
    ctx.fillStyle = "rgba(148, 163, 184, 0.82)";
    ctx.font = `600 ${Math.max(9, Math.min(11, w.h * 0.14))}px "Segoe UI", Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((w.label || meta.short).toUpperCase(), cx, w.y + w.h * 0.23);

    // Clean ultra-readable floating number
    const numSz = Math.max(18, Math.min(34, Math.min(w.h * 0.42, w.w * 0.26)));
    ctx.fillStyle = w.text_color || "#F8FAFC";
    ctx.font = `300 ${numSz}px "Segoe UI", Inter, system-ui, sans-serif`;
    ctx.fillText(valStr, cx, cy + 3);

    // Razor-thin luminous hairline progress bar along the bottom (no boxy border!)
    const barW = Math.max(36, w.w - 22);
    const bx = cx - barW / 2;
    const by = w.y + w.h - 10;
    ctx.fillStyle = "rgba(148, 163, 184, 0.16)";
    ctx.fillRect(bx, by, barW, 2.2);

    const fillW = barW * frac;
    if (fillW > 1) {
      ctx.save();
      ctx.fillStyle = accent;
      ctx.shadowColor = accent;
      ctx.shadowBlur = 7;
      ctx.fillRect(bx, by, fillW, 2.4);
      ctx.restore();
    }
  }

  /* ==================== REPLICA SHARED HELPERS: TRUE 7-SEG VFD, OEM ICONS & INDICATORS ==================== */
  _drawOemIcon(ctx, kind, cx, cy, sz, col) {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = Math.max(1.3, sz * 0.11);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const s = sz * 0.5;
    if (kind === "fuel") {
      ctx.strokeRect(cx - s * 0.65, cy - s * 0.85, s * 1.05, s * 1.65);
      ctx.strokeRect(cx - s * 0.45, cy - s * 0.65, s * 0.65, s * 0.55);
      ctx.beginPath();
      ctx.moveTo(cx + s * 0.4, cy - s * 0.45);
      ctx.lineTo(cx + s * 0.82, cy - s * 0.15);
      ctx.lineTo(cx + s * 0.82, cy + s * 0.55);
      ctx.lineTo(cx + s * 0.4, cy + s * 0.55);
      ctx.stroke();
      ctx.fillRect(cx - s * 0.82, cy + s * 0.72, s * 1.4, s * 0.18);
    } else if (kind === "coolant") {
      // Textbook ISO Coolant Thermometer immersed in twin wavy water lines
      ctx.lineWidth = Math.max(1.6, sz * 0.10);
      ctx.beginPath();
      ctx.moveTo(cx, cy - s * 0.90);
      ctx.lineTo(cx, cy + s * 0.28);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy + s * 0.36, s * 0.24, 0, Math.PI * 2);
      ctx.fill();
      // 3 crisp horizontal degree ticks on right side of thermometer stem
      [-0.72, -0.40, -0.08].forEach((t) => {
        ctx.beginPath();
        ctx.moveTo(cx + s * 0.14, cy + s * t);
        ctx.lineTo(cx + s * 0.54, cy + s * t);
        ctx.stroke();
      });
      // Twin wavy coolant lines (upper split around bulb + full lower wave)
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.92, cy + s * 0.42);
      ctx.quadraticCurveTo(cx - s * 0.62, cy + s * 0.22, cx - s * 0.36, cy + s * 0.42);
      ctx.moveTo(cx + s * 0.36, cy + s * 0.42);
      ctx.quadraticCurveTo(cx + s * 0.62, cy + s * 0.22, cx + s * 0.92, cy + s * 0.42);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.92, cy + s * 0.84);
      ctx.quadraticCurveTo(cx - s * 0.46, cy + s * 0.60, cx, cy + s * 0.84);
      ctx.quadraticCurveTo(cx + s * 0.46, cy + s * 1.06, cx + s * 0.92, cy + s * 0.84);
      ctx.stroke();
    } else if (kind === "oil") {
      // Textbook ISO Classic Automotive Oil Pressure Can (body + rear handle + top cap + long spout + falling oil teardrop!)
      ctx.lineWidth = Math.max(1.5, sz * 0.095);
      // Main oil can body + angled pouring spout
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.58, cy + s * 0.42);
      ctx.lineTo(cx + s * 0.26, cy + s * 0.42);
      ctx.lineTo(cx + s * 0.86, cy - s * 0.26);
      ctx.lineTo(cx + s * 0.72, cy - s * 0.34);
      ctx.lineTo(cx + s * 0.22, cy - s * 0.06);
      ctx.lineTo(cx + s * 0.08, cy - s * 0.16);
      ctx.lineTo(cx - s * 0.48, cy - s * 0.16);
      ctx.closePath();
      ctx.stroke();
      // Rear curved handle loop on left
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.52, cy + s * 0.08);
      ctx.lineTo(cx - s * 0.90, cy - s * 0.18);
      ctx.lineTo(cx - s * 0.76, cy - s * 0.40);
      ctx.lineTo(cx - s * 0.46, cy - s * 0.16);
      ctx.stroke();
      // Top filler cap T-stem
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.20, cy - s * 0.16);
      ctx.lineTo(cx - s * 0.20, cy - s * 0.42);
      ctx.moveTo(cx - s * 0.40, cy - s * 0.42);
      ctx.lineTo(cx, cy - s * 0.42);
      ctx.stroke();
      // Falling teardrop oil drop right under the spout tip!
      ctx.beginPath();
      ctx.moveTo(cx + s * 0.86, cy - s * 0.04);
      ctx.quadraticCurveTo(cx + s * 1.04, cy + s * 0.24, cx + s * 0.86, cy + s * 0.34);
      ctx.quadraticCurveTo(cx + s * 0.68, cy + s * 0.24, cx + s * 0.86, cy - s * 0.04);
      ctx.closePath();
      ctx.fill();
    } else if (kind === "battery") {
      ctx.strokeRect(cx - s * 0.85, cy - s * 0.52, s * 1.7, s * 1.15);
      ctx.fillRect(cx - s * 0.62, cy - s * 0.78, s * 0.35, s * 0.26);
      ctx.fillRect(cx + s * 0.27, cy - s * 0.78, s * 0.35, s * 0.26);
      ctx.font = `900 ${Math.max(8, Math.round(sz * 0.52))}px Inter, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("-", cx - s * 0.42, cy + s * 0.08);
      ctx.fillText("+", cx + s * 0.42, cy + s * 0.08);
    }
    ctx.restore();
  }

  _drawTrue7Seg(ctx, str, rightX, cy, digitH, litCol = "#6EE7B7", ghostCol = "rgba(52, 211, 153, 0.13)", minDigits = 2) {
    // Authentic slanted 1980s beveled hexagonal Vacuum Fluorescent Display (VFD) 7-segment renderer!
    const MAP = {
      "0": [1,1,1,1,1,1,0], "1": [0,1,1,0,0,0,0], "2": [1,1,0,1,1,0,1],
      "3": [1,1,1,1,0,0,1], "4": [0,1,1,0,0,1,1], "5": [1,0,1,1,0,1,1],
      "6": [1,0,1,1,1,1,1], "7": [1,1,1,0,0,0,0], "8": [1,1,1,1,1,1,1],
      "9": [1,1,1,1,0,1,1], "-": [0,0,0,0,0,0,1], " ": [0,0,0,0,0,0,0],
    };
    const dw = digitH * 0.54;
    const t = Math.max(1.8, digitH * 0.115);
    const gap = Math.max(3, digitH * 0.14);
    const halfH = digitH * 0.5;
    const skew = -0.14;

    const chars = String(str).split("");
    const nonDotCount = chars.filter(ch => ch !== ".").length;
    const padCount = Math.max(0, minDigits - nonDotCount);
    const slots = [];
    for (let p = 0; p < padCount; p++) slots.push({ ch: " ", isDot: false });
    chars.forEach(ch => slots.push({ ch, isDot: ch === "." }));

    const dotW = t * 1.4;
    let totalW = 0;
    slots.forEach((s, idx) => {
      totalW += s.isDot ? dotW : dw;
      if (idx < slots.length - 1) totalW += s.isDot ? gap * 0.45 : gap;
    });

    const drawSegH = (x0, y0, len, lit) => {
      const h2 = t * 0.5;
      ctx.beginPath();
      ctx.moveTo(x0 + h2, y0);
      ctx.lineTo(x0 + len - h2, y0);
      ctx.lineTo(x0 + len, y0 + h2);
      ctx.lineTo(x0 + len - h2, y0 + t);
      ctx.lineTo(x0 + h2, y0 + t);
      ctx.lineTo(x0, y0 + h2);
      ctx.closePath();
      if (lit) {
        ctx.fillStyle = litCol;
        ctx.shadowColor = litCol;
        ctx.shadowBlur = Math.max(5, digitH * 0.24);
        ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        ctx.fillStyle = ghostCol;
        ctx.fill();
      }
    };
    const drawSegV = (x0, y0, len, lit) => {
      const w2 = t * 0.5;
      ctx.beginPath();
      ctx.moveTo(x0 + w2, y0);
      ctx.lineTo(x0 + t, y0 + w2);
      ctx.lineTo(x0 + t, y0 + len - w2);
      ctx.lineTo(x0 + w2, y0 + len);
      ctx.lineTo(x0, y0 + len - w2);
      ctx.lineTo(x0, y0 + w2);
      ctx.closePath();
      if (lit) {
        ctx.fillStyle = litCol;
        ctx.shadowColor = litCol;
        ctx.shadowBlur = Math.max(5, digitH * 0.24);
        ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        ctx.fillStyle = ghostCol;
        ctx.fill();
      }
    };

    ctx.save();
    let curX = rightX - totalW;
    const topY = cy - halfH;
    slots.forEach((s) => {
      if (s.isDot) {
        ctx.save();
        ctx.translate(curX, topY);
        ctx.transform(1, 0, skew, 1, -skew * halfH, 0);
        ctx.fillStyle = litCol;
        ctx.shadowColor = litCol;
        ctx.shadowBlur = 6;
        ctx.fillRect(0, digitH - t * 1.1, t * 1.05, t * 1.05);
        ctx.shadowBlur = 0;
        ctx.restore();
        curX += dotW + gap * 0.45;
        return;
      }
      const bits = MAP[s.ch] || MAP[" "];
      ctx.save();
      ctx.translate(curX, topY);
      ctx.transform(1, 0, skew, 1, -skew * halfH, 0);
      const hLen = dw - t * 1.1;
      const vLen = halfH - t * 0.85;
      const ox = t * 0.55;
      drawSegH(ox, 0, hLen, bits[0]);
      drawSegV(dw - t, t * 0.55, vLen, bits[1]);
      drawSegV(dw - t, halfH + t * 0.25, vLen, bits[2]);
      drawSegH(ox, digitH - t, hLen, bits[3]);
      drawSegV(0, halfH + t * 0.25, vLen, bits[4]);
      drawSegV(0, t * 0.55, vLen, bits[5]);
      drawSegH(ox, halfH - t * 0.5, hLen, bits[6]);
      ctx.restore();
      curX += dw + gap;
    });
    ctx.restore();
  }

  _drawReplicaIndicator(ctx, w, val, accent) {
    const lit = val > 0.5;
    const st = w.indicator_style;
    const isLeft = w.channel === "turn_left" || (w.label || "").includes("◀") || (w.label || "").includes("L");
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;

    ctx.save();
    if (st === "arrow_3d") {
      // Photo 1: Glossy 3D bevelled green arrow polygon (floating, no box!)
      const dir = isLeft ? -1 : 1;
      const aw = w.w * 0.44, ah = w.h * 0.44;
      ctx.beginPath();
      ctx.moveTo(cx + dir * aw, cy);
      ctx.lineTo(cx, cy - ah);
      ctx.lineTo(cx, cy - ah * 0.46);
      ctx.lineTo(cx - dir * aw, cy - ah * 0.46);
      ctx.lineTo(cx - dir * aw, cy + ah * 0.46);
      ctx.lineTo(cx, cy + ah * 0.46);
      ctx.lineTo(cx, cy + ah);
      ctx.closePath();
      if (lit) {
        const g = ctx.createLinearGradient(cx, cy - ah, cx, cy + ah);
        g.addColorStop(0, "#86EFAC");
        g.addColorStop(0.45, "#22C55E");
        g.addColorStop(1, "#15803D");
        ctx.fillStyle = g;
        ctx.shadowColor = "#22C55E";
        ctx.shadowBlur = 12;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "#DCFCE7";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else {
        ctx.fillStyle = "rgba(22, 101, 52, 0.35)";
        ctx.fill();
        ctx.strokeStyle = "rgba(34, 197, 94, 0.35)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    } else if (st === "arrow_wedge") {
      // Photo 2: Recessed 1980s Euro triangular green wedge lens!
      const dir = isLeft ? -1 : 1;
      const aw = w.w * 0.46, ah = w.h * 0.42;
      ctx.beginPath();
      ctx.moveTo(cx + dir * aw, cy);
      ctx.lineTo(cx - dir * aw, cy - ah);
      ctx.lineTo(cx - dir * aw, cy + ah);
      ctx.closePath();
      ctx.fillStyle = lit ? "#22C55E" : "#14532D";
      if (lit) { ctx.shadowColor = "#22C55E"; ctx.shadowBlur = 10; }
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#090B0E";
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (st === "oem_rect") {
      // Photo 2: Recessed rectangular backlit OEM lens (glowing cobalt-blue HI BEAM!)
      this.roundRect(ctx, w.x - 2, w.y - 2, w.w + 4, w.h + 4, 5);
      ctx.fillStyle = "#111317";
      ctx.fill();
      this.roundRect(ctx, w.x, w.y, w.w, w.h, 4);
      if (lit) {
        const bg = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.h);
        bg.addColorStop(0, "#3B82F6");
        bg.addColorStop(0.5, "#1D4ED8");
        bg.addColorStop(1, "#1E40AF");
        ctx.fillStyle = bg;
        ctx.shadowColor = "#2563EB";
        ctx.shadowBlur = 14;
        ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        ctx.fillStyle = "#111827";
        ctx.fill();
      }
      ctx.strokeStyle = lit ? "#93C5FD" : "rgba(255,255,255,0.1)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = lit ? "#FFFFFF" : "#64748B";
      ctx.font = "900 10.5px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText((w.label || "HI BEAM").toUpperCase(), cx, cy + 0.5);
    } else if (st === "arrow_tiny") {
      // Photo 3A/3B/3C/3D: Sleek crisp glowing neon-green micro-triangle turn indicator
      const dir = isLeft ? -1 : 1;
      const s = Math.min(w.w, w.h) * 0.42;
      ctx.beginPath();
      ctx.moveTo(cx + dir * s, cy);
      ctx.lineTo(cx - dir * s * 0.85, cy - s * 0.72);
      ctx.lineTo(cx - dir * s * 0.85, cy + s * 0.72);
      ctx.closePath();
      ctx.fillStyle = lit ? "#4ADE80" : "rgba(74, 222, 128, 0.25)";
      if (lit) { ctx.shadowColor = "#22C55E"; ctx.shadowBlur = 10; }
      ctx.fill();
    } else if (st === "arrow_hollow") {
      // Photo 4 & Photo 6: Crisp white outlined hollow turn arrow (fills bright emerald when blinking!)
      const dir = isLeft ? -1 : 1;
      const aw = w.w * 0.42, ah = w.h * 0.40;
      ctx.beginPath();
      ctx.moveTo(cx + dir * aw, cy);
      ctx.lineTo(cx, cy - ah);
      ctx.lineTo(cx, cy - ah * 0.44);
      ctx.lineTo(cx - dir * aw, cy - ah * 0.44);
      ctx.lineTo(cx - dir * aw, cy + ah * 0.44);
      ctx.lineTo(cx, cy + ah * 0.44);
      ctx.lineTo(cx, cy + ah);
      ctx.closePath();
      if (lit) {
        ctx.fillStyle = "#34D399";
        ctx.shadowColor = "#34D399";
        ctx.shadowBlur = 12;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      ctx.strokeStyle = lit ? "#ECFDF5" : "#E2E8F0";
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else if (st === "supra_arrow") {
      // Photo 5: Recessed dark Supra MK4 rectangular bezel housing with glowing green OEM arrow
      this.roundRect(ctx, w.x, w.y, w.w, w.h, 8);
      ctx.fillStyle = "#101216";
      ctx.fill();
      ctx.strokeStyle = "#2E333B";
      ctx.lineWidth = 1.8;
      ctx.stroke();
      const dir = isLeft ? -1 : 1;
      const aw = w.w * 0.28, ah = w.h * 0.30;
      ctx.beginPath();
      ctx.moveTo(cx + dir * aw, cy);
      ctx.lineTo(cx, cy - ah);
      ctx.lineTo(cx, cy - ah * 0.45);
      ctx.lineTo(cx - dir * aw, cy - ah * 0.45);
      ctx.lineTo(cx - dir * aw, cy + ah * 0.45);
      ctx.lineTo(cx, cy + ah * 0.45);
      ctx.lineTo(cx, cy + ah);
      ctx.closePath();
      ctx.fillStyle = lit ? "#4ADE80" : "#1B4332";
      if (lit) { ctx.shadowColor = "#22C55E"; ctx.shadowBlur = 12; }
      ctx.fill();
    }
    ctx.restore();
  }

  /* ==================== REPLICA 1A: CARBON BEZEL & DIAMOND-PLATE DIAL (IMAGE 1 — 1-FOR-1 CLONE) ==================== */
  _drawCarbonDiamondDial(ctx, w, meta, val, accent, settings, sweepFrac = null) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.min(w.w, w.h) / 2 - 2;
    const isMini = R < 68;
    const min = w.min ?? meta.min ?? 0;
    const max = w.max ?? meta.max ?? 100;
    const redline = w.redline ?? max * 0.85;
    const pct = sweepFrac != null ? sweepFrac : Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const startA = isMini ? Math.PI * 0.78 : Math.PI * 0.74;
    const sweepA = isMini ? Math.PI * 1.44 : Math.PI * 1.52;
    const curA = startA + pct * sweepA;

    ctx.save();
    // 1. Thick Woven 3K Carbon-Fiber Outer Bezel Ring
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    const bezG = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.72, cx, cy, R);
    bezG.addColorStop(0, "#71717A");
    bezG.addColorStop(0.55, "#27272A");
    bezG.addColorStop(1, "#050608");
    ctx.fillStyle = bezG;
    ctx.fill();

    // True woven carbon-fiber twill tiles clipped strictly to the outer bezel ring
    const faceR = R - (isMini ? 6 : 12);
    if (!isMini) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R - 1, 0, Math.PI * 2);
      ctx.arc(cx, cy, faceR + 1, 0, Math.PI * 2, true);
      ctx.clip();
      for (let gx = cx - R; gx < cx + R; gx += 6) {
        for (let gy = cy - R; gy < cy + R; gy += 6) {
          const b = ((Math.floor(gx / 6) + Math.floor(gy / 6)) % 4);
          ctx.fillStyle = b === 0 ? "rgba(255,255,255,0.28)" : b === 1 ? "rgba(180,190,205,0.12)" : "rgba(0,0,0,0.48)";
          ctx.fillRect(gx, gy, 5, 5);
        }
      }
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, R - 0.5, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 2. Dark Brushed Recessed Dial Face
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    const fg = ctx.createRadialGradient(cx, cy, faceR * 0.12, cx, cy, faceR);
    fg.addColorStop(0, "#2A2E37");
    fg.addColorStop(0.55, "#15181E");
    fg.addColorStop(0.88, "#0A0C10");
    fg.addColorStop(1, "#040507");
    ctx.fillStyle = fg;
    ctx.fill();
    ctx.strokeStyle = "#64748B";
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Subtle metallic step ring & crimson red hairline perimeter arc
    ctx.beginPath();
    ctx.arc(cx, cy, faceR - (isMini ? 3 : 5), startA, startA + sweepA);
    ctx.strokeStyle = w.color || "#EF4444";
    ctx.lineWidth = isMini ? 1.8 : 2.2;
    ctx.stroke();

    // 3. Raised 3D Metallic Diamond-Plate Center Hub (BOTH main & mini dials!)
    const hubR = faceR * (isMini ? 0.50 : 0.49);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
    ctx.clip();
    const hg = ctx.createRadialGradient(cx - hubR * 0.25, cy - hubR * 0.25, 4, cx, cy, hubR);
    hg.addColorStop(0, "#717682");
    hg.addColorStop(0.55, "#424752");
    hg.addColorStop(1, "#1C1F26");
    ctx.fillStyle = hg;
    ctx.fillRect(cx - hubR, cy - hubR, hubR * 2, hubR * 2);
    // Authentic orthogonal raised metallic diamond-plate lozenges (shadow + specular highlight!)
    const step = isMini ? 7 : 9;
    for (let gx = cx - hubR - step; gx < cx + hubR + step; gx += step) {
      for (let gy = cy - hubR - step; gy < cy + hubR + step; gy += step) {
        const odd = ((Math.round(gx / step) + Math.round(gy / step)) % 2) === 0;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(odd ? Math.PI / 4 : -Math.PI / 4);
        ctx.fillStyle = "rgba(0,0,0,0.45)";
        ctx.beginPath(); ctx.ellipse(0.8, 1.0, step * 0.34, step * 0.13, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.34)";
        ctx.beginPath(); ctx.ellipse(0, 0, step * 0.32, step * 0.12, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = isMini ? 1.1 : 1.5;
    ctx.stroke();

    // Heavy dark metallic lower spoke bridge (matches Photo 1's iconic diagonal hub arm!)
    if (!isMini) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(w.channel === "rpm" ? Math.PI * 0.65 : Math.PI * 0.35);
      ctx.fillStyle = "#181B21";
      ctx.fillRect(0, -10, faceR * 0.92, 20);
      ctx.strokeStyle = "#3F4552";
      ctx.lineWidth = 1;
      ctx.strokeRect(0, -10, faceR * 0.92, 20);
      ctx.restore();
    }

    // 4. Crisp Ticks, Double-Line Accent & Dual-Scale Speedo (MPH + inner km/h!)
    const isRpm = w.channel === "rpm";
    const isSpd = w.channel === "vss";
    const steps = isMini ? 4 : (isRpm ? 9 : 8);
    const redFrac = Math.max(0, Math.min(1, (redline - min) / Math.max(0.001, max - min)));
    for (let i = 0; i <= steps * 4; i++) {
      const f = i / (steps * 4);
      const a = startA + f * sweepA;
      const major = i % 4 === 0;
      const half = i % 2 === 0;
      const inRed = isMini ? (w.channel === "fuel_level" ? f <= 0.22 : f >= 0.78) : (isRpm && f >= redFrac);
      const r1 = faceR - (major ? (isMini ? 11 : 19) : half ? (isMini ? 8 : 13) : (isMini ? 6 : 9));
      const r2 = faceR - (isMini ? 3 : 5);
      ctx.strokeStyle = inRed ? "#EF4444" : (major ? "#FFFFFF" : "rgba(226,232,240,0.52)");
      ctx.lineWidth = major ? (isMini ? 2.1 : 2.8) : 1.1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      ctx.stroke();

      if (major) {
        const vNum = min + f * (max - min);
        let txt = "";
        if (isMini) {
          if (w.channel === "clt") txt = i === 0 ? "C" : (i === steps * 4 ? "H" : "");
          else txt = String(Math.round(vNum));
        } else {
          txt = isRpm ? String(Math.round(vNum / 1000)) : String(Math.round(vNum));
        }
        if (txt) {
          const lr = faceR - (isMini ? 18 : 33);
          ctx.fillStyle = inRed ? "#EF4444" : "#FFFFFF";
          ctx.font = `900 italic ${isMini ? 10 : (isRpm ? 18.5 : 14)}px Inter, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(txt, cx + Math.cos(a) * lr, cy + Math.sin(a) * lr);
        }
        // Inner km/h secondary scale on Speedometer (exact Photo 1 detail!)
        if (isSpd && !isMini && vNum > 0) {
          const kmh = Math.round(vNum * 1.6);
          const klr = faceR - 51;
          ctx.fillStyle = "#94A3B8";
          ctx.font = "700 italic 9px Inter, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(kmh), cx + Math.cos(a) * klr, cy + Math.sin(a) * klr);
        }
      }
    }

    // Bottom icon (Gas Pump / Coolant Thermometer on mini dials, "x1000" on Tach)
    if (isMini) {
      this._drawOemIcon(ctx, w.channel === "fuel_level" ? "fuel" : "coolant", cx, cy + faceR * 0.64, 15, "#F8FAFC");
    } else if (isRpm) {
      ctx.fillStyle = "#CBD5E1";
      ctx.font = "800 10px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("x1000", cx - faceR * 0.62, cy + faceR * 0.14);
    }

    // 5. Faceted 3D Sculpted Crimson-Orange Needle
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(curA);
    const nLen = faceR - (isMini ? 7 : 10);
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.beginPath();
    ctx.moveTo(0, -4.5); ctx.lineTo(nLen, 2); ctx.lineTo(0, 5.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#FF6B35";
    ctx.beginPath();
    ctx.moveTo(0, -(isMini ? 3 : 4.6)); ctx.lineTo(nLen, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = w.needle_color || "#DC2626";
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(nLen, 0); ctx.lineTo(0, (isMini ? 3 : 4.6)); ctx.closePath(); ctx.fill();
    ctx.restore();

    // 6. Machined Conical Radial-Brushed Gunmetal Center Cap
    const capR = isMini ? 10 : 19;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, capR, 0, Math.PI * 2);
    ctx.clip();
    for (let k = 0; k < 12; k++) {
      const a0 = (k / 12) * Math.PI * 2;
      const a1 = ((k + 1) / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, capR, a0, a1);
      ctx.closePath();
      ctx.fillStyle = (k % 3 === 0) ? "#64748B" : (k % 3 === 1) ? "#27303C" : "#11161D";
      ctx.fill();
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, capR, 0, Math.PI * 2);
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  /* ==================== REPLICA 1B: SLEEK SEGMENTED RED LED BAR ROW (IMAGE 1 — 1-FOR-1 CLONE) ==================== */
  _drawLedBarSlim(ctx, w, meta, val, accent) {
    const min = w.min ?? meta.min ?? 0;
    const max = w.max ?? meta.max ?? 100;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const col = w.color || "#EF4444";

    ctx.save();
    // Subtle dark backing strip behind label/value row so dots never interfere with crisp text
    ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
    ctx.fillRect(w.x, w.y, w.w, Math.max(18, w.h * 0.48));
    const ty = w.y + Math.min(10, w.h * 0.26);
    ctx.textBaseline = "middle";
    ctx.font = "700 10.5px Inter, sans-serif";
    ctx.fillStyle = "#CBD5E1";
    ctx.textAlign = "left";
    ctx.fillText(w.label || meta.short, w.x + 2, ty);

    ctx.font = "900 13.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "left";
    ctx.fillText(this.fmtValue(w.channel, val), w.x + w.w * 0.50, ty);

    ctx.font = "700 10px Inter, sans-serif";
    ctx.fillStyle = "#94A3B8";
    ctx.textAlign = "right";
    const uStr = w.channel === "afr1" ? "" : (meta.unit || "");
    if (uStr) ctx.fillText(uStr, w.x + w.w - 2, ty);

    const segs = 24;
    const barY = w.y + Math.max(19, w.h * 0.52);
    const barH = Math.max(9, w.h - (barY - w.y) - 3);
    const gap = 1.8;
    const sw = (w.w - 4 - gap * (segs - 1)) / segs;
    const lit = Math.round(pct * segs);
    for (let i = 0; i < segs; i++) {
      const sx = w.x + 2 + i * (sw + gap);
      const on = i < lit;
      if (on) {
        ctx.fillStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 6;
        ctx.fillRect(sx, barY, sw, barH);
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(255,255,255,0.28)";
        ctx.fillRect(sx, barY, sw, 2);
      } else {
        ctx.fillStyle = "#292D36";
        ctx.fillRect(sx, barY, sw, barH);
      }
    }
    ctx.restore();
  }

  /* ==================== REPLICA 2: CLASSIC 80s EURO MATTE-BLACK AMBER-NEEDLE DIAL (IMAGE 2 — 1-FOR-1 CLONE) ==================== */
  _drawEuroAnalogDial(ctx, w, meta, val, sim, accent, settings, sweepFrac = null) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.min(w.w, w.h) / 2 - 2;
    const isMini = R < 76;
    const min = w.min ?? meta.min ?? 0;
    const max = w.max ?? meta.max ?? 100;
    const redline = w.redline ?? max * 0.80;
    const pct = sweepFrac != null ? sweepFrac : Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const startA = isMini ? Math.PI * 1.15 : Math.PI * 0.78;
    const sweepA = isMini ? Math.PI * 0.70 : Math.PI * 1.44;
    const curA = startA + pct * sweepA;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    const rg = ctx.createLinearGradient(cx, cy - R, cx, cy + R);
    rg.addColorStop(0, "#121417");
    rg.addColorStop(0.5, "#1E2126");
    rg.addColorStop(1, "#3A3F47");
    ctx.fillStyle = rg;
    ctx.fill();

    const faceR = R - (isMini ? 4 : 6);
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    const fg = ctx.createRadialGradient(cx, cy - faceR * 0.2, 4, cx, cy, faceR);
    fg.addColorStop(0, "#16181C");
    fg.addColorStop(1, "#0B0D10");
    ctx.fillStyle = fg;
    ctx.fill();
    ctx.strokeStyle = "#040506";
    ctx.lineWidth = 2;
    ctx.stroke();

    const isRpm = w.channel === "rpm";
    const isSpd = w.channel === "vss";

    if (isMini) {
      const segs = 16;
      for (let i = 0; i <= segs; i++) {
        const f = i / segs;
        const a = startA + f * sweepA;
        const major = i % 4 === 0;
        const inRed = (w.channel === "fuel_level" || w.channel === "oil_psi")
          ? f <= 0.12
          : (w.channel === "batt" ? (f <= 0.12 || f >= 0.88) : f >= 0.88);
        ctx.strokeStyle = inRed ? "#EF4444" : "#F8FAFC";
        ctx.lineWidth = inRed ? 4.2 : (major ? 2.4 : 1.4);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (faceR - (major ? 14 : 10)), cy + Math.sin(a) * (faceR - (major ? 14 : 10)));
        ctx.lineTo(cx + Math.cos(a) * (faceR - 3), cy + Math.sin(a) * (faceR - 3));
        ctx.stroke();
      }

      if (w.channel === "clt") {
        this._drawOemIcon(ctx, "coolant", cx, cy - faceR * 0.28, 15, val > 210 ? "#EF4444" : "rgba(239, 68, 68, 0.45)");
      }

      const divY = cy + 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - faceR, cy - faceR, faceR * 2, faceR + 2);
      ctx.clip();
      const pivotY = cy + faceR * 0.34;
      ctx.translate(cx, pivotY);
      ctx.rotate(curA);
      ctx.fillStyle = w.needle_color || "#FBBF24";
      ctx.beginPath();
      ctx.moveTo(0, -2.2);
      ctx.lineTo(faceR * 1.12, -0.7);
      ctx.lineTo(faceR * 1.12, 0.7);
      ctx.lineTo(0, 2.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = "rgba(148, 163, 184, 0.32)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - faceR * 0.88, divY);
      ctx.lineTo(cx + faceR * 0.88, divY);
      ctx.stroke();

      ctx.fillStyle = "#F1F5F9";
      ctx.font = "800 13px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const loTxt = w.channel === "fuel_level" ? "E" : w.channel === "clt" ? "C" : String(Math.round(min));
      const hiTxt = w.channel === "fuel_level" ? "F" : w.channel === "clt" ? "H" : String(Math.round(max));
      ctx.fillText(loTxt, cx - faceR * 0.68, divY + 14);
      ctx.fillText(hiTxt, cx + faceR * 0.68, divY + 14);
      ctx.font = "700 13.5px Inter, sans-serif";
      ctx.fillText((w.label || meta.short).toUpperCase(), cx, divY + 14);

      const iconKind = w.channel === "fuel_level" ? "fuel" : w.channel === "clt" ? "coolant" : w.channel === "oil_psi" ? "oil" : "battery";
      this._drawOemIcon(ctx, iconKind, cx, divY + 38, 18, "#E2E8F0");
      ctx.restore();
      return;
    }

    const majors = 8;
    const subPerMajor = 10;
    const totalTicks = majors * subPerMajor;
    const redFrac = Math.max(0, Math.min(1, (redline - min) / Math.max(0.001, max - min)));
    for (let i = 0; i <= totalTicks; i++) {
      const f = i / totalTicks;
      const a = startA + f * sweepA;
      const major = i % subPerMajor === 0;
      const mid = i % (subPerMajor / 2) === 0;
      const inRed = isRpm && f >= redFrac;
      ctx.strokeStyle = inRed ? "#EF4444" : "#F8FAFC";
      ctx.lineWidth = major ? 2.4 : mid ? 1.6 : 0.95;
      const r1 = faceR - (major ? 16 : mid ? 12 : 8.5);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * (faceR - 2), cy + Math.sin(a) * (faceR - 2));
      ctx.stroke();

      if (major) {
        const vNum = min + f * (max - min);
        const txt = isRpm ? String(Math.round(vNum / 100)) : String(Math.round(vNum));
        const lr = faceR - 32;
        ctx.fillStyle = "#F8FAFC";
        ctx.font = "600 15.5px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(txt, cx + Math.cos(a) * lr, cy + Math.sin(a) * lr);
      }
    }

    if (isSpd) {
      const drawDrum = (dy, str, hasTenth) => {
        const chars = str.split("");
        const cellW = 13;
        const dw = chars.length * cellW;
        const x0 = cx - dw / 2;
        ctx.fillStyle = "#030406";
        ctx.fillRect(x0 - 2, dy - 9, dw + 4, 18);
        chars.forEach((ch, idx) => {
          const rx = x0 + idx * cellW;
          const isTenth = hasTenth && idx === chars.length - 1;
          const cg = ctx.createLinearGradient(rx, dy - 8, rx, dy + 8);
          if (isTenth) {
            cg.addColorStop(0, "#94A3B8"); cg.addColorStop(0.5, "#F8FAFC"); cg.addColorStop(1, "#64748B");
          } else {
            cg.addColorStop(0, "#050608"); cg.addColorStop(0.5, "#1E2228"); cg.addColorStop(1, "#050608");
          }
          ctx.fillStyle = cg;
          ctx.fillRect(rx + 0.6, dy - 8, cellW - 1.2, 16);
          ctx.fillStyle = isTenth ? "#0F172A" : "#F8FAFC";
          ctx.font = "800 11px 'Cascadia Code', monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(ch, rx + cellW / 2, dy + 0.5);
        });
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 1;
        ctx.strokeRect(x0 - 2, dy - 9, dw + 4, 18);
      };
      drawDrum(cy - 28, "915600", false);
      drawDrum(cy + 30, (sim.values.trip_miles || 6435.4).toFixed(1).replace(".", ""), true);
    }

    ctx.fillStyle = "#E2E8F0";
    ctx.font = "600 11.5px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(isRpm ? "RPM ×100" : "MPH", cx, cy + faceR * 0.56);
    ctx.fillStyle = "#94A3B8";
    ctx.font = "700 7.5px Inter, sans-serif";
    ctx.fillText("ELECTRONIC", cx, cy + faceR * 0.67);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(curA);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(-24, 1, faceR + 18, 3);
    const ng = ctx.createLinearGradient(-22, 0, faceR - 4, 0);
    ng.addColorStop(0, "#D97706");
    ng.addColorStop(0.5, w.needle_color || "#FBBF24");
    ng.addColorStop(1, "#FEF08A");
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.moveTo(-24, -2.4);
    ctx.lineTo(faceR - 5, -0.9);
    ctx.lineTo(faceR - 5, 0.9);
    ctx.lineTo(-24, 2.4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.fillStyle = "#171A1F";
    ctx.fill();
    ctx.strokeStyle = "#080A0C";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  /* ==================== REPLICA 3A/3C/3D: VICE CITY NEON / OCEAN DRIVE / PASTEL BEACH DIAL (IMAGE 3 — 1-FOR-1 CLONE) ==================== */
  _drawViceNeonDial(ctx, w, meta, val, sim, accent, settings, sweepFrac = null) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.min(w.w, w.h) / 2 - 3;
    const isMini = R < 54;
    const isLight = (w.bg_color || "").toUpperCase().startsWith("#F") || (w.bg_color || "").toUpperCase() === "#FFFFFF";
    const outerCol = w.color || "#EC4899";
    const innerCol = w.bezel_color || "#22D3EE";
    const min = w.min ?? meta.min ?? 0;
    const max = w.max ?? meta.max ?? 100;
    const redline = w.redline ?? max * 0.85;
    const pct = sweepFrac != null ? sweepFrac : Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const startA = Math.PI * 0.76;
    const sweepA = Math.PI * 1.48;
    const curA = startA + pct * sweepA;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    if (isLight) {
      ctx.fillStyle = "#FFFFFF";
      ctx.shadowColor = "rgba(244, 114, 182, 0.45)";
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = outerCol;
      ctx.stroke();
    } else {
      ctx.fillStyle = "rgba(8, 5, 22, 0.90)";
      ctx.fill();
      ctx.lineWidth = isMini ? 2.2 : 4.2;
      ctx.strokeStyle = outerCol;
      ctx.shadowColor = outerCol;
      ctx.shadowBlur = isMini ? 8 : 18;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(cx, cy, R - (isMini ? 4 : 6.5), 0, Math.PI * 2);
      ctx.strokeStyle = innerCol;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    if (isMini) {
      for (let i = 0; i <= 12; i++) {
        const a = startA + (i / 12) * sweepA;
        const maj = i % 3 === 0;
        ctx.strokeStyle = i >= 10 ? "#F43F5E" : "#67E8F9";
        ctx.lineWidth = maj ? 1.8 : 0.9;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (R - (maj ? 9 : 6)), cy + Math.sin(a) * (R - (maj ? 9 : 6)));
        ctx.lineTo(cx + Math.cos(a) * (R - 3), cy + Math.sin(a) * (R - 3));
        ctx.stroke();
      }
      ctx.fillStyle = "#67E8F9";
      ctx.font = "800 8px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText((w.label || meta.short).toUpperCase(), cx, cy + R * 0.48);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(curA);
      ctx.strokeStyle = "#F472B6";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(R - 8, 0); ctx.stroke();
      ctx.restore();
      ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fillStyle = "#22D3EE"; ctx.fill();
      ctx.restore();
      return;
    }

    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.62, 0, Math.PI * 2);
    ctx.strokeStyle = isLight ? "#99F6E4" : innerCol;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    const redFrac = Math.max(0, Math.min(1, (redline - min) / Math.max(0.001, max - min)));
    ctx.beginPath();
    ctx.arc(cx, cy, R - 13, startA + redFrac * sweepA, startA + sweepA);
    ctx.strokeStyle = "#F43F5E";
    ctx.lineWidth = 11;
    ctx.stroke();

    const isRpm = w.channel === "rpm";
    const majors = 8;
    for (let i = 0; i <= majors * 4; i++) {
      const f = i / (majors * 4);
      const a = startA + f * sweepA;
      const major = i % 4 === 0;
      const inRed = f >= redFrac;
      ctx.strokeStyle = inRed ? "#F43F5E" : (isLight ? "#1E293B" : (major ? "#FFFFFF" : "rgba(244,114,182,0.58)"));
      ctx.lineWidth = major ? 2.4 : 1;
      const r1 = R - (major ? 18 : 11);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * (R - 6), cy + Math.sin(a) * (R - 6));
      ctx.stroke();

      if (major) {
        const vNum = min + f * (max - min);
        const txt = isRpm ? String(Math.round(vNum / 1000)) : String(Math.round(vNum));
        const lr = R - 30;
        ctx.fillStyle = inRed ? "#F43F5E" : (isLight ? "#0F172A" : "#F8FAFC");
        ctx.font = `900 ${isRpm ? 15.5 : 13}px Inter, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(txt, cx + Math.cos(a) * lr, cy + Math.sin(a) * lr);
      }
    }

    ctx.fillStyle = isLight ? "#64748B" : "#67E8F9";
    ctx.font = "800 9.5px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(isRpm ? "×1000 RPM" : "MPH", cx, cy - R * 0.28);

    const boxW = R * 0.88;
    const boxH = 34;
    const bx = cx - boxW / 2;
    const by = cy + R * 0.38;
    this.roundRect(ctx, bx, by, boxW, boxH, 6);
    ctx.fillStyle = isLight ? "rgba(241, 245, 249, 0.96)" : "rgba(5, 10, 26, 0.94)";
    ctx.fill();
    ctx.strokeStyle = isLight ? "#CBD5E1" : innerCol;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, by + 4); ctx.lineTo(cx, by + boxH - 4);
    ctx.strokeStyle = isLight ? "#CBD5E1" : "rgba(34, 211, 238, 0.45)";
    ctx.lineWidth = 1;
    ctx.stroke();

    const chA = isRpm ? "boost_psi" : "oil_psi";
    const chB = isRpm ? "afr1" : "batt";
    const lblA = isRpm ? "BOOST" : "OIL";
    const lblB = isRpm ? "AFR" : "VOLTS";
    const vA = this.fmtValue(chA, sim.values[chA] || 0);
    const vB = this.fmtValue(chB, sim.values[chB] || 0);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "800 8px Inter, sans-serif";
    ctx.fillStyle = isLight ? "#0284C7" : "#22D3EE";
    ctx.fillText(lblA, bx + boxW * 0.25, by + 9.5);
    ctx.fillText(lblB, bx + boxW * 0.75, by + 9.5);
    ctx.font = "900 13.5px 'Cascadia Code', monospace";
    ctx.fillStyle = isLight ? "#0F172A" : "#FFFFFF";
    ctx.fillText(vA, bx + boxW * 0.25, by + 24);
    ctx.fillText(vB, bx + boxW * 0.75, by + 24);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(curA);
    ctx.beginPath();
    ctx.moveTo(-12, -2.8);
    ctx.lineTo(R - 14, 0);
    ctx.lineTo(-12, 2.8);
    ctx.closePath();
    ctx.fillStyle = w.needle_color || (isLight ? "#EC4899" : "#FFFFFF");
    if (!isLight) { ctx.shadowColor = outerCol; ctx.shadowBlur = 10; }
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = isLight ? "#334155" : outerCol;
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  /* ==================== REPLICA 3B: 5-STAR WANTED-LEVEL RPM SHIFT BAR (IMAGE 3) ==================== */
  _drawViceStarsBar(ctx, w, sim, accent) {
    const rpm = sim.values.rpm || 0;
    const starsLit = Math.max(1, Math.min(5, Math.ceil((rpm / 7200) * 5)));
    const col = w.color || "#FACC15";
    const cy = w.y + w.h / 2;
    const step = w.w / 5;
    const r = Math.min(w.h * 0.44, step * 0.38);

    ctx.save();
    for (let i = 0; i < 5; i++) {
      const sx = w.x + step * (i + 0.5);
      const lit = i < starsLit;
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rr = k % 2 === 0 ? r : r * 0.44;
        if (k === 0) ctx.moveTo(sx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
        else ctx.lineTo(sx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      ctx.closePath();
      if (lit) {
        ctx.fillStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        ctx.strokeStyle = "rgba(148,163,184,0.72)";
        ctx.lineWidth = 1.7;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* ==================== REPLICA 3C: VERTICAL SIDE NEON BAR (TEMP / FUEL) ==================== */
  _drawViceVertBar(ctx, w, meta, val, accent, settings) {
    const min = w.min ?? meta.min ?? 0;
    const max = w.max ?? meta.max ?? 100;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const col = w.color || "#22D3EE";
    const isLight = (settings.bg_style === "vice_beach_day");
    const cx = w.x + w.w / 2;
    const barW = Math.min(14, w.w - 8);
    const topY = w.y + 18;
    const botY = w.y + w.h - 20;
    const barH = Math.max(24, botY - topY);

    ctx.save();
    this.roundRect(ctx, cx - barW / 2, topY, barW, barH, barW / 2);
    ctx.fillStyle = isLight ? "rgba(255, 255, 255, 0.90)" : "rgba(12, 8, 28, 0.80)";
    ctx.fill();
    ctx.strokeStyle = isLight ? "#475569" : col;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const fillH = Math.max(4, barH * pct);
    this.roundRect(ctx, cx - barW / 2 + 2, botY - fillH + 2, barW - 4, Math.max(2, fillH - 4), barW / 2);
    ctx.fillStyle = col;
    if (!isLight) { ctx.shadowColor = col; ctx.shadowBlur = 8; }
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = isLight ? "#0F172A" : "#FFFFFF";
    ctx.font = "900 9px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(w.channel === "fuel_level" ? "F" : "H", cx, w.y + 8);
    ctx.fillText((w.label || meta.short).toUpperCase().slice(0, 4), cx, w.y + w.h - 9);
    ctx.restore();
  }

  /* ==================== REPLICA 3E: VICE HEAT LEVEL TACTICAL RADAR + GREEN RPM ARC (IMAGE 3B — 1-FOR-1 CLONE) ==================== */
  _drawViceRadarRpm(ctx, w, sim, accent, sweepFrac = null) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.min(w.w, w.h) / 2 - 4;
    const rpm = sim.values.rpm || 0;
    const pct = sweepFrac != null ? sweepFrac : Math.max(0, Math.min(1, rpm / 8000));

    ctx.save();
    const mapR = R - 18;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, mapR, 0, Math.PI * 2);
    ctx.fillStyle = "#162236";
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = "#0E4B68";
    ctx.beginPath();
    ctx.moveTo(cx + mapR * 0.16, cy - mapR);
    ctx.quadraticCurveTo(cx + mapR * 0.04, cy - mapR * 0.1, cx + mapR * 0.34, cy + mapR * 0.55);
    ctx.quadraticCurveTo(cx + mapR * 0.15, cy + mapR * 0.85, cx + mapR * 0.45, cy + mapR);
    ctx.lineTo(cx + mapR, cy + mapR);
    ctx.lineTo(cx + mapR, cy - mapR);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(148,163,184,0.22)";
    ctx.lineWidth = 1;
    for (let g = -mapR; g <= mapR; g += 14) {
      ctx.beginPath(); ctx.moveTo(cx + g, cy - mapR); ctx.lineTo(cx + g, cy + mapR); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - mapR, cy + g); ctx.lineTo(cx + mapR, cy + g); ctx.stroke();
    }
    ctx.strokeStyle = "#F59E0B";
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(cx - 56, cy + 44);
    ctx.lineTo(cx - 8, cy - 4);
    ctx.lineTo(cx + 18, cy - 92);
    ctx.stroke();
    ctx.fillStyle = "#FACC15"; ctx.beginPath(); ctx.arc(cx - 38, cy - 26, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#38BDF8"; ctx.fillRect(cx - 48, cy + 28, 7, 7);
    ctx.fillStyle = "#EC4899"; ctx.beginPath(); ctx.arc(cx + 22, cy + 36, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.moveTo(cx, cy - 10); ctx.lineTo(cx + 7, cy + 7); ctx.lineTo(cx, cy + 3); ctx.lineTo(cx - 7, cy + 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, mapR, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(148,163,184,0.35)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const segs = 28;
    const startA = Math.PI * 0.68;
    const sweepA = Math.PI * 1.64;
    const lit = Math.round(pct * segs);
    for (let i = 0; i < segs; i++) {
      const a0 = startA + (i / segs) * sweepA;
      const a1 = startA + ((i + 0.78) / segs) * sweepA;
      const on = i < lit;
      const segCol = i > segs * 0.82 ? "#EF4444" : (w.color || "#22C55E");
      ctx.beginPath();
      ctx.arc(cx, cy, R - 7, a0, a1);
      ctx.strokeStyle = on ? segCol : "rgba(51, 65, 85, 0.45)";
      ctx.lineWidth = 11;
      if (on) { ctx.shadowColor = segCol; ctx.shadowBlur = 10; }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  /* ==================== REPLICA 4A: BRUSHED SILVER & PURPLE RING BOWTIE DIAL (IMAGE 4 — 1-FOR-1 CLONE) ==================== */
  _drawSilverPurpleDial(ctx, w, meta, val, accent, settings, sweepFrac = null) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.min(w.w, w.h) / 2 - 2;
    const min = w.min ?? meta.min ?? 0;
    const max = w.max ?? meta.max ?? 100;
    const redline = w.redline ?? max * 0.85;
    const pct = sweepFrac != null ? sweepFrac : Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const startA = Math.PI * 0.76;
    const sweepA = Math.PI * 1.48;
    const curA = startA + pct * sweepA;
    const ringCol = w.color || "#9333EA";

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = "#F8FAFC";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, R - 3, 0, Math.PI * 2);
    ctx.fillStyle = ringCol;
    ctx.fill();

    const faceR = R - 8.5;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.clip();
    const wedgeCols = ["#FFFFFF", "#E2E8F0", "#CBD5E1", "#E2E8F0", "#FFFFFF", "#F1F5F9", "#CBD5E1", "#E2E8F0"];
    for (let k = 0; k < 16; k++) {
      const a0 = (k / 16) * Math.PI * 2 - 0.35;
      const a1 = ((k + 1.05) / 16) * Math.PI * 2 - 0.35;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, faceR + 2, a0, a1);
      ctx.closePath();
      ctx.fillStyle = wedgeCols[k % wedgeCols.length];
      ctx.fill();
    }
    const rad = ctx.createRadialGradient(cx, cy, 4, cx, cy, faceR);
    rad.addColorStop(0, "rgba(255,255,255,0.65)");
    rad.addColorStop(0.55, "rgba(255,255,255,0.08)");
    rad.addColorStop(1, "rgba(100,116,139,0.28)");
    ctx.fillStyle = rad;
    ctx.fillRect(cx - faceR, cy - faceR, faceR * 2, faceR * 2);
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const isRpm = w.channel === "rpm";
    const majors = 7;
    const redFrac = Math.max(0, Math.min(1, (redline - min) / Math.max(0.001, max - min)));

    if (isRpm) {
      for (let r = 0; r < 6; r++) {
        const ra0 = startA + (redFrac + (r / 6) * (1 - redFrac)) * sweepA;
        const ra1 = startA + (redFrac + ((r + 0.78) / 6) * (1 - redFrac)) * sweepA;
        ctx.beginPath();
        ctx.arc(cx, cy, faceR - 9, ra0, ra1);
        ctx.strokeStyle = "#DC2626";
        ctx.lineWidth = 9;
        ctx.stroke();
      }
    }

    for (let i = 0; i <= majors * 5; i++) {
      const f = i / (majors * 5);
      const a = startA + f * sweepA;
      const major = i % 5 === 0;
      const inRed = isRpm && f >= redFrac;
      ctx.strokeStyle = inRed ? "#DC2626" : "#090B0E";
      ctx.lineWidth = major ? 3.0 : 1.3;
      const r1 = faceR - (major ? 14 : 8);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * (faceR - 2), cy + Math.sin(a) * (faceR - 2));
      ctx.stroke();

      if (major) {
        const vNum = min + f * (max - min);
        const txt = isRpm ? String(Math.round(vNum / 1000)) : String(Math.round(vNum));
        const lr = faceR - 29;
        ctx.fillStyle = "#090B0E";
        ctx.font = `900 italic ${isRpm ? 20 : 16}px Inter, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(txt, cx + Math.cos(a) * lr, cy + Math.sin(a) * lr);
      }
    }

    // Draw classic Chevy Bowtie emblem on BOTH Tachometer & Speedometer dials!
    ctx.save();
    ctx.translate(cx, cy - faceR * 0.28);
    ctx.strokeStyle = "#090B0E";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-21, -4); ctx.lineTo(-8, -4); ctx.lineTo(-6, -8.5); ctx.lineTo(8, -8.5);
    ctx.lineTo(6, -4); ctx.lineTo(22, -4); ctx.lineTo(18, 4); ctx.lineTo(6, 4);
    ctx.lineTo(4, 8.5); ctx.lineTo(-10, 8.5); ctx.lineTo(-8, 4); ctx.lineTo(-24, 4);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "#090B0E";
    ctx.font = "900 italic 13.5px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(isRpm ? "RPM" : "MPH", cx, cy + faceR * 0.54);
    if (isRpm) {
      ctx.font = "800 9.5px Inter, sans-serif";
      ctx.fillText("x1000", cx, cy + faceR * 0.68);
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(curA);
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath(); ctx.moveTo(-14, -3); ctx.lineTo(faceR - 10, 2); ctx.lineTo(-14, 5); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-14, -4);
    ctx.lineTo(faceR - 11, 0);
    ctx.lineTo(-14, 4);
    ctx.closePath();
    ctx.fillStyle = w.needle_color || "#7E22CE";
    ctx.fill();
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, 10.5, 0, Math.PI * 2);
    ctx.fillStyle = "#0F172A";
    ctx.fill();
    ctx.strokeStyle = ringCol;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
  }

  /* ==================== REPLICA 4B: OCTAGONAL BRUSHED-SILVER PURPLE-RIM POD WITH OEM ICONS (IMAGE 4 — 1-FOR-1 CLONE) ==================== */
  _drawSilverHexPod(ctx, w, meta, val, accent) {
    const x = w.x + 2, y = w.y + 2, bw = w.w - 4, bh = w.h - 4;
    const cut = Math.min(20, bw * 0.21, bh * 0.21);
    const traceOct = (ox, oy, ow, oh, c) => {
      ctx.beginPath();
      ctx.moveTo(ox + c, oy); ctx.lineTo(ox + ow - c, oy);
      ctx.lineTo(ox + ow, oy + c); ctx.lineTo(ox + ow, oy + oh - c);
      ctx.lineTo(ox + ow - c, oy + oh); ctx.lineTo(ox + c, oy + oh);
      ctx.lineTo(ox, oy + oh - c); ctx.lineTo(ox, oy + c);
      ctx.closePath();
    };
    ctx.save();
    traceOct(x, y, bw, bh, cut);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    traceOct(x + 2.5, y + 2.5, bw - 5, bh - 5, cut - 1);
    ctx.fillStyle = w.color || "#9333EA";
    ctx.fill();

    ctx.save();
    traceOct(x + 6, y + 6, bw - 12, bh - 12, cut - 3);
    ctx.clip();
    const cx = w.x + w.w / 2, cy = w.y + w.h / 2;
    const wedgeCols = ["#FFFFFF", "#E2E8F0", "#CBD5E1", "#F1F5F9"];
    for (let k = 0; k < 12; k++) {
      const a0 = (k / 12) * Math.PI * 2;
      const a1 = ((k + 1.05) / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, Math.max(bw, bh), a0, a1);
      ctx.closePath();
      ctx.fillStyle = wedgeCols[k % wedgeCols.length];
      ctx.fill();
    }
    ctx.restore();

    const iconKind = w.channel === "oil_psi" ? "oil" : w.channel === "clt" ? "coolant" : w.channel === "batt" ? "battery" : "fuel";
    this._drawOemIcon(ctx, iconKind, cx, y + bh * 0.20, 17, "#090B0E");

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#090B0E";
    ctx.font = "900 10px Inter, sans-serif";
    ctx.fillText((w.label || meta.short).toUpperCase(), cx, y + bh * 0.37);

    ctx.font = "900 21px 'Cascadia Code', monospace";
    ctx.fillStyle = "#4C1D95";
    ctx.fillText(this.fmtValue(w.channel, val), cx, y + bh * 0.62);

    ctx.font = "900 10px Inter, sans-serif";
    ctx.fillStyle = "#1E293B";
    ctx.fillText(meta.unit || "", cx, y + bh * 0.83);
    ctx.restore();
  }

  /* ==================== REPLICA 5A: TOYOTA SUPRA MK4 DEEP-DISH OEM DIAL (IMAGE 5 — 1-FOR-1 CLONE) ==================== */
  _drawSupraCenterDial(ctx, w, meta, val, sim, accent, settings, sweepFrac = null) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.min(w.w, w.h) / 2 - 2;
    const min = w.min ?? meta.min ?? 0;
    const max = w.max ?? meta.max ?? 100;
    const redline = w.redline ?? max * 0.85;
    const pct = sweepFrac != null ? sweepFrac : Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const startA = Math.PI * 0.76;
    const sweepA = Math.PI * 1.48;
    const curA = startA + pct * sweepA;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    const bg = ctx.createLinearGradient(cx, cy - R, cx, cy + R);
    bg.addColorStop(0, "#5B606A");
    bg.addColorStop(0.22, "#282B31");
    bg.addColorStop(0.78, "#181A1F");
    bg.addColorStop(1, "#484D56");
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = "#08090B";
    ctx.lineWidth = 2.6;
    ctx.stroke();

    const faceR = R - 10;
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    const fg = ctx.createRadialGradient(cx, cy - faceR * 0.2, 6, cx, cy, faceR);
    fg.addColorStop(0, "#1C1F24");
    fg.addColorStop(0.82, "#111317");
    fg.addColorStop(1, "#080A0D");
    ctx.fillStyle = fg;
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.85)";
    ctx.lineWidth = 3;
    ctx.stroke();

    const isRpm = w.channel === "rpm";
    const isSpd = w.channel === "vss";
    const majors = isRpm ? 8 : 9;
    const redFrac = Math.max(0, Math.min(1, (redline - min) / Math.max(0.001, max - min)));

    if (isRpm) {
      ctx.beginPath();
      ctx.arc(cx, cy, faceR - 9, startA + redFrac * sweepA, startA + sweepA);
      ctx.strokeStyle = "#DC2626";
      ctx.lineWidth = 7;
      ctx.stroke();
    }

    for (let i = 0; i <= majors * 4; i++) {
      const f = i / (majors * 4);
      const a = startA + f * sweepA;
      const major = i % 4 === 0;
      const r1 = faceR - (major ? 14 : 9);
      ctx.strokeStyle = (isRpm && f >= redFrac) ? "#EF4444" : (major ? "#E2E8F0" : "rgba(226,232,240,0.48)");
      ctx.lineWidth = major ? 2.2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * (faceR - 3), cy + Math.sin(a) * (faceR - 3));
      ctx.stroke();

      if (major) {
        const vNum = min + f * (max - min);
        const txt = isRpm ? String(Math.round(vNum / 1000)) : String(Math.round(vNum));
        const lr = faceR - 27;
        ctx.fillStyle = "#E5E7EB";
        ctx.font = `600 ${isRpm ? 17 : 13.5}px Inter, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(txt, cx + Math.cos(a) * lr, cy + Math.sin(a) * lr);
      }
    }

    if (isSpd) {
      for (let k = 20; k <= 280; k += 20) {
        const kf = (k / 1.60934) / max;
        if (kf > 1.02) break;
        const ka = startA + kf * sweepA;
        const klr = faceR - 46;
        ctx.fillStyle = "rgba(180, 165, 130, 0.72)";
        ctx.font = "600 8.5px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(k), cx + Math.cos(ka) * klr, cy + Math.sin(ka) * klr);
      }
      ctx.fillStyle = "rgba(180, 165, 130, 0.75)";
      ctx.font = "700 8.5px Inter, sans-serif";
      ctx.fillText("km/h", cx, cy - faceR * 0.25);
    }

    ctx.fillStyle = "#D1D5DB";
    ctx.font = "600 11.5px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(isRpm ? "×1000 RPM" : "MPH", cx, cy + faceR * 0.34);

    if (isSpd) {
      this.roundRect(ctx, cx - 42, cy + faceR * 0.48, 84, 20, 3);
      const lg = ctx.createLinearGradient(cx, cy + faceR * 0.48, cx, cy + faceR * 0.48 + 20);
      lg.addColorStop(0, "#5C784E");
      lg.addColorStop(1, "#48633C");
      ctx.fillStyle = lg;
      ctx.fill();
      ctx.strokeStyle = "#1E2228";
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = "#101B0E";
      ctx.font = "800 12px 'Cascadia Code', monospace";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText("042143", cx + 36, cy + faceR * 0.48 + 10.5);
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(curA);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(-16, 1, faceR + 6, 3);
    ctx.fillStyle = w.needle_color || "#FF511A";
    ctx.shadowColor = "#FF511A";
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(-18, -2.5);
    ctx.lineTo(faceR - 7, -0.8);
    ctx.lineTo(faceR - 7, 0.8);
    ctx.lineTo(-18, 2.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, 13.5, 0, Math.PI * 2);
    ctx.fillStyle = "#15171B";
    ctx.fill();
    ctx.strokeStyle = "#32363E";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  /* ==================== REPLICA 5B: SUPRA MK4 LEFT DUAL-ARC POD (FUEL + TEMP) (IMAGE 5 — 1-FOR-1 CLONE) ==================== */
  _drawSupraDualPod(ctx, w, sim, accent, sweepFrac = null) {
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    const R = Math.min(w.w, w.h) / 2 - 2;
    const fuelPct = sweepFrac != null ? sweepFrac : Math.max(0, Math.min(1, (sim.values.fuel_level || 72) / 100));
    const cltPct = sweepFrac != null ? sweepFrac : Math.max(0, Math.min(1, ((sim.values.clt || 185) - 100) / 150));

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    const bg = ctx.createLinearGradient(cx, cy - R, cx, cy + R);
    bg.addColorStop(0, "#5B606A");
    bg.addColorStop(0.22, "#282B31");
    bg.addColorStop(0.78, "#181A1F");
    bg.addColorStop(1, "#484D56");
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = "#08090B";
    ctx.lineWidth = 2.6;
    ctx.stroke();

    const faceR = R - 10;
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    const fg = ctx.createRadialGradient(cx, cy - faceR * 0.2, 6, cx, cy, faceR);
    fg.addColorStop(0, "#1C1F24");
    fg.addColorStop(1, "#0B0D10");
    ctx.fillStyle = fg;
    ctx.fill();

    const fx = cx - faceR * 0.04, fy = cy - faceR * 0.04, fr = faceR * 0.72;
    const fStart = -Math.PI * 0.02, fEnd = -Math.PI * 0.46;
    ctx.strokeStyle = "#D1FAE5";
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(fx, fy, fr, fEnd, fStart); ctx.stroke();
    for (let i = 0; i <= 4; i++) {
      const a = fStart + (i / 4) * (fEnd - fStart);
      ctx.beginPath();
      ctx.moveTo(fx + Math.cos(a) * (fr - 5), fy + Math.sin(a) * (fr - 5));
      ctx.lineTo(fx + Math.cos(a) * (fr + 1), fy + Math.sin(a) * (fr + 1));
      ctx.stroke();
    }
    ctx.fillStyle = "#E5E7EB";
    ctx.font = "600 13px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("F", fx + Math.cos(fEnd) * (fr + 13), fy + Math.sin(fEnd) * (fr + 13));
    ctx.fillText("E", fx + Math.cos(fStart) * (fr + 11), fy + Math.sin(fStart) * (fr + 11));
    this._drawOemIcon(ctx, "fuel", cx - faceR * 0.34, cy - faceR * 0.38, 16, "#D1FAE5");

    const fAng = fStart + fuelPct * (fEnd - fStart);
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(fAng);
    ctx.strokeStyle = "#FF511A";
    ctx.lineWidth = 2.8;
    ctx.lineCap = "round";
    ctx.shadowColor = "#FF511A";
    ctx.shadowBlur = 7;
    ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(fr - 4, 0); ctx.stroke();
    ctx.restore();
    ctx.beginPath(); ctx.arc(fx, fy, 8, 0, Math.PI * 2); ctx.fillStyle = "#181B20"; ctx.fill();
    ctx.strokeStyle = "#333842"; ctx.lineWidth = 1.2; ctx.stroke();

    const tx = cx - faceR * 0.28, ty = cy + faceR * 0.56, tr = faceR * 0.60;
    const tStart = -Math.PI * 0.08, tEnd = -Math.PI * 0.54;
    ctx.strokeStyle = "#D1FAE5";
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(tx, ty, tr, tEnd, tStart); ctx.stroke();
    ctx.strokeStyle = "#EF4444";
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(tx, ty, tr, tEnd, tEnd + 0.14); ctx.stroke();
    for (let i = 0; i <= 4; i++) {
      const a = tStart + (i / 4) * (tEnd - tStart);
      ctx.beginPath();
      ctx.moveTo(tx + Math.cos(a) * (tr - 5), ty + Math.sin(a) * (tr - 5));
      ctx.lineTo(tx + Math.cos(a) * (tr + 1), ty + Math.sin(a) * (tr + 1));
      ctx.strokeStyle = i === 4 ? "#EF4444" : "#D1FAE5";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.fillStyle = "#E5E7EB";
    ctx.font = "600 13px Inter, sans-serif";
    ctx.fillText("H", tx + Math.cos(tEnd) * (tr + 12), ty + Math.sin(tEnd) * (tr + 12));
    ctx.fillText("C", tx + Math.cos(tStart) * (tr + 12), ty + Math.sin(tStart) * (tr + 12));
    this._drawOemIcon(ctx, "coolant", cx - faceR * 0.58, cy + faceR * 0.22, 16, "#D1FAE5");

    const tAng = tStart + cltPct * (tEnd - tStart);
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(tAng);
    ctx.strokeStyle = "#FF511A";
    ctx.lineWidth = 2.8;
    ctx.lineCap = "round";
    ctx.shadowColor = "#FF511A";
    ctx.shadowBlur = 7;
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(tr - 4, 0); ctx.stroke();
    ctx.restore();
    ctx.beginPath(); ctx.arc(tx, ty, 8, 0, Math.PI * 2); ctx.fillStyle = "#181B20"; ctx.fill();
    ctx.strokeStyle = "#333842"; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
  }

  /* ==================== REPLICA 6A: 1980s EMERALD GREEN VFD CURVED TACHOMETER (IMAGE 6 — 1-FOR-1 CLONE) ==================== */
  _drawVfdCurveTach(ctx, w, sim, accent, sweepFrac = null) {
    const rpm = sim.values.rpm || 0;
    const maxRpm = w.max || 7000;
    const pct = sweepFrac != null ? sweepFrac : Math.max(0, Math.min(1, rpm / maxRpm));
    const col = w.color || "#34D399";

    ctx.save();
    const bx = w.x + 12, by = w.y + 4, bw = 74, bh = 42;
    ctx.fillStyle = "#030806";
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = "#20382F";
    ctx.lineWidth = 1.3;
    ctx.strokeRect(bx, by, bw, bh);
    this._drawTrue7Seg(ctx, String(Math.round(rpm / 100)).padStart(2, "0"), bx + bw - 10, by + bh / 2, 26, "#6EE7B7", "rgba(52,211,153,0.12)", 2);

    ctx.fillStyle = "#E2E8F0";
    ctx.font = "700 10px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("×100r/min", bx + bw + 8, by + bh - 8);

    const gx = w.x + 12;
    const gw = w.w - 42;
    const baseY = w.y + w.h - 24;
    const maxH = w.h - 50;
    const cols = 34;
    const gap = 2.6;
    const cw = (gw - gap * (cols - 1)) / cols;
    const litCols = Math.round(pct * cols);

    ctx.beginPath();
    ctx.moveTo(gx - 4, baseY + 3);
    for (let i = 0; i < cols; i++) {
      const f = i / (cols - 1);
      const curveH = maxH * (0.20 + 0.80 * Math.pow(Math.sin(Math.pow(f, 1.18) * Math.PI * 0.66), 1.05));
      const x0 = gx + i * (cw + gap);
      ctx.lineTo(x0 + cw / 2, baseY - curveH - 4);
    }
    ctx.lineTo(gx + gw + 4, baseY + 3);
    ctx.closePath();
    ctx.fillStyle = "rgba(2, 8, 6, 0.72)";
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < cols; i++) {
      const f = i / (cols - 1);
      const curveH = maxH * (0.20 + 0.80 * Math.pow(Math.sin(Math.pow(f, 1.18) * Math.PI * 0.66), 1.05));
      const x0 = gx + i * (cw + gap);
      const yTop = baseY - curveH;
      if (i === 0) ctx.moveTo(x0 - 2, yTop - 4);
      else ctx.lineTo(x0 + cw / 2, yTop - 4);

      const segs = Math.max(4, Math.round(curveH / 6.2));
      const segH = curveH / segs;
      const isLit = i < litCols;
      const inRed = f >= 0.82;
      for (let s = 0; s < segs; s++) {
        const sy = baseY - (s + 1) * segH;
        const isLower = s < Math.ceil(segs * 0.45);
        if (isLit) {
          ctx.fillStyle = inRed ? "#EF4444" : (isLower ? "#6EE7B7" : "#34D399");
          if (isLower) { ctx.shadowColor = inRed ? "#EF4444" : col; ctx.shadowBlur = 6; }
        } else {
          ctx.fillStyle = inRed ? "rgba(239, 68, 68, 0.14)" : "rgba(52, 211, 153, 0.14)";
        }
        ctx.fillRect(x0, sy + 1, cw, Math.max(2, segH - 2));
        ctx.shadowBlur = 0;
      }
    }
    ctx.strokeStyle = "rgba(239, 68, 68, 0.68)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(gx - 3, baseY + 3); ctx.lineTo(gx + gw + 3, baseY + 3); ctx.stroke();
    ctx.strokeStyle = "#EF4444";
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(gx + gw * 0.80, baseY + 3); ctx.lineTo(gx + gw + 3, baseY + 3); ctx.stroke();

    ctx.font = "800 12.5px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let n = 0; n <= 7; n++) {
      const nx = gx + (n / 7) * (gw - cw) + cw / 2;
      ctx.fillStyle = n >= 6 ? "#EF4444" : "#F1F5F9";
      ctx.fillText(String(n), nx, baseY + 15);
    }
    ctx.fillStyle = "#CBD5E1";
    ctx.font = "700 7.5px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("×1000", gx + gw + 3, baseY + 15);
    ctx.restore();
  }

  /* ==================== REPLICA 6B: 1980s TRUE 7-SEGMENT EMERALD VFD BOX (IMAGE 6 — 1-FOR-1 CLONE) ==================== */
  _drawVfd7SegBox(ctx, w, meta, val, accent) {
    const col = w.color || "#6EE7B7";
    const isBig = w.h >= 54;
    const seamless = Boolean(w.seamless);
    ctx.save();
    if (!seamless) {
      ctx.fillStyle = "#030806";
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.strokeStyle = "#223830";
      ctx.lineWidth = 1.4;
      ctx.strokeRect(w.x, w.y, w.w, w.h);
      ctx.beginPath();
      ctx.rect(w.x + 2, w.y + 2, w.w - 4, w.h - 4);
      ctx.clip();
    }

    const valStr = this.fmtValue(w.channel, val);
    const hasUnit = Boolean(meta.unit) && !seamless;
    const unitPad = hasUnit ? (w.w < 96 ? 18 : 52) : 8;
    const lblPad = (w.label && !isBig) ? (seamless ? 74 : 52) : 10;
    const availW = Math.max(28, w.w - unitPad - lblPad);
    const minDig = w.w < 96 ? 2 : 3;
    const digitH = Math.max(14, Math.min(isBig ? 46 : 20, w.h * (isBig ? 0.66 : 0.62), availW / (Math.max(minDig, valStr.length) * 0.72)));
    const vx = w.x + w.w - unitPad;
    const vy = w.y + w.h / 2;

    this._drawTrue7Seg(ctx, valStr, vx, vy, digitH, col, "rgba(52, 211, 153, 0.13)", minDig);

    if (hasUnit) {
      ctx.fillStyle = "#6EE7B7";
      ctx.font = `800 ${w.w < 96 ? 10 : 12}px Inter, sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(meta.unit.toUpperCase(), vx + 7, vy - 1);
    }
    if (w.label && !isBig) {
      ctx.fillStyle = "#CBD5E1";
      ctx.font = "700 9.5px Inter, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(w.label.toUpperCase(), w.x + 4, vy);
    }
    ctx.restore();
  }

  /* ==================== REPLICA 6C: 1980s EMERALD GREEN VERTICAL SEGMENTED VFD BAR (IMAGE 6 — 1-FOR-1 CLONE) ==================== */
  _drawVfdVertBar(ctx, w, meta, val, accent) {
    const min = w.min ?? meta.min ?? 0;
    const max = w.max ?? meta.max ?? 100;
    const pct = Math.max(0, Math.min(1, (val - min) / Math.max(0.001, max - min)));
    const col = w.color || "#34D399";
    const isFuel = w.channel === "fuel_level";

    ctx.save();
    const barX = w.x + 5;
    const barW = Math.max(16, w.w * 0.46);
    const topY = w.y + 8;
    const botY = w.y + w.h - (isFuel ? 18 : 29);
    const barH = Math.max(32, botY - topY);

    if (isFuel) {
      ctx.fillStyle = "#030806";
      ctx.fillRect(barX - 4, topY - 4, w.w - 4, barH + 8);
      ctx.strokeStyle = "#223830";
      ctx.lineWidth = 1.3;
      ctx.strokeRect(barX - 4, topY - 4, w.w - 4, barH + 8);
    }

    const segs = 16;
    const gap = 2.0;
    const sh = (barH - gap * (segs - 1)) / segs;
    const lit = Math.round(pct * segs);
    for (let i = 0; i < segs; i++) {
      const sy = botY - (i + 1) * sh - i * gap;
      const on = i < lit;
      ctx.fillStyle = on ? "#4ADE80" : "rgba(52, 211, 153, 0.14)";
      if (on) { ctx.shadowColor = col; ctx.shadowBlur = 7; }
      ctx.fillRect(barX, sy, barW, sh);
      ctx.shadowBlur = 0;
    }

    const rx = barX + barW + 4;
    ctx.strokeStyle = "#34D399";
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(rx, topY + 2); ctx.lineTo(rx, botY - 2); ctx.stroke();

    ctx.fillStyle = "#6EE7B7";
    ctx.font = "800 9.5px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const hiLbl = isFuel ? "F" : String(Math.round(max));
    const loLbl = isFuel ? "E" : String(Math.round(min));
    ctx.fillText(hiLbl, rx + 4, topY + 5);
    if (isFuel) ctx.fillText("½", rx + 4, topY + barH / 2);
    else if (w.channel === "oil_psi") ctx.fillText("40", rx + 4, topY + barH / 2);
    ctx.fillText(loLbl, rx + 4, botY - 5);

    if (!isFuel) {
      ctx.fillStyle = "#F1F5F9";
      ctx.font = "800 10.5px Inter, sans-serif";
      ctx.textAlign = "center";
      const uStr = w.channel === "clt" ? "°F" : (meta.unit || "");
      ctx.fillText(`${this.fmtValue(w.channel, val)} ${uStr}`.trim(), w.x + w.w / 2, w.y + w.h - 8);
    }
    ctx.restore();
  }

  /* ==================== CUSTOM EDITABLE NEON / FONT SIGN BOX (8 WRITING STYLES!) ==================== */
  _drawNeonSign(ctx, w, accent, settings) {
    const col = w.color || "#F472B6";
    const borderCol = w.bezel_color || col;
    const bgCol = w.bg_color || "#120820";
    const fStyle = w.font_style || "gta_script";
    const bStyle = w.box_style || "neon_plaque";
    const rawText = (w.label && w.label.trim()) ? w.label.trim() : "Flat|Out!";
    let lines = rawText.split(/\||\n/).map(s => s.trim()).filter(Boolean);
    if (lines.length === 1 && lines[0].includes(" ") && w.h > w.w * 0.55) {
      const parts = lines[0].split(/\s+/);
      const mid = Math.ceil(parts.length / 2);
      lines = [parts.slice(0, mid).join(" "), parts.slice(mid).join(" ")];
    }

    ctx.save();
    // 1. Box Frame Style (Neon Plaque / Billet Chrome Plate / Floating Text Only)
    if (bStyle === "neon_plaque") {
      this.roundRect(ctx, w.x, w.y, w.w, w.h, 11);
      ctx.fillStyle = bgCol;
      ctx.globalAlpha = 0.88;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = borderCol;
      ctx.shadowColor = col;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.shadowBlur = 0;
      this.roundRect(ctx, w.x + 4, w.y + 4, w.w - 8, w.h - 8, 8);
      ctx.strokeStyle = col + "55";
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (bStyle === "chrome_badge") {
      this.roundRect(ctx, w.x, w.y, w.w, w.h, 10);
      const cg = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.h);
      cg.addColorStop(0, "#334155");
      cg.addColorStop(0.5, "#0F172A");
      cg.addColorStop(1, "#1E293B");
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.strokeStyle = "#CBD5E1";
      ctx.lineWidth = 2.2;
      ctx.stroke();
      this.roundRect(ctx, w.x + 4, w.y + 4, w.w - 8, w.h - 8, 7);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // 2. Pick Font Family & Auto-Scale to Fit Box Cleanly!
    const longest = Math.max(...lines.map(l => l.length), 3);
    const maxHPerLine = (w.h - 18) / lines.length;
    let fsz = Math.max(12, Math.min(maxHPerLine * 0.78, (w.w - 18) / (longest * 0.56)));

    const fontMap = {
      gta_script:     `400 ${fsz}px 'Pacifico', 'Brush Script MT', Georgia, cursive`,
      miami_deco:     `400 ${fsz * 0.92}px 'Russo One', 'Arial Black', sans-serif`,
      muscle_stencil: `400 ${fsz * 0.95}px 'Black Ops One', Impact, sans-serif`,
      graffiti:       `400 ${fsz * 0.95}px 'Permanent Marker', 'Comic Sans MS', cursive`,
      chrome_italic:  `italic 900 ${fsz}px Georgia, 'Times New Roman', serif`,
      retro_80s:      `italic 900 ${fsz}px Impact, 'Arial Black', sans-serif`,
      racing_bold:    `italic 900 ${fsz * 0.92}px Inter, system-ui, sans-serif`,
      digital_hud:    `900 ${fsz * 0.88}px 'Cascadia Code', Consolas, monospace`,
    };
    ctx.font = fontMap[fStyle] || fontMap.gta_script;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Shrink font slightly if actual measured width exceeds box width
    const maxW = Math.max(...lines.map(l => ctx.measureText(l).width), 1);
    if (maxW > w.w - 16) {
      fsz *= (w.w - 16) / maxW;
      ctx.font = fontMap[fStyle].replace(/\d+(\.\d+)?px/, `${Math.max(10, fsz).toFixed(1)}px`);
    }

    const cx = w.x + w.w / 2;
    const lineStep = (w.h - 14) / lines.length;
    lines.forEach((line, idx) => {
      const ly = w.y + 7 + lineStep * (idx + 0.5);
      if (fStyle === "chrome_italic") {
        const mg = ctx.createLinearGradient(cx, ly - fsz * 0.5, cx, ly + fsz * 0.5);
        mg.addColorStop(0, "#FFFFFF");
        mg.addColorStop(0.45, "#CBD5E1");
        mg.addColorStop(0.55, "#475569");
        mg.addColorStop(1, "#F8FAFC");
        ctx.fillStyle = mg;
        ctx.strokeStyle = "#0F172A";
        ctx.lineWidth = 2.4;
        ctx.strokeText(line, cx, ly);
        ctx.fillText(line, cx, ly);
      } else if (fStyle === "retro_80s") {
        ctx.fillStyle = "#22D3EE";
        ctx.fillText(line, cx + 2.5, ly + 2.5);
        ctx.fillStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 12;
        ctx.fillText(line, cx, ly);
        ctx.shadowBlur = 0;
      } else {
        ctx.fillStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = fStyle === "gta_script" || fStyle === "graffiti" ? 14 : 10;
        ctx.fillText(line, cx, ly);
        ctx.shadowBlur = 0;
        if (fStyle === "gta_script") {
          ctx.fillStyle = "rgba(255,255,255,0.45)";
          ctx.fillText(line, cx, ly);
        }
      }
    });
    ctx.restore();
  }

  /* ==================== #9: BLACK BOX PEAK RECALL & HOLLEY CAN HEALTH PANEL ==================== */
  _drawBlackBox(ctx, w, sim, accent, settings) {
    const bb = sim.blackbox || {
      maxRpm: sim.peaks?.rpm || 6200, maxBoost: sim.peaks?.boost_psi || 18.3,
      leanestBoostAfr: 11.82, minHotOil: 38, maxClt: 196, maxIat: 124, maxTrans: 184, canFps: 50,
    };
    ctx.save();
    this.roundRect(ctx, w.x, w.y, w.w, w.h, 12);
    const bg = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.h);
    bg.addColorStop(0, "#0D1320");
    bg.addColorStop(1, "#070A12");
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = accent || "#38BDF8";
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Header strip
    ctx.fillStyle = accent || "#38BDF8";
    ctx.font = "900 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText((w.label || "BLACK BOX PEAK RECALL & CAN HEALTH").toUpperCase(), w.x + 12, w.y + 16);

    ctx.fillStyle = "#4ADE80";
    ctx.font = "800 10px 'Cascadia Code', monospace";
    ctx.textAlign = "right";
    ctx.fillText(`CAN ${bb.canFps || 50}Hz · 10Hz GPS OK`, w.x + w.w - 12, w.y + 16);

    ctx.strokeStyle = "rgba(148,163,184,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(w.x + 10, w.y + 28); ctx.lineTo(w.x + w.w - 10, w.y + 28); ctx.stroke();

    const leanBad = bb.leanestBoostAfr > 12.4;
    const oilBad = bb.minHotOil < 24;
    const cltBad = bb.maxClt > 215;
    const cells = [
      { k: "MAX RPM",          v: `${Math.round(bb.maxRpm)}`,                          c: "#F59E0B" },
      { k: "MAX BOOST",        v: `${bb.maxBoost.toFixed(1)} PSI`,                     c: "#38BDF8" },
      { k: "LEANEST @ BOOST",  v: bb.leanestBoostAfr ? bb.leanestBoostAfr.toFixed(2) : "--", c: leanBad ? "#EF4444" : "#4ADE80" },
      { k: "LOWEST HOT OIL",   v: `${Math.round(bb.minHotOil)} PSI`,                   c: oilBad ? "#EF4444" : "#4ADE80" },
      { k: "MAX COOLANT",      v: `${Math.round(bb.maxClt)} °F`,                       c: cltBad ? "#EF4444" : "#A78BFA" },
      { k: "MAX INTAKE IAT",   v: `${Math.round(bb.maxIat)} °F`,                       c: "#FB923C" },
      { k: "MAX TRANS TEMP",   v: `${Math.round(bb.maxTrans)} °F`,                     c: "#FACC15" },
      { k: "BEST 60-130 MPH",  v: sim.drag?.t60_130 ? `${sim.drag.t60_130.toFixed(2)}s` : "ARMED", c: "#22D3EE" },
    ];

    const cols = w.w >= 340 ? 4 : 2;
    const rows = Math.ceil(cells.length / cols);
    const padX = 10, padY = 34;
    const cw = (w.w - padX * 2 - (cols - 1) * 8) / cols;
    const ch = (w.h - padY - 10 - (rows - 1) * 8) / rows;

    cells.forEach((cell, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = w.x + padX + col * (cw + 8);
      const cy = w.y + padY + row * (ch + 8);
      this.roundRect(ctx, cx, cy, cw, ch, 7);
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fill();
      ctx.strokeStyle = cell.c + "55";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = "#94A3B8";
      ctx.font = "800 8.5px Inter, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(cell.k, cx + 8, cy + 7);

      ctx.fillStyle = cell.c;
      ctx.font = `900 ${Math.min(18, Math.max(12, ch * 0.36))}px 'Cascadia Code', monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText(cell.v, cx + 8, cy + ch - 7);
    });
    ctx.restore();
  }

  /* ==================== #10: DRAG-STRIP CHRISTMAS TREE & STAGING / TRANSBRAKE HUD ==================== */
  _drawDragTree(ctx, w, sim, accent, now) {
    const tr = sim.tree || { mode: "pro", stage: "STAGED", rt: 0.042 };
    const st = tr.stage || "STAGED";
    const v = sim.values || {};
    const tbOn = (v.transbrake || 0) > 0.5;
    const boost = v.boost_psi || 0;

    ctx.save();
    this.roundRect(ctx, w.x, w.y, w.w, w.h, 12);
    const bg = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.h);
    bg.addColorStop(0, "#12151E");
    bg.addColorStop(1, "#07090E");
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = tbOn ? "#F59E0B" : (st === "GREEN" ? "#22C55E" : "#334155");
    ctx.lineWidth = 2;
    ctx.stroke();

    // Left/Center Christmas Tree Pole Housing
    const wide = w.w >= 175;
    const poleCx = wide ? w.x + w.w * 0.27 : w.x + w.w * 0.5;
    const poleW = Math.min(68, wide ? w.w * 0.36 : w.w - 20);
    const topY = w.y + 26;
    const botY = w.y + w.h - 14;
    const poleH = Math.max(120, botY - topY);

    // Header
    ctx.fillStyle = "#F8FAFC";
    ctx.font = "900 9.5px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tr.mode === "pro" ? "PRO TREE (.400)" : "FULL TREE (.500)", w.x + w.w * 0.5, w.y + 13);

    // Metallic tree housing spine
    this.roundRect(ctx, poleCx - poleW / 2, topY, poleW, poleH, 8);
    ctx.fillStyle = "#090B10";
    ctx.fill();
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    const drawBulb = (bx, by, br, col, lit) => {
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      if (lit) {
        ctx.fillStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 14;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(255,255,255,0.65)";
        ctx.beginPath(); ctx.arc(bx - br * 0.28, by - br * 0.28, br * 0.28, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = "#1E222B";
        ctx.fill();
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    };

    const preOn = ["PRE", "STAGED", "A1", "A2", "A3", "GREEN"].includes(st);
    const stgOn = ["STAGED", "A1", "A2", "A3", "GREEN"].includes(st);
    const a1On = (tr.mode === "pro" ? st === "A3" : ["A1", "A2", "A3"].includes(st));
    const a2On = (tr.mode === "pro" ? st === "A3" : ["A2", "A3"].includes(st));
    const a3On = st === "A3";
    const grnOn = st === "GREEN";
    const redOn = st === "FOUL";

    const stepY = poleH / 7.2;
    const smR = Math.min(7, stepY * 0.28);
    const lgR = Math.min(13, stepY * 0.42);
    // Pre-stage & Stage twin white bulbs
    drawBulb(poleCx - 12, topY + stepY * 0.75, smR, "#FEF08A", preOn);
    drawBulb(poleCx + 12, topY + stepY * 0.75, smR, "#FEF08A", preOn);
    drawBulb(poleCx - 12, topY + stepY * 1.55, smR, "#FEF08A", stgOn);
    drawBulb(poleCx + 12, topY + stepY * 1.55, smR, "#FEF08A", stgOn);
    // 3 Amber countdown bulbs
    drawBulb(poleCx, topY + stepY * 2.65, lgR, "#F59E0B", a1On);
    drawBulb(poleCx, topY + stepY * 3.80, lgR, "#F59E0B", a2On);
    drawBulb(poleCx, topY + stepY * 4.95, lgR, "#F59E0B", a3On);
    // Green GO + Red FOUL
    drawBulb(poleCx - 14, topY + stepY * 6.25, lgR * 0.88, "#22C55E", grnOn);
    drawBulb(poleCx + 14, topY + stepY * 6.25, lgR * 0.88, "#EF4444", redOn);

    // Right Staging / Boost-on-Brake Telemetry Column (when widget is wide)
    if (wide) {
      const rx = w.x + w.w * 0.50;
      const rw = w.w * 0.45;
      const ry = topY;
      // Status badge
      this.roundRect(ctx, rx, ry, rw, 34, 7);
      ctx.fillStyle = grnOn ? "#052e16" : tbOn ? "#451a03" : "#0F172A";
      ctx.fill();
      ctx.strokeStyle = grnOn ? "#22C55E" : tbOn ? "#F59E0B" : "#475569";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = grnOn ? "#4ADE80" : tbOn ? "#FDE047" : "#CBD5E1";
      ctx.font = "900 10.5px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(grnOn ? "GO! WOT" : tbOn ? "ON BRAKE" : "STAGING", rx + rw / 2, ry + 17);

      // Reaction Time readout
      const rtY = ry + 42;
      this.roundRect(ctx, rx, rtY, rw, 48, 7);
      ctx.fillStyle = "#080C14";
      ctx.fill();
      ctx.strokeStyle = "#1E293B";
      ctx.stroke();
      ctx.fillStyle = "#94A3B8";
      ctx.font = "800 8px Inter, sans-serif";
      ctx.fillText("REACTION", rx + rw / 2, rtY + 13);
      ctx.fillStyle = "#38BDF8";
      ctx.font = "900 15px 'Cascadia Code', monospace";
      ctx.fillText(`${(tr.rt || 0.042).toFixed(3)}s`, rx + rw / 2, rtY + 33);

      // Boost-on-the-Brake vertical bar!
      const bY = rtY + 56;
      const bH = Math.max(52, botY - bY);
      this.roundRect(ctx, rx, bY, rw, bH, 7);
      ctx.fillStyle = "#080C14";
      ctx.fill();
      ctx.strokeStyle = "#1E293B";
      ctx.stroke();
      ctx.fillStyle = "#94A3B8";
      ctx.font = "800 8px Inter, sans-serif";
      ctx.fillText("LAUNCH BST", rx + rw / 2, bY + 12);
      const bPct = Math.max(0, Math.min(1, (boost + 5) / 25));
      const barY = bY + 24;
      const barH = Math.max(12, bH - 48);
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(rx + 10, barY, rw - 20, barH);
      const fH = barH * bPct;
      ctx.fillStyle = boost > 8 ? "#F59E0B" : "#38BDF8";
      ctx.fillRect(rx + 10, barY + barH - fH, rw - 20, fH);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "900 11.5px 'Cascadia Code', monospace";
      ctx.fillText(`${boost.toFixed(1)} PSI`, rx + rw / 2, bY + bH - 12);
    }
    ctx.restore();
  }

  _drawFooter(ctx, W, H, pageName, settings) {
    const fh = 34;
    const fy = H - fh;
    ctx.fillStyle = "rgba(8, 11, 18, 0.94)";
    ctx.fillRect(0, fy, W, fh);
    ctx.strokeStyle = settings.theme_border || "#1E293B";
    ctx.beginPath(); ctx.moveTo(0, fy); ctx.lineTo(W, fy); ctx.stroke();

    const drawBtn = (x, bw, txt, bg) => {
      this.roundRect(ctx, x, fy + 5, bw, 24, 5);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.fillStyle = "#E2E8F0";
      ctx.font = "800 10.5px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(txt, x + bw / 2, fy + 17);
    };

    const compact = W < 420;
    drawBtn(6, compact ? 42 : 62, compact ? "< PG" : "< PAGE", "#1E293B");
    drawBtn(compact ? 52 : 74, compact ? 42 : 62, compact ? "PG >" : "PAGE >", "#1E293B");
    drawBtn(W - (compact ? 98 : 146), compact ? 44 : 66, "LOG", "#7F1D1D");
    drawBtn(W - (compact ? 50 : 74), compact ? 44 : 68, "PEAK", "#1E293B");

    ctx.fillStyle = "#94A3B8";
    ctx.font = `700 ${compact ? 9.5 : 11}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const statusTxt = compact
      ? `${pageName} · SIM`
      : `${pageName}  |  HOLLEY CAN 1Mbps (SIM)  |  192.168.4.1`;
    ctx.fillText(statusTxt, W / 2, fy + 17);
  }
}

window.DashCanvasRenderer = DashCanvasRenderer;
