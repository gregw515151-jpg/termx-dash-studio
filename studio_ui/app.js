/**
 * TermX Dash Studio — Main Application Controller
 * Features:
 *  - 10 One-Click Color Themes, 10 Artwork Backgrounds (including custom uploaded photos!), 4 Bezel/Housing Styles
 *  - 12 Gauge/Widget Types (Classic Analog Dial, Curved Swept Tach, 180° Arch, Neon Arc, Digital, Fuel E-F Bar, etc.)
 *  - Full 8-handle mouse resizing + live WxH badge + keyboard nudging
 *  - Custom Boot Video / Image & Background Artwork Uploader + Fullscreen Boot Preview
 */
const state = {
  boards: [],
  boardsById: {},
  channels: [],
  channelsById: {},
  templates: [],
  themes: [],
  themesById: {},
  bgStyles: [],
  cardStyles: [],
  mediaLibrary: [],
  project: null,
  pageIdx: 0,
  selectedWidgetId: null,
  dragOp: null,
  bootPreview: null,
  sweepEndAt: 0,
  sweepStartAt: 0,
  nightMode: false,
  sim: new HolleyTerminatorSim(),
  audio: new V8SoundSynth(),
  renderer: null,
};

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add("hidden"), 3200);
}

async function init() {
  const meta = await (await fetch("/api/meta")).json();
  state.cloudMode = !!meta.cloud_mode;
  if ($("cloudModeBanner")) $("cloudModeBanner").classList.toggle("hidden", !state.cloudMode);
  state.boards = meta.boards;
  state.channels = meta.channels;
  state.templates = meta.templates;
  state.themes = meta.themes || [];
  state.bgStyles = meta.bg_styles || [];
  state.cardStyles = meta.card_styles || [];
  meta.boards.forEach((b) => (state.boardsById[b.id] = b));
  meta.channels.forEach((c) => (state.channelsById[c.id] = c));
  state.themes.forEach((t) => (state.themesById[t.id] = t));

  $("boardSelect").innerHTML = meta.boards
    .map((b) => `<option value="${b.id}">${b.short_name} (${b.width}×${b.height})</option>`)
    .join("");

  $("btnOpenTemplates").textContent = `🎨 Dash Designs (${meta.templates.length})`;
  renderTemplateGallery(meta.templates);

  const themeOpts = state.themes.map((t) => `<option value="${t.id}">Theme: ${t.name}</option>`).join("");
  $("quickThemeSelect").innerHTML = themeOpts;

  const bgOpts = state.bgStyles.map((b) => `<option value="${b.id}">BG: ${b.name}</option>`).join("");
  $("quickBgSelect").innerHTML = bgOpts;
  $("bgStyleSelect").innerHTML = state.bgStyles.map((b) => `<option value="${b.id}">${b.name}</option>`).join("");

  const cardOpts = state.cardStyles.map((c) => `<option value="${c.id}">Style: ${c.name}</option>`).join("");
  $("quickCardSelect").innerHTML = cardOpts;
  $("cardStyleSelect").innerHTML = state.cardStyles.map((c) => `<option value="${c.id}">${c.name}</option>`).join("");

  const chOptions = meta.channels
    .map((c) => `<option value="${c.id}">[${c.category}] ${c.name} (${c.unit || "Flag"})</option>`)
    .join("");
  $("wChannel").innerHTML = chOptions;
  $("wSecondary").innerHTML = `<option value="">-- None --</option>` + chOptions;

  // Load Pro-Touring Analog Wagon default template!
  const tpl = await (await fetch("/api/template/wagon_analog_800")).json();
  loadProject(tpl);

  state.renderer = new DashCanvasRenderer($("dashCanvas"), state.channelsById);

  bindEvents();
  await refreshMediaLibrary();
  refreshPortsAndToolchain();
  buildCanMapTable();
  requestAnimationFrame(animationLoop);
}

let _tplThumbGenerated = false;
let _tplListCache = [];

function renderTemplateGallery(list) {
  _tplListCache = list;
  _tplThumbGenerated = false;
  const grid = $("templateGalleryGrid");
  grid.innerHTML = list
    .map(
      (t) => `<div class="tpl-card" data-tpl="${t.id}">
        <div class="tpl-thumb-wrap">
          <img class="tpl-thumb" data-thumb-id="${t.id}" alt="${t.name} preview" />
          <div class="tpl-thumb-loading">Rendering preview…</div>
        </div>
        <div class="tpl-card-body">
          <div class="tpl-card-head">
            <div class="tpl-card-title">${t.name}</div>
            <span class="tpl-badge">${t.width}×${t.height} · ${t.page_count}p</span>
          </div>
          <div class="tpl-card-desc">${t.description}</div>
        </div>
      </div>`
    )
    .join("");

  grid.querySelectorAll("[data-tpl]").forEach((card) => {
    card.addEventListener("click", async () => {
      const tpl = await (await fetch(`/api/template/${card.dataset.tpl}`)).json();
      loadProject(tpl);
      $("templateModal").classList.add("hidden");
      showToast(`Loaded template: ${tpl.name}`);
    });
  });
}

function ensureTemplateThumbnails() {
  if (_tplThumbGenerated || !_tplListCache.length || !state.channelsById) return;
  _tplThumbGenerated = true;

  // Dedicated offscreen DashCanvasRenderer to snapshot a crisp live picture for EVERY Dash Design card!
  const offCanvas = document.createElement("canvas");
  const thumbRenderer = new DashCanvasRenderer(offCanvas, state.channelsById);
  const previewSim = {
    values: {
      rpm: 4600, vss: 78, boost_psi: 18.3, map_kpa: 225, afr1: 12.5, afr_target: 12.4,
      oil_psi: 72, fuel_psi: 68, iat: 142, clt: 192, trans_temp: 203, batt: 14.1,
      fuel_level: 68, fuel_range: 194, mpg: 16.4, trip_miles: 42.7, gear: 3,
      ethanol_pct: 80, tps: 54, inj_duty: 62, timing: 24, knock_ret: 0,
      turn_left: 1, turn_right: 0, high_beam: 1, ac_on: 1,
      g_lat: 0.42, g_lon: 0.58,
    },
    peaks: { rpm: 6400, vss: 112, boost_psi: 20.4, oil_psi: 78 },
    history: {
      boost_psi: [-8, -2, 4, 9, 14, 17, 18.3, 18.1, 16, 18.3],
      afr1: [14.7, 14.2, 13.4, 12.8, 12.5, 12.4, 12.5, 12.6, 12.5, 12.5],
    },
    activeAlerts: [],
    evaluateAlerts: () => null,
    drag: { zero60: 3.42, t60_130: 5.88, sixtyFt: 1.54, eighth: 6.48, eighthMph: 109.4, quarter: 10.12, quarterMph: 136.8 },
    blackbox: {
      maxRpm: 6820, maxBoost: 19.4, leanestBoostAfr: 11.84, minHotOil: 48.2,
      maxClt: 198, maxIat: 136, maxTrans: 184, canFps: 412,
    },
    tree: { mode: "pro", stage: "A3", rt: 0.038 },
  };

  const scaleCanvas = document.createElement("canvas");
  scaleCanvas.width = 400;
  scaleCanvas.height = 240;
  const sCtx = scaleCanvas.getContext("2d");

  const renderOne = (t) => {
    const img = document.querySelector(`.tpl-thumb[data-thumb-id="${t.id}"]`);
    if (!img || !t.preview) return;
    const W = t.width || 800;
    const H = t.height || 480;
    offCanvas.width = W;
    offCanvas.height = H;
    const fakeProj = {
      width: W,
      height: H,
      settings: t.preview.settings || {},
      shift_light: t.preview.shift_light || { enabled: true, start_rpm: 4800, mid_rpm: 5800, shift_rpm: 6600, redline_rpm: 7000, led_count: 14 },
      pages: [t.preview.page],
    };
    try {
      thumbRenderer.bgCacheKey = "";
      thumbRenderer.render(fakeProj, 0, previewSim, null, {
        showBounds: false,
        mediaLibrary: state.mediaLibrary || [],
        nightMode: false,
      });
      sCtx.clearRect(0, 0, 400, 240);
      sCtx.drawImage(offCanvas, 0, 0, W, H, 0, 0, 400, 240);
      img.src = scaleCanvas.toDataURL("image/jpeg", 0.86);
      img.classList.add("loaded");
      const wrap = img.closest(".tpl-thumb-wrap");
      const ld = wrap && wrap.querySelector(".tpl-thumb-loading");
      if (ld) ld.remove();
    } catch (e) {
      console.warn("Thumb render skipped for", t.id, e);
    }
  };

  let idx = 0;
  const batch = () => {
    const end = Math.min(_tplListCache.length, idx + 4);
    for (; idx < end; idx++) renderOne(_tplListCache[idx]);
    if (idx < _tplListCache.length) {
      requestAnimationFrame(batch);
    } else {
      // Re-render any photo-backed templates once background artwork finishes loading!
      setTimeout(() => {
        _tplListCache.forEach((t) => {
          const bgs = t.preview?.settings?.bg_style || "";
          if (bgs === "usa_bald_eagle_claw" || bgs === "vice_beach_day") renderOne(t);
        });
      }, 500);
    }
  };
  requestAnimationFrame(batch);
}

function loadProject(proj) {
  state.project = proj;
  state.pageIdx = 0;
  state.selectedWidgetId = proj.pages?.[0]?.widgets?.[0]?.id || null;
  $("projNameInput").value = proj.name || "Pro-Touring Wagon Dash";
  $("boardSelect").value = proj.board_id || "waveshare_s3_5";
  updateBoardBadges();
  renderPageList();
  syncInspector();
  syncAlertsAndShiftUI();
  syncThemesAndMediaUI();
}

function applyThemeById(themeId, recolorWidgets = false) {
  const th = state.themesById[themeId];
  if (!th || !state.project) return;
  const st = state.project.settings;
  st.theme_id = th.id;
  st.theme_bg = th.bg;
  st.theme_card = th.card;
  st.theme_border = th.border;
  st.theme_accent = th.accent;
  st.theme_secondary = th.secondary;
  st.theme_text = th.text;
  st.theme_muted = th.muted;
  st.theme_needle = th.needle;
  st.theme_bezel = th.bezel;
  st.bg_style = th.bg_style;
  st.card_style = th.card_style;

  if (recolorWidgets) {
    for (const p of state.project.pages || []) {
      for (const w of p.widgets || []) {
        if (w.channel === "rpm" || w.type === "shift_bar" || w.type === "swept_tach") w.color = th.accent;
        else if (w.channel === "boost_psi" || w.channel === "vss" || w.channel === "gear") w.color = th.secondary;
      }
    }
  }
  syncThemesAndMediaUI();
  syncInspector();
  showToast(`Applied theme: ${th.name}`);
}

function renderThemeSwatches() {
  const wrap = $("themeSwatches");
  const curId = state.project?.settings?.theme_id;
  wrap.innerHTML = state.themes
    .map(
      (t) => `<div class="theme-card ${t.id === curId ? "active" : ""}" data-theme="${t.id}">
        <div class="theme-swatch-bar">
          <span style="background:${t.bg}"></span>
          <span style="background:${t.card}"></span>
          <span style="background:${t.bezel}"></span>
          <span style="background:${t.accent}"></span>
          <span style="background:${t.secondary}"></span>
        </div>
        <div class="theme-card-name">${t.name}</div>
        <div class="theme-card-sub">${t.bg_style.replace("_", " ")} · ${t.card_style.replace("_", " ")}</div>
      </div>`
    )
    .join("");

  wrap.querySelectorAll("[data-theme]").forEach((card) => {
    card.addEventListener("click", () => applyThemeById(card.dataset.theme, false));
  });
}

function syncThemesAndMediaUI() {
  const st = state.project?.settings || {};
  $("quickThemeSelect").value = st.theme_id || "dakota_rtx";
  $("quickBgSelect").value = st.bg_style || "brushed_billet";
  $("bgStyleSelect").value = st.bg_style || "brushed_billet";
  $("quickCardSelect").value = st.card_style || "chrome_bezel";
  $("cardStyleSelect").value = st.card_style || "chrome_bezel";
  $("setBgDim").value = st.bg_dim ?? 45;
  $("bgDimVal").textContent = `${st.bg_dim ?? 45}%`;
  $("setDayBright").value = st.day_brightness ?? 95;
  $("setNightBright").value = st.night_brightness ?? 35;
  $("setNightTint").value = st.night_tint || "dim_only";
  $("setHeadlightGpio").value = st.headlight_gpio ?? 11;

  $("colAccent").value = st.theme_accent || "#EF4444";
  $("colNeedle").value = st.theme_needle || "#EF4444";
  $("colBezel").value = st.theme_bezel || "#94A3B8";
  $("colText").value = st.theme_text || "#F8FAFC";
  $("colCard").value = st.theme_card || "#111622";
  $("colBorder").value = st.theme_border || "#243044";
  $("colBg").value = st.theme_bg || "#07090D";
  $("colSecondary").value = st.theme_secondary || "#38BDF8";

  $("setBootDuration").value = st.boot_duration_sec ?? 4;
  const activeBoot = state.mediaLibrary.find((m) => m.id === st.boot_media_id);
  $("activeBootLabel").value = activeBoot
    ? `${activeBoot.name} (${activeBoot.kind.toUpperCase()}, ${activeBoot.frames}f)`
    : "Default Motorsport Splash";

  renderThemeSwatches();
}

