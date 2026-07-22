/* =========================================================
   FinWise — app logic (vanilla JS, localStorage as DB)
   ========================================================= */

// ---------- Category sets per mode ----------
const CATEGORIES = {
  student: ['Food', 'Stationery', 'Fees', 'Hostel', 'Travel', 'Subscriptions', 'Others'],
  professional: ['Rent', 'EMI/Loan', 'Investment', 'Bills', 'Groceries', 'Entertainment', 'Others'],
  home: ['Groceries', 'Utilities', 'Medical', 'School Fees', 'Festival', 'Maintenance', 'Others']
};

const MODE_LABELS = {
  student: 'Student Passbook',
  professional: 'Professional Passbook',
  home: 'Home Passbook'
};

// ---------- State (persisted to localStorage) ----------
const STORAGE_KEY = 'finwise_state_v1';

function defaultState() {
  return {
    mode: null,
    transactions: [],   // {id, date, particulars, category, type, amount}
    budgets: {},         // {category: limit}
    goals: [],            // {id, name, target, saved, deadline}
    theme: 'dark'
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return { ...defaultState(), ...JSON.parse(raw) };
  } catch {
    return defaultState();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

let state = loadState();
let categoryChart, trendChart;

// ---------- Helpers ----------
const rupee = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const todayStr = () => new Date().toISOString().slice(0, 10);
const monthKey = (d) => d.slice(0, 7); // YYYY-MM

function currentMonthTxns() {
  const mk = monthKey(todayStr());
  return state.transactions.filter(t => monthKey(t.date) === mk);
}

// ---------- Init / boot ----------
let selectedMode = null;
const continueBtn = document.getElementById('continueBtn');
const categoryCards = document.querySelectorAll('.category-card');

function updateCategorySelection(card) {
  selectedMode = card.dataset.mode;
  categoryCards.forEach(c => c.classList.toggle('selected', c === card));
  continueBtn.disabled = !selectedMode;
}

categoryCards.forEach(card => {
  card.addEventListener('click', () => updateCategorySelection(card));
});

continueBtn.addEventListener('click', () => {
  if (!selectedMode) return;
  state.mode = selectedMode;
  saveState();
  enterApp();
});

function enterApp() {
  document.getElementById('coverScreen').classList.add('hidden');
  document.getElementById('appScreen').classList.remove('hidden');
  document.getElementById('activeModeChip').textContent = MODE_LABELS[state.mode];
  populateCategorySelects();
  applyTheme();
  renderAll();
  switchView('dashboard');
}



// ---------- Theme ----------
function applyTheme() {
  document.body.classList.toggle('light-mode', state.theme === 'light');
  document.getElementById('themeToggle').textContent = state.theme === 'light' ? '☀' : '☾';
}
document.getElementById('themeToggle').addEventListener('click', () => {
  state.theme = state.theme === 'light' ? 'dark' : 'light';
  saveState();
  applyTheme();
});

// ---------- Navigation ----------
const VIEW_META = {
  dashboard: ['Dashboard', "Here's where your money stands today."],
  transactions: ['Transactions', 'Every entry, written down like a passbook.'],
  budgets: ['Budgets', 'Set limits per category and watch the line.'],
  goals: ['Goals', "What you're saving for, and how close you are."],
  reports: ['Reports', 'Export or print this month as a statement.'],
  settings: ['Settings', 'Switch passbooks or reset your data.']
};

function switchView(view) {
  document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
  document.getElementById('view-' + view).classList.remove('hidden');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.view === view));
  document.getElementById('viewTitle').textContent = VIEW_META[view][0];
  document.getElementById('viewSubtitle').textContent = VIEW_META[view][1];
  if (view === 'reports') renderReports();
}
document.querySelectorAll('.nav-item').forEach(n => {
  n.addEventListener('click', () => switchView(n.dataset.view));
});
document.querySelectorAll('[data-view-link]').forEach(b => {
  b.addEventListener('click', () => switchView(b.dataset.viewLink));
});

