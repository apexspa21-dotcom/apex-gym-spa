(function (global) {
  const STORAGE_KEY = "apex_gym1_store_v1";

  function toLocalISO(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function addDaysISO(days) {
    const d = new Date();
    d.setDate(d.getDate() + Number(days || 0));
    return toLocalISO(d);
  }

  function todayISO() {
    return toLocalISO(new Date());
  }

  function yesterdayISO() {
    return addDaysISO(-1);
  }

  function nowTimeStr() {
    return new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  }

  function nowStampStr() {
    const d = new Date();
    return d.toLocaleDateString("tr-TR") + " " + nowTimeStr();
  }

  function parseISODateUTC(iso) {
    if (!iso || typeof iso !== "string") return NaN;
    const parts = iso.split("-").map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return NaN;
    return Date.UTC(parts[0], parts[1] - 1, parts[2]);
  }

  function daysRemaining(endDateISO) {
    const targetMs = parseISODateUTC(endDateISO);
    if (isNaN(targetMs)) return -999;
    const todayMs = parseISODateUTC(todayISO());
    return Math.round((targetMs - todayMs) / (1000 * 60 * 60 * 24));
  }

  function formatDateTR(iso) {
    if (!iso || typeof iso !== "string") return "—";
    const parts = iso.split("-");
    if (parts.length !== 3) return iso;
    return `${parts[2]}.${parts[1]}.${parts[0]}`;
  }

  function formatDurationTR(mins) {
    const m = Math.max(1, Math.round(Number(mins) || 0));
    const h = Math.floor(m / 60);
    const rem = m % 60;
    if (h > 0 && rem > 0) return `${h} sa ${rem} dk`;
    if (h > 0) return `${h} sa`;
    return `${rem} dk`;
  }

  function formatLastCheckIn(member) {
    if (member && member.lastCheckInDate && member.lastCheckInTime) {
      const today = todayISO();
      const yesterday = yesterdayISO();
      const dayLabel =
        member.lastCheckInDate === today
          ? "Bugün"
          : member.lastCheckInDate === yesterday
          ? "Dün"
          : formatDateTR(member.lastCheckInDate);
      const areaPart = member.lastCheckInArea ? ` (${member.lastCheckInArea})` : "";
      return `${dayLabel} ${member.lastCheckInTime}${areaPart}`;
    }
    return (member && member.lastCheckIn) || "Henüz giriş yok";
  }

  function trLower(str) {
    return String(str || "").toLocaleLowerCase("tr-TR").trim();
  }

  function normalizeUsername(raw) {
    return String(raw || "")
      .trim()
      .toLocaleLowerCase("tr-TR")
      .replace(/ğ/g, "g")
      .replace(/ü/g, "u")
      .replace(/ş/g, "s")
      .replace(/ı/g, "i")
      .replace(/ö/g, "o")
      .replace(/ç/g, "c")
      .replace(/[^a-z0-9._-]/g, "");
  }

  function digitsOnly(str) {
    return String(str || "").replace(/\D/g, "");
  }

  function phoneKey(phone) {
    const d = digitsOnly(phone);
    return d.length > 10 ? d.slice(-10) : d;
  }

  function defaultPinForPhone(phone) {
    const d = digitsOnly(phone);
    return d.length >= 4 ? d.slice(-4) : "1234";
  }

  function roundMoney(val) {
    return Math.round(Number(val || 0) * 100) / 100;
  }

  function uid(prefix) {
    return prefix + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function createDefaultStaff() {
    const todayTR = formatDateTR(todayISO());
    return [
      {
        id: "st_admin",
        username: "admin",
        password: "Ce284600",
        displayName: "Salon Yöneticisi",
        phone: "0532 000 00 01",
        role: "admin",
        active: true,
        lastLogin: "Henüz giriş yok",
        createdAt: todayTR
      },
      {
        id: "st_recep",
        username: "resepsiyon",
        password: "1234",
        displayName: "Resepsiyon Görevlisi",
        phone: "0532 000 00 02",
        role: "reception",
        active: true,
        lastLogin: "Henüz giriş yok",
        createdAt: todayTR
      },
      {
        id: "st_bar",
        username: "bar",
        password: "1234",
        displayName: "Vitamin Bar Görevlisi",
        phone: "0532 000 00 03",
        role: "bar",
        active: true,
        lastLogin: "Henüz giriş yok",
        createdAt: todayTR
      }
    ];
  }

  function createSeedState() {
    const today = todayISO();
    const yesterday = yesterdayISO();
    const nowMs = Date.now();

    return {
      members: [
        {
          id: "m1",
          code: "APX-1001",
          name: "Ahmet Karahan",
          phone: "0532 412 18 90",
          pin: "1890",
          gym: {
            active: true,
            plan: "Apex Fit + PT",
            endDate: addDaysISO(42),
            ptSessions: 3,
            frozen: false,
            frozenAt: null
          },
          spa: {
            active: true,
            plan: "Spa + Masaj VIP",
            endDate: addDaysISO(28),
            massageSessions: 2,
            frozen: false,
            frozenAt: null
          },
          walletBalance: 1250,
          tabBalance: 0,
          creditLimit: 2000,
          insideArea: "Spor Salonu",
          checkedInAt: nowMs - 42 * 60 * 1000,
          lastCheckIn: "Bugün 09:40 (Spor Salonu)",
          lastCheckInDate: today,
          lastCheckInTime: "09:40",
          lastCheckInArea: "Spor Salonu"
        },
        {
          id: "m2",
          code: "APX-1002",
          name: "Elif Yılmaz",
          phone: "0544 680 33 12",
          pin: "3312",
          gym: {
            active: false,
            plan: "Yok",
            endDate: null,
            ptSessions: 0,
            frozen: false,
            frozenAt: null
          },
          spa: {
            active: true,
            plan: "Havuz & Termal + Masaj",
            endDate: addDaysISO(5),
            massageSessions: 2,
            frozen: false,
            frozenAt: null
          },
          walletBalance: 180,
          tabBalance: 265,
          creditLimit: 1500,
          insideArea: "Spa & Havuz",
          checkedInAt: nowMs - 28 * 60 * 1000,
          lastCheckIn: "Bugün 14:15 (Spa & Havuz)",
          lastCheckInDate: today,
          lastCheckInTime: "14:15",
          lastCheckInArea: "Spa & Havuz"
        },
        {
          id: "m3",
          code: "APX-1003",
          name: "Burak Kaya",
          phone: "0533 905 74 21",
          pin: "7421",
          gym: {
            active: true,
            plan: "Apex Fit (Standart)",
            endDate: addDaysISO(27),
            ptSessions: 1,
            frozen: false,
            frozenAt: null
          },
          spa: {
            active: true,
            plan: "Spa + Masaj Paketi",
            endDate: addDaysISO(19),
            massageSessions: 4,
            frozen: false,
            frozenAt: null
          },
          walletBalance: 0,
          tabBalance: 415,
          creditLimit: 1500,
          insideArea: null,
          checkedInAt: null,
          lastCheckIn: "Bugün 13:20 (Spor Salonu)",
          lastCheckInDate: today,
          lastCheckInTime: "13:20",
          lastCheckInArea: "Spor Salonu"
        },
        {
          id: "m4",
          code: "APX-1004",
          name: "Zeynep Demir",
          phone: "0505 318 49 62",
          pin: "4962",
          gym: {
            active: true,
            plan: "Apex Fit (Standart)",
            endDate: addDaysISO(3),
            ptSessions: 0,
            frozen: false,
            frozenAt: null
          },
          spa: {
            active: false,
            plan: "Yok",
            endDate: null,
            massageSessions: 0,
            frozen: false,
            frozenAt: null
          },
          walletBalance: 450,
          tabBalance: 0,
          creditLimit: 1000,
          insideArea: null,
          checkedInAt: null,
          lastCheckIn: "Dün 19:05 (Spor Salonu)",
          lastCheckInDate: yesterday,
          lastCheckInTime: "19:05",
          lastCheckInArea: "Spor Salonu"
        },
        {
          id: "m5",
          code: "APX-1005",
          name: "Caner Özkan",
          phone: "0535 771 60 08",
          pin: "6008",
          gym: {
            active: false,
            plan: "Yok",
            endDate: null,
            ptSessions: 0,
            frozen: false,
            frozenAt: null
          },
          spa: {
            active: true,
            plan: "Havuz & Termal (Sauna/Hamam)",
            endDate: addDaysISO(68),
            massageSessions: 1,
            frozen: false,
            frozenAt: null
          },
          walletBalance: 900,
          tabBalance: 140,
          creditLimit: 1500,
          insideArea: null,
          checkedInAt: null,
          lastCheckIn: "Dün 17:45 (Spa & Havuz)",
          lastCheckInDate: yesterday,
          lastCheckInTime: "17:45",
          lastCheckInArea: "Spa & Havuz"
        }
      ],
      products: [
        { id: "p1", category: "Vitamin Bar", name: "Whey Protein Shake", price: 160 },
        { id: "p2", category: "Vitamin Bar", name: "Yeşil Detoks Smoothie", price: 140 },
        { id: "p3", category: "Kafe", name: "Espresso / Americano", price: 95 },
        { id: "p4", category: "Kafe", name: "Iced Latte", price: 125 },
        { id: "p5", category: "İçecek", name: "Doğal Su / Soda", price: 35 },
        { id: "p6", category: "İçecek", name: "İzotonik Spor İçeceği", price: 85 },
        { id: "p7", category: "Atıştırmalık", name: "Yüksek Protein Bar", price: 90 },
        { id: "p8", category: "Spa & Havuz", name: "Ekstra Havlu & Bornoz", price: 100 },
        { id: "p9", category: "Ekstra Hizmet", name: "Tek Seferlik Masaj (50 dk)", price: 1450 }
      ],
      transactions: [
        {
          id: "t1",
          memberId: "m2",
          memberName: "Elif Yılmaz",
          time: formatDateTR(today) + " 14:40",
          itemsSummary: "Yeşil Detoks Smoothie (x1), Iced Latte (x1)",
          amount: 265,
          method: "tab"
        },
        {
          id: "t2",
          memberId: "m3",
          memberName: "Burak Kaya",
          time: formatDateTR(today) + " 13:50",
          itemsSummary: "Whey Protein Shake (x2), Espresso / Americano (x1)",
          amount: 415,
          method: "tab"
        },
        {
          id: "t3",
          memberId: "m1",
          memberName: "Ahmet Karahan",
          time: formatDateTR(today) + " 10:15",
          itemsSummary: "İzotonik Spor İçeceği (x1)",
          amount: 85,
          method: "wallet"
        },
        {
          id: "t4",
          memberId: "m5",
          memberName: "Caner Özkan",
          time: formatDateTR(yesterday) + " 18:10",
          itemsSummary: "Yeşil Detoks Smoothie (x1)",
          amount: 140,
          method: "tab"
        }
      ],
      appointments: [
        {
          id: "a1",
          memberId: "m4",
          customerName: "Zeynep Demir",
          phone: "0505 318 49 62",
          service: "Bali Masajı (60 dk)",
          staff: "Selin K.",
          room: "Spa Oda 1",
          date: today,
          time: "14:30",
          status: "Tamamlandı",
          source: "Resepsiyon"
        },
        {
          id: "a2",
          memberId: "m3",
          customerName: "Burak Kaya",
          phone: "0533 905 74 21",
          service: "Sporcu Masajı (50 dk)",
          staff: "Mert A.",
          room: "Spa Oda 2",
          date: today,
          time: "16:00",
          status: "Onaylı",
          source: "Resepsiyon"
        },
        {
          id: "a3",
          memberId: "m2",
          customerName: "Elif Yılmaz",
          phone: "0544 680 33 12",
          service: "Aromaterapi Masajı (50 dk)",
          staff: "Selin K.",
          room: "Spa Oda 1",
          date: today,
          time: "17:30",
          status: "Onaylı",
          source: "Web Sitesi"
        },
        {
          id: "a4",
          memberId: "m1",
          customerName: "Ahmet Karahan",
          phone: "0532 412 18 90",
          service: "PT Ölçüm & Program",
          staff: "Emre D.",
          room: "Fitness Stüdyo",
          date: today,
          time: "19:00",
          status: "Bekliyor",
          source: "Web Sitesi"
        }
      ],
      checkIns: [
        {
          id: "c1",
          memberId: "m1",
          memberCode: "APX-1001",
          memberName: "Ahmet Karahan",
          area: "Spor Salonu",
          date: today,
          time: "09:40",
          checkOutTime: null,
          durationMin: null,
          status: "İçeride",
          source: "Mobil Giriş QR"
        },
        {
          id: "c2",
          memberId: "m2",
          memberCode: "APX-1002",
          memberName: "Elif Yılmaz",
          area: "Spa & Havuz",
          date: today,
          time: "14:15",
          checkOutTime: null,
          durationMin: null,
          status: "İçeride",
          source: "Mobil Giriş QR"
        },
        {
          id: "c3",
          memberId: "m3",
          memberCode: "APX-1003",
          memberName: "Burak Kaya",
          area: "Spor Salonu",
          date: today,
          time: "13:20",
          checkOutTime: "14:35",
          durationMin: 75,
          status: "Çıkış Yapıldı",
          source: "Resepsiyon Turnike"
        }
      ],
      dailyCheckInBase: 36,
      lastGateEvent: null,
      staff: createDefaultStaff(),
      videos: []
    };
  }

  function normalizeStaff(s) {
    const validRoles = ["admin", "reception", "bar"];
    const role = validRoles.includes(s && s.role) ? s.role : "reception";
    return {
      id: String((s && s.id) || uid("st")),
      username: normalizeUsername(s && s.username),
      password: String((s && s.password) || "1234"),
      displayName: String((s && s.displayName) || "Personel").trim(),
      phone: String((s && s.phone) || "").trim(),
      role,
      active: s && typeof s.active === "boolean" ? s.active : true,
      lastLogin: String((s && s.lastLogin) || "Henüz giriş yok"),
      createdAt: String((s && s.createdAt) || formatDateTR(todayISO()))
    };
  }

  function normalizeMember(m) {
    const safeId = String((m && m.id) || uid("m"));
    const safePhone = String((m && m.phone) || "").trim();
    const safePin = String((m && m.pin) || defaultPinForPhone(safePhone)).trim();
    const g = (m && m.gym) || {};
    const sp = (m && m.spa) || {};

    return {
      id: safeId,
      code: String((m && m.code) || "APX-1000").trim(),
      name: String((m && m.name) || "İsimsiz Üye").trim(),
      phone: safePhone,
      pin: safePin,
      gym: {
        active: Boolean(g.active),
        plan: g.active ? String(g.plan || "Apex Fit (Standart)") : "Yok",
        endDate: g.active ? g.endDate || todayISO() : null,
        ptSessions: Math.max(0, Number(g.ptSessions) || 0),
        frozen: Boolean(g.frozen),
        frozenAt: g.frozen ? g.frozenAt || todayISO() : null
      },
      spa: {
        active: Boolean(sp.active),
        plan: sp.active ? String(sp.plan || "Havuz & Termal") : "Yok",
        endDate: sp.active ? sp.endDate || todayISO() : null,
        massageSessions: Math.max(0, Number(sp.massageSessions) || 0),
        frozen: Boolean(sp.frozen),
        frozenAt: sp.frozen ? sp.frozenAt || todayISO() : null
      },
      walletBalance: Math.max(0, roundMoney(m && m.walletBalance)),
      tabBalance: Math.max(0, roundMoney(m && m.tabBalance)),
      creditLimit: Math.max(0, roundMoney(m && m.creditLimit != null ? m.creditLimit : 1500)),
      insideArea: (m && m.insideArea) || null,
      checkedInAt: m && m.checkedInAt ? Number(m.checkedInAt) : null,
      lastCheckIn: (m && m.lastCheckIn) || "Henüz giriş yok",
      lastCheckInDate: (m && m.lastCheckInDate) || null,
      lastCheckInTime: (m && m.lastCheckInTime) || null,
      lastCheckInArea: (m && m.lastCheckInArea) || null
    };
  }

  function normalizeState(parsed) {
    if (!parsed || !Array.isArray(parsed.members)) return createSeedState();
    const seed = createSeedState();
    parsed.members = parsed.members.map(normalizeMember);
    parsed.products = Array.isArray(parsed.products)
      ? parsed.products
          .filter((p) => p && p.name && Number(p.price) > 0)
          .map((p) => ({
            id: String(p.id || uid("p")),
            category: String(p.category || "Vitamin Bar").trim(),
            name: String(p.name).trim(),
            price: roundMoney(p.price)
          }))
      : seed.products;
    parsed.transactions = Array.isArray(parsed.transactions) ? parsed.transactions : [];
    parsed.appointments = Array.isArray(parsed.appointments) ? parsed.appointments : [];
    parsed.checkIns = Array.isArray(parsed.checkIns)
      ? parsed.checkIns.map((c) => ({
          id: String((c && c.id) || uid("c")),
          memberId: c && c.memberId ? String(c.memberId) : null,
          memberCode: (c && c.memberCode) || "",
          memberName: String((c && c.memberName) || "Üye"),
          area: String((c && c.area) || "Spor Salonu"),
          date: (c && c.date) || todayISO(),
          time: String((c && c.time) || ""),
          checkOutTime: (c && c.checkOutTime) || null,
          durationMin: c && c.durationMin != null ? Number(c.durationMin) : null,
          status: (c && c.status) || (c && c.checkOutTime ? "Çıkış Yapıldı" : "Giriş"),
          source: String((c && c.source) || "Turnike / QR")
        }))
      : [];
    parsed.dailyCheckInBase = Math.max(0, Number(parsed.dailyCheckInBase || 0));
    parsed.lastGateEvent = parsed.lastGateEvent || null;
    const rawStaff = Array.isArray(parsed.staff) ? parsed.staff.map(normalizeStaff).filter((s) => s.username) : [];
    const hasActiveAdmin = rawStaff.some((s) => s.role === "admin" && s.active);
    parsed.staff = rawStaff.length && hasActiveAdmin ? rawStaff : createDefaultStaff();
    parsed.videos = Array.isArray(parsed.videos)
      ? parsed.videos
          .filter((v) => v && v.id)
          .map((v) => ({
            id: String(v.id),
            title: String(v.title || "").trim(),
            category: String(v.category || "Spor Salonu").trim(),
            description: String(v.description || "").trim(),
            sourceType: ["file", "url", "youtube", "vimeo"].includes(v.sourceType) ? v.sourceType : "url",
            url: String(v.url || "").trim(),
            embedUrl: String(v.embedUrl || "").trim(),
            posterUrl: String(v.posterUrl || "").trim(),
            mimeType: String(v.mimeType || "video/mp4"),
            fileName: String(v.fileName || ""),
            sizeBytes: Math.max(0, Number(v.sizeBytes) || 0),
            width: Math.max(0, Number(v.width) || 0),
            height: Math.max(0, Number(v.height) || 0),
            orientation:
              v.orientation === "portrait" || v.orientation === "landscape"
                ? v.orientation
                : Number(v.height) > Number(v.width) && Number(v.width) > 0
                ? "portrait"
                : "landscape",
            duration: Math.max(0, Number(v.duration) || 0),
            addedBy: String(v.addedBy || "Yetkili"),
            addedRole: String(v.addedRole || "reception"),
            createdAt: String(v.createdAt || formatDateTR(todayISO()))
          }))
      : [];
    return parsed;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return normalizeState(JSON.parse(raw));
      const seed = createSeedState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    } catch (err) {
      return createSeedState();
    }
  }

  let state = loadState();
  const syncListeners = [];
  const syncChannel = typeof BroadcastChannel === "function" ? new BroadcastChannel("apex_gym1_sync_v1") : null;

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (syncChannel) syncChannel.postMessage({ type: "sync", ts: Date.now() });
    } catch (err) {}
  }

  function reloadFromStorage() {
    state = loadState();
    syncListeners.forEach((fn) => {
      try {
        fn(state);
      } catch (e) {}
    });
    return state;
  }

  if (syncChannel) {
    syncChannel.onmessage = function (e) {
      if (e && e.data && e.data.type === "sync") reloadFromStorage();
    };
  }

  if (typeof global.addEventListener === "function") {
    global.addEventListener("storage", function (e) {
      if (!e.key || e.key === STORAGE_KEY) reloadFromStorage();
    });
    global.addEventListener("focus", reloadFromStorage);
    global.addEventListener("pageshow", reloadFromStorage);
  }
  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") reloadFromStorage();
    });
  }

  function syncLastGateEventForMember(member) {
    if (!member || !state.lastGateEvent || state.lastGateEvent.memberId !== member.id) return;
    state.lastGateEvent.memberName = member.name;
    state.lastGateEvent.memberPhone = member.phone;
    state.lastGateEvent.walletBalance = member.walletBalance;
    state.lastGateEvent.tabBalance = member.tabBalance;
    state.lastGateEvent.creditLimit = member.creditLimit;
    state.lastGateEvent.hasDebt = member.tabBalance > 0;
  }

  function nextMemberCode() {
    let maxNum = 1000;
    state.members.forEach((m) => {
      const n = parseInt(String(m.code || "").replace(/\D/g, ""), 10);
      if (!isNaN(n) && n > maxNum) maxNum = n;
    });
    return "APX-" + (maxNum + 1);
  }

  function buildTrackSnapshot(track, areaName, sessionLabel, sessionsCount) {
    const daysLeft = track && track.active ? daysRemaining(track.endDate) : -999;
    return {
      areaName,
      active: Boolean(track && track.active),
      plan: track && track.active ? track.plan : "Kayıt yok",
      endDate: track && track.active ? track.endDate : null,
      endDateTR: track && track.active ? formatDateTR(track.endDate) : "—",
      daysLeft,
      frozen: Boolean(track && track.frozen),
      sessionsLeft: Number(sessionsCount || 0),
      sessionLabel
    };
  }

  function parseQrPayload(rawInput) {
    const raw = String(rawInput || "").trim();
    if (!raw) return null;
    const upper = raw.toUpperCase();

    if (upper === "APEX-GATE:GYM" || upper === "APEX-GATE-GYM" || upper === "GATE:GYM" || upper === "APEX:GYM") {
      return { type: "gate", area: "Spor Salonu", code: "APEX-GATE:GYM" };
    }
    if (upper === "APEX-GATE:SPA" || upper === "APEX-GATE-SPA" || upper === "GATE:SPA" || upper === "APEX:SPA") {
      return { type: "gate", area: "Spa & Havuz", code: "APEX-GATE:SPA" };
    }
    const memberMatch = upper.match(/(APX-\d+)/);
    if (memberMatch) return { type: "member", code: memberMatch[1] };
    return { type: "query", value: raw };
  }

  const ApexStore = {
    GATE_CODES: {
      GYM: { code: "APEX-GATE:GYM", area: "Spor Salonu", title: "Spor Salonu Turnike QR" },
      SPA: { code: "APEX-GATE:SPA", area: "Spa & Havuz", title: "Spa & Havuz Turnike QR" }
    },

    getState() {
      return state;
    },
    reloadFromStorage,
    onSync(callback) {
      if (typeof callback === "function") syncListeners.push(callback);
    },
    reloadFromStorage,
    todayISO,
    daysRemaining,
    formatDateTR,
    formatDurationTR,
    formatLastCheckIn,
    trLower,
    normalizeUsername,
    phoneKey,
    parseQrPayload,

    isTrackValid(track) {
      return Boolean(track && track.active && !track.frozen && daysRemaining(track.endDate) >= 0);
    },

    isTrackExpiring(track) {
      if (!track || !track.active || track.frozen) return false;
      const d = daysRemaining(track.endDate);
      return d >= 0 && d <= 7;
    },

    resetDemo() {
      state = createSeedState();
      save();
      return state;
    },

    exportJSON() {
      return JSON.stringify(state, null, 2);
    },

    importJSON(jsonText) {
      const parsed = JSON.parse(jsonText);
      if (!parsed || !Array.isArray(parsed.members) || !Array.isArray(parsed.appointments)) {
        throw new Error("Geçersiz yedek dosyası formatı.");
      }
      state = normalizeState(parsed);
      save();
      return state;
    },

    /* ---------- UNIFIED AUTH (ÜYE / PERSONEL / YÖNETİCİ) ---------- */
    authenticateMember(identifier, pin) {
      const cleanId = String(identifier || "").trim();
      const cleanPin = String(pin || "").trim();
      if (!cleanId) {
        return { ok: false, message: "Üye kodu (örn: APX-1001) veya telefon numarası girin." };
      }
      const idUpper = cleanId.toUpperCase();
      const idPhone = phoneKey(cleanId);
      const member = state.members.find(
        (m) => m.code.toUpperCase() === idUpper || (idPhone.length >= 10 && phoneKey(m.phone) === idPhone)
      );
      if (!member) {
        return { ok: false, message: "Bu üye kodu veya telefon numarasıyla kayıtlı hesap bulunamadı." };
      }
      if (!cleanPin) return { ok: false, message: "Lütfen 4 haneli giriş PIN kodunuzu girin." };
      if (cleanPin !== String(member.pin)) {
        return { ok: false, message: "Giriş PIN kodu hatalı. (Varsayılan PIN telefonun son 4 hanesidir.)" };
      }
      return { ok: true, accountType: "member", member };
    },

    authenticateStaff(username, password, requiredAdminOnly) {
      const u = normalizeUsername(username);
      const p = String(password || "").trim();
      if (!u || !p) {
        return { ok: false, message: "Kullanıcı adı ve şifre gereklidir." };
      }
      const match = state.staff.find((s) => normalizeUsername(s.username) === u && s.password === p);
      if (!match) {
        return { ok: false, message: "Kullanıcı adı veya şifre hatalı." };
      }
      if (!match.active) {
        return { ok: false, message: "Bu personel hesabı pasif durumda. Salon yöneticisi ile iletişime geçin." };
      }
      if (requiredAdminOnly && match.role !== "admin") {
        return {
          ok: false,
          message: "Bu hesap Yönetici yetkisine sahip değil. Lütfen 'Personel' sekmesinden giriş yapın."
        };
      }
      match.lastLogin = nowStampStr();
      save();
      return {
        ok: true,
        accountType: "staff",
        staff: {
          id: match.id,
          username: match.username,
          displayName: match.displayName,
          role: match.role
        }
      };
    },

    authenticateUnified(identifier, secret) {
      const cleanId = String(identifier || "").trim();
      const cleanSecret = String(secret || "").trim();
      if (!cleanId || !cleanSecret) {
        return { ok: false, message: "Kullanıcı bilgisi ve şifre/PIN gereklidir." };
      }

      // 1. Check staff / admin accounts first
      const normUser = normalizeUsername(cleanId);
      const staffMatch = state.staff.find((s) => normalizeUsername(s.username) === normUser);
      if (staffMatch) {
        if (!staffMatch.active) {
          return { ok: false, message: "Bu hesap pasif durumda. Salon yöneticisi ile iletişime geçin." };
        }
        if (staffMatch.password === cleanSecret) {
          staffMatch.lastLogin = nowStampStr();
          save();
          return {
            ok: true,
            accountType: "staff",
            staff: {
              id: staffMatch.id,
              username: staffMatch.username,
              displayName: staffMatch.displayName,
              role: staffMatch.role
            }
          };
        }
        return { ok: false, message: "Giriş bilgileri hatalı. Lütfen şifrenizi kontrol edin." };
      }

      // 2. Check member accounts (by member code or phone)
      const idUpper = cleanId.toUpperCase();
      const idPhone = phoneKey(cleanId);
      const memberMatch = state.members.find(
        (m) => m.code.toUpperCase() === idUpper || (idPhone.length >= 10 && phoneKey(m.phone) === idPhone)
      );
      if (memberMatch) {
        if (String(memberMatch.pin) === cleanSecret) {
          return { ok: true, accountType: "member", member: memberMatch };
        }
        return { ok: false, message: "Giriş bilgileri hatalı. Lütfen PIN kodunuzu kontrol edin." };
      }

      return { ok: false, message: "Giriş bilgileri hatalı. Lütfen bilgilerinizi kontrol edip tekrar deneyin." };
    },

    /* ---------- STAFF CRUD ---------- */
    getStaffById(staffId) {
      return state.staff.find((s) => s.id === staffId) || null;
    },

    addStaff(payload) {
      const displayName = String(payload.displayName || "").trim();
      const username = normalizeUsername(payload.username);
      const password = String(payload.password || "").trim();
      const phone = String(payload.phone || "").trim();
      const validRoles = ["admin", "reception", "bar"];
      const role = validRoles.includes(payload.role) ? payload.role : "reception";

      if (displayName.length < 2) return { ok: false, message: "Geçerli bir personel adı soyadı girin." };
      if (username.length < 3) return { ok: false, message: "Kullanıcı adı en az 3 karakter olmalıdır." };
      if (state.staff.some((s) => normalizeUsername(s.username) === username)) {
        return { ok: false, message: `"${username}" kullanıcı adı zaten kayıtlı.` };
      }
      if (password.length < 4) return { ok: false, message: "Şifre en az 4 karakter olmalıdır." };

      const staff = {
        id: uid("st"),
        username,
        password,
        displayName,
        phone,
        role,
        active: true,
        lastLogin: "Henüz giriş yok",
        createdAt: formatDateTR(todayISO())
      };
      state.staff.push(staff);
      save();
      return { ok: true, staff };
    },

    updateStaff(staffId, patch, actorStaffId) {
      const target = state.staff.find((s) => s.id === staffId);
      if (!target) return { ok: false, message: "Personel bulunamadı." };

      const displayName = String(patch.displayName || "").trim();
      const username = normalizeUsername(patch.username);
      const phone = String(patch.phone || "").trim();
      const newPassword = String(patch.password || "").trim();
      const validRoles = ["admin", "reception", "bar"];
      const role = validRoles.includes(patch.role) ? patch.role : target.role;

      if (displayName.length < 2) return { ok: false, message: "Geçerli bir personel adı soyadı girin." };
      if (username.length < 3) return { ok: false, message: "Kullanıcı adı en az 3 karakter olmalıdır." };
      if (state.staff.some((s) => s.id !== staffId && normalizeUsername(s.username) === username)) {
        return { ok: false, message: `"${username}" kullanıcı adı başka bir personelde kayıtlı.` };
      }
      if (newPassword && newPassword.length < 4) {
        return { ok: false, message: "Yeni şifre en az 4 karakter olmalıdır." };
      }

      if (target.role === "admin" && role !== "admin") {
        const otherActiveAdmins = state.staff.filter((s) => s.id !== staffId && s.role === "admin" && s.active);
        if (otherActiveAdmins.length === 0) {
          return { ok: false, message: "Sistemde en az 1 aktif Yönetici bulunmalıdır." };
        }
        if (actorStaffId && actorStaffId === staffId) {
          return { ok: false, message: "Kendi aktif yönetici rolünüzü düşüremezsiniz." };
        }
      }

      target.displayName = displayName;
      target.username = username;
      target.phone = phone;
      target.role = role;
      if (newPassword) target.password = newPassword;
      save();
      return { ok: true, staff: target };
    },

    toggleStaffActive(staffId, actorStaffId) {
      const target = state.staff.find((s) => s.id === staffId);
      if (!target) return { ok: false, message: "Personel bulunamadı." };
      if (target.active) {
        if (actorStaffId && actorStaffId === staffId) {
          return { ok: false, message: "Kendi aktif hesabınızı pasife alamazsınız." };
        }
        if (target.role === "admin") {
          const otherActiveAdmins = state.staff.filter((s) => s.id !== staffId && s.role === "admin" && s.active);
          if (otherActiveAdmins.length === 0) {
            return { ok: false, message: "Sistemde en az 1 aktif Yönetici kalmalıdır." };
          }
        }
      }
      target.active = !target.active;
      save();
      return { ok: true, staff: target };
    },

    deleteStaff(staffId, actorStaffId) {
      const idx = state.staff.findIndex((s) => s.id === staffId);
      if (idx === -1) return { ok: false, message: "Personel bulunamadı." };
      const target = state.staff[idx];
      if (actorStaffId && actorStaffId === staffId) {
        return { ok: false, message: "Kendi oturumunuz açık olan yönetici hesabını silemezsiniz." };
      }
      if (target.role === "admin") {
        const otherActiveAdmins = state.staff.filter((s) => s.id !== staffId && s.role === "admin" && s.active);
        if (otherActiveAdmins.length === 0) {
          return { ok: false, message: "Son aktif Yönetici hesabı silinemez." };
        }
      }
      state.staff.splice(idx, 1);
      save();
      return { ok: true, staff: target };
    },

    /* ---------- MEMBERS CRUD & CHECK-IN / CHECK-OUT ---------- */
    addMember(payload) {
      const name = String(payload.name || "").trim();
      const phone = String(payload.phone || "").trim();
      if (name.length < 2) return { ok: false, message: "Geçerli bir ad soyad girin." };
      if (digitsOnly(phone).length < 10) return { ok: false, message: "Geçerli bir telefon numarası girin." };

      const gymActive = Boolean(payload.gymActive);
      const spaActive = Boolean(payload.spaActive);
      if (!gymActive && !spaActive) {
        return { ok: false, message: "En az Spor Salonu veya Spa & Havuz üyeliğinden birini seçmelisiniz." };
      }

      const gymDays = Number(payload.gymDays);
      const spaDays = Number(payload.spaDays);
      if (gymActive && (!Number.isFinite(gymDays) || gymDays < 1)) {
        return { ok: false, message: "Spor Salonu süresi en az 1 gün olmalıdır." };
      }
      if (spaActive && (!Number.isFinite(spaDays) || spaDays < 1)) {
        return { ok: false, message: "Spa & Havuz süresi en az 1 gün olmalıdır." };
      }

      const pinInput = digitsOnly(payload.pin);
      const pin = pinInput.length >= 4 ? pinInput.slice(0, 6) : defaultPinForPhone(phone);

      const member = {
        id: uid("m"),
        code: nextMemberCode(),
        name,
        phone,
        pin,
        gym: {
          active: gymActive,
          plan: gymActive ? payload.gymPlan || "Apex Fit (Standart)" : "Yok",
          endDate: gymActive ? addDaysISO(Math.round(gymDays)) : null,
          ptSessions: gymActive ? Math.max(0, Math.round(Number(payload.ptSessions) || 0)) : 0,
          frozen: false,
          frozenAt: null
        },
        spa: {
          active: spaActive,
          plan: spaActive ? payload.spaPlan || "Havuz & Termal (Sauna/Hamam)" : "Yok",
          endDate: spaActive ? addDaysISO(Math.round(spaDays)) : null,
          massageSessions: spaActive ? Math.max(0, Math.round(Number(payload.massageSessions) || 0)) : 0,
          frozen: false,
          frozenAt: null
        },
        walletBalance: Math.max(0, roundMoney(payload.walletBalance)),
        tabBalance: 0,
        creditLimit: Math.max(0, roundMoney(payload.creditLimit != null ? payload.creditLimit : 1500)),
        insideArea: null,
        checkedInAt: null,
        lastCheckIn: "Henüz giriş yok",
        lastCheckInDate: null,
        lastCheckInTime: null,
        lastCheckInArea: null
      };
      state.members.unshift(member);
      save();
      return { ok: true, member };
    },

    updateMember(memberId, patch) {
      const m = state.members.find((x) => x.id === memberId);
      if (!m) return { ok: false, message: "Üye bulunamadı." };
      const name = String(patch.name || "").trim();
      const phone = String(patch.phone || "").trim();
      const pin = digitsOnly(patch.pin);
      const creditLimit = roundMoney(patch.creditLimit);

      if (name.length < 2) return { ok: false, message: "Geçerli bir ad soyad girin." };
      if (digitsOnly(phone).length < 10) return { ok: false, message: "Geçerli bir telefon numarası girin." };
      if (pin.length < 4) return { ok: false, message: "Mobil giriş PIN kodu en az 4 rakam olmalıdır." };
      if (!Number.isFinite(creditLimit) || creditLimit < 0) {
        return { ok: false, message: "Açık hesap limiti 0 veya büyük olmalıdır." };
      }

      m.name = name;
      m.phone = phone;
      m.pin = pin.slice(0, 6);
      m.creditLimit = creditLimit;
      syncLastGateEventForMember(m);
      save();
      return { ok: true, member: m };
    },

    deleteMember(memberId) {
      const idx = state.members.findIndex((x) => x.id === memberId);
      if (idx === -1) return { ok: false, message: "Üye bulunamadı." };
      const [removed] = state.members.splice(idx, 1);
      if (state.lastGateEvent && state.lastGateEvent.memberId === memberId) {
        state.lastGateEvent = null;
      }
      save();
      return { ok: true, member: removed };
    },

    checkInMember(memberId, area, source) {
      const m = state.members.find((x) => x.id === memberId);
      if (!m) return { ok: false, reason: "not_found", message: "Üye bulunamadı." };

      const targetArea = area || (m.gym.active ? "Spor Salonu" : "Spa & Havuz");
      const trackKey = targetArea === "Spa & Havuz" ? "spa" : "gym";
      const trackObj = m[trackKey];
      const otherKey = trackKey === "gym" ? "spa" : "gym";

      const trackSnap = buildTrackSnapshot(
        m[trackKey],
        targetArea,
        trackKey === "gym" ? "PT" : "Masaj",
        trackKey === "gym" ? m.gym.ptSessions : m.spa.massageSessions
      );
      const otherSnap = buildTrackSnapshot(
        m[otherKey],
        otherKey === "gym" ? "Spor Salonu" : "Spa & Havuz",
        otherKey === "gym" ? "PT" : "Masaj",
        otherKey === "gym" ? m.gym.ptSessions : m.spa.massageSessions
      );

      const t = nowTimeStr();
      const today = todayISO();
      const checkSource = source || "Turnike / QR";

      let ok = true;
      let reason = "approved";
      let message = `Hoş geldiniz, ${m.name}! ${targetArea} girişi onaylandı.`;

      if (!trackObj.active) {
        ok = false;
        reason = "no_membership";
        message = `${m.name} için ${targetArea} üyeliği kayıtlı değil.`;
      } else if (trackObj.frozen) {
        ok = false;
        reason = "frozen";
        message = `${targetArea} üyeliği şu an dondurulmuş durumda.`;
      } else if (trackSnap.daysLeft < 0) {
        ok = false;
        reason = "expired";
        message = `${targetArea} üyelik süresi ${trackSnap.endDateTR} tarihinde dolmuş!`;
      }

      if (ok) {
        // Close any previous open check-in record if switching areas
        if (m.insideArea) {
          const prevOpen = state.checkIns.find((c) => c.memberId === m.id && !c.checkOutTime);
          if (prevOpen) {
            const mins = m.checkedInAt ? Math.max(1, Math.round((Date.now() - m.checkedInAt) / 60000)) : 30;
            prevOpen.checkOutTime = t;
            prevOpen.durationMin = mins;
            prevOpen.status = "Çıkış Yapıldı";
          }
        }
        m.insideArea = targetArea;
        m.checkedInAt = Date.now();
        m.lastCheckInDate = today;
        m.lastCheckInTime = t;
        m.lastCheckInArea = targetArea;
        m.lastCheckIn = `Bugün ${t} (${targetArea})`;
        state.checkIns.unshift({
          id: uid("c"),
          memberId: m.id,
          memberCode: m.code,
          memberName: m.name,
          area: targetArea,
          date: today,
          time: t,
          checkOutTime: null,
          durationMin: null,
          status: "İçeride",
          source: checkSource
        });
      }

      const gateEvent = {
        id: uid("g"),
        eventType: "checkin",
        ok,
        reason,
        message,
        memberId: m.id,
        memberCode: m.code,
        memberName: m.name,
        memberPhone: m.phone,
        area: targetArea,
        trackKey,
        track: trackSnap,
        otherTrack: otherSnap,
        walletBalance: m.walletBalance,
        tabBalance: m.tabBalance,
        creditLimit: m.creditLimit,
        hasDebt: m.tabBalance > 0,
        expiringSoon: ok && trackSnap.daysLeft >= 0 && trackSnap.daysLeft <= 7,
        date: today,
        dateTR: formatDateTR(today),
        time: t,
        durationMin: null,
        source: checkSource
      };

      state.lastGateEvent = gateEvent;
      save();
      return { ...gateEvent, member: m };
    },

    checkOutMember(memberId, source) {
      const m = state.members.find((x) => x.id === memberId);
      if (!m) return { ok: false, reason: "not_found", message: "Üye bulunamadı." };
      if (!m.insideArea) return { ok: false, reason: "not_inside", message: `${m.name} şu an salonda kayıtlı değil.` };

      const exitArea = m.insideArea;
      const trackKey = exitArea === "Spa & Havuz" ? "spa" : "gym";
      const otherKey = trackKey === "gym" ? "spa" : "gym";
      const t = nowTimeStr();
      const today = todayISO();
      const durationMin = m.checkedInAt ? Math.max(1, Math.round((Date.now() - m.checkedInAt) / 60000)) : 45;

      const openLog = state.checkIns.find((c) => c.memberId === m.id && !c.checkOutTime);
      if (openLog) {
        openLog.checkOutTime = t;
        openLog.durationMin = durationMin;
        openLog.status = "Çıkış Yapıldı";
      }

      m.insideArea = null;
      m.checkedInAt = null;

      const trackSnap = buildTrackSnapshot(
        m[trackKey],
        exitArea,
        trackKey === "gym" ? "PT" : "Masaj",
        trackKey === "gym" ? m.gym.ptSessions : m.spa.massageSessions
      );
      const otherSnap = buildTrackSnapshot(
        m[otherKey],
        otherKey === "gym" ? "Spor Salonu" : "Spa & Havuz",
        otherKey === "gym" ? "PT" : "Masaj",
        otherKey === "gym" ? m.gym.ptSessions : m.spa.massageSessions
      );

      const gateEvent = {
        id: uid("g"),
        eventType: "checkout",
        ok: true,
        reason: "checkout",
        message: `İyi günler, ${m.name}! ${exitArea} çıkışınız kaydedildi (${formatDurationTR(durationMin)}).`,
        memberId: m.id,
        memberCode: m.code,
        memberName: m.name,
        memberPhone: m.phone,
        area: exitArea,
        trackKey,
        track: trackSnap,
        otherTrack: otherSnap,
        walletBalance: m.walletBalance,
        tabBalance: m.tabBalance,
        creditLimit: m.creditLimit,
        hasDebt: m.tabBalance > 0,
        expiringSoon: trackSnap.active && trackSnap.daysLeft >= 0 && trackSnap.daysLeft <= 7,
        date: today,
        dateTR: formatDateTR(today),
        time: t,
        durationMin,
        source: source || "Turnike / QR Çıkış"
      };

      state.lastGateEvent = gateEvent;
      save();
      return { ...gateEvent, member: m };
    },

    scanGateQrForMember(memberId, qrText) {
      const parsed = parseQrPayload(qrText);
      if (!parsed || parsed.type !== "gate") {
        return {
          ok: false,
          reason: "invalid_qr",
          message: "Geçersiz kapı QR kodu. Salondaki APEX-GATE:GYM veya APEX-GATE:SPA kodunu okutun."
        };
      }
      const m = state.members.find((x) => x.id === memberId);
      if (m && m.insideArea === parsed.area) {
        return this.checkOutMember(memberId, "Mobil QR Çıkış");
      }
      return this.checkInMember(memberId, parsed.area, "Mobil Giriş QR");
    },

    useTrackSession(memberId, trackName) {
      const m = state.members.find((x) => x.id === memberId);
      if (!m) return { ok: false, message: "Üye bulunamadı." };
      const track = m[trackName];
      if (!track || !track.active) return { ok: false, message: "Aktif üyelik kaydı bulunamadı." };
      if (track.frozen) return { ok: false, message: "Üyelik dondurulmuş olduğu için seans düşülemez." };
      if (daysRemaining(track.endDate) < 0) return { ok: false, message: "Üyelik süresi dolmuş olduğu için seans düşülemez." };
      if (trackName === "gym") {
        if (m.gym.ptSessions <= 0) return { ok: false, message: "Kalan PT seans hakkı yok." };
        m.gym.ptSessions -= 1;
      } else {
        if (m.spa.massageSessions <= 0) return { ok: false, message: "Kalan Masaj seans hakkı yok." };
        m.spa.massageSessions -= 1;
      }
      save();
      return { ok: true };
    },

    extendTrack(memberId, trackName, extraDays, extraSessions, defaultPlan) {
      const m = state.members.find((x) => x.id === memberId);
      if (!m) return false;
      const days = Math.max(1, Math.round(Number(extraDays || 30)));
      const sess = Math.max(0, Math.round(Number(extraSessions || 0)));
      const track = m[trackName];
      if (!track.active) {
        track.active = true;
        track.plan = defaultPlan;
        track.frozen = false;
        track.frozenAt = null;
        track.endDate = addDaysISO(days);
      } else {
        const base =
          daysRemaining(track.endDate) > 0
            ? new Date(track.endDate + "T00:00:00")
            : new Date(todayISO() + "T00:00:00");
        base.setDate(base.getDate() + days);
        track.endDate = toLocalISO(base);
      }
      if (trackName === "gym") track.ptSessions += sess;
      else track.massageSessions += sess;
      save();
      return true;
    },

    toggleTrackFreeze(memberId, trackName) {
      const m = state.members.find((x) => x.id === memberId);
      if (!m || !m[trackName].active) return { ok: false, message: "Aktif üyelik bulunamadı." };
      const track = m[trackName];
      let addedDays = 0;
      if (!track.frozen) {
        track.frozen = true;
        track.frozenAt = todayISO();
      } else {
        const startMs = parseISODateUTC(track.frozenAt);
        const nowMs = parseISODateUTC(todayISO());
        if (!isNaN(startMs) && !isNaN(nowMs) && nowMs > startMs) {
          addedDays = Math.round((nowMs - startMs) / (1000 * 60 * 60 * 24));
          if (addedDays > 0 && track.endDate) {
            const base = new Date(track.endDate + "T00:00:00");
            base.setDate(base.getDate() + addedDays);
            track.endDate = toLocalISO(base);
          }
        }
        track.frozen = false;
        track.frozenAt = null;
      }
      save();
      return { ok: true, frozen: track.frozen, addedDays };
    },

    /* ---------- PRODUCTS & POS ---------- */
    addProduct(category, name, price) {
      const cleanName = String(name || "").trim();
      const numPrice = roundMoney(price);
      if (!cleanName) return { ok: false, message: "Ürün adı boş olamaz." };
      if (!Number.isFinite(numPrice) || numPrice <= 0) return { ok: false, message: "Geçerli bir fiyat girin." };
      const prod = { id: uid("p"), category: String(category || "").trim() || "Vitamin Bar", name: cleanName, price: numPrice };
      state.products.push(prod);
      save();
      return { ok: true, product: prod };
    },

    updateProduct(productId, patch) {
      const p = state.products.find((x) => x.id === productId);
      if (!p) return { ok: false, message: "Ürün bulunamadı." };
      const cleanName = String(patch.name || "").trim();
      const numPrice = roundMoney(patch.price);
      if (!cleanName) return { ok: false, message: "Ürün adı boş olamaz." };
      if (!Number.isFinite(numPrice) || numPrice <= 0) return { ok: false, message: "Geçerli bir fiyat girin." };
      p.category = String(patch.category || "").trim() || "Vitamin Bar";
      p.name = cleanName;
      p.price = numPrice;
      save();
      return { ok: true, product: p };
    },

    deleteProduct(productId) {
      const idx = state.products.findIndex((x) => x.id === productId);
      if (idx === -1) return { ok: false, message: "Ürün bulunamadı." };
      const [removed] = state.products.splice(idx, 1);
      save();
      return { ok: true, product: removed };
    },

    chargeOrder(memberId, cartItems, paymentMethod) {
      if (!cartItems.length) return { ok: false, message: "Sepet boş." };
      const total = roundMoney(cartItems.reduce((sum, item) => sum + item.price * item.qty, 0));
      const summary = cartItems.map((i) => `${i.name} (x${i.qty})`).join(", ");
      const member = memberId ? state.members.find((m) => m.id === memberId) : null;

      if ((paymentMethod === "tab" || paymentMethod === "wallet") && !member) {
        return { ok: false, message: "Hesaba eklemek veya cüzdandan düşmek için üye seçmelisiniz." };
      }
      if (paymentMethod === "tab") {
        if (member.tabBalance + total > member.creditLimit) {
          return { ok: false, message: `${member.name} için açık hesap limiti (${member.creditLimit} TL) aşılıyor!` };
        }
        member.tabBalance = roundMoney(member.tabBalance + total);
      } else if (paymentMethod === "wallet") {
        if (member.walletBalance < total) {
          return { ok: false, message: `${member.name} cüzdan bakiyesi yetersiz (Mevcut: ${member.walletBalance} TL).` };
        }
        member.walletBalance = roundMoney(member.walletBalance - total);
      }

      state.transactions.unshift({
        id: uid("t"),
        memberId: member ? member.id : null,
        memberName: member ? member.name : "Misafir (Üyesiz)",
        time: nowStampStr(),
        itemsSummary: summary,
        amount: total,
        method: paymentMethod
      });
      if (member) syncLastGateEventForMember(member);
      save();
      return { ok: true, total };
    },

    settleTab(memberId, payAmount) {
      const m = state.members.find((x) => x.id === memberId);
      if (!m || m.tabBalance <= 0) return { ok: false, message: "Açık hesap borcu yok." };
      const requested = payAmount != null ? roundMoney(payAmount) : m.tabBalance;
      if (!Number.isFinite(requested) || requested <= 0) {
        return { ok: false, message: "Geçerli bir tahsilat tutarı girin." };
      }
      const amount = Math.min(m.tabBalance, requested);
      m.tabBalance = Math.max(0, roundMoney(m.tabBalance - amount));
      state.transactions.unshift({
        id: uid("t"),
        memberId: m.id,
        memberName: m.name,
        time: nowStampStr(),
        itemsSummary: "Açık Hesap Tahsilatı",
        amount,
        method: "payment"
      });
      syncLastGateEventForMember(m);
      save();
      return { ok: true, amount };
    },

    topUpWallet(memberId, amount) {
      const m = state.members.find((x) => x.id === memberId);
      const val = roundMoney(amount);
      if (!m || !Number.isFinite(val) || val <= 0) return { ok: false, message: "Geçerli bir tutar girin." };
      m.walletBalance = roundMoney(m.walletBalance + val);
      state.transactions.unshift({
        id: uid("t"),
        memberId: m.id,
        memberName: m.name,
        time: nowStampStr(),
        itemsSummary: "Üye Cüzdan Bakiye Yükleme",
        amount: val,
        method: "topup"
      });
      syncLastGateEventForMember(m);
      save();
      return { ok: true, walletBalance: m.walletBalance };
    },

    /* ---------- APPOINTMENTS ---------- */
    createAppointment(payload) {
      if (!payload.date || payload.date < todayISO()) {
        return { ok: false, message: "Geçmiş bir tarihe randevu oluşturulamaz." };
      }
      const activeAtSlot = state.appointments.filter(
        (a) => a.status !== "İptal" && a.date === payload.date && a.time === payload.time
      );
      let chosenRoom = payload.room;
      let chosenStaff = payload.staff || "İlk Müsait";
      const isConsultation = chosenRoom === "Resepsiyon / Danışma";

      if (chosenStaff === "İlk Müsait" && chosenRoom.startsWith("Spa Oda")) {
        const spaRooms = ["Spa Oda 1", "Spa Oda 2", "Spa Oda 3 (VIP)"];
        const spaTherapists = ["Selin K.", "Mert A."];
        const freeRoom = spaRooms.find((r) => !activeAtSlot.some((a) => a.room === r));
        if (!freeRoom) {
          return { ok: false, message: `${formatDateTR(payload.date)} ${payload.time} saatinde tüm Spa masaj odaları dolu.` };
        }
        chosenRoom = freeRoom;
        const freeTherapist = spaTherapists.find((st) => !activeAtSlot.some((a) => a.staff === st));
        if (freeTherapist) chosenStaff = freeTherapist;
      } else if (isConsultation) {
        if (chosenStaff !== "İlk Müsait") {
          const staffConflict = activeAtSlot.find((a) => a.staff === chosenStaff);
          if (staffConflict) {
            return { ok: false, message: `Çakışma: ${formatDateTR(payload.date)} ${payload.time} saatinde ${chosenStaff} dolu.` };
          }
        }
      } else {
        const conflict = activeAtSlot.find(
          (a) => (chosenRoom && a.room === chosenRoom) || (chosenStaff !== "İlk Müsait" && a.staff === chosenStaff)
        );
        if (conflict) {
          return { ok: false, message: `Çakışma: ${formatDateTR(payload.date)} ${payload.time} saatinde ${conflict.room} / ${conflict.staff} dolu.` };
        }
      }

      const appt = {
        id: uid("a"),
        memberId: payload.memberId || null,
        customerName: String(payload.customerName || "").trim(),
        phone: String(payload.phone || "").trim(),
        service: payload.service,
        staff: chosenStaff,
        room: chosenRoom,
        date: payload.date,
        time: payload.time,
        status: payload.status || "Bekliyor",
        source: payload.source || "Web Sitesi"
      };
      state.appointments.unshift(appt);
      save();
      return { ok: true, appt };
    },

    updateAppointmentStatus(apptId, status) {
      const a = state.appointments.find((x) => x.id === apptId);
      if (!a) return false;
      a.status = status;
      save();
      return true;
    },

    findMember(query) {
      const raw = String(query || "").trim();
      if (!raw) return null;
      const parsed = parseQrPayload(raw);
      if (parsed && parsed.type === "member") {
        const byQr = state.members.find((m) => m.code.toUpperCase() === parsed.code);
        if (byQr) return byQr;
      }
      const qLower = trLower(raw);
      const qDigits = digitsOnly(raw);
      const exactCode = state.members.find((m) => trLower(m.code) === qLower);
      if (exactCode) return exactCode;
      if (qDigits.length >= 7) {
        const qTail = phoneKey(raw);
        const byPhone = state.members.find((m) => {
          const mDigits = digitsOnly(m.phone);
          return phoneKey(m.phone) === qTail || mDigits.endsWith(qDigits) || mDigits.includes(qDigits);
        });
        if (byPhone) return byPhone;
      }
      const exactName = state.members.find((m) => trLower(m.name) === qLower);
      if (exactName) return exactName;
      if (qLower.length >= 2) {
        return state.members.find((m) => trLower(m.name).includes(qLower)) || null;
      }
      return null;
    },

    getAnalytics() {
      const sales = state.transactions.filter(
        (t) => t.method === "tab" || t.method === "wallet" || t.method === "cash"
      );
      const totalBarSales = roundMoney(sales.reduce((s, t) => s + t.amount, 0));
      const tabSales = roundMoney(sales.filter((t) => t.method === "tab").reduce((s, t) => s + t.amount, 0));
      const walletSales = roundMoney(sales.filter((t) => t.method === "wallet").reduce((s, t) => s + t.amount, 0));
      const cashSales = roundMoney(sales.filter((t) => t.method === "cash").reduce((s, t) => s + t.amount, 0));

      let gymOnly = 0;
      let spaOnly = 0;
      let bothCount = 0;
      state.members.forEach((m) => {
        if (m.gym.active && m.spa.active) bothCount += 1;
        else if (m.gym.active) gymOnly += 1;
        else if (m.spa.active) spaOnly += 1;
      });

      const today = todayISO();
      const todayCheckIns = state.checkIns.filter((c) => !c.date || c.date === today);
      const insideMembers = state.members.filter((m) => Boolean(m.insideArea));

      return {
        totalBarSales,
        tabSales,
        walletSales,
        cashSales,
        membershipSplit: {
          "Sadece Spor Salonu": gymOnly,
          "Sadece Spa & Havuz": spaOnly,
          "Spor Salonu + Spa (İkisi Birlikte)": bothCount
        },
        memberCount: state.members.length,
        todayCheckInCount: todayCheckIns.length,
        todayGymCheckIns: todayCheckIns.filter((c) => c.area === "Spor Salonu").length,
        todaySpaCheckIns: todayCheckIns.filter((c) => c.area === "Spa & Havuz").length,
        insideCount: insideMembers.length,
        insideGymCount: insideMembers.filter((m) => m.insideArea === "Spor Salonu").length,
        insideSpaCount: insideMembers.filter((m) => m.insideArea === "Spa & Havuz").length
      };
    },

    /* ---------- SALON VİDEOLARI (ORİJİNAL KALİTE) ---------- */
    parseVideoUrl(rawUrl) {
      const clean = String(rawUrl || "").trim();
      if (!clean) return null;

      // YouTube watch / short / live / embed
      const ytMatch = clean.match(
        /(?:youtube\.com\/(?:watch\?.*v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
      );
      if (ytMatch) {
        const vidId = ytMatch[1];
        const isShort = /youtube\.com\/shorts\//i.test(clean);
        return {
          sourceType: "youtube",
          url: clean,
          orientation: isShort ? "portrait" : "landscape",
          embedUrl: `https://www.youtube.com/embed/${vidId}?rel=0&modestbranding=1&playsinline=1&autoplay=1&mute=1&loop=1&playlist=${vidId}&enablejsapi=1`
        };
      }

      // Vimeo
      const vimeoMatch = clean.match(/vimeo\.com\/(?:video\/)?(\d+)/);
      if (vimeoMatch) {
        return {
          sourceType: "vimeo",
          url: clean,
          orientation: "landscape",
          embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}?title=0&byline=0&portrait=0&autoplay=1&muted=1&loop=1&playsinline=1&dnt=1`
        };
      }

      // Direct video file URL (https://..., http://..., or relative ./assets/...)
      if (/^(https?:\/\/|\.\/|\/|assets\/)/i.test(clean)) {
        return {
          sourceType: "url",
          url: clean,
          orientation: "",
          embedUrl: ""
        };
      }

      return null;
    },

    addVideo(payload) {
      const title = String(payload.title || "").trim();
      const category = String(payload.category || "Spor Salonu").trim();
      const description = String(payload.description || "").trim();
      const posterUrl = String(payload.posterUrl || "").trim();

      const id = payload.id || uid("vid");
      let sourceType = payload.sourceType || "url";
      let url = String(payload.url || "").trim();
      let embedUrl = String(payload.embedUrl || "").trim();
      let parsedOrientation = "";

      if (sourceType !== "file") {
        const parsed = this.parseVideoUrl(url);
        if (!parsed) {
          return {
            ok: false,
            message: "Geçerli bir MP4/WebM/MOV bağlantısı veya YouTube / Vimeo linki girin."
          };
        }
        sourceType = parsed.sourceType;
        url = parsed.url;
        embedUrl = parsed.embedUrl;
        parsedOrientation = parsed.orientation || "";
      }

      const width = Math.max(0, Number(payload.width) || 0);
      const height = Math.max(0, Number(payload.height) || 0);
      let orientation =
        payload.orientation === "portrait" || payload.orientation === "landscape"
          ? payload.orientation
          : "";
      if (!orientation) {
        if (width > 0 && height > 0) {
          orientation = height > width ? "portrait" : "landscape";
        } else if (parsedOrientation) {
          orientation = parsedOrientation;
        } else {
          orientation = "landscape";
        }
      }

      const video = {
        id,
        title,
        category,
        description,
        sourceType,
        url,
        embedUrl,
        posterUrl,
        mimeType: String(payload.mimeType || "video/mp4"),
        fileName: String(payload.fileName || ""),
        sizeBytes: Math.max(0, Number(payload.sizeBytes) || 0),
        width,
        height,
        orientation,
        duration: Math.max(0, Number(payload.duration) || 0),
        addedBy: String(payload.addedBy || "Yetkili"),
        addedRole: String(payload.addedRole || "reception"),
        createdAt: nowStampStr()
      };

      state.videos.unshift(video);
      save();
      return { ok: true, video };
    },

    updateVideoDimensions(videoId, width, height) {
      const v = state.videos.find((x) => x.id === videoId);
      const w = Math.max(0, Math.round(Number(width) || 0));
      const h = Math.max(0, Math.round(Number(height) || 0));
      if (!v || !w || !h) return null;
      const nextOrientation = h > w ? "portrait" : "landscape";
      if (v.width === w && v.height === h && v.orientation === nextOrientation) return v;
      v.width = w;
      v.height = h;
      v.orientation = nextOrientation;
      save();
      return v;
    },

    deleteVideo(videoId) {
      const idx = state.videos.findIndex((v) => v.id === videoId);
      if (idx === -1) return { ok: false, message: "Video bulunamadı." };
      const [removed] = state.videos.splice(idx, 1);
      save();
      return { ok: true, video: removed };
    },

    moveVideo(videoId, delta) {
      const idx = state.videos.findIndex((v) => v.id === videoId);
      if (idx === -1) return false;
      const targetIdx = idx + delta;
      if (targetIdx < 0 || targetIdx >= state.videos.length) return false;
      const item = state.videos.splice(idx, 1)[0];
      state.videos.splice(targetIdx, 0, item);
      save();
      return true;
    }
  };

  global.ApexStore = ApexStore;
})(window);