function switchCanBoardPhoto(key) {
  document.querySelectorAll("[data-canphoto]").forEach((b) => {
    b.classList.toggle("active", b.dataset.canphoto === key);
  });
  if ($("canSvgWrap-ws5")) $("canSvgWrap-ws5").classList.toggle("hidden", key !== "ws5");
  if ($("canSvgWrap-ws7")) $("canSvgWrap-ws7").classList.toggle("hidden", key !== "ws7");
  if ($("canActiveBoardTitle")) {
    $("canActiveBoardTitle").textContent = key === "ws7"
      ? 'Waveshare 7" S3 (Plugs + Built-In Fuel Sensor AD)'
      : 'Waveshare 5" S3 (Green Screw Terminals + Built-In 12V Turn Signals)';
  }
}

function switchFuelBoardPhoto(key) {
  document.querySelectorAll("[data-fuelphoto]").forEach((b) => {
    b.classList.toggle("active", b.dataset.fuelphoto === key);
  });
  if ($("fuelSvgWrap-ws5")) $("fuelSvgWrap-ws5").classList.toggle("hidden", key !== "ws5");
  if ($("fuelSvgWrap-ws7")) $("fuelSvgWrap-ws7").classList.toggle("hidden", key !== "ws7");
}

function switchSigBoardPhoto(key) {
  document.querySelectorAll("[data-sigphoto]").forEach((b) => {
    b.classList.toggle("active", b.dataset.sigphoto === key);
  });
  if ($("sigSvgWrap-ws5")) $("sigSvgWrap-ws5").classList.toggle("hidden", key !== "ws5");
  if ($("sigSvgWrap-ws7")) $("sigSvgWrap-ws7").classList.toggle("hidden", key !== "ws7");
}

function switchLogBoardPhoto(key) {
  document.querySelectorAll("[data-logphoto]").forEach((b) => {
    b.classList.toggle("active", b.dataset.logphoto === key);
  });
  if ($("logSvgWrap-ws5")) $("logSvgWrap-ws5").classList.toggle("hidden", key !== "ws5");
  if ($("logSvgWrap-ws7")) $("logSvgWrap-ws7").classList.toggle("hidden", key !== "ws7");
}

function switchProBoardPhoto(key) {
  document.querySelectorAll("[data-prophoto]").forEach((b) => {
    b.classList.toggle("active", b.dataset.prophoto === key);
  });
  if ($("proSvgWrap-ws5")) $("proSvgWrap-ws5").classList.toggle("hidden", key !== "ws5");
  if ($("proSvgWrap-ws7")) $("proSvgWrap-ws7").classList.toggle("hidden", key !== "ws7");
}

function updateBoardBadges() {
  const board = state.boardsById[state.project.board_id] || state.boards[0];
  if (!board) return;
  state.project.width = board.width;
  state.project.height = board.height;
  $("resBadge").textContent = `${board.width} × ${board.height} · ${board.chip.toUpperCase()} · ${
    board.has_builtin_can ? "ONBOARD CAN" : "EXT CAN"
  }`;
  $("bezelBoardLabel").textContent = `${board.name} — ${board.price_usd}`;

  $("wiringBoardName").textContent = board.name;
  $("wiringBoardNotes").textContent = board.notes;
  $("wiringList").innerHTML = board.wiring.map((w) => `<li>${w}</li>`).join("");
  syncGuideDynamicInfo();
}

function syncGuideDynamicInfo() {
  const board = state.boardsById?.[state.project?.board_id];
  const st = state.project?.settings || {};
  if ($("guideActiveBoard") && board) $("guideActiveBoard").textContent = board.name;
  if ($("guideWifiSsid")) $("guideWifiSsid").textContent = st.wifi_ssid || "TermX-Wagon";
  if ($("guideWifiPass")) $("guideWifiPass").textContent = st.wifi_pass || "holley1234";
  if ($("guideHeadlightGpio")) $("guideHeadlightGpio").textContent = `GPIO ${st.headlight_gpio ?? 11}`;

  // Sync Tab 4 live pills & active board real PCB preview
  if (board) {
    if ($("canPillPins")) $("canPillPins").innerHTML = `🔌 CAN Pins: <b>TX GPIO ${board.can_tx_pin} / RX GPIO ${board.can_rx_pin}</b>`;
    if ($("canBoardTag")) {
      $("canBoardTag").textContent = board.has_builtin_can ? "ONBOARD CAN BUILT-IN" : "EXTERNAL SN65HVD230 CAN";
      $("canBoardTag").className = board.has_builtin_can ? "choose-badge badge-green" : "choose-badge badge-cyan";
    }
    if (board.id === "waveshare_s3_7") {
      switchCanBoardPhoto("ws7");
      switchFuelBoardPhoto("ws7");
      switchSigBoardPhoto("ws7");
      switchLogBoardPhoto("ws7");
      switchProBoardPhoto("ws7");
    } else {
      switchCanBoardPhoto("ws5");
      switchFuelBoardPhoto("ws5");
      switchSigBoardPhoto("ws5");
      switchLogBoardPhoto("ws5");
      switchProBoardPhoto("ws5");
    }
  }
  const src = st.fuel_source || "esp32_adc";
  if ($("canPillFuel")) {
    const label = src === "ads1115_i2c" ? "ADS1115 I2C A0" : src === "holley_can" ? "Holley CAN IO #1" : `Direct ESP32 GPIO ${st.fuel_adc_pin ?? 6}`;
    $("canPillFuel").innerHTML = `⛽ Fuel: <b>${label}</b>`;
  }
  if ($("canPillDim")) $("canPillDim").innerHTML = `🌙 Night-Dim: <b>GPIO ${st.headlight_gpio ?? 11}</b>`;
}

function renderPageList() {
  const list = $("pageList");
  list.innerHTML = "";
  (state.project.pages || []).forEach((p, idx) => {
    const div = document.createElement("div");
    div.className = "page-item" + (idx === state.pageIdx ? " active" : "");
    div.innerHTML = `
      <input type="text" value="${p.name}" data-idx="${idx}" />
      ${state.project.pages.length > 1 ? `<button class="btn-mini btn-danger-mini" data-del="${idx}">×</button>` : ""}
    `;
    div.addEventListener("click", (e) => {
      if (e.target.dataset.del !== undefined) {
        const di = Number(e.target.dataset.del);
        state.project.pages.splice(di, 1);
        state.pageIdx = Math.max(0, state.pageIdx - 1);
        state.selectedWidgetId = null;
        renderPageList();
        syncInspector();
        return;
      }
      state.pageIdx = idx;
      state.selectedWidgetId = state.project.pages[idx]?.widgets?.[0]?.id || null;
      renderPageList();
      syncInspector();
    });
    div.querySelector("input").addEventListener("input", (e) => (p.name = e.target.value));
    list.appendChild(div);
  });
}

function getSelectedWidget() {
  const page = state.project?.pages?.[state.pageIdx];
  if (!page) return null;
  return page.widgets.find((w) => w.id === state.selectedWidgetId) || null;
}

function syncInspector() {
  const w = getSelectedWidget();
  const empty = $("inspectorEmpty");
  const form = $("inspectorForm");
  const acts = $("inspectorActions");
  if (!w) {
    empty.classList.remove("hidden");
    form.classList.add("hidden");
    acts.classList.add("hidden");
    return;
  }
  empty.classList.add("hidden");
  form.classList.remove("hidden");
  acts.classList.remove("hidden");

  const meta = state.channelsById[w.channel] || { min: 0, max: 100 };
  $("wLabel").value = w.label || "";
  $("wType").value = w.type || "digital";
  $("wChannel").value = w.channel || "rpm";
  $("wSecondary").value = w.secondary_channel || "";
  $("wSecondaryWrap").classList.toggle("hidden", w.type !== "dual_compare");
  const showMediaPicker = w.type === "media_video" || (w.type === "logo_badge" && w.badge_preset === "custom_upload");
  $("wMediaWrap").classList.toggle("hidden", !showMediaPicker);
  $("wBadgeWrap").classList.toggle("hidden", w.type !== "logo_badge");
  if ($("wNeonSignWrap")) $("wNeonSignWrap").classList.toggle("hidden", w.type !== "neon_sign");
  $("wTouchBtnWrap").classList.toggle("hidden", w.type !== "touch_btn");
  $("wChannelWrap").classList.toggle("hidden", ["media_video", "logo_badge", "neon_sign", "touch_btn", "g_meter", "black_box", "drag_tree"].includes(w.type));
  if (showMediaPicker) $("wMediaSelect").value = w.media_id || "";
  if (w.type === "logo_badge") $("wBadgePreset").value = w.badge_preset || "wagon_crest";
  if (w.type === "neon_sign") {
    if ($("wFontStyle")) $("wFontStyle").value = w.font_style || "gta_script";
    if ($("wBoxStyle")) $("wBoxStyle").value = w.box_style || "neon_plaque";
  }
  if (w.type === "touch_btn") {
    if ($("wBtnStyle")) $("wBtnStyle").value = w.btn_style || "tactile_pad";
    $("wBtnAction").value = w.btn_action || "relay";
    $("wBtnGpio").value = w.btn_gpio ?? 104;
    if ($("btnTestTouchToggle")) {
      $("btnTestTouchToggle").textContent = w.btn_active ? "🟢 Currently ON — Tap to Turn OFF" : "⚪ Currently OFF — Tap to Test ON";
    }
  }
  $("wX").value = Math.round(w.x);
  $("wY").value = Math.round(w.y);
  $("wW").value = Math.round(w.w);
  $("wH").value = Math.round(w.h);
  $("wMin").value = w.min ?? meta.min;
  $("wMax").value = w.max ?? meta.max;
  const st = state.project.settings || {};
  $("wRedline").value = w.redline ?? state.project.shift_light?.shift_rpm ?? 6500;
  $("wColor").value = w.color || meta.default_color || "#38BDF8";
  $("wNeedleColor").value = w.needle_color || st.theme_needle || "#EF4444";
  $("wBgColor").value = w.bg_color || st.theme_card || "#141820";
  $("wBezelColor").value = w.bezel_color || st.theme_bezel || "#94A3B8";
  $("wTextColor").value = w.text_color || st.theme_text || "#F8FAFC";
  $("wTickColor").value = w.tick_color || st.theme_text || "#F8FAFC";
  $("wRedlineColor").value = w.redline_color || "#EF4444";
  $("wShowPeak").checked = !!w.show_peak;
  $("wPopupOnlyWrap").classList.toggle("hidden", w.type !== "status_pill");
  $("wPopupOnly").checked = !!w.popup_only;
}