document.getElementById('switchModeBtn').addEventListener('click', () => {
  document.getElementById('appScreen').classList.add('hidden');
  document.getElementById('coverScreen').classList.remove('hidden');
});
document.querySelectorAll('#view-settings .mode-card').forEach(card => {
  card.addEventListener('click', () => {
    state.mode = card.dataset.mode;
    saveState();
    document.getElementById('activeModeChip').textContent = MODE_LABELS[state.mode];
    populateCategorySelects();
    renderAll();
  });
});

// ---------- Category selects ----------
function populateCategorySelects() {
  const cats = CATEGORIES[state.mode];
  const txnSel = document.getElementById('txnCategory');
  const filterSel = document.getElementById('filterCategory');
  txnSel.innerHTML = cats.map(c => `<option value="${c}">${c}</option>`).join('');
  filterSel.innerHTML = '<option value="all">All categories</option>' + cats.map(c => `<option value="${c}">${c}</option>`).join('');
  renderBudgetForm();
}

// ---------- Modal: Add Transaction ----------
const txnModal = document.getElementById('txnModal');
document.getElementById('addTxnBtn').addEventListener('click', () => {
  document.getElementById('txnDate').value = todayStr();
  txnModal.classList.remove('hidden');
});
document.getElementById('closeTxnModal').addEventListener('click', () => txnModal.classList.add('hidden'));
txnModal.addEventListener('click', (e) => { if (e.target === txnModal) txnModal.classList.add('hidden'); });

document.getElementById('txnForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const txn = {
    id: uid(),
    particulars: document.getElementById('txnParticulars').value.trim(),
    amount: parseFloat(document.getElementById('txnAmount').value),
    date: document.getElementById('txnDate').value,
    category: document.getElementById('txnCategory').value,
    type: document.getElementById('txnType').value
  };
  state.transactions.unshift(txn);
  saveState();
  e.target.reset();
  txnModal.classList.add('hidden');
  renderAll();
});

// ---------- Render: Ledger rows ----------
function ledgerRow(t, { compact = false } = {}) {
  const debit = t.type === 'debit' ? rupee(t.amount) : '—';
  const credit = t.type === 'credit' ? rupee(t.amount) : '—';
  const delBtn = compact ? '' : `<button class="ledger-del" data-del="${t.id}" title="Delete">×</button>`;
  return `
    <div class="ledger-row">
      <span class="ledger-date">${t.date}</span>
      <span>${t.particulars}</span>
      <span class="ledger-cat">${t.category}</span>
      <span class="ledger-debit">${debit}</span>
      ${compact ? '' : `<span class="ledger-credit">${credit}</span>`}
      ${delBtn}
    </div>`;
}

function renderRecent() {
  const recent = state.transactions.slice(0, 5);
  document.getElementById('recentList').innerHTML = recent.length
    ? recent.map(t => ledgerRow(t, { compact: true })).join('')
    : '<p class="empty-state">No entries yet.</p>';
}

function renderFullLedger() {
  const search = document.getElementById('searchTxn').value.toLowerCase();
  const cat = document.getElementById('filterCategory').value;
  const type = document.getElementById('filterType').value;

  let list = state.transactions.filter(t => {
    if (search && !t.particulars.toLowerCase().includes(search)) return false;
    if (cat !== 'all' && t.category !== cat) return false;
    if (type !== 'all' && t.type !== type) return false;
    return true;
  });

  document.getElementById('fullLedger').innerHTML = list.map(t => ledgerRow(t)).join('');
  document.getElementById('emptyTxnMsg').classList.toggle('hidden', list.length > 0);

  document.querySelectorAll('[data-del]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.transactions = state.transactions.filter(t => t.id !== btn.dataset.del);
      saveState();
      renderAll();
    });
  });
}
['searchTxn', 'filterCategory', 'filterType'].forEach(id => {
  document.getElementById(id).addEventListener('input', renderFullLedger);
});

