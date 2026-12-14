(function () {
  const SESSION_KEY = "apex_member_session_v1";
  const { esc, formatTL, showToast, openModal, closeModal, methodLabel, statusBadge, formatDaysLabel, generateQrSvg, renderGateWelcomeHTML } = ApexUI;

  let currentMode = "web";
  let currentLightboxIdx = 0;

  // Camera QR scanner state
  let cameraStream = null;
  let cameraScanTimer = null;
  let cameraActive = false;

  // PWA install state
  let deferredInstallPrompt = null;
  let swRegistered = false;

  const GALLERY_PHOTOS = [
    {
      src: "assets/images/gym-panorama-lane.jpg",
      title: "Ferah & Panoramik Salon Mimarisi",
      desc: "Akustik tavan LED aydınlatması ve kalabalıktan uzak, düzenli antrenman koridoru.",
      wide: true
    },
    {
      src: "assets/images/apex-hero-poster.jpg",
      title: "The Apex Gym Fit — Mövenpick Otel",
      desc: "Kayapınar / Diyarbakır lokasyonunda ferah, temiz, sakin ve avantajlı kulüp deneyimi.",
      wide: false
    },
    {
      src: "assets/images/freeweights-cardio.jpg",
      title: "Serbest Ağırlık & Fonksiyonel",
      desc: "Dambıl setleri, kettlebell alanı ve çok amaçlı bench istasyonları.",
      wide: false
    },
    {
      src: "assets/images/strength-machines.jpg",
      title: "Güç & Cable Crossover İstasyonları",
      desc: "Technogym kuvvet makineleriyle güvenli ve kontrollü direnç antrenmanı.",
      wide: false
    },
    {
      src: "assets/images/cardio-window-view.jpg",
      title: "Gün Işığında Kardiyo & Bisiklet",
      desc: "Geniş cam cephe önünde kondisyon bisikleti ve eliptik serisi.",
      wide: false
    }
  ];

  function inferRoom(service, staff) {
    if (service.includes("Üyelik Kaydı") || service.includes("Kombine")) return "Resepsiyon / Danışma";
    if (service.includes("Yüzme")) return "Açık Havuz Kulvar 1";
    if (service.includes("Masaj")) return staff === "Mert A." ? "Spa Oda 2" : "Spa Oda 1";
    if (service.includes("PT") || staff === "Emre D.") return "Fitness Stüdyo";
    return "Spa Oda 1";
  }

  /* =========================================================
     ÜYE OTURUM YÖNETİMİ
     ========================================================= */
  function getSessionMemberId() {
    try {
      return localStorage.getItem(SESSION_KEY) || null;
    } catch (e) {
      return null;
    }
  }

  function setSessionMemberId(memberId) {
    try {
      if (memberId) localStorage.setItem(SESSION_KEY, memberId);
      else localStorage.removeItem(SESSION_KEY);
    } catch (e) {}
  }

  function getLoggedInMember() {
    const id = getSessionMemberId();
    if (!id) return null;
    return ApexStore.getState().members.find((m) => m.id === id) || null;
  }

  /* =========================================================
     MOD GEÇİŞLERİ (SADECE MÜŞTERİ MODLARI: WEB & ÜYE)
     ========================================================= */
  window.switchMode = function (mode, skipScroll) {
    const targetMode = mode === "member" ? "member" : "web";
    if (currentMode === "member" && targetMode !== "member") {
      stopMemberQrCamera();
    }
    currentMode = targetMode;
    ["web", "member"].forEach((m) => {
      const el = document.getElementById("mode-" + m);
      if (el) el.classList.toggle("hidden", m !== targetMode);
    });
    document.querySelectorAll(".mode-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === targetMode);
    });
    if (targetMode === "member") renderMemberArea();
    if (targetMode === "web") updateWebStats();
    if (!skipScroll) window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /* =========================================================
     BENTO GALERİ & LIGHTBOX
     ========================================================= */
  function renderBentoGallery() {
    const grid = document.getElementById("bento-gallery");
    if (!grid) return;
    grid.innerHTML = GALLERY_PHOTOS.map(
      (g, i) => `
      <article class="gallery-card ${g.wide ? "bento-wide" : ""}" onclick="openLightbox(${i})">
        <img src="${esc(g.src)}" alt="${esc(g.title)}" />
        <div class="gallery-caption">
          <h4>${esc(g.title)}</h4>
          <p>${esc(g.desc)}</p>
        </div>
      </article>
    `
    ).join("");
  }

  window.openLightbox = function (idx) {
    currentLightboxIdx = idx;
    const g = GALLERY_PHOTOS[idx];
    if (!g) return;
    openModal(`
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; gap:10px;">
        <div>
          <div class="eyebrow">Tesis Galerisi (${idx + 1} / ${GALLERY_PHOTOS.length})</div>
          <h3>${esc(g.title)}</h3>
        </div>
        <button class="btn btn-sm" onclick="closeModal()">Kapat</button>
      </div>
      <img src="${esc(g.src)}" alt="${esc(g.title)}" style="width:100%; max-height:430px; object-fit:cover; border-radius:12px; border:1px solid var(--border);" />
      <p class="muted" style="font-size:13px; margin:12px 0;">${esc(g.desc)}</p>
      <div style="display:flex; justify-content:space-between; gap:10px;">
        <button class="btn btn-sm" onclick="stepLightbox(-1)">← Önceki</button>
        <button class="btn btn-sm btn-primary" onclick="stepLightbox(1)">Sonraki →</button>
      </div>
    `);
  };

  window.stepLightbox = function (delta) {
    const len = GALLERY_PHOTOS.length;
    openLightbox((currentLightboxIdx + delta + len) % len);
  };

  function updateWebStats() {
    const s = ApexStore.getState();
    const stats = ApexStore.getAnalytics();
    const today = ApexStore.todayISO();
    const todayCount = s.appointments.filter((a) => a.date === today && a.status !== "İptal").length;
    const maxSlots = 12;
    const freeSlots = Math.max(0, maxSlots - todayCount);
    const slotFillPct = Math.min(100, Math.round((todayCount / maxSlots) * 100));

    const slotsEl = document.getElementById("web-open-slots");
    if (slotsEl) slotsEl.textContent = freeSlots + " Boş Slot";
    const slotsBar = document.getElementById("web-slots-bar");
    if (slotsBar) slotsBar.style.width = Math.max(12, slotFillPct) + "%";

    const gymPct = Math.min(92, 32 + stats.todayGymCheckIns * 3);
    const gymStatus = gymPct < 50 ? "Sakin" : gymPct < 75 ? "Orta" : "Yoğun";
    const gymLbl = document.getElementById("web-gym-occ-label");
    const gymBar = document.getElementById("web-gym-occ-bar");
    if (gymLbl) gymLbl.textContent = `%${gymPct} • ${gymStatus}`;
    if (gymBar) gymBar.style.width = gymPct + "%";

    const spaPct = Math.min(88, 22 + stats.todaySpaCheckIns * 4);
    const spaLbl = document.getElementById("web-spa-occ-label");
    const spaBar = document.getElementById("web-spa-occ-bar");
    if (spaLbl) spaLbl.textContent = `%${spaPct} • 28°C`;
    if (spaBar) spaBar.style.width = spaPct + "%";
  }

  /* =========================================================
     WEB SİTESİ ONLINE RANDEVU
     ========================================================= */
  window.selectPackageForBooking = function (serviceLabel) {
    const sel = document.getElementById("wb-service");
    const exactMatch = Array.from(sel.options).find(
      (opt) => opt.value === serviceLabel || opt.text === serviceLabel
    );
    if (exactMatch) sel.value = exactMatch.value;
    document.getElementById("web-booking").scrollIntoView({ behavior: "smooth" });
    showToast("Kayıt türü seçildi, bilgilerinizi girip gönderebilirsiniz.");
  };

  window.goToBookingFromMember = function () {
    const m = getLoggedInMember();
    switchMode("web", true);
    if (m) {
      const nameEl = document.getElementById("wb-name");
      const phoneEl = document.getElementById("wb-phone");
      if (nameEl) nameEl.value = m.name;
      if (phoneEl) phoneEl.value = m.phone;
    }
    const target = document.getElementById("web-booking");
    if (target) {
      setTimeout(() => target.scrollIntoView({ behavior: "smooth" }), 50);
    }
  };

  window.handleWebBooking = function (e) {
    e.preventDefault();
    const name = document.getElementById("wb-name").value;
    const phone = document.getElementById("wb-phone").value;
    const service = document.getElementById("wb-service").value;
    const staff = document.getElementById("wb-staff").value;
    const date = document.getElementById("wb-date").value;
    const time = document.getElementById("wb-time").value;

    const pKey = ApexStore.phoneKey(phone);
    const matchedMember = ApexStore.getState().members.find(
      (m) =>
        (pKey.length >= 10 && ApexStore.phoneKey(m.phone) === pKey) ||
        ApexStore.trLower(m.name) === ApexStore.trLower(name)
    );

    const res = ApexStore.createAppointment({
      memberId: matchedMember ? matchedMember.id : null,
      customerName: name,
      phone,
      service,
      staff,
      room: inferRoom(service, staff),
      date,
      time,
      status: "Bekliyor",
      source: "Web Sitesi"
    });

    if (!res.ok) {
      showToast(res.message, true);
      return;
    }

    e.target.reset();
    document.getElementById("wb-date").value = ApexStore.todayISO();
    updateWebStats();
    showToast("Randevu talebiniz resepsiyon takvimine başarıyla eklendi!");
  };

  /* =========================================================
     MÜŞTERİ GİRİŞİ & SALON GİRİŞ QR OKUTMA
     ========================================================= */
  function renderDemoLoginList() {
    const list = document.getElementById("demo-login-list");
    if (!list) return;
    const members = ApexStore.getState().members;
    list.innerHTML = members
      .map((m) => {
        const tracks = [];
        if (m.gym.active) {
          tracks.push(`Gym: ${formatDaysLabel(m.gym)} (${ApexStore.formatDateTR(m.gym.endDate)})`);
        }
        if (m.spa.active) {
          tracks.push(`Spa: ${formatDaysLabel(m.spa)} (${ApexStore.formatDateTR(m.spa.endDate)})`);
        }
        const finance = `Cüzdan: ${formatTL(m.walletBalance)} • Borç: ${formatTL(m.tabBalance)}`;
        return `
          <button type="button" class="demo-login-item" onclick="quickDemoLogin('${esc(m.id)}')">
            <div>
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <strong>${esc(m.name)}</strong>
                <span class="badge badge-accent">${esc(m.code)}</span>
                <span class="muted" style="font-size:11.5px;">PIN: ${esc(m.pin)}</span>
              </div>
              <div class="muted" style="font-size:11.5px; margin-top:4px;">${esc(tracks.join(" | "))}</div>
              <div style="font-size:11.5px; margin-top:2px; color:${m.tabBalance > 0 ? "var(--warning)" : "var(--teal)"};">${esc(finance)}</div>
            </div>
            <span class="btn btn-sm btn-primary">Giriş Yap</span>
          </button>
        `;
      })
      .join("");
  }

  function renderMemberArea() {
    const m = getLoggedInMember();
    const loginView = document.getElementById("member-login-view");
    const dashView = document.getElementById("member-dashboard-view");

    if (!m) {
      loginView.classList.remove("hidden");
      dashView.classList.add("hidden");
      renderDemoLoginList();
      updatePwaInstallUI();
      return;
    }

    loginView.classList.add("hidden");
    dashView.classList.remove("hidden");
    renderMemberDashboard(m);
  }

  window.handleMemberLogin = function (e) {
    e.preventDefault();
    const identifier = document.getElementById("ml-identifier").value;
    const pin = document.getElementById("ml-pin").value;
    const res = ApexStore.authenticateMember(identifier, pin);
    if (!res.ok) {
      showToast(res.message, true);
      return;
    }
    setSessionMemberId(res.member.id);
    e.target.reset();
    const gateResultBox = document.getElementById("member-gate-result");
    if (gateResultBox) {
      gateResultBox.classList.add("hidden");
      gateResultBox.innerHTML = "";
    }
    showToast(`Hoş geldiniz, ${res.member.name}! Salona geldiğinizde giriş QR'ını okutabilirsiniz.`);
    renderMemberArea();
  };

  window.quickDemoLogin = function (memberId) {
    const m = ApexStore.getState().members.find((x) => x.id === memberId);
    if (!m) return;
    setSessionMemberId(m.id);
    const gateResultBox = document.getElementById("member-gate-result");
    if (gateResultBox) {
      gateResultBox.classList.add("hidden");
      gateResultBox.innerHTML = "";
    }
    showToast(`${m.name} hesabına giriş yapıldı. Şimdi kapı QR kodunu okutabilirsiniz.`);
    renderMemberArea();
  };

  window.logoutMember = function () {
    stopMemberQrCamera();
    setSessionMemberId(null);
    const gateResultBox = document.getElementById("member-gate-result");
    if (gateResultBox) {
      gateResultBox.classList.add("hidden");
      gateResultBox.innerHTML = "";
    }
    showToast("Üye oturumunuz kapatıldı.");
    renderMemberArea();
  };

  function renderMemberDashboard(m) {
    const s = ApexStore.getState();

    document.getElementById("mp-header-name").textContent = m.name;
    document.getElementById("mp-header-code").textContent = m.code;

    const badgeText =
      m.gym.active && m.spa.active
        ? "Gym + Spa"
        : m.gym.active
        ? "Sadece Gym"
        : m.spa.active
        ? "Sadece Spa"
        : "Üyelik Yok";

    document.getElementById("mp-name").textContent = m.name;
    document.getElementById("mp-pkg-badge").textContent = badgeText;
    document.getElementById("mp-qr").innerHTML = generateQrSvg("APEX:" + m.code, 136);
    document.getElementById("mp-code").textContent = m.code;

    document.getElementById("mp-gym").textContent = m.gym.active
      ? `${formatDaysLabel(m.gym)} • ${m.gym.ptSessions} PT`
      : "Kayıt yok";
    document.getElementById("mp-gym-end").textContent = m.gym.active
      ? `Bitiş: ${ApexStore.formatDateTR(m.gym.endDate)}`
      : "Spor salonu üyeliği yok";

    document.getElementById("mp-spa").textContent = m.spa.active
      ? `${formatDaysLabel(m.spa)} • ${m.spa.massageSessions} Masaj`
      : "Kayıt yok";
    document.getElementById("mp-spa-end").textContent = m.spa.active
      ? `Bitiş: ${ApexStore.formatDateTR(m.spa.endDate)}`
      : "Spa & Havuz üyeliği yok";

    document.getElementById("mp-wallet").textContent = formatTL(m.walletBalance);
    const tabEl = document.getElementById("mp-tab");
    tabEl.textContent = formatTL(m.tabBalance);
    tabEl.style.color = m.tabBalance > 0 ? "#fbbf24" : "#4ade80";

    const txs = s.transactions.filter((t) => t.memberId === m.id);
    document.getElementById("mp-tx-tbody").innerHTML = txs.length
      ? txs
          .map(
            (t) => `
          <tr>
            <td>${esc(t.time)}</td>
            <td>${esc(t.itemsSummary)}</td>
            <td>${methodLabel(t.method)}</td>
            <td class="tabular" style="text-align:right; font-weight:700;">${formatTL(t.amount)}</td>
          </tr>
        `
          )
          .join("")
      : '<tr><td colspan="4" class="muted">Henüz bar/ekstra harcamanız bulunmuyor.</td></tr>';

    const mPhoneKey = ApexStore.phoneKey(m.phone);
    const appts = s.appointments.filter(
      (a) =>
        a.memberId === m.id ||
        ApexStore.trLower(a.customerName) === ApexStore.trLower(m.name) ||
        (mPhoneKey.length >= 10 && ApexStore.phoneKey(a.phone) === mPhoneKey)
    );
    document.getElementById("mp-appt-tbody").innerHTML = appts.length
      ? appts
          .map(
            (a) => `
          <tr>
            <td>${esc(ApexStore.formatDateTR(a.date))} • ${esc(a.time)}</td>
            <td>${esc(a.service)}</td>
            <td>${esc(a.staff)} / ${esc(a.room)}</td>
            <td>${statusBadge(a.status)}</td>
          </tr>
        `
          )
          .join("")
      : '<tr><td colspan="4" class="muted">Henüz randevunuz yok.</td></tr>';

    const myCheckIns = s.checkIns.filter((c) => c.memberId === m.id).slice(0, 10);
    const today = ApexStore.todayISO();
    document.getElementById("mp-checkins-tbody").innerHTML = myCheckIns.length
      ? myCheckIns
          .map(
            (c) => `
          <tr>
            <td class="tabular">${c.date === today ? "Bugün" : esc(ApexStore.formatDateTR(c.date))} • <strong>${esc(c.time)}</strong></td>
            <td><span class="badge ${c.area.includes("Spa") ? "badge-teal" : "badge-accent"}">${esc(c.area)}</span></td>
            <td class="muted" style="font-size:12px;">${esc(c.source || "Turnike / QR")}</td>
          </tr>
        `
          )
          .join("")
      : '<tr><td colspan="3" class="muted">Henüz salon girişiniz kaydedilmemiş.</td></tr>';
  }

  /* =========================================================
     GİRİŞ QR OKUTMA (KAMERA + SİMÜLASYON + MANUEL)
     ========================================================= */
  function processMemberGateQr(qrPayload) {
    const m = getLoggedInMember();
    if (!m) {
      showToast("Önce üye hesabınıza giriş yapmalısınız.", true);
      return;
    }
    const res = ApexStore.scanGateQrForMember(m.id, qrPayload);
    const box = document.getElementById("member-gate-result");

    if (res.reason === "invalid_qr") {
      showToast(res.message, true);
      return;
    }

    stopMemberQrCamera();
    if (box) {
      box.innerHTML = renderGateWelcomeHTML(res, { isCrm: false });
      box.classList.remove("hidden");
      box.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    if (res.ok) {
      const debtMsg = res.hasDebt ? ` • Açık Borç: ${formatTL(res.tabBalance)}` : "";
      showToast(`Hoş geldiniz ${res.memberName}! ${res.area} (${res.track.daysLeft}g kaldı)${debtMsg}`);
    } else {
      showToast(res.message, true);
    }

    const freshMember = getLoggedInMember();
    if (freshMember) renderMemberDashboard(freshMember);
    updateWebStats();
  }

  window.simulateGateScan = function (gateCode) {
    processMemberGateQr(gateCode);
  };

  window.handleManualGateQr = function (e) {
    e.preventDefault();
    const inp = document.getElementById("manual-gate-qr-input");
    const val = (inp && inp.value) || "";
    if (!val.trim()) {
      showToast("Lütfen kapı QR kodunu girin (örn: APEX-GATE:GYM).", true);
      return;
    }
    processMemberGateQr(val);
    inp.value = "";
  };

  window.toggleMemberQrCamera = function () {
    if (cameraActive) stopMemberQrCamera();
    else startMemberQrCamera();
  };

  async function startMemberQrCamera() {
    const panel = document.getElementById("member-camera-panel");
    const statusEl = document.getElementById("camera-status");
    const videoEl = document.getElementById("qr-video");
    const btn = document.getElementById("btn-toggle-camera");

    panel.classList.remove("hidden");
    cameraActive = true;
    if (btn) btn.textContent = "✕ Kamerayı Kapat";

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      statusEl.textContent =
        "Bu tarayıcıda kamera erişimi desteklenmiyor (HTTPS veya localhost gerekir). Aşağıdan kapı QR kodunu manuel girebilir veya hızlı QR butonlarını kullanabilirsiniz.";
      return;
    }

    try {
      statusEl.textContent = "Kamera izni bekleniyor...";
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" }
      });
      videoEl.srcObject = cameraStream;
      await videoEl.play();

      if (typeof window.BarcodeDetector === "function") {
        const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
        statusEl.textContent = "Kamerayı salon kapısındaki Giriş QR koduna doğrultun...";
        clearInterval(cameraScanTimer);
        cameraScanTimer = setInterval(async () => {
          if (!cameraActive || videoEl.readyState < 2) return;
          try {
            const codes = await detector.detect(videoEl);
            if (codes && codes.length > 0 && codes[0].rawValue) {
              processMemberGateQr(codes[0].rawValue);
            }
          } catch (err) {}
        }, 300);
      } else if (typeof window.jsQR === "function") {
        // Cross-browser & iOS Safari fallback using offscreen canvas + jsQR
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        statusEl.textContent = "Kamerayı salon kapısındaki Giriş QR koduna doğrultun (iOS/Safari uyumlu tarayıcı aktif)...";
        clearInterval(cameraScanTimer);
        cameraScanTimer = setInterval(() => {
          if (!cameraActive || videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) return;
          try {
            const w = Math.min(640, videoEl.videoWidth);
            const h = Math.round((videoEl.videoHeight / videoEl.videoWidth) * w);
            canvas.width = w;
            canvas.height = h;
            ctx.drawImage(videoEl, 0, 0, w, h);
            const imgData = ctx.getImageData(0, 0, w, h);
            const decoded = window.jsQR(imgData.data, w, h, { inversionAttempts: "attemptBoth" });
            if (decoded && decoded.data) {
              processMemberGateQr(decoded.data);
            }
          } catch (err) {}
        }, 280);
      } else {
        statusEl.textContent =
          "Kamera açık, ancak QR çözücü henüz yüklenmedi (çevrimdışı olabilirsiniz). QR kodunu aşağıdaki alana yazabilir veya üstteki hızlı kapı QR butonlarıyla test edebilirsiniz.";
      }
    } catch (err) {
      statusEl.textContent =
        "Kamera açılamadı (" + (err && err.name ? err.name : "izin reddedildi") + "). Aşağıdaki manuel giriş alanını veya üstteki hızlı kapı QR butonlarını kullanabilirsiniz.";
    }
  }

  window.stopMemberQrCamera = function () {
    cameraActive = false;
    clearInterval(cameraScanTimer);
    cameraScanTimer = null;
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      cameraStream = null;
    }
    const videoEl = document.getElementById("qr-video");
    if (videoEl) videoEl.srcObject = null;
    const panel = document.getElementById("member-camera-panel");
    if (panel) panel.classList.add("hidden");
    const btn = document.getElementById("btn-toggle-camera");
    if (btn) btn.textContent = "📷 Kamerayı Aç & QR Okut";
  };

  /* =========================================================
     PWA (TELEFONA YÜKLEME & SERVİS ÇALIŞANI)
     ========================================================= */
  function isStandaloneApp() {
    return (
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true
    );
  }

  function isIosDevice() {
    const ua = navigator.userAgent || "";
    const iOS = /iPhone|iPad|iPod/i.test(ua);
    const iPadOS = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
    return iOS || iPadOS;
  }

  function isAndroidDevice() {
    return /Android/i.test(navigator.userAgent || "");
  }

  function updatePwaInstallUI() {
    const installed = isStandaloneApp();
    const topBtn = document.getElementById("pwa-install-btn");
    const banner = document.getElementById("member-pwa-banner");

    if (topBtn) {
      topBtn.classList.toggle("hidden", installed);
      topBtn.textContent = deferredInstallPrompt ? "📲 Şimdi Yükle" : "📲 Uygulamayı Yükle";
    }
    if (banner) {
      banner.classList.toggle("hidden", installed);
      const trigger = banner.querySelector("[data-pwa-trigger]");
      if (trigger) {
        trigger.textContent = deferredInstallPrompt ? "📲 Tek Tıkla Yükle" : "📲 Telefona Yükle";
      }
    }
  }

  function openPwaGuideModal() {
    const ios = isIosDevice();
    const android = isAndroidDevice();
    const isHttp = location.protocol === "http:" || location.protocol === "https:";
    const isSecure = window.isSecureContext;

    const primaryGuide = ios
      ? `
        <div class="eyebrow" style="margin-top:4px;">iPhone / iPad (Safari) Kurulum Adımları</div>
        <div class="pwa-steps-list">
          <div class="pwa-step-box">
            <span class="flow-num">1</span>
            <span>Safari alt çubuğundaki <strong>Paylaş (↑)</strong> butonuna dokunun.</span>
          </div>
          <div class="pwa-step-box">
            <span class="flow-num">2</span>
            <span>Açılan menüyü aşağı kaydırıp <strong>"Ana Ekrana Ekle"</strong> seçeneğine dokunun.</span>
          </div>
          <div class="pwa-step-box">
            <span class="flow-num">3</span>
            <span>Sağ üstten <strong>"Ekle"</strong> butonuna basın. The Apex simgesi ana ekranınızda tam ekran uygulama olarak açılacaktır.</span>
          </div>
        </div>
      `
      : android
      ? `
        <div class="eyebrow" style="margin-top:4px;">Android (Chrome / Samsung Internet) Kurulum Adımları</div>
        <div class="pwa-steps-list">
          <div class="pwa-step-box">
            <span class="flow-num">1</span>
            <span>Tarayıcının sağ üstündeki <strong>⋮ (Üç Nokta)</strong> menüsüne dokunun.</span>
          </div>
          <div class="pwa-step-box">
            <span class="flow-num">2</span>
            <span><strong>"Uygulamayı yükle"</strong> veya <strong>"Ana ekrana ekle"</strong> seçeneğine dokunun.</span>
          </div>
          <div class="pwa-step-box">
            <span class="flow-num">3</span>
            <span>Onayladığınızda The Apex telefonunuzun uygulama menüsüne ve ana ekranına eklenir.</span>
          </div>
        </div>
      `
      : `
        <div class="eyebrow" style="margin-top:4px;">Telefon &amp; Bilgisayara Yükleme Rehberi</div>
        <div class="pwa-steps-list">
          <div class="pwa-step-box">
            <span class="flow-num">1</span>
            <span><strong>Android (Chrome):</strong> Adres çubuğundaki yükle simgesine veya <strong>⋮ Menü → Uygulamayı yükle</strong> seçeneğine dokunun.</span>
          </div>
          <div class="pwa-step-box">
            <span class="flow-num">2</span>
            <span><strong>iPhone / iPad (Safari):</strong> Alt menüden <strong>Paylaş (↑) → Ana Ekrana Ekle → Ekle</strong> adımlarını izleyin.</span>
          </div>
          <div class="pwa-step-box">
            <span class="flow-num">3</span>
            <span><strong>Bilgisayar (Chrome / Edge):</strong> Adres çubuğunun sağındaki <strong>Uygulamayı Yükle (⊕)</strong> ikonuna tıklayın.</span>
          </div>
        </div>
      `;

    openModal(`
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; gap:10px;">
        <div style="display:flex; align-items:center; gap:10px;">
          <img src="assets/icons/icon-192.png" alt="The Apex" class="pwa-banner-icon" />
          <div>
            <div class="eyebrow" style="margin-bottom:2px;">PWA Mobil Uygulama</div>
            <h3>The Apex'i Cihaza Yükle</h3>
          </div>
        </div>
        <button class="btn btn-sm" onclick="closeModal()">Kapat</button>
      </div>
      <p class="muted" style="font-size:13px; margin:0 0 12px;">
        App Store veya Google Play gerekmeden telefonunuzun ana ekranına uygulama olarak ekleyebilir, tek dokunuşla açıp salon giriş QR kodunu okutabilirsiniz.
      </p>
      ${primaryGuide}
      <div class="pwa-status-pills">
        <span class="badge ${swRegistered ? "badge-success" : "badge-warning"}">${swRegistered ? "✓ Çevrimdışı Önbellek Hazır" : "ℹ Önbellek: HTTPS/Localhost gerekir"}</span>
        <span class="badge ${isHttp && isSecure ? "badge-teal" : "badge-warning"}">${isHttp && isSecure ? "✓ Güvenli PWA Ortamı" : "ℹ Canlıda HTTPS ile otomatik yüklenir"}</span>
      </div>
    `);
  }

  window.handlePwaInstallClick = async function () {
    if (isStandaloneApp()) {
      showToast("The Apex uygulaması cihazınızda zaten yüklü!");
      return;
    }

    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === "accepted") {
          showToast("The Apex uygulaması cihazınıza yükleniyor...");
        } else {
          showToast("Yükleme iptal edildi. İstediğiniz zaman tekrar yükleyebilirsiniz.");
        }
      } catch (err) {
        openPwaGuideModal();
      } finally {
        deferredInstallPrompt = null;
        updatePwaInstallUI();
      }
      return;
    }

    openPwaGuideModal();
  };

  function initPwa() {
    window.addEventListener("beforeinstallprompt", function (e) {
      e.preventDefault();
      deferredInstallPrompt = e;
      updatePwaInstallUI();
    });

    window.addEventListener("appinstalled", function () {
      deferredInstallPrompt = null;
      updatePwaInstallUI();
      showToast("The Apex uygulaması cihazınıza başarıyla yüklendi!");
    });

    if (
      "serviceWorker" in navigator &&
      (location.protocol === "https:" ||
        location.hostname === "localhost" ||
        location.hostname === "127.0.0.1")
    ) {
      navigator.serviceWorker
        .register("./sw.js")
        .then(function () {
          swRegistered = true;
        })
        .catch(function () {
          swRegistered = false;
        });
    }

    updatePwaInstallUI();
  }

  /* =========================================================
     BAŞLATMA & SEKMELER ARASI CANLI SENKRON
     ========================================================= */
  ApexStore.onSync(function () {
    updateWebStats();
    if (currentMode === "member") {
      renderMemberArea();
      // Keep welcome banner debt/wallet fresh if shown
      const m = getLoggedInMember();
      const evt = ApexStore.getState().lastGateEvent;
      const box = document.getElementById("member-gate-result");
      if (m && evt && evt.memberId === m.id && box && !box.classList.contains("hidden")) {
        box.innerHTML = renderGateWelcomeHTML(evt, { isCrm: false });
      }
    }
  });

  document.addEventListener("DOMContentLoaded", function () {
    ApexUI.initTheme();

    const today = ApexStore.todayISO();
    const wbDate = document.getElementById("wb-date");
    if (wbDate) {
      wbDate.value = today;
      wbDate.min = today;
    }

    renderBentoGallery();
    updateWebStats();
    initPwa();

    if (location.hash === "#member") {
      switchMode("member");
    }
  });
})();