function addWidgetOfType(type, preset = null) {
  const page = state.project.pages[state.pageIdx];
  const W = state.project.width;
  const H = state.project.height;
  const defaults = {
    rd_glass_dial:        { w: 280, h: 280, channel: "vss",        label: "MPH",            color: "#38BDF8", needle_color: "#EF4444", min: 0, max: 160, redline: 140 },
    rd_center_shroud:     { w: 340, h: 340, channel: "rpm",        label: "RPM x1000",      color: "#DC2626", needle_color: "#FFFFFF", min: 0, max: 8000, redline: 6500 },
    rd_gold_halo:         { w: 350, h: 350, channel: "rpm",        label: "RPM",            color: "#F59E0B", min: 0, max: 8000, redline: 6500 },
    rd_center_hud:        { w: 176, h: 280, channel: "vss",        label: "CLASSIC",        color: "#38BDF8" },
    rd_clean_stack:       { w: 148, h: 76,  channel: "boost_psi",  label: "BOOST PSI",      color: "#38BDF8" },
    combo_lfa_ring:       { w: 320, h: 320, channel: "rpm",        label: "LFA ALL-IN-ONE", color: "#FACC15", min: 0, max: 8500, redline: 7000 },
    combo_bugatti_chrono: { w: 316, h: 316, channel: "rpm",        label: "RPM CHRONO",     color: "#38BDF8", min: 0, max: 8000, redline: 6500 },
    combo_porsche_pod:    { w: 256, h: 256, channel: "rpm",        label: "GT3 TACH",       color: "#FACC15", bg_color: "#EAB308", tick_color: "#09090B", needle_color: "#DC2626", min: 0, max: 8500, redline: 7000 },
    combo_lambo_core:     { w: 400, h: 282, channel: "rpm",        label: "CORSA MODE",     color: "#38BDF8", min: 0, max: 8500, redline: 7000 },
    anim_pistons:     { w: 236, h: 236, channel: "rpm",        label: "V8 RPM",      color: "#EF4444", min: 0, max: 8000, redline: 6500 },
    anim_blower:      { w: 240, h: 136, channel: "boost_psi",  label: "BLOWER PSI",  color: "#38BDF8", min: -15, max: 28, redline: 22 },
    anim_liquid_tank: { w: 132, h: 120, channel: "fuel_level", label: "FUEL TANK",   color: "#22C55E", min: 0, max: 100 },
    logo_badge:       { w: 210, h: 52,  channel: "rpm",        label: "WAGON",       color: "#EF4444", badge_preset: "wagon_crest" },
    neon_sign:        { w: 168, h: 86,  channel: "rpm",        label: "Flat|Out!",   color: "#F472B6", bezel_color: "#C026D3", bg_color: "#120820", font_style: "gta_script", box_style: "neon_plaque" },
    black_box:        { w: 460, h: 252, channel: "rpm",        label: "HOLLEY BLACK BOX · PEAK RECALL", color: "#38BDF8", bg_color: "#09111E", bezel_color: "#1E3A5F" },
    drag_tree:        { w: 196, h: 360, channel: "rpm",        label: "PRO TREE .400", color: "#F59E0B", bg_color: "#0A0F18", bezel_color: "#334155" },
    touch_btn:        { w: 136, h: 64,  channel: "rpm",        label: "EXH CUTOUT",  color: "#EF4444", btn_style: "tactile_pad", btn_action: "relay", btn_gpio: 38, btn_active: false },
    gauge_3d_chrono:  { w: 236, h: 236, channel: "rpm",        label: "RPM x1000",   color: "#EF4444", min: 0, max: 8000, redline: 6500 },
    gauge_3d_turbine: { w: 216, h: 216, channel: "boost_psi",  label: "TURBO PSI",   color: "#38BDF8", min: -15, max: 28, redline: 22 },
    gauge_3d_bar:     { w: Math.min(280, W - 32), h: 68, channel: "fuel_level", label: "FUEL TANK", color: "#22C55E", min: 0, max: 100, redline: 105 },
    gauge_3d_pod:     { w: 154, h: 108, channel: "oil_psi",    label: "OIL PSI",     color: "#F59E0B" },
    mustang_65:       { w: 212, h: 212, channel: "rpm",        label: "TACH",        color: "#F97316", min: 0, max: 8000, redline: 6500 },
    mustang_fox:      { w: 216, h: 216, channel: "rpm",        label: "RPM x1000",   color: "#FF4500", min: 0, max: 7000, redline: 5800 },
    mustang_cobra:    { w: 224, h: 224, channel: "rpm",        label: "RPM",         color: "#2DD4BF", min: 0, max: 8000, redline: 6500 },
    mustang_s550:     { w: 230, h: 230, channel: "vss",        label: "GROUND SPEED",color: "#38BDF8", min: 0, max: 180, redline: 160 },
    knight_kitt:      { w: 340, h: 164, channel: "rpm",        label: "ENGINE RPM",  color: "#00FF9D", min: 0, max: 7500 },
    retro_nixie:      { w: 210, h: 112, channel: "rpm",        label: "ENGINE RPM",  color: "#FF6B1A" },
    retro_drum:       { w: Math.min(540, W - 32), h: 108, channel: "vss", label: "REVOLVING MPH", color: "#FBBF24", min: 0, max: 160 },
    retro_aircraft:   { w: 210, h: 210, channel: "rpm",        label: "PROP RPM",    color: "#D9F99D", min: 0, max: 8000, redline: 6500 },
    retro_vfd_80s:    { w: 260, h: 86,  channel: "boost_psi",  label: "TURBO BOOST", color: "#22D3EE", min: -15, max: 28 },
    retro_gto:        { w: 224, h: 224, channel: "rpm",        label: "RPM x1000",   color: "#EA580C", min: 0, max: 7500, redline: 6000 },
    g_meter:          { w: 196, h: 196, channel: "vss",        label: "G-FORCE",     color: "#38BDF8" },
    vintage_ivory:    { w: 224, h: 224, channel: "rpm",        label: "TACH x1000",  color: "#B91C1C", min: 0, max: 7000, redline: 6000 },
    muscle_69:       { w: 224, h: 224, channel: "rpm",        label: "TACH",        color: "#5EEAD4", min: 0, max: 7500, redline: 6200 },
    autometer_white: { w: 210, h: 210, channel: "boost_psi",  label: "BOOST",       color: "#FF3B00", min: -15, max: 25, redline: 20 },
    ribbon_sweep:    { w: Math.min(540, W - 32), h: 108, channel: "vss", label: "SPEEDOMETER", color: "#FBBF24", min: 0, max: 140 },
    vintage_pod:     { w: 132, h: 120, channel: "fuel_level", label: "FUEL",        color: "#FBBF24", min: 0, max: 100 },
    gnx_square:      { w: 148, h: 118, channel: "oil_psi",    label: "OIL PSI",     color: "#FDBA74", min: 0, max: 90 },
    analog_dial:     { w: 220, h: 220, channel: "rpm",        label: "RPM x1000",   color: "#F59E0B", min: 0, max: 8000, redline: 6500 },
    swept_tach:   { w: Math.min(540, W - 32), h: 136, channel: "rpm", label: "ENGINE RPM", color: "#EF4444", min: 0, max: 7500, redline: 6500 },
    semi_gauge:   { w: 216, h: 132, channel: "boost_psi",  label: "BOOST PSI", color: "#38BDF8", min: -15, max: 25, redline: 20 },
    arc_gauge:    { w: 200, h: 200, channel: "boost_psi",  label: "BOOST",     color: "#38BDF8", min: -15, max: 25 },
    digital:      { w: Math.min(150, W * 0.4), h: 84, channel: "oil_psi", label: "OIL PSI", color: "#F59E0B" },
    bar_gauge:    { w: Math.min(260, W - 32), h: 64, channel: "fuel_level", label: "FUEL LEVEL", color: "#22C55E", min: 0, max: 100, redline: 105 },
    dual_compare: { w: 200, h: 96, channel: "afr1", secondary_channel: "afr_target", label: "AFR vs TGT", color: "#22C55E" },
    chart:        { w: Math.min(340, W - 32), h: 156, channel: "boost_psi", label: "BOOST TRACE", color: "#38BDF8" },
    status_pill:  { w: 84, h: 32, channel: "turn_left", label: "LEFT", color: "#22C55E", popup_only: true },
    shift_bar:    { w: W - 32, h: 32, channel: "rpm", label: "SHIFT LIGHTS", color: "#EF4444" },
    drag_timer:   { w: Math.min(340, W - 32), h: 220, channel: "vss", label: "0-60 / DRAG SLIP", color: "#F59E0B" },
    media_video:  {
      w: Math.min(420, W - 32), h: Math.min(280, H - 64), channel: "rpm", label: "VIDEO / ARTWORK", color: "#EF4444",
      media_id: state.project.settings?.boot_media_id || state.mediaLibrary[0]?.id || "",
    },
  }[type];

  const touchPresets = {
    holley_log:    { w: 152, h: 62, label: "HOLLEY LOG",  color: "#EF4444", btn_style: "race_push",     btn_action: "holley_log", btn_gpio: 104, btn_active: false },
    billet_toggle: { w: 112, h: 92, label: "EXH CUTOUT",  color: "#22C55E", btn_style: "billet_toggle", btn_action: "relay",      btn_gpio: 105, btn_active: false },
    missile_guard: { w: 108, h: 96, label: "NITROUS",     color: "#EF4444", btn_style: "missile_guard", btn_action: "relay",      btn_gpio: 106, btn_active: false },
    rocker:        { w: 142, h: 64, label: "RAD FAN",     color: "#38BDF8", btn_style: "rocker",        btn_action: "relay",      btn_gpio: 107, btn_active: false },
    race_push:     { w: 146, h: 62, label: "LINE LOCK",   color: "#F59E0B", btn_style: "race_push",     btn_action: "relay",      btn_gpio: 38,  btn_active: false },
    tactile_pad:   { w: 136, h: 62, label: "TRANS BRK",   color: "#A855F7", btn_style: "tactile_pad",   btn_action: "relay",      btn_gpio: 39,  btn_active: false },
  };
  const signPresets = {
    gta_script:     { w: 156, h: 86, label: "Flat|Out!",   color: "#F472B6", bezel_color: "#C026D3", bg_color: "#120820", font_style: "gta_script",     box_style: "neon_plaque" },
    muscle_stencil: { w: 184, h: 74, label: "WAGON|TURBO", color: "#EF4444", bezel_color: "#EF4444", bg_color: "#0A0C12", font_style: "muscle_stencil", box_style: "chrome_badge" },
    graffiti:       { w: 176, h: 84, label: "STREET|V8",   color: "#22D3EE", bezel_color: "#EC4899", bg_color: "#10081C", font_style: "graffiti",       box_style: "neon_plaque" },
    chrome_italic:  { w: 196, h: 64, label: "89 CAMARO",   color: "#38BDF8", bezel_color: "#CBD5E1", bg_color: "#0F172A", font_style: "chrome_italic",  box_style: "chrome_badge" },
    retro_80s:      { w: 176, h: 78, label: "TURBO|BOOST", color: "#EC4899", bezel_color: "#22D3EE", bg_color: "#0B061A", font_style: "retro_80s",      box_style: "neon_plaque" },
    no_box:         { w: 190, h: 58, label: "MY RIDE",     color: "#FACC15", bezel_color: "#FACC15", bg_color: "#0A0C12", font_style: "miami_deco",     box_style: "no_box" },
  };
  const cfg = (type === "touch_btn" && preset && touchPresets[preset])
    ? { ...defaults, ...touchPresets[preset] }
    : (type === "neon_sign" && preset && signPresets[preset])
    ? { ...defaults, ...signPresets[preset] }
    : defaults;
  const off = (page.widgets.length % 5) * 18;

  const nw = {
    id: "w_" + Math.random().toString(36).slice(2, 8),
    type,
    x: Math.min(W - cfg.w - 8, 24 + off),
    y: Math.max(16, Math.min(H - cfg.h - 44, 48 + off)),
    ...cfg,
  };
  page.widgets.push(nw);
  state.selectedWidgetId = nw.id;
  syncInspector();
  if (type === "neon_sign") {
    showToast(`Added "${cfg.label.replace("|", " ")}" — edit your text & pick from 8 writing styles on the right!`);
  } else {
    showToast(`Added ${cfg.label} — drag to move/resize or customize on the right!`);
  }
}

function autoScaleToBoard(oldW, oldH, newW, newH) {
  const sx = newW / oldW;
  const sy = (newH - 36) / (oldH - 36);
  for (const p of state.project.pages) {
    for (const w of p.widgets) {
      w.x = Math.max(4, Math.round(w.x * sx));
      w.y = Math.max(4, Math.round(w.y * sy));
      w.w = Math.max(48, Math.round(w.w * sx));
      w.h = Math.max(24, Math.round(w.h * sy));
    }
  }
}

/* ==================== MEDIA & CUSTOM BOOT / BACKGROUND UPLOADER ==================== */
async function refreshMediaLibrary() {
  const res = await (await fetch("/api/media/list")).json();
  state.mediaLibrary = res.items || [];
  renderMediaGallery();

  const sel = $("wMediaSelect");
  sel.innerHTML =
    `<option value="">-- Auto (Active Boot Media) --</option>` +
    state.mediaLibrary.map((m) => `<option value="${m.id}">[${m.kind.toUpperCase()}] ${m.name}</option>`).join("");
  syncThemesAndMediaUI();
}

function renderMediaGallery() {
  const grid = $("mediaGrid");
  if (!state.mediaLibrary.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">No videos or artwork uploaded yet. Drop a car photo, logo PNG, GIF, or MP4 above!</div>`;
    return;
  }
  const activeBootId = state.project?.settings?.boot_media_id;
  const activeBgId = state.project?.settings?.bg_media_id;

  grid.innerHTML = state.mediaLibrary
    .map((m) => {
      const isBoot = m.id === activeBootId;
      const isBg = m.id === activeBgId && state.project?.settings?.bg_style === "custom_image";
      return `<div class="media-card ${isBoot || isBg ? "is-boot" : ""}">
        <img class="media-thumb" src="${m.thumb_url}" alt="${m.name}" />
        <div class="media-body">
          <div class="media-name" title="${m.name}">${m.name}</div>
          <div class="media-meta">${m.kind.toUpperCase()} · ${m.frames}f · SD ${m.mjpeg_kb} KB</div>
          <div class="media-btns">
            <button class="btn-mini" data-setboot="${m.id}">${isBoot ? "★ Boot" : "Set Boot"}</button>
            <button class="btn-mini" data-setbg="${m.id}">${isBg ? "★ Dash BG" : "Use as BG"}</button>
            <button class="btn-mini btn-danger-mini" data-delmedia="${m.id}">Del</button>
          </div>
        </div>
      </div>`;
    })
    .join("");

  grid.querySelectorAll("[data-setboot]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.project.settings.boot_media_id = btn.dataset.setboot;
      renderMediaGallery();
      syncThemesAndMediaUI();
      showToast("Custom Boot Video/Logo set! Click '▶ Boot Preview' to watch.");
    });
  });

  grid.querySelectorAll("[data-setbg]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.project.settings.bg_media_id = btn.dataset.setbg;
      state.project.settings.bg_style = "custom_image";
      renderMediaGallery();
      syncThemesAndMediaUI();
      showToast("Set as custom Dash Background Artwork!");
    });
  });

  grid.querySelectorAll("[data-delmedia]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await fetch(`/api/media/${btn.dataset.delmedia}`, { method: "DELETE" });
      if (state.project.settings.boot_media_id === btn.dataset.delmedia) state.project.settings.boot_media_id = null;
      if (state.project.settings.bg_media_id === btn.dataset.delmedia) state.project.settings.bg_media_id = null;
      await refreshMediaLibrary();
      showToast("Deleted media item");
    });
  });
}

async function uploadMediaFile(file) {
  if (!file) return;
  const statusEl = $("uploadStatus");
  statusEl.classList.remove("hidden");
  statusEl.textContent = `Uploading & converting "${file.name}" for ESP32 (${state.project.width}×${state.project.height})...`;
  try {
    const qs = new URLSearchParams({
      filename: file.name,
      w: String(state.project.width || 800),
      h: String(state.project.height || 480),
    });
    const resp = await fetch(`/api/media/upload?${qs.toString()}`, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: file,
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.detail || "Upload failed");
    state.project.settings.boot_media_id = data.item.id;
    await refreshMediaLibrary();
    statusEl.innerHTML = `<b>Ready!</b> ${data.item.name} → ${data.item.frames} frames (${data.item.mjpeg_kb} KB ESP32 SD <code>.mjpeg</code>). Click <b>Set Boot</b> or <b>Use as BG</b> below!`;
    showToast(`Uploaded "${file.name}"!`);
  } catch (err) {
    statusEl.textContent = `Upload error: ${err.message}`;
  }
}

function triggerKeyOnSweep() {
  document.querySelector('[data-tab="designer"]').click();
  const now = performance.now();
  state.sweepStartAt = now;
  state.sweepEndAt = now + 1450;
  showToast("Key-On Needle Sweep & Lamp Test!");
}

function stopBootPreview(chainSweep = false) {
  state.bootPreview = null;
  const ov = $("bootOverlay");
  if (ov) ov.classList.add("hidden");
  const vid = $("bootVid");
  if (vid) { vid.pause(); vid.classList.add("hidden"); }
  const img = $("bootImg");
  if (img) img.classList.add("hidden");
  if (chainSweep) triggerKeyOnSweep();
}

