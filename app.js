/* منطق ساده سودوکو + اتصال به WebApp تلگرام */
(function() {
  const boardEl = document.getElementById('board');
  const statusEl = document.getElementById('status');
  const newGameBtn = document.getElementById('newGameBtn');
  const resetBtn = document.getElementById('resetBtn');
  const checkBtn = document.getElementById('checkBtn');
  const difficultyEl = document.getElementById('difficulty');

  let fixedCells = new Set(); // indexهای ثابت
  let currentPuzzle = [];

  function createGrid() {
    boardEl.innerHTML = '';
    for (let i = 0; i < 81; i++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      const input = document.createElement('input');
      input.setAttribute('inputmode', 'numeric');
      input.setAttribute('pattern', '[1-9]*');
      input.setAttribute('maxlength', '1');
      input.addEventListener('input', (e) => {
        // فقط ارقام 1 تا 9
        const v = e.target.value.replace(/[^1-9]/g, '');
        e.target.value = v.slice(-1);
        if (window.Telegram?.WebApp?.HapticFeedback && v) {
          try { Telegram.WebApp.HapticFeedback.impactOccurred('light'); } catch {}
        }
        clearErrors();
      });
      input.addEventListener('focus', () => input.select());
      cell.appendChild(input);
      boardEl.appendChild(cell);
    }
  }

  function loadPuzzle(puzzle) {
    currentPuzzle = puzzle.slice();
    fixedCells = new Set();
    clearErrors();
    const inputs = boardEl.querySelectorAll('input');
    inputs.forEach((inp, i) => {
      const val = puzzle[i] || 0;
      inp.value = val ? String(val) : '';
      const cell = inp.parentElement;
      if (val !== 0) {
        cell.classList.add('fixed');
        inp.readOnly = true;
        fixedCells.add(i);
      } else {
        cell.classList.remove('fixed');
        inp.readOnly = false;
      }
    });
    setStatus('یک پازل جدید بارگذاری شد. موفق باشید!');
  }

  function setStatus(msg) {
    statusEl.textContent = msg || '';
  }

  function clearErrors() {
    boardEl.querySelectorAll('.cell.error').forEach(c => c.classList.remove('error'));
    setStatus('');
  }

  function getBoard() {
    const inputs = boardEl.querySelectorAll('input');
    const out = new Array(81).fill(0);
    inputs.forEach((inp, i) => {
      const v = inp.value.trim();
      out[i] = v ? parseInt(v, 10) : 0;
    });
    return out;
  }

  function isValidGroup(nums) {
    const seen = new Set();
    for (const n of nums) {
      if (n === 0) continue;
      if (seen.has(n)) return false;
      seen.add(n);
    }
    return true;
  }

  function checkBoard() {
    const b = getBoard();
    const errors = new Set();

    // rows
    for (let r = 0; r < 9; r++) {
      const row = [];
      for (let c = 0; c < 9; c++) row.push(b[r*9 + c]);
      if (!isValidGroup(row)) {
        // mark duplicates in row
        markDuplicates(row, r, 'row', errors);
      }
    }

    // cols
    for (let c = 0; c < 9; c++) {
      const col = [];
      for (let r = 0; r < 9; r++) col.push(b[r*9 + c]);
      if (!isValidGroup(col)) {
        markDuplicates(col, c, 'col', errors);
      }
    }

    // boxes
    for (let br = 0; br < 3; br++) {
      for (let bc = 0; bc < 3; bc++) {
        const box = [];
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 3; c++) {
            const rr = br*3 + r;
            const cc = bc*3 + c;
            box.push(b[rr*9 + cc]);
          }
        }
        if (!isValidGroup(box)) {
          markDuplicatesBox(box, br, bc, errors);
        }
      }
    }

    // mark UI errors
    clearErrors();
    errors.forEach(i => {
      const cell = boardEl.children[i];
      cell && cell.classList.add('error');
    });

    const complete = b.every(n => n !== 0);
    const valid = errors.size === 0;
    return { valid, complete, errors: Array.from(errors) };
  }

  function markDuplicates(group, idx, type, errors) {
    const counts = {};
    group.forEach((n) => { if (n) counts[n] = (counts[n] || 0) + 1; });
    const dups = new Set(Object.keys(counts).filter(k => counts[k] > 1).map(Number));
    if (dups.size === 0) return;
    for (let i = 0; i < 9; i++) {
      const val = group[i];
      if (val && dups.has(val)) {
        if (type === 'row') {
          errors.add(idx*9 + i);
        } else {
          errors.add(i*9 + idx);
        }
      }
    }
  }

  function markDuplicatesBox(box, br, bc, errors) {
    const counts = {};
    box.forEach((n) => { if (n) counts[n] = (counts[n] || 0) + 1; });
    const dups = new Set(Object.keys(counts).filter(k => counts[k] > 1).map(Number));
    if (dups.size === 0) return;
    for (let i = 0; i < 9; i++) {
      const r = Math.floor(i / 3);
      const c = i % 3;
      const rr = br*3 + r;
      const cc = bc*3 + c;
      const val = box[i];
      if (val && dups.has(val)) {
        errors.add(rr*9 + cc);
      }
    }
  }

  function resetBoard() {
    const inputs = boardEl.querySelectorAll('input');
    inputs.forEach((inp, i) => {
      if (!fixedCells.has(i)) inp.value = '';
    });
    clearErrors();
  }

  function randomPuzzle(level) {
    const items = (PUZZLES[level] || PUZZLES.medium);
    return items[Math.floor(Math.random() * items.length)];
  }

  function newGame() {
    const level = difficultyEl.value || 'medium';
    loadPuzzle(randomPuzzle(level));
  }

  // Telegram integration
  function setupTelegram() {
    const tg = window.Telegram?.WebApp;
    if (!tg) {
      document.body.classList.add('tg-theme-dark');
      setStatus('در حالت خارج از تلگرام هستید.');
      return;
    }

    // theming
    const scheme = tg.colorScheme; // 'dark' | 'light'
    document.body.classList.add(scheme === 'light' ? 'tg-theme-light' : 'tg-theme-dark');

    // Ready & expand
    tg.ready();
    tg.expand && tg.expand();

    // Main button
    tg.MainButton.setText('بررسی');
    tg.MainButton.show();
    tg.onEvent('mainButtonClicked', () => {
      const { valid, complete } = checkBoard();
      if (valid && complete) {
        tg.HapticFeedback?.notificationOccurred('success');
        tg.showPopup({
          title: 'آفرین 🎉',
          message: 'جدول را به‌درستی کامل کردید!',
          buttons: [{ id: 'new', type: 'default', text: 'بازی جدید' }, { type: 'close' }]
        }, (btnId) => {
          if (btnId === 'new') newGame();
        });
      } else if (valid && !complete) {
        tg.HapticFeedback?.notificationOccurred('warning');
        tg.showToast('بدون خطاست، ولی کامل نشده.');
      } else {
        tg.HapticFeedback?.notificationOccurred('error');
        tg.showAlert('جدول دارای تکرار/خطا است. خانه‌های قرمز را درست کنید.');
      }
    });
  }

  // events
  newGameBtn.addEventListener('click', newGame);
  resetBtn.addEventListener('click', resetBoard);
  checkBtn.addEventListener('click', () => {
    const { valid, complete } = checkBoard();
    if (valid && complete) {
      setStatus('✅ عالی! جدول کامل و صحیح است.');
    } else if (valid) {
      setStatus('ℹ️ بدون خطاست، ولی کامل نشده.');
    } else {
      setStatus('❌ خطا وجود دارد. خانه‌های قرمز را اصلاح کنید.');
    }
  });

  // init
  createGrid();
  newGame();
  setupTelegram();
})();