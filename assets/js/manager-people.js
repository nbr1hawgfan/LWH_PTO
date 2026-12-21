/* ==========================================================================
   LWH PTO — Manager app: People & Allocations (PTO v2 / Supabase)
   New employees, each year's allocation, buy-backs, and employee details.
   Balances here are worked out by the PTO system — nobody types them.
   ========================================================================== */
(function () {
  'use strict';
  const P = window.PTO, $ = P.$, $$ = P.$$, esc = P.esc;
  const thisYear = new Date().getFullYear();
  const S = { year: new Date().getMonth() === 11 ? thisYear + 1 : thisYear, rows: [], loaded: false, sort: { key: 'Name', dir: 'asc' } };

  function yearOptions() {
    const ys = [thisYear - 1, thisYear, thisYear + 1];
    $('#ppYear').innerHTML = ys.map(y => '<option' + (y === S.year ? ' selected' : '') + '>' + y + '</option>').join('');
  }

  async function load() {
    $('#ppTable').innerHTML = '<div class="card-body"><div class="skel"></div><div class="skel"></div></div>';
    try {
      const d = await P.api('mgr.v2.balances', { year: S.year });
      S.rows = (d.employees || []).map(e => Object.assign({}, e, {
        PTOAllocation: P.num(e.PTOAllocation), Used: P.num(e.Used), Pending: P.num(e.Pending),
        BoughtBack: P.num(e.BoughtBack), PTOBalance: P.num(e.PTOBalance)
      }));
      S.loaded = true;
      fillFilters(); render();
    } catch (e) {
      const off = /not switched on/i.test(e.message);
      $('#ppTable').innerHTML = '<div class="card-body"><div class="note ' + (off ? '' : 'bad') + '">' +
        (off ? 'This page turns on when the new PTO system goes live (January 1). Until then, keep using the sheet.' : esc(e.message)) + '</div></div>';
    }
  }

  function fillFilters() {
    const depts = Array.from(new Set(S.rows.map(e => e.Department).filter(Boolean))).sort();
    const cur = $('#ppDept').value;
    $('#ppDept').innerHTML = '<option value="">All departments</option>' + depts.map(d => '<option>' + esc(d) + '</option>').join('');
    if (depts.indexOf(cur) !== -1) $('#ppDept').value = cur;
  }

  function visible() {
    const dept = $('#ppDept').value, q = $('#ppSearch').value.trim().toLowerCase(), inact = $('#ppInactive').checked;
    return P.sortRows(S.rows.filter(e => (inact || e.EmployeeStatus !== 'InActive') && (!dept || e.Department === dept) &&
      (!q || String(e.Name).toLowerCase().includes(q) || String(e.EmployeeID).toLowerCase().includes(q))), S.sort.key, S.sort.dir);
  }

  function render() {
    const rows = visible(), low = P.CFG.LOW_BALANCE_DAYS || 2;
    $('#ppSub').textContent = rows.length + ' employee' + (rows.length === 1 ? '' : 's') + ' · ' + S.year + ' PTO';
    const cols = [['Name', 'Employee'], ['Department', 'Department'], ['PayType', 'Pay'], ['PTOAllocation', 'Allocation', 1], ['Used', 'Used', 1],
      ['Pending', 'Pending', 1], ['BoughtBack', 'Bought back', 1], ['PTOBalance', 'Remaining', 1]];
    $('#ppTable').innerHTML = rows.length ? '<table class="tbl"><thead><tr>' +
      cols.map(c => '<th class="sortable ' + (S.sort.key === c[0] ? S.sort.dir : '') + (c[2] ? ' num' : '') + '" data-ppsort="' + c[0] + '">' + c[1] + '</th>').join('') +
      '<th></th></tr></thead><tbody>' + rows.map(e => {
        const inactive = e.EmployeeStatus === 'InActive', hourly = e.PayType === 'hourly';
        return '<tr' + (inactive ? ' style="opacity:.55"' : '') + '><td><b>' + esc(e.Name) + '</b><div class="who-m">' + esc(e.EmployeeID) + (inactive ? ' · inactive' : '') + '</div></td>' +
          '<td>' + esc(e.Department) + '</td><td>' + esc(e.PayType ? e.PayType.charAt(0).toUpperCase() + e.PayType.slice(1) : '—') + '</td>' +
          '<td class="num">' + P.days1(e.PTOAllocation) + '</td><td class="num">' + P.days1(e.Used) + '</td><td class="num">' + (e.Pending ? P.days1(e.Pending) : '–') + '</td>' +
          '<td class="num">' + (e.BoughtBack ? P.days1(e.BoughtBack) : '–') + '</td>' +
          '<td class="num ' + (e.PTOBalance <= low ? 'low' : '') + '"><b>' + P.days1(e.PTOBalance) + '</b></td>' +
          '<td style="white-space:nowrap"><div class="btn-row" style="justify-content:flex-end">' +
          '<button class="btn btn-ghost btn-sm" data-ppedit="' + esc(e.EmployeeID) + '">Edit</button>' +
          '<button class="btn btn-black btn-sm" data-ppalloc="' + esc(e.EmployeeID) + '">Allocation</button>' +
          (hourly && !inactive ? '<button class="btn btn-red btn-sm" data-ppbuy="' + esc(e.EmployeeID) + '">Buy back</button>' : '') +
          '</div></td></tr>';
      }).join('') + '</tbody></table>' : '<div class="empty"><div class="e">🔍</div>No employees match.</div>';
  }

  const byId = id => S.rows.find(e => e.EmployeeID === id);
  const managers = () => {
    const m = {};
    S.rows.forEach(e => { if (e.Manager && !m[e.Manager]) m[e.Manager] = e.ManagerEmail || ''; });
    return Object.keys(m).sort().map(n => ({ name: n, email: m[n] }));
  };
  const depts = () => Array.from(new Set(S.rows.map(e => e.Department).filter(Boolean))).sort();
  const opt = (v, cur, label) => '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(label || v) + '</option>';

  async function save(action, data, okMsg) {
    P.busy('Saving…');
    try { await P.api('mgr.v2.' + action, { data }, { timeout: 60000 }); P.busy(false); P.toast(okMsg); load(); return true; }
    catch (e) { P.busy(false); P.toast(e.message, true); return false; }
  }

  function suggestId(name) {
    const last = String(name || '').trim().split(/\s+/).slice(-1)[0].toUpperCase().replace(/[^A-Z]/g, '');
    if (!last) return '';
    for (let i = 1; i < 100; i++) { const id = last + (i < 10 ? '0' : '') + i; if (!byId(id)) return id; }
    return last + '99';
  }

  // ------------------------------------------------------------ add employee
  async function addEmployee() {
    const ms = managers();
    const v = await P.modal({
      title: 'Add Employee', wide: true,
      html: '<div class="row-2"><div class="field"><label for="aeName">Full name (as HR has it)</label><input class="input" id="aeName" autocomplete="off"></div>' +
        '<div class="field"><label for="aeId">Employee ID</label><input class="input" id="aeId" autocomplete="off" style="text-transform:uppercase"><div class="hint">Filled in from the last name. It can never be changed later.</div></div></div>' +
        '<div class="row-2"><div class="field"><label for="aeDept">Department</label><input class="input" id="aeDept" list="aeDepts"><datalist id="aeDepts">' + depts().map(d => '<option value="' + esc(d) + '">').join('') + '</datalist></div>' +
        '<div class="field"><label for="aeMgr">Manager</label><select class="input" id="aeMgr"><option value="">— Select —</option>' + ms.map(m => opt(m.name, '')).join('') + '</select></div></div>' +
        '<div class="row-2"><div class="field"><label for="aeEmail">Email (optional)</label><input class="input" id="aeEmail" type="email"></div>' +
        '<div class="field"><label for="aeStart">Start date</label><input class="input" id="aeStart" type="date"></div></div>' +
        '<div class="row-2"><div class="field"><label for="aePay">Pay type</label><select class="input" id="aePay"><option value="hourly">Hourly</option><option value="salaried">Salaried</option></select></div>' +
        '<div class="field"><label for="aeAlloc">' + S.year + ' PTO allocation (days)</label><input class="input" id="aeAlloc" type="number" min="0" max="18" step="0.5" value="6"></div></div>' +
        '<p class="hint">After saving, they can create their PIN in the PTO app by picking their name.</p>',
      buttons: [{ label: 'Cancel', cls: 'btn-ghost', value: null }, {
        label: 'Add employee', cls: 'btn-red',
        validate: m => {
          const id = $('#aeId', m).value.trim().toUpperCase();
          if (!$('#aeName', m).value.trim()) return 'Enter their name.';
          if (!/^[A-Z0-9_-]{2,30}$/.test(id)) return 'Employee ID: letters and numbers only (e.g. SMITH01).';
          if (byId(id)) return 'That Employee ID is already used — try ' + suggestId($('#aeName', m).value) + '.';
          if (!$('#aeDept', m).value.trim()) return 'Enter a department.';
          if (!$('#aeMgr', m).value) return 'Pick their manager.';
          const a = $('#aeAlloc', m).value; if (a === '' || +a < 0 || +a > 18) return 'Allocation must be between 0 and 18 days.';
          return '';
        },
        value: m => ({
          employee_id: $('#aeId', m).value.trim().toUpperCase(), name: $('#aeName', m).value.trim(), department: $('#aeDept', m).value.trim(),
          manager_name: $('#aeMgr', m).value, manager_email: (ms.find(x => x.name === $('#aeMgr', m).value) || {}).email || '',
          email: $('#aeEmail', m).value.trim(), start_date: $('#aeStart', m).value, pay_type: $('#aePay', m).value,
          allocation_days: $('#aeAlloc', m).value, year: S.year
        })
      }]
    });
    if (v) save('addEmployee', v, v.name + ' added with ' + P.days1(v.allocation_days) + ' days for ' + S.year + '.');
  }
  // auto-fill the ID from the name while the add form is open
  document.addEventListener('input', e => {
    if (e.target.id !== 'aeName') return;
    const idEl = $('#aeId'); if (idEl && (!idEl.value || idEl.dataset.auto === '1')) { idEl.value = suggestId(e.target.value); idEl.dataset.auto = '1'; }
  });
  document.addEventListener('input', e => { if (e.target.id === 'aeId') e.target.dataset.auto = '0'; });

  // --------------------------------------------------------------- edit
  async function editEmployee(id) {
    const e = byId(id); if (!e) return;
    const ms = managers();
    const v = await P.modal({
      title: 'Edit ' + e.Name, wide: true,
      html: '<p class="hint" style="margin-bottom:12px">Employee ID <b>' + esc(e.EmployeeID) + '</b> stays the same, so payroll and TLand keep matching.</p>' +
        '<div class="row-2"><div class="field"><label for="edName">Name</label><input class="input" id="edName" value="' + esc(e.Name) + '"></div>' +
        '<div class="field"><label for="edEmail">Email</label><input class="input" id="edEmail" type="email" value="' + esc(e.Email) + '"></div></div>' +
        '<div class="row-2"><div class="field"><label for="edDept">Department</label><input class="input" id="edDept" list="edDepts" value="' + esc(e.Department) + '"><datalist id="edDepts">' + depts().map(d => '<option value="' + esc(d) + '">').join('') + '</datalist></div>' +
        '<div class="field"><label for="edMgr">Manager</label><select class="input" id="edMgr">' + ms.map(m => opt(m.name, e.Manager)).join('') + '</select></div></div>' +
        '<div class="row-2"><div class="field"><label for="edPay">Pay type</label><select class="input" id="edPay">' + opt('hourly', e.PayType, 'Hourly') + opt('salaried', e.PayType, 'Salaried') + '</select></div>' +
        '<div class="field"><label for="edStatus">Status</label><select class="input" id="edStatus">' + opt('active', e.EmployeeStatus === 'InActive' ? 'inactive' : 'active', 'Active') + opt('inactive', e.EmployeeStatus === 'InActive' ? 'inactive' : 'active', 'Inactive (no longer works here)') + '</select></div></div>',
      buttons: [{ label: 'Cancel', cls: 'btn-ghost', value: null }, {
        label: 'Save', cls: 'btn-black', validate: m => $('#edName', m).value.trim() ? '' : 'Name is required.',
        value: m => ({
          employee_id: e.EmployeeID, name: $('#edName', m).value.trim(), email: $('#edEmail', m).value.trim(), department: $('#edDept', m).value.trim(),
          manager_name: $('#edMgr', m).value, manager_email: (ms.find(x => x.name === $('#edMgr', m).value) || {}).email || e.ManagerEmail,
          pay_type: $('#edPay', m).value, status: $('#edStatus', m).value
        })
      }]
    });
    if (v) save('updateEmployee', v, e.Name + ' updated.');
  }

  // ---------------------------------------------------------- allocation
  async function allocation(id) {
    const e = byId(id); if (!e) return;
    const has = e.PTOAllocation > 0 || e.Used > 0;
    const v = await P.modal({
      title: S.year + ' Allocation — ' + e.Name,
      html: '<dl class="kv"><dt>Current allocation</dt><dd><b>' + P.days1(e.PTOAllocation) + '</b> days</dd><dt>Used</dt><dd>' + P.days1(e.Used) + '</dd>' +
        '<dt>Remaining</dt><dd>' + P.days1(e.PTOBalance) + '</dd></dl>' +
        '<div class="row-2" style="margin-top:16px"><div class="field"><label for="alDays">New allocation (days)</label><input class="input" id="alDays" type="number" min="0" max="18" step="0.5" value="' + P.days1(e.PTOAllocation) + '"></div>' +
        '<div class="field"><label for="alWhy">Reason' + (has ? '' : ' (optional)') + '</label><input class="input" id="alWhy" placeholder="e.g. 3 years on Mar 6 — up to 12"></div></div>' +
        '<p class="hint">The balance updates by itself. The change is logged with your name and the reason.</p>',
      buttons: [{ label: 'Cancel', cls: 'btn-ghost', value: null }, {
        label: 'Save allocation', cls: 'btn-black',
        validate: m => { const d = $('#alDays', m).value; if (d === '' || +d < 0 || +d > 18) return 'Allocation must be between 0 and 18 days.'; if (+d === e.PTOAllocation) return 'That is already the allocation.'; if (has && !$('#alWhy', m).value.trim()) return 'Please give a reason for the change.'; return ''; },
        value: m => ({ employee_id: e.EmployeeID, year: S.year, days: +$('#alDays', m).value, reason: $('#alWhy', m).value.trim() })
      }]
    });
    if (v) save('allocation', v, e.Name + ': ' + S.year + ' allocation is now ' + P.days1(v.days) + ' days.');
  }

  // ------------------------------------------------------------- buy back
  async function buyBack(id) {
    const e = byId(id); if (!e) return;
    const v = await P.modal({
      title: 'Buy Back PTO — ' + e.Name,
      html: '<div class="note" style="margin-bottom:14px">Days sold back come off the ' + S.year + ' balance. They are <b>not</b> time off, so they never show on the calendar or the daily email.</div>' +
        '<dl class="kv"><dt>Remaining now</dt><dd><b>' + P.days1(e.PTOBalance) + '</b> days</dd>' + (e.Pending ? '<dt>Waiting on approval</dt><dd>' + P.days1(e.Pending) + ' days</dd>' : '') + '</dl>' +
        '<div class="row-2" style="margin-top:16px"><div class="field"><label for="bbDays">Days to buy back</label><input class="input" id="bbDays" type="number" min="0.5" step="0.5" max="' + e.PTOBalance + '"></div>' +
        '<div class="field"><label for="bbPaid">Paid on (check date)</label><input class="input" id="bbPaid" type="date"></div></div>' +
        '<div class="field"><label for="bbWhy">Note (optional)</label><input class="input" id="bbWhy" placeholder="e.g. Employee asked to sell back 5 days"></div>',
      buttons: [{ label: 'Cancel', cls: 'btn-ghost', value: null }, {
        label: 'Record buy-back', cls: 'btn-red',
        validate: m => { const d = +$('#bbDays', m).value; if (!(d > 0)) return 'Enter the number of days.'; if (d > e.PTOBalance) return 'Only ' + P.days1(e.PTOBalance) + ' days are left.'; return ''; },
        value: m => ({ employee_id: e.EmployeeID, year: S.year, days: +$('#bbDays', m).value, paid_on: $('#bbPaid', m).value, reason: $('#bbWhy', m).value.trim() || 'PTO buy-back' })
      }]
    });
    if (v && await P.confirmBox('Record Buy-Back?', '<p><b>' + esc(e.Name) + '</b> sells back <b>' + P.days1(v.days) + '</b> day(s). Remaining goes from ' +
      P.days1(e.PTOBalance) + ' to <b>' + P.days1(e.PTOBalance - v.days) + '</b>.</p>', 'Record', 'btn-red')) {
      save('buyback', v, 'Buy-back recorded for ' + e.Name + '.');
    }
  }

  // --------------------------------------------------------------- wiring
  document.addEventListener('click', e => {
    const t = e.target;
    const s = t.closest('[data-ppsort]');
    if (s) { S.sort = { key: s.dataset.ppsort, dir: S.sort.key === s.dataset.ppsort && S.sort.dir === 'asc' ? 'desc' : 'asc' }; return render(); }
    const ed = t.closest('[data-ppedit]'); if (ed) return editEmployee(ed.dataset.ppedit);
    const al = t.closest('[data-ppalloc]'); if (al) return allocation(al.dataset.ppalloc);
    const bb = t.closest('[data-ppbuy]'); if (bb) return buyBack(bb.dataset.ppbuy);
    if (t.closest('#ppAdd')) return addEmployee();
    if (t.closest('#ppRefresh')) return load();
  });
  ['ppDept', 'ppInactive'].forEach(id => $('#' + id).addEventListener('change', render));
  $('#ppSearch').addEventListener('input', render);
  $('#ppYear').addEventListener('change', () => { S.year = +$('#ppYear').value; load(); });

  yearOptions();
  window.PTO_PEOPLE = { show: () => { if (!S.loaded) load(); } };
  if ($('#v-people').classList.contains('active') && P.getSession()) load();   // opened straight to #people
})();