function triggerBootPreview() {
  document.querySelector('[data-tab="designer"]').click();
  const dur = Math.max(1.5, Number(state.project.settings?.boot_duration_sec || 4.6)) * 1000;
  const media = state.mediaLibrary.find((m) => m.id === state.project.settings?.boot_media_id) || null;
  const now = performance.now();
  state.bootPreview = { startAt: now, endAt: now + dur, media };

  // Play animated GIF or MP4 natively inside the overlay so GIFs animate at full speed!
  if (media) {
    const ov = $("bootOverlay");
    const img = $("bootImg");
    const vid = $("bootVid");
    ov.classList.remove("hidden");
    if (media.kind === "video") {
      img.classList.add("hidden");
      vid.classList.remove("hidden");
      vid.src = media.url;
      vid.currentTime = 0;
      vid.play().catch(() => {});
    } else {
      vid.classList.add("hidden");
      img.classList.remove("hidden");
      // Cache-bust query string restarts animated GIF cleanly at frame 0!
      img.src = `${media.url}?play=${Date.now()}`;
    }
  }
  showToast(media ? `Playing Custom Boot: ${media.name}` : "Playing Default Boot Sequence...");
}

/* ==================== ALERTS & SHIFT LIGHTS ==================== */
function syncAlertsAndShiftUI() {
  const sh = state.project.shift_light;
  $("shStart").value = sh.start_rpm;
  $("shMid").value = sh.mid_rpm;
  $("shShift").value = sh.shift_rpm;
  $("shRedline").value = sh.redline_rpm;
  $("shLeds").value = sh.led_count;
  $("shEnabled").checked = sh.enabled;

  const st = state.project.settings;
  $("setTankGal").value = st.fuel_tank_gallons ?? 18;
  if ($("setFuelSource")) $("setFuelSource").value = st.fuel_source || "esp32_adc";
  if ($("setFuelSender")) $("setFuelSender").value = st.fuel_sender_type || "GM 0-90 Ohm (Classic)";
  if ($("setFuelAdcPin")) $("setFuelAdcPin").value = st.fuel_adc_pin ?? 6;
  if ($("setFuelPullup")) $("setFuelPullup").value = st.fuel_pullup_ohms ?? 100;
  if ($("setFuelEmptyOhm")) $("setFuelEmptyOhm").value = st.fuel_empty_ohms ?? 0;
  if ($("setFuelFullOhm")) $("setFuelFullOhm").value = st.fuel_full_ohms ?? 90;
  if ($("setFuelSmooth")) $("setFuelSmooth").value = st.fuel_smooth_sec ?? 5;
  updateFuelVoltPreview();
  $("setWifiSsid").value = st.wifi_ssid;
  $("setWifiPass").value = st.wifi_pass;
  $("setLogHz").value = st.sd_log_hz;
  $("setBright").value = st.brightness;
  $("setDemoFallback").checked = st.demo_fallback;
  $("setAutoLog").checked = st.auto_log_on_launch;
  if ($("setExtShiftEn")) $("setExtShiftEn").checked = !!st.ext_shift_enabled;
  if ($("setExtShiftPin")) $("setExtShiftPin").value = st.ext_shift_pin ?? 19;
  if ($("setExtShiftLeds")) $("setExtShiftLeds").value = st.ext_shift_leds ?? 16;
  if ($("setExtShiftBright")) $("setExtShiftBright").value = st.ext_shift_bright ?? 75;
  if ($("setGpsEn")) $("setGpsEn").checked = !!st.gps_enabled;
  if ($("setGpsRx")) $("setGpsRx").value = st.gps_rx_pin ?? 44;
  if ($("setGpsTx")) $("setGpsTx").value = st.gps_tx_pin ?? 43;
  if ($("setGpsUseMph")) $("setGpsUseMph").checked = st.gps_use_for_mph !== false;
  if ($("setSwBtnEn")) $("setSwBtnEn").checked = !!st.sw_btn_enabled;
  if ($("setSwBtnPage")) $("setSwBtnPage").value = st.sw_btn_page_pin ?? 105;
  if ($("setSwBtnLog")) $("setSwBtnLog").value = st.sw_btn_log_pin ?? 106;

  renderAlertsTable();
}

function updateFuelVoltPreview() {
  const st = state.project?.settings || {};
  const src = st.fuel_source || "esp32_adc";
  const directFields = $("directFuelFields");
  const pinWrap = $("fuelPinWrap");
  const preview = $("fuelVoltPreview");
  if (directFields) directFields.classList.toggle("hidden", src === "holley_can");
  if (pinWrap) pinWrap.classList.toggle("hidden", src !== "esp32_adc");
  if (!preview) return;
  if (src === "holley_can") {
    preview.innerHTML = `<b>Holley CAN Input #1 Mode:</b> Wire tank sender + 100Ω pull-up to Holley +5V Ref into Holley Input #1 (<code>0x1E501000</code>).`;
    return;
  }
  const rPull = Math.max(10, Number(st.fuel_pullup_ohms ?? 100));
  const rEmp = Math.max(0, Number(st.fuel_empty_ohms ?? 0));
  const rFul = Math.max(0, Number(st.fuel_full_ohms ?? 90));
  const rMid = (rEmp + rFul) / 2;
  const vAt = (r) => ((3.3 * r) / (rPull + r)).toFixed(2);
  const srcName = src === "ads1115_i2c" ? "ADS1115 I2C A0" : `ESP32 GPIO ${st.fuel_adc_pin ?? 6}`;
  preview.innerHTML = `<b>Multimeter Check (${srcName} · 3.3V + ${rPull}Ω):</b> Empty (${rEmp}Ω) = <b>${vAt(rEmp)}V</b> · Half = <b>${vAt(rMid)}V</b> · Full (${rFul}Ω) = <b>${vAt(rFul)}V</b> (See Tab 6 → Section 5 for full wiring diagram!)`;
}

function renderAlertsTable() {
  const wrap = $("alertsTableWrap");
  const chOpts = (sel) =>
    state.channels.map((c) => `<option value="${c.id}" ${c.id === sel ? "selected" : ""}>${c.short}</option>`).join("");
  const gateOpts = (sel) => `<option value="">Always Active</option>` + chOpts(sel);

  let html = `<table class="data-table"><thead><tr>
    <th>On</th><th>Alarm Name</th><th>Channel</th><th>Rule</th><th>Threshold</th>
    <th>Gate Condition</th><th>Severity</th><th>Flash</th><th></th>
  </tr></thead><tbody>`;

  state.project.alerts.forEach((a, idx) => {
    html += `<tr>
      <td><input type="checkbox" ${a.enabled ? "checked" : ""} data-ai="${idx}" data-ak="enabled"/></td>
      <td><input class="input-dark" style="width:205px" value="${a.name}" data-ai="${idx}" data-ak="name"/></td>
      <td><select class="select-dark" data-ai="${idx}" data-ak="channel">${chOpts(a.channel)}</select></td>
      <td><select class="select-dark" data-ai="${idx}" data-ak="op">
        <option value="<" ${a.op === "<" ? "selected" : ""}>&lt;</option>
        <option value=">" ${a.op === ">" ? "selected" : ""}>&gt;</option>
      </select></td>
      <td><input type="number" step="0.1" class="input-dark" style="width:74px" value="${a.threshold}" data-ai="${idx}" data-ak="threshold"/></td>
      <td>
        <select class="select-dark" data-ai="${idx}" data-ak="gate_channel">${gateOpts(a.gate_channel || "")}</select>
        &gt; <input type="number" step="1" class="input-dark" style="width:66px" value="${a.gate_value || 0}" data-ai="${idx}" data-ak="gate_value"/>
      </td>
      <td><select class="select-dark" data-ai="${idx}" data-ak="severity">
        <option value="critical" ${a.severity === "critical" ? "selected" : ""}>CRITICAL</option>
        <option value="warning" ${a.severity === "warning" ? "selected" : ""}>WARNING</option>
      </select></td>
      <td><input type="checkbox" ${a.flash_screen ? "checked" : ""} data-ai="${idx}" data-ak="flash_screen"/></td>
      <td><button class="btn-mini btn-danger-mini" data-adel="${idx}">×</button></td>
    </tr>`;
  });
  html += `</tbody></table>`;
  wrap.innerHTML = html;

  wrap.querySelectorAll("[data-ai]").forEach((el) => {
    el.addEventListener("change", () => {
      const a = state.project.alerts[Number(el.dataset.ai)];
      const k = el.dataset.ak;
      if (el.type === "checkbox") a[k] = el.checked;
      else if (el.type === "number") a[k] = Number(el.value);
      else a[k] = el.value || null;
      if (k === "gate_channel" && a[k]) a.gate_op = ">";
    });
  });
  wrap.querySelectorAll("[data-adel]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.project.alerts.splice(Number(btn.dataset.adel), 1);
      renderAlertsTable();
    });
  });
}

/* ==================== CAN MAP TABLE ==================== */
let activeCanCategory = "ALL";
function buildCanMapTable() {
  const tbody = $("canMapBody");
  const q = ($("canSearchInput")?.value || "").trim().toLowerCase();
  const filtered = state.channels.filter((c) => {
    const cat = (c.category || "").toLowerCase();
    if (activeCanCategory !== "ALL") {
      if (activeCanCategory === "Engine" && !cat.includes("engine") && !cat.includes("air") && !cat.includes("ign")) return false;
      if (activeCanCategory === "Fuel / AFR" && !cat.includes("fuel") && !cat.includes("afr") && !cat.includes("boost")) return false;
      if (activeCanCategory === "Trans / Speed" && !cat.includes("trans") && !cat.includes("speed") && !cat.includes("chassis")) return false;
      if (activeCanCategory === "Street Wagon" && !cat.includes("street") && !cat.includes("wagon")) return false;
      if (activeCanCategory === "Flags" && !c.is_flag && !cat.includes("flag") && !cat.includes("status") && !cat.includes("drag")) return false;
    }
    if (q) {
      const hex = `0x${c.can_id.toString(16).toUpperCase().padStart(8, "0")}`.toLowerCase();
      if (!c.name.toLowerCase().includes(q) && !c.id.toLowerCase().includes(q) && !cat.includes(q) && !hex.includes(q)) return false;
    }
    return true;
  });
  tbody.innerHTML = filtered
    .map(
      (c) => `<tr>
      <td><b>${c.name}</b> ${c.derived ? '<span class="btn-mini">DERIVED</span>' : ""}</td>
      <td>${c.category}</td>
      <td class="mono">0x${c.can_id.toString(16).toUpperCase().padStart(8, "0")}</td>
      <td class="mono" id="canval_${c.id}">--</td>
      <td class="mono" id="canhex_${c.id}">--</td>
      <td>${c.unit || "Flag (0/1)"}</td>
    </tr>`
    )
    .join("");
}

let lastCanTableUpdate = 0;
function updateCanMapLive(now) {
  if (!$("tab-canmap").classList.contains("active")) return;
  if (now - lastCanTableUpdate < 140) return;
  lastCanTableUpdate = now;
  for (const c of state.channels) {
    const val = state.sim.values[c.id] ?? 0;
    const vEl = document.getElementById(`canval_${c.id}`);
    const hEl = document.getElementById(`canhex_${c.id}`);
    if (vEl) vEl.textContent = val.toFixed(c.decimals);
    if (hEl) hEl.textContent = HolleyTerminatorSim.floatToBigEndianHex(val);
  }
}

/* ==================== BUILD & FLASH ==================== */
async function refreshPortsAndToolchain() {
  const data = await (await fetch("/api/ports")).json();
  const tc = data.toolchain;
  $("toolchainStatus").innerHTML = `
    <div><b>PlatformIO CLI:</b> ${
      tc.pio_installed
        ? `<span style="color:#22c55e">READY</span> <span class="mono" style="font-size:11px">(${tc.pio_path})</span>`
        : `<span style="color:#f59e0b">NOT INSTALLED YET</span> — Click "Install ESP32 Toolchain" below (takes ~1 min once).`
    }</div>
    <div><b>USB Serial / esptool:</b> ${tc.pyserial_installed ? "Installed" : "Auto-installed with Toolchain"}</div>
  `;

  const sel = $("comPortSelect");
  if (!data.ports.length) {
    sel.innerHTML = `<option value="">No USB COM ports detected (plug in ESP32 &amp; click Refresh)</option>`;
  } else {
    sel.innerHTML =
      `<option value="">Auto-Detect ESP32 Port</option>` +
      data.ports
        .map(
          (p) =>
            `<option value="${p.port}">${p.port} — ${p.description} ${p.likely_esp32 ? "★ ESP32" : ""}</option>`
        )
        .join("");
  }
}

async function streamToConsole(url, bodyObj) {
  const con = $("flashConsole");
  con.textContent = "";
  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: bodyObj ? JSON.stringify(bodyObj) : undefined,
  });
  const reader = resp.body.getReader();
  const dec = new TextDecoder();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    con.textContent += dec.decode(value, { stream: true });
    con.scrollTop = con.scrollHeight;
  }
  refreshPortsAndToolchain();
}

async function generateFirmwareOnly() {
  const res = await (
    await fetch("/api/firmware/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project: state.project }),
    })
  ).json();
  const box = $("genResultInfo");
  box.classList.remove("hidden");
  box.innerHTML = `<b>Generated ${res.file_count} ESP32 C++/LVGL 9 + SD files!</b><br/>Folder: <span class="mono">${res.output_dir}</span>`;
  $("flashConsole").textContent =
    `Generated complete ESP32 firmware & SD card pack for ${res.board_name}:\n` +
    res.files.map((f) => `  ✓ ${f}`).join("\n") +
    `\n\nOutput Directory: ${res.output_dir}`;
  showToast(`Firmware & SD Pack generated (${res.file_count} files)!`);
}

