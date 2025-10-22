/* =========================
   script.js - VERSI FINAL (SINGLE PAGE DENGAN TAB)
   Perbaikan: renderGameRecords() & renderMyHistory() disesuaikan
   ========================= */

(() => {
  'use strict';

  /* -------------------
     Quick DOM helpers
     ------------------- */
  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));

  /* -------------------
     DOM elements (match index.html)
     ------------------- */
  const authContainer = $('#auth-container');
  const appContainer = $('#app-container');
  const saldoDisplay = $('#saldoDisplay');

  const modeButtons = $$('.mode');
  const periodCodeEl = $('#periodCode');
  const countdownEl = $('#countdown');
  const resultNumberEl = $('#result-number');

  const gameRecordsList = $('#game-records-list');
  const trendTableEl = $('#trend-table');
  const myHistoryList = $('#myHistoryList');

  const betPopup = $('#bet-popup');
  const betPopupContent = betPopup ? betPopup.querySelector('.popup-content') : null;
  const betPopupTitle = $('#bet-popup-title');
  const presets = betPopup ? betPopup.querySelectorAll('.preset') : [];
  const qtyInput = $('#qty-input');
  const qtyMinusBtn = $('#qty-minus');
  const qtyPlusBtn = $('#qty-plus');
  const totalDisplay = $('#total-display');
  const placeBetBtn = $('#place-bet-btn');
  const cancelBetBtn = $('#cancel-bet-btn');

  const multQuickBtns = $$('.mult-quick');
  const acakBtn = $('#acak-btn');

  const alertPopup = $('#alert-popup');
  const alertMessage = $('#alert-message');
  const closeAlertBtn = $('#close-alert-btn') || $('#close-alert') || null;

  const accountSelector = $('#account-selector');
  const resetSaldoBtn = $('#reset-saldo-btn');

  const maintenancePopup = $('#maintenance-popup');
  const closeMaintenanceBtn = $('#close-maintenance-btn');

  /* -------------------
     State
     ------------------- */
  let currentMode = '30s';
  let currentAccountType = 'demo';
  let saldoDemo = 500000;
  let betHistory = { demo: [], real: [] };
  let currentBet = { type: null, amount: 0, number: null, color: null, choice: null, mult: 1, mode: currentMode, placedAt: null };
  let currentMultiplier = 2;

  const DURATION_MAP = { '30s': 30, '1m': 60, '3m': 180, '5m': 300, '10m': 600 };
  const modes = ['30s','1m','3m','5m','10m'];
  const modeState = {};
  modes.forEach(m => {
    modeState[m] = {
      duration: DURATION_MAP[m],
      nextTs: null,
      secondsRemaining: 0,
      lastPeriodKey: null,
      gameHistory: [], 
      trendData: Array(10).fill(0), 
      trendMeta: { minggu: null, bulan: null, tahun: null },
      intervalId: null
    };
  });

  /* -------------------
     Utilities
     ------------------- */

  function formatRupiah(num) {
    num = Number(num) || 0;
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(num);
  }

  function getWeekNumber(d) {
    d = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(),0,1));
    return Math.ceil((((d - yearStart) / 86400000) + 1)/7);
  }

  function showAlert(msg) {
    if (alertPopup && alertMessage) {
      alertMessage.textContent = msg;
      alertPopup.style.display = 'flex';
      if (closeAlertBtn) closeAlertBtn.focus();
    } else {
      try { alert(msg); } catch(e) { console.log('ALERT', msg); }
    }
  }
  if (closeAlertBtn) closeAlertBtn.addEventListener('click', () => { if (alertPopup) alertPopup.style.display = 'none'; });
  if (closeMaintenanceBtn) closeMaintenanceBtn.addEventListener('click', () => { if (maintenancePopup) maintenancePopup.style.display = 'none'; });

  /* =========================
     Toast Notifikasi — DURASI 3 DETIK
     Memakai elemen yang dibuat dinamis dan efek fade.
     ========================= */
  function toast(msg, kind='info', ms=3000) {
    const el = document.createElement('div');
    el.className = 'wingo-toast';
    el.style.position = 'fixed';
    el.style.left = '50%';
    el.style.transform = 'translateX(-50%)';
    el.style.top = '12%';
    el.style.zIndex = 3000;
    el.style.padding = '8px 12px';
    el.style.borderRadius = '8px';
    el.style.fontWeight = '700';
    el.style.color = '#fff';
    el.style.boxShadow = '0 8px 26px rgba(0,0,0,0.12)';
    el.style.transition = 'opacity 0.4s ease, transform 0.2s ease';
    el.style.opacity = '0';
    // color variants
    if (kind === 'win') el.style.background = 'linear-gradient(90deg,#16a34a,#22c55e)';
    else if (kind === 'lose') el.style.background = 'linear-gradient(90deg,#ef4444,#f97316)';
    else el.style.background = '#111827';
    el.textContent = msg;
    document.body.appendChild(el);
    // trigger fade-in
    requestAnimationFrame(() => {
      el.style.opacity = '1';
      el.style.transform = 'translateX(-50%) translateY(0)';
    });
    // fade-out then remove
    setTimeout(()=> { el.style.opacity = '0'; }, ms - 500);
    setTimeout(()=> { try { el.remove(); } catch(e){} }, ms);
  }

  /* -------------------
     Persistence & Mode/History Logic
     ------------------- */

  function persistModeData(mode) {
    try {
      localStorage.setItem(`wingo_trendData_v3_${mode}`, JSON.stringify(modeState[mode].trendData));
      localStorage.setItem(`wingo_history_v3_${mode}`, JSON.stringify(modeState[mode].gameHistory));
      localStorage.setItem(`wingo_trendMeta_v3_${mode}`, JSON.stringify(modeState[mode].trendMeta));
    } catch(e){ console.warn('persistModeData', e); }
  }
  function loadModeData(mode) {
    try {
      const td = JSON.parse(localStorage.getItem(`wingo_trendData_v3_${mode}`) || 'null');
      const gh = JSON.parse(localStorage.getItem(`wingo_history_v3_${mode}`) || 'null');
      const tm = JSON.parse(localStorage.getItem(`wingo_trendMeta_v3_${mode}`) || 'null');
      if (Array.isArray(td) && td.length===10) modeState[mode].trendData = td;
      if (Array.isArray(gh)) modeState[mode].gameHistory = gh;
      if (tm) modeState[mode].trendMeta = tm;
    } catch(e){ console.warn('loadModeData', e); }
  }
  modes.forEach(m => loadModeData(m));

  function saveBetHistoryToLocalStorage() {
    try { localStorage.setItem('wingo_betHistory_v3', JSON.stringify(betHistory)); } catch(e){ console.warn(e); }
  }
  function loadBetHistoryFromLocalStorage() {
    try {
      const raw = JSON.parse(localStorage.getItem('wingo_betHistory_v3') || '{}');
      if (raw.demo) betHistory.demo = raw.demo;
      if (raw.real) betHistory.real = raw.real;
    } catch(e){ console.warn(e); }
  }
  loadBetHistoryFromLocalStorage();


  // Logika untuk periode (20251022073324)
  function makePeriodKeyFromTs(ts) {
    const d = new Date(ts);
    const year = d.getFullYear();
    const month = String(d.getMonth()+1).padStart(2,'0');
    const date = String(d.getDate()).padStart(2,'0');
    const hour = String(d.getHours()).padStart(2,'0');
    const minute = String(d.getMinutes()).padStart(2,'0');
    const second = String(d.getSeconds()).padStart(2,'0'); // Menambahkan detik

    // Format: YYYYMMDDHHMMSS
    return `${year}${month}${date}${hour}${minute}${second}`;
  }

  function getNextTriggerForMode(mode) {
    const dur = DURATION_MAP[mode];
    const now = Date.now();
    const nowSec = Math.floor(now / 1000);
    const nextMultiple = Math.ceil((nowSec + 1) / dur) * dur;
    const nextTs = nextMultiple * 1000;
    const secondsRemaining = Math.max(0, Math.ceil((nextTs - now) / 1000));
    return { nextTs, secondsRemaining };
  }

  function startMode(mode) {
    const state = modeState[mode];
    if (state.intervalId) return;
    const { nextTs, secondsRemaining } = getNextTriggerForMode(mode);
    state.nextTs = nextTs;
    state.secondsRemaining = secondsRemaining;

    state.intervalId = setInterval(() => {
      const now = Date.now();
      state.secondsRemaining = Math.max(0, Math.ceil((state.nextTs - now) / 1000));
      if (state.secondsRemaining <= 0) {
        // Di sini kita menggunakan waktu dari nextTs yang sudah dihitung sebelumnya, yang akan menjadi periode hasil.
        const periodKey = makePeriodKeyFromTs(state.nextTs);
        if (periodKey !== state.lastPeriodKey) {
          state.lastPeriodKey = periodKey;
          handleModePeriodEnd(mode, state.nextTs);
        }
        const next = getNextTriggerForMode(mode);
        state.nextTs = next.nextTs;
        state.secondsRemaining = next.secondsRemaining;
      }
      if (currentMode === mode) renderCountdownUI();
    }, 1000);
  }

  function startAllModes() { modes.forEach(m => startMode(m)); }

  function handleModePeriodEnd(mode, scheduledTs) {
    const state = modeState[mode];
    const winningNumber = Math.floor(Math.random() * 10);
    const resultColor = (winningNumber === 0 || winningNumber === 5) ? 'purple' : (winningNumber % 2 !== 0 ? 'green' : 'red');
    const resultSize = winningNumber >= 5 ? 'Besar' : 'Kecil';
    const periodKey = makePeriodKeyFromTs(scheduledTs); // Periode menggunakan waktu hasil

    const periodResult = { period: periodKey, number: winningNumber, size: resultSize, color: resultColor, timestamp: scheduledTs };
    state.gameHistory.unshift(periodResult);
    if (state.gameHistory.length > 200) state.gameHistory.pop();
    state.trendData[winningNumber] = (state.trendData[winningNumber] || 0) + 1;
    state.trendMeta = { minggu: getWeekNumber(new Date()), bulan: new Date().getMonth()+1, tahun: new Date().getFullYear() };
    persistModeData(mode);

    resolveBetsForMode(mode, winningNumber, periodKey);

    if (currentMode === mode) {
      if (resultNumberEl) {
        resultNumberEl.classList?.add('flip');
        setTimeout(()=> {
          resultNumberEl.textContent = winningNumber;
          resultNumberEl.style.color = `var(--${resultColor})`;
        }, 160);
        setTimeout(()=> resultNumberEl.classList?.remove('flip'), 700);
      }
      if (periodCodeEl) periodCodeEl.textContent = periodKey; // Menampilkan periode penuh
      renderGameRecords();
      renderTrendUI();
    }
  }

  function resolveBetsForMode(mode, resultNumber, periodKey) {
    ['demo','real'].forEach(accountType => {
      const list = betHistory[accountType] || [];
      list.forEach(bet => {
        if (bet.resolved) return;
        // Cek apakah periode taruhan sesuai dengan periode hasil saat ini
        if (bet.mode !== mode) return;

        let isWin = false;
        if (bet.type === 'number' && Number(bet.number) === resultNumber) isWin = true;
        if (bet.type === 'color' && bet.color && (String(bet.color).toLowerCase() === getColorNameByNumber(resultNumber))) isWin = true;
        if (bet.type === 'bs' && ( (resultNumber >= 5 ? 'BESAR' : 'KECIL') === bet.choice )) isWin = true;

        bet.resolved = true;
        bet.resultNumber = resultNumber;
        bet.period = periodKey;
        bet.timeResolved = new Date().toLocaleString();

        if (isWin) {
          // === LOGIKA PENDAPATAN (MODAL + 80% PROFIT) ===
          const profit = Math.floor(Number(bet.amount || 0) * 0.8); // Ini "pendapatan" (profit 80%)
          const totalReceived = Number(bet.amount || 0) + profit; // Ini total yg diterima (modal + profit)

          if (accountType === 'demo') {
            saldoDemo += totalReceived; // Kembalikan modal + profitnya
          }

          bet.status = 'win';
          bet.winnings = profit; // Simpan profitnya untuk ditampilkan di riwayat
          saveBetHistoryToLocalStorage();

          if (accountType === currentAccountType) {
            // Tampilkan total yang diterima di toast
            toast(`🎉 Selamat kamu menang di mode ${mode}! +${formatRupiah(totalReceived)}`, 'win', 3000);
          }
        } else {
          bet.status = 'lose';
          bet.winnings = 0;
          saveBetHistoryToLocalStorage();

          if (accountType === currentAccountType) {
            toast(`😢 Kamu kalah di mode ${mode}.`, 'lose', 3000);
          }
        }
      });
    });

    updateSaldoDisplay();
    renderMyHistory();
  }

  function getColorNameByNumber(n) {
    n = Number(n);
    if (n === 0 || n === 5) return 'ungu';
    return (n % 2 === 1) ? 'hijau' : 'merah';
  }

  // Tampilan hasil (Kolom: Periode, Nomor(bola), Ukuran, Warna)
  function renderGameRecords() {
    if (!gameRecordsList) return;
    gameRecordsList.innerHTML = '';
    const history = modeState[currentMode].gameHistory || [];
    gameRecordsList.style.maxHeight = `${Math.min(window.innerHeight * 0.45, 440)}px`;
    gameRecordsList.style.overflowY = 'auto';

    // Tampilkan semua entry (baru -> lama). Kita batasi di UI ini bila perlu.
    (history.slice(0, 200)).forEach(rec => {
      const item = document.createElement('div');
      item.className = 'hasil-list-item';

      // warna variabel (menjaga konsistensi theme)
      const colorVar = rec.color === 'green' ? 'var(--green)' : (rec.color === 'red' ? 'var(--red)' : 'var(--purple)');

      // Struktur kolom: Periode | Bola (angka berwarna) | Ukuran | Warna (teks)
      item.innerHTML = `
        <span>${rec.period || '-'}</span>
        <span style="display:flex;align-items:center;justify-content:center;">
          <div class="num-ball" style="background:${colorVar}; width:36px; height:36px; font-size:18px;">${rec.number}</div>
        </span>
        <span>${rec.size}</span>
        <span style="text-transform:capitalize; font-weight:700; color:${colorVar};">${rec.color}</span>
      `;
      gameRecordsList.appendChild(item);
    });
  }

  // TAMPILAN TREND (Bola 0-4 atas, 5-9 bawah)
  function renderTrendUI() {
    if (!trendTableEl) return;
    const state = modeState[currentMode];

    // Helper function to get color class for ball
    const getBallColorClass = (n) => {
        n = Number(n);
        if (n === 0 || n === 5) return 'purple';
        return (n % 2 === 1) ? 'green' : 'red';
    };

    let row1Html = '';
    for (let i = 0; i <= 4; i++) {
        row1Html += `
            <div class="trend-item">
                <div class="trend-ball ball-${getBallColorClass(i)}">${i}</div>
                <div class="trend-count">${state.trendData[i] || 0}</div>
            </div>
        `;
    }

    let row2Html = '';
    for (let i = 5; i <= 9; i++) {
        row2Html += `
            <div class="trend-item">
                <div class="trend-ball ball-${getBallColorClass(i)}">${i}</div>
                <div class="trend-count">${state.trendData[i] || 0}</div>
            </div>
        `;
    }

    const meta = `<div class="trend-meta">
        <span>Minggu: ${state.trendMeta?.minggu || getWeekNumber(new Date())}</span>
        <span>Bulan: ${state.trendMeta?.bulan || new Date().getMonth()+1}</span>
        <span>Tahun: ${state.trendMeta?.tahun || new Date().getFullYear()}</span>
    </div>`;

    trendTableEl.innerHTML = `
        <div class="trend-grid">
            <div class="trend-row">${row1Html}</div>
            <div class="trend-row">${row2Html}</div>
        </div>
        ${meta}
    `;
  }


