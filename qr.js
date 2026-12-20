(function (global) {
  let toastTimer = null;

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
    if (!el) return;
    el.textContent = msg;
    el.className = "toast " + (isError ? "toast-error" : "toast-ok");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 3800);
  }

  function openModal(html) {
    const body = document.getElementById("modal-body");
    const backdrop = document.getElementById("modal-backdrop");
    if (!body || !backdrop) return;
    body.innerHTML = html;
    backdrop.classList.remove("hidden");
  }

  function closeModal(e) {
    const backdrop = document.getElementById("modal-backdrop");
    if (!backdrop) return;
    if (!e || e.target.id === "modal-backdrop") {
      const body = document.getElementById("modal-body");
      if (body) {
        body.querySelectorAll("video").forEach((v) => {
          try { v.pause(); } catch (err) {}
        });
        body.classList.remove("modal-video-portrait", "modal-video-landscape");
        body.innerHTML = "";
      }
      backdrop.classList.add("hidden");
    }
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const btn = document.getElementById("theme-toggle-btn");
    if (btn) btn.textContent = theme === "light" ? "🌙" : "☀️";
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", theme === "light" ? "#f4f7fb" : "#06090f");
    try {
      localStorage.setItem("apex_gym1_theme", theme);
    } catch (e) {}
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute("data-theme") || "dark";
    applyTheme(cur === "light" ? "dark" : "light");
  }

  function initTheme() {
    let savedTheme = "dark";
    try {
      savedTheme = localStorage.getItem("apex_gym1_theme") || "dark";
    } catch (e) {}
    applyTheme(savedTheme);
  }

  function toggleInputVisibility(inputId, btn) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const isPw = inp.type === "password";
    inp.type = isPw ? "text" : "password";
    if (btn) btn.textContent = isPw ? "🙈" : "👁️";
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

  function formatDaysLabel(track) {
    if (!track || !track.active) return "Kayıt yok";
    if (track.frozen) return "Donduruldu";
    const days = ApexStore.daysRemaining(track.endDate);
    if (days < 0) return `Süresi doldu (${Math.abs(days)} gün önce)`;
    if (days === 0) return "Bugün son gün";
    return `${days} gün kaldı`;
  }

  function trackSummaryBadge(track, sessionLabel, sessionsCount) {
    if (!track || !track.active) {
      return '<span class="muted" style="font-size:12px;">Kayıt yok</span>';
    }
    const days = ApexStore.daysRemaining(track.endDate);
    const endDateTR = ApexStore.formatDateTR(track.endDate);
    let badge = `<span class="badge badge-success">${days} gün</span>`;
    if (track.frozen) badge = '<span class="badge badge-teal">Donduruldu</span>';
    else if (days < 0) badge = '<span class="badge badge-danger">Süresi Doldu</span>';
    else if (days === 0) badge = '<span class="badge badge-warning">Son Gün</span>';
    else if (days <= 7) badge = `<span class="badge badge-warning">${days} gün kaldı</span>`;

    return `
      <div>${badge} <span class="muted tabular" style="font-size:11px; margin-left:4px;">Bitiş: ${esc(endDateTR)}</span></div>
      <div class="muted" style="font-size:11px; margin-top:3px;">${esc(track.plan)} • <strong>${sessionsCount}</strong> ${sessionLabel}</div>
    `;
  }

  /* =========================================================
     ISO/IEC 18004 REAL QR CODE GENERATOR (VERSION 1-3, EC-L)
     ========================================================= */
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGalois() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGenerator(ecCount) {
    let poly = [1];
    for (let i = 0; i < ecCount; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsCompute(dataBytes, ecCount) {
    const gen = rsGenerator(ecCount);
    const buf = new Uint8Array(dataBytes.length + ecCount);
    buf.set(dataBytes);
    for (let i = 0; i < dataBytes.length; i++) {
      const coef = buf[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          buf[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return Array.from(buf.slice(dataBytes.length));
  }

  function formatBitsL(mask) {
    const data = (0b01 << 3) | mask;
    let rem = data << 10;
    for (let i = 14; i >= 10; i--) {
      if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function qrMaskBit(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function buildQrMatrix(text) {
    const rawStr = String(text || "");
    const bytes = typeof TextEncoder !== "undefined"
      ? Array.from(new TextEncoder().encode(rawStr))
      : Array.from(rawStr).map((ch) => ch.charCodeAt(0) & 0xff);

    const SPECS = [
      { version: 1, size: 21, maxBytes: 17, dataCW: 19, ecCW: 7, align: null },
      { version: 2, size: 25, maxBytes: 32, dataCW: 34, ecCW: 10, align: 18 },
      { version: 3, size: 29, maxBytes: 53, dataCW: 55, ecCW: 15, align: 22 }
    ];
    const spec = SPECS.find((s) => bytes.length <= s.maxBytes) || SPECS[SPECS.length - 1];
    const payload = bytes.slice(0, spec.maxBytes);

    const bits = [];
    function pushBits(val, len) {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    }
    pushBits(0b0100, 4);
    pushBits(payload.length, 8);
    payload.forEach((b) => pushBits(b, 8));

    const maxDataBits = spec.dataCW * 8;
    const termLen = Math.min(4, maxDataBits - bits.length);
    pushBits(0, termLen);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataBytes = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      dataBytes.push(b);
    }
    let padToggle = 0;
    while (dataBytes.length < spec.dataCW) {
      dataBytes.push(padToggle % 2 === 0 ? 0xec : 0x11);
      padToggle++;
    }

    const ecBytes = rsCompute(dataBytes, spec.ecCW);
    const allBytes = dataBytes.concat(ecBytes);
    const allBits = [];
    allBytes.forEach((b) => {
      for (let i = 7; i >= 0; i--) allBits.push((b >>> i) & 1);
    });

    const size = spec.size;
    const base = Array.from({ length: size }, () => new Array(size).fill(0));
    const isFunc = Array.from({ length: size }, () => new Array(size).fill(false));

    function setFunc(r, c, val) {
      if (r < 0 || r >= size || c < 0 || c >= size) return;
      base[r][c] = val ? 1 : 0;
      isFunc[r][c] = true;
    }

    function placeFinder(top, left) {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = top + dr;
          const c = left + dc;
          if (r < 0 || r >= size || c < 0 || c >= size) continue;
          const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const dark =
            inBox &&
            (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setFunc(r, c, dark);
        }
      }
    }
    placeFinder(0, 0);
    placeFinder(0, size - 7);
    placeFinder(size - 7, 0);

    for (let i = 8; i < size - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    if (spec.align !== null) {
      const center = spec.align;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFunc(center + dr, center + dc, dark);
        }
      }
    }

    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        isFunc[8][i] = true;
        isFunc[i][8] = true;
      }
    }
    for (let i = 0; i < 8; i++) {
      isFunc[8][size - 1 - i] = true;
      isFunc[size - 1 - i][8] = true;
    }
    setFunc(size - 8, 8, true);

    let bitIdx = 0;
    let upward = true;
    for (let col = size - 1; col >= 0; col -= 2) {
      if (col === 6) col--;
      for (let i = 0; i < size; i++) {
        const row = upward ? size - 1 - i : i;
        for (let dx = 0; dx < 2; dx++) {
          const c = col - dx;
          if (!isFunc[row][c]) {
            base[row][c] = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
          }
        }
      }
      upward = !upward;
    }

    function applyFormat(mat, mask) {
      const f = formatBitsL(mask);
      const c1 = [
        [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
        [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
      ];
      for (let i = 0; i < 15; i++) mat[c1[i][0]][c1[i][1]] = (f >>> (14 - i)) & 1;
      for (let i = 0; i < 7; i++) mat[size - 1 - i][8] = (f >>> (14 - i)) & 1;
      for (let i = 0; i < 8; i++) mat[8][size - 8 + i] = (f >>> (7 - i)) & 1;
      mat[size - 8][8] = 1;
    }

    function scoreMatrix(mat) {
      let penalty = 0;
      for (let r = 0; r < size; r++) {
        let run = 1;
        for (let c = 1; c < size; c++) {
          if (mat[r][c] === mat[r][c - 1]) run++;
          else { if (run >= 5) penalty += 3 + (run - 5); run = 1; }
        }
        if (run >= 5) penalty += 3 + (run - 5);
      }
      for (let c = 0; c < size; c++) {
        let run = 1;
        for (let r = 1; r < size; r++) {
          if (mat[r][c] === mat[r - 1][c]) run++;
          else { if (run >= 5) penalty += 3 + (run - 5); run = 1; }
        }
        if (run >= 5) penalty += 3 + (run - 5);
      }
      for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
          const v = mat[r][c];
          if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) penalty += 3;
        }
      }
      let dark = 0;
      for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) dark += mat[r][c];
      const pct = (dark * 100) / (size * size);
      penalty += Math.floor(Math.abs(pct - 50) / 5) * 10;
      return penalty;
    }

    let bestMat = null;
    let bestScore = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      const mat = base.map((row, r) =>
        row.map((val, c) => (isFunc[r][c] ? val : val ^ (qrMaskBit(mask, r, c) ? 1 : 0)))
      );
      applyFormat(mat, mask);
      const sc = scoreMatrix(mat);
      if (sc < bestScore) { bestScore = sc; bestMat = mat; }
    }
    return bestMat;
  }

  function generateQrSvg(text, pxSize) {
    const mat = buildQrMatrix(text);
    const n = mat.length;
    const quiet = 3;
    const total = n + quiet * 2;
    const sizeAttr = pxSize || 148;
    let rects = `<rect width="${total}" height="${total}" fill="#ffffff"/>`;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (mat[r][c]) {
          rects += `<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" fill="#06090f"/>`;
        }
      }
    }
    return `<svg width="${sizeAttr}" height="${sizeAttr}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="QR Kod: ${esc(text)}">${rects}</svg>`;
  }

  /* =========================================================
     GİRİŞ / ÇIKIŞ TURNİKE KARŞILAMA KARTI
     ========================================================= */
  function renderGateWelcomeHTML(evt, options) {
    if (!evt) return "";
    const isCrm = Boolean(options && options.isCrm);
    const isCheckout = evt.eventType === "checkout";
    const statusCls = !evt.ok ? "denied" : isCheckout ? "checkout" : "approved";

    const statusBadgeHtml = !evt.ok
      ? '<span class="badge badge-danger">✕ Giriş Reddedildi</span>'
      : isCheckout
      ? '<span class="badge badge-teal">↗ Çıkış Yapıldı</span>'
      : '<span class="badge badge-success">✓ Giriş Onaylandı</span>';

    const titleText = !evt.ok
      ? `Giriş Onaylanmadı — ${esc(evt.memberName)}`
      : isCheckout
      ? `İyi Günler, ${esc(evt.memberName)}!`
      : `Hoş Geldiniz, ${esc(evt.memberName)}!`;

    const subText = !evt.ok
      ? `${esc(evt.message)} • ${esc(evt.memberCode)} • ${esc(evt.time)}`
      : isCheckout
      ? `${esc(evt.area)} çıkışınız kaydedildi • Kalış: ${esc(ApexStore.formatDurationTR(evt.durationMin))} • ${esc(evt.time)}`
      : `${esc(evt.area)} girişiniz onaylandı • ${esc(evt.memberCode)} • ${esc(evt.dateTR || "")} ${esc(evt.time)}`;

    let metric1Label = "Kalan Süre";
    let metric1Val = "Kayıt Yok";
    let metric1Color = "var(--danger)";
    let metric1Sub = `${esc(evt.area)} paketi yok`;

    if (isCheckout) {
      metric1Label = "Salonda Kalış Süresi";
      metric1Val = ApexStore.formatDurationTR(evt.durationMin);
      metric1Color = "var(--accent-bright)";
      metric1Sub =
        evt.track && evt.track.active && evt.track.daysLeft >= 0
          ? `Kalan: ${evt.track.daysLeft} gün • ${esc(evt.track.plan)}`
          : esc(evt.area);
    } else if (evt.track && evt.track.active) {
      if (evt.track.frozen) {
        metric1Val = "Donduruldu";
        metric1Color = "var(--teal)";
        metric1Sub = `${esc(evt.track.plan)} • Üyelik dondurulmuş`;
      } else if (evt.track.daysLeft < 0) {
        metric1Val = "Süresi Doldu";
        metric1Color = "var(--danger)";
        metric1Sub = `${Math.abs(evt.track.daysLeft)} gün önce doldu • ${esc(evt.track.plan)}`;
      } else if (evt.track.daysLeft === 0) {
        metric1Val = "Bugün Son Gün";
        metric1Color = "var(--warning)";
        metric1Sub = `${esc(evt.track.plan)} • ${evt.track.sessionsLeft} ${evt.track.sessionLabel}`;
      } else {
        metric1Val = `${evt.track.daysLeft} gün kaldı`;
        metric1Color = evt.track.daysLeft <= 7 ? "var(--warning)" : "var(--success)";
        metric1Sub = `${esc(evt.track.plan)} • ${evt.track.sessionsLeft} ${evt.track.sessionLabel}`;
      }
    } else if (evt.otherTrack && evt.otherTrack.active) {
      metric1Sub = `Aktif diğer paket: ${esc(evt.otherTrack.areaName)} (${evt.otherTrack.daysLeft >= 0 ? evt.otherTrack.daysLeft + "g" : "Doldu"})`;
    }

    const endDateVal = evt.track && evt.track.active ? evt.track.endDateTR : "—";
    const endDateSub =
      evt.track && evt.track.active ? `${evt.area} kayıt bitiş tarihi` : "Bu alan için kayıt yok";

    const debtColor = evt.tabBalance > 0 ? "var(--warning)" : "var(--success)";
    const debtSub =
      evt.tabBalance > 0 ? `Açık bar borcu (Limit: ${formatTL(evt.creditLimit)})` : "Açık borç bulunmuyor";

    const alerts = [];
    if (evt.tabBalance > 0) {
      alerts.push(`
        <div class="gate-alert warn">
          <span>⚠️ ${isCheckout ? "Çıkış öncesi açık bar borcunuz:" : "İçerideki açık bar borcu:"} <strong>${formatTL(evt.tabBalance)}</strong></span>
          ${
            isCrm
              ? `<button type="button" class="btn btn-sm btn-primary" onclick="quickGateSettleTab('${esc(evt.memberId)}')">Borcu Tahsil Et</button>`
              : `<span style="font-size:11.5px;">Resepsiyon veya Vitamin Bar'dan kapatabilirsiniz.</span>`
          }
        </div>
      `);
    }
    if (!isCheckout && evt.expiringSoon) {
      alerts.push(`
        <div class="gate-alert info">
          <span>ℹ️ ${esc(evt.area)} üyeliğinizin bitmesine <strong>${evt.track.daysLeft} gün</strong> kaldı (Bitiş: ${esc(evt.track.endDateTR)}).</span>
          ${isCrm ? `<button type="button" class="btn btn-sm" onclick="openMemberModal('${esc(evt.memberId)}')">Üyeliği Uzat</button>` : ""}
        </div>
      `);
    }

    const actionsHtml = isCrm
      ? `
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" onclick="openMemberModal('${esc(evt.memberId)}')">Üye Kartı</button>
          <button type="button" class="btn btn-sm" onclick="dismissCrmGateWelcome()">Kapat</button>
        </div>
      `
      : `<span class="badge badge-accent">${esc(evt.source || "Mobil QR")}</span>`;

    return `
      <div class="gate-welcome ${statusCls}">
        <div class="gate-welcome-header">
          <div>
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              ${statusBadgeHtml}
              <span class="badge ${evt.area === "Spa & Havuz" ? "badge-teal" : "badge-accent"}">${esc(evt.area)}</span>
              ${isCrm ? `<span class="muted" style="font-size:11.5px;">Kaynak: ${esc(evt.source || "Turnike / QR")}</span>` : ""}
            </div>
            <div class="gate-welcome-title">${titleText}</div>
            <div class="muted" style="font-size:12.5px; margin-top:2px;">${subText}</div>
          </div>
          ${actionsHtml}
        </div>

        <div class="gate-welcome-grid">
          <div class="gate-metric">
            <div class="gate-metric-label">${esc(metric1Label)}</div>
            <div class="gate-metric-val" style="color:${metric1Color};">${esc(metric1Val)}</div>
            <div class="gate-metric-sub">${metric1Sub}</div>
          </div>
          <div class="gate-metric">
            <div class="gate-metric-label">Kayıt Bitiş Tarihi</div>
            <div class="gate-metric-val">${esc(endDateVal)}</div>
            <div class="gate-metric-sub">${esc(endDateSub)}</div>
          </div>
          <div class="gate-metric">
            <div class="gate-metric-label">İçerideki Bakiye (Cüzdan)</div>
            <div class="gate-metric-val" style="color:var(--teal);">${formatTL(evt.walletBalance)}</div>
            <div class="gate-metric-sub">Ön ödemeli cüzdan</div>
          </div>
          <div class="gate-metric">
            <div class="gate-metric-label">Borç Bilgisi (Açık Hesap)</div>
            <div class="gate-metric-val" style="color:${debtColor};">${formatTL(evt.tabBalance)}</div>
            <div class="gate-metric-sub">${esc(debtSub)}</div>
          </div>
        </div>

        ${alerts.join("")}
      </div>
    `;
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeModal();
  });

  global.toggleTheme = toggleTheme;
  global.closeModal = closeModal;
  global.toggleInputVisibility = toggleInputVisibility;

  global.ApexUI = {
    esc,
    formatTL,
    showToast,
    openModal,
    closeModal,
    applyTheme,
    toggleTheme,
    initTheme,
    toggleInputVisibility,
    methodLabel,
    statusBadge,
    formatDaysLabel,
    trackSummaryBadge,
    generateQrSvg,
    renderGateWelcomeHTML
  };
})(window);
