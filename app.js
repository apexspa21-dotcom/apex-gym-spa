(function () {
  let currentMode = "web";
  let currentCrmTab = "members";
  let currentPosCategory = "Tümü";
  let currentLightboxIdx = 0;
  let posCart = [];
  let toastTimer = null;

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

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatTL(val) {
    return Number(val || 0).toLocaleString("tr-TR") + " TL";
  }

  function showToast(msg, isError) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.style.borderColor = isError ? "var(--danger)" : "var(--accent)";
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 3400);
  }

  function methodLabel(method) {
    const map = {
      tab: '<span class="badge badge-warning">Açık Hesap</span>',
      wallet: '<span class="badge badge-teal">Cüzdandan</span>',
      cash: '<span class="badge badge-success">Nakit / POS</span>',
      payment: '<span class="badge badge-success">Tahsilat</span>',
      topup: '<span class="badge badge-accent">Bakiye Yükleme</span>'
    };
    return map[method] || esc(method);
  }

  function statusBadge(status) {
    if (status === "Tamamlandı") return '<span class="badge badge-success">Tamamlandı</span>';
    if (status === "Onaylı") return '<span class="badge badge-teal">Onaylı</span>';
    if (status === "Bekliyor") return '<span class="badge badge-warning">Bekliyor</span>';
    return '<span class="badge badge-danger">' + esc(status) + "</span>";
  }

  function inferRoom(service, staff) {
    if (service.includes("Yüzme")) return "Kapalı Havuz Kulvar 1";
    if (service.includes("Spor Salonu") || service.includes("PT") || staff === "Emre D.") return "Fitness Stüdyo";
    if (service.includes("Kombine") || service.includes("Spa & Havuz")) return "Resepsiyon / Danışma";
    return staff === "Mert A." ? "Spa Oda 2" : "Spa Oda 1";
  }

  function trackSummaryBadge(track, sessionLabel, sessionsCount) {
    if (!track || !track.active) {
      return '<span class="muted" style="font-size:12px;">Kayıt yok</span>';
    }
    const days = ApexStore.daysRemaining(track.endDate);
    let badge = `<span class="badge badge-success">${days} gün</span>`;
    if (track.frozen) badge = '<span class="badge badge-teal">Donduruldu</span>';
    else if (days < 0) badge = '<span class="badge badge-danger">Süresi Doldu</span>';
    else if (days <= 7) badge = `<span class="badge badge-warning">${days} gün kaldı</span>`;

    return `
      <div>${badge}</div>
      <div class="muted" style="font-size:11px; margin-top:3px;">${esc(track.plan)} • <strong>${sessionsCount}</strong> ${sessionLabel}</div>
    `;
  }

  /* =========================================================
     TEMA GEÇİŞİ
     ========================================================= */
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const btn = document.getElementById("theme-toggle-btn");
    if (btn) btn.textContent = theme === "light" ? "🌙" : "☀️";
    try {
      localStorage.setItem("apex_theme", theme);
    } catch (e) {}
  }

  window.toggleTheme = function () {
    const cur = document.documentElement.getAttribute("data-theme") || "dark";
    applyTheme(cur === "light" ? "dark" : "light");
  };

  /* =========================================================
     MOD GEÇİŞLERİ
     ========================================================= */
  window.switchMode = function (mode) {
    currentMode = mode;
    ["web", "crm", "member"].forEach((m) => {
      document.getElementById("mode-" + m).classList.toggle("hidden", m !== mode);
    });
    document.querySelectorAll(".mode-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === mode);
    });
    if (mode === "crm") renderCrmAll();
    if (mode === "member") renderMemberPortalSelectors();
    if (mode === "web") updateWebStats();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  window.setCrmTab = function (tab) {
    currentCrmTab = tab;
    ["members", "pos", "appointments", "logs"].forEach((t) => {
      document.getElementById("crm-panel-" + t).classList.toggle("hidden", t !== tab);
    });
    document.querySelectorAll(".crm-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.crm === tab);
    });
    renderCrmAll();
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
    const today = ApexStore.todayISO();
    const todayCount = s.appointments.filter((a) => a.date === today && a.status !== "İptal").length;
    const freeSlots = Math.max(0, 12 - todayCount);
    const el = document.getElementById("web-open-slots");
    if (el) el.textContent = freeSlots + " Boş Slot";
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

  window.handleWebBooking = function (e) {
    e.preventDefault();
    const name = document.getElementById("wb-name").value;
    const phone = document.getElementById("wb-phone").value;
    const service = document.getElementById("wb-service").value;
    const staff = document.getElementById("wb-staff").value;
    const date = document.getElementById("wb-date").value;
    const time = document.getElementById("wb-time").value;

    const matchedMember = ApexStore.getState().members.find(
      (m) => m.name.toLowerCase() === name.trim().toLowerCase()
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
    showToast("Talebiniz CRM randevu takvimine eklendi!");
  };

  /* =========================================================
     CRM HIZLI TURNİKE / QR ÇUBUĞU
     ========================================================= */
  window.handleQuickScanner = function (e) {
    e.preventDefault();
    const q = document.getElementById("quick-scan-input").value;
    const area = document.getElementById("quick-scan-area").value;
    const m = ApexStore.findMember(q);
    if (!m) {
      showToast("Girilen kod, isim veya telefonla eşleşen üye bulunamadı.", true);
      return;
    }
    quickCheckIn(m.id, area);
    document.getElementById("quick-scan-input").value = "";
  };

  window.handleQuickScanInspect = function () {
    const q = document.getElementById("quick-scan-input").value;
    const m = ApexStore.findMember(q);
    if (!m) {
      showToast("Önce geçerli bir üye kodu (örn: APX-1001) veya isim girin.", true);
      return;
    }
    openMemberModal(m.id);
  };

  /* =========================================================
     CRM RENDER
     ========================================================= */
  function renderCrmAll() {
    renderKpis();
    renderMembersTable();
    renderPosView();
    renderAppointmentsView();
    renderLogsView();
  }

  function renderKpis() {
    const s = ApexStore.getState();
    const activeGym = s.members.filter((m) => ApexStore.isTrackValid(m.gym)).length;
    const activeSpa = s.members.filter((m) => ApexStore.isTrackValid(m.spa)).length;
    const totalCheckIns = s.dailyCheckInBase + s.checkIns.length;
    const todayAppts = s.appointments.filter((a) => a.date === ApexStore.todayISO() && a.status !== "İptal").length;
    const openTabTotal = s.members.reduce((sum, m) => sum + (m.tabBalance || 0), 0);

    document.getElementById("crm-kpis").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Aktif Spor Salonu</div>
        <div class="kpi-value">${activeGym}</div>
        <div class="kpi-sub">Gym üyeliği geçerli</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Aktif Spa &amp; Havuz</div>
        <div class="kpi-value" style="color:var(--teal);">${activeSpa}</div>
        <div class="kpi-sub">Spa üyeliği geçerli</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Bugünkü Giriş</div>
        <div class="kpi-value">${totalCheckIns}</div>
        <div class="kpi-sub">Turnike &amp; QR check-in</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Bugünkü Randevu</div>
        <div class="kpi-value">${todayAppts}</div>
        <div class="kpi-sub">Masaj, Havuz &amp; PT</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Açık Bar Hesabı</div>
        <div class="kpi-value" style="color:var(--warning);">${formatTL(openTabTotal)}</div>
        <div class="kpi-sub">Tahsil edilecek bakiye</div>
      </div>
    `;
  }

  window.renderMembersTable = function () {
    const s = ApexStore.getState();
    const q = (document.getElementById("crm-member-search").value || "").toLowerCase();
    const filter = document.getElementById("crm-member-filter").value;
    const tbody = document.getElementById("crm-members-tbody");

    const rows = s.members
      .filter((m) => `${m.name} ${m.phone} ${m.code}`.toLowerCase().includes(q))
      .filter((m) => {
        if (filter === "gym") return m.gym.active;
        if (filter === "spa") return m.spa.active;
        if (filter === "both") return m.gym.active && m.spa.active;
        if (filter === "expiring") {
          return ApexStore.isTrackExpiring(m.gym) || ApexStore.isTrackExpiring(m.spa);
        }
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
        const tabCell =
          m.tabBalance > 0
            ? `<strong class="tabular" style="color:var(--warning);">${formatTL(m.tabBalance)}</strong>`
            : '<span class="muted">0 TL</span>';

        return `
          <tr>
            <td>
              <strong>${esc(m.name)}</strong>
              <div class="muted" style="font-size:11.5px;">${esc(m.code)} • ${esc(m.phone)}</div>
              <div class="muted" style="font-size:11px;">Son giriş: ${esc(m.lastCheckIn)}</div>
            </td>
            <td>${trackSummaryBadge(m.gym, "PT", m.gym.ptSessions)}</td>
            <td>${trackSummaryBadge(m.spa, "Masaj", m.spa.massageSessions)}</td>
            <td class="tabular" style="color:var(--teal); font-weight:600;">${formatTL(m.walletBalance)}</td>
            <td>${tabCell}</td>
            <td style="text-align:right; white-space:nowrap;">
              <button class="btn btn-sm" onclick="quickCheckIn('${m.id}', 'Spor Salonu')" ${!m.gym.active ? "disabled" : ""}>Gym Giriş</button>
              <button class="btn btn-sm btn-teal" onclick="quickCheckIn('${m.id}', 'Spa & Havuz')" ${!m.spa.active ? "disabled" : ""}>Spa Giriş</button>
              <button class="btn btn-sm btn-primary" onclick="openMemberModal('${m.id}')">Detay / Yönet</button>
            </td>
          </tr>
        `;
      })
      .join("");
  };

  window.quickCheckIn = function (memberId, area) {
    const res = ApexStore.checkInMember(memberId, area);
    if (!res.ok) {
      showToast(res.message, true);
      return;
    }
    const warn = res.member.tabBalance > 0 ? ` • Açık Bar Borcu: ${formatTL(res.member.tabBalance)}` : "";
    showToast(`${res.member.name} → ${res.area} girişi yapıldı${warn}`);
    renderCrmAll();
  };

  /* =========================================================
     MODALLAR (AYRI GYM & SPA KAYIT, DETAY, YENİ ÜRÜN)
     ========================================================= */
  function openModal(html) {
    document.getElementById("modal-body").innerHTML = html;
    document.getElementById("modal-backdrop").classList.remove("hidden");
  }

  window.closeModal = function (e) {
    if (!e || e.target.id === "modal-backdrop") {
      document.getElementById("modal-backdrop").classList.add("hidden");
    }
  };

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
        <div class="field">
          <label>Ad Soyad</label>
          <input id="nm-name" class="input" required placeholder="Örn: Selçuk Aksoy" />
        </div>
        <div class="field">
          <label>Telefon</label>
          <input id="nm-phone" class="input" required placeholder="05XX XXX XX XX" />
        </div>

        <div class="field full">
          <div class="track-box active-gym">
            <label class="track-head" style="cursor:pointer;">
              <span>1. Spor Salonu (Gym) Üyeliği</span>
              <input id="nm-gym-active" type="checkbox" checked onchange="toggleNewMemberTrack('gym')" />
            </label>
            <div id="nm-gym-fields" class="form-grid">
              <div class="field full">
                <label>Gym Paketi</label>
                <select id="nm-gym-plan" class="select">
                  <option>Apex Fit (Standart)</option>
                  <option>Apex Fit + PT</option>
                </select>
              </div>
              <div class="field">
                <label>Süre (Gün)</label>
                <input id="nm-gym-days" type="number" class="input" value="30" min="1" />
              </div>
              <div class="field">
                <label>PT Seans Hakkı</label>
                <input id="nm-gym-sessions" type="number" class="input" value="0" min="0" />
              </div>
            </div>
          </div>
        </div>

        <div class="field full">
          <div class="track-box active-spa">
            <label class="track-head" style="cursor:pointer;">
              <span>2. Spa &amp; Havuz Üyeliği</span>
              <input id="nm-spa-active" type="checkbox" onchange="toggleNewMemberTrack('spa')" />
            </label>
            <div id="nm-spa-fields" class="form-grid hidden">
              <div class="field full">
                <label>Spa &amp; Havuz Paketi</label>
                <select id="nm-spa-plan" class="select">
                  <option>Havuz &amp; Termal (Sauna/Hamam)</option>
                  <option>Havuz &amp; Termal + Masaj</option>
                  <option>Spa + Masaj VIP</option>
                </select>
              </div>
              <div class="field">
                <label>Süre (Gün)</label>
                <input id="nm-spa-days" type="number" class="input" value="30" min="1" />
              </div>
              <div class="field">
                <label>Masaj Seans Hakkı</label>
                <input id="nm-spa-sessions" type="number" class="input" value="2" min="0" />
              </div>
            </div>
          </div>
        </div>

        <div class="field">
          <label>Başlangıç Cüzdan (TL)</label>
          <input id="nm-wallet" type="number" class="input" value="500" min="0" />
        </div>
        <div class="field">
          <label>Açık Hesap Limiti (TL)</label>
          <input id="nm-limit" type="number" class="input" value="1500" min="0" />
        </div>
        <div class="field full" style="margin-top:6px;">
          <button type="submit" class="btn btn-primary" style="width:100%;">Üyeyi Oluştur</button>
        </div>
      </form>
    `);
  };

  window.submitNewMember = function (e) {
    e.preventDefault();
    const res = ApexStore.addMember({
      name: document.getElementById("nm-name").value,
      phone: document.getElementById("nm-phone").value,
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

    if (!res.ok) {
      showToast(res.message, true);
      return;
    }

    closeModal();
    showToast(`${res.member.name} (${res.member.code}) kaydedildi!`);
    renderCrmAll();
  };

  window.openMemberModal = function (memberId) {
    const s = ApexStore.getState();
    const m = s.members.find((x) => x.id === memberId);
    if (!m) return;
    const txs = s.transactions.filter((t) => t.memberId === m.id).slice(0, 8);

    openModal(`
      <div style="display:flex; justify-content:space-between; align-items:start; gap:12px; margin-bottom:14px;">
        <div>
          <span class="badge badge-accent">${esc(m.code)}</span>
          <h3 style="margin-top:6px;">${esc(m.name)}</h3>
          <div class="muted" style="font-size:12.5px;">${esc(m.phone)} • Son giriş: ${esc(m.lastCheckIn)}</div>
        </div>
        <button class="btn btn-sm" onclick="closeModal()">Kapat</button>
      </div>

      <div class="two-col" style="gap:12px; margin-bottom:14px;">
        <div class="track-box active-gym">
          <div class="track-head">
            <span>Spor Salonu (Gym)</span>
            ${m.gym.active ? '<span class="badge badge-accent">Kayıtlı</span>' : '<span class="muted" style="font-size:11px;">Yok</span>'}
          </div>
          ${
            m.gym.active
              ? `
                <div style="font-size:12.5px; margin-bottom:10px;">
                  <div>${esc(m.gym.plan)}</div>
                  <div>Kalan: <strong>${ApexStore.daysRemaining(m.gym.endDate)} gün</strong> • PT: <strong>${m.gym.ptSessions} seans</strong></div>
                </div>
                <div style="display:flex; flex-wrap:wrap; gap:6px;">
                  <button class="btn btn-sm" onclick="modalUseSession('${m.id}', 'gym')" ${m.gym.ptSessions <= 0 ? "disabled" : ""}>-1 PT</button>
                  <button class="btn btn-sm btn-primary" onclick="modalExtendTrack('${m.id}', 'gym', 30, 0)">+30 Gün</button>
                  <button class="btn btn-sm" onclick="modalFreezeTrack('${m.id}', 'gym')">${m.gym.frozen ? "Aç" : "Dondur"}</button>
                </div>
              `
              : `<button class="btn btn-sm btn-primary" onclick="modalExtendTrack('${m.id}', 'gym', 30, 1)">+ Spor Salonu Kaydı Ekle (30g)</button>`
          }
        </div>

        <div class="track-box active-spa">
          <div class="track-head">
            <span>Spa &amp; Havuz</span>
            ${m.spa.active ? '<span class="badge badge-teal">Kayıtlı</span>' : '<span class="muted" style="font-size:11px;">Yok</span>'}
          </div>
          ${
            m.spa.active
              ? `
                <div style="font-size:12.5px; margin-bottom:10px;">
                  <div>${esc(m.spa.plan)}</div>
                  <div>Kalan: <strong>${ApexStore.daysRemaining(m.spa.endDate)} gün</strong> • Masaj: <strong>${m.spa.massageSessions} seans</strong></div>
                </div>
                <div style="display:flex; flex-wrap:wrap; gap:6px;">
                  <button class="btn btn-sm" onclick="modalUseSession('${m.id}', 'spa')" ${m.spa.massageSessions <= 0 ? "disabled" : ""}>-1 Masaj</button>
                  <button class="btn btn-sm btn-teal" onclick="modalExtendTrack('${m.id}', 'spa', 30, 1)">+30g &amp; +1 Masaj</button>
                  <button class="btn btn-sm" onclick="modalFreezeTrack('${m.id}', 'spa')">${m.spa.frozen ? "Aç" : "Dondur"}</button>
                </div>
              `
              : `<button class="btn btn-sm btn-teal" onclick="modalExtendTrack('${m.id}', 'spa', 30, 2)">+ Spa &amp; Havuz Kaydı Ekle (30g)</button>`
          }
        </div>
      </div>

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:12px;">
        <div class="occ-card">
          <div class="muted" style="font-size:11px;">Cüzdan Bakiyesi</div>
          <strong class="tabular" style="color:var(--teal);">${formatTL(m.walletBalance)}</strong>
        </div>
        <div class="occ-card">
          <div class="muted" style="font-size:11px;">Açık Bar Borcu</div>
          <strong class="tabular" style="color:var(--warning);">${formatTL(m.tabBalance)}</strong>
        </div>
      </div>

      <div style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:16px;">
        <button class="btn btn-sm btn-primary" onclick="modalSettleTab('${m.id}')" ${m.tabBalance <= 0 ? "disabled" : ""}>
          Açık Hesabı Tahsil Et (${formatTL(m.tabBalance)})
        </button>
        <button class="btn btn-sm btn-teal" onclick="modalTopUpWallet('${m.id}', 500)">+500 TL Cüzdana Yükle</button>
      </div>

      <h4 style="margin-bottom:8px; font-size:13.5px;">Son Bar &amp; Cari Hareketler</h4>
      <div class="table-wrap" style="max-height:200px; overflow-y:auto;">
        <table>
          <thead>
            <tr><th>Zaman</th><th>Açıklama</th><th>Yöntem</th><th style="text-align:right;">Tutar</th></tr>
          </thead>
          <tbody>
            ${
              txs.length
                ? txs
                    .map(
                      (t) => `
                <tr>
                  <td>${esc(t.time)}</td>
                  <td>${esc(t.itemsSummary)}</td>
                  <td>${methodLabel(t.method)}</td>
                  <td class="tabular" style="text-align:right; font-weight:600;">${formatTL(t.amount)}</td>
                </tr>`
                    )
                    .join("")
                : '<tr><td colspan="4" class="muted">Henüz cari hareket yok.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    `);
  };

  window.modalUseSession = function (id, track) {
    if (ApexStore.useTrackSession(id, track)) {
      showToast(track === "gym" ? "1 PT seansı düşüldü." : "1 Masaj seansı düşüldü.");
      openMemberModal(id);
      renderCrmAll();
    }
  };

  window.modalExtendTrack = function (id, track, days, sess) {
    const defPlan = track === "gym" ? "Apex Fit (Standart)" : "Havuz & Termal + Masaj";
    ApexStore.extendTrack(id, track, days, sess, defPlan);
    showToast(`${track === "gym" ? "Spor Salonu" : "Spa & Havuz"} kaydı güncellendi (+${days} gün).`);
    openMemberModal(id);
    renderCrmAll();
  };

  window.modalFreezeTrack = function (id, track) {
    ApexStore.toggleTrackFreeze(id, track);
    showToast("Üyelik durumu güncellendi.");
    openMemberModal(id);
    renderCrmAll();
  };

  window.modalSettleTab = function (id) {
    const res = ApexStore.settleTab(id);
    if (res.ok) {
      showToast(`${formatTL(res.amount)} açık hesap tahsil edildi.`);
      openMemberModal(id);
      renderCrmAll();
    }
  };

  window.modalTopUpWallet = function (id, amount) {
    const res = ApexStore.topUpWallet(id, amount);
    if (res.ok) {
      showToast(`Cüzdana ${formatTL(amount)} yüklendi.`);
      openMemberModal(id);
      renderCrmAll();
    }
  };

  window.openNewProductModal = function () {
    openModal(`
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
        <h3>Vitamin Bar / Kafe Ürün Ekle</h3>
        <button class="btn btn-sm" onclick="closeModal()">Kapat</button>
      </div>
      <form class="form-grid" onsubmit="submitNewProduct(event)">
        <div class="field">
          <label>Kategori</label>
          <input id="np-cat" class="input" value="Vitamin Bar" required />
        </div>
        <div class="field">
          <label>Fiyat (TL)</label>
          <input id="np-price" type="number" class="input" min="1" required placeholder="120" />
        </div>
        <div class="field full">
          <label>Ürün / Hizmet Adı</label>
          <input id="np-name" class="input" required placeholder="Örn: Muzlu Yulaf Smoothie" />
        </div>
        <div class="field full">
          <button type="submit" class="btn btn-primary" style="width:100%;">Ürünü Menüye Ekle</button>
        </div>
      </form>
    `);
  };

  window.submitNewProduct = function (e) {
    e.preventDefault();
    ApexStore.addProduct(
      document.getElementById("np-cat").value,
      document.getElementById("np-name").value,
      document.getElementById("np-price").value
    );
    closeModal();
    showToast("Yeni ürün menüye eklendi.");
    renderPosView();
  };

  /* =========================================================
     VİTAMİN BAR / POS
     ========================================================= */
  window.setPosCategoryByBtn = function (btn) {
    currentPosCategory = btn.dataset.cat;
    renderPosView();
  };

  function renderPosView() {
    const s = ApexStore.getState();
    const cats = ["Tümü", ...new Set(s.products.map((p) => p.category))];
    document.getElementById("pos-cat-pills").innerHTML = cats
      .map(
        (c) => `
      <button class="pos-cat-btn ${c === currentPosCategory ? "active" : ""}" data-cat="${esc(c)}" onclick="setPosCategoryByBtn(this)">${esc(c)}</button>
    `
      )
      .join("");

    const filtered =
      currentPosCategory === "Tümü"
        ? s.products
        : s.products.filter((p) => p.category === currentPosCategory);

    document.getElementById("pos-products-grid").innerHTML = filtered
      .map(
        (p) => `
      <button class="product-btn" onclick="addToPosCart('${p.id}')">
        <div class="product-cat">${esc(p.category)}</div>
        <div class="product-name">${esc(p.name)}</div>
        <div class="product-price">${formatTL(p.price)}</div>
      </button>
    `
      )
      .join("");

    const sel = document.getElementById("pos-member-select");
    const prevVal = sel.value;
    sel.innerHTML =
      '<option value="">Misafir (Üyesiz Peşin Satış)</option>' +
      s.members
        .map((m) => `<option value="${m.id}">${esc(m.name)} (${esc(m.code)})</option>`)
        .join("");
    if (prevVal !== "" && s.members.some((m) => m.id === prevVal)) sel.value = prevVal;
    else if (prevVal === "" && sel.dataset.touched === "1") sel.value = "";
    else if (s.members[0]) sel.value = s.members[0].id;

    updatePosMemberInfo();
    renderPosCart();
    renderPosTransactions();
  }

  window.updatePosMemberInfo = function () {
    const sel = document.getElementById("pos-member-select");
    sel.dataset.touched = "1";
    const id = sel.value;
    const box = document.getElementById("pos-member-summary");
    if (!id) {
      box.innerHTML = "Misafir satışı seçili. Sadece <strong>Nakit / POS</strong> ile ödeme alınabilir.";
      return;
    }
    const m = ApexStore.getState().members.find((x) => x.id === id);
    if (!m) return;
    box.innerHTML = `
      <div style="display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:8px;">
        <span>Cüzdan: <strong class="tabular" style="color:var(--teal);">${formatTL(m.walletBalance)}</strong></span>
        <span>Açık Hesap: <strong class="tabular" style="color:var(--warning);">${formatTL(m.tabBalance)}</strong> / ${formatTL(m.creditLimit)}</span>
      </div>
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <button type="button" class="btn btn-sm btn-teal" onclick="quickPosTopUp('${m.id}', 500)">+500 TL Yükle</button>
        <button type="button" class="btn btn-sm" onclick="quickPosSettle('${m.id}')" ${m.tabBalance <= 0 ? "disabled" : ""}>Borcu Tahsil Et</button>
      </div>
    `;
  };

  window.quickPosTopUp = function (id, amount) {
    const res = ApexStore.topUpWallet(id, amount);
    if (res.ok) {
      showToast(`Cüzdana ${formatTL(amount)} yüklendi.`);
      renderCrmAll();
    }
  };

  window.quickPosSettle = function (id) {
    const res = ApexStore.settleTab(id);
    if (res.ok) {
      showToast(`${formatTL(res.amount)} açık hesap tahsil edildi.`);
      renderCrmAll();
    }
  };

  window.addToPosCart = function (productId) {
    const p = ApexStore.getState().products.find((x) => x.id === productId);
    if (!p) return;
    const existing = posCart.find((i) => i.id === p.id);
    if (existing) existing.qty += 1;
    else posCart.push({ id: p.id, name: p.name, price: p.price, qty: 1 });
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
      list.innerHTML = '<div class="muted" style="font-size:12.5px; padding:12px 0;">Sepet boş — soldan içecek veya ürün seçin.</div>';
      totalEl.textContent = "0 TL";
      return;
    }

    let total = 0;
    list.innerHTML = posCart
      .map((item) => {
        const sub = item.price * item.qty;
        total += sub;
        return `
          <div class="cart-item">
            <div>
              <strong>${esc(item.name)}</strong>
              <div class="muted tabular" style="font-size:11.5px;">${formatTL(item.price)} x ${item.qty} = ${formatTL(sub)}</div>
            </div>
            <div style="display:flex; gap:5px;">
              <button class="btn btn-sm" onclick="changeCartQty('${item.id}', -1)">-</button>
              <button class="btn btn-sm" onclick="changeCartQty('${item.id}', 1)">+</button>
            </div>
          </div>
        `;
      })
      .join("");
    totalEl.textContent = formatTL(total);
  }

  window.submitPosOrder = function (method) {
    const memberId = document.getElementById("pos-member-select").value;
    const res = ApexStore.chargeOrder(memberId, posCart, method);
    if (!res.ok) {
      showToast(res.message, true);
      return;
    }
    posCart = [];
    const label =
      method === "tab"
        ? "Üye açık hesabına işlendi!"
        : method === "wallet"
        ? "Üye cüzdanından düşüldü!"
        : "Peşin satış kaydedildi!";
    showToast(`${formatTL(res.total)} — ${label}`);
    renderCrmAll();
  };

  function renderPosTransactions() {
    const txs = ApexStore.getState().transactions.slice(0, 15);
    document.getElementById("pos-transactions-tbody").innerHTML = txs
      .map(
        (t) => `
      <tr>
        <td>${esc(t.time)}</td>
        <td><strong>${esc(t.memberName)}</strong></td>
        <td>${esc(t.itemsSummary)}</td>
        <td>${methodLabel(t.method)}</td>
        <td class="tabular" style="text-align:right; font-weight:700;">${formatTL(t.amount)}</td>
      </tr>
    `
      )
      .join("");
  }

  /* =========================================================
     RANDEVULAR, ANALİTİK & LOGLAR
     ========================================================= */
  window.renderAppointmentsView = function () {
    const s = ApexStore.getState();
    const sel = document.getElementById("ca-member");
    const prev = sel.value;
    sel.innerHTML =
      '<option value="">Üye Seç (veya manuel yaz)</option>' +
      s.members.map((m) => `<option value="${m.id}">${esc(m.name)} (${esc(m.phone)})</option>`).join("");
    if (prev) sel.value = prev;

    const dateInput = document.getElementById("ca-date");
    if (!dateInput.value) dateInput.value = ApexStore.todayISO();

    const filter = (document.getElementById("crm-appt-filter") || {}).value || "all";
    const rows =
      filter === "all"
        ? s.appointments
        : s.appointments.filter((a) => a.status === filter);

    const tbody = document.getElementById("crm-appts-tbody");
    tbody.innerHTML = rows.length
      ? rows
          .map(
            (a) => `
        <tr>
          <td>
            <strong>${esc(a.date)}</strong>
            <div class="muted" style="font-size:11.5px;">Saat ${esc(a.time)} • ${esc(a.source)}</div>
          </td>
          <td>
            <strong>${esc(a.customerName)}</strong>
            <div class="muted" style="font-size:11.5px;">${esc(a.phone)}</div>
          </td>
          <td>
            ${esc(a.service)}
            <div class="muted" style="font-size:11.5px;">${esc(a.room)} • ${esc(a.staff)}</div>
          </td>
          <td>${statusBadge(a.status)}</td>
          <td style="text-align:right; white-space:nowrap;">
            ${a.status === "Bekliyor" ? `<button class="btn btn-sm btn-teal" onclick="setApptStatus('${a.id}', 'Onaylı')">Onayla</button>` : ""}
            ${a.status !== "Tamamlandı" && a.status !== "İptal" ? `<button class="btn btn-sm btn-primary" onclick="setApptStatus('${a.id}', 'Tamamlandı')">Tamamla</button>` : ""}
            ${a.status !== "İptal" && a.status !== "Tamamlandı" ? `<button class="btn btn-sm btn-danger" onclick="setApptStatus('${a.id}', 'İptal')">İptal</button>` : ""}
          </td>
        </tr>
      `
          )
          .join("")
      : '<tr><td colspan="5" class="muted" style="text-align:center; padding:20px;">Bu filtrede randevu yok.</td></tr>';
  };

  window.fillCrmApptFromMember = function () {
    const id = document.getElementById("ca-member").value;
    const m = ApexStore.getState().members.find((x) => x.id === id);
    if (m) {
      document.getElementById("ca-name").value = m.name;
      document.getElementById("ca-phone").value = m.phone;
    }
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
    if (!res.ok) {
      showToast(res.message, true);
      return;
    }
    e.target.reset();
    document.getElementById("ca-date").value = ApexStore.todayISO();
    showToast("Randevu takvime eklendi.");
    renderCrmAll();
  };

  window.setApptStatus = function (id, status) {
    ApexStore.updateAppointmentStatus(id, status);
    showToast("Randevu durumu: " + status);
    renderCrmAll();
  };

  function renderAnalyticsCharts() {
    const stats = ApexStore.getAnalytics();
    const total = Math.max(1, stats.totalBarSales);
    const barRows = [
      { label: "Açık Hesaba Yazılan", val: stats.tabSales, color: "var(--warning)" },
      { label: "Ön Ödemeli Cüzdandan", val: stats.walletSales, color: "var(--teal)" },
      { label: "Peşin (Nakit / POS)", val: stats.cashSales, color: "var(--success)" }
    ];

    document.getElementById("crm-analytics-bars").innerHTML =
      `<div class="muted" style="font-size:12.5px; margin-bottom:12px;">Toplam Bar/Ekstra İşlem Hacmi: <strong style="color:var(--text);">${formatTL(stats.totalBarSales)}</strong></div>` +
      barRows
        .map((r) => {
          const pct = Math.round((r.val / total) * 100);
          return `
            <div class="bar-row">
              <div style="display:flex; justify-content:space-between;">
                <span>${r.label}</span>
                <strong class="tabular">${formatTL(r.val)} (%${pct})</strong>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%; background:${r.color};"></div></div>
            </div>
          `;
        })
        .join("");

    const pkgTotal = Math.max(1, stats.memberCount);
    document.getElementById("crm-package-bars").innerHTML = Object.entries(stats.membershipSplit)
      .map(([name, count]) => {
        const pct = Math.round((count / pkgTotal) * 100);
        return `
          <div class="bar-row">
            <div style="display:flex; justify-content:space-between;">
              <span>${esc(name)}</span>
              <strong class="tabular">${count} üye (%${pct})</strong>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%;"></div></div>
          </div>
        `;
      })
      .join("");
  }

  function renderLogsView() {
    renderAnalyticsCharts();
    const s = ApexStore.getState();
    document.getElementById("crm-checkins-tbody").innerHTML = s.checkIns
      .slice(0, 20)
      .map(
        (c) => `
      <tr>
        <td class="tabular"><strong>${esc(c.time)}</strong></td>
        <td>${esc(c.memberName)}</td>
        <td><span class="badge ${c.area.includes("Spa") ? "badge-teal" : "badge-accent"}">${esc(c.area)}</span></td>
      </tr>
    `
      )
      .join("");
  }

  window.downloadBackupJSON = function () {
    const data = ApexStore.exportJSON();
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "the-apex-yedek-" + ApexStore.todayISO() + ".json";
    a.click();
    URL.revokeObjectURL(url);
    showToast("JSON yedeği indirildi.");
  };

  window.uploadBackupJSON = function (e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        ApexStore.importJSON(reader.result);
        showToast("Yedek başarıyla geri yüklendi!");
        renderCrmAll();
      } catch (err) {
        showToast(err.message, true);
      }
    };
    reader.readAsText(file);
  };

  window.resetDemoState = function () {
    ApexStore.resetDemo();
    posCart = [];
    showToast("Örnek veriler sıfırlandı.");
    renderCrmAll();
  };

  /* =========================================================
     ÜYE QR PORTALI
     ========================================================= */
  function generateQrSvg(code) {
    const size = 21;
    let seed = 0;
    for (let i = 0; i < code.length; i++) seed = (seed * 31 + code.charCodeAt(i)) >>> 0;

    function isFinder(r, c) {
      const inTL = r < 7 && c < 7;
      const inTR = r < 7 && c >= size - 7;
      const inBL = r >= size - 7 && c < 7;
      if (!inTL && !inTR && !inBL) return null;
      const lr = r >= size - 7 ? r - (size - 7) : r;
      const lc = c >= size - 7 ? c - (size - 7) : c;
      if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
      if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
      return false;
    }

    let cells = "";
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        let on = isFinder(r, c);
        if (on === null) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          on = (seed >>> 28) % 2 === 0;
        }
        if (on) cells += `<rect x="${c * 6}" y="${r * 6}" width="6" height="6" fill="#090d13"/>`;
      }
    }
    return `<svg width="126" height="126" viewBox="0 0 ${size * 6} ${size * 6}" xmlns="http://www.w3.org/2000/svg">${cells}</svg>`;
  }

  function renderMemberPortalSelectors() {
    const s = ApexStore.getState();
    const sel = document.getElementById("portal-member-select");
    const prev = sel.value;
    sel.innerHTML = s.members
      .map((m) => `<option value="${m.id}">${esc(m.name)} (${esc(m.code)})</option>`)
      .join("");
    if (prev && s.members.some((m) => m.id === prev)) sel.value = prev;
    renderMemberPortal();
  }

  window.renderMemberPortal = function () {
    const s = ApexStore.getState();
    const id = document.getElementById("portal-member-select").value;
    const m = s.members.find((x) => x.id === id) || s.members[0];
    if (!m) return;

    const badgeText =
      m.gym.active && m.spa.active
        ? "Gym + Spa"
        : m.gym.active
        ? "Sadece Gym"
        : "Sadece Spa";

    document.getElementById("mp-name").textContent = m.name;
    document.getElementById("mp-pkg-badge").textContent = badgeText;
    document.getElementById("mp-qr").innerHTML = generateQrSvg(m.code);
    document.getElementById("mp-code").textContent = m.code;

    document.getElementById("mp-gym").textContent = m.gym.active
      ? `${m.gym.frozen ? "Donduruldu" : ApexStore.daysRemaining(m.gym.endDate) + " gün"} • ${m.gym.ptSessions} PT`
      : "Kayıt yok";

    document.getElementById("mp-spa").textContent = m.spa.active
      ? `${m.spa.frozen ? "Donduruldu" : ApexStore.daysRemaining(m.spa.endDate) + " gün"} • ${m.spa.massageSessions} Masaj`
      : "Kayıt yok";

    document.getElementById("mp-wallet").textContent = formatTL(m.walletBalance);
    document.getElementById("mp-tab").textContent = formatTL(m.tabBalance);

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

    const appts = s.appointments.filter(
      (a) => a.memberId === m.id || a.customerName.toLowerCase() === m.name.toLowerCase()
    );
    document.getElementById("mp-appt-tbody").innerHTML = appts.length
      ? appts
          .map(
            (a) => `
          <tr>
            <td>${esc(a.date)} • ${esc(a.time)}</td>
            <td>${esc(a.service)}</td>
            <td>${esc(a.staff)} / ${esc(a.room)}</td>
            <td>${statusBadge(a.status)}</td>
          </tr>
        `
          )
          .join("")
      : '<tr><td colspan="4" class="muted">Henüz randevunuz yok.</td></tr>';
  };

  /* =========================================================
     BAŞLATMA
     ========================================================= */
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeModal();
  });

  document.addEventListener("DOMContentLoaded", function () {
    let savedTheme = "dark";
    try {
      savedTheme = localStorage.getItem("apex_theme") || "dark";
    } catch (e) {}
    applyTheme(savedTheme);

    const wbDate = document.getElementById("wb-date");
    if (wbDate) wbDate.value = ApexStore.todayISO();
    renderBentoGallery();
    updateWebStats();
  });
})();