// TAMPILAN RIWAYAT SAYA (Kolom: Periode, Taruhan(bola/warna/ukuran), Jumlah(Rp), Status(teks))
function renderMyHistory() {
  if (!myHistoryList) return;
  const combined = (betHistory[currentAccountType] || [])
    .sort((a, b) => {
      const da = new Date(a.placedAt || 0);
      const db = new Date(b.placedAt || 0);
      return db - da;
    })
    .slice(0, 10);

  if (!combined.length) {
    myHistoryList.innerHTML = `<div class="no-history-message">Belum ada riwayat taruhan di ${currentAccountType === 'demo' ? 'Akun Demo' : 'Akun Real'}.</div>`;
    return;
  }

  myHistoryList.style.maxHeight = `${Math.min(window.innerHeight * 0.45, 440)}px`;
  myHistoryList.style.overflowY = 'auto';
  myHistoryList.innerHTML = '';

  combined.forEach(bet => {
    const statusColor = bet.status === 'win' ? 'var(--green)' : (bet.status === 'lose' ? 'var(--red)' : '#6b7280');
    const statusText = bet.status === 'win'
      ? `WIN (+${formatRupiah(bet.winnings || 0)})`
      : (bet.status === 'lose' ? 'LOSE' : 'PENDING');

    let taruhanHTML = '';
    if (bet.type === 'number') {
      const n = bet.number;
      const colorClass = (n == 0 || n == 5) ? 'purple' : (n % 2 === 1 ? 'green' : 'red');
      const colorVar = colorClass === 'green' ? 'var(--green)' : (colorClass === 'red' ? 'var(--red)' : 'var(--purple)');
      taruhanHTML = `
        <div style="display:flex;align-items:center;justify-content:center;">
          <div class="num-ball small-ball" style="background:${colorVar};">${n}</div>
        </div>`;
    } else if (bet.type === 'color') {
      const colorName = String(bet.color).toLowerCase();
      const colorClass = colorName.replace('ungu','purple').replace('hijau','green').replace('merah','red');
      taruhanHTML = `<div class="color-box" style="background:var(--${colorClass});color:#fff;font-weight:700;padding:3px 8px;border-radius:6px;font-size:12px;">${bet.color}</div>`;
    } else { // besar/kecil
      const isBig = bet.choice === 'BESAR';
      const c = isBig ? 'blue' : 'yellow';
      const label = isBig ? 'Besar' : 'Kecil';
      taruhanHTML = `<div class="color-box" style="background:var(--${c});color:#fff;font-weight:700;padding:3px 8px;border-radius:6px;font-size:12px;">${label}</div>`;
    }

    const item = document.createElement('div');
    item.className = 'hasil-list-item small-font';
    item.innerHTML = `
      <span>${bet.period || '-'}</span>
      <span style="display:flex;align-items:center;justify-content:center;">${taruhanHTML}</span>
      <span>${formatRupiah(bet.amount || 0)}</span>
      <span style="color:${statusColor};font-weight:700;">${statusText}</span>
    `;
    myHistoryList.appendChild(item);
  });
}

  function renderCountdownUI() {
    const state = modeState[currentMode];
    const secs = state.secondsRemaining || 0;
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    if (countdownEl) countdownEl.innerHTML = `<span class="flip-card">${String(m).padStart(2,'0')}</span>:<span class="flip-card">${String(s).padStart(2,'0')}</span>`;
    if (periodCodeEl) periodCodeEl.textContent = getModeNextPeriodCode(currentMode); // Periode menampilkan periode yang akan datang
  }

  function getModeNextPeriodCode(mode) {
    const nextTrigger = getNextTriggerForMode(mode);
    return makePeriodKeyFromTs(nextTrigger.nextTs);
  }

  /* -------------------
     Multiplier, Popup, & Events Logic (tetap seperti semula)
     ------------------- */

  function ensurePopupMultButtons() {
    let container = betPopup ? betPopup.querySelector('.mult-container') : null;
    if (!container) return;

    const existing = container.querySelectorAll('.multpopup');
    if (existing.length >= 10) {
      container.querySelectorAll('.multpopup').forEach(mp => mp.classList.toggle('active', Number(mp.dataset.m) === currentMultiplier));
      multQuickBtns.forEach(b => b.classList.toggle('active', Number(b.dataset.m) === currentMultiplier));
      return;
    }

    container.innerHTML = '';

    const group1 = document.createElement('div');
    group1.className = 'mult-group x1-x5 popup-group';
    const group2 = document.createElement('div');
    group2.className = 'mult-group x6-x10 popup-group';

    for (let i = 1; i <= 10; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'multpopup';
      btn.dataset.m = String(i);
      btn.textContent = `X${i}`;
      if (i <= 5) group1.appendChild(btn);
      else group2.appendChild(btn);
    }

    container.appendChild(group1);
    container.appendChild(group2);

    container.querySelectorAll('.multpopup').forEach(mp => mp.classList.toggle('active', Number(mp.dataset.m) === currentMultiplier));
    multQuickBtns.forEach(b => b.classList.toggle('active', Number(b.dataset.m) === currentMultiplier));
  }

  function syncMultiplierUI(m) {
    currentMultiplier = Number(m) || 1;
    document.querySelectorAll('.multpopup').forEach(mp => mp.classList.toggle('active', Number(mp.dataset.m) === currentMultiplier));
    multQuickBtns.forEach(b => b.classList.toggle('active', Number(b.dataset.m) === currentMultiplier));
    if (currentBet) currentBet.mult = currentMultiplier;
    updateTotalInPopup();
  }

  document.addEventListener('click', e => {
    const t = e.target;
    if (!t) return;
    if (t.classList && (t.classList.contains('multpopup') || t.classList.contains('mult-quick'))) {
      syncMultiplierUI(Number(t.dataset.m || 1));
    }
  });

  function updateTotalInPopup() {
    if (!qtyInput || !totalDisplay) return;

    const presetEl = betPopup ? betPopup.querySelector('.preset.active') : null;
    const presetVal = presetEl ? Number(presetEl.dataset.value || 0) : 0;

    const qtyAmt = Math.max(1, Number(qtyInput.value || 1));
    const mult = Number(currentMultiplier || 1);

    const baseAmount = presetVal || 1000;
    const total = (baseAmount * qtyAmt) * mult;

    totalDisplay.textContent = formatRupiah(total);
    currentBet.amount = total;
    currentBet.mult = mult;
  }

  if (qtyMinusBtn) qtyMinusBtn.addEventListener('click', () => {
    if (!qtyInput) return;
    qtyInput.value = Math.max(1, Number(qtyInput.value || 1) - 1);
    updateTotalInPopup();
  });
  if (qtyPlusBtn) qtyPlusBtn.addEventListener('click', () => {
    if (!qtyInput) return;
    qtyInput.value = Math.max(1, Number(qtyInput.value || 1) + 1);
    updateTotalInPopup();
  });
  if (qtyInput) {
    qtyInput.addEventListener('input', () => {
      if (qtyInput.value === '' || Number(qtyInput.value) < 1) qtyInput.value = 1;
      updateTotalInPopup();
    });
  }

  if (betPopup) {
    betPopup.addEventListener('click', e => {
      const t = e.target;
      if (!t) return;
      if (t.classList && t.classList.contains('preset')) {
        betPopup.querySelectorAll('.preset').forEach(p => p.classList.remove('active'));
        t.classList.add('active');
        if (qtyInput) qtyInput.value = 1;
        updateTotalInPopup();
      }
    });
  }

  function openBetPopupFromButton(el) {
    if (!betPopup) return;
    if (currentAccountType === 'real') { showAlert('Mode Akun Real sedang dalam maintenance.'); return; }

    const numAttr = el?.dataset?.num;
    const betTypeAttr = el?.dataset?.betType || el?.getAttribute('data-bet-type');
    const colorTheme = el?.dataset?.colorTheme || el?.dataset?.color || null;

    if (typeof numAttr !== 'undefined') {
      const n = Number(numAttr);
      currentBet = { type: 'number', number: n, mult: currentMultiplier, amount: 0, mode: currentMode, placedAt: null };
      if (betPopupTitle) betPopupTitle.textContent = `Taruhan Angka ${n}`;
    } else if (betTypeAttr) {
      if (betTypeAttr === 'BESAR' || betTypeAttr === 'KECIL') {
        currentBet = { type: 'bs', choice: betTypeAttr, mult: currentMultiplier, amount: 0, mode: currentMode, placedAt: null };
        if (betPopupTitle) betPopupTitle.textContent = `Taruhan ${betTypeAttr}`;
      } else { 
        currentBet = { type: 'color', color: betTypeAttr, mult: currentMultiplier, amount: 0, mode: currentMode, placedAt: null };
        if (betPopupTitle) betPopupTitle.textContent = `Taruhan Warna ${betTypeAttr}`;
      }
    } else {
      currentBet = { type: null, amount: 0, mult: currentMultiplier, mode: currentMode, placedAt: null };
      if (betPopupTitle) betPopupTitle.textContent = 'Pasang Taruhan';
    }

    if (betPopupContent) {
      betPopupContent.classList.remove('theme-green','theme-red','theme-purple','theme-blue','theme-yellow');
      if (colorTheme) betPopupContent.classList.add(`theme-${colorTheme}`);
    }

    presets.forEach((p,i) => p.classList.toggle('active', i === 0));
    if (qtyInput) qtyInput.value = 1;

    ensurePopupMultButtons();
    syncMultiplierUI(currentMultiplier);
    updateTotalInPopup();

    betPopup.style.display = 'flex';
    setTimeout(()=> { if (qtyInput) qtyInput.focus(); }, 40);
  }

  if (placeBetBtn) {
    placeBetBtn.addEventListener('click', () => {
      updateTotalInPopup();
      const amt = Number(currentBet.amount || 0);
      if (!amt || amt <= 0) { showAlert('Masukkan jumlah taruhan.'); return; }
      if (currentAccountType === 'demo' && amt > saldoDemo) { showAlert('Saldo demo tidak mencukupi.'); return; }

      if (currentAccountType === 'demo') saldoDemo -= amt;

      currentBet.mode = currentMode;
      currentBet.status = 'pending';
      currentBet.resolved = false;
      currentBet.placedAt = new Date().toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'medium' });

      currentBet.period = getModeNextPeriodCode(currentMode);

      if (!betHistory[currentAccountType]) betHistory[currentAccountType] = [];
      betHistory[currentAccountType].unshift(JSON.parse(JSON.stringify(currentBet)));

      saveBetHistoryToLocalStorage();
      renderMyHistory();
      updateSaldoDisplay();
      if (betPopup) betPopup.style.display = 'none';
      toast(`✅ Taruhan dipasang ${formatRupiah(amt)} (×${currentBet.mult})`, 'info', 3000);
    });
  }

  if (cancelBetBtn) {
    cancelBetBtn.addEventListener('click', () => {
      if (betPopup) betPopup.style.display = 'none';
      document.querySelectorAll('.ball.picked').forEach(x => x.classList.remove('picked'));
    });
  }

  $$('.ball').forEach(b => b.addEventListener('click', () => {
    if (currentAccountType === 'real') { showAlert('Mode Akun Real sedang maintenance.'); return; }
    $$('.ball.picked').forEach(x => x.classList.remove('picked'));
    b.classList.add('picked');
    openBetPopupFromButton(b);
  }));

  $$('.color-btn').forEach(cb => cb.addEventListener('click', () => {
    if (currentAccountType === 'real') { showAlert('Mode Akun Real sedang maintenance.'); return; }
    openBetPopupFromButton(cb);
  }));

  $$('.bs').forEach(bsb => bsb.addEventListener('click', () => {
    if (currentAccountType === 'real') { showAlert('Mode Akun Real sedang maintenance.'); return; }
    openBetPopupFromButton(bsb);
  }));

  if (acakBtn) {
    acakBtn.addEventListener('click', async () => {
      if (currentAccountType === 'real') { showAlert('Mode Akun Real sedang maintenance.'); return; }
      const balls = $$('.ball');
      if (!balls.length) return;

      for (let i = 0; i < 12; i++) {
        const r = balls[Math.floor(Math.random() * balls.length)];
        r.classList.add('premium-anim');
        await new Promise(rp => setTimeout(rp, 50 + i * 12));
        r.classList.remove('premium-anim');
      }
      const chosen = balls[Math.floor(Math.random() * balls.length)];
      chosen.classList.add('picked');
      chosen.click();
    });
  }

  modeButtons.forEach(btn => btn.addEventListener('click', () => {
    const mode = btn.getAttribute('data-mode');
    if (!mode) return;
    currentMode = mode;
    modeButtons.forEach(b => b.classList.toggle('active', b.getAttribute('data-mode') === mode));

    renderGameRecords();
    renderTrendUI();
    renderCountdownUI();
    const last = modeState[mode].gameHistory[0];
    if (last) {
      if (resultNumberEl) {
        resultNumberEl.textContent = last.number;
        resultNumberEl.style.color = (last.color === 'green' ? 'var(--green)' : (last.color === 'red' ? 'var(--red)' : 'var(--purple)'));
      }
      if (periodCodeEl) periodCodeEl.textContent = last.period;
    } else {
      if (resultNumberEl) { resultNumberEl.textContent = '?'; resultNumberEl.style.color = ''; }
      if (periodCodeEl) periodCodeEl.textContent = getModeNextPeriodCode(mode);
    }
  }));

  // LOGIKA TAB KEMBALI
  $$('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const tabName = tab.dataset.tab;
      $$('.tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      $$('.tab-pane').forEach(pane => {
        pane.style.display = (pane.id === tabName) ? 'block' : 'none';
      });
      if (tabName === 'hasil') renderGameRecords();
      if (tabName === 'grafik') renderTrendUI();
      if (tabName === 'riwayat') renderMyHistory();
    });
  });

  if (accountSelector) {
    accountSelector.addEventListener('change', () => {
      currentAccountType = accountSelector.value;
      if (currentAccountType === 'real') {
        showAlert('Mode Akun Real dalam maintenance. Anda tidak bisa bertaruh sekarang.');
      } else {
        toast('Akun Demo aktif', 'info', 3000);
      }
      updateSaldoDisplay();
      renderMyHistory();
    });
  }

  if (resetSaldoBtn) {
    resetSaldoBtn.addEventListener('click', () => {
      if (saldoDemo > 50000) {
        showAlert('Reset saldo hanya tersedia apabila saldo Demo Anda <= Rp50.000');
        return;
      }
      saldoDemo = 500000;
      updateSaldoDisplay();
      toast('Saldo demo direset ke Rp500.000', 'info', 3000);
    });
  }

  if ($('#refreshBtn')) {
    $('#refreshBtn').addEventListener('click', () => {
      toast('Menyegarkan data...', 'info', 3000);
      updateSaldoDisplay();
      renderGameRecords();
      renderTrendUI();
      renderMyHistory();
      renderCountdownUI();
    });
  }

  if ($('#withdraw-btn')) $('#withdraw-btn').addEventListener('click', () => showAlert('Fitur Withdraw sedang dalam maintenance.'));
  if ($('#deposit-btn')) $('#deposit-btn').addEventListener('click', () => showAlert('Fitur Deposit sedang dalam maintenance.'));

  /* -------------------
     start/stop & init UI
     ------------------- */
  function initUI() {
    if (authContainer) authContainer.style.display = 'none';
    if (appContainer) appContainer.style.display = 'block';

    ensurePopupMultButtons(); 
    syncMultiplierUI(currentMultiplier);
    renderMyHistory();
    renderGameRecords();
    renderTrendUI();
    renderCountdownUI();
    modeButtons.forEach(b => b.classList.toggle('active', b.getAttribute('data-mode') === currentMode));
  }

  // Kick off
  window.addEventListener('load', () => {
    loadBetHistoryFromLocalStorage();
    modes.forEach(m => loadModeData(m));
    initUI();
    updateSaldoDisplay();
    startAllModes();
  });

  function updateSaldoDisplay() {
    if (!saldoDisplay) return;
    const saldo = (currentAccountType === 'demo') ? saldoDemo : 0;
    saldoDisplay.textContent = formatRupiah(saldo);
  }

})();