async function downloadFirmwareZip() {
  const resp = await fetch("/api/firmware/download-zip", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ project: state.project }),
  });
  const blob = await resp.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${state.project.id || "termx_wagon_dash"}_esp32_firmware.zip`;
  a.click();
  showToast("Downloaded ESP32 Firmware + SD Pack ZIP!");
}

/* ==================== PRO 8-HANDLE CANVAS DRAG & RESIZE ==================== */
function canvasPoint(evt) {
  const rect = $("dashCanvas").getBoundingClientRect();
  return {
    x: ((evt.clientX - rect.left) / rect.width) * state.project.width,
    y: ((evt.clientY - rect.top) / rect.height) * state.project.height,
  };
}

function hitTestResizeHandle(w, pt) {
  if (!w) return null;
  const handles = DashCanvasRenderer.getResizeHandles(w);
  for (const h of handles) {
    if (Math.abs(pt.x - h.x) <= 9 && Math.abs(pt.y - h.y) <= 9) return h;
  }
  const nearL = Math.abs(pt.x - w.x) <= 6 && pt.y >= w.y && pt.y <= w.y + w.h;
  const nearR = Math.abs(pt.x - (w.x + w.w)) <= 6 && pt.y >= w.y && pt.y <= w.y + w.h;
  const nearT = Math.abs(pt.y - w.y) <= 6 && pt.x >= w.x && pt.x <= w.x + w.w;
  const nearB = Math.abs(pt.y - (w.y + w.h)) <= 6 && pt.x >= w.x && pt.x <= w.x + w.w;
  if (nearT && nearL) return { id: "nw", cursor: "nwse-resize" };
  if (nearT && nearR) return { id: "ne", cursor: "nesw-resize" };
  if (nearB && nearR) return { id: "se", cursor: "nwse-resize" };
  if (nearB && nearL) return { id: "sw", cursor: "nesw-resize" };
  if (nearL) return { id: "w", cursor: "ew-resize" };
  if (nearR) return { id: "e", cursor: "ew-resize" };
  if (nearT) return { id: "n", cursor: "ns-resize" };
  if (nearB) return { id: "s", cursor: "ns-resize" };
  return null;
}

function bindCanvasPointer() {
  const cvs = $("dashCanvas");

  const startDrag = (e) => {
    const pt = canvasPoint(e);
    const page = state.project.pages[state.pageIdx];
    const widgets = page.widgets;

    if (state.bootPreview && performance.now() < state.bootPreview.endAt) {
      state.bootPreview = null;
      return;
    }

    if (pt.y > state.project.height - 34) {
      if (pt.x < 72) {
        state.pageIdx = (state.pageIdx + state.project.pages.length - 1) % state.project.pages.length;
        renderPageList();
      } else if (pt.x < 145) {
        state.pageIdx = (state.pageIdx + 1) % state.project.pages.length;
        renderPageList();
      } else if (pt.x > state.project.width - 75) {
        state.sim.resetPeaks();
        showToast("Peaks & Drag Slip Reset");
      } else if (pt.x > state.project.width - 150) {
        toggleSimDatalog(true);
      }
      return;
    }

    const curSel = getSelectedWidget();
    const selHandle = hitTestResizeHandle(curSel, pt);
    if (selHandle) {
      state.dragOp = {
        mode: selHandle.id, widget: curSel,
        startX: pt.x, startY: pt.y, origX: curSel.x, origY: curSel.y, origW: curSel.w, origH: curSel.h,
      };
      return;
    }

    let hit = null;
    for (let i = widgets.length - 1; i >= 0; i--) {
      const w = widgets[i];
      if (pt.x >= w.x && pt.x <= w.x + w.w && pt.y >= w.y && pt.y <= w.y + w.h) {
        hit = w;
        break;
      }
    }
    state.selectedWidgetId = hit ? hit.id : null;
    syncInspector();
    if (!hit) return;

    const hnd = hitTestResizeHandle(hit, pt);
    state.dragOp = {
      mode: hnd ? hnd.id : "move", widget: hit,
      startX: pt.x, startY: pt.y, origX: hit.x, origY: hit.y, origW: hit.w, origH: hit.h,
    };
    cvs.style.cursor = hnd ? hnd.cursor : "grabbing";
  };

  cvs.addEventListener("mousedown", startDrag);
  cvs.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    startDrag({ clientX: t.clientX, clientY: t.clientY, target: cvs });
    if (state.dragOp) e.preventDefault();
  }, { passive: false });

  const moveDrag = (e) => {
    const pt = canvasPoint(e);
    const W = state.project?.width || 800;
    const maxY = (state.project?.height || 480) - 36;

    if (!state.dragOp) {
      if (e.target !== cvs) return;
      const curSel = getSelectedWidget();
      const h = hitTestResizeHandle(curSel, pt);
      if (h) { cvs.style.cursor = h.cursor; return; }
      const page = state.project?.pages?.[state.pageIdx];
      const overWidget = (page?.widgets || []).some(
        (w) => pt.x >= w.x && pt.x <= w.x + w.w && pt.y >= w.y && pt.y <= w.y + w.h
      );
      cvs.style.cursor = overWidget ? "grab" : "default";
      return;
    }

    const snap = $("chkGrid").checked ? 8 : 1;
    const snapVal = (n) => Math.round(n / snap) * snap;
    const op = state.dragOp;
    const dx = pt.x - op.startX;
    const dy = pt.y - op.startY;
    const MIN_W = 44;
    const MIN_H = 24;

    if (op.mode === "move") {
      op.widget.x = Math.max(0, Math.min(W - op.widget.w, snapVal(op.origX + dx)));
      op.widget.y = Math.max(0, Math.min(maxY - op.widget.h, snapVal(op.origY + dy)));
    } else {
      let nx = op.origX, ny = op.origY, nw = op.origW, nh = op.origH;
      if (op.mode.includes("e")) nw = Math.max(MIN_W, Math.min(W - nx, snapVal(op.origW + dx)));
      if (op.mode.includes("s")) nh = Math.max(MIN_H, Math.min(maxY - ny, snapVal(op.origH + dy)));
      if (op.mode.includes("w")) {
        const newLeft = Math.max(0, Math.min(op.origX + op.origW - MIN_W, snapVal(op.origX + dx)));
        nw = op.origX + op.origW - newLeft;
        nx = newLeft;
      }
      if (op.mode.includes("n")) {
        const newTop = Math.max(0, Math.min(op.origY + op.origH - MIN_H, snapVal(op.origY + dy)));
        nh = op.origY + op.origH - newTop;
        ny = newTop;
      }
      op.widget.x = nx; op.widget.y = ny; op.widget.w = nw; op.widget.h = nh;
    }
    syncInspector();
  };

  window.addEventListener("mousemove", moveDrag);
  window.addEventListener("touchmove", (e) => {
    if (!state.dragOp || e.touches.length !== 1) return;
    e.preventDefault();
    const t = e.touches[0];
    moveDrag({ clientX: t.clientX, clientY: t.clientY, target: cvs });
  }, { passive: false });

  const endDrag = (e) => {
    if (state.dragOp) {
      const op = state.dragOp;
      const pt = canvasPoint(e);
      const moved = Math.hypot(pt.x - op.startX, pt.y - op.startY);
      // Quick tap (< 5px) on a Touch Switch button toggles its live state/function!
      if (op.mode === "move" && moved < 5 && op.widget.type === "touch_btn") {
        const b = op.widget;
        if (b.btn_action === "night_mode") {
          $("btnNightMode").click();
        } else if (b.btn_action === "reset_peaks") {
          state.sim.resetPeaks();
          showToast("Peaks & 0-60 Timer Reset!");
        } else if (b.btn_action === "sd_log") {
          toggleSimDatalog(false);
          b.btn_active = simLogger.recording;
          syncInspector();
        } else if (b.btn_action === "holley_log") {
          toggleSimDatalog(true);
          b.btn_active = simLogger.recording;
          syncInspector();
        } else {
          b.btn_active = !b.btn_active;
          if (/trans/i.test(b.label || "")) {
            state.sim.values.transbrake = b.btn_active ? 1 : 0;
            if (b.btn_active) {
              state.sim.triggerTree("pro");
              showToast("TRANSBRAKE ENGAGED — Staging Pro Tree!");
            } else {
              showToast("TRANSBRAKE RELEASED!");
            }
          } else {
            showToast(`${b.label}: ${b.btn_active ? "ON" : "OFF"} (ESP32 Pin ${b.btn_gpio || 38})`);
          }
          syncInspector();
        }
      }
      state.dragOp = null;
      cvs.style.cursor = "default";
    }
  };

  window.addEventListener("mouseup", endDrag);
  window.addEventListener("touchend", (e) => {
    if (!state.dragOp) return;
    const t = e.changedTouches[0];
    endDrag({ clientX: t.clientX, clientY: t.clientY, target: cvs });
  });

  window.addEventListener("keydown", (e) => {
    if (["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
    if (!$("tab-designer").classList.contains("active")) return;
    const w = getSelectedWidget();
    if (!w) return;
    const step = e.shiftKey ? 1 : 4;
    if (e.key === "Escape") {
      state.selectedWidgetId = null; syncInspector(); e.preventDefault();
    } else if (e.key === "Delete" || e.key === "Backspace") {
      state.project.pages[state.pageIdx].widgets = state.project.pages[state.pageIdx].widgets.filter((i) => i.id !== w.id);
      state.selectedWidgetId = null; syncInspector(); e.preventDefault();
    } else if (e.key === "ArrowLeft")  { w.x = Math.max(0, w.x - step); syncInspector(); e.preventDefault(); }
    else if (e.key === "ArrowRight") { w.x = Math.min(state.project.width - w.w, w.x + step); syncInspector(); e.preventDefault(); }
    else if (e.key === "ArrowUp")    { w.y = Math.max(0, w.y - step); syncInspector(); e.preventDefault(); }
    else if (e.key === "ArrowDown")  { w.y = Math.min(state.project.height - 36 - w.h, w.y + step); syncInspector(); e.preventDefault(); }
  });
}

/* ==================== EVENTS ==================== */
function bindEvents() {
  bindCanvasPointer();

  document.querySelectorAll(".mode-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".mode-tab").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      $(`tab-${btn.dataset.tab}`).classList.add("active");
      if (btn.dataset.tab === "flash") refreshPortsAndToolchain();
      if (btn.dataset.tab === "guide" || btn.dataset.tab === "canmap") syncGuideDynamicInfo();
    });
  });

  document.querySelectorAll("[data-canphoto]").forEach((btn) => {
    btn.addEventListener("click", () => switchCanBoardPhoto(btn.dataset.canphoto));
  });

  document.querySelectorAll("[data-fuelphoto]").forEach((btn) => {
    btn.addEventListener("click", () => switchFuelBoardPhoto(btn.dataset.fuelphoto));
  });

  document.querySelectorAll("[data-sigphoto]").forEach((btn) => {
    btn.addEventListener("click", () => switchSigBoardPhoto(btn.dataset.sigphoto));
  });

  document.querySelectorAll("[data-logphoto]").forEach((btn) => {
    btn.addEventListener("click", () => switchLogBoardPhoto(btn.dataset.logphoto));
  });

  document.querySelectorAll("[data-prophoto]").forEach((btn) => {
    btn.addEventListener("click", () => switchProBoardPhoto(btn.dataset.prophoto));
  });

  if ($("btnJumpFullGuide")) {
    $("btnJumpFullGuide").addEventListener("click", () => {
      document.querySelector('[data-tab="guide"]').click();
    });
  }
  if ($("canSearchInput")) {
    $("canSearchInput").addEventListener("input", buildCanMapTable);
  }
  document.querySelectorAll("#canCatPills [data-cancat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#canCatPills [data-cancat]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeCanCategory = btn.dataset.cancat;
      buildCanMapTable();
    });
  });

  const printBtn = $("btnPrintGuide");
  if (printBtn) printBtn.addEventListener("click", () => window.print());

  document.querySelectorAll(".guide-pill").forEach((a) => {
    a.addEventListener("click", (e) => {
      e.preventDefault();
      const href = a.getAttribute("href");
      if (href === "#g-flash") {
        document.querySelector('[data-tab="flash"]').click();
        setTimeout(() => {
          const target = document.querySelector(href);
          if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 40);
        return;
      }
      const target = document.querySelector(href);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  document.querySelectorAll(".bp-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".bp-tab").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".board-photo-panel").forEach((p) => p.classList.add("hidden"));
      btn.classList.add("active");
      const target = $(`bp-${btn.dataset.bphoto}`);
      if (target) target.classList.remove("hidden");
    });
  });

  $("projNameInput").addEventListener("input", (e) => (state.project.name = e.target.value));

  $("boardSelect").addEventListener("change", (e) => {
    const oldW = state.project.width, oldH = state.project.height;
    state.project.board_id = e.target.value;
    updateBoardBadges();
    if (oldW !== state.project.width || oldH !== state.project.height) {
      autoScaleToBoard(oldW, oldH, state.project.width, state.project.height);
      showToast(`Rescaled layout to ${state.project.width}×${state.project.height}`);
    }
  });

  $("btnOpenTemplates").addEventListener("click", () => {
    $("templateModal").classList.remove("hidden");
    ensureTemplateThumbnails();
  });
  $("btnCloseTemplates").addEventListener("click", () => $("templateModal").classList.add("hidden"));
  $("templateModal").addEventListener("click", (e) => {
    if (e.target.id === "templateModal") $("templateModal").classList.add("hidden");
  });

  // Quick theme / BG / card selectors on Tab 1 + Tab 2
  $("quickThemeSelect").addEventListener("change", (e) => applyThemeById(e.target.value, false));
  $("btnApplyColorsToAll").addEventListener("click", () => {
    applyThemeById(state.project.settings.theme_id || "holley_crimson", true);
    showToast("All gauges synced to active theme palette!");
  });

  const setBg = (val) => {
    state.project.settings.bg_style = val;
    $("quickBgSelect").value = val;
    $("bgStyleSelect").value = val;
  };
  $("quickBgSelect").addEventListener("change", (e) => setBg(e.target.value));
  $("bgStyleSelect").addEventListener("change", (e) => setBg(e.target.value));

  const setCard = (val) => {
    state.project.settings.card_style = val;
    $("quickCardSelect").value = val;
    $("cardStyleSelect").value = val;
  };
  $("quickCardSelect").addEventListener("change", (e) => setCard(e.target.value));
  $("cardStyleSelect").addEventListener("change", (e) => setCard(e.target.value));

  $("setBgDim").addEventListener("input", (e) => {
    state.project.settings.bg_dim = Number(e.target.value);
    $("bgDimVal").textContent = `${e.target.value}%`;
  });

  // Custom palette color pickers
  const bindCol = (id, key) => {
    $(id).addEventListener("input", (e) => (state.project.settings[key] = e.target.value));
  };
  bindCol("colAccent", "theme_accent");
  bindCol("colNeedle", "theme_needle");
  bindCol("colBezel", "theme_bezel");
  bindCol("colText", "theme_text");
  bindCol("colCard", "theme_card");
  bindCol("colBorder", "theme_border");
  bindCol("colBg", "theme_bg");
  bindCol("colSecondary", "theme_secondary");

  $("btnAutoScale").addEventListener("click", () => {
    const board = state.boardsById[state.project.board_id];
    autoScaleToBoard(state.project.width, state.project.height, board.width, board.height);
    showToast("Layout fitted to screen bounds");
  });

  $("btnAddPage").addEventListener("click", () => {
    state.project.pages.push({ id: "page_" + Date.now(), name: `PAGE ${state.project.pages.length + 1}`, widgets: [] });
    state.pageIdx = state.project.pages.length - 1;
    state.selectedWidgetId = null;
    renderPageList();
    syncInspector();
  });

  document.querySelectorAll(".palette-btn").forEach((btn) => {
    btn.addEventListener("click", () => addWidgetOfType(btn.dataset.add, btn.dataset.preset || null));
  });

  const bindW = (elId, prop, isNum = false, isChk = false) => {
    $(elId).addEventListener("input", () => {
      const w = getSelectedWidget();
      if (!w) return;
      if (isChk) w[prop] = $(elId).checked;
      else if (isNum) w[prop] = Number($(elId).value);
      else w[prop] = $(elId).value;
      if (prop === "type") syncInspector();
      if (prop === "channel") {
        const m = state.channelsById[w.channel];
        if (m) {
          w.min = m.min; w.max = m.max; w.label = m.short; w.color = m.default_color;
          syncInspector();
        }
      }
    });
  };
  bindW("wLabel", "label");
  bindW("wType", "type");
  bindW("wChannel", "channel");
  bindW("wSecondary", "secondary_channel");
  bindW("wMediaSelect", "media_id");
  bindW("wBadgePreset", "badge_preset");
  $("wBadgePreset").addEventListener("change", () => syncInspector());
  if ($("wFontStyle")) bindW("wFontStyle", "font_style");
  if ($("wBoxStyle")) bindW("wBoxStyle", "box_style");
  if ($("wBtnStyle")) bindW("wBtnStyle", "btn_style");
  bindW("wBtnAction", "btn_action");
  bindW("wBtnGpio", "btn_gpio", true);
  if ($("btnTestTouchToggle")) {
    $("btnTestTouchToggle").addEventListener("click", () => {
      const w = getSelectedWidget();
      if (!w || w.type !== "touch_btn") return;
      w.btn_active = !w.btn_active;
      syncInspector();
      showToast(`${w.label}: ${w.btn_active ? "ON" : "OFF"}`);
    });
  }
  bindW("wX", "x", true);
  bindW("wY", "y", true);
  bindW("wW", "w", true);
  bindW("wH", "h", true);
  bindW("wMin", "min", true);
  bindW("wMax", "max", true);
  bindW("wRedline", "redline", true);
  bindW("wColor", "color");
  bindW("wNeedleColor", "needle_color");
  bindW("wBgColor", "bg_color");
  bindW("wBezelColor", "bezel_color");
  bindW("wTextColor", "text_color");
  bindW("wTickColor", "tick_color");
  bindW("wRedlineColor", "redline_color");
  bindW("wShowPeak", "show_peak", false, true);
  bindW("wPopupOnly", "popup_only", false, true);

  // Quick color swatch dots (set gauge accent + needle glow instantly!)
  document.querySelectorAll("#wQuickSwatches .swatch-dot").forEach((dot) => {
    dot.addEventListener("click", () => {
      const w = getSelectedWidget();
      if (!w) return;
      const hex = dot.dataset.hex;
      w.color = hex;
      if (["analog_dial", "rd_glass_dial", "rd_center_shroud", "combo_lfa_ring", "combo_bugatti_chrono", "combo_porsche_pod", "gauge_3d_chrono", "mustang_65", "mustang_fox", "mustang_cobra", "mustang_s550", "vintage_ivory", "muscle_69", "autometer_white", "ribbon_sweep", "vintage_pod", "gnx_square"].includes(w.type)) {
        w.needle_color = hex;
      }
      syncInspector();
    });
  });

  $("btnApplyGaugeColorsAll").addEventListener("click", () => {
    const src = getSelectedWidget();
    if (!src) return;
    const page = state.project.pages[state.pageIdx];
    for (const w of page.widgets) {
      if (src.bg_color) w.bg_color = src.bg_color;
      if (src.bezel_color) w.bezel_color = src.bezel_color;
      if (src.text_color) w.text_color = src.text_color;
      if (src.tick_color) w.tick_color = src.tick_color;
      if (src.needle_color) w.needle_color = src.needle_color;
      if (src.redline_color) w.redline_color = src.redline_color;
    }
    showToast("Copied gauge face, bezel, text & needle colors to all gauges on this page!");
  });

  $("btnResetGaugeColors").addEventListener("click", () => {
    const w = getSelectedWidget();
    if (!w) return;
    delete w.bg_color;
    delete w.bezel_color;
    delete w.text_color;
    delete w.tick_color;
    delete w.needle_color;
    delete w.redline_color;
    syncInspector();
    showToast("Gauge colors reset to active theme");
  });

  $("btnDupWidget").addEventListener("click", () => {
    const w = getSelectedWidget();
    if (!w) return;
    const cp = { ...w, id: "w_" + Math.random().toString(36).slice(2, 8), x: w.x + 16, y: w.y + 16 };
    state.project.pages[state.pageIdx].widgets.push(cp);
    state.selectedWidgetId = cp.id;
    syncInspector();
  });

  $("btnDelWidget").addEventListener("click", () => {
    const page = state.project.pages[state.pageIdx];
    page.widgets = page.widgets.filter((w) => w.id !== state.selectedWidgetId);
    state.selectedWidgetId = null;
    syncInspector();
  });

  // Media Upload Dropzone
  const dz = $("uploadDropzone");
  const fileIn = $("mediaFileInput");
  dz.addEventListener("click", () => fileIn.click());
  fileIn.addEventListener("change", () => {
    if (fileIn.files?.[0]) uploadMediaFile(fileIn.files[0]);
    fileIn.value = "";
  });
  dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("dragover"); });
  dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
  dz.addEventListener("drop", (e) => {
    e.preventDefault(); dz.classList.remove("dragover");
    if (e.dataTransfer.files?.[0]) uploadMediaFile(e.dataTransfer.files[0]);
  });

  $("btnPreviewBoot").addEventListener("click", triggerBootPreview);
  $("btnPreviewBoot2").addEventListener("click", triggerBootPreview);
  $("btnKeySweep").addEventListener("click", triggerKeyOnSweep);
  $("btnNightMode").addEventListener("click", () => {
    state.nightMode = !state.nightMode;
    $("btnNightMode").classList.toggle("active-night", state.nightMode);
    $("btnNightMode").textContent = state.nightMode ? "☀ Day" : "🌙 Night";
    showToast(state.nightMode ? "Night Mode ON (Headlights Auto-Dimmer)" : "Day Mode ON (Full Brightness)");
  });
  $("btnEngineAudio").addEventListener("click", () => {
    const on = state.audio.toggle();
    $("btnEngineAudio").classList.toggle("active-audio", on);
    $("btnEngineAudio").textContent = on ? "🔊 V8 ON" : "🔊 V8 Audio";
    showToast(on ? "Live Turbo LS V8 + BOV + Blinker Relay Audio ON!" : "Engine Audio Muted");
  });
  $("bootOverlay").addEventListener("click", () => stopBootPreview(false));

  // Simulator controls
  document.querySelectorAll(".sim-mode-btn").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".sim-mode-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      state.sim.mode = b.dataset.sim;
      $("manualSliders").classList.toggle("hidden", state.sim.mode !== "manual");
    });
  });

  const bindSl = (slId, vlId, key, dec = 0) => {
    $(slId).addEventListener("input", () => {
      const v = Number($(slId).value);
      state.sim.manual[key] = v;
      $(vlId).textContent = v.toFixed(dec);
    });
  };
  bindSl("slRpm", "vlRpm", "rpm", 0);
  bindSl("slBoost", "vlBoost", "boost_psi", 1);
  bindSl("slAfr", "vlAfr", "afr1", 1);
  bindSl("slFuelLvl", "vlFuelLvl", "fuel_level", 0);
  bindSl("slOil", "vlOil", "oil_psi", 0);
  bindSl("slFuel", "vlFuel", "fuel_psi", 0);
  bindSl("slClt", "vlClt", "clt", 0);
  bindSl("slTrans", "vlTrans", "trans_temp", 0);

  // Manual Turn Signal & High Beam test toggles so you can watch Pop-Up icons appear & disappear live!
  $("btnSimLeft").addEventListener("click", (e) => {
    state.sim.manualSignals.turn_left = !state.sim.manualSignals.turn_left;
    if (state.sim.manualSignals.turn_left) state.sim.manualSignals.turn_right = false;
    $("btnSimLeft").classList.toggle("active-sig", state.sim.manualSignals.turn_left);
    $("btnSimRight").classList.remove("active-sig");
  });
  $("btnSimRight").addEventListener("click", () => {
    state.sim.manualSignals.turn_right = !state.sim.manualSignals.turn_right;
    if (state.sim.manualSignals.turn_right) state.sim.manualSignals.turn_left = false;
    $("btnSimRight").classList.toggle("active-sig", state.sim.manualSignals.turn_right);
    $("btnSimLeft").classList.remove("active-sig");
  });
  $("btnSimHiBeam").addEventListener("click", () => {
    state.sim.manualSignals.high_beam = !state.sim.manualSignals.high_beam;
    $("btnSimHiBeam").classList.toggle("active-hi", state.sim.manualSignals.high_beam);
  });

  $("btnResetPeaks").addEventListener("click", () => { state.sim.resetPeaks(); showToast("Peaks & Drag Slip Reset"); });
  if ($("btnDropTree")) {
    $("btnDropTree").addEventListener("click", () => {
      state.sim.triggerTree("pro");
      document.querySelectorAll(".sim-mode-btn").forEach((b) => b.classList.toggle("active", b.dataset.sim === "drag"));
      showToast("🎄 NHRA Pro Tree Staging! Watch the bulbs & Launch Boost!");
    });
  }
  $("btnTriggerFuel").addEventListener("click", () => { state.sim.triggerFault("low_fuel", 4000); showToast("Simulating LOW FUEL WARNING (9%)!"); });
  $("btnTriggerOil").addEventListener("click", () => { state.sim.triggerFault("low_oil", 4000); showToast("Simulating CRITICAL Low Oil Pressure!"); });
  $("btnTriggerLean").addEventListener("click", () => { state.sim.triggerFault("lean", 4000); showToast("Simulating CRITICAL Lean Under Boost!"); });

  const bindObj = (id, path, key, isNum, isChk) => {
    $(id).addEventListener("input", () => {
      const target = state.project[path];
      target[key] = isChk ? $(id).checked : isNum ? Number($(id).value) : $(id).value;
    });
  };
  bindObj("shStart", "shift_light", "start_rpm", true);
  bindObj("shMid", "shift_light", "mid_rpm", true);
  bindObj("shShift", "shift_light", "shift_rpm", true);
  bindObj("shRedline", "shift_light", "redline_rpm", true);
  bindObj("shLeds", "shift_light", "led_count", true);
  bindObj("shEnabled", "shift_light", "enabled", false, true);

  bindObj("setTankGal", "settings", "fuel_tank_gallons", true);
  bindObj("setFuelSource", "settings", "fuel_source");
  bindObj("setFuelSender", "settings", "fuel_sender_type");
  bindObj("setFuelAdcPin", "settings", "fuel_adc_pin", true);
  bindObj("setFuelPullup", "settings", "fuel_pullup_ohms", true);
  bindObj("setFuelEmptyOhm", "settings", "fuel_empty_ohms", true);
  bindObj("setFuelFullOhm", "settings", "fuel_full_ohms", true);
  bindObj("setFuelSmooth", "settings", "fuel_smooth_sec", true);

  if ($("setFuelSender")) {
    $("setFuelSender").addEventListener("change", () => {
      const presets = {
        "GM 0-90 Ohm (Classic)":     { empty: 0,   full: 90,  pullup: 100 },
        "Ford / Mopar 73-10 Ohm":    { empty: 73,  full: 10,  pullup: 100 },
        "GM 40-250 Ohm (Late Model)":{ empty: 40,  full: 250, pullup: 220 },
        "Aftermarket 240-33 Ohm":    { empty: 240, full: 33,  pullup: 220 },
      };
      const p = presets[$("setFuelSender").value];
      if (p) {
        state.project.settings.fuel_empty_ohms = p.empty;
        state.project.settings.fuel_full_ohms = p.full;
        state.project.settings.fuel_pullup_ohms = p.pullup;
        $("setFuelEmptyOhm").value = p.empty;
        $("setFuelFullOhm").value = p.full;
        $("setFuelPullup").value = p.pullup;
      }
      updateFuelVoltPreview();
    });
  }
  ["setFuelSource", "setFuelPullup", "setFuelEmptyOhm", "setFuelFullOhm"].forEach((id) => {
    if ($(id)) $(id).addEventListener("input", updateFuelVoltPreview);
  });
  bindObj("setBootDuration", "settings", "boot_duration_sec", true);
  bindObj("setDayBright", "settings", "day_brightness", true);
  bindObj("setNightBright", "settings", "night_brightness", true);
  bindObj("setNightTint", "settings", "night_tint");
  bindObj("setHeadlightGpio", "settings", "headlight_gpio", true);
  bindObj("setWifiSsid", "settings", "wifi_ssid");
  bindObj("setWifiPass", "settings", "wifi_pass");
  bindObj("setLogHz", "settings", "sd_log_hz", true);
  bindObj("setBright", "settings", "brightness", true);
  bindObj("setDemoFallback", "settings", "demo_fallback", false, true);
  bindObj("setAutoLog", "settings", "auto_log_on_launch", false, true);
  if ($("setExtShiftEn")) bindObj("setExtShiftEn", "settings", "ext_shift_enabled", false, true);
  if ($("setExtShiftPin")) bindObj("setExtShiftPin", "settings", "ext_shift_pin", true);
  if ($("setExtShiftLeds")) bindObj("setExtShiftLeds", "settings", "ext_shift_leds", true);
  if ($("setExtShiftBright")) bindObj("setExtShiftBright", "settings", "ext_shift_bright", true);
  if ($("setGpsEn")) bindObj("setGpsEn", "settings", "gps_enabled", false, true);
  if ($("setGpsRx")) bindObj("setGpsRx", "settings", "gps_rx_pin", true);
  if ($("setGpsTx")) bindObj("setGpsTx", "settings", "gps_tx_pin", true);
  if ($("setGpsUseMph")) bindObj("setGpsUseMph", "settings", "gps_use_for_mph", false, true);
  if ($("setSwBtnEn")) bindObj("setSwBtnEn", "settings", "sw_btn_enabled", false, true);
  if ($("setSwBtnPage")) bindObj("setSwBtnPage", "settings", "sw_btn_page_pin", true);
  if ($("setSwBtnLog")) bindObj("setSwBtnLog", "settings", "sw_btn_log_pin", true);

  $("btnAddAlert").addEventListener("click", () => {
    state.project.alerts.push({
      id: "al_" + Date.now(), name: "CUSTOM ALARM", channel: "iat", op: ">", threshold: 160,
      gate_channel: null, gate_op: ">", gate_value: 0, severity: "warning", enabled: true, flash_screen: false, buzzer: true,
    });
    renderAlertsTable();
  });

  $("btnSave").addEventListener("click", async () => {
    try {
      localStorage.setItem("termx_saved_project_v1", JSON.stringify(state.project));
    } catch (_) {}
    try {
      await fetch("/api/projects/save", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project: state.project }),
      });
    } catch (_) {}
    showToast(state.cloudMode ? "Saved to your browser! Use Tab 5 → Export .json to back up." : "Project saved to projects/ folder & browser!");
  });
  if ($("btnExportJson")) {
    $("btnExportJson").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state.project, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${state.project.id || "termx_wagon_dash"}.json`;
      a.click();
      showToast("Downloaded layout .json file!");
    });
  }
  if ($("btnImportJson") && $("importJsonInput")) {
    $("btnImportJson").addEventListener("click", () => $("importJsonInput").click());
    $("importJsonInput").addEventListener("change", async () => {
      const f = $("importJsonInput").files?.[0];
      if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        if (!parsed.pages) throw new Error("Not a valid TermX Dash .json file");
        loadProject(parsed);
        document.querySelector('[data-tab="designer"]').click();
        showToast(`Imported layout: ${parsed.name || f.name}`);
      } catch (err) {
        showToast(`Import failed: ${err.message}`);
      }
      $("importJsonInput").value = "";
    });
  }
  $("btnDownloadZip").addEventListener("click", downloadFirmwareZip);
  $("btnZip2").addEventListener("click", downloadFirmwareZip);
  $("btnQuickFlash").addEventListener("click", () => {
    document.querySelector('[data-tab="flash"]').click();
    generateFirmwareOnly();
  });

  $("btnGenOnly").addEventListener("click", generateFirmwareOnly);
  $("btnRefreshPorts").addEventListener("click", refreshPortsAndToolchain);
  $("btnInstallToolchain").addEventListener("click", () => streamToConsole("/api/toolchain/install"));
  $("btnBuildOnly").addEventListener("click", () =>
    streamToConsole("/api/firmware/build-flash", { project: state.project, upload: false })
  );
  $("btnBuildFlash").addEventListener("click", () =>
    streamToConsole("/api/firmware/build-flash", {
      project: state.project, upload: true, com_port: $("comPortSelect").value || null,
    })
  );
  $("btnClearLog").addEventListener("click", () => ($("flashConsole").textContent = ""));
}

