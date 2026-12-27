/* ==========================================================================
   ClassGuard / 教室状态巡检器 v4.0 Interactive Application Engine
   ========================================================================== */
(function () {
  'use strict';

  /* ================= 1. CANONICAL DATA & STATE ================= */
  const CLASSES_13 = [
    { code: 'door_open', cn: '门未关', group: 'alert', v4: false, pair: 'door_closed', conf: 86, zone: 'door', desc: '识别教室前后门开启状态，与闭合态按「互斥容差」去重防双框。' },
    { code: 'door_closed', cn: '门已关', group: 'ok', v4: false, pair: 'door_open', conf: 96, zone: 'door', desc: '确认门体完全闭合，作为晚自习清场正常态依据。' },
    { code: 'window_open', cn: '窗未关', group: 'alert', v4: false, pair: 'window_closed', conf: 84, zone: 'window', desc: '识别推拉/平开窗开启缝隙，防范夜间雨雪与能源流失。' },
    { code: 'window_closed', cn: '窗已关', group: 'ok', v4: false, pair: 'window_open', conf: 95, zone: 'window', desc: '确认走廊及外墙窗户处于闭合锁定态。' },
    { code: 'light_on', cn: '照明灯未关', group: 'alert', v4: false, pair: 'light_off', conf: 93, zone: 'light', desc: '识别吸顶灯/日光灯管点亮发光区域，支持强弱光与夜间场景。' },
    { code: 'light_off', cn: '照明灯已关', group: 'ok', v4: false, pair: 'light_on', conf: 98, zone: 'light', desc: '识别熄灭态灯具，避免自然反光误判为未关灯。' },
    { code: 'projector_on', cn: '投影仪未关', group: 'alert', v4: true, pair: 'projector_off', conf: 92, zone: 'projector', desc: '识别投影机镜头发光或运行指示态，防止灯泡长时间空烧。' },
    { code: 'projector_off', cn: '投影仪已关', group: 'ok', v4: true, pair: 'projector_on', conf: 95, zone: 'projector', desc: '确认投影设备处于断电待机/关闭状态。' },
    { code: 'screen_on', cn: '幕布/大屏未关', group: 'alert', v4: true, pair: 'screen_off', conf: 89, zone: 'screen', desc: '识别电子大屏亮屏或电动投影幕布下放展开状态，联动投影巡查。' },
    { code: 'screen_off', cn: '幕布/大屏已关', group: 'ok', v4: true, pair: 'screen_on', conf: 96, zone: 'screen', desc: '确认大屏熄屏或幕布收纳归位至顶盒内。' },
    { code: 'ac_on', cn: '空调未关', group: 'alert', v4: true, pair: 'ac_off', conf: 90, zone: 'ac', desc: '识别柜机/挂机导风板开启与运行状态，高功耗重点告警项。' },
    { code: 'ac_off', cn: '空调已关', group: 'ok', v4: true, pair: 'ac_on', conf: 97, zone: 'ac', desc: '确认空调导风板闭合及关机状态。' },
    { code: 'fan', cn: '风扇运行中', group: 'alert', v4: true, pair: '4帧旋转光流确认', conf: 91, zone: 'fan', desc: '在风扇 ROI 内连续抽样 4 帧校验周期旋转光流，屏蔽路人经过与窗帘飘动干扰。' }
  ];

  const RTSP_TEMPLATES = {
    hik: { name: '海康威视', suffix: '/Streaming/Channels/101', preview: 'rtsp://admin:***@10.20.<floor>.<id>:554/Streaming/Channels/101' },
    dahua: { name: '大华技术', suffix: '/cam/realmonitor?channel=1&subtype=0', preview: 'rtsp://admin:***@10.20.<floor>.<id>:554/cam/realmonitor?channel=1&subtype=0' },
    uniview: { name: '宇视科技', suffix: '/media/video1', preview: 'rtsp://admin:***@10.20.<floor>.<id>:554/media/video1' }
  };

  function makeInitialRooms() {
    const brands = ['hik', 'dahua', 'uniview'];
    const floors = [4, 3, 2, 1];
    const list = [];
    floors.forEach((f) => {
      for (let i = 1; i <= 6; i++) {
        const id = `A${f}0${i}`;
        const brand = brands[(f + i) % 3];
        let devices = [
          { id: 'door', code: 'door_closed', cn: '前门已关', conf: 96, status: 'ok', zone: 'door' },
          { id: 'window', code: 'window_closed', cn: '外窗已关', conf: 95, status: 'ok', zone: 'window' },
          { id: 'light', code: 'light_off', cn: '照明灯已关', conf: 98, status: 'ok', zone: 'light' },
          { id: 'projector', code: 'projector_off', cn: '投影仪已关', conf: 95, status: 'ok', zone: 'projector' },
          { id: 'ac', code: 'ac_off', cn: '空调已关', conf: 97, status: 'ok', zone: 'ac' }
        ];
        let duration = '正常巡检';

        if (id === 'A301') {
          duration = '持续 14s · 已留证';
          devices = [
            { id: 'door', code: 'door_open', cn: '门未关', conf: 86, status: 'alert', zone: 'door' },
            { id: 'light', code: 'light_on', cn: '照明灯未关（4 处）', conf: 93, status: 'alert', zone: 'light' },
            { id: 'fan', code: 'fan', cn: '风扇未关（4 帧光流确认）', conf: 91, status: 'alert', zone: 'fan', opticalFlow: true },
            { id: 'window', code: 'window_closed', cn: '外窗已关', conf: 95, status: 'ok', zone: 'window' },
            { id: 'projector', code: 'projector_off', cn: '投影仪已关', conf: 94, status: 'ok', zone: 'projector' },
            { id: 'ac', code: 'ac_off', cn: '空调已关', conf: 97, status: 'ok', zone: 'ac' }
          ];
        } else if (id === 'A205') {
          duration = '持续 42s · 已推值班群';
          devices = [
            { id: 'projector', code: 'projector_on', cn: '投影仪未关', conf: 92, status: 'alert', zone: 'projector' },
            { id: 'screen', code: 'screen_on', cn: '电动幕布未收', conf: 89, status: 'alert', zone: 'screen' },
            { id: 'window', code: 'window_open', cn: '外窗未关', conf: 84, status: 'alert', zone: 'window' },
            { id: 'door', code: 'door_closed', cn: '前门已关', conf: 96, status: 'ok', zone: 'door' },
            { id: 'light', code: 'light_off', cn: '照明灯已关', conf: 98, status: 'ok', zone: 'light' },
            { id: 'ac', code: 'ac_off', cn: '空调已关', conf: 95, status: 'ok', zone: 'ac' }
          ];
        } else if (id === 'A102') {
          duration = '持续 28s · 高功耗告警';
          devices = [
            { id: 'ac', code: 'ac_on', cn: '柜式空调未关', conf: 90, status: 'alert', zone: 'ac' },
            { id: 'light', code: 'light_on', cn: '照明灯未关', conf: 88, status: 'alert', zone: 'light' },
            { id: 'door', code: 'door_closed', cn: '前门已关', conf: 95, status: 'ok', zone: 'door' },
            { id: 'window', code: 'window_closed', cn: '外窗已关', conf: 94, status: 'ok', zone: 'window' },
            { id: 'projector', code: 'projector_off', cn: '投影仪已关', conf: 97, status: 'ok', zone: 'projector' }
          ];
        } else if (id === 'A404') {
          duration = '逆光临界 · 待复核';
          devices = [
            { id: 'fan', code: 'fan', cn: '疑似风扇转动（光流临界）', conf: 64, status: 'warn', zone: 'fan', opticalFlow: true },
            { id: 'door', code: 'door_closed', cn: '前门已关', conf: 96, status: 'ok', zone: 'door' },
            { id: 'window', code: 'window_closed', cn: '外窗已关', conf: 93, status: 'ok', zone: 'window' },
            { id: 'light', code: 'light_off', cn: '照明灯已关', conf: 97, status: 'ok', zone: 'light' },
            { id: 'ac', code: 'ac_off', cn: '空调已关', conf: 96, status: 'ok', zone: 'ac' }
          ];
        }

        list.push({
          id,
          floor: `${f}F`,
          floorNum: f,
          roomIdx: i,
          brand,
          ip: `10.20.${f}.10${i}`,
          duration,
          devices
        });
      }
    });
    return list;
  }

  const PHOTO_SAMPLES = [
    {
      name: 'A301_晚自习清场.jpg',
      room: 'A301',
      boxes: [
        { code: 'door_open', cn: '门未关', conf: 0.86, status: 'alert', zone: 'door' },
        { code: 'light_on', cn: '照明灯未关', conf: 0.93, status: 'alert', zone: 'light' },
        { code: 'fan', cn: '风扇运行中', conf: 0.91, status: 'alert', zone: 'fan' },
        { code: 'window_closed', cn: '窗已关', conf: 0.58, status: 'ok', zone: 'window' }
      ]
    },
    {
      name: 'A205_午休巡查.jpg',
      room: 'A205',
      boxes: [
        { code: 'projector_on', cn: '投影仪未关', conf: 0.92, status: 'alert', zone: 'projector' },
        { code: 'screen_on', cn: '幕布未收', conf: 0.89, status: 'alert', zone: 'screen' },
        { code: 'window_open', cn: '窗未关', conf: 0.72, status: 'alert', zone: 'window' }
      ]
    },
    {
      name: 'A102_放学后实拍.jpg',
      room: 'A102',
      boxes: [
        { code: 'ac_on', cn: '空调未关', conf: 0.90, status: 'alert', zone: 'ac' },
        { code: 'light_on', cn: '照明灯未关', conf: 0.88, status: 'alert', zone: 'light' },
        { code: 'door_closed', cn: '门已关', conf: 0.62, status: 'ok', zone: 'door' }
      ]
    },
    {
      name: 'A106_正常闭馆样本.jpg',
      room: 'A106',
      boxes: [
        { code: 'door_closed', cn: '门已关', conf: 0.96, status: 'ok', zone: 'door' },
        { code: 'light_off', cn: '照明灯已关', conf: 0.98, status: 'ok', zone: 'light' },
        { code: 'window_closed', cn: '窗已关', conf: 0.94, status: 'ok', zone: 'window' }
      ]
    }
  ];

  const VIDEO_EVENTS = [
    { sec: 6, time: '00:06', room: 'A301', label: '门未关 (door_open 87%)', zone: 'door', status: 'alert' },
    { sec: 18, time: '00:18', room: 'A301', label: '照明灯未关 (light_on 94%)', zone: 'light', status: 'alert' },
    { sec: 29, time: '00:29', room: 'A301', label: '风扇 4 帧光流旋转确认 (fan 91%)', zone: 'fan', status: 'alert' },
    { sec: 38, time: '00:38', room: 'A301', label: '巡检片段结束 · 已自动抓拍 3 张证据图', zone: 'window', status: 'ok' }
  ];

  const state = {
    theme: 'd1',
    activeView: 'overview',
    pluginMounted: true,
    selectedRoomId: 'A301',
    rooms: makeInitialRooms(),
    hardExampleCount: 12,
    cycleSec: '18.4',
    streamLive: true,
    showBoxes: true,
    showRoi: false,
    showFanZone: false,
    recordingLive: false,
    recSeconds: 0,
    recTimer: null,
    channelFloor: 'all',
    channelSearch: '',
    channelBrand: 'hik',
    auditFilter: 'all',
    auditLogs: [
      { id: 1, type: 'push', room: 'A301', time: '21:30:18', text: '二次复检通过：门未关、照明灯未关、风扇未关（4帧光流确认），已推送企微/钉钉值班群。' },
      { id: 2, type: 'push', room: 'A205', time: '21:29:50', text: '检出投影仪未关、电动幕布未收、外窗未关，已生成证据帧并通知本层管理员。' },
      { id: 3, type: 'confirm', room: 'A102', time: '21:28:12', text: '值班老师人工确认「柜式空调未关」「照明灯未关」，已派员前往关闭。' },
      { id: 4, type: 'hard', room: 'A404', time: '21:15:04', text: '逆光窗玻璃反光样本已标记误报并自动收入难例样本库（供微调迭代）。' }
    ],
    photoIndex: 0,
    photoSamples: PHOTO_SAMPLES.slice(),
    photoEngine: 'pt',
    photoConf: 0.50,
    photoMutex: 0.15,
    photoImgSize: 640,
    videoMode: 'file',
    videoClipIdx: 0,
    videoSec: 18,
    videoPlaying: false,
    videoTimer: null,
    videoRec: false,
    matrixFilter: 'all',
    matrixScenario: 'night',
    matrixActiveCode: 'door_open',
    mobileMode: 'lan',
    isSweeping: false,
    isScanning: false
  };

  /* ================= 2. HELPERS ================= */
  const $ = (id) => document.getElementById(id);

  function nowTimeStr() {
    const d = new Date();
    return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('globalToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(okMsg)).catch(() => fallbackCopy(text, okMsg));
    } else {
      fallbackCopy(text, okMsg);
    }
  }
  function fallbackCopy(text, okMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (_) {}
    document.body.removeChild(ta);
    showToast(okMsg);
  }

  function getRoomStatus(room) {
    const hasAlert = room.devices.some((d) => d.status === 'alert' || d.status === 'confirmed');
    if (hasAlert) return 'alert';
    const hasWarn = room.devices.some((d) => d.status === 'warn');
    if (hasWarn) return 'warn';
    return 'ok';
  }

  function getRoomAbnormalSummary(room) {
    const issues = room.devices.filter((d) => d.status === 'alert' || d.status === 'confirmed' || d.status === 'warn');
    if (!issues.length) return '全部设备已关闭 · 正常';
    return issues.map((d) => d.cn.replace(/（.*?）/g, '')).join(' · ');
  }

  function getRoomById(id) {
    return state.rooms.find((r) => r.id === id) || state.rooms[0];
  }

  function computeMetrics() {
    let alertCount = 0;
    let warnCount = 0;
    let okCount = 0;
    state.rooms.forEach((r) => {
      const st = getRoomStatus(r);
      if (st === 'alert') alertCount++;
      else if (st === 'warn') warnCount++;
      else okCount++;
    });
    return { alertCount, warnCount, okCount };
  }

  /* ================= 3. THEME SWITCHER (D1 / D2 / D3) ================= */
  function applyTheme(themeKey) {
    state.theme = themeKey;
    document.documentElement.setAttribute('data-theme', themeKey);
    document.querySelectorAll('[data-theme-trigger]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-theme-trigger') === themeKey);
    });
  }

  /* ================= 4. DYNAMIC CLASSROOM SVG RENDERER ================= */
  // Carefully spaced coordinates + explicit non-overlapping label anchors inside viewBox 0..640 x 0..360
  const ZONES = {
    door:      { x: 34,  y: 132, w: 72,  h: 184, tagPos: 'top'    },
    projector: { x: 150, y: 42,  w: 84,  h: 36,  tagPos: 'top'    },
    screen:    { x: 158, y: 132, w: 184, h: 106, tagPos: 'bottom' },
    light:     { x: 278, y: 40,  w: 164, h: 28,  tagPos: 'top'    },
    fan:       { x: 492, y: 42,  w: 112, h: 52,  tagPos: 'top'    },
    ac:        { x: 364, y: 142, w: 66,  h: 150, tagPos: 'bottom' },
    window:    { x: 468, y: 132, w: 138, h: 112, tagPos: 'bottom' }
  };

  function calcSvgLabelWidth(text) {
    const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
    return Math.max(74, Math.ceil(cjk * 12.2 + (text.length - cjk) * 7.1 + 16));
  }

  function renderClassroomSVG(opts) {
    const {
      boxes = [],
      showBoxes = true,
      showRoi = false,
      showFanZone = false,
      highlightZone = null,
      roomLabel = 'A301'
    } = opts;

    const isLightOn = boxes.some((b) => b.code === 'light_on' && (b.status === 'alert' || b.status === 'confirmed'));
    const isDoorOpen = boxes.some((b) => b.code === 'door_open' && (b.status === 'alert' || b.status === 'confirmed'));
    const isWinOpen = boxes.some((b) => b.code === 'window_open' && (b.status === 'alert' || b.status === 'confirmed'));
    const isProjOn = boxes.some((b) => b.code === 'projector_on' && (b.status === 'alert' || b.status === 'confirmed'));
    const isScreenOn = boxes.some((b) => b.code === 'screen_on' && (b.status === 'alert' || b.status === 'confirmed'));
    const isAcOn = boxes.some((b) => b.code === 'ac_on' && (b.status === 'alert' || b.status === 'confirmed'));
    const isFanSpin = boxes.some((b) => b.code === 'fan' && (b.status === 'alert' || b.status === 'confirmed' || b.status === 'warn'));

    const wallFill = isLightOn ? '#1E293B' : '#131B29';
    const floorFill = isLightOn ? '#273449' : '#1A2436';

    let overlayBoxes = '';
    if (showBoxes) {
      boxes.forEach((b) => {
        const z = ZONES[b.zone];
        if (!z) return;
        const isHi = highlightZone ? highlightZone === b.zone : false;
        const dimmed = highlightZone && !isHi ? 0.24 : 1;
        const color =
          b.status === 'alert' || b.status === 'confirmed'
            ? '#FF3B5C'
            : b.status === 'warn'
              ? '#F59E0B'
              : b.status === 'fp'
                ? '#94A3B8'
                : '#10B981';
        const pct = b.conf > 1 ? Math.round(b.conf) : Math.round(b.conf * 100);
        const cleanName = b.cn.replace(/（.*?）/g, '');
        const label = `${cleanName} ${pct}%`;
        const tagW = calcSvgLabelWidth(label);
        const tagX = Math.max(6, Math.min(z.x, 634 - tagW));
        const tagY = z.tagPos === 'bottom' ? Math.min(334, z.y + z.h + 5) : Math.max(8, z.y - 24);
        overlayBoxes += `
          <g opacity="${dimmed}">
            <rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="4" fill="${color}" fill-opacity="${isHi ? '0.18' : '0.07'}" stroke="${color}" stroke-width="${isHi ? '3.2' : '2.2'}" />
            <rect x="${tagX}" y="${tagY}" width="${tagW}" height="21" rx="4" fill="${color}" />
            <text x="${tagX + 7}" y="${tagY + 14.5}" fill="#FFFFFF" font-size="11.5" font-weight="700">${label}</text>
          </g>`;
      });
    }

    const roiSvg = showRoi
      ? `<polygon points="24,118 616,112 622,332 22,332" fill="rgba(45,212,191,0.08)" stroke="#2DD4BF" stroke-width="2" stroke-dasharray="7 5" />
         <rect x="28" y="334" width="118" height="20" rx="4" fill="rgba(13,148,136,0.92)" />
         <text x="36" y="348" fill="#FFFFFF" font-size="10.5" font-weight="700">ROI 有效监测区</text>`
      : '';

    const fanFlowSvg = (showFanZone || (isFanSpin && showBoxes))
      ? `<g>
          <ellipse cx="548" cy="68" rx="48" ry="20" fill="rgba(45,212,191,0.12)" stroke="#2DD4BF" stroke-width="1.6" stroke-dasharray="5 4" />
          <text x="498" y="107" fill="#5EEAD4" font-size="10.5" font-weight="700">↻ 4帧旋转光流追踪</text>
        </g>`
      : '';

    return `
      <svg viewBox="0 0 640 360" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style="display:block;max-height:100%">
        <defs>
          <radialGradient id="lightGlow-${roomLabel}" cx="55%" cy="18%" r="58%">
            <stop offset="0%" stop-color="#FEF08A" stop-opacity="${isLightOn ? '0.26' : '0'}" />
            <stop offset="100%" stop-color="#FEF08A" stop-opacity="0" />
          </radialGradient>
        </defs>
        <rect width="640" height="360" fill="${wallFill}" />
        <rect width="640" height="360" fill="url(#lightGlow-${roomLabel})" />
        <polygon points="0,288 640,288 640,360 0,360" fill="${floorFill}" />
        <line x1="0" y1="288" x2="640" y2="288" stroke="#334155" stroke-width="1.5" />

        <!-- Door -->
        <rect x="38" y="135" width="64" height="178" fill="${isDoorOpen ? '#0B1220' : '#2E3B52'}" stroke="#475569" stroke-width="2" />
        ${isDoorOpen
          ? `<polygon points="38,135 76,147 76,300 38,313" fill="#3B4D6B" stroke="#64748B" stroke-width="1.5" />`
          : `<circle cx="91" cy="226" r="3.5" fill="#94A3B8" />`}

        <!-- Projector (ceiling mount) -->
        <line x1="192" y1="0" x2="192" y2="48" stroke="#475569" stroke-width="3" />
        <rect x="160" y="48" width="64" height="24" rx="4" fill="#334155" stroke="#64748B" stroke-width="1.5" />
        <circle cx="210" cy="60" r="5" fill="${isProjOn ? '#38BDF8' : '#1E293B'}" />
        ${isProjOn ? `<polygon points="210,60 335,134 166,134" fill="#38BDF8" opacity="0.14" />` : ''}

        <!-- Smart Screen / Blackboard -->
        <rect x="162" y="136" width="176" height="98" rx="3" fill="${isScreenOn ? '#1D4ED8' : '#142922'}" stroke="#3B554D" stroke-width="2" />
        ${isScreenOn ? `<rect x="172" y="146" width="156" height="78" rx="2" fill="#60A5FA" opacity="0.28" /><rect x="184" y="160" width="84" height="8" rx="3" fill="#E0F2FE" opacity="0.85" /><rect x="184" y="176" width="122" height="6" rx="3" fill="#BAE6FD" opacity="0.55" />` : ''}

        <!-- Ceiling Light -->
        <rect x="286" y="48" width="148" height="12" rx="6" fill="${isLightOn ? '#FEF08A' : '#334155'}" />

        <!-- Standing AC Unit -->
        <rect x="368" y="146" width="58" height="142" rx="6" fill="#CBD5E1" opacity="0.88" stroke="#94A3B8" stroke-width="1.5" />
        <rect x="376" y="158" width="42" height="20" rx="3" fill="${isAcOn ? '#0EA5E9' : '#475569'}" />
        <circle cx="414" cy="190" r="3" fill="${isAcOn ? '#10B981' : '#64748B'}" />

        <!-- Classroom Window -->
        <rect x="472" y="136" width="130" height="104" rx="3" fill="#1E3A5F" stroke="#475569" stroke-width="2" />
        <line x1="537" y1="136" x2="537" y2="240" stroke="#64748B" stroke-width="2" />
        ${isWinOpen ? `<polygon points="537,136 596,148 596,228 537,240" fill="#38BDF8" opacity="0.22" stroke="#93C5FD" stroke-width="1.5" />` : ''}

        <!-- Ceiling Fan -->
        <g transform="translate(548, 68)">
          <g class="${isFanSpin ? 'fan-blades-spin' : ''}">
            <line x1="-42" y1="-4" x2="42" y2="4" stroke="#E2E8F0" stroke-width="4" stroke-linecap="round" opacity="0.82" />
            <line x1="-14" y1="-20" x2="14" y2="20" stroke="#CBD5E1" stroke-width="4" stroke-linecap="round" opacity="0.72" />
          </g>
          <circle cx="0" cy="0" r="6" fill="#94A3B8" />
        </g>

        <!-- Classroom desks silhouette -->
        <rect x="128" y="298" width="106" height="20" rx="3" fill="#334155" opacity="0.65" />
        <rect x="268" y="298" width="106" height="20" rx="3" fill="#334155" opacity="0.65" />
        <rect x="408" y="298" width="106" height="20" rx="3" fill="#334155" opacity="0.65" />

        ${roiSvg}
        ${fanFlowSvg}
        ${overlayBoxes}
      </svg>`;
  }

  /* ================= 5. RENDERING ALL 6 SHOWCASE VIEWS ================= */
  function renderHeaderAndBadges() {
    const { alertCount, warnCount, okCount } = computeMetrics();
    const badge = $('railAbnormalBadge');
    badge.textContent = String(alertCount);
    badge.classList.toggle('zero', alertCount === 0);

    $('railLiveRoomTag').textContent = state.selectedRoomId;
    $('railAuditBadge').textContent = String(state.auditLogs.length);
    $('kpiAbnormalVal').textContent = String(alertCount);
    $('kpiWarnVal').textContent = String(warnCount);
    $('kpiHardCount').textContent = String(state.hardExampleCount);
    $('auditHardBadge').textContent = String(state.hardExampleCount);
    $('kpiCycleVal').innerHTML = `${state.cycleSec}<span style="font-size:13px">s</span>`;
    $('overviewOkBadge').textContent = `${okCount} 间正常`;
    $('overviewIssueCount').textContent = `共 ${alertCount + warnCount} 间待关注`;

    const alertCard = $('kpiAlertCard');
    const alertTag = $('kpiAlertTag');
    const alertRooms = state.rooms.filter((r) => getRoomStatus(r) === 'alert');
    const warnRooms = state.rooms.filter((r) => getRoomStatus(r) === 'warn');

    if (alertCount === 0) {
      alertCard.classList.remove('is-alert');
      alertTag.className = 'chip chip-ok';
      alertTag.textContent = '已全部清零';
      $('kpiAbnormalBreakdown').textContent = '全楼异常项已处理完毕';
      $('kpiAbnormalAction').textContent = '状态正常';
      $('kpiAbnormalAction').style.color = 'var(--ok-text)';
    } else {
      alertCard.classList.add('is-alert');
      alertTag.className = 'chip chip-alert';
      alertTag.textContent = '需处理';
      const activeCats = Array.from(new Set(alertRooms.flatMap((r) =>
        r.devices.filter((d) => d.status === 'alert' || d.status === 'confirmed').map((d) => d.zone)
      ))).map((z) => ({ door: '门', window: '窗', light: '灯', projector: '投影', screen: '幕布', ac: '空调', fan: '风扇' }[z] || z));
      $('kpiAbnormalBreakdown').textContent = activeCats.join(' · ') || '异常设备';
      $('kpiAbnormalAction').textContent = '已推值班群';
      $('kpiAbnormalAction').style.color = 'var(--alert-text)';
    }

    const warnTag = $('kpiWarnTag');
    if (warnCount === 0) {
      warnTag.className = 'chip chip-ok';
      warnTag.textContent = '复核清零';
      $('kpiWarnHint').textContent = '当前无临界待复核项';
      $('kpiWarnAction').textContent = '已清空';
      $('kpiWarnAction').style.color = 'var(--ok-text)';
    } else {
      warnTag.className = 'chip chip-warn';
      warnTag.textContent = '人工确认';
      $('kpiWarnHint').textContent = `${warnRooms[0].id} 光流/逆光临界`;
      $('kpiWarnAction').textContent = '点击复核';
      $('kpiWarnAction').style.color = 'var(--warn-text)';
    }

    $('wbModeChip').style.display = state.pluginMounted ? 'none' : 'inline-flex';
    syncMobileModalPreview();
  }

  function renderOverview() {
    // Priority abnormal rooms list
    const issues = state.rooms.filter((r) => getRoomStatus(r) !== 'ok');
    const listEl = $('overviewAlarmList');
    if (!issues.length) {
      listEl.innerHTML = `
        <div style="padding:36px 18px;text-align:center;color:var(--ok-text);background:var(--ok-soft);border:1px solid var(--ok-bd);border-radius:12px">
          <strong style="font-size:14px;display:block;margin-bottom:4px">本轮全校 24 间教室均已关闭</strong>
          <span style="font-size:12px;color:var(--ink-2)">无待处理异常项 · 随时可点击「立即全楼巡检」或切入单间查看</span>
        </div>`;
    } else {
      listEl.innerHTML = issues
        .map((r) => {
          const st = getRoomStatus(r);
          const isAlert = st === 'alert';
          const summary = getRoomAbnormalSummary(r);
          return `
            <div class="alarm-item ${isAlert ? 'urgent' : 'warn-row'}" data-open-room="${r.id}">
              <div class="mini-thumb">
                <svg viewBox="0 0 84 52" width="100%" height="100%">
                  <rect width="84" height="52" fill="#1E293B" />
                  <rect x="8" y="14" width="14" height="28" fill="#334155" stroke="${isAlert ? '#F43F5E' : '#F59E0B'}" stroke-width="1.8" />
                  <rect x="30" y="7" width="26" height="5" rx="2" fill="${isAlert ? '#FEF08A' : '#475569'}" stroke="${isAlert ? '#F43F5E' : 'none'}" stroke-width="1.2" />
                  <rect x="52" y="18" width="22" height="18" fill="#1E3A5F" stroke="${isAlert ? '#F43F5E' : '#F59E0B'}" stroke-width="1.4" />
                </svg>
              </div>
              <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                  <strong class="num" style="font-size:13px">${r.id} 教室</strong>
                  <span class="chip ${isAlert ? 'chip-alert' : 'chip-warn'}">${summary}</span>
                </div>
                <div style="font-size:11px;color:var(--ink-3)">${r.duration} · ${RTSP_TEMPLATES[r.brand].name} RTSP</div>
              </div>
              <button class="${isAlert ? 'wb-btn-brand' : 'wb-btn-soft'}" style="height:28px;padding:0 10px;font-size:11.5px" type="button">${isAlert ? '看直播' : '去复核'}</button>
            </div>`;
        })
        .join('');
    }

    // 4F -> 1F 24-room heatmap matrix
    const floors = ['4F', '3F', '2F', '1F'];
    $('floorMatrix').innerHTML = floors
      .map((fl) => {
        const rooms = state.rooms.filter((r) => r.floor === fl);
        return `
          <div class="floor-row">
            <span class="floor-label num">${fl}</span>
            <div class="floor-tiles">
              ${rooms
                .map((r) => {
                  const st = getRoomStatus(r);
                  const issueCnt = r.devices.filter((d) => d.status === 'alert' || d.status === 'confirmed' || d.status === 'warn').length;
                  const sub = st === 'ok' ? '正常' : st === 'warn' ? '待复核' : `${issueCnt} 项`;
                  return `
                    <button class="room-tile ${st}" data-open-room="${r.id}" title="${r.id} · ${getRoomAbnormalSummary(r)}" type="button">
                      <span class="num">${r.id}</span>
                      <span class="room-tile-sub">${sub}</span>
                    </button>`;
                })
                .join('')}
            </div>
          </div>`;
      })
      .join('');
  }

  function renderLiveView() {
    const room = getRoomById(state.selectedRoomId);
    const st = getRoomStatus(room);

    // Populate selector
    const sel = $('liveRoomSelect');
    if (sel.options.length !== state.rooms.length) {
      sel.innerHTML = state.rooms.map((r) => `<option value="${r.id}">${r.id} 教室 (${r.floor})</option>`).join('');
    }
    sel.value = room.id;

    const statusChip = $('liveRoomStatusChip');
    const hudRight = $('liveHudRight');
    if (st === 'alert') {
      statusChip.className = 'chip chip-alert';
      statusChip.textContent = '异常告警';
      hudRight.className = 'hud-pill-right is-alert';
      hudRight.textContent = state.recordingLive ? `● REC 00:${String(state.recSeconds).padStart(2, '0')}` : room.duration;
    } else if (st === 'warn') {
      statusChip.className = 'chip chip-warn';
      statusChip.textContent = '待人工复核';
      hudRight.className = 'hud-pill-right is-warn';
      hudRight.textContent = state.recordingLive ? `● REC 00:${String(state.recSeconds).padStart(2, '0')}` : room.duration;
    } else {
      statusChip.className = 'chip chip-ok';
      statusChip.textContent = '全部关闭正常';
      hudRight.className = 'hud-pill-right is-ok';
      hudRight.textContent = state.recordingLive ? `● REC 00:${String(state.recSeconds).padStart(2, '0')}` : '全设备正常';
    }

    $('liveRoomSummary').textContent = getRoomAbnormalSummary(room);
    $('liveStreamMeta').textContent = state.streamLive
      ? `RTSP H.265 1080P · ${RTSP_TEMPLATES[room.brand].name} · 0.68 Mbps`
      : 'RTSP 已按需断流 · 0.00 Mbps';

    $('streamPausedOverlay').style.display = state.streamLive ? 'none' : 'flex';
    $('btnToggleStream').textContent = state.streamLive ? '停止直播省带宽' : '重新按需拉流';
    $('btnToggleBoxes').classList.toggle('active-toggle', state.showBoxes);
    $('btnToggleRoi').classList.toggle('active-toggle', state.showRoi);
    $('btnToggleFanZone').classList.toggle('active-toggle', state.showFanZone);
    $('btnRecordMp4').textContent = state.recordingLive ? `停止录制 (${state.recSeconds}s)` : '录制 MP4';
    $('btnRecordMp4').className = state.recordingLive ? 'wb-btn-danger' : 'wb-btn-soft';

    $('liveSvgContainer').innerHTML = renderClassroomSVG({
      boxes: room.devices.filter((d) => d.status !== 'fp'),
      showBoxes: state.showBoxes,
      showRoi: state.showRoi,
      showFanZone: state.showFanZone,
      roomLabel: `live-${room.id}`
    });

    const abnormalCnt = room.devices.filter((d) => d.status === 'alert' || d.status === 'confirmed' || d.status === 'warn').length;
    const okCnt = room.devices.length - abnormalCnt;
    $('liveDeviceCountChip').textContent = `${abnormalCnt} 异常 · ${okCnt} 正常`;

    $('liveDeviceStack').innerHTML = room.devices
      .map((d, idx) => {
        const isIssue = d.status === 'alert' || d.status === 'confirmed' || d.status === 'warn';
        const stateCls = d.status === 'confirmed' || d.status === 'alert' ? 'state-alert' : d.status === 'warn' ? 'state-warn' : d.status === 'fp' ? 'state-fp' : 'state-ok';
        const badgeText =
          d.status === 'confirmed' ? '已确认异常'
            : d.status === 'alert' ? `${d.conf}%`
              : d.status === 'warn' ? `待复核 ${d.conf}%`
                : d.status === 'fp' ? '误报 · 已入难例库'
                  : `正常 ${d.conf}%`;
        return `
          <div class="dev-item ${stateCls}">
            <div class="dev-head">
              <div>
                <strong style="font-size:12.5px">${d.cn}</strong>
                <div class="num" style="font-size:10.5px;color:var(--ink-3)">${d.code}${d.opticalFlow ? ' · 4帧光流' : ''}</div>
              </div>
              <span class="num" style="font-size:11.5px;font-weight:800;color:${isIssue ? 'var(--alert-text)' : d.status === 'fp' ? 'var(--ink-3)' : 'var(--ok-text)'}">${badgeText}</span>
            </div>
            ${isIssue
              ? `<div class="dev-actions">
                  <button class="${d.status === 'confirmed' ? 'btn-confirm-hit' : ''}" data-dev-action="confirm" data-dev-idx="${idx}" type="button">${d.status === 'confirmed' ? '✓ 已确认异常' : '确认异常'}</button>
                  <button data-dev-action="fp" data-dev-idx="${idx}" type="button">标为误报</button>
                </div>`
              : ''}
          </div>`;
      })
      .join('');
  }

  function renderChannelsView() {
    const tpl = RTSP_TEMPLATES[state.channelBrand];
    $('rtspTemplatePreview').textContent = tpl.preview;
    const kw = state.channelSearch.trim().toLowerCase();
    const filtered = state.rooms.filter((r) => {
      if (state.channelFloor !== 'all' && r.floor !== state.channelFloor) return false;
      if (kw && !r.id.toLowerCase().includes(kw)) return false;
      return true;
    });

    $('channelTableBody').innerHTML = filtered
      .map((r) => {
        const st = getRoomStatus(r);
        const stChip = st === 'alert' ? '<span class="chip chip-alert">异常</span>' : st === 'warn' ? '<span class="chip chip-warn">待复核</span>' : '<span class="chip chip-ok">正常</span>';
        return `
          <tr>
            <td><strong class="num">${r.id}</strong></td>
            <td class="num">${r.floor}</td>
            <td>${tpl.name}</td>
            <td class="num" style="font-size:11px;color:var(--ink-2)">rtsp://admin:***@${r.ip}:554${tpl.suffix}</td>
            <td class="num" style="font-size:11px">H.265 1080P · 0.67 Mbps</td>
            <td>${stChip}</td>
            <td>
              <div style="display:flex;gap:5px">
                <button class="wb-btn-soft" style="height:25px;padding:0 8px;font-size:11px" data-open-room="${r.id}" type="button">实时查看</button>
                <button class="wb-btn-soft" style="height:25px;padding:0 8px;font-size:11px" data-open-roi="${r.id}" type="button">配置 ROI</button>
              </div>
            </td>
          </tr>`;
      })
      .join('');
  }

  function renderAlertsView() {
    const list = state.auditFilter === 'all'
      ? state.auditLogs
      : state.auditLogs.filter((l) => l.type === state.auditFilter);

    $('auditFeedList').innerHTML = list
      .map((item) => {
        const badge =
          item.type === 'push' ? '<span class="chip chip-alert">机器人推送</span>'
            : item.type === 'confirm' ? '<span class="chip chip-brand">人工确认</span>'
              : '<span class="chip chip-warn">难例库回流</span>';
        return `
          <div class="audit-row">
            <div style="display:flex;flex-direction:column;gap:4px">
              <div style="display:flex;align-items:center;gap:7px">
                ${badge}
                <button class="num" data-open-room="${item.room}" style="font-weight:800;color:var(--brand);font-size:12px" type="button">${item.room} 教室 ↗</button>
                <span class="num" style="font-size:11px;color:var(--ink-4)">${item.time}</span>
              </div>
              <div style="font-size:12px;color:var(--ink-2);line-height:1.5">${item.text}</div>
            </div>
          </div>`;
      })
      .join('');
  }

  function renderPhotoLabView() {
    const sample = state.photoSamples[state.photoIndex] || state.photoSamples[0];
    $('photoSampleList').innerHTML = state.photoSamples
      .map((s, i) => {
        const alerts = s.boxes.filter((b) => b.status === 'alert' && b.conf >= state.photoConf).length;
        return `
          <button class="sample-card ${i === state.photoIndex ? 'active' : ''}" data-photo-idx="${i}" type="button">
            <strong class="num" style="font-size:11.5px;text-align:left">${s.name}</strong>
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--ink-3)">
              <span>${s.room}</span>
              <span class="chip ${alerts ? 'chip-alert' : 'chip-ok'}" style="font-size:10px;padding:1px 6px">${alerts ? `${alerts} 异常` : '正常'}</span>
            </div>
          </button>`;
      })
      .join('');

    const visibleBoxes = sample.boxes.filter((b) => b.conf >= state.photoConf);
    const alertBoxes = visibleBoxes.filter((b) => b.status === 'alert');
    const maxConf = visibleBoxes.length ? Math.max(...visibleBoxes.map((b) => b.conf)).toFixed(2) : '0.00';

    $('photoCurrentTitle').textContent = `${sample.name}（推理尺寸 ${state.photoImgSize} · 互斥容差 ${state.photoMutex.toFixed(2)}）`;
    $('photoDetectStats').textContent = `当前阈值 ≥ ${state.photoConf.toFixed(2)} 检出 ${alertBoxes.length} 项异常 / 共 ${visibleBoxes.length} 框`;
    $('photoCanvasBox').innerHTML = renderClassroomSVG({
      boxes: visibleBoxes,
      showBoxes: true,
      roomLabel: `photo-${sample.room}`
    });

    const engFile = state.photoEngine === 'pt' ? 'best.pt' : 'best.onnx';
    const itemsStr = alertBoxes.length ? alertBoxes.map((b) => b.code).join('|') : 'NONE';
    $('photoCsvPreview').textContent = `CSV 预览: ${sample.name},${sample.room},${alertBoxes.length ? 'ABNORMAL' : 'OK'},${itemsStr},${maxConf},${engFile}`;
  }

  function renderVideoLabView() {
    const isCam = state.videoMode === 'cam';
    const sec = state.videoSec;
    const clips = isCam
      ? ['DroidCam 手机无线摄像头 (1080P)', 'USB 教室外接摄像头 (0)']
      : ['A301_巡逻实拍_00m42s.mp4', '教学楼走廊_DroidCam实录_00m42s.mp4'];
    $('videoSourceBadge').textContent = clips[state.videoClipIdx % clips.length];
    $('videoHudLabel').textContent = isCam ? '实时视频流检测 · 30 FPS · 11 ms' : '离线视频时间轴逐帧检测 · 30 FPS';
    $('videoHudTime').textContent = state.videoRec ? '● REC 录制中' : `00:${String(sec).padStart(2, '0')} / 00:42`;
    $('videoTimeline').value = String(sec);
    $('btnVideoPlay').textContent = state.videoPlaying ? '⏸ 暂停巡检' : '▶ 播放巡检';
    $('btnVideoRec').textContent = state.videoRec ? '停止录制 MP4' : '开始录制 MP4';
    $('btnVideoRec').className = state.videoRec ? 'wb-btn-danger' : 'wb-btn-soft';

    $('videoTimeline').style.display = isCam ? 'none' : 'block';
    $('videoTimelineHint').textContent = isCam
      ? '实时视频流已接入 · 支持边检边录 MP4 与证据帧抓拍'
      : '异常关键帧：00:06 门未关 · 00:18 灯未关 · 00:29 风扇 4 帧确认';
    $('btnVideoPlay').style.display = isCam ? 'none' : 'inline-flex';

    const activeBoxes = [];
    if (isCam || sec >= 4) activeBoxes.push({ code: 'door_open', cn: '门未关', conf: 87, status: 'alert', zone: 'door' });
    if (isCam || sec >= 16) activeBoxes.push({ code: 'light_on', cn: '照明灯未关', conf: 94, status: 'alert', zone: 'light' });
    if (isCam || sec >= 27) activeBoxes.push({ code: 'fan', cn: '风扇运行中', conf: 91, status: 'alert', zone: 'fan' });
    if (!activeBoxes.length) activeBoxes.push({ code: 'window_closed', cn: '外窗已关', conf: 95, status: 'ok', zone: 'window' });

    $('videoSvgContainer').innerHTML = renderClassroomSVG({
      boxes: activeBoxes,
      showBoxes: true,
      showFanZone: isCam || sec >= 27,
      roomLabel: 'video-stage'
    });

    $('videoEventList').innerHTML = VIDEO_EVENTS.map((ev) => {
      const hit = sec >= ev.sec;
      return `
        <button class="sample-card ${hit ? 'active' : ''}" data-video-seek="${ev.sec}" type="button" style="text-align:left">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="num" style="font-weight:800;font-size:11.5px;color:var(--brand)">${ev.time}</span>
            <span class="chip ${ev.status === 'alert' ? 'chip-alert' : 'chip-ok'}" style="font-size:10px;padding:1px 6px">${hit ? '已触发' : '待检测'}</span>
          </div>
          <div style="font-size:11.5px;color:var(--ink-2)">${ev.label}</div>
        </button>`;
    }).join('');
  }

  function stopLiveRecording(notify) {
    if (!state.recordingLive) return;
    clearInterval(state.recTimer);
    state.recTimer = null;
    const savedSec = state.recSeconds;
    const savedRoom = state.selectedRoomId;
    state.recordingLive = false;
    state.recSeconds = 0;
    if (notify) showToast(`已自动停止并保存录像 evidence/${savedRoom}_alert.mp4（${savedSec}s）`);
  }

  function stopVideoPlayback() {
    if (!state.videoPlaying) return;
    clearInterval(state.videoTimer);
    state.videoTimer = null;
    state.videoPlaying = false;
  }

  function switchView(viewId) {
    if (!state.pluginMounted && (viewId === 'photos' || viewId === 'videos')) {
      viewId = 'overview';
    }
    if (state.activeView === 'live' && viewId !== 'live') stopLiveRecording(true);
    if (state.activeView === 'videos' && viewId !== 'videos') stopVideoPlayback();
    state.activeView = viewId;
    document.querySelectorAll('.app-view').forEach((v) => v.classList.remove('active'));
    const target = $(`view-${viewId}`);
    if (target) target.classList.add('active');
    document.querySelectorAll('.rail-item[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-view') === viewId);
    });

    const meta = {
      overview: ['全校教室状态总览', `A 栋教学楼 · 24 间教室后台分片轮巡中（本轮耗时 ${state.cycleSec}s）`],
      live: [`实时监控与复核 · ${state.selectedRoomId}`, '按需流畅直播 · 13 类设备状态检测（含 4 帧风扇光流确认）'],
      channels: ['教室通道管理（24 路）', '海康 / 大华 / 宇视 RTSP 模板与 ONVIF 一键扫描'],
      alerts: ['告警推送与审计日志', '企微 / 钉钉群机器人策略 · 二次复检与难例样本库回流'],
      photos: ['照片批量巡检（plugins/offline_lab）', '支持单图/整文件夹检测、实时置信度调节与 UTF-8 BOM results.csv 导出'],
      videos: ['视频与摄像头巡检（plugins/offline_lab）', '离线 MP4 时间轴检测 · USB 摄像头 / DroidCam 手机无线摄像头实测']
    };
    $('wbPageTitle').textContent = meta[viewId][0];
    $('wbPageSub').textContent = meta[viewId][1];

    renderHeaderAndBadges();
    if (viewId === 'overview') renderOverview();
    if (viewId === 'live') renderLiveView();
    if (viewId === 'channels') renderChannelsView();
    if (viewId === 'alerts') renderAlertsView();
    if (viewId === 'photos') renderPhotoLabView();
    if (viewId === 'videos') renderVideoLabView();
  }

  /* ================= 6. INTERACTIVE 13-CLASS MATRIX SECTION ================= */
  function renderClassMatrixSection() {
    const filtered = CLASSES_13.filter((c) => {
      if (state.matrixFilter === 'alert') return c.group === 'alert';
      if (state.matrixFilter === 'ok') return c.group === 'ok';
      if (state.matrixFilter === 'v4') return c.v4;
      return true;
    });

    if (!filtered.some((c) => c.code === state.matrixActiveCode) && filtered.length) {
      state.matrixActiveCode = filtered[0].code;
    }
    const activeObj = CLASSES_13.find((c) => c.code === state.matrixActiveCode) || CLASSES_13[0];

    $('classCardsGrid').innerHTML = filtered
      .map((c) => `
        <button class="class-chip-card ${c.code === activeObj.code ? 'active' : ''}" data-class-code="${c.code}" type="button">
          <div class="cc-top">
            <span class="cc-name">${c.cn}</span>
            <span class="chip ${c.group === 'alert' ? 'chip-alert' : 'chip-ok'}" style="font-size:10px;padding:1px 6px">${c.group === 'alert' ? '异常告警' : '正常关闭'}</span>
          </div>
          <div style="display:flex;align-items:center;gap:6px">
            <span class="cc-code">${c.code}</span>
            ${c.v4 ? '<span class="chip chip-brand" style="font-size:9.5px;padding:0 5px">v4.0</span>' : ''}
          </div>
          <div class="cc-desc">${c.desc}</div>
        </button>`)
      .join('');

    const stageBoxes =
      state.matrixScenario === 'night'
        ? [
            { code: 'door_open', cn: '门未关', conf: 86, status: 'alert', zone: 'door' },
            { code: 'window_open', cn: '窗未关', conf: 84, status: 'alert', zone: 'window' },
            { code: 'light_on', cn: '照明灯未关', conf: 93, status: 'alert', zone: 'light' },
            { code: 'projector_on', cn: '投影仪未关', conf: 92, status: 'alert', zone: 'projector' },
            { code: 'screen_on', cn: '幕布未收', conf: 89, status: 'alert', zone: 'screen' },
            { code: 'ac_on', cn: '空调未关', conf: 90, status: 'alert', zone: 'ac' },
            { code: 'fan', cn: '风扇运行中', conf: 91, status: 'alert', zone: 'fan' }
          ]
        : [
            { code: 'door_closed', cn: '门已关', conf: 96, status: 'ok', zone: 'door' },
            { code: 'window_closed', cn: '窗已关', conf: 95, status: 'ok', zone: 'window' },
            { code: 'light_off', cn: '照明灯已关', conf: 98, status: 'ok', zone: 'light' },
            { code: 'projector_off', cn: '投影仪已关', conf: 95, status: 'ok', zone: 'projector' },
            { code: 'screen_off', cn: '幕布已收', conf: 96, status: 'ok', zone: 'screen' },
            { code: 'ac_off', cn: '空调已关', conf: 97, status: 'ok', zone: 'ac' }
          ];

    $('matrixVisionStage').innerHTML = renderClassroomSVG({
      boxes: stageBoxes,
      showBoxes: true,
      showFanZone: activeObj.code === 'fan',
      highlightZone: activeObj.zone,
      roomLabel: 'matrix-stage'
    });

    $('matrixActiveCode').textContent = activeObj.code;
    $('matrixDetailTitle').textContent = `${activeObj.cn} (${activeObj.code}) · ${activeObj.group === 'alert' ? '异常告警态' : '正常关闭态'}`;
    $('matrixDetailDesc').textContent = activeObj.desc;
    const badgeEl = $('matrixDetailBadge');
    badgeEl.className = `chip ${activeObj.group === 'alert' ? 'chip-alert' : 'chip-ok'} num`;
    badgeEl.textContent = activeObj.code === 'fan' ? `核验机制: ${activeObj.pair}` : `互斥配对: ${activeObj.pair}`;
  }

  /* ================= 7. REAL EXPORTS & MOBILE SYNC ================= */
  function buildGroupSummaryText() {
    const { alertCount, warnCount } = computeMetrics();
    const alerts = state.rooms.filter((r) => getRoomStatus(r) === 'alert');
    const warns = state.rooms.filter((r) => getRoomStatus(r) === 'warn');
    const alertStr = alerts.length
      ? alerts.map((r) => `${r.id}(${getRoomAbnormalSummary(r)})`).join('、')
      : '无';
    const warnStr = warns.length
      ? `；疑似待复核 ${warnCount} 间：${warns.map((r) => `${r.id}(${getRoomAbnormalSummary(r)})`).join('、')}`
      : '';
    return `【教室状态巡检通报 ${nowTimeStr()}】A栋教学楼共巡检 24 间，在线 24/24（耗时 ${state.cycleSec}s）。异常 ${alertCount} 间：${alertStr}${warnStr}。请值班老师核查处理。`;
  }

  function exportOfflineHtmlReport() {
    const { alertCount, warnCount, okCount } = computeMetrics();
    const issueRooms = state.rooms.filter((r) => getRoomStatus(r) !== 'ok');
    const okRooms = state.rooms.filter((r) => getRoomStatus(r) === 'ok');
    const renderRows = (arr) => arr
      .map((r) => {
        const st = getRoomStatus(r);
        const stText = st === 'alert' ? '异常告警' : st === 'warn' ? '待人工复核' : '正常关闭';
        return `<tr><td>${r.id}</td><td>${r.floor}</td><td>${stText}</td><td>${getRoomAbnormalSummary(r)}</td></tr>`;
      })
      .join('');
    const issueSection = issueRooms.length
      ? `<h2>异常与待复核教室（置顶 · ${issueRooms.length} 间）</h2><table><thead><tr><th>教室</th><th>楼层</th><th>状态</th><th>设备明细</th></tr></thead><tbody>${renderRows(issueRooms)}</tbody></table>`
      : `<h2>异常与待复核教室</h2><p>本轮全校教室均已关闭，无待处理异常。</p>`;
    const okSection = `<details style="margin-top:20px"><summary style="cursor:pointer;font-weight:700;padding:10px 12px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;color:#047857">正常关闭教室（默认折叠 · 共 ${okCount} 间，点击展开）</summary><table><thead><tr><th>教室</th><th>楼层</th><th>状态</th><th>设备明细</th></tr></thead><tbody>${renderRows(okRooms)}</tbody></table></details>`;
    const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>教室状态离线巡检报告</title><style>body{font-family:"Microsoft YaHei",sans-serif;max-width:920px;margin:32px auto;padding:0 20px;color:#0f172a}h1{font-size:22px}h2{font-size:16px;margin-top:22px}table{width:100%;border-collapse:collapse;margin-top:10px}th,td{border:1px solid #e2e8f0;padding:8px 12px;text-align:left;font-size:13px}th{background:#f8fafc}</style></head><body><h1>教室状态巡检报告 · A栋教学楼</h1><p>生成时间：${new Date().toLocaleString('zh-CN')} ｜ 在线：24/24 ｜ 异常：${alertCount} 间 ｜ 待复核：${warnCount} 间 ｜ 正常：${okCount} 间</p>${issueSection}${okSection}</body></html>`;
    triggerDownload(html, 'classroom-inspection-report.html', 'text/html;charset=utf-8');
    showToast('已导出单文件离线 HTML 巡检报告（异常置顶、正常默认折叠）');
  }

  function exportPhotoCsv() {
    const header = 'filename,room,status,abnormal_items,max_conf,engine';
    const engFile = state.photoEngine === 'pt' ? 'best.pt' : 'best.onnx';
    const lines = state.photoSamples.map((s) => {
      const visible = s.boxes.filter((b) => b.conf >= state.photoConf);
      const ab = visible.filter((b) => b.status === 'alert');
      const maxC = visible.length ? Math.max(...visible.map((b) => b.conf)).toFixed(2) : '0.00';
      return `${s.name},${s.room},${ab.length ? 'ABNORMAL' : 'OK'},"${ab.map((b) => b.code).join('|') || 'NONE'}",${maxC},${engFile}`;
    });
    const csv = '\uFEFF' + [header, ...lines].join('\r\n');
    triggerDownload(csv, 'results.csv', 'text/csv;charset=utf-8');
    showToast('已导出 UTF-8 BOM 格式 results.csv（Excel 直接打开不乱码）');
  }

  function triggerDownload(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function syncMobileModalPreview() {
    const { alertCount } = computeMetrics();
    const elCount = $('phoneAbnormalCount');
    if (elCount) elCount.textContent = `${alertCount} 间`;
    const listEl = $('phoneIssueList');
    if (!listEl) return;
    const issues = state.rooms.filter((r) => getRoomStatus(r) !== 'ok');
    if (!issues.length) {
      listEl.innerHTML = `<div style="padding:16px 10px;text-align:center;font-size:12px;color:var(--ok-text);background:var(--ok-soft);border-radius:10px">全部教室已关闭，暂无异常</div>`;
    } else {
      listEl.innerHTML = issues
        .map((r) => {
          const st = getRoomStatus(r);
          return `
            <div style="background:#FFFFFF;border:1px solid ${st === 'alert' ? 'var(--alert-bd)' : 'var(--warn-bd)'};border-radius:10px;padding:8px 10px">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px">
                <strong class="num" style="font-size:12px">${r.id} 教室</strong>
                <span class="chip ${st === 'alert' ? 'chip-alert' : 'chip-warn'}" style="font-size:9.5px;padding:1px 6px">${st === 'alert' ? '异常' : '复核'}</span>
              </div>
              <div style="font-size:11px;color:var(--ink-2)">${getRoomAbnormalSummary(r)}</div>
            </div>`;
        })
        .join('');
    }
  }

  /* ================= 8. MODALS & GLOBAL EVENTS ================= */
  function openModal(id) {
    const m = $(id);
    if (!m) return;
    if (id === 'mobileModal') syncMobileModalPreview();
    m.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeModal(id) {
    const m = $(id);
    if (m) m.classList.remove('open');
    if (!document.querySelector('.modal-backdrop.open')) {
      document.body.style.overflow = '';
    }
  }

  function updateScrollSpy() {
    const navIds = ['top', 'showcase', 'features', 'classes', 'architecture', 'download', 'faq'];
    let current = 'top';
    for (const id of navIds) {
      const el = $(id);
      if (el && el.getBoundingClientRect().top <= 130) current = id;
    }
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40) {
      current = 'faq';
    }
    document.querySelectorAll('.nav-link[data-nav]').forEach((a) => {
      a.classList.toggle('active', a.getAttribute('data-nav') === current);
    });
  }

  function bindEvents() {
    // Sticky navbar scroll border & live scroll-spy active underline
    let scrollTick = false;
    window.addEventListener('scroll', () => {
      if (scrollTick) return;
      scrollTick = true;
      requestAnimationFrame(() => {
        $('navbar').classList.toggle('is-scrolled', window.scrollY > 8);
        updateScrollSpy();
        scrollTick = false;
      });
    }, { passive: true });

    document.querySelectorAll('.nav-link[data-nav]').forEach((a) => {
      a.addEventListener('click', () => {
        const navKey = a.getAttribute('data-nav');
        document.querySelectorAll('.nav-link[data-nav]').forEach((n) => {
          n.classList.toggle('active', n.getAttribute('data-nav') === navKey);
        });
      });
    });

    // Mobile drawer toggle
    $('mobileMenuBtn').addEventListener('click', () => {
      const open = $('mobileDrawer').classList.toggle('open');
      $('mobileMenuBtn').setAttribute('aria-expanded', String(open));
    });
    $('mobileDrawer').addEventListener('click', (e) => {
      if (e.target.tagName === 'A') {
        $('mobileDrawer').classList.remove('open');
        $('mobileMenuBtn').setAttribute('aria-expanded', 'false');
      }
    });

    // Global D1/D2/D3 palette buttons
    document.addEventListener('click', (e) => {
      const themeBtn = e.target.closest('[data-theme-trigger]');
      if (themeBtn) {
        applyTheme(themeBtn.getAttribute('data-theme-trigger'));
        return;
      }

      const copyBtn = e.target.closest('[data-copy-target]');
      if (copyBtn) {
        const targetEl = $(copyBtn.getAttribute('data-copy-target'));
        if (targetEl) copyText(targetEl.textContent.trim(), '已复制到剪贴板');
        return;
      }

      const closeBtn = e.target.closest('[data-close-modal]');
      if (closeBtn) {
        closeModal(closeBtn.getAttribute('data-close-modal'));
        return;
      }

      const openRoomEl = e.target.closest('[data-open-room]');
      if (openRoomEl) {
        state.selectedRoomId = openRoomEl.getAttribute('data-open-room');
        state.streamLive = true;
        switchView('live');
        showToast(`已按需拉起 ${state.selectedRoomId} 教室实时监控画面`);
        return;
      }

      const openRoiEl = e.target.closest('[data-open-roi]');
      if (openRoiEl) {
        state.selectedRoomId = openRoiEl.getAttribute('data-open-roi');
        state.streamLive = true;
        state.showRoi = true;
        switchView('live');
        showToast(`已打开 ${state.selectedRoomId} ROI 区域画框配置`);
        return;
      }
    });

    // Backdrop & Escape modal/drawer close
    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) closeModal(bd.id);
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop.open').forEach((m) => closeModal(m.id));
        $('mobileDrawer').classList.remove('open');
        $('mobileMenuBtn').setAttribute('aria-expanded', 'false');
      }
    });

    // Clickable KPI cards jump to first alert/warn room (click + keyboard Enter/Space)
    function bindKpiJump(elId, targetStatus, emptyMsg, hitPrefix) {
      const el = $(elId);
      const trigger = () => {
        const target = state.rooms.find((r) => getRoomStatus(r) === targetStatus);
        if (target) {
          state.selectedRoomId = target.id;
          state.streamLive = true;
          switchView('live');
          showToast(`${hitPrefix} ${target.id} 实时画面`);
        } else {
          showToast(emptyMsg);
        }
      };
      el.addEventListener('click', trigger);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          trigger();
        }
      });
    }
    bindKpiJump('kpiAlertCard', 'alert', '当前全校异常已清零，无需处理', '已直达异常教室');
    bindKpiJump('kpiWarnCard', 'warn', '当前无待人工复核教室', '已直达待复核教室');

    // Modal triggers
    ['navDownloadBtn', 'heroDownloadBtn', 'dlSectionOpenModalBtn'].forEach((id) => {
      $(id).addEventListener('click', () => openModal('downloadModal'));
    });
    ['heroMobilePreviewBtn', 'railMobileBtn', 'archMobilePreviewBtn'].forEach((id) => {
      $(id).addEventListener('click', () => openModal('mobileModal'));
    });
    $('modalGoShowcaseBtn').addEventListener('click', () => {
      closeModal('downloadModal');
      $('showcase').scrollIntoView({ behavior: 'smooth' });
    });

    // Showcase rail tabs
    document.querySelectorAll('.rail-item[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.getAttribute('data-view')));
    });

    // Toggle removable plugin (plugins/offline_lab)
    $('togglePluginBtn').addEventListener('click', () => {
      state.pluginMounted = !state.pluginMounted;
      if (!state.pluginMounted) stopVideoPlayback();
      $('pluginNavWrap').classList.toggle('unmounted', !state.pluginMounted);
      $('togglePluginBtn').classList.toggle('unmounted-state', !state.pluginMounted);
      $('togglePluginLabel').textContent = state.pluginMounted ? '模拟拔除测试插件' : '重新挂载 offline_lab';
      if (!state.pluginMounted && (state.activeView === 'photos' || state.activeView === 'videos')) {
        switchView('overview');
      } else {
        renderHeaderAndBadges();
      }
      showToast(state.pluginMounted ? '已重新挂载 plugins/offline_lab 离线测试插件' : '已卸载 plugins/offline_lab · 当前为纯净校园值班中台模式');
    });

    // Topbar actions
    $('btnCopySummary').addEventListener('click', () => {
      copyText(buildGroupSummaryText(), '已复制全校异常群通报文本，可直接发至微信/钉钉群');
    });
    $('btnExportHtml').addEventListener('click', exportOfflineHtmlReport);
    $('btnRunSweep').addEventListener('click', () => {
      if (state.isSweeping) return;
      state.isSweeping = true;
      switchView('overview');
      const tiles = Array.from(document.querySelectorAll('.room-tile'));
      tiles.forEach((t, idx) => {
        setTimeout(() => t.classList.add('scanning'), idx * 30);
        setTimeout(() => t.classList.remove('scanning'), idx * 30 + 240);
      });
      setTimeout(() => {
        state.cycleSec = (18.1 + Math.random() * 0.5).toFixed(1);
        $('lastSweepStamp').textContent = `本轮更新 ${nowTimeStr()}`;
        if (state.activeView === 'overview') {
          $('wbPageSub').textContent = `A 栋教学楼 · 24 间教室后台分片轮巡中（本轮耗时 ${state.cycleSec}s）`;
        }
        state.isSweeping = false;
        renderHeaderAndBadges();
        showToast(`全楼 24 间教室轮巡完成，本轮耗时 ${state.cycleSec}s`);
      }, tiles.length * 30 + 260);
    });

    // Live view controls
    $('liveRoomSelect').addEventListener('change', (e) => {
      stopLiveRecording(true);
      state.selectedRoomId = e.target.value;
      $('wbPageTitle').textContent = `实时监控与复核 · ${state.selectedRoomId}`;
      renderHeaderAndBadges();
      renderLiveView();
    });
    $('btnToggleStream').addEventListener('click', () => {
      const wasRec = state.recordingLive;
      state.streamLive = !state.streamLive;
      if (!state.streamLive && wasRec) stopLiveRecording(false);
      renderLiveView();
      showToast(
        state.streamLive
          ? '已恢复按需 RTSP 实时画面'
          : wasRec
            ? '已自动保存录像并断流释放带宽（0.00 Mbps）'
            : '已断流释放带宽（0.00 Mbps）'
      );
    });
    $('btnResumeStream').addEventListener('click', () => {
      state.streamLive = true;
      renderLiveView();
    });
    $('btnToggleBoxes').addEventListener('click', () => {
      state.showBoxes = !state.showBoxes;
      renderLiveView();
    });
    $('btnToggleRoi').addEventListener('click', () => {
      state.showRoi = !state.showRoi;
      renderLiveView();
    });
    $('btnToggleFanZone').addEventListener('click', () => {
      state.showFanZone = !state.showFanZone;
      renderLiveView();
    });
    $('btnRecordMp4').addEventListener('click', () => {
      if (!state.streamLive && !state.recordingLive) {
        showToast('实时流已暂停，请先点击「重新按需拉流」后再录制');
        return;
      }
      if (!state.recordingLive) {
        state.recordingLive = true;
        state.recSeconds = 1;
        state.recTimer = setInterval(() => {
          state.recSeconds++;
          const hud = $('liveHudRight');
          const recBtn = $('btnRecordMp4');
          if (hud) hud.textContent = `● REC 00:${String(state.recSeconds).padStart(2, '0')}`;
          if (recBtn) recBtn.textContent = `停止录制 (${state.recSeconds}s)`;
        }, 1000);
        showToast(`开始录制 ${state.selectedRoomId} 告警录像 MP4`);
      } else {
        stopLiveRecording(true);
      }
      renderLiveView();
    });
    $('btnSnapshot').addEventListener('click', () => {
      const box = $('liveVideoBox');
      box.classList.remove('flash');
      void box.offsetWidth;
      box.classList.add('flash');
      showToast(`已抓拍证据帧并保存至 evidence/${state.selectedRoomId}_${nowTimeStr().replace(/:/g, '')}.jpg`);
    });
    $('btnDismissRoom').addEventListener('click', () => {
      const room = getRoomById(state.selectedRoomId);
      room.devices.forEach((d) => {
        if (d.status === 'alert' || d.status === 'confirmed' || d.status === 'warn') d.status = 'ok';
      });
      state.auditLogs.unshift({
        id: Date.now(),
        type: 'confirm',
        room: room.id,
        time: nowTimeStr(),
        text: `已对 ${room.id} 执行一键消警，状态恢复为正常关闭。`
      });
      renderHeaderAndBadges();
      renderLiveView();
      showToast(`${room.id} 已消警，总览热力图与 KPI 已同步更新`);
    });
    $('btnResetRoom').addEventListener('click', () => {
      state.rooms = makeInitialRooms();
      renderHeaderAndBadges();
      renderLiveView();
      showToast('已恢复初始演示数据，可重新体验复核联动');
    });
    $('btnBackOverview').addEventListener('click', () => switchView('overview'));

    // Device Confirm Abnormal / Mark False Positive
    $('liveDeviceStack').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-dev-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-dev-action');
      const idx = Number(btn.getAttribute('data-dev-idx'));
      const room = getRoomById(state.selectedRoomId);
      const dev = room.devices[idx];
      if (!dev) return;

      if (action === 'confirm') {
        dev.status = 'confirmed';
        state.auditLogs.unshift({
          id: Date.now(),
          type: 'confirm',
          room: room.id,
          time: nowTimeStr(),
          text: `人工确认 ${room.id}「${dev.cn}」属实，已保持告警追踪。`
        });
        showToast(`已确认 ${room.id}「${dev.cn}」异常`);
      } else if (action === 'fp') {
        dev.status = 'fp';
        state.hardExampleCount += 1;
        state.auditLogs.unshift({
          id: Date.now(),
          type: 'hard',
          room: room.id,
          time: nowTimeStr(),
          text: `${room.id}「${dev.cn}」已标记误报并自动写入难例样本库（累计 ${state.hardExampleCount} 条）。`
        });
        showToast(`已标记误报并收入难例库（累计 ${state.hardExampleCount} 条），总览与手机看板已实时同步`);
      }
      renderHeaderAndBadges();
      renderLiveView();
    });

    // Channel view events
    $('channelFloorFilter').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-floor]');
      if (!btn) return;
      state.channelFloor = btn.getAttribute('data-floor');
      $('channelFloorFilter').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      renderChannelsView();
    });
    $('channelSearchInput').addEventListener('input', (e) => {
      state.channelSearch = e.target.value;
      renderChannelsView();
    });
    $('brandTemplateSwitcher').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-brand]');
      if (!btn) return;
      state.channelBrand = btn.getAttribute('data-brand');
      $('brandTemplateSwitcher').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      renderChannelsView();
      showToast(`已切换为 ${RTSP_TEMPLATES[state.channelBrand].name} RTSP 通道模板`);
    });
    $('btnOnvifScan').addEventListener('click', () => {
      if (state.isScanning) return;
      state.isScanning = true;
      $('onvifStatusText').textContent = '正在扫描校园局域网 ONVIF 设备...';
      setTimeout(() => {
        state.isScanning = false;
        $('onvifStatusText').textContent = `ONVIF 扫描完成：24 台在线 · 0 路离线 · 平均延迟 ${15 + Math.floor(Math.random() * 5)} ms`;
        showToast('ONVIF 一键扫描完成：发现 24 台在线摄像头，全部就绪');
      }, 900);
    });

    // Alerts view events
    document.querySelectorAll('.toggle-sw[data-policy]').forEach((sw) => {
      sw.addEventListener('click', () => {
        const isOn = sw.classList.toggle('on');
        sw.setAttribute('aria-checked', String(isOn));
        showToast('推送与复核策略已更新');
      });
    });
    $('btnSendTestPush').addEventListener('click', () => {
      const wecomOn = document.querySelector('.toggle-sw[data-policy="wecom"]').classList.contains('on');
      const dingOn = document.querySelector('.toggle-sw[data-policy="dingtalk"]').classList.contains('on');
      if (!wecomOn && !dingOn) {
        showToast('请先在左侧开启企业微信或钉钉机器人开关后再测试推送');
        return;
      }
      const channels = [wecomOn ? '企业微信' : '', dingOn ? '钉钉' : ''].filter(Boolean).join(' / ');
      state.auditLogs.unshift({
        id: Date.now(),
        type: 'push',
        room: state.selectedRoomId,
        time: nowTimeStr(),
        text: `测试推送成功：已通过 ${channels} Webhook 向值班群发送连通性验证卡片。`
      });
      renderHeaderAndBadges();
      renderAlertsView();
      showToast(`已向 ${channels} 群机器人发送测试通报`);
    });
    $('auditFilterPills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-audit-filter]');
      if (!btn) return;
      state.auditFilter = btn.getAttribute('data-audit-filter');
      $('auditFilterPills').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      renderAlertsView();
    });

    // Photo lab events
    $('photoSampleList').addEventListener('click', (e) => {
      const card = e.target.closest('[data-photo-idx]');
      if (!card) return;
      state.photoIndex = Number(card.getAttribute('data-photo-idx'));
      renderPhotoLabView();
    });
    $('btnPhotoPrev').addEventListener('click', () => {
      state.photoIndex = (state.photoIndex - 1 + state.photoSamples.length) % state.photoSamples.length;
      renderPhotoLabView();
    });
    $('btnPhotoNext').addEventListener('click', () => {
      state.photoIndex = (state.photoIndex + 1) % state.photoSamples.length;
      renderPhotoLabView();
    });
    $('btnPhotoAdd').addEventListener('click', () => {
      const n = state.photoSamples.length + 1;
      state.photoSamples.push({
        name: `A30${(n % 6) + 1}_新增样本_${n}.jpg`,
        room: `A30${(n % 6) + 1}`,
        boxes: [
          { code: 'light_on', cn: '照明灯未关', conf: 0.89, status: 'alert', zone: 'light' },
          { code: 'door_closed', cn: '门已关', conf: 0.94, status: 'ok', zone: 'door' }
        ]
      });
      state.photoIndex = state.photoSamples.length - 1;
      renderPhotoLabView();
      showToast('已模拟导入 1 张教室样本照片并完成检测');
    });
    $('btnPhotoDetect').addEventListener('click', () => {
      showToast(`已完成队列内 ${state.photoSamples.length} 张照片批量推理（${state.photoEngine === 'pt' ? 'GPU best.pt' : 'CPU best.onnx'}）`);
    });
    $('btnPhotoExportCsv').addEventListener('click', exportPhotoCsv);
    $('photoEngineSwitch').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-eng]');
      if (!btn) return;
      state.photoEngine = btn.getAttribute('data-eng');
      $('photoEngineSwitch').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      $('railEngineTag').textContent = state.photoEngine === 'pt' ? 'GPU .pt' : 'CPU .onnx';
      renderPhotoLabView();
      showToast(state.photoEngine === 'pt' ? '已切换至 best.pt GPU 加速引擎（9ms/帧）' : '已切换至 best.onnx CPU 兼容引擎（42ms/帧）');
    });
    $('photoConfSlider').addEventListener('input', (e) => {
      state.photoConf = Number(e.target.value);
      $('photoConfVal').textContent = state.photoConf.toFixed(2);
      renderPhotoLabView();
    });
    $('photoMutexSlider').addEventListener('input', (e) => {
      state.photoMutex = Number(e.target.value);
      $('photoMutexVal').textContent = state.photoMutex.toFixed(2);
      renderPhotoLabView();
    });
    $('photoImgSizePills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-size]');
      if (!btn) return;
      state.photoImgSize = Number(btn.getAttribute('data-size'));
      $('photoImgSizePills').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      renderPhotoLabView();
    });

    // Video lab events
    $('videoModeSwitch').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-vmode]');
      if (!btn) return;
      stopVideoPlayback();
      state.videoMode = btn.getAttribute('data-vmode');
      $('videoModeSwitch').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      renderVideoLabView();
    });
    $('btnVideoSwitchClip').addEventListener('click', () => {
      state.videoClipIdx++;
      renderVideoLabView();
    });
    $('videoTimeline').addEventListener('input', (e) => {
      state.videoSec = Number(e.target.value);
      renderVideoLabView();
    });
    $('videoEventList').addEventListener('click', (e) => {
      const card = e.target.closest('[data-video-seek]');
      if (!card) return;
      state.videoSec = Number(card.getAttribute('data-video-seek'));
      renderVideoLabView();
    });
    $('btnVideoPlay').addEventListener('click', () => {
      if (!state.videoPlaying) {
        state.videoPlaying = true;
        state.videoTimer = setInterval(() => {
          state.videoSec = state.videoSec >= 42 ? 0 : state.videoSec + 1;
          renderVideoLabView();
        }, 380);
      } else {
        stopVideoPlayback();
      }
      renderVideoLabView();
    });
    $('btnVideoRec').addEventListener('click', () => {
      state.videoRec = !state.videoRec;
      renderVideoLabView();
      showToast(state.videoRec ? '已开始录制标注视频流 (MP4)' : '已停止并保存识别视频至本地目录');
    });

    // Bento CPU/GPU Tabs
    $('bentoEngineTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-bento-eng]');
      if (!btn) return;
      const eng = btn.getAttribute('data-bento-eng');
      $('bentoEngineTabs').querySelectorAll('.eng-btn').forEach((b) => b.classList.toggle('active', b === btn));
      $('bentoEngineDesc').innerHTML =
        eng === 'onnx'
          ? '<strong>默认开机即跑，兼容性最高：</strong>无需独立显卡与 CUDA 驱动，在任意 Windows 10/11 64 位教务台式机或笔记本上解压双击 <code>教室状态巡检器.exe</code> 即可启动巡检。'
          : '<strong>释放 NVIDIA 显卡算力：</strong>在界面左侧点「换模型」选择 <code>models\\best.pt</code>（约 5.5 MB），24 间教室 GPU 批量轮巡低至 <strong>18.4 秒</strong>，并支持加载自训练权重。';
    });

    // 13-Class Equipment Matrix events
    $('classFilterBar').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cfilter]');
      if (!btn) return;
      state.matrixFilter = btn.getAttribute('data-cfilter');
      $('classFilterBar').querySelectorAll('.f-pill').forEach((b) => b.classList.toggle('active', b === btn));
      renderClassMatrixSection();
    });
    $('matrixScenarioSwitch').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-scenario]');
      if (!btn) return;
      state.matrixScenario = btn.getAttribute('data-scenario');
      $('matrixScenarioSwitch').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      const cur = CLASSES_13.find((c) => c.code === state.matrixActiveCode);
      if (state.matrixScenario === 'closed' && cur && cur.group === 'alert') {
        const mate = CLASSES_13.find((c) => c.code === cur.pair) || CLASSES_13.find((c) => c.group === 'ok');
        if (mate) state.matrixActiveCode = mate.code;
      } else if (state.matrixScenario === 'night' && cur && cur.group === 'ok') {
        const mate = CLASSES_13.find((c) => c.code === cur.pair) || CLASSES_13.find((c) => c.group === 'alert');
        if (mate) state.matrixActiveCode = mate.code;
      }
      renderClassMatrixSection();
    });
    function selectMatrixClass(code) {
      if (!code || code === state.matrixActiveCode) return;
      state.matrixActiveCode = code;
      const obj = CLASSES_13.find((c) => c.code === code);
      if (obj) {
        state.matrixScenario = obj.group === 'alert' ? 'night' : 'closed';
        $('matrixScenarioSwitch').querySelectorAll('.seg-btn').forEach((b) => {
          b.classList.toggle('active', b.getAttribute('data-scenario') === state.matrixScenario);
        });
      }
      renderClassMatrixSection();
    }
    $('classCardsGrid').addEventListener('click', (e) => {
      const card = e.target.closest('[data-class-code]');
      if (card) selectMatrixClass(card.getAttribute('data-class-code'));
    });
    $('classCardsGrid').addEventListener('mouseover', (e) => {
      const card = e.target.closest('[data-class-code]');
      if (card) selectMatrixClass(card.getAttribute('data-class-code'));
    });

    // Download modal engine toggle
    $('modalEngineSwitch').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-meng]');
      if (!btn) return;
      const mode = btn.getAttribute('data-meng');
      $('modalEngineSwitch').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      $('modalEngineTip').innerHTML =
        mode === 'cpu'
          ? '首次双击启动默认加载 <code>models\\best.onnx</code>，无需独显与 CUDA，兼容性最好；拷贝到其他机器时请务必连同 <code>_internal</code> 与 <code>models</code> 一起复制。'
          : '配备 NVIDIA 显卡时，启动后点左侧「换模型」选中 <code>models\\best.pt</code> 即可开启 GPU 批量提速；后续也可替换为自己用 X-AnyLabeling 标注微调的新权重。';
    });

    // Mobile modal LAN vs Remote switch
    $('mobileModeSwitch').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mmode]');
      if (!btn) return;
      state.mobileMode = btn.getAttribute('data-mmode');
      $('mobileModeSwitch').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      if (state.mobileMode === 'lan') {
        $('mobileUrlDisplay').textContent = 'http://192.168.x.x:8765/?key=******';
        $('mobileModeBullets').innerHTML = `
          <li>每 2 秒自动刷新统计、异常列表、证据图与实时画面</li>
          <li><code>?key=******</code> 独立口令鉴权，保存在本地配置不外泄</li>
          <li>100% 校园局域网本地运行，零图像上传云端</li>`;
      } else {
        $('mobileUrlDisplay').textContent = 'https://relay.campus.edu:8080/?key=******';
        $('mobileModeBullets').innerHTML = `
          <li>跨网络手机浏览器扫码即开，无需和电脑在同一 Wi-Fi</li>
          <li>建议首次打开后「添加到主屏幕」，日常一键巡楼查看</li>
          <li>中继服务器仅转发 Web 界面，<strong>零图像保存落盘</strong>，关闭主程序立即断开</li>`;
      }
    });

    // FAQ Accordion with aria-expanded sync
    $('faqList').addEventListener('click', (e) => {
      const q = e.target.closest('.faq-q');
      if (!q) return;
      const item = q.parentElement;
      const isOpen = item.classList.contains('open');
      $('faqList').querySelectorAll('.faq-item').forEach((i) => {
        i.classList.remove('open');
        const btn = i.querySelector('.faq-q');
        if (btn) btn.setAttribute('aria-expanded', 'false');
      });
      if (!isOpen) {
        item.classList.add('open');
        q.setAttribute('aria-expanded', 'true');
      }
    });
  }

  /* ================= 9. BOOT ================= */
  document.addEventListener('DOMContentLoaded', () => {
    applyTheme('d1');
    bindEvents();
    switchView('overview');
    renderClassMatrixSection();
    updateScrollSpy();
  });
})();
