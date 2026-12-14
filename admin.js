(function () {
  const STAFF_SESSION_KEY = "apex_staff_session_v1";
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

  let currentCrmTab = "members";
  let currentPosCategory = "Tümü";
  let posCart = [];
  let dismissedGateEventId = null;
  let pendingDeleteMemberId = null;
  let pendingDeleteStaffId = null;

  const ROLE_META = {
    admin: { label: "👑 Yönetici", cls: "badge-gold", desc: "Tam Yetki" },
    reception: { label: "🖥️ Resepsiyon", cls: "badge-teal", desc: "Operasyonel Yetki" },
    bar: { label: "🥤 Vitamin Bar", cls: "badge-accent", desc: "Sadece Bar POS" }
  };

  function roleBadge(role) {
    const meta = ROLE_META[role] || ROLE_META.reception;
    return `<span class="badge ${meta.cls}">${meta.label}</span>`;
  }

  function allowedTabsForRole(role) {
    if (role === "admin") return ["members", "pos", "appointments", "logs", "staff"];
    if (role === "bar") return ["pos"];
    return ["members", "pos", "appointments", "logs"];
  }

  /* =========================================================
     PERSONEL OTURUM & ROL YÖNETİMİ
     ========================================================= */
  function getStaffSession() {
    try {
      const raw = sessionStorage.getItem(STAFF_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed) return null;
      // Sync live against store (handles password/name/active changes or deactivation)
      const live =
        ApexStore.getState().staff.find((s) => s.id === parsed.id) ||
        ApexStore.getState().staff.find((s) => s.username === parsed.username);
      if (!live || !live.active) {
        sessionStorage.removeItem(STAFF_SESSION_KEY);
        return null;
      }
      return { id: live.id, username: live.username, displayName: live.displayName, role: live.role };
    } catch (e) {
      return null;
    }
  }

  function setStaffSession(staffObj) {
    try {
      if (staffObj) sessionStorage.setItem(STAFF_SESSION_KEY, JSON.stringify(staffObj));
      else sessionStorage.removeItem(STAFF_SESSION_KEY);
    } catch (e) {}
  }

  function isAdminRole() {
    const s = getStaffSession();
    return Boolean(s && s.role === "admin");
  }

  function renderAuthGate() {
    const staff = getStaffSession();
    const loginView = document.getElementById("staff-login-view");
    const dashView = document.getElementById("staff-dashboard-view");
    const topInfo = document.getElementById("staff-topbar-info");

    if (!staff) {
      loginView.classList.remove("hidden");
      dashView.classList.add("hidden");
      topInfo.classList.add("hidden");
      return;
    }

    loginView.classList.add("hidden");
    dashView.classList.remove("hidden");
    topInfo.classList.remove("hidden");

    const meta = ROLE_META[staff.role] || ROLE_META.reception;
    const roleBadgeEl = document.getElementById("staff-role-badge");
    const nameLbl = document.getElementById("staff-name-label");
    roleBadgeEl.textContent = meta.label;
    roleBadgeEl.className = "badge " + meta.cls;
    nameLbl.textContent = staff.displayName;

    // Role-based UI visibility
    const allowed = allowedTabsForRole(staff.role);
    const isBarOnly = staff.role === "bar";
    document.querySelectorAll(".crm-tab").forEach((btn) => {
      btn.classList.toggle("hidden", !allowed.includes(btn.dataset.crm));
    });

    const adminBackupControls = document.getElementById("admin-only-backup-controls");
    if (adminBackupControls) adminBackupControls.classList.toggle("hidden", staff.role !== "admin");
    const newMemberBtn = document.getElementById("btn-new-member-top");
    if (newMemberBtn) newMemberBtn.classList.toggle("hidden", isBarOnly);
    const scannerForm = document.getElementById("crm-quick-scanner-form");
    if (scannerForm) scannerForm.classList.toggle("hidden", isBarOnly);
    const kpiGrid = document.getElementById("crm-kpis");
    if (kpiGrid) kpiGrid.classList.toggle("hidden", isBarOnly);
    if (isBarOnly) {
      const gateBox = document.getElementById("crm-gate-welcome");
      if (gateBox) gateBox.classList.add("hidden");
    }

    if (!allowed.includes(currentCrmTab)) {
      currentCrmTab = allowed[0];
    }
    setCrmTab(currentCrmTab);
  }

  window.handleStaffLogin = function (e) {
    e.preventDefault();
    const u = document.getElementById("sl-username").value;
    const p = document.getElementById("sl-password").value;
    const res = ApexStore.authenticateStaff(u, p);
    if (!res.ok) {
      showToast(res.message, true);
      return;
    }
    setStaffSession(res.staff);
    e.target.reset();
    showToast(`Hoş geldiniz, ${res.staff.displayName}!`);
    renderAuthGate();
  };

  window.logoutStaff = function () {
    setStaffSession(null);
    posCart = [];
    pendingDeleteStaffId = null;
    closeModal();
    showToast("Yetkili oturumu güvenli şekilde kapatıldı.");
    renderAuthGate();
  };

  /* =========================================================
     SEKMELER & HIZLI TURNİKE / QR ÇUBUĞU
     ========================================================= */
  window.setCrmTab = function (tab) {
    const staff = getStaffSession();
    if (!staff) return;
    const allowed = allowedTabsForRole(staff.role);
    const targetTab = allowed.includes(tab) ? tab : allowed[0];
    currentCrmTab = targetTab;

    ["members", "pos", "appointments", "logs", "staff"].forEach((t) => {
      const el = document.getElementById("crm-panel-" + t);
      if (el) el.classList.toggle("hidden", t !== targetTab);
    });
    document.querySelectorAll(".crm-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.crm === targetTab);
    });
    renderCrmAll();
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
    quickCheckIn(m.id, area, "Resepsiyon Turnike");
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

  window.openGateQrModal = function () {
    const gymQr = generateQrSvg(ApexStore.GATE_CODES.GYM.code, 176);
    const spaQr = generateQrSvg(ApexStore.GATE_CODES.SPA.code, 176);
    openModal(`
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; gap:10px;">
        <div>
          <div class="eyebrow">Turnike / Salon Giriş QR Kodları</div>
          <h3>Kapı Giriş QR Posterleri</h3>
        </div>
        <button class="btn btn-sm no-print" onclick="closeModal()">Kapat</button>
      </div>
      <p class="muted" style="font-size:13px; margin:0 0 12px;">
        Müşteriler telefonlarından hesaplarına giriş yapıp salondaki bu QR kodlarını okuttuğunda sistem üyeyi tanır; <strong>Hoş Geldiniz</strong>, kalan süre, kayıt bitiş tarihi, içerideki bakiye ve borç bilgisini anında hem müşteride hem bu ekranda gösterir.
      </p>
      <div class="gate-poster-grid">
        <div class="gate-poster">
          <span class="badge badge-accent">Turnike 01 • Spor Salonu</span>
          <h4 style="margin:8px 0 10px;">Spor Salonu Giriş QR</h4>
          <div class="qr-box">${gymQr}</div>
          <div class="gate-poster-code">${esc(ApexStore.GATE_CODES.GYM.code)}</div>
          <div class="muted" style="font-size:11.5px; margin-top:4px;">The Apex Fit girişinde okutunuz</div>
        </div>
        <div class="gate-poster" style="border-color:rgba(45, 212, 191, 0.4);">
          <span class="badge badge-teal">Turnike 02 • Spa &amp; Havuz</span>
          <h4 style="margin:8px 0 10px;">Spa &amp; Havuz Giriş QR</h4>
          <div class="qr-box">${spaQr}</div>
          <div class="gate-poster-code" style="color:var(--teal);">${esc(ApexStore.GATE_CODES.SPA.code)}</div>
          <div class="muted" style="font-size:11.5px; margin-top:4px;">Havuz, Sauna &amp; Masaj girişinde okutunuz</div>
        </div>
      </div>
      <div class="no-print" style="display:flex; justify-content:flex-end; gap:8px; margin-top:12px;">
        <button class="btn btn-primary" onclick="window.print()">🖨️ Kapı QR'larını Yazdır</button>
      </div>
    `);
  };

  window.dismissCrmGateWelcome = function () {
    const evt = ApexStore.getState().lastGateEvent;
    if (evt) dismissedGateEventId = evt.id;
    const box = document.getElementById("crm-gate-welcome");
    if (box) box.classList.add("hidden");
  };

  window.quickGateSettleTab = function (memberId) {
    const res = ApexStore.settleTab(memberId);
    if (res.ok) {
      showToast(`${formatTL(res.amount)} açık hesap borcu tahsil edildi.`);
      renderCrmAll();
    } else {
      showToast(res.message, true);
    }
  };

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

  /* =========================================================
     CRM RENDER
     ========================================================= */
  function renderCrmAll() {
    const staff = getStaffSession();
    if (!staff) return;
    if (staff.role !== "bar") {
      renderCrmGateWelcome();
      renderKpis();
      renderMembersTable();
      renderAppointmentsView();
      renderLogsView();
    }
    renderPosView();
    if (staff.role === "admin") {
      renderStaffView();
    }
  }

  function renderKpis() {
    const s = ApexStore.getState();
    const stats = ApexStore.getAnalytics();
    const activeGym = s.members.filter((m) => ApexStore.isTrackValid(m.gym)).length;
    const activeSpa = s.members.filter((m) => ApexStore.isTrackValid(m.spa)).length;
    const totalCheckIns = s.dailyCheckInBase + stats.todayCheckInCount;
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
        <div class="kpi-sub">Turnike &amp; Mobil QR check-in</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Bugünkü Randevu</div>
        <div class="kpi-value">${todayAppts}</div>
        <div class="kpi-sub">Masaj, Havuz &amp; PT</div>
      </div>
      <div class="kpi-card">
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
              <div class="muted" style="font-size:11px;">Son giriş: ${esc(ApexStore.formatLastCheckIn(m))}</div>
            </td>
            <td>${trackSummaryBadge(m.gym, "PT", m.gym.ptSessions)}</td>
            <td>${trackSummaryBadge(m.spa, "Masaj", m.spa.massageSessions)}</td>
            <td class="tabular" style="color:var(--teal); font-weight:600;">${formatTL(m.walletBalance)}</td>
            <td>${tabCell}</td>
            <td style="text-align:right; white-space:nowrap;">
              <button class="btn btn-sm" onclick="quickCheckIn('${esc(m.id)}', 'Spor Salonu', 'Resepsiyon Turnike')" ${!m.gym.active ? "disabled" : ""}>Gym Giriş</button>
              <button class="btn btn-sm btn-teal" onclick="quickCheckIn('${esc(m.id)}', 'Spa & Havuz', 'Resepsiyon Turnike')" ${!m.spa.active ? "disabled" : ""}>Spa Giriş</button>
              <button class="btn btn-sm btn-primary" onclick="openMemberModal('${esc(m.id)}')">Detay / Yönet</button>
            </td>
          </tr>
        `;
      })
      .join("");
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
    showToast(`Hoş geldiniz ${res.memberName} → ${res.area} (${res.track.daysLeft}g, Bitiş: ${res.track.endDateTR})${warn}`);
    renderCrmAll();
  };

  /* =========================================================
     MODALLAR (YENİ ÜYE, DETAY/DÜZENLE/SİL, KISMİ TAHSİLAT)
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
        <div class="field full">
          <label>Mobil Giriş PIN'i (Boş bırakılırsa telefonun son 4 hanesi atanır)</label>
          <input id="nm-pin" class="input" inputmode="numeric" maxlength="6" placeholder="Örn: 4321" />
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

    if (!res.ok) {
      showToast(res.message, true);
      return;
    }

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
            <span class="badge badge-teal">Mobil PIN: ${esc(m.pin)}</span>
          </div>
          <h3 style="margin-top:6px;">${esc(m.name)}</h3>
          <div class="muted" style="font-size:12.5px;">${esc(m.phone)} • Son giriş: ${esc(ApexStore.formatLastCheckIn(m))}</div>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-sm" onclick="toggleEditMemberForm()">Düzenle</button>
          <button class="btn btn-sm" onclick="closeModal()">Kapat</button>
        </div>
      </div>

      <!-- Üye Bilgi Düzenleme Formu -->
      <form id="edit-member-form" class="form-grid occ-card hidden" style="margin-bottom:14px;" onsubmit="submitEditMember(event, '${esc(m.id)}')">
        <div class="field">
          <label>Ad Soyad</label>
          <input id="em-name" class="input" required value="${esc(m.name)}" />
        </div>
        <div class="field">
          <label>Telefon</label>
          <input id="em-phone" class="input" required value="${esc(m.phone)}" />
        </div>
        <div class="field">
          <label>Mobil Giriş PIN'i</label>
          <input id="em-pin" class="input" inputmode="numeric" maxlength="6" required value="${esc(m.pin)}" />
        </div>
        <div class="field">
          <label>Açık Hesap Limiti (TL)</label>
          <input id="em-limit" type="number" min="0" class="input" required value="${m.creditLimit}" />
        </div>
        <div class="field full" style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; flex-direction:row;">
          <button type="submit" class="btn btn-sm btn-primary">Değişiklikleri Kaydet</button>
          ${
            adminCanDelete
              ? `<button type="button" id="btn-delete-member" class="btn btn-sm btn-danger" onclick="requestDeleteMember('${esc(m.id)}')">Üyeyi Sil (Yönetici)</button>`
              : ""
          }
        </div>
      </form>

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
                  <div>Durum: <strong>${esc(formatDaysLabel(m.gym))}</strong></div>
                  <div class="muted">Kayıt Bitiş: <strong>${esc(ApexStore.formatDateTR(m.gym.endDate))}</strong> • PT: <strong>${m.gym.ptSessions}</strong></div>
                </div>
                <div style="display:flex; flex-wrap:wrap; gap:6px;">
                  <button class="btn btn-sm" onclick="modalUseSession('${esc(m.id)}', 'gym')" ${m.gym.ptSessions <= 0 ? "disabled" : ""}>-1 PT</button>
                  <button class="btn btn-sm btn-primary" onclick="modalExtendTrack('${esc(m.id)}', 'gym', 30, 0)">+30 Gün</button>
                  <button class="btn btn-sm" onclick="modalFreezeTrack('${esc(m.id)}', 'gym')">${m.gym.frozen ? "Aç" : "Dondur"}</button>
                </div>
              `
              : `<button class="btn btn-sm btn-primary" onclick="modalExtendTrack('${esc(m.id)}', 'gym', 30, 1)">+ Spor Salonu Kaydı Ekle (30g)</button>`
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
                  <div>Durum: <strong>${esc(formatDaysLabel(m.spa))}</strong></div>
                  <div class="muted">Kayıt Bitiş: <strong>${esc(ApexStore.formatDateTR(m.spa.endDate))}</strong> • Masaj: <strong>${m.spa.massageSessions}</strong></div>
                </div>
                <div style="display:flex; flex-wrap:wrap; gap:6px;">
                  <button class="btn btn-sm" onclick="modalUseSession('${esc(m.id)}', 'spa')" ${m.spa.massageSessions <= 0 ? "disabled" : ""}>-1 Masaj</button>
                  <button class="btn btn-sm btn-teal" onclick="modalExtendTrack('${esc(m.id)}', 'spa', 30, 1)">+30g &amp; +1 Masaj</button>
                  <button class="btn btn-sm" onclick="modalFreezeTrack('${esc(m.id)}', 'spa')">${m.spa.frozen ? "Aç" : "Dondur"}</button>
                </div>
              `
              : `<button class="btn btn-sm btn-teal" onclick="modalExtendTrack('${esc(m.id)}', 'spa', 30, 2)">+ Spa &amp; Havuz Kaydı Ekle (30g)</button>`
          }
        </div>
      </div>

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:12px;">
        <div class="occ-card">
          <div class="muted" style="font-size:11px;">İçerideki Bakiye (Cüzdan)</div>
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
            <input id="custom-settle-val" type="number" min="1" max="${m.tabBalance}" class="input" style="padding:5px 8px; font-size:12px;" placeholder="${m.tabBalance > 0 ? m.tabBalance : 0}" ${m.tabBalance <= 0 ? "disabled" : ""} />
            <button type="submit" class="btn btn-sm btn-primary" ${m.tabBalance <= 0 ? "disabled" : ""}>Tahsil Et</button>
          </form>
        </div>
      </div>

      <h4 style="margin-bottom:8px; font-size:13.5px;">Son Bar &amp; Cari Hareketler</h4>
      <div class="table-wrap" style="max-height:190px; overflow-y:auto;">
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
    if (!res.ok) {
      showToast(res.message, true);
      return;
    }
    showToast(`${res.member.name} bilgileri güncellendi.`);
    openMemberModal(id);
    renderCrmAll();
  };

  window.requestDeleteMember = function (id) {
    if (!isAdminRole()) {
      showToast("Üye silme yetkisi yalnızca Yöneticiye aittir.", true);
      return;
    }
    const btn = document.getElementById("btn-delete-member");
    if (pendingDeleteMemberId !== id) {
      pendingDeleteMemberId = id;
      if (btn) btn.textContent = "Silmeyi Onayla (Emin misiniz?)";
      return;
    }
    const res = ApexStore.deleteMember(id);
    if (res.ok) {
      closeModal();
      showToast(`${res.member.name} üye listesinden silindi.`);
      renderCrmAll();
    }
  };

  window.modalUseSession = function (id, track) {
    const res = ApexStore.useTrackSession(id, track);
    if (!res.ok) {
      showToast(res.message, true);
      return;
    }
    showToast(track === "gym" ? "1 PT seansı düşüldü." : "1 Masaj seansı düşüldü.");
    openMemberModal(id);
    renderCrmAll();
  };

  window.modalExtendTrack = function (id, track, days, sess) {
    const defPlan = track === "gym" ? "Apex Fit (Standart)" : "Havuz & Termal + Masaj";
    ApexStore.extendTrack(id, track, days, sess, defPlan);
    showToast(`${track === "gym" ? "Spor Salonu" : "Spa & Havuz"} kaydı güncellendi (+${days} gün).`);
    openMemberModal(id);
    renderCrmAll();
  };

  window.modalFreezeTrack = function (id, track) {
    const res = ApexStore.toggleTrackFreeze(id, track);
    if (!res.ok) {
      showToast(res.message, true);
      return;
    }
    if (res.frozen) {
      showToast("Üyelik donduruldu. Açıldığında dondurulan günler bitiş tarihine otomatik eklenecektir.");
    } else {
      const extra = res.addedDays > 0 ? ` (+${res.addedDays} dondurma günü bitiş tarihine eklendi)` : "";
      showToast("Üyelik tekrar aktifleştirildi" + extra + ".");
    }
    openMemberModal(id);
    renderCrmAll();
  };

  window.modalCustomSettle = function (e, id) {
    e.preventDefault();
    const raw = document.getElementById("custom-settle-val").value;
    const amount = raw ? Number(raw) : undefined;
    const res = ApexStore.settleTab(id, amount);
    if (res.ok) {
      showToast(`${formatTL(res.amount)} açık hesap tahsil edildi.`);
      openMemberModal(id);
      renderCrmAll();
    } else {
      showToast(res.message, true);
    }
  };

  window.modalCustomTopUp = function (e, id) {
    e.preventDefault();
    const val = Number(document.getElementById("custom-topup-val").value);
    const res = ApexStore.topUpWallet(id, val);
    if (res.ok) {
      showToast(`Cüzdana ${formatTL(val)} yüklendi.`);
      openMemberModal(id);
      renderCrmAll();
    } else {
      showToast(res.message, true);
    }
  };

  /* =========================================================
     VİTAMİN BAR / POS + ÜRÜN YÖNETİMİ
     ========================================================= */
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
    const res = ApexStore.addProduct(
      document.getElementById("np-cat").value,
      document.getElementById("np-name").value,
      document.getElementById("np-price").value
    );
    if (!res.ok) {
      showToast(res.message, true);
      return;
    }
    closeModal();
    showToast("Yeni ürün menüye eklendi.");
    renderPosView();
  };

  window.openEditProductModal = function (e, productId) {
    if (e) e.stopPropagation();
    const p = ApexStore.getState().products.find((x) => x.id === productId);
    if (!p) return;
    openModal(`
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
        <h3>Ürünü Düzenle</h3>
        <button class="btn btn-sm" onclick="closeModal()">Kapat</button>
      </div>
      <form class="form-grid" onsubmit="submitEditProduct(event, '${esc(p.id)}')">
        <div class="field">
          <label>Kategori</label>
          <input id="ep-cat" class="input" value="${esc(p.category)}" required />
        </div>
        <div class="field">
          <label>Fiyat (TL)</label>
          <input id="ep-price" type="number" class="input" min="1" value="${p.price}" required />
        </div>
        <div class="field full">
          <label>Ürün Adı</label>
          <input id="ep-name" class="input" value="${esc(p.name)}" required />
        </div>
        <div class="field full" style="display:flex; justify-content:space-between; gap:8px; flex-direction:row;">
          <button type="submit" class="btn btn-primary">Kaydet</button>
          ${
            isAdminRole()
              ? `<button type="button" class="btn btn-danger" onclick="deletePosProduct('${esc(p.id)}')">Ürünü Sil</button>`
              : ""
          }
        </div>
      </form>
    `);
  };

  window.submitEditProduct = function (e, id) {
    e.preventDefault();
    const res = ApexStore.updateProduct(id, {
      category: document.getElementById("ep-cat").value,
      name: document.getElementById("ep-name").value,
      price: document.getElementById("ep-price").value
    });
    if (!res.ok) {
      showToast(res.message, true);
      return;
    }
    closeModal();
    showToast("Ürün güncellendi.");
    renderPosView();
  };

  window.deletePosProduct = function (id) {
    if (!isAdminRole()) {
      showToast("Ürün silme yetkisi yalnızca Yöneticiye aittir.", true);
      return;
    }
    const res = ApexStore.deleteProduct(id);
    if (res.ok) {
      posCart = posCart.filter((i) => i.id !== id);
      closeModal();
      showToast(`${res.product.name} menüden kaldırıldı.`);
      renderPosView();
    }
  };

  window.setPosCategoryByBtn = function (btn) {
    currentPosCategory = btn.dataset.cat;
    renderPosView();
  };

  window.handlePosMemberQuickFind = function (e) {
    e.preventDefault();
    const inp = document.getElementById("pos-member-scan");
    const m = ApexStore.findMember(inp.value);
    if (!m) {
      showToast("Eşleşen üye bulunamadı.", true);
      return;
    }
    const sel = document.getElementById("pos-member-select");
    sel.value = m.id;
    updatePosMemberInfo();
    inp.value = "";
    showToast(`POS için seçilen üye: ${m.name} (${m.code})`);
  };

  function renderPosView() {
    const s = ApexStore.getState();
    const cats = ["Tümü", ...new Set(s.products.map((p) => p.category))];
    if (!cats.includes(currentPosCategory)) currentPosCategory = "Tümü";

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
      <div class="product-btn" role="button" tabindex="0" onclick="addToPosCart('${esc(p.id)}')">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
          <div class="product-cat">${esc(p.category)}</div>
          <button type="button" class="product-edit-btn" title="Ürünü Düzenle" onclick="openEditProductModal(event, '${esc(p.id)}')">✏️</button>
        </div>
        <div class="product-name">${esc(p.name)}</div>
        <div class="product-price">${formatTL(p.price)}</div>
      </div>
    `
      )
      .join("");

    const sel = document.getElementById("pos-member-select");
    const prevVal = sel.value;
    sel.innerHTML =
      '<option value="">Misafir (Üyesiz Peşin Satış)</option>' +
      s.members
        .map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.code)})</option>`)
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
        <span>Açık Borç: <strong class="tabular" style="color:var(--warning);">${formatTL(m.tabBalance)}</strong> / ${formatTL(m.creditLimit)}</span>
      </div>
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <button type="button" class="btn btn-sm btn-teal" onclick="quickPosTopUp('${esc(m.id)}', 500)">+500 TL Yükle</button>
        <button type="button" class="btn btn-sm" onclick="quickPosSettle('${esc(m.id)}')" ${m.tabBalance <= 0 ? "disabled" : ""}>Borcu Tahsil Et</button>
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
              <button class="btn btn-sm" onclick="changeCartQty('${esc(item.id)}', -1)">-</button>
              <button class="btn btn-sm" onclick="changeCartQty('${esc(item.id)}', 1)">+</button>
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
      s.members.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.phone)})</option>`).join("");
    if (prev && s.members.some((m) => m.id === prev)) sel.value = prev;

    const dateInput = document.getElementById("ca-date");
    const today = ApexStore.todayISO();
    dateInput.min = today;
    if (!dateInput.value) dateInput.value = today;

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
            <strong>${esc(ApexStore.formatDateTR(a.date))}</strong>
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
            ${a.status === "Bekliyor" ? `<button class="btn btn-sm btn-teal" onclick="setApptStatus('${esc(a.id)}', 'Onaylı')">Onayla</button>` : ""}
            ${a.status !== "Tamamlandı" && a.status !== "İptal" ? `<button class="btn btn-sm btn-primary" onclick="setApptStatus('${esc(a.id)}', 'Tamamlandı')">Tamamla</button>` : ""}
            ${a.status !== "İptal" && a.status !== "Tamamlandı" ? `<button class="btn btn-sm btn-danger" onclick="setApptStatus('${esc(a.id)}', 'İptal')">İptal</button>` : ""}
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
    const today = ApexStore.todayISO();
    document.getElementById("crm-checkins-tbody").innerHTML = s.checkIns.length
      ? s.checkIns
          .slice(0, 25)
          .map(
            (c) => `
      <tr>
        <td class="tabular">
          <strong>${esc(c.time)}</strong>
          <div class="muted" style="font-size:11px;">${c.date === today ? "Bugün" : esc(ApexStore.formatDateTR(c.date))}</div>
        </td>
        <td>
          <strong>${esc(c.memberName)}</strong>
          ${c.memberCode ? `<div class="muted" style="font-size:11px;">${esc(c.memberCode)}</div>` : ""}
        </td>
        <td><span class="badge ${c.area.includes("Spa") ? "badge-teal" : "badge-accent"}">${esc(c.area)}</span></td>
        <td class="muted" style="font-size:12px;">${esc(c.source || "Turnike / QR")}</td>
      </tr>
    `
          )
          .join("")
      : '<tr><td colspan="4" class="muted" style="text-align:center; padding:18px;">Henüz giriş kaydı yok.</td></tr>';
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
    if (!isAdminRole()) {
      showToast("Yedek geri yükleme yetkisi yalnızca Yöneticiye aittir.", true);
      e.target.value = "";
      return;
    }
    const input = e.target;
    const file = input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        ApexStore.importJSON(reader.result);
        showToast("Yedek başarıyla geri yüklendi!");
        renderCrmAll();
      } catch (err) {
        showToast(err.message, true);
      } finally {
        input.value = "";
      }
    };
    reader.readAsText(file);
  };

  window.resetDemoState = function () {
    if (!isAdminRole()) {
      showToast("Sıfırlama yetkisi yalnızca Yöneticiye aittir.", true);
      return;
    }
    ApexStore.resetDemo();
    posCart = [];
    dismissedGateEventId = null;
    showToast("Örnek veriler sıfırlandı.");
    renderCrmAll();
  };

  /* =========================================================
     PERSONEL & YETKİ YÖNETİMİ (SADECE YÖNETİCİ)
     ========================================================= */
  window.renderStaffView = function () {
    if (!isAdminRole()) return;
    const s = ApexStore.getState();
    const me = getStaffSession();
    const q = ApexStore.trLower((document.getElementById("staff-search") || {}).value || "");
    const filter = (document.getElementById("staff-role-filter") || {}).value || "all";

    const totalCount = s.staff.length;
    const activeAdmins = s.staff.filter((x) => x.role === "admin" && x.active).length;
    const activeOps = s.staff.filter((x) => x.role !== "admin" && x.active).length;
    const inactiveCount = s.staff.filter((x) => !x.active).length;

    const strip = document.getElementById("staff-summary-strip");
    if (strip) {
      strip.innerHTML = `
        <div class="occ-card">
          <div class="muted" style="font-size:11px;">Toplam Personel</div>
          <strong class="tabular" style="font-size:20px;">${totalCount}</strong>
        </div>
        <div class="occ-card">
          <div class="muted" style="font-size:11px;">Aktif Yönetici</div>
          <strong class="tabular" style="font-size:20px; color:var(--gold);">${activeAdmins}</strong>
        </div>
        <div class="occ-card">
          <div class="muted" style="font-size:11px;">Aktif Resepsiyon &amp; Bar</div>
          <strong class="tabular" style="font-size:20px; color:var(--teal);">${activeOps}</strong>
        </div>
        <div class="occ-card">
          <div class="muted" style="font-size:11px;">Pasif Hesap</div>
          <strong class="tabular" style="font-size:20px; color:${inactiveCount > 0 ? "var(--danger)" : "var(--text-muted)"};">${inactiveCount}</strong>
        </div>
      `;
    }

    const rows = s.staff
      .filter((st) => ApexStore.trLower(`${st.displayName} ${st.username} ${st.phone}`).includes(q))
      .filter((st) => {
        if (filter === "inactive") return !st.active;
        if (filter === "admin" || filter === "reception" || filter === "bar") return st.role === filter;
        return true;
      });

    const tbody = document.getElementById("crm-staff-tbody");
    if (!tbody) return;

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="muted" style="text-align:center; padding:22px;">Eşleşen personel bulunamadı.</td></tr>';
      return;
    }

    tbody.innerHTML = rows
      .map((st) => {
        const isSelf = me && me.id === st.id;
        const statusHtml = st.active
          ? '<span class="badge badge-success">Aktif</span>'
          : '<span class="badge badge-danger">Pasif (Giriş Kapalı)</span>';
        const delLabel = pendingDeleteStaffId === st.id ? "Silmeyi Onayla?" : "Sil";

        return `
          <tr>
            <td>
              <strong>${esc(st.displayName)}</strong> ${isSelf ? '<span class="badge badge-accent" style="margin-left:4px;">Siz</span>' : ""}
              <div class="muted" style="font-size:11.5px;">${esc(st.phone || "Telefon kayıtlı değil")} • Kayıt: ${esc(st.createdAt)}</div>
            </td>
            <td><code style="background:var(--accent-soft); color:var(--accent-bright); padding:2px 7px; border-radius:6px; font-size:12px;">${esc(st.username)}</code></td>
            <td>${roleBadge(st.role)}</td>
            <td>
              <div>${statusHtml}</div>
              <div class="muted" style="font-size:11px; margin-top:3px;">Son giriş: ${esc(st.lastLogin)}</div>
            </td>
            <td style="text-align:right; white-space:nowrap;">
              <button class="btn btn-sm btn-primary" onclick="openEditStaffModal('${esc(st.id)}')">Düzenle / Şifre</button>
              <button class="btn btn-sm" onclick="toggleStaffStatus('${esc(st.id)}')" ${isSelf ? "disabled" : ""}>${st.active ? "Pasife Al" : "Aktifleştir"}</button>
              <button class="btn btn-sm btn-danger" onclick="requestDeleteStaff('${esc(st.id)}')" ${isSelf ? "disabled" : ""}>${delLabel}</button>
            </td>
          </tr>
        `;
      })
      .join("");
  };

  window.openNewStaffModal = function () {
    if (!isAdminRole()) return;
    openModal(`
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
        <h3>Yeni Personel / Yetkili Ekle</h3>
        <button class="btn btn-sm" onclick="closeModal()">Kapat</button>
      </div>
      <form class="form-grid" onsubmit="submitNewStaff(event)">
        <div class="field">
          <label>Ad Soyad</label>
          <input id="ns-name" class="input" required placeholder="Örn: Ayşe Demir" />
        </div>
        <div class="field">
          <label>Telefon (Opsiyonel)</label>
          <input id="ns-phone" class="input" placeholder="05XX XXX XX XX" />
        </div>
        <div class="field">
          <label>Kullanıcı Adı</label>
          <input id="ns-username" class="input" required placeholder="Örn: ayse.resepsiyon" autocomplete="off" />
        </div>
        <div class="field">
          <label>Giriş Şifresi (En az 4 karakter)</label>
          <div style="display:flex; gap:6px;">
            <input id="ns-password" type="password" class="input" required minlength="4" placeholder="••••••••" autocomplete="new-password" />
            <button type="button" class="btn btn-sm" onclick="toggleInputVisibility('ns-password', this)" title="Şifreyi Göster / Gizle">👁️</button>
          </div>
        </div>
        <div class="field full">
          <label>Yetki Rolü</label>
          <select id="ns-role" class="select">
            <option value="reception">🖥️ Resepsiyon (Turnike, Üye, Randevu &amp; POS)</option>
            <option value="bar">🥤 Vitamin Bar / Kafe (Sadece Bar POS)</option>
            <option value="admin">👑 Yönetici (Tam Yetki — Personel &amp; Silme Dahil)</option>
          </select>
        </div>
        <div class="field full" style="margin-top:6px;">
          <button type="submit" class="btn btn-primary" style="width:100%;">Personel Hesabını Oluştur</button>
        </div>
      </form>
    `);
  };

  window.submitNewStaff = function (e) {
    e.preventDefault();
    if (!isAdminRole()) return;
    const res = ApexStore.addStaff({
      displayName: document.getElementById("ns-name").value,
      phone: document.getElementById("ns-phone").value,
      username: document.getElementById("ns-username").value,
      password: document.getElementById("ns-password").value,
      role: document.getElementById("ns-role").value
    });
    if (!res.ok) {
      showToast(res.message, true);
      return;
    }
    closeModal();
    showToast(`${res.staff.displayName} (${res.staff.username}) personel olarak eklendi!`);
    renderStaffView();
  };

  window.openEditStaffModal = function (staffId) {
    if (!isAdminRole()) return;
    const st = ApexStore.getStaffById(staffId);
    if (!st) return;
    const me = getStaffSession();
    const isSelf = me && me.id === st.id;

    openModal(`
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
        <div>
          <h3>Personeli Düzenle ${isSelf ? "(Kendi Hesabınız)" : ""}</h3>
          <div class="muted" style="font-size:12px;">Son giriş: ${esc(st.lastLogin)}</div>
        </div>
        <button class="btn btn-sm" onclick="closeModal()">Kapat</button>
      </div>
      <form class="form-grid" onsubmit="submitEditStaff(event, '${esc(st.id)}')">
        <div class="field">
          <label>Ad Soyad</label>
          <input id="es-name" class="input" required value="${esc(st.displayName)}" />
        </div>
        <div class="field">
          <label>Telefon</label>
          <input id="es-phone" class="input" value="${esc(st.phone)}" placeholder="05XX XXX XX XX" />
        </div>
        <div class="field">
          <label>Kullanıcı Adı</label>
          <input id="es-username" class="input" required value="${esc(st.username)}" />
        </div>
        <div class="field">
          <label>Yetki Rolü</label>
          <select id="es-role" class="select" ${isSelf ? "disabled" : ""}>
            <option value="admin" ${st.role === "admin" ? "selected" : ""}>👑 Yönetici (Tam Yetki)</option>
            <option value="reception" ${st.role === "reception" ? "selected" : ""}>🖥️ Resepsiyon (Operasyonel)</option>
            <option value="bar" ${st.role === "bar" ? "selected" : ""}>🥤 Vitamin Bar / Kafe</option>
          </select>
        </div>
        <div class="field full">
          <label>Yeni Şifre (Değiştirmek istemiyorsanız boş bırakın)</label>
          <div style="display:flex; gap:6px;">
            <input id="es-password" type="password" class="input" minlength="4" placeholder="Yeni şifre belirle..." autocomplete="new-password" />
            <button type="button" class="btn btn-sm" onclick="toggleInputVisibility('es-password', this)" title="Şifreyi Göster / Gizle">👁️</button>
          </div>
        </div>
        <div class="field full" style="margin-top:6px;">
          <button type="submit" class="btn btn-primary" style="width:100%;">Değişiklikleri Kaydet</button>
        </div>
      </form>
    `);
  };

  window.toggleInputVisibility = function (inputId, btn) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const isPw = inp.type === "password";
    inp.type = isPw ? "text" : "password";
    if (btn) btn.textContent = isPw ? "🙈" : "👁️";
  };

  window.submitEditStaff = function (e, staffId) {
    e.preventDefault();
    if (!isAdminRole()) return;
    const me = getStaffSession();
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
    if (!res.ok) {
      showToast(res.message, true);
      return;
    }
    if (me && me.id === staffId) {
      setStaffSession({
        id: res.staff.id,
        username: res.staff.username,
        displayName: res.staff.displayName,
        role: res.staff.role
      });
      document.getElementById("staff-name-label").textContent = res.staff.displayName;
    }
    closeModal();
    showToast(
      newPw
        ? `${res.staff.displayName} bilgileri ve YENİ ŞİFRESİ kaydedildi!`
        : `${res.staff.displayName} bilgileri güncellendi.`
    );
    renderStaffView();
  };

  window.toggleStaffStatus = function (staffId) {
    if (!isAdminRole()) return;
    const me = getStaffSession();
    const res = ApexStore.toggleStaffActive(staffId, me && me.id);
    if (!res.ok) {
      showToast(res.message, true);
      return;
    }
    pendingDeleteStaffId = null;
    showToast(
      res.staff.active
        ? `${res.staff.displayName} tekrar aktifleştirildi.`
        : `${res.staff.displayName} pasife alındı (artık giriş yapamaz).`
    );
    renderStaffView();
  };

  window.requestDeleteStaff = function (staffId) {
    if (!isAdminRole()) return;
    if (pendingDeleteStaffId !== staffId) {
      pendingDeleteStaffId = staffId;
      renderStaffView();
      return;
    }
    const me = getStaffSession();
    const res = ApexStore.deleteStaff(staffId, me && me.id);
    pendingDeleteStaffId = null;
    if (!res.ok) {
      showToast(res.message, true);
      renderStaffView();
      return;
    }
    showToast(`${res.staff.displayName} personel listesinden silindi.`);
    renderStaffView();
  };

  /* =========================================================
     YETKİLİ PANELİ PWA (AYRI UYGULAMA YÜKLEME)
     ========================================================= */
  let adminDeferredPrompt = null;
  let adminSwReady = false;

  function isAdminStandalone() {
    return (
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true
    );
  }

  function isIosDevice() {
    const ua = navigator.userAgent || "";
    return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function isAndroidDevice() {
    return /Android/i.test(navigator.userAgent || "");
  }

  function updateAdminPwaUI() {
    const btn = document.getElementById("admin-pwa-install-btn");
    if (!btn) return;
    btn.classList.toggle("hidden", isAdminStandalone());
    btn.textContent = adminDeferredPrompt ? "📲 CRM'yi Şimdi Yükle" : "📲 Paneli Yükle";
  }

  function openAdminPwaGuideModal() {
    const ios = isIosDevice();
    const android = isAndroidDevice();
    const isHttp = location.protocol === "http:" || location.protocol === "https:";
    const isSecure = window.isSecureContext;

    const guideSteps = ios
      ? `
        <div class="eyebrow" style="margin-top:4px;">iPhone / iPad (Safari) Yetkili Paneli Kurulumu</div>
        <div class="pwa-steps-list">
          <div class="pwa-step-box"><span class="flow-num">1</span><span>Safari alt çubuğundaki <strong>Paylaş (↑)</strong> butonuna dokunun.</span></div>
          <div class="pwa-step-box"><span class="flow-num">2</span><span><strong>"Ana Ekrana Ekle"</strong> seçeneğine dokunun (ad: <strong>The Apex CRM</strong>).</span></div>
          <div class="pwa-step-box"><span class="flow-num">3</span><span>Sağ üstten <strong>"Ekle"</strong> butonuna basın — ana ekrandan doğrudan Yetkili Giriş ekranı açılır.</span></div>
        </div>
      `
      : android
      ? `
        <div class="eyebrow" style="margin-top:4px;">Android (Chrome / Tablet) Yetkili Paneli Kurulumu</div>
        <div class="pwa-steps-list">
          <div class="pwa-step-box"><span class="flow-num">1</span><span>Tarayıcının sağ üstündeki <strong>⋮ (Üç Nokta)</strong> menüsüne dokunun.</span></div>
          <div class="pwa-step-box"><span class="flow-num">2</span><span><strong>"Uygulamayı yükle"</strong> veya <strong>"Ana ekrana ekle"</strong> seçeneğine dokunun.</span></div>
          <div class="pwa-step-box"><span class="flow-num">3</span><span><strong>The Apex CRM</strong> müşteri uygulamasından ayrı bir ikon olarak cihazınıza eklenir.</span></div>
        </div>
      `
      : `
        <div class="eyebrow" style="margin-top:4px;">Resepsiyon Bilgisayarı, Tablet &amp; Telefon Kurulumu</div>
        <div class="pwa-steps-list">
          <div class="pwa-step-box"><span class="flow-num">1</span><span><strong>Bilgisayar (Chrome / Edge):</strong> Adres çubuğunun sağındaki <strong>Uygulamayı Yükle (⊕)</strong> ikonuna tıklayın — masaüstüne ayrı <strong>The Apex CRM</strong> kısayolu eklenir.</span></div>
          <div class="pwa-step-box"><span class="flow-num">2</span><span><strong>Android:</strong> <strong>⋮ Menü → Uygulamayı yükle</strong> ile resepsiyon tabletine/telefonuna ekleyin.</span></div>
          <div class="pwa-step-box"><span class="flow-num">3</span><span><strong>iPhone / iPad (Safari):</strong> <strong>Paylaş (↑) → Ana Ekrana Ekle → Ekle</strong> adımlarını izleyin.</span></div>
        </div>
      `;

    openModal(`
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; gap:10px;">
        <div style="display:flex; align-items:center; gap:10px;">
          <img src="assets/icons/icon-192.png?v=2" alt="The Apex CRM" class="pwa-banner-icon" />
          <div>
            <div class="eyebrow" style="margin-bottom:2px;">Ayrı Yetkili PWA Uygulaması</div>
            <h3>The Apex CRM'yi Yükle</h3>
          </div>
        </div>
        <button class="btn btn-sm" onclick="closeModal()">Kapat</button>
      </div>
      <p class="muted" style="font-size:13px; margin:0 0 12px;">
        Müşteri uygulamasından tamamen bağımsız olarak yalnızca <strong>Yetkili &amp; Resepsiyon Panelini</strong> resepsiyon bilgisayarına, tablete veya telefonunuza uygulama olarak yükleyebilirsiniz.
      </p>
      ${guideSteps}
      <div class="pwa-status-pills">
        <span class="badge ${adminSwReady ? "badge-success" : "badge-warning"}">${adminSwReady ? "✓ Yetkili PWA Hazır" : "ℹ HTTPS / Localhost gerekir"}</span>
        <span class="badge ${isHttp && isSecure ? "badge-teal" : "badge-warning"}">${isHttp && isSecure ? "✓ Güvenli Bağlantı (HTTPS)" : "ℹ Canlıda HTTPS ile otomatik açılır"}</span>
      </div>
    `);
  }

  window.handleAdminPwaInstallClick = async function () {
    if (isAdminStandalone()) {
      showToast("The Apex CRM uygulaması bu cihazda zaten yüklü!");
      return;
    }
    if (adminDeferredPrompt) {
      try {
        adminDeferredPrompt.prompt();
        const choice = await adminDeferredPrompt.userChoice;
        if (choice && choice.outcome === "accepted") {
          showToast("The Apex CRM cihazınıza yükleniyor...");
        } else {
          showToast("Yükleme iptal edildi.");
        }
      } catch (err) {
        openAdminPwaGuideModal();
      } finally {
        adminDeferredPrompt = null;
        updateAdminPwaUI();
      }
      return;
    }
    openAdminPwaGuideModal();
  };

  function initAdminPwa() {
    window.addEventListener("beforeinstallprompt", function (e) {
      e.preventDefault();
      adminDeferredPrompt = e;
      updateAdminPwaUI();
    });

    window.addEventListener("appinstalled", function () {
      adminDeferredPrompt = null;
      updateAdminPwaUI();
      showToast("The Apex CRM cihazınıza başarıyla yüklendi!");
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
          adminSwReady = true;
        })
        .catch(function () {
          adminSwReady = false;
        });
    }

    updateAdminPwaUI();
  }

  /* =========================================================
     BAŞLATMA & CANLI SEKMELER ARASI SENKRON
     ========================================================= */
  ApexStore.onSync(function () {
    dismissedGateEventId = null;
    renderAuthGate();
  });

  document.addEventListener("DOMContentLoaded", function () {
    ApexUI.initTheme();
    initAdminPwa();
    renderAuthGate();
  });
})();