// ---------- Render: Summary stats ----------
function renderSummary() {
  const monthTxns = currentMonthTxns();
  const income = monthTxns.filter(t => t.type === 'credit').reduce((s, t) => s + t.amount, 0);
  const expense = monthTxns.filter(t => t.type === 'debit').reduce((s, t) => s + t.amount, 0);
  const balance = state.transactions.reduce((s, t) => s + (t.type === 'credit' ? t.amount : -t.amount), 0);
  const savingsRate = income > 0 ? Math.round(((income - expense) / income) * 100) : 0;

  document.getElementById('statBalance').textContent = rupee(balance);
  document.getElementById('statIncome').textContent = rupee(income);
  document.getElementById('statExpense').textContent = rupee(expense);
  document.getElementById('statSavings').textContent = savingsRate + '%';
}

// ---------- Charts ----------
function renderCharts() {
  const ctx1 = document.getElementById('categoryChart');
  const ctx2 = document.getElementById('trendChart');
  const monthTxns = currentMonthTxns().filter(t => t.type === 'debit');

  const byCat = {};
  monthTxns.forEach(t => { byCat[t.category] = (byCat[t.category] || 0) + t.amount; });
  const catLabels = Object.keys(byCat);
  const catData = Object.values(byCat);

  if (categoryChart) categoryChart.destroy();
  categoryChart = new Chart(ctx1, {
    type: 'doughnut',
    data: {
      labels: catLabels.length ? catLabels : ['No expenses yet'],
      datasets: [{
        data: catData.length ? catData : [1],
        backgroundColor: ['#1F9D6F', '#C1502E', '#C68A17', '#4C6EF5', '#9B5DE5', '#00BBF9', '#7A6F5A'],
        borderWidth: 0
      }]
    },
    options: { plugins: { legend: { position: 'bottom', labels: { color: getComputedStyle(document.body).color, font: { size: 11 } } } } }
  });

  // last 6 months trend
  const months = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(d.toISOString().slice(0, 7));
  }
  const incomeData = months.map(m => state.transactions.filter(t => t.type === 'credit' && monthKey(t.date) === m).reduce((s, t) => s + t.amount, 0));
  const expenseData = months.map(m => state.transactions.filter(t => t.type === 'debit' && monthKey(t.date) === m).reduce((s, t) => s + t.amount, 0));

  if (trendChart) trendChart.destroy();
  trendChart = new Chart(ctx2, {
    type: 'bar',
    data: {
      labels: months.map(m => new Date(m + '-01').toLocaleString('default', { month: 'short' })),
      datasets: [
        { label: 'Income', data: incomeData, backgroundColor: '#1F9D6F' },
        { label: 'Expense', data: expenseData, backgroundColor: '#C1502E' }
      ]
    },
    options: {
      plugins: { legend: { position: 'bottom', labels: { color: getComputedStyle(document.body).color, font: { size: 11 } } } },
      scales: {
        x: { ticks: { color: getComputedStyle(document.body).color } },
        y: { ticks: { color: getComputedStyle(document.body).color } }
      }
    }
  });
}

// ---------- Budgets ----------
function renderBudgetForm() {
  const cats = CATEGORIES[state.mode];
  document.getElementById('budgetForm').innerHTML = cats.map(c => `
    <label>
      ${c}
      <input type="number" min="0" class="input budget-input" data-cat="${c}" placeholder="₹ limit" value="${state.budgets[c] || ''}">
    </label>
  `).join('');

  document.querySelectorAll('.budget-input').forEach(inp => {
    inp.addEventListener('change', () => {
      const val = parseFloat(inp.value);
      if (val > 0) state.budgets[inp.dataset.cat] = val;
      else delete state.budgets[inp.dataset.cat];
      saveState();
      renderBudgetBars();
    });
  });
  renderBudgetBars();
}

