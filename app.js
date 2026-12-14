(function () {
  const MEMBER_SESSION_KEY = "apex_gym1_member_session";
  const STAFF_SESSION_KEY = "apex_gym1_staff_session";

  const {
    esc,
    formatTL,
    showToast,
    openModal,
    closeModal,
    methodLabel,
    statusBadge,
    formatDaysLabel,
    trackSummaryBadge,
    generateQrSvg,
    renderGateWelcomeHTML
  } = ApexUI;

  let currentView = "web"; // "web" | "login" | "member" | "crm"
  let currentCrmTab = "members";
  let currentPosCategory = "Tümü";
  let currentLightboxIdx = 0;
  let posCart = [];
  let dismissedGateEventId = null;
  let pendingDeleteMemberId = null;
  let pendingDeleteStaffId = null;

  // Camera state
  let cameraStream = null;
  let cameraScanTimer = null;
  let cameraActive = false;

  // PWA state
  let deferredInstallPrompt = null;
  let swRegistered = false;

  const ROLE_META = {
    member: { label: "👤 Üye", cls: "badge-accent" },
    admin: { label: "👑 Yönetici", cls: "badge-gold" },
    reception: { label: "🖥️ Resepsiyon", cls: "badge-teal" },
    bar: { label: "🥤 Vitamin Bar", cls: "badge-indigo" }
  };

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

  function allowedTabsForRole(role) {
    if (role === "admin") return ["members", "inside", "pos", "appointments", "logs", "staff"];
    if (role === "bar") return ["pos"];
    return ["members", "inside", "pos", "appointments", "logs"];
  }

  /* =========================================================
     BİRLEŞİK OTURUM YÖNETİMİ (ÜYE / PERSONEL / YÖNETİCİ)
     ========================================================= */
  function getActiveSession() {
    // Check staff/admin session first (sessionStorage)
    try {
      const rawStaff = sessionStorage.getItem(STAFF_SESSION_KEY);
      if (rawStaff) {
        const parsed = JSON.parse(rawStaff);
        const live =
          ApexStore.getState().staff.find((s) => s.id === parsed.id) ||
          ApexStore.getState().staff.find((s) => s.username === parsed.username);
        if (live && live.active) {
          return {
            accountType: "staff",
            id: live.id,
            username: live.username,
            displayName: live.displayName,
            role: live.role
          };
        }
        sessionStorage.removeItem(STAFF_SESSION_KEY);
      }
    } catch (e) {}

    // Check member session (localStorage)
    try {
      const memberId = localStorage.getItem(MEMBER_SESSION_KEY);
      if (memberId) {
        const liveMember = ApexStore.getState().members.find((m) => m.id === memberId);
        if (liveMember) {
          return {
            accountType: "member",
            id: liveMember.id,
            displayName: liveMember.name,
            role: "member",
            member: liveMember
          };
        }
        localStorage.removeItem(MEMBER_SESSION_KEY);
      }
    } catch (e) {}

    return null;
  }

  function saveSession(authRes) {
    try {
      sessionStorage.removeItem(STAFF_SESSION_KEY);
      localStorage.removeItem(MEMBER_SESSION_KEY);
      if (!authRes) return;
      if (authRes.accountType === "staff") {
        sessionStorage.setItem(STAFF_SESSION_KEY, JSON.stringify(authRes.staff));
      } else if (authRes.accountType === "member") {
        localStorage.setItem(MEMBER_SESSION_KEY, authRes.member.id);
      }
    } catch (e) {}
  }

  function isAdminRole() {
    const s = getActiveSession();
    return Boolean(s && s.accountType === "staff" && s.role === "admin");
  }

  function updateTopbarSessionUI() {
    const sess = getActiveSession();
    const portalBtn = document.getElementById("nav-portal-btn");
    const chip = document.getElementById("topbar-session-chip");
    const badge = document.getElementById("topbar-role-badge");
    const nameEl = document.getElementById("topbar-user-name");

    if (!sess) {
      if (portalBtn) portalBtn.textContent = "Giriş Yap";
      if (chip) chip.classList.add("hidden");
      return;
    }

    const meta = ROLE_META[sess.role] || ROLE_META.member;
    if (portalBtn) portalBtn.textContent = sess.accountType === "member" ? "Üye Panelim" : "Yönetim Paneli";
    if (chip) chip.classList.remove("hidden");
    if (badge) {
      badge.textContent = meta.label;
      badge.className = "badge " + meta.cls;
    }
    if (nameEl) nameEl.textContent = sess.displayName;
  }

  window.navigateView = function (target, skipScroll) {
    const sess = getActiveSession();
    let resolved = target;

    if (target === "portal") {
      if (!sess) resolved = "login";
      else resolved = sess.accountType === "member" ? "member" : "crm";
    } else if (target === "member" && (!sess || sess.accountType !== "member")) {
      resolved = "login";
    } else if (target === "crm" && (!sess || sess.accountType !== "staff")) {
      resolved = "login";
    }

    if (currentView === "member" && resolved !== "member") {
      stopMemberQrCamera();
    }

    currentView = resolved;
    ["web", "login", "member", "crm"].forEach((v) => {
      const el = document.getElementById("view-" + v);
      if (el) el.classList.toggle("hidden", v !== resolved);
    });

    document.querySelectorAll(".nav-pill").forEach((btn) => {
      const isWebBtn = btn.dataset.view === "web";
      btn.classList.toggle("active", isWebBtn ? resolved === "web" : resolved !== "web");
    });

    updateTopbarSessionUI();

    if (resolved === "web") updateWebStats();
    if (resolved === "member") renderMemberDashboard();
    if (resolved === "crm") applyCrmRoleLayoutAndRender();

    if (!skipScroll) window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /* =========================================================
     TEK EKRAN OTOMATİK YETKİ YÖNLENDİRMELİ GİRİŞ
     ========================================================= */
  window.handleUnifiedLogin = function (e) {
    e.preventDefault();
    const idVal = document.getElementById("ul-identifier").value;
    const secretVal = document.getElementById("ul-secret").value;
    const res = ApexStore.authenticateUnified(idVal, secretVal);
    if (!res.ok) {
      showToast(res.message, true);
      return;
    }
    saveSession(res);
    e.target.reset();
    const gateRes = document.getElementById("member-gate-result");
    if (gateRes) {
      gateRes.classList.add("hidden");
      gateRes.innerHTML = "";
    }
    const welcomeName = res.accountType === "member" ? res.member.name : res.staff.displayName;
    showToast(`Hoş geldiniz, ${welcomeName}!`);
    navigateView(res.accountType === "member" ? "member" : "crm");
  };

  window.logoutUnified = function () {
    stopMemberQrCamera();
    saveSession(null);
    posCart = [];
    pendingDeleteMemberId = null;
    pendingDeleteStaffId = null;
    closeModal();
    const gateRes = document.getElementById("member-gate-result");
    if (gateRes) {
      gateRes.classList.add("hidden");
      gateRes.innerHTML = "";
    }
    showToast("Oturumunuz güvenli şekilde kapatıldı.");
    navigateView("login");
  };

  /* =========================================================
     WEB SİTESİ: GALERİ, DOLULUK & ONLINE RANDEVU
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
    openLightbox((currentLightboxIdx + delta + GALLERY_PHOTOS.length) % GALLERY_PHOTOS.length);
  };

  function updateWebStats() {
    const s = ApexStore.getState();
    const stats = ApexStore.getAnalytics();
    const today = ApexStore.todayISO();
    const todayCount = s.appointments.filter((a) => a.date === today && a.status !== "İptal").length;
    const freeSlots = Math.max(0, 12 - todayCount);
    const slotFillPct = Math.min(100, Math.round((todayCount / 12) * 100));

    const slotsEl = document.getElementById("web-open-slots");
    if (slotsEl) slotsEl.textContent = freeSlots + " Boş Slot";
    const slotsBar = document.getElementById("web-slots-bar");
    if (slotsBar) slotsBar.style.width = Math.max(12, slotFillPct) + "%";

    const gymPct = Math.min(92, 26 + stats.insideGymCount * 8 + stats.todayGymCheckIns * 2);
    const gymStatus = gymPct < 50 ? "Sakin" : gymPct < 75 ? "Orta" : "Yoğun";
    const gymLbl = document.getElementById("web-gym-occ-label");
    const gymBar = document.getElementById("web-gym-occ-bar");
    if (gymLbl) gymLbl.textContent = `%${gymPct} • ${gymStatus}`;
    if (gymBar) gymBar.style.width = gymPct + "%";

    const spaPct = Math.min(88, 20 + stats.insideSpaCount * 9 + stats.todaySpaCheckIns * 2);
    const spaLbl = document.getElementById("web-spa-occ-label");
    const spaBar = document.getElementById("web-spa-occ-bar");
    if (spaLbl) spaLbl.textContent = `%${spaPct} • 28°C`;
    if (spaBar) spaBar.style.width = spaPct + "%";

    const liveBadge = document.getElementById("web-live-inside-badge");
    if (liveBadge) liveBadge.textContent = `${stats.insideCount} Üye Salonda`;
  }

  window.selectPackageForBooking = function (serviceLabel) {
    const sel = document.getElementById("wb-service");
    const exactMatch = Array.from(sel.options).find((opt) => opt.value === serviceLabel || opt.text === serviceLabel);
    if (exactMatch) sel.value = exactMatch.value;
    document.getElementById("web-booking").scrollIntoView({ behavior: "smooth" });
    showToast("Kayıt türü seçildi, bilgilerinizi girip gönderebilirsiniz.");
  };

  window.goToBookingFromMember = function () {
    const sess = getActiveSession();
    navigateView("web", true);
    if (sess && sess.accountType === "member") {
      const nameEl = document.getElementById("wb-name");
      const phoneEl = document.getElementById("wb-phone");
      if (nameEl) nameEl.value = sess.member.name;
      if (phoneEl) phoneEl.value = sess.member.phone;
    }
    setTimeout(() => {
      const target = document.getElementById("web-booking");
      if (target) target.scrollIntoView({ behavior: "smooth" });
    }, 60);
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
      (m) => (pKey.length >= 10 && ApexStore.phoneKey(m.phone) === pKey) || ApexStore.trLower(m.name) === ApexStore.trLower(name)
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
    showToast("Randevunuz başarıyla oluşturuldu!");
  };

  /* =========================================================
     ÜYE PORTALI & KAMERA QR GİRİŞ-ÇIKIŞ
     ========================================================= */
  function renderMemberDashboard() {
    const sess = getActiveSession();
    if (!sess || sess.accountType !== "member") return;
    const m = sess.member;
    const s = ApexStore.getState();

    document.getElementById("mp-header-name").textContent = m.name;

    const insideWrap = document.getElementById("mp-inside-status-wrap");
    if (insideWrap) {
      insideWrap.innerHTML = m.insideArea
        ? `<span class="badge badge-success"><span class="live-dot"></span>İçeride: ${esc(m.insideArea)}</span>
           <button class="btn btn-sm btn-teal" onclick="memberDirectCheckOut()">Salondan Çıkış Yap</button>`
        : `<span class="badge badge-accent">${esc(m.code)} • Girişe Hazır</span>`;
    }

    const badgeText = m.gym.active && m.spa.active ? "Gym + Spa" : m.gym.active ? "Sadece Gym" : m.spa.active ? "Sadece Spa" : "Üyelik Yok";
    document.getElementById("mp-name").textContent = m.name;
    document.getElementById("mp-pkg-badge").textContent = badgeText;
    document.getElementById("mp-qr").innerHTML = generateQrSvg("APEX:" + m.code, 136);
    document.getElementById("mp-code").textContent = m.code;

    document.getElementById("mp-gym").textContent = m.gym.active ? `${formatDaysLabel(m.gym)} • ${m.gym.ptSessions} PT` : "Kayıt yok";
    document.getElementById("mp-gym-end").textContent = m.gym.active ? `Bitiş: ${ApexStore.formatDateTR(m.gym.endDate)}` : "Spor salonu üyeliği yok";
    document.getElementById("mp-spa").textContent = m.spa.active ? `${formatDaysLabel(m.spa)} • ${m.spa.massageSessions} Masaj` : "Kayıt yok";
    document.getElementById("mp-spa-end").textContent = m.spa.active ? `Bitiş: ${ApexStore.formatDateTR(m.spa.endDate)}` : "Spa & Havuz üyeliği yok";

    document.getElementById("mp-wallet").textContent = formatTL(m.walletBalance);
    const tabEl = document.getElementById("mp-tab");
    tabEl.textContent = formatTL(m.tabBalance);
    tabEl.style.color = m.tabBalance > 0 ? "#fbbf24" : "#4ade80";

    const today = ApexStore.todayISO();
    const myLogs = s.checkIns.filter((c) => c.memberId === m.id).slice(0, 10);
    document.getElementById("mp-checkins-tbody").innerHTML = myLogs.length
      ? myLogs
          .map(
            (c) => `
          <tr>
            <td>${c.date === today ? "Bugün" : esc(ApexStore.formatDateTR(c.date))}</td>
            <td><span class="badge ${c.area.includes("Spa") ? "badge-teal" : "badge-accent"}">${esc(c.area)}</span></td>
            <td class="tabular"><strong>${esc(c.time)}</strong>${c.checkOutTime ? " → " + esc(c.checkOutTime) : ""}</td>
            <td class="tabular muted">${c.durationMin ? esc(ApexStore.formatDurationTR(c.durationMin)) : "Devam ediyor"}</td>
            <td>${c.checkOutTime ? '<span class="badge badge-accent">Çıkış</span>' : '<span class="badge badge-success">İçeride</span>'}</td>
          </tr>
        `
          )
          .join("")
      : '<tr><td colspan="5" class="muted">Henüz giriş-çıkış kaydınız yok.</td></tr>';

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
  }

  function processMemberGateQr(qrPayload) {
    const sess = getActiveSession();
    if (!sess || sess.accountType !== "member") {
      showToast("Önce üye hesabınıza giriş yapmalısınız.", true);
      return;
    }
    const res = ApexStore.scanGateQrForMember(sess.id, qrPayload);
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
      showToast(res.message);
    } else {
      showToast(res.message, true);
    }
    renderMemberDashboard();
    updateWebStats();
  }

  window.memberDirectCheckOut = function () {
    const sess = getActiveSession();
    if (!sess || sess.accountType !== "member") return;
    const res = ApexStore.checkOutMember(sess.id, "Mobil Çıkış");
    const box = document.getElementById("member-gate-result");
    if (res.ok && box) {
      box.innerHTML = renderGateWelcomeHTML(res, { isCrm: false });
      box.classList.remove("hidden");
      showToast(res.message);
    } else if (!res.ok) {
      showToast(res.message, true);
    }
    renderMemberDashboard();
    updateWebStats();
  };

  window.simulateGateScan = function (code) {
    processMemberGateQr(code);
  };

  window.handleManualGateQr = function (e) {
    e.preventDefault();
    const inp = document.getElementById("manual-gate-qr-input");
    if (!inp || !inp.value.trim()) {
      showToast("Lütfen kapı QR kodunu girin (örn: APEX-GATE:GYM).", true);
      return;
    }
    processMemberGateQr(inp.value);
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
      statusEl.textContent = "Kamera erişimi için HTTPS bağlantısı gerekir. Manuel giriş veya hızlı kapı QR butonlarını kullanabilirsiniz.";
      return;
    }
    try {
      statusEl.textContent = "Kamera izni bekleniyor...";
      cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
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
            if (codes && codes.length > 0 && codes[0].rawValue) processMemberGateQr(codes[0].rawValue);
          } catch (err) {}
        }, 300);
      } else if (typeof window.jsQR === "function") {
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
            if (decoded && decoded.data) processMemberGateQr(decoded.data);
          } catch (err) {}
        }, 280);
      } else {
        statusEl.textContent = "Kamera açık; QR çözücü yüklenemedi. Aşağıdaki manuel giriş alanını kullanabilirsiniz.";
      }
    } catch (err) {
      statusEl.textContent = "Kamera açılamadı (" + (err && err.name ? err.name : "izin reddedildi") + "). Manuel giriş veya hızlı butonları kullanabilirsiniz.";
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
     YETKİLİ & PERSONEL CRM WORKSPACE
     ========================================================= */
  function applyCrmRoleLayoutAndRender() {
    const sess = getActiveSession();
    if (!sess || sess.accountType !== "staff") return;

    const allowed = allowedTabsForRole(sess.role);
    const isBarOnly = sess.role === "bar";

    document.querySelectorAll(".sidebar-btn").forEach((btn) => {
      btn.classList.toggle("hidden", !allowed.includes(btn.dataset.crm));
    });

    const newMemberBtn = document.getElementById("btn-new-member-top");
    const gateQrBtn = document.getElementById("btn-gate-qr-top");
    const scannerForm = document.getElementById("crm-quick-scanner-form");
    const kpiGrid = document.getElementById("crm-kpis");
    const adminBackup = document.getElementById("admin-only-backup-controls");

    if (newMemberBtn) newMemberBtn.classList.toggle("hidden", isBarOnly);
    if (gateQrBtn) gateQrBtn.classList.toggle("hidden", isBarOnly);
    if (scannerForm) scannerForm.classList.toggle("hidden", isBarOnly);
    if (kpiGrid) kpiGrid.classList.toggle("hidden", isBarOnly);
    if (adminBackup) adminBackup.classList.toggle("hidden", sess.role !== "admin");
    if (isBarOnly) {
      const box = document.getElementById("crm-gate-welcome");
      if (box) box.classList.add("hidden");
    }

    if (!allowed.includes(currentCrmTab)) currentCrmTab = allowed[0];
    setCrmTab(currentCrmTab);
  }

  window.setCrmTab = function (tab) {
    const sess = getActiveSession();
    if (!sess || sess.accountType !== "staff") return;
    const allowed = allowedTabsForRole(sess.role);
    const target = allowed.includes(tab) ? tab : allowed[0];
    currentCrmTab = target;

    ["members", "inside", "pos", "appointments", "logs", "staff"].forEach((t) => {
      const el = document.getElementById("crm-panel-" + t);
      if (el) el.classList.toggle("hidden", t !== target);
    });
    document.querySelectorAll(".sidebar-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.crm === target);
    });
    renderCrmAll();
  };

  function renderCrmAll() {
    const sess = getActiveSession();
    if (!sess || sess.accountType !== "staff") return;
    if (sess.role !== "bar") {
      renderCrmGateWelcome();
      renderKpis();
      renderMembersTable();
      renderInsideView();
      renderAppointmentsView();
      renderLogsView();
    }
    renderPosView();
    if (sess.role === "admin") renderStaffView();
  }

  function renderCrmGateWelcome() {
    const box = document.getElementById("crm-gate-welcome");
    if (!box) return;
    const evt = ApexStore.getState().lastGateEvent;
    if (!evt || evt.id === dismissedGateEventId) {
      box.classList.add("hidden");
      box.innerHTML = "";
      return;
    }
    box.innerHTML = renderGateWelcomeHTML(evt, { isCrm: true });
    box.classList.remove("hidden");
  }

  window.dismissCrmGateWelcome = function () {
    const evt = ApexStore.getState().lastGateEvent;
    if (evt) dismissedGateEventId = evt.id;
    const box = document.getElementById("crm-gate-welcome");
    if (box) box.classList.add("hidden");
  };

  window.quickGateSettleTab = function (memberId) {
    const res = ApexStore.settleTab(memberId);
    if (res.ok) {
      showToast(`${formatTL(res.amount)} açık borç tahsil edildi.`);
      renderCrmAll();
    } else showToast(res.message, true);
  };

  window.handleQuickScanner = function (e) {
    e.preventDefault();
    const q = document.getElementById("quick-scan-input").value;
    const area = document.getElementById("quick-scan-area").value;
    const m = ApexStore.findMember(q);
    if (!m) {
      showToast("Girilen kod, QR, isim veya telefonla eşleşen üye bulunamadı.", true);
      return;
    }
    if (m.insideArea === area) {
      quickCheckOut(m.id, "Resepsiyon Çıkış");
    } else {
      quickCheckIn(m.id, area, "Resepsiyon Turnike");
    }
    document.getElementById("quick-scan-input").value = "";
  };

  window.handleQuickScanInspect = function () {
    const m = ApexStore.findMember(document.getElementById("quick-scan-input").value);
    if (!m) {
      showToast("Geçerli bir üye kodu (APX-1001) veya isim girin.", true);
      return;
    }
    openMemberModal(m.id);
  };

  window.quickCheckIn = function (memberId, area, source) {
    dismissedGateEventId = null;
    const res = ApexStore.checkInMember(memberId, area, source || "Resepsiyon Turnike");
    if (!res.ok) {
      showToast(res.message, true);
      renderCrmAll();
      return;
    }
    const warn = res.tabBalance > 0 ? ` • Açık Borç: ${formatTL(res.tabBalance)}` : "";
    showToast(`Hoş geldiniz ${res.memberName} → ${res.area}${warn}`);
    renderCrmAll();
  };

  window.quickCheckOut = function (memberId, source) {
    dismissedGateEventId = null;
    const res = ApexStore.checkOutMember(memberId, source || "Resepsiyon Çıkış");
    if (!res.ok) {
      showToast(res.message, true);
      return;
    }
    showToast(res.message);
    renderCrmAll();
  };

  window.openGateQrModal = function () {
    const gymQr = generateQrSvg(ApexStore.GATE_CODES.GYM.code, 176);
    const spaQr = generateQrSvg(ApexStore.GATE_CODES.SPA.code, 176);
    openModal(`
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; gap:10px;">
        <div>
          <div class="eyebrow">Turnike / Salon Giriş-Çıkış QR Kodları</div>
          <h3>Kapı Giriş QR Posterleri</h3>
        </div>
        <button class="btn btn-sm no-print" onclick="closeModal()">Kapat</button>
      </div>
      <p class="muted" style="font-size:13px; margin:0 0 12px;">
        Üyeler telefonlarından giriş yapıp salondaki bu QR kodlarını okuttuğunda giriş/çıkış kaydedilir; kalan süre, bitiş tarihi, bakiye ve borç bilgisi anında gösterilir.
      </p>
      <div class="gate-poster-grid">
        <div class="gate-poster">
          <span class="badge badge-accent">Turnike 01 • Spor Salonu</span>
          <h4 style="margin:8px 0 10px;">Spor Salonu QR</h4>
          <div class="qr-box">${gymQr}</div>
          <div class="gate-poster-code">${esc(ApexStore.GATE_CODES.GYM.code)}</div>
          <div class="muted" style="font-size:11.5px; margin-top:4px;">08:00 – 22:00 • Giriş &amp; Çıkış</div>
        </div>
        <div class="gate-poster" style="border-color:rgba(45, 212, 191, 0.4);">
          <span class="badge badge-teal">Turnike 02 • Spa &amp; Havuz</span>
          <h4 style="margin:8px 0 10px;">Spa &amp; Açık Havuz QR</h4>
          <div class="qr-box">${spaQr}</div>
          <div class="gate-poster-code" style="color:var(--teal);">${esc(ApexStore.GATE_CODES.SPA.code)}</div>
          <div class="muted" style="font-size:11.5px; margin-top:4px;">13:00 – 00:00 • Giriş &amp; Çıkış</div>
        </div>
      </div>
      <div class="no-print" style="display:flex; justify-content:flex-end; margin-top:12px;">
        <button class="btn btn-primary" onclick="window.print()">🖨️ Kapı QR'larını Yazdır</button>
      </div>
    `);
  };

  function renderKpis() {
    const s = ApexStore.getState();
    const stats = ApexStore.getAnalytics();
    const activeGym = s.members.filter((m) => ApexStore.isTrackValid(m.gym)).length;
    const activeSpa = s.members.filter((m) => ApexStore.isTrackValid(m.spa)).length;
    const todayAppts = s.appointments.filter((a) => a.date === ApexStore.todayISO() && a.status !== "İptal").length;
    const openTabTotal = s.members.reduce((sum, m) => sum + (m.tabBalance || 0), 0);

    const sbMem = document.getElementById("sb-members-cnt");
    const sbIn = document.getElementById("sb-inside-cnt");
    const sbAppt = document.getElementById("sb-appts-cnt");
    if (sbMem) sbMem.textContent = s.members.length;
    if (sbIn) sbIn.textContent = stats.insideCount;
    if (sbAppt) sbAppt.textContent = todayAppts;

    document.getElementById("crm-kpis").innerHTML = `
      <div class="kpi-card kpi-green">
        <div class="kpi-label"><span class="live-dot"></span>Şu An Salonda</div>
        <div class="kpi-value" style="color:var(--success);">${stats.insideCount}</div>
        <div class="kpi-sub">Gym: ${stats.insideGymCount} • Spa: ${stats.insideSpaCount}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Aktif Spor Salonu</div>
        <div class="kpi-value">${activeGym}</div>
        <div class="kpi-sub">Geçerli Gym üyeliği</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Aktif Spa &amp; Havuz</div>
        <div class="kpi-value" style="color:var(--teal);">${activeSpa}</div>
        <div class="kpi-sub">Geçerli Spa üyeliği</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Bugünkü Giriş</div>
        <div class="kpi-value">${s.dailyCheckInBase + stats.todayCheckInCount}</div>
        <div class="kpi-sub">Turnike &amp; Mobil QR</div>
      </div>
      <div class="kpi-card kpi-gold">
        <div class="kpi-label">Açık Bar Borcu</div>
        <div class="kpi-value" style="color:var(--warning);">${formatTL(openTabTotal)}</div>
        <div class="kpi-sub">Tahsil edilecek bakiye</div>
      </div>
    `;
  }

  window.renderMembersTable = function () {
    const s = ApexStore.getState();
    const q = ApexStore.trLower(document.getElementById("crm-member-search").value);
    const filter = document.getElementById("crm-member-filter").value;
    const tbody = document.getElementById("crm-members-tbody");

    const rows = s.members
      .filter((m) => ApexStore.trLower(`${m.name} ${m.phone} ${m.code}`).includes(q))
      .filter((m) => {
        if (filter === "inside") return Boolean(m.insideArea);
        if (filter === "gym") return m.gym.active;
        if (filter === "spa") return m.spa.active;
        if (filter === "both") return m.gym.active && m.spa.active;
        if (filter === "expiring") return ApexStore.isTrackExpiring(m.gym) || ApexStore.isTrackExpiring(m.spa);
        if (filter === "hasTab") return m.tabBalance > 0;
        if (filter === "frozen") return m.gym.frozen || m.spa.frozen;
        return true;
      });

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="muted" style="text-align:center; padding:24px;">Eşleşen üye bulunamadı.</td></tr>';
      return;
    }

    tbody.innerHTML = rows
      .map((m) => {
        const insideBadge = m.insideArea
          ? `<span class="badge badge-success" style="margin-left:6px;"><span class="live-dot"></span>${esc(m.insideArea)}</span>`
          : "";
        const tabCell = m.tabBalance > 0 ? `<strong class="tabular" style="color:var(--warning);">${formatTL(m.tabBalance)}</strong>` : '<span class="muted">0 TL</span>';
        return `
          <tr>
            <td>
              <div style="display:flex; align-items:center; flex-wrap:wrap;"><strong>${esc(m.name)}</strong>${insideBadge}</div>
              <div class="muted" style="font-size:11.5px;">${esc(m.code)} • ${esc(m.phone)}</div>
              <div class="muted" style="font-size:11px;">Son giriş: ${esc(ApexStore.formatLastCheckIn(m))}</div>
            </td>
            <td>${trackSummaryBadge(m.gym, "PT", m.gym.ptSessions)}</td>
            <td>${trackSummaryBadge(m.spa, "Masaj", m.spa.massageSessions)}</td>
            <td class="tabular" style="color:var(--teal); font-weight:600;">${formatTL(m.walletBalance)}</td>
            <td>${tabCell}</td>
            <td style="text-align:right; white-space:nowrap;">
              ${
                m.insideArea
                  ? `<button class="btn btn-sm btn-gold" onclick="quickCheckOut('${esc(m.id)}', 'Resepsiyon Çıkış')">Çıkış Ver</button>`
                  : `<button class="btn btn-sm" onclick="quickCheckIn('${esc(m.id)}', 'Spor Salonu', 'Resepsiyon Turnike')" ${!m.gym.active ? "disabled" : ""}>Gym</button>
                     <button class="btn btn-sm btn-teal" onclick="quickCheckIn('${esc(m.id)}', 'Spa & Havuz', 'Resepsiyon Turnike')" ${!m.spa.active ? "disabled" : ""}>Spa</button>`
              }
              <button class="btn btn-sm btn-primary" onclick="openMemberModal('${esc(m.id)}')">Yönet</button>
            </td>
          </tr>
        `;
      })
      .join("");
  };

  function renderInsideView() {
    const s = ApexStore.getState();
    const inside = s.members.filter((m) => Boolean(m.insideArea));
    const badge = document.getElementById("inside-live-summary");
    if (badge) badge.textContent = `${inside.length} Üye İçeride`;

    const tbody = document.getElementById("crm-inside-tbody");
    if (tbody) {
      tbody.innerHTML = inside.length
        ? inside
            .map(
              (m) => `
          <tr>
            <td><strong>${esc(m.name)}</strong><div class="muted" style="font-size:11.5px;">${esc(m.code)} • ${esc(m.phone)}</div></td>
            <td><span class="badge ${m.insideArea === "Spa & Havuz" ? "badge-teal" : "badge-accent"}">${esc(m.insideArea)}</span></td>
            <td class="tabular"><strong>${esc(m.lastCheckInTime || "-")}</strong></td>
            <td class="tabular" style="color:${m.tabBalance > 0 ? "var(--warning)" : "var(--success)"}; font-weight:700;">${formatTL(m.tabBalance)}</td>
            <td style="text-align:right;"><button class="btn btn-sm btn-gold" onclick="quickCheckOut('${esc(m.id)}', 'Resepsiyon Çıkış')">Çıkış Yap</button></td>
          </tr>
        `
            )
            .join("")
        : '<tr><td colspan="5" class="muted" style="text-align:center; padding:18px;">Şu an salonda kayıtlı üye bulunmuyor.</td></tr>';
    }

    const today = ApexStore.todayISO();
    const logsTbody = document.getElementById("crm-checkins-tbody");
    if (logsTbody) {
      logsTbody.innerHTML = s.checkIns.length
        ? s.checkIns
            .slice(0, 25)
            .map(
              (c) => `
          <tr>
            <td>${c.date === today ? "Bugün" : esc(ApexStore.formatDateTR(c.date))}</td>
            <td><strong>${esc(c.memberName)}</strong> <span class="muted" style="font-size:11px;">${esc(c.memberCode || "")}</span></td>
            <td><span class="badge ${c.area.includes("Spa") ? "badge-teal" : "badge-accent"}">${esc(c.area)}</span></td>
            <td class="tabular"><strong>${esc(c.time)}</strong>${c.checkOutTime ? " → " + esc(c.checkOutTime) : " (İçeride)"}</td>
            <td class="tabular muted">${c.durationMin ? esc(ApexStore.formatDurationTR(c.durationMin)) : "—"}</td>
            <td class="muted" style="font-size:12px;">${esc(c.source || "Turnike / QR")}</td>
          </tr>
        `
            )
            .join("")
        : '<tr><td colspan="6" class="muted" style="text-align:center; padding:18px;">Henüz hareket yok.</td></tr>';
    }
  }

  /* =========================================================
     ÜYE MODALLARI (EKLE, YÖNET, DÜZENLE, SİL, TAHSİLAT)
     ========================================================= */
  window.toggleNewMemberTrack = function (track) {
    const checked = document.getElementById("nm-" + track + "-active").checked;
    document.getElementById("nm-" + track + "-fields").classList.toggle("hidden", !checked);
  };

  window.openNewMemberModal = function () {
    openModal(`
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
        <h3>Yeni Üye Kaydı (Ayrı Gym &amp; Spa)</h3>
        <button class="btn btn-sm" onclick="closeModal()">Kapat</button>
      </div>
      <form class="form-grid" onsubmit="submitNewMember(event)">
        <div class="field"><label>Ad Soyad</label><input id="nm-name" class="input" required placeholder="Örn: Selçuk Aksoy" /></div>
        <div class="field"><label>Telefon</label><input id="nm-phone" class="input" required placeholder="05XX XXX XX XX" /></div>
        <div class="field full">
          <div class="track-box active-gym">
            <label class="track-head" style="cursor:pointer;"><span>1. Spor Salonu (Gym) Üyeliği</span><input id="nm-gym-active" type="checkbox" checked onchange="toggleNewMemberTrack('gym')" /></label>
            <div id="nm-gym-fields" class="form-grid">
              <div class="field full"><label>Gym Paketi</label><select id="nm-gym-plan" class="select"><option>Apex Fit (Standart)</option><option>Apex Fit + PT</option></select></div>
              <div class="field"><label>Süre (Gün)</label><input id="nm-gym-days" type="number" class="input" value="30" min="1" /></div>
              <div class="field"><label>PT Seans</label><input id="nm-gym-sessions" type="number" class="input" value="0" min="0" /></div>
            </div>
          </div>
        </div>
        <div class="field full">
          <div class="track-box active-spa">
            <label class="track-head" style="cursor:pointer;"><span>2. Spa &amp; Havuz Üyeliği</span><input id="nm-spa-active" type="checkbox" onchange="toggleNewMemberTrack('spa')" /></label>
            <div id="nm-spa-fields" class="form-grid hidden">
              <div class="field full"><label>Spa Paketi</label><select id="nm-spa-plan" class="select"><option>Havuz &amp; Termal (Sauna/Hamam)</option><option>Havuz &amp; Termal + Masaj</option><option>Spa + Masaj VIP</option></select></div>
              <div class="field"><label>Süre (Gün)</label><input id="nm-spa-days" type="number" class="input" value="30" min="1" /></div>
              <div class="field"><label>Masaj Seans</label><input id="nm-spa-sessions" type="number" class="input" value="2" min="0" /></div>
            </div>
          </div>
        </div>
        <div class="field"><label>Başlangıç Cüzdan (TL)</label><input id="nm-wallet" type="number" class="input" value="500" min="0" /></div>
        <div class="field"><label>Açık Hesap Limiti (TL)</label><input id="nm-limit" type="number" class="input" value="1500" min="0" /></div>
        <div class="field full"><label>Mobil Giriş PIN (Opsiyonel — boşsa telefonun son 4 hanesi)</label><input id="nm-pin" class="input" inputmode="numeric" maxlength="6" placeholder="Örn: 4321" /></div>
        <div class="field full"><button type="submit" class="btn btn-primary" style="width:100%;">Üyeyi Oluştur</button></div>
      </form>
    `);
  };

  window.submitNewMember = function (e) {
    e.preventDefault();
    const res = ApexStore.addMember({
      name: document.getElementById("nm-name").value,
      phone: document.getElementById("nm-phone").value,
      pin: document.getElementById("nm-pin").value,
      gymActive: document.getElementById("nm-gym-active").checked,
      gymPlan: document.getElementById("nm-gym-plan").value,
      gymDays: document.getElementById("nm-gym-days").value,
      ptSessions: document.getElementById("nm-gym-sessions").value,
      spaActive: document.getElementById("nm-spa-active").checked,
      spaPlan: document.getElementById("nm-spa-plan").value,
      spaDays: document.getElementById("nm-spa-days").value,
      massageSessions: document.getElementById("nm-spa-sessions").value,
      walletBalance: document.getElementById("nm-wallet").value,
      creditLimit: document.getElementById("nm-limit").value
    });
    if (!res.ok) { showToast(res.message, true); return; }
    closeModal();
    showToast(`${res.member.name} (${res.member.code} • PIN: ${res.member.pin}) kaydedildi!`);
    renderCrmAll();
  };

  window.openMemberModal = function (memberId) {
    pendingDeleteMemberId = null;
    const s = ApexStore.getState();
    const m = s.members.find((x) => x.id === memberId);
    if (!m) return;
    const txs = s.transactions.filter((t) => t.memberId === m.id).slice(0, 8);
    const adminCanDelete = isAdminRole();

    openModal(`
      <div style="display:flex; justify-content:space-between; align-items:start; gap:12px; margin-bottom:14px;">
        <div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <span class="badge badge-accent">${esc(m.code)}</span>
            <span class="badge badge-teal">PIN: ${esc(m.pin)}</span>
            ${m.insideArea ? `<span class="badge badge-success">İçeride: ${esc(m.insideArea)}</span>` : ""}
          </div>
          <h3 style="margin-top:6px;">${esc(m.name)}</h3>
          <div class="muted" style="font-size:12.5px;">${esc(m.phone)} • Son giriş: ${esc(ApexStore.formatLastCheckIn(m))}</div>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-sm" onclick="toggleEditMemberForm()">Düzenle</button>
          <button class="btn btn-sm" onclick="closeModal()">Kapat</button>
        </div>
      </div>

      <form id="edit-member-form" class="form-grid occ-card hidden" style="margin-bottom:14px;" onsubmit="submitEditMember(event, '${esc(m.id)}')">
        <div class="field"><label>Ad Soyad</label><input id="em-name" class="input" required value="${esc(m.name)}" /></div>
        <div class="field"><label>Telefon</label><input id="em-phone" class="input" required value="${esc(m.phone)}" /></div>
        <div class="field"><label>Mobil PIN</label><input id="em-pin" class="input" inputmode="numeric" maxlength="6" required value="${esc(m.pin)}" /></div>
        <div class="field"><label>Açık Hesap Limiti (TL)</label><input id="em-limit" type="number" min="0" class="input" required value="${m.creditLimit}" /></div>
        <div class="field full" style="display:flex; justify-content:space-between; gap:8px; flex-direction:row;">
          <button type="submit" class="btn btn-sm btn-primary">Kaydet</button>
          ${adminCanDelete ? `<button type="button" id="btn-delete-member" class="btn btn-sm btn-danger" onclick="requestDeleteMember('${esc(m.id)}')">Üyeyi Sil (Yönetici)</button>` : ""}
        </div>
      </form>

      <div class="two-col" style="gap:12px; margin-bottom:14px;">
        <div class="track-box active-gym">
          <div class="track-head"><span>Spor Salonu</span>${m.gym.active ? '<span class="badge badge-accent">Kayıtlı</span>' : '<span class="muted" style="font-size:11px;">Yok</span>'}</div>
          ${
            m.gym.active
              ? `<div style="font-size:12.5px; margin-bottom:10px;"><div>${esc(m.gym.plan)}</div><div>Durum: <strong>${esc(formatDaysLabel(m.gym))}</strong></div><div class="muted">Bitiş: <strong>${esc(ApexStore.formatDateTR(m.gym.endDate))}</strong> • PT: <strong>${m.gym.ptSessions}</strong></div></div>
                 <div style="display:flex; flex-wrap:wrap; gap:6px;">
                   <button class="btn btn-sm" onclick="modalUseSession('${esc(m.id)}', 'gym')" ${m.gym.ptSessions <= 0 ? "disabled" : ""}>-1 PT</button>
                   <button class="btn btn-sm btn-primary" onclick="modalExtendTrack('${esc(m.id)}', 'gym', 30, 0)">+30 Gün</button>
                   <button class="btn btn-sm" onclick="modalFreezeTrack('${esc(m.id)}', 'gym')">${m.gym.frozen ? "Aç" : "Dondur"}</button>
                 </div>`
              : `<button class="btn btn-sm btn-primary" onclick="modalExtendTrack('${esc(m.id)}', 'gym', 30, 1)">+ Gym Kaydı Ekle (30g)</button>`
          }
        </div>
        <div class="track-box active-spa">
          <div class="track-head"><span>Spa &amp; Havuz</span>${m.spa.active ? '<span class="badge badge-teal">Kayıtlı</span>' : '<span class="muted" style="font-size:11px;">Yok</span>'}</div>
          ${
            m.spa.active
              ? `<div style="font-size:12.5px; margin-bottom:10px;"><div>${esc(m.spa.plan)}</div><div>Durum: <strong>${esc(formatDaysLabel(m.spa))}</strong></div><div class="muted">Bitiş: <strong>${esc(ApexStore.formatDateTR(m.spa.endDate))}</strong> • Masaj: <strong>${m.spa.massageSessions}</strong></div></div>
                 <div style="display:flex; flex-wrap:wrap; gap:6px;">
                   <button class="btn btn-sm" onclick="modalUseSession('${esc(m.id)}', 'spa')" ${m.spa.massageSessions <= 0 ? "disabled" : ""}>-1 Masaj</button>
                   <button class="btn btn-sm btn-teal" onclick="modalExtendTrack('${esc(m.id)}', 'spa', 30, 1)">+30g &amp; +1 Masaj</button>
                   <button class="btn btn-sm" onclick="modalFreezeTrack('${esc(m.id)}', 'spa')">${m.spa.frozen ? "Aç" : "Dondur"}</button>
                 </div>`
              : `<button class="btn btn-sm btn-teal" onclick="modalExtendTrack('${esc(m.id)}', 'spa', 30, 2)">+ Spa Kaydı Ekle (30g)</button>`
          }
        </div>
      </div>

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:14px;">
        <div class="occ-card">
          <div class="muted" style="font-size:11px;">Cüzdan Bakiyesi</div>
          <strong class="tabular" style="color:var(--teal); font-size:17px;">${formatTL(m.walletBalance)}</strong>
          <form style="display:flex; gap:6px; margin-top:8px;" onsubmit="modalCustomTopUp(event, '${esc(m.id)}')">
            <input id="custom-topup-val" type="number" min="1" class="input" style="padding:5px 8px; font-size:12px;" placeholder="Örn: 500" />
            <button type="submit" class="btn btn-sm btn-teal">Yükle</button>
          </form>
        </div>
        <div class="occ-card">
          <div class="muted" style="font-size:11px;">Açık Bar Borcu (Limit: ${formatTL(m.creditLimit)})</div>
          <strong class="tabular" style="color:${m.tabBalance > 0 ? "var(--warning)" : "var(--success)"}; font-size:17px;">${formatTL(m.tabBalance)}</strong>
          <form style="display:flex; gap:6px; margin-top:8px;" onsubmit="modalCustomSettle(event, '${esc(m.id)}')">
            <input id="custom-settle-val" type="number" min="1" max="${m.tabBalance}" class="input" style="padding:5px 8px; font-size:12px;" placeholder="${m.tabBalance || 0}" ${m.tabBalance <= 0 ? "disabled" : ""} />
            <button type="submit" class="btn btn-sm btn-primary" ${m.tabBalance <= 0 ? "disabled" : ""}>Tahsil Et</button>
          </form>
        </div>
      </div>

      <h4 style="margin-bottom:8px; font-size:13.5px;">Son Cari Hareketler</h4>
      <div class="table-wrap" style="max-height:175px; overflow-y:auto;">
        <table>
          <thead><tr><th>Zaman</th><th>Açıklama</th><th>Yöntem</th><th style="text-align:right;">Tutar</th></tr></thead>
          <tbody>
            ${
              txs.length
                ? txs.map((t) => `<tr><td>${esc(t.time)}</td><td>${esc(t.itemsSummary)}</td><td>${methodLabel(t.method)}</td><td class="tabular" style="text-align:right; font-weight:600;">${formatTL(t.amount)}</td></tr>`).join("")
                : '<tr><td colspan="4" class="muted">Hareket yok.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    `);
  };

  window.toggleEditMemberForm = function () {
    const f = document.getElementById("edit-member-form");
    if (f) f.classList.toggle("hidden");
  };

  window.submitEditMember = function (e, id) {
    e.preventDefault();
    const res = ApexStore.updateMember(id, {
      name: document.getElementById("em-name").value,
      phone: document.getElementById("em-phone").value,
      pin: document.getElementById("em-pin").value,
      creditLimit: document.getElementById("em-limit").value
    });
    if (!res.ok) { showToast(res.message, true); return; }
    showToast(`${res.member.name} bilgileri güncellendi.`);
    openMemberModal(id);
    renderCrmAll();
  };

  window.requestDeleteMember = function (id) {
    if (!isAdminRole()) { showToast("Üye silme yetkisi yalnızca Yöneticiye aittir.", true); return; }
    const btn = document.getElementById("btn-delete-member");
    if (pendingDeleteMemberId !== id) {
      pendingDeleteMemberId = id;
      if (btn) btn.textContent = "Silmeyi Onayla?";
      return;
    }
    const res = ApexStore.deleteMember(id);
    if (res.ok) { closeModal(); showToast(`${res.member.name} silindi.`); renderCrmAll(); }
  };

  window.modalUseSession = function (id, track) {
    const res = ApexStore.useTrackSession(id, track);
    if (!res.ok) { showToast(res.message, true); return; }
    showToast(track === "gym" ? "1 PT seansı düşüldü." : "1 Masaj seansı düşüldü.");
    openMemberModal(id);
    renderCrmAll();
  };

  window.modalExtendTrack = function (id, track, days, sess) {
    ApexStore.extendTrack(id, track, days, sess, track === "gym" ? "Apex Fit (Standart)" : "Havuz & Termal + Masaj");
    showToast("Üyelik süresi güncellendi.");
    openMemberModal(id);
    renderCrmAll();
  };

  window.modalFreezeTrack = function (id, track) {
    const res = ApexStore.toggleTrackFreeze(id, track);
    if (!res.ok) { showToast(res.message, true); return; }
    showToast(res.frozen ? "Üyelik donduruldu." : `Üyelik açıldı${res.addedDays > 0 ? " (+" + res.addedDays + " gün eklendi)" : ""}.`);
    openMemberModal(id);
    renderCrmAll();
  };

  window.modalCustomSettle = function (e, id) {
    e.preventDefault();
    const raw = document.getElementById("custom-settle-val").value;
    const res = ApexStore.settleTab(id, raw ? Number(raw) : undefined);
    if (res.ok) { showToast(`${formatTL(res.amount)} tahsil edildi.`); openMemberModal(id); renderCrmAll(); }
    else showToast(res.message, true);
  };

  window.modalCustomTopUp = function (e, id) {
    e.preventDefault();
    const val = Number(document.getElementById("custom-topup-val").value);
    const res = ApexStore.topUpWallet(id, val);
    if (res.ok) { showToast(`Cüzdana ${formatTL(val)} yüklendi.`); openMemberModal(id); renderCrmAll(); }
    else showToast(res.message, true);
  };

  /* =========================================================
     VİTAMİN BAR POS
     ========================================================= */
  window.openNewProductModal = function () {
    openModal(`
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;"><h3>Yeni Ürün Ekle</h3><button class="btn btn-sm" onclick="closeModal()">Kapat</button></div>
      <form class="form-grid" onsubmit="submitNewProduct(event)">
        <div class="field"><label>Kategori</label><input id="np-cat" class="input" value="Vitamin Bar" required /></div>
        <div class="field"><label>Fiyat (TL)</label><input id="np-price" type="number" class="input" min="1" required placeholder="120" /></div>
        <div class="field full"><label>Ürün Adı</label><input id="np-name" class="input" required placeholder="Örn: Muzlu Yulaf Smoothie" /></div>
        <div class="field full"><button type="submit" class="btn btn-primary" style="width:100%;">Menüye Ekle</button></div>
      </form>
    `);
  };

  window.submitNewProduct = function (e) {
    e.preventDefault();
    const res = ApexStore.addProduct(document.getElementById("np-cat").value, document.getElementById("np-name").value, document.getElementById("np-price").value);
    if (!res.ok) { showToast(res.message, true); return; }
    closeModal();
    showToast("Yeni ürün eklendi.");
    renderPosView();
  };

  window.openEditProductModal = function (e, productId) {
    if (e) e.stopPropagation();
    const p = ApexStore.getState().products.find((x) => x.id === productId);
    if (!p) return;
    openModal(`
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;"><h3>Ürünü Düzenle</h3><button class="btn btn-sm" onclick="closeModal()">Kapat</button></div>
      <form class="form-grid" onsubmit="submitEditProduct(event, '${esc(p.id)}')">
        <div class="field"><label>Kategori</label><input id="ep-cat" class="input" value="${esc(p.category)}" required /></div>
        <div class="field"><label>Fiyat (TL)</label><input id="ep-price" type="number" class="input" min="1" value="${p.price}" required /></div>
        <div class="field full"><label>Ürün Adı</label><input id="ep-name" class="input" value="${esc(p.name)}" required /></div>
        <div class="field full" style="display:flex; justify-content:space-between; gap:8px; flex-direction:row;">
          <button type="submit" class="btn btn-primary">Kaydet</button>
          ${isAdminRole() ? `<button type="button" class="btn btn-danger" onclick="deletePosProduct('${esc(p.id)}')">Ürünü Sil</button>` : ""}
        </div>
      </form>
    `);
  };

  window.submitEditProduct = function (e, id) {
    e.preventDefault();
    const res = ApexStore.updateProduct(id, { category: document.getElementById("ep-cat").value, name: document.getElementById("ep-name").value, price: document.getElementById("ep-price").value });
    if (!res.ok) { showToast(res.message, true); return; }
    closeModal();
    showToast("Ürün güncellendi.");
    renderPosView();
  };

  window.deletePosProduct = function (id) {
    if (!isAdminRole()) return;
    const res = ApexStore.deleteProduct(id);
    if (res.ok) { posCart = posCart.filter((i) => i.id !== id); closeModal(); showToast("Ürün silindi."); renderPosView(); }
  };

  window.setPosCategoryByBtn = function (btn) { currentPosCategory = btn.dataset.cat; renderPosView(); };

  window.handlePosMemberQuickFind = function (e) {
    e.preventDefault();
    const inp = document.getElementById("pos-member-scan");
    const m = ApexStore.findMember(inp.value);
    if (!m) { showToast("Üye bulunamadı.", true); return; }
    document.getElementById("pos-member-select").value = m.id;
    updatePosMemberInfo();
    inp.value = "";
    showToast(`Seçili üye: ${m.name}`);
  };

  function renderPosView() {
    const s = ApexStore.getState();
    const cats = ["Tümü", ...new Set(s.products.map((p) => p.category))];
    if (!cats.includes(currentPosCategory)) currentPosCategory = "Tümü";
    document.getElementById("pos-cat-pills").innerHTML = cats
      .map((c) => `<button class="pos-cat-btn ${c === currentPosCategory ? "active" : ""}" data-cat="${esc(c)}" onclick="setPosCategoryByBtn(this)">${esc(c)}</button>`)
      .join("");
    const filtered = currentPosCategory === "Tümü" ? s.products : s.products.filter((p) => p.category === currentPosCategory);
    document.getElementById("pos-products-grid").innerHTML = filtered
      .map(
        (p) => `
      <div class="product-btn" role="button" tabindex="0" onclick="addToPosCart('${esc(p.id)}')">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
          <div class="product-cat">${esc(p.category)}</div>
          <button type="button" class="product-edit-btn" onclick="openEditProductModal(event, '${esc(p.id)}')">✏️</button>
        </div>
        <div class="product-name">${esc(p.name)}</div>
        <div class="product-price">${formatTL(p.price)}</div>
      </div>`
      )
      .join("");

    const sel = document.getElementById("pos-member-select");
    const prevVal = sel.value;
    sel.innerHTML = '<option value="">Misafir (Peşin Satış)</option>' + s.members.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.code)})</option>`).join("");
    if (prevVal !== "" && s.members.some((m) => m.id === prevVal)) sel.value = prevVal;
    else if (prevVal === "" && sel.dataset.touched === "1") sel.value = "";
    else if (s.members[0]) sel.value = s.members[0].id;

    updatePosMemberInfo();
    renderPosCart();
    document.getElementById("pos-transactions-tbody").innerHTML = s.transactions
      .slice(0, 15)
      .map((t) => `<tr><td>${esc(t.time)}</td><td><strong>${esc(t.memberName)}</strong></td><td>${esc(t.itemsSummary)}</td><td>${methodLabel(t.method)}</td><td class="tabular" style="text-align:right; font-weight:700;">${formatTL(t.amount)}</td></tr>`)
      .join("");
  }

  window.updatePosMemberInfo = function () {
    const sel = document.getElementById("pos-member-select");
    sel.dataset.touched = "1";
    const id = sel.value;
    const box = document.getElementById("pos-member-summary");
    if (!id) { box.innerHTML = "Misafir satışı seçili. Sadece <strong>Nakit / POS</strong> alınabilir."; return; }
    const m = ApexStore.getState().members.find((x) => x.id === id);
    if (!m) return;
    box.innerHTML = `
      <div style="display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:8px;">
        <span>Cüzdan: <strong class="tabular" style="color:var(--teal);">${formatTL(m.walletBalance)}</strong></span>
        <span>Borç: <strong class="tabular" style="color:var(--warning);">${formatTL(m.tabBalance)}</strong> / ${formatTL(m.creditLimit)}</span>
      </div>
      <div style="display:flex; gap:6px;">
        <button type="button" class="btn btn-sm btn-teal" onclick="quickPosTopUp('${esc(m.id)}', 500)">+500 TL</button>
        <button type="button" class="btn btn-sm" onclick="quickPosSettle('${esc(m.id)}')" ${m.tabBalance <= 0 ? "disabled" : ""}>Borcu Tahsil Et</button>
      </div>`;
  };

  window.quickPosTopUp = function (id, amount) {
    if (ApexStore.topUpWallet(id, amount).ok) { showToast(`Cüzdana ${formatTL(amount)} yüklendi.`); renderCrmAll(); }
  };
  window.quickPosSettle = function (id) {
    const res = ApexStore.settleTab(id);
    if (res.ok) { showToast(`${formatTL(res.amount)} tahsil edildi.`); renderCrmAll(); }
  };
  window.addToPosCart = function (productId) {
    const p = ApexStore.getState().products.find((x) => x.id === productId);
    if (!p) return;
    const ex = posCart.find((i) => i.id === p.id);
    if (ex) ex.qty += 1; else posCart.push({ id: p.id, name: p.name, price: p.price, qty: 1 });
    renderPosCart();
  };
  window.changeCartQty = function (productId, delta) {
    const item = posCart.find((i) => i.id === productId);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) posCart = posCart.filter((i) => i.id !== productId);
    renderPosCart();
  };
  function renderPosCart() {
    const list = document.getElementById("pos-cart-list");
    const totalEl = document.getElementById("pos-cart-total");
    if (!posCart.length) {
      list.innerHTML = '<div class="muted" style="font-size:12.5px; padding:10px 0;">Sepet boş — soldan ürün seçin.</div>';
      totalEl.textContent = "0 TL";
      return;
    }
    let total = 0;
    list.innerHTML = posCart
      .map((item) => {
        const sub = item.price * item.qty;
        total += sub;
        return `<div class="cart-item"><div><strong>${esc(item.name)}</strong><div class="muted tabular" style="font-size:11.5px;">${formatTL(item.price)} x ${item.qty} = ${formatTL(sub)}</div></div><div style="display:flex; gap:5px;"><button class="btn btn-sm" onclick="changeCartQty('${esc(item.id)}', -1)">-</button><button class="btn btn-sm" onclick="changeCartQty('${esc(item.id)}', 1)">+</button></div></div>`;
      })
      .join("");
    totalEl.textContent = formatTL(total);
  }
  window.submitPosOrder = function (method) {
    const res = ApexStore.chargeOrder(document.getElementById("pos-member-select").value, posCart, method);
    if (!res.ok) { showToast(res.message, true); return; }
    posCart = [];
    showToast(`${formatTL(res.total)} işlendi!`);
    renderCrmAll();
  };

  /* =========================================================
     RANDEVULAR, ANALİTİK & YEDEK
     ========================================================= */
  window.renderAppointmentsView = function () {
    const s = ApexStore.getState();
    const sel = document.getElementById("ca-member");
    const prev = sel.value;
    sel.innerHTML = '<option value="">Üye Seç (veya manuel)</option>' + s.members.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.phone)})</option>`).join("");
    if (prev && s.members.some((m) => m.id === prev)) sel.value = prev;

    const dateInp = document.getElementById("ca-date");
    const today = ApexStore.todayISO();
    dateInp.min = today;
    if (!dateInp.value) dateInp.value = today;

    const filter = (document.getElementById("crm-appt-filter") || {}).value || "all";
    const rows = filter === "all" ? s.appointments : s.appointments.filter((a) => a.status === filter);
    document.getElementById("crm-appts-tbody").innerHTML = rows.length
      ? rows
          .map(
            (a) => `
          <tr>
            <td><strong>${esc(ApexStore.formatDateTR(a.date))}</strong><div class="muted" style="font-size:11.5px;">${esc(a.time)} • ${esc(a.source)}</div></td>
            <td><strong>${esc(a.customerName)}</strong><div class="muted" style="font-size:11.5px;">${esc(a.phone)}</div></td>
            <td>${esc(a.service)}<div class="muted" style="font-size:11.5px;">${esc(a.room)} • ${esc(a.staff)}</div></td>
            <td>${statusBadge(a.status)}</td>
            <td style="text-align:right; white-space:nowrap;">
              ${a.status === "Bekliyor" ? `<button class="btn btn-sm btn-teal" onclick="setApptStatus('${esc(a.id)}', 'Onaylı')">Onayla</button>` : ""}
              ${a.status !== "Tamamlandı" && a.status !== "İptal" ? `<button class="btn btn-sm btn-primary" onclick="setApptStatus('${esc(a.id)}', 'Tamamlandı')">Tamamla</button>` : ""}
              ${a.status !== "İptal" && a.status !== "Tamamlandı" ? `<button class="btn btn-sm btn-danger" onclick="setApptStatus('${esc(a.id)}', 'İptal')">İptal</button>` : ""}
            </td>
          </tr>`
          )
          .join("")
      : '<tr><td colspan="5" class="muted" style="text-align:center; padding:18px;">Randevu yok.</td></tr>';
  };

  window.fillCrmApptFromMember = function () {
    const m = ApexStore.getState().members.find((x) => x.id === document.getElementById("ca-member").value);
    if (m) { document.getElementById("ca-name").value = m.name; document.getElementById("ca-phone").value = m.phone; }
  };
  window.handleCrmAppointment = function (e) {
    e.preventDefault();
    const res = ApexStore.createAppointment({
      memberId: document.getElementById("ca-member").value || null,
      customerName: document.getElementById("ca-name").value,
      phone: document.getElementById("ca-phone").value,
      service: document.getElementById("ca-service").value,
      staff: document.getElementById("ca-staff").value,
      room: document.getElementById("ca-room").value,
      date: document.getElementById("ca-date").value,
      time: document.getElementById("ca-time").value,
      status: "Onaylı",
      source: "Resepsiyon"
    });
    if (!res.ok) { showToast(res.message, true); return; }
    e.target.reset();
    document.getElementById("ca-date").value = ApexStore.todayISO();
    showToast("Randevu kaydedildi.");
    renderCrmAll();
  };
  window.setApptStatus = function (id, status) {
    ApexStore.updateAppointmentStatus(id, status);
    showToast("Durum: " + status);
    renderCrmAll();
  };

  function renderLogsView() {
    const stats = ApexStore.getAnalytics();
    const total = Math.max(1, stats.totalBarSales);
    const barRows = [
      { label: "Açık Hesaba Yazılan", val: stats.tabSales, color: "var(--warning)" },
      { label: "Ön Ödemeli Cüzdandan", val: stats.walletSales, color: "var(--teal)" },
      { label: "Peşin (Nakit / POS)", val: stats.cashSales, color: "var(--success)" }
    ];
    document.getElementById("crm-analytics-bars").innerHTML =
      `<div class="muted" style="font-size:12.5px; margin-bottom:12px;">Toplam Bar Hacmi: <strong style="color:var(--text);">${formatTL(stats.totalBarSales)}</strong></div>` +
      barRows
        .map((r) => {
          const pct = Math.round((r.val / total) * 100);
          return `<div class="bar-row"><div style="display:flex; justify-content:space-between;"><span>${r.label}</span><strong class="tabular">${formatTL(r.val)} (%${pct})</strong></div><div class="progress-track"><div class="progress-fill" style="width:${pct}%; background:${r.color};"></div></div></div>`;
        })
        .join("");

    const pkgTotal = Math.max(1, stats.memberCount);
    document.getElementById("crm-package-bars").innerHTML = Object.entries(stats.membershipSplit)
      .map(([name, count]) => {
        const pct = Math.round((count / pkgTotal) * 100);
        return `<div class="bar-row"><div style="display:flex; justify-content:space-between;"><span>${esc(name)}</span><strong class="tabular">${count} üye (%${pct})</strong></div><div class="progress-track"><div class="progress-fill" style="width:${pct}%;"></div></div></div>`;
      })
      .join("");
  }

  window.downloadBackupJSON = function () {
    const blob = new Blob([ApexStore.exportJSON()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "the-apex-gym1-yedek-" + ApexStore.todayISO() + ".json";
    a.click();
    URL.revokeObjectURL(url);
    showToast("JSON yedeği indirildi.");
  };
  window.uploadBackupJSON = function (e) {
    if (!isAdminRole()) { e.target.value = ""; return; }
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try { ApexStore.importJSON(reader.result); showToast("Yedek geri yüklendi!"); renderCrmAll(); }
      catch (err) { showToast(err.message, true); }
      finally { e.target.value = ""; }
    };
    reader.readAsText(file);
  };
  window.resetDemoState = function () {
    if (!isAdminRole()) return;
    ApexStore.resetDemo();
    posCart = [];
    dismissedGateEventId = null;
    showToast("Örnek veriler sıfırlandı.");
    renderCrmAll();
  };

  /* =========================================================
     PERSONEL & YETKİ YÖNETİMİ (YÖNETİCİ ÖZEL)
     ========================================================= */
  window.renderStaffView = function () {
    if (!isAdminRole()) return;
    const s = ApexStore.getState();
    const me = getActiveSession();
    const q = ApexStore.trLower((document.getElementById("staff-search") || {}).value || "");
    const filter = (document.getElementById("staff-role-filter") || {}).value || "all";

    const strip = document.getElementById("staff-summary-strip");
    if (strip) {
      strip.innerHTML = `
        <div class="occ-card"><div class="muted" style="font-size:11px;">Toplam Personel</div><strong class="tabular" style="font-size:20px;">${s.staff.length}</strong></div>
        <div class="occ-card"><div class="muted" style="font-size:11px;">Aktif Yönetici</div><strong class="tabular" style="font-size:20px; color:var(--gold);">${s.staff.filter((x) => x.role === "admin" && x.active).length}</strong></div>
        <div class="occ-card"><div class="muted" style="font-size:11px;">Aktif Resepsiyon &amp; Bar</div><strong class="tabular" style="font-size:20px; color:var(--teal);">${s.staff.filter((x) => x.role !== "admin" && x.active).length}</strong></div>
        <div class="occ-card"><div class="muted" style="font-size:11px;">Pasif Hesap</div><strong class="tabular" style="font-size:20px; color:var(--danger);">${s.staff.filter((x) => !x.active).length}</strong></div>
      `;
    }

    const rows = s.staff
      .filter((st) => ApexStore.trLower(`${st.displayName} ${st.username} ${st.phone}`).includes(q))
      .filter((st) => (filter === "inactive" ? !st.active : filter === "all" ? true : st.role === filter));

    const tbody = document.getElementById("crm-staff-tbody");
    tbody.innerHTML = rows.length
      ? rows
          .map((st) => {
            const isSelf = me && me.id === st.id;
            const meta = ROLE_META[st.role] || ROLE_META.reception;
            const delLbl = pendingDeleteStaffId === st.id ? "Silmeyi Onayla?" : "Sil";
            return `
              <tr>
                <td><strong>${esc(st.displayName)}</strong> ${isSelf ? '<span class="badge badge-accent">Siz</span>' : ""}<div class="muted" style="font-size:11.5px;">${esc(st.phone || "—")} • Kayıt: ${esc(st.createdAt)}</div></td>
                <td><code style="background:var(--accent-soft); color:var(--accent-bright); padding:2px 7px; border-radius:6px;">${esc(st.username)}</code></td>
                <td><span class="badge ${meta.cls}">${meta.label}</span></td>
                <td><div>${st.active ? '<span class="badge badge-success">Aktif</span>' : '<span class="badge badge-danger">Pasif</span>'}</div><div class="muted" style="font-size:11px; margin-top:2px;">Son giriş: ${esc(st.lastLogin)}</div></td>
                <td style="text-align:right; white-space:nowrap;">
                  <button class="btn btn-sm btn-primary" onclick="openEditStaffModal('${esc(st.id)}')">Düzenle / Şifre</button>
                  <button class="btn btn-sm" onclick="toggleStaffStatus('${esc(st.id)}')" ${isSelf ? "disabled" : ""}>${st.active ? "Pasife Al" : "Aktifleştir"}</button>
                  <button class="btn btn-sm btn-danger" onclick="requestDeleteStaff('${esc(st.id)}')" ${isSelf ? "disabled" : ""}>${delLbl}</button>
                </td>
              </tr>`;
          })
          .join("")
      : '<tr><td colspan="5" class="muted" style="text-align:center; padding:18px;">Personel bulunamadı.</td></tr>';
  };

  window.openNewStaffModal = function () {
    if (!isAdminRole()) return;
    openModal(`
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;"><h3>Yeni Personel Ekle</h3><button class="btn btn-sm" onclick="closeModal()">Kapat</button></div>
      <form class="form-grid" onsubmit="submitNewStaff(event)">
        <div class="field"><label>Ad Soyad</label><input id="ns-name" class="input" required placeholder="Örn: Ayşe Demir" /></div>
        <div class="field"><label>Telefon</label><input id="ns-phone" class="input" placeholder="05XX..." /></div>
        <div class="field"><label>Kullanıcı Adı</label><input id="ns-username" class="input" required placeholder="Örn: ayse" /></div>
        <div class="field"><label>Şifre (En az 4 krk)</label><div style="display:flex; gap:6px;"><input id="ns-password" type="password" class="input" required minlength="4" placeholder="••••" /><button type="button" class="btn btn-sm" onclick="toggleInputVisibility('ns-password', this)">👁️</button></div></div>
        <div class="field full"><label>Yetki Rolü</label><select id="ns-role" class="select"><option value="reception">🖥️ Resepsiyon</option><option value="bar">🥤 Vitamin Bar</option><option value="admin">👑 Yönetici</option></select></div>
        <div class="field full"><button type="submit" class="btn btn-primary" style="width:100%;">Oluştur</button></div>
      </form>
    `);
  };

  window.submitNewStaff = function (e) {
    e.preventDefault();
    const res = ApexStore.addStaff({
      displayName: document.getElementById("ns-name").value,
      phone: document.getElementById("ns-phone").value,
      username: document.getElementById("ns-username").value,
      password: document.getElementById("ns-password").value,
      role: document.getElementById("ns-role").value
    });
    if (!res.ok) { showToast(res.message, true); return; }
    closeModal();
    showToast(`${res.staff.displayName} eklendi!`);
    renderStaffView();
  };

  window.openEditStaffModal = function (staffId) {
    if (!isAdminRole()) return;
    const st = ApexStore.getStaffById(staffId);
    if (!st) return;
    const me = getActiveSession();
    const isSelf = me && me.id === st.id;
    openModal(`
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;"><h3>Personeli Düzenle</h3><button class="btn btn-sm" onclick="closeModal()">Kapat</button></div>
      <form class="form-grid" onsubmit="submitEditStaff(event, '${esc(st.id)}')">
        <div class="field"><label>Ad Soyad</label><input id="es-name" class="input" required value="${esc(st.displayName)}" /></div>
        <div class="field"><label>Telefon</label><input id="es-phone" class="input" value="${esc(st.phone)}" /></div>
        <div class="field"><label>Kullanıcı Adı</label><input id="es-username" class="input" required value="${esc(st.username)}" /></div>
        <div class="field"><label>Rol</label><select id="es-role" class="select" ${isSelf ? "disabled" : ""}><option value="admin" ${st.role === "admin" ? "selected" : ""}>👑 Yönetici</option><option value="reception" ${st.role === "reception" ? "selected" : ""}>🖥️ Resepsiyon</option><option value="bar" ${st.role === "bar" ? "selected" : ""}>🥤 Vitamin Bar</option></select></div>
        <div class="field full"><label>Yeni Şifre (Değiştirmek istemiyorsanız boş bırakın)</label><div style="display:flex; gap:6px;"><input id="es-password" type="password" class="input" minlength="4" placeholder="Yeni şifre..." autocomplete="new-password" /><button type="button" class="btn btn-sm" onclick="toggleInputVisibility('es-password', this)">👁️</button></div></div>
        <div class="field full"><button type="submit" class="btn btn-primary" style="width:100%;">Kaydet</button></div>
      </form>
    `);
  };

  window.submitEditStaff = function (e, staffId) {
    e.preventDefault();
    const me = getActiveSession();
    const newPw = document.getElementById("es-password").value.trim();
    const res = ApexStore.updateStaff(
      staffId,
      {
        displayName: document.getElementById("es-name").value,
        phone: document.getElementById("es-phone").value,
        username: document.getElementById("es-username").value,
        role: document.getElementById("es-role").value,
        password: newPw
      },
      me && me.id
    );
    if (!res.ok) { showToast(res.message, true); return; }
    if (me && me.id === staffId) updateTopbarSessionUI();
    closeModal();
    showToast(newPw ? `${res.staff.displayName} bilgileri ve YENİ ŞİFRESİ kaydedildi!` : `${res.staff.displayName} güncellendi.`);
    renderStaffView();
  };

  window.toggleStaffStatus = function (staffId) {
    const me = getActiveSession();
    const res = ApexStore.toggleStaffActive(staffId, me && me.id);
    if (!res.ok) { showToast(res.message, true); return; }
    showToast(res.staff.active ? `${res.staff.displayName} aktifleştirildi.` : `${res.staff.displayName} pasife alındı.`);
    renderStaffView();
  };

  window.requestDeleteStaff = function (staffId) {
    if (pendingDeleteStaffId !== staffId) { pendingDeleteStaffId = staffId; renderStaffView(); return; }
    const me = getActiveSession();
    const res = ApexStore.deleteStaff(staffId, me && me.id);
    pendingDeleteStaffId = null;
    if (!res.ok) { showToast(res.message, true); renderStaffView(); return; }
    showToast(`${res.staff.displayName} silindi.`);
    renderStaffView();
  };

  /* =========================================================
     PWA YÜKLEME (TEK UYGULAMA — YUVARLAK APEX LOGOSU)
     ========================================================= */
  function isStandaloneApp() {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
  }
  function isIosDevice() {
    const ua = navigator.userAgent || "";
    return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }
  function updatePwaInstallUI() {
    const btn = document.getElementById("pwa-install-btn");
    if (!btn) return;
    btn.classList.toggle("hidden", isStandaloneApp());
    btn.textContent = deferredInstallPrompt ? "📲 Şimdi Yükle" : "📲 Uygulamayı Yükle";
  }

  window.handlePwaInstallClick = async function () {
    if (isStandaloneApp()) { showToast("Uygulama cihazınızda zaten yüklü!"); return; }
    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        showToast(choice && choice.outcome === "accepted" ? "The Apex yükleniyor..." : "Yükleme iptal edildi.");
      } catch (e) {}
      deferredInstallPrompt = null;
      updatePwaInstallUI();
      return;
    }
    const ios = isIosDevice();
    openModal(`
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; gap:10px;">
        <div style="display:flex; align-items:center; gap:10px;">
          <img src="assets/icons/icon-192.png?v=2" alt="The Apex" class="pwa-banner-icon" />
          <div>
            <div class="eyebrow" style="margin-bottom:2px;">PWA Mobil Uygulama</div>
            <h3>The Apex'i Cihaza Yükle</h3>
          </div>
        </div>
        <button class="btn btn-sm" onclick="closeModal()">Kapat</button>
      </div>
      <p class="muted" style="font-size:13px; margin:0 0 12px;">
        Tek uygulamayla Üye, Personel ve Yönetici girişlerine ana ekranınızdan tek dokunuşla ulaşabilirsiniz.
      </p>
      <div class="pwa-steps-list">
        ${
          ios
            ? `<div class="pwa-step-box"><span class="flow-num">1</span><span>Safari alt menüsünden <strong>Paylaş (↑)</strong> butonuna dokunun.</span></div>
               <div class="pwa-step-box"><span class="flow-num">2</span><span><strong>"Ana Ekrana Ekle"</strong> seçeneğine dokunun ve <strong>Ekle</strong> deyin.</span></div>`
            : `<div class="pwa-step-box"><span class="flow-num">1</span><span><strong>Android (Chrome):</strong> <strong>⋮ Menü → Uygulamayı yükle</strong> seçeneğine dokunun.</span></div>
               <div class="pwa-step-box"><span class="flow-num">2</span><span><strong>iPhone (Safari):</strong> <strong>Paylaş (↑) → Ana Ekrana Ekle → Ekle</strong> adımlarını izleyin.</span></div>
               <div class="pwa-step-box"><span class="flow-num">3</span><span><strong>Bilgisayar (Chrome/Edge):</strong> Adres çubuğundaki <strong>Yükle (⊕)</strong> ikonuna tıklayın.</span></div>`
        }
      </div>
      <div class="pwa-status-pills">
        <span class="badge ${swRegistered ? "badge-success" : "badge-warning"}">${swRegistered ? "✓ Çevrimdışı Önbellek Hazır" : "ℹ HTTPS / Localhost gerekir"}</span>
        <span class="badge ${window.isSecureContext ? "badge-teal" : "badge-warning"}">${window.isSecureContext ? "✓ Güvenli PWA Ortamı" : "ℹ Canlıda HTTPS ile aktif"}</span>
      </div>
    `);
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
      showToast("The Apex cihazınıza yüklendi!");
    });
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
      navigator.serviceWorker.register("./sw.js").then(() => { swRegistered = true; }).catch(() => { swRegistered = false; });
    }
    updatePwaInstallUI();
  }

  /* =========================================================
     BAŞLATMA & CANLI SEKMELER ARASI SENKRON
     ========================================================= */
  ApexStore.onSync(function () {
    dismissedGateEventId = null;
    updateWebStats();
    updateTopbarSessionUI();
    if (currentView === "member") renderMemberDashboard();
    if (currentView === "crm") applyCrmRoleLayoutAndRender();
  });

  document.addEventListener("DOMContentLoaded", function () {
    ApexUI.initTheme();
    const today = ApexStore.todayISO();
    const wbDate = document.getElementById("wb-date");
    if (wbDate) { wbDate.value = today; wbDate.min = today; }

    renderBentoGallery();
    updateWebStats();
    updateTopbarSessionUI();
    initPwa();

    if (location.hash === "#login" || location.hash === "#portal") {
      navigateView("portal");
    }
  });
})();