function animationLoop(now) {
  if (state.bootPreview) {
    if (now >= state.bootPreview.endAt) {
      stopBootPreview(true); // Automatically chain into Key-On Needle Sweep when Boot finishes!
    } else if (state.bootPreview.media) {
      const pct = Math.min(100, ((now - state.bootPreview.startAt) / (state.bootPreview.endAt - state.bootPreview.startAt)) * 100);
      const fill = $("bootBarFill");
      if (fill) fill.style.width = `${pct.toFixed(1)}%`;
    }
  }
  let sweepFrac = null;
  if (now < state.sweepEndAt) {
    const u = (now - state.sweepStartAt) / (state.sweepEndAt - state.sweepStartAt);
    sweepFrac = Math.sin(u * Math.PI); // Smooth 0 -> 1 -> 0 sweep!
  }
  if (state.project && state.renderer) {
    state.sim.step();
    state.audio.update(state.sim);
    if ($("tab-designer").classList.contains("active")) {
      state.renderer.render(state.project, state.pageIdx, state.sim, state.selectedWidgetId, {
        showGrid: $("chkGrid").checked,
        showBounds: $("chkShowBounds").checked,
        activeDragMode: state.dragOp ? state.dragOp.mode : null,
        bootPreview: state.bootPreview,
        sweepFrac,
        nightMode: state.nightMode,
        mediaLibrary: state.mediaLibrary,
      });
    }
    updateCanMapLive(now);
    stepSimDatalogger(now);
  }
  requestAnimationFrame(animationLoop);
}