function renderBudgetBars() {
  const monthTxns = currentMonthTxns().filter(t => t.type === 'debit');
  const spentByCat = {};
  monthTxns.forEach(t => { spentByCat[t.category] = (spentByCat[t.category] || 0) + t.amount; });

  const entries = Object.entries(state.budgets);
  document.getElementById('budgetBars').innerHTML = entries.length
    ? entries.map(([cat, limit]) => {
        const spent = spentByCat[cat] || 0;
        const pct = Math.min(100, Math.round((spent / limit) * 100));
        const cls = pct >= 100 ? 'over' : pct >= 80 ? 'warn' : '';
        return `
          <div class="budget-item">
            <div class="b-top"><span>${cat}</span><span>${rupee(spent)} / ${rupee(limit)}</span></div>
            <div class="b-track"><div class="b-fill ${cls}" style="width:${pct}%"></div></div>
          </div>`;
      }).join('')
    : '<p class="empty-state">No budgets set yet. Add a limit above to start tracking.</p>';
}

// ---------- Goals ----------
const goalModal = document.getElementById('goalModal');
document.getElementById('addGoalBtn').addEventListener('click', () => goalModal.classList.remove('hidden'));
document.getElementById('closeGoalModal').addEventListener('click', () => goalModal.classList.add('hidden'));
goalModal.addEventListener('click', (e) => { if (e.target === goalModal) goalModal.classList.add('hidden'); });

document.getElementById('goalForm').addEventListener('submit', (e) => {
  e.preventDefault();
  state.goals.push({
    id: uid(),
    name: document.getElementById('goalName').value.trim(),
    target: parseFloat(document.getElementById('goalTarget').value),
    saved: parseFloat(document.getElementById('goalSaved').value) || 0,
    deadline: document.getElementById('goalDeadline').value
  });
  saveState();
  e.target.reset();
  goalModal.classList.add('hidden');
  renderGoals();
});

function renderGoals() {
  document.getElementById('emptyGoalMsg').classList.toggle('hidden', state.goals.length > 0);
  document.getElementById('goalsGrid').innerHTML = state.goals.map(g => {
    const pct = Math.min(100, Math.round((g.saved / g.target) * 100));
    return `
      <div class="goal-card">
        <p class="goal-name">${g.name}</p>
        <p class="goal-amounts">${rupee(g.saved)} of ${rupee(g.target)}</p>
        <div class="b-track"><div class="b-fill" style="width:${pct}%"></div></div>
        <p class="goal-deadline">Target: ${g.deadline} · ${pct}% there</p>
      </div>`;
  }).join('');
}

// ---------- Reports ----------
function renderReports() {
  const monthTxns = currentMonthTxns();
  const income = monthTxns.filter(t => t.type === 'credit').reduce((s, t) => s + t.amount, 0);
  const expense = monthTxns.filter(t => t.type === 'debit').reduce((s, t) => s + t.amount, 0);
  document.getElementById('reportSummary').innerHTML = `
    <div><p>Total Income</p><p style="color:var(--emerald)">${rupee(income)}</p></div>
    <div><p>Total Expense</p><p style="color:var(--rust)">${rupee(expense)}</p></div>
    <div><p>Net Saved</p><p>${rupee(income - expense)}</p></div>
  `;
}

document.getElementById('exportCsvBtn').addEventListener('click', () => {
  const rows = [['Date', 'Particulars', 'Category', 'Type', 'Amount']];
  state.transactions.forEach(t => rows.push([t.date, t.particulars, t.category, t.type, t.amount]));
  const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `finwise-statement-${todayStr()}.csv`;
  a.click();
});
document.getElementById('printReportBtn').addEventListener('click', () => window.print());

// ---------- Settings ----------
document.getElementById('clearDataBtn').addEventListener('click', () => {
  if (confirm('This will delete all transactions, budgets and goals. Continue?')) {
    const mode = state.mode, theme = state.theme;
    state = defaultState();
    state.mode = mode;
    state.theme = theme;
    saveState();
    renderAll();
  }
});

// ---------- Render everything ----------
function renderAll() {
  renderSummary();
  renderCharts();
  renderRecent();
  renderFullLedger();
  renderBudgetForm();
  renderGoals();
}
if (state.mode) {
  enterApp();
}