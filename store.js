(function (global) {
  const STORAGE_KEY = "apex_gym_spa_store_v2";
  const LEGACY_KEY = "apex_gym_spa_store_v1";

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

  function nowTimeStr() {
    return new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  }

  function nowStampStr() {
    const d = new Date();
    return d.toLocaleDateString("tr-TR") + " " + nowTimeStr();
  }

  function daysRemaining(endDateISO) {
    if (!endDateISO) return -999;
    const today = new Date(todayISO() + "T00:00:00");
    const target = new Date(endDateISO + "T00:00:00");
    return Math.ceil((target - today) / (1000 * 60 * 60 * 24));
  }

  function uid(prefix) {
    return prefix + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function createSeedState() {
    return {
      members: [
        {
          id: "m1",
          code: "APX-1001",
          name: "Ahmet Karahan",
          phone: "0532 412 18 90",
          gym: {
            active: true,
            plan: "Apex Fit + PT",
            endDate: addDaysISO(42),
            ptSessions: 3,
            frozen: false
          },
          spa: {
            active: true,
            plan: "Spa + Masaj VIP",
            endDate: addDaysISO(28),
            massageSessions: 2,
            frozen: false
          },
          walletBalance: 1250,
          tabBalance: 0,
          creditLimit: 2000,
          lastCheckIn: "Bugün 09:40"
        },
        {
          id: "m2",
          code: "APX-1002",
          name: "Elif Yılmaz",
          phone: "0544 680 33 12",
          gym: {
            active: false,
            plan: "Yok",
            endDate: null,
            ptSessions: 0,
            frozen: false
          },
          spa: {
            active: true,
            plan: "Havuz & Termal + Masaj",
            endDate: addDaysISO(5),
            massageSessions: 2,
            frozen: false
          },
          walletBalance: 180,
          tabBalance: 265,
          creditLimit: 1500,
          lastCheckIn: "Bugün 11:15"
        },
        {
          id: "m3",
          code: "APX-1003",
          name: "Burak Kaya",
          phone: "0533 905 74 21",
          gym: {
            active: true,
            plan: "Apex Fit (Standart)",
            endDate: addDaysISO(27),
            ptSessions: 1,
            frozen: false
          },
          spa: {
            active: true,
            plan: "Spa + Masaj Paketi",
            endDate: addDaysISO(19),
            massageSessions: 4,
            frozen: false
          },
          walletBalance: 0,
          tabBalance: 415,
          creditLimit: 1500,
          lastCheckIn: "Bugün 13:20"
        },
        {
          id: "m4",
          code: "APX-1004",
          name: "Zeynep Demir",
          phone: "0505 318 49 62",
          gym: {
            active: true,
            plan: "Apex Fit (Standart)",
            endDate: addDaysISO(3),
            ptSessions: 0,
            frozen: false
          },
          spa: {
            active: false,
            plan: "Yok",
            endDate: null,
            massageSessions: 0,
            frozen: false
          },
          walletBalance: 450,
          tabBalance: 0,
          creditLimit: 1000,
          lastCheckIn: "Dün 19:05"
        },
        {
          id: "m5",
          code: "APX-1005",
          name: "Caner Özkan",
          phone: "0535 771 60 08",
          gym: {
            active: false,
            plan: "Yok",
            endDate: null,
            ptSessions: 0,
            frozen: false
          },
          spa: {
            active: true,
            plan: "Havuz & Termal (Sauna/Hamam)",
            endDate: addDaysISO(68),
            massageSessions: 1,
            frozen: false
          },
          walletBalance: 900,
          tabBalance: 140,
          creditLimit: 1500,
          lastCheckIn: "Dün 17:45"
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
          time: "Bugün 11:45",
          itemsSummary: "Yeşil Detoks Smoothie (x1), Iced Latte (x1)",
          amount: 265,
          method: "tab"
        },
        {
          id: "t2",
          memberId: "m3",
          memberName: "Burak Kaya",
          time: "Bugün 13:50",
          itemsSummary: "Whey Protein Shake (x2), Espresso / Americano (x1)",
          amount: 415,
          method: "tab"
        },
        {
          id: "t3",
          memberId: "m1",
          memberName: "Ahmet Karahan",
          time: "Bugün 10:15",
          itemsSummary: "İzotonik Spor İçeceği (x1)",
          amount: 85,
          method: "wallet"
        },
        {
          id: "t4",
          memberId: "m5",
          memberName: "Caner Özkan",
          time: "Dün 18:10",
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
          date: todayISO(),
          time: "15:00",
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
          date: todayISO(),
          time: "16:30",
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
          date: todayISO(),
          time: "18:00",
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
          date: todayISO(),
          time: "19:00",
          status: "Bekliyor",
          source: "Web Sitesi"
        }
      ],
      checkIns: [
        { id: "c1", memberId: "m1", memberName: "Ahmet Karahan", area: "Spor Salonu", time: "09:40" },
        { id: "c2", memberId: "m2", memberName: "Elif Yılmaz", area: "Spa & Havuz", time: "11:15" },
        { id: "c3", memberId: "m3", memberName: "Burak Kaya", area: "Spor Salonu", time: "13:20" }
      ],
      dailyCheckInBase: 42
    };
  }

  function normalizeMember(m) {
    if (m.gym && m.spa) return m;
    // Migrate v1 member record safely
    const pkg = String(m.packageName || "");
    const hasSpa = pkg.includes("Spa") || pkg.includes("Aqua") || pkg.includes("VIP");
    const hasGym = pkg.includes("Fit") || pkg.includes("Aqua") || pkg.includes("VIP") || !hasSpa;
    return {
      id: m.id,
      code: m.code,
      name: m.name,
      phone: m.phone,
      gym: {
        active: hasGym,
        plan: hasGym ? (pkg.includes("VIP") ? "Apex Fit + PT" : "Apex Fit (Standart)") : "Yok",
        endDate: hasGym ? m.endDate : null,
        ptSessions: hasGym && pkg.includes("VIP") ? 1 : 0,
        frozen: Boolean(m.frozen)
      },
      spa: {
        active: hasSpa,
        plan: hasSpa ? (pkg.includes("VIP") ? "Spa + Masaj VIP" : "Havuz & Termal") : "Yok",
        endDate: hasSpa ? m.endDate : null,
        massageSessions: hasSpa ? Number(m.sessionsLeft || 0) : 0,
        frozen: Boolean(m.frozen)
      },
      walletBalance: Number(m.walletBalance || 0),
      tabBalance: Number(m.tabBalance || 0),
      creditLimit: Number(m.creditLimit || 1500),
      lastCheckIn: m.lastCheckIn || "Henüz giriş yok"
    };
  }

  function normalizeState(parsed) {
    if (!parsed || !Array.isArray(parsed.members)) return createSeedState();
    parsed.members = parsed.members.map(normalizeMember);
    parsed.products = Array.isArray(parsed.products) ? parsed.products : createSeedState().products;
    parsed.transactions = Array.isArray(parsed.transactions) ? parsed.transactions : [];
    parsed.appointments = Array.isArray(parsed.appointments) ? parsed.appointments : [];
    parsed.checkIns = Array.isArray(parsed.checkIns) ? parsed.checkIns : [];
    parsed.dailyCheckInBase = Number(parsed.dailyCheckInBase || 0);
    return parsed;
  }

  function loadState() {
    try {
      const rawV2 = localStorage.getItem(STORAGE_KEY);
      if (rawV2) return normalizeState(JSON.parse(rawV2));
      const rawV1 = localStorage.getItem(LEGACY_KEY);
      if (rawV1) {
        const migrated = normalizeState(JSON.parse(rawV1));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
      const seed = createSeedState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    } catch (err) {
      return createSeedState();
    }
  }

  let state = loadState();

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      // Ignore quota errors
    }
  }

  function nextMemberCode() {
    let maxNum = 1000;
    state.members.forEach((m) => {
      const n = parseInt(String(m.code || "").replace("APX-", ""), 10);
      if (!isNaN(n) && n > maxNum) maxNum = n;
    });
    return "APX-" + (maxNum + 1);
  }

  const ApexStore = {
    getState() {
      return state;
    },
    todayISO,
    daysRemaining,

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

    addMember(payload) {
      const gymActive = Boolean(payload.gymActive);
      const spaActive = Boolean(payload.spaActive);
      if (!gymActive && !spaActive) {
        return { ok: false, message: "En az Spor Salonu veya Spa & Havuz üyeliğinden birini seçmelisiniz." };
      }

      const member = {
        id: uid("m"),
        code: nextMemberCode(),
        name: payload.name.trim(),
        phone: payload.phone.trim(),
        gym: {
          active: gymActive,
          plan: gymActive ? payload.gymPlan : "Yok",
          endDate: gymActive ? addDaysISO(Number(payload.gymDays) || 30) : null,
          ptSessions: gymActive ? Number(payload.ptSessions) || 0 : 0,
          frozen: false
        },
        spa: {
          active: spaActive,
          plan: spaActive ? payload.spaPlan : "Yok",
          endDate: spaActive ? addDaysISO(Number(payload.spaDays) || 30) : null,
          massageSessions: spaActive ? Number(payload.massageSessions) || 0 : 0,
          frozen: false
        },
        walletBalance: Number(payload.walletBalance) || 0,
        tabBalance: 0,
        creditLimit: Number(payload.creditLimit) || 1500,
        lastCheckIn: "Henüz giriş yok"
      };
      state.members.unshift(member);
      save();
      return { ok: true, member };
    },

    checkInMember(memberId, area) {
      const m = state.members.find((x) => x.id === memberId);
      if (!m) return { ok: false, message: "Üye bulunamadı." };

      const targetArea = area || (m.gym.active ? "Spor Salonu" : "Spa & Havuz");

      if (targetArea === "Spor Salonu") {
        if (!m.gym.active) return { ok: false, message: `${m.name} için Spor Salonu üyeliği kayıtlı değil!` };
        if (m.gym.frozen) return { ok: false, message: "Spor Salonu üyeliği dondurulmuş." };
        if (daysRemaining(m.gym.endDate) < 0) return { ok: false, message: "Spor Salonu üyelik süresi dolmuş!" };
      } else if (targetArea === "Spa & Havuz") {
        if (!m.spa.active) return { ok: false, message: `${m.name} için Spa & Havuz üyeliği kayıtlı değil!` };
        if (m.spa.frozen) return { ok: false, message: "Spa & Havuz üyeliği dondurulmuş." };
        if (daysRemaining(m.spa.endDate) < 0) return { ok: false, message: "Spa & Havuz üyelik süresi dolmuş!" };
      }

      const t = nowTimeStr();
      m.lastCheckIn = "Bugün " + t + " (" + targetArea + ")";
      state.checkIns.unshift({
        id: uid("c"),
        memberId: m.id,
        memberName: m.name,
        area: targetArea,
        time: t
      });
      save();
      return { ok: true, member: m, area: targetArea };
    },

    useTrackSession(memberId, trackName) {
      const m = state.members.find((x) => x.id === memberId);
      if (!m) return false;
      if (trackName === "gym") {
        if (!m.gym.active || m.gym.ptSessions <= 0) return false;
        m.gym.ptSessions -= 1;
      } else {
        if (!m.spa.active || m.spa.massageSessions <= 0) return false;
        m.spa.massageSessions -= 1;
      }
      save();
      return true;
    },

    extendTrack(memberId, trackName, extraDays, extraSessions, defaultPlan) {
      const m = state.members.find((x) => x.id === memberId);
      if (!m) return false;
      const track = m[trackName];
      if (!track.active) {
        track.active = true;
        track.plan = defaultPlan;
        track.frozen = false;
        track.endDate = addDaysISO(Number(extraDays || 30));
      } else {
        const base =
          daysRemaining(track.endDate) > 0
            ? new Date(track.endDate + "T00:00:00")
            : new Date(todayISO() + "T00:00:00");
        base.setDate(base.getDate() + Number(extraDays || 30));
        track.endDate = toLocalISO(base);
      }
      if (trackName === "gym") track.ptSessions += Number(extraSessions || 0);
      else track.massageSessions += Number(extraSessions || 0);
      save();
      return true;
    },

    toggleTrackFreeze(memberId, trackName) {
      const m = state.members.find((x) => x.id === memberId);
      if (!m || !m[trackName].active) return false;
      m[trackName].frozen = !m[trackName].frozen;
      save();
      return true;
    },

    addProduct(category, name, price) {
      const prod = {
        id: uid("p"),
        category: category.trim() || "Vitamin Bar",
        name: name.trim(),
        price: Number(price)
      };
      state.products.push(prod);
      save();
      return prod;
    },

    chargeOrder(memberId, cartItems, paymentMethod) {
      if (!cartItems.length) return { ok: false, message: "Sepet boş." };
      const total = cartItems.reduce((sum, item) => sum + item.price * item.qty, 0);
      const summary = cartItems.map((i) => `${i.name} (x${i.qty})`).join(", ");

      const member = memberId ? state.members.find((m) => m.id === memberId) : null;

      if ((paymentMethod === "tab" || paymentMethod === "wallet") && !member) {
        return { ok: false, message: "Hesaba eklemek veya cüzdandan düşmek için üye seçmelisiniz." };
      }

      if (paymentMethod === "tab") {
        if (member.tabBalance + total > member.creditLimit) {
          return {
            ok: false,
            message: `${member.name} için açık hesap limiti (${member.creditLimit} TL) aşılıyor!`
          };
        }
        member.tabBalance += total;
      } else if (paymentMethod === "wallet") {
        if (member.walletBalance < total) {
          return {
            ok: false,
            message: `${member.name} cüzdan bakiyesi yetersiz (Mevcut: ${member.walletBalance} TL).`
          };
        }
        member.walletBalance -= total;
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
      save();
      return { ok: true, total };
    },

    settleTab(memberId, payAmount) {
      const m = state.members.find((x) => x.id === memberId);
      if (!m || m.tabBalance <= 0) return { ok: false, message: "Açık hesap borcu yok." };
      const amount = Math.min(m.tabBalance, Number(payAmount) || m.tabBalance);
      m.tabBalance -= amount;
      state.transactions.unshift({
        id: uid("t"),
        memberId: m.id,
        memberName: m.name,
        time: nowStampStr(),
        itemsSummary: "Açık Hesap Tahsilatı",
        amount,
        method: "payment"
      });
      save();
      return { ok: true, amount };
    },

    topUpWallet(memberId, amount) {
      const m = state.members.find((x) => x.id === memberId);
      const val = Number(amount);
      if (!m || !val || val <= 0) return { ok: false, message: "Geçerli bir tutar girin." };
      m.walletBalance += val;
      state.transactions.unshift({
        id: uid("t"),
        memberId: m.id,
        memberName: m.name,
        time: nowStampStr(),
        itemsSummary: "Üye Cüzdan Bakiye Yükleme",
        amount: val,
        method: "topup"
      });
      save();
      return { ok: true, walletBalance: m.walletBalance };
    },

    createAppointment(payload) {
      const activeAtSlot = state.appointments.filter(
        (a) => a.status !== "İptal" && a.date === payload.date && a.time === payload.time
      );

      let chosenRoom = payload.room;
      let chosenStaff = payload.staff || "İlk Müsait";

      // If web visitor picked "İlk Müsait", auto-find a free Spa room if applicable
      if (chosenStaff === "İlk Müsait" && chosenRoom.startsWith("Spa Oda")) {
        const spaRooms = ["Spa Oda 1", "Spa Oda 2", "Spa Oda 3 (VIP)"];
        const freeRoom = spaRooms.find((r) => !activeAtSlot.some((a) => a.room === r));
        if (!freeRoom) {
          return { ok: false, message: `${payload.date} ${payload.time} saatinde tüm Spa masaj odaları dolu.` };
        }
        chosenRoom = freeRoom;
      } else {
        const conflict = activeAtSlot.find(
          (a) =>
            (chosenRoom && a.room === chosenRoom) ||
            (chosenStaff !== "İlk Müsait" && a.staff === chosenStaff)
        );
        if (conflict) {
          return {
            ok: false,
            message: `Çakışma: ${payload.date} ${payload.time} saatinde ${conflict.room} / ${conflict.staff} dolu.`
          };
        }
      }

      const appt = {
        id: uid("a"),
        memberId: payload.memberId || null,
        customerName: payload.customerName.trim(),
        phone: payload.phone.trim(),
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
      const q = (query || "").trim().toLowerCase();
      if (!q) return null;
      return (
        state.members.find(
          (m) =>
            m.code.toLowerCase() === q ||
            m.phone.replace(/\s+/g, "").includes(q.replace(/\s+/g, "")) ||
            m.name.toLowerCase().includes(q)
        ) || null
      );
    },

    getAnalytics() {
      const sales = state.transactions.filter(
        (t) => t.method === "tab" || t.method === "wallet" || t.method === "cash"
      );
      const totalBarSales = sales.reduce((s, t) => s + t.amount, 0);
      const tabSales = sales.filter((t) => t.method === "tab").reduce((s, t) => s + t.amount, 0);
      const walletSales = sales.filter((t) => t.method === "wallet").reduce((s, t) => s + t.amount, 0);
      const cashSales = sales.filter((t) => t.method === "cash").reduce((s, t) => s + t.amount, 0);

      let gymOnly = 0;
      let spaOnly = 0;
      let bothCount = 0;
      state.members.forEach((m) => {
        if (m.gym.active && m.spa.active) bothCount += 1;
        else if (m.gym.active) gymOnly += 1;
        else if (m.spa.active) spaOnly += 1;
      });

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
        memberCount: state.members.length
      };
    }
  };

  global.ApexStore = ApexStore;
})(window);