/* ==================== LIVE 20Hz DATALOGGER & PHONE PORTAL (192.168.4.1) TEST SIMULATOR ==================== */
const simLogger = {
  recording: false,
  holleyRelayOn: false,
  startMs: 0,
  lastCsvMs: 0,
  lastRingMs: 0,
  lastUiMs: 0,
  csvHeader: "ms,rpm,boost_psi,afr1,afr_tgt,oil_psi,fuel_psi,clt,iat,trans_f,timing,knock,tps,vss,gear,batt",
  csvRows: [],
  ring: [],        // 4Hz rolling 160-sample buffer (last 40s) for phone graph
  slips: [],       // Recorded completed drag passes
  lastSlipSig: "",
  hoverIdx: -1,
};

function toggleSimDatalog(withHolleyRelay = true) {
  simLogger.recording = !simLogger.recording;
  simLogger.holleyRelayOn = simLogger.recording && withHolleyRelay;
  if (simLogger.recording) {
    simLogger.startMs = performance.now();
    showToast(
      withHolleyRelay
        ? "🔴 LOGGING ACTIVE: ESP32 20Hz CSV + Holley Relay Ground Trigger CLOSED!"
        : "🔴 ESP32 20Hz MicroSD Datalogging STARTED!"
    );
  } else {
    showToast(`⏹ Datalog Stopped (${simLogger.csvRows.length} rows saved — open 📱 Phone Log Test to inspect or download .CSV!)`);
  }
  syncSimLogButtons();
}

function syncSimLogButtons() {
  const simBtn = $("btnSimRecordLog");
  if (simBtn) {
    simBtn.textContent = simLogger.recording ? `⏹ Stop Log (${simLogger.csvRows.length})` : "🔴 Record Log";
    simBtn.style.background = simLogger.recording ? "#dc2626" : "#3f1116";
    simBtn.style.color = "#ffffff";
  }
  const plRec = $("plBtnRec");
  if (plRec) {
    plRec.textContent = simLogger.recording ? "⏹ Stop Recording Log" : "🔴 Start 20Hz SD + Holley Log";
    plRec.classList.toggle("recording", simLogger.recording);
  }
  const pill = $("plRecPill");
  if (pill) {
    pill.textContent = simLogger.recording ? "● REC 20Hz" : "STANDBY";
    pill.classList.toggle("recording", simLogger.recording);
  }
  const rBadge = $("plRelayBadge");
  if (rBadge) {
    rBadge.textContent = simLogger.holleyRelayOn ? "CLOSED → LOGGING .DL!" : "OPEN (IDLE)";
    rBadge.classList.toggle("active", simLogger.holleyRelayOn);
  }
  const coil = $("plRelayCoil");
  const coilTxt = $("plRelayCoilTxt");
  const hIn = $("plHolleyIn");
  const hInTxt = $("plHolleyInTxt");
  if (coil) coil.classList.toggle("active", simLogger.holleyRelayOn);
  if (coilTxt) coilTxt.textContent = simLogger.holleyRelayOn ? "ENERGIZED (ON)" : "COIL OFF";
  if (hIn) hIn.classList.toggle("active", simLogger.holleyRelayOn);
  if (hInTxt) hInTxt.textContent = simLogger.holleyRelayOn ? "GROUNDED → REC .DL" : "FLOATING";
}

function renderPhoneLogPages() {
  const row = $("plPagesRow");
  if (!row || !state.project) return;
  row.innerHTML =
    (state.project.pages || [])
      .map(
        (p, i) =>
          `<button type="button" class="btn-mini ${i === state.pageIdx ? "active-sig" : ""}" data-plpage="${i}">${i + 1}. ${p.name}</button>`
      )
      .join("") +
    `<button type="button" class="btn-mini" id="plRemoteNight">${state.nightMode ? "☀️ Day Mode" : "🌙 Night Mode"}</button>`;
  row.querySelectorAll("[data-plpage]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.pageIdx = Number(btn.dataset.plpage);
      renderPageList();
      syncInspector();
      renderPhoneLogPages();
      showToast(`Phone Remote switched dash to: ${state.project.pages[state.pageIdx].name}`);
    });
  });
  const ng = $("plRemoteNight");
  if (ng) {
    ng.addEventListener("click", () => {
      $("btnNightMode").click();
      renderPhoneLogPages();
    });
  }
}

function drawPhoneLogGraph() {
  const cv = $("plGraphCanvas");
  if (!cv) return;
  const ctx = cv.getContext("2d");
  const W = cv.width;
  const H = cv.height;
  ctx.fillStyle = "#05080f";
  ctx.fillRect(0, 0, W, H);

  // Subtle horizontal gridlines
  ctx.strokeStyle = "#162033";
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (H * i) / 4);
    ctx.lineTo(W, (H * i) / 4);
    ctx.stroke();
  }

  const samples = simLogger.ring;
  if (samples.length < 2) {
    ctx.fillStyle = "#64748b";
    ctx.font = "700 13px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Collecting live Holley telemetry...", W / 2, H / 2);
    return;
  }

  const drawTrace = (getter, minV, maxV, col) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    samples.forEach((s, i) => {
      const x = (i / (samples.length - 1)) * (W - 12) + 6;
      const pct = Math.max(0, Math.min(1, (getter(s) - minV) / (maxV - minV)));
      const y = H - 10 - pct * (H - 20);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  };

  drawTrace((s) => s.rpm, 0, 7500, "#ef4444");
  drawTrace((s) => s.boost, -15, 28, "#38bdf8");
  drawTrace((s) => s.afr, 10.0, 16.5, "#22c55e");
  drawTrace((s) => s.oil, 0, 90, "#f59e0b");

  // Interactive hover crosshair!
  const hi = simLogger.hoverIdx;
  if (hi >= 0 && hi < samples.length) {
    const s = samples[hi];
    const hx = (hi / (samples.length - 1)) * (W - 12) + 6;
    ctx.strokeStyle = "rgba(248, 250, 252, 0.55)";
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(hx, 0);
    ctx.lineTo(hx, H);
    ctx.stroke();
    ctx.setLineDash([]);
    const rd = $("plGraphReadout");
    if (rd) {
      rd.innerHTML = `<b>${s.rpm.toFixed(0)}</b> RPM · <b style="color:#38bdf8">${s.boost.toFixed(1)}</b> PSI · <b style="color:#4ade80">${s.afr.toFixed(2)}</b> AFR · <b style="color:#fbbf24">${s.oil.toFixed(0)}</b> Oil · <b>${s.vss.toFixed(0)}</b> MPH`;
    }
  }
}

function stepSimDatalogger(now) {
  const v = state.sim?.values;
  if (!v) return;

  // 1) Always feed 4Hz rolling phone graph ring buffer (just like ESP32 RAM ring buffer!)
  if (now - simLogger.lastRingMs >= 200) {
    simLogger.lastRingMs = now;
    simLogger.ring.push({
      t: now,
      rpm: v.rpm || 0,
      boost: v.boost_psi || 0,
      afr: v.afr1 || 14.2,
      oil: v.oil_psi || 0,
      vss: v.vss || 0,
    });
    if (simLogger.ring.length > 160) simLogger.ring.shift();
  }

  // 2) Capture completed drag slips into leaderboard
  const dr = state.sim.drag;
  if (dr && (dr.t0_60 || dr.tEighth || dr.tQuarter)) {
    const sig = `${(dr.t0_60 || 0).toFixed(2)}_${(dr.t60_130 || 0).toFixed(2)}_${(dr.tQuarter || 0).toFixed(2)}`;
    if (sig !== simLogger.lastSlipSig && (dr.tQuarter || (dr.status === "DONE" && dr.t0_60))) {
      simLogger.lastSlipSig = sig;
      simLogger.slips.push({
        z60: dr.t0_60,
        s60130: dr.t60_130,
        s60ft: dr.t60,
        e8: dr.tEighth,
        m8: dr.mphEighth,
        q4: dr.tQuarter,
        mq: dr.mphQuarter,
      });
      if (simLogger.slips.length > 8) simLogger.slips.shift();
    }
  }

  // 3) If recording, write real 20Hz CSV rows (every 50ms) matching firmware_generator.py exact columns!
  if (simLogger.recording && now - simLogger.lastCsvMs >= 50) {
    simLogger.lastCsvMs = now;
    const ms = Math.round(now - simLogger.startMs);
    const row = [
      ms,
      (v.rpm || 0).toFixed(0),
      (v.boost_psi || 0).toFixed(2),
      (v.afr1 || 0).toFixed(2),
      (v.afr_target || 0).toFixed(2),
      (v.oil_psi || 0).toFixed(1),
      (v.fuel_psi || 0).toFixed(1),
      (v.clt || 0).toFixed(1),
      (v.iat || 0).toFixed(1),
      (v.trans_temp || 0).toFixed(1),
      (v.timing || 0).toFixed(1),
      (v.knock_ret || 0).toFixed(1),
      (v.tps || 0).toFixed(1),
      (v.vss || 0).toFixed(1),
      (v.gear || 0).toFixed(0),
      (v.batt || 0).toFixed(2),
    ].join(",");
    simLogger.csvRows.push(row);
    if (simLogger.csvRows.length > 6000) simLogger.csvRows.shift(); // Cap ~5 min RAM
  }

  // 4) Update live UI counters & modal at ~5Hz
  if (now - simLogger.lastUiMs >= 200) {
    simLogger.lastUiMs = now;
    if (simLogger.recording && $("btnSimRecordLog")) {
      $("btnSimRecordLog").textContent = `⏹ Stop Log (${simLogger.csvRows.length})`;
    }
    const modal = $("phoneLogModal");
    if (modal && !modal.classList.contains("hidden")) {
      drawPhoneLogGraph();
      const bb = state.sim.blackbox || {};
      const pkEl = $("plPeaksGrid");
      if (pkEl) {
        const leanBad = (bb.leanestBoostAfr || 0) > 12.4;
        const oilBad = bb.minHotOil < 25 && bb.minHotOil > 0;
        pkEl.innerHTML =
          `<div class="pl-peak-tile"><div class="lbl">MAX RPM</div><div class="val" style="color:#f97316">${(bb.maxRpm || 0).toFixed(0)}</div></div>` +
          `<div class="pl-peak-tile"><div class="lbl">PEAK BOOST</div><div class="val" style="color:#38bdf8">${(bb.maxBoost || 0).toFixed(1)} PSI</div></div>` +
          `<div class="pl-peak-tile"><div class="lbl">LEANEST @ BST</div><div class="val" style="color:${leanBad ? "#ef4444" : "#4ade80"}">${bb.leanestBoostAfr > 0 ? bb.leanestBoostAfr.toFixed(2) : "--"}</div></div>` +
          `<div class="pl-peak-tile"><div class="lbl">MIN HOT OIL</div><div class="val" style="color:${oilBad ? "#ef4444" : "#fbbf24"}">${bb.minHotOil < 900 ? bb.minHotOil.toFixed(0) + " PSI" : "--"}</div></div>` +
          `<div class="pl-peak-tile"><div class="lbl">MAX COOLANT</div><div class="val" style="color:#a78bfa">${(bb.maxClt || 0).toFixed(0)} °F</div></div>` +
          `<div class="pl-peak-tile"><div class="lbl">MAX IAT / TRN</div><div class="val" style="color:#fb923c">${(bb.maxIat || 0).toFixed(0)} / ${(bb.maxTrans || 0).toFixed(0)}°</div></div>`;
      }
      const slEl = $("plSlipsList");
      if (slEl) {
        const liveRunning = dr && (dr.status === "RUNNING" || dr.t0_60 || dr.tEighth);
        const rowsHtml = [];
        if (liveRunning) {
          rowsHtml.push(
            `<div class="pl-slip-row" style="border-color:#22c55e"><b style="color:#4ade80">LIVE PASS (${dr.status}):</b> 0-60: <b>${dr.t0_60 ? dr.t0_60.toFixed(2) + "s" : "--"}</b> · 60-130: <b>${dr.t60_130 ? dr.t60_130.toFixed(2) + "s" : "--"}</b> · 60ft: <b>${dr.t60 ? dr.t60.toFixed(2) + "s" : "--"}</b> · 1/8: <b>${dr.tEighth ? dr.tEighth.toFixed(2) + "s@" + (dr.mphEighth || 0).toFixed(0) : "--"}</b> · 1/4: <b>${dr.tQuarter ? dr.tQuarter.toFixed(2) + "s@" + (dr.mphQuarter || 0).toFixed(0) : "--"}</b></div>`
          );
        }
        simLogger.slips
          .slice()
          .reverse()
          .slice(0, 4)
          .forEach((r, idx) => {
            rowsHtml.push(
              `<div class="pl-slip-row"><b>Run #${simLogger.slips.length - idx}:</b> 0-60: <b>${r.z60 ? r.z60.toFixed(2) + "s" : "--"}</b> · 60-130: <b>${r.s60130 ? r.s60130.toFixed(2) + "s" : "--"}</b> · 1/8: <b>${r.e8 ? r.e8.toFixed(2) + "s@" + (r.m8 || 0).toFixed(0) : "--"}</b> · 1/4: <b>${r.q4 ? r.q4.toFixed(2) + "s@" + (r.mq || 0).toFixed(0) : "--"}</b></div>`
            );
          });
        if (rowsHtml.length) slEl.innerHTML = rowsHtml.join("");
      }
      if ($("plRowCount")) $("plRowCount").textContent = String(simLogger.csvRows.length);
      const stream = $("plCsvStream");
      if (stream && simLogger.csvRows.length) {
        const tail = simLogger.csvRows.slice(-14).join("\n");
        stream.textContent = simLogger.csvHeader + "\n" + tail;
        stream.scrollTop = stream.scrollHeight;
        const kb = ((simLogger.csvHeader.length + simLogger.csvRows.length * 76) / 1024).toFixed(1);
        if ($("plCsvMeta")) $("plCsvMeta").textContent = `/termx_sim.csv · ${simLogger.csvRows.length} rows (${kb} KB)`;
      }
    }
  }
}

function initPhoneLogSimulator() {
  const openModal = () => {
    const modal = $("phoneLogModal");
    if (!modal) return;
    modal.classList.remove("hidden");
    syncSimLogButtons();
    renderPhoneLogPages();
    drawPhoneLogGraph();
  };
  if ($("btnOpenPhoneLog")) $("btnOpenPhoneLog").addEventListener("click", openModal);
  if ($("btnTopPhoneLog")) $("btnTopPhoneLog").addEventListener("click", openModal);
  if ($("btnClosePhoneLog")) $("btnClosePhoneLog").addEventListener("click", () => $("phoneLogModal").classList.add("hidden"));
  if ($("phoneLogModal")) {
    $("phoneLogModal").addEventListener("click", (e) => {
      if (e.target.id === "phoneLogModal") $("phoneLogModal").classList.add("hidden");
    });
  }
  if ($("btnSimRecordLog")) $("btnSimRecordLog").addEventListener("click", () => toggleSimDatalog(true));
  if ($("plBtnRec")) $("plBtnRec").addEventListener("click", () => toggleSimDatalog(true));
  if ($("plBtnWot")) {
    $("plBtnWot").addEventListener("click", () => {
      if (!simLogger.recording) toggleSimDatalog(true);
      state.sim.triggerTree("pro");
      document.querySelectorAll(".sim-mode-btn").forEach((b) => b.classList.toggle("active", b.dataset.sim === "drag"));
      showToast("🏁 WOT Pull + 20Hz Log Started! Watch RPM, Boost, AFR & 0-60/60-130 live!");
    });
  }
  if ($("plBtnLean")) {
    $("plBtnLean").addEventListener("click", () => {
      state.sim.triggerFault("lean", 3500);
      showToast("⚠️ Injected LEAN AFR Spike Under Boost — Watch Graph & Black Box Turn RED!");
    });
  }
  if ($("plBtnReset")) {
    $("plBtnReset").addEventListener("click", () => {
      state.sim.resetPeaks();
      simLogger.csvRows = [];
      simLogger.slips = [];
      simLogger.lastSlipSig = "";
      if ($("plCsvStream")) $("plCsvStream").textContent = simLogger.csvHeader + "\n(Cleared — click Start 20Hz Log or Run WOT Pull!)";
      if ($("plCsvMeta")) $("plCsvMeta").textContent = "/termx_sim.csv · 0 rows (0.0 KB)";
      if ($("plSlipsList")) $("plSlipsList").innerHTML = "Cleared — click <b>🏁 Run WOT Pull + Tree!</b> to record a fresh pass!";
      syncSimLogButtons();
      showToast("Reset Peaks, Drag Slips & CSV Buffer!");
    });
  }
  if ($("plBtnDownloadCsv")) {
    $("plBtnDownloadCsv").addEventListener("click", () => {
      // If user hasn't recorded yet, snapshot the rolling ring buffer so download always works!
      let rows = simLogger.csvRows;
      if (!rows.length && simLogger.ring.length) {
        const t0 = simLogger.ring[0].t;
        rows = simLogger.ring.map((s) =>
          `${Math.round(s.t - t0)},${s.rpm.toFixed(0)},${s.boost.toFixed(2)},${s.afr.toFixed(2)},12.40,${s.oil.toFixed(1)},62.0,190.0,118.0,178.0,22.0,0.0,50.0,${s.vss.toFixed(1)},3,14.20`
        );
      }
      const csv = simLogger.csvHeader + "\n" + rows.join("\n") + "\n";
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `termx_holley_datalog_${Date.now()}.csv`;
      a.click();
      showToast(`Downloaded real ESP32 format CSV (${rows.length} rows)! Open in Excel or MegaLogViewer!`);
    });
  }
  const cv = $("plGraphCanvas");
  if (cv) {
    const updateHover = (clientX) => {
      const rect = cv.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      simLogger.hoverIdx = Math.round(frac * Math.max(0, simLogger.ring.length - 1));
      drawPhoneLogGraph();
    };
    cv.addEventListener("mousemove", (e) => updateHover(e.clientX));
    cv.addEventListener("mouseleave", () => {
      simLogger.hoverIdx = -1;
      if ($("plGraphReadout")) $("plGraphReadout").textContent = "Hover graph to inspect exact RPM / Boost / AFR / Oil";
    });
    cv.addEventListener("touchmove", (e) => {
      if (e.touches[0]) updateHover(e.touches[0].clientX);
    }, { passive: true });
  }
}

initPhoneLogSimulator();

function initWelcomeSplash() {
  const overlay = $("welcomeOverlay");
  const okBtn = $("btnWelcomeOk");
  if (!overlay || !okBtn) return;

  let dismissed = false;
  try {
    dismissed = sessionStorage.getItem("termx_welcome_ok") === "1";
  } catch (e) {}

  if (!dismissed) {
    overlay.classList.remove("hidden");
  }

  okBtn.addEventListener("click", () => {
    overlay.classList.add("hidden");
    try {
      sessionStorage.setItem("termx_welcome_ok", "1");
    } catch (e) {}
  });
}

function initMobileChrome() {
  const header = $("topHeader");
  const menuBtn = $("btnMobileMenu");
  const tplBtn = $("btnMobileTemplates");
  const designer = $("tab-designer");

  if (tplBtn && $("btnOpenTemplates")) {
    tplBtn.addEventListener("click", () => $("btnOpenTemplates").click());
  }

  if (menuBtn && header) {
    menuBtn.addEventListener("click", () => {
      const open = header.classList.toggle("mobile-drawer-open");
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
      menuBtn.textContent = open ? "✕ Close" : "☰ Tools";
    });
    // Auto-close the tools drawer after tapping an action button on mobile
    header.querySelectorAll(".top-actions .btn").forEach((b) => {
      b.addEventListener("click", () => {
        if (window.innerWidth <= 960 && header.classList.contains("mobile-drawer-open")) {
          header.classList.remove("mobile-drawer-open");
          menuBtn.setAttribute("aria-expanded", "false");
          menuBtn.textContent = "☰ Tools";
        }
      });
    });
  }

  // Mobile Tab 1 clean 3-pill panel switcher (Sim / Edit Gauge / Add & Pages)
  const panelBtns = document.querySelectorAll("#mobileDesignerBar [data-mobpanel]");
  const panelClasses = {
    sim: "mob-show-sim",
    inspect: "mob-show-inspect",
    palette: "mob-show-palette",
  };
  panelBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!designer) return;
      const target = btn.dataset.mobpanel;
      const cls = panelClasses[target];
      const wasActive = designer.classList.contains(cls);
      Object.values(panelClasses).forEach((c) => designer.classList.remove(c));
      panelBtns.forEach((b) => b.classList.remove("active"));
      if (!wasActive) {
        designer.classList.add(cls);
        btn.classList.add("active");
      }
    });
  });
}

initWelcomeSplash();
initMobileChrome();
init();
