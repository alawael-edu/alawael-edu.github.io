'use strict';
/* لوحة الإدارة: المدرسين، المواد، توليد الأكواد وتصديرها، الاشتراكات */

(async function () {
  const ctx = await initPage({ active: 'admin', roles: ['admin'] });
  if (!ctx) return;

  let teachers = [];
  let subjects = [];
  let codes = [];
  let lastBatch = [];
  let enrolls = [];
  let ovOpen = '';
  let ovBatch = [];

  const CODE_COLS = 'id,code,status,batch_label,subject_id,teacher_id,created_at,used_at,' +
    'subject:subjects!codes_subject_id_fkey(name,grade),teacher:teachers!codes_teacher_id_fkey(display_name),student:profiles!codes_used_by_fkey(full_name,phone)';

  function teacherName(id) {
    const t = teachers.find((x) => x.id === id);
    return t ? t.display_name : '';
  }
  function subjectLabel(s) {
    return teacherName(s.teacher_id) + ' - ' + s.name + (s.grade ? ' (' + s.grade + ')' : '');
  }

  /* ---------- المدرسين ---------- */
  async function loadTeachers() {
    const r = await sb.from('teachers')
      .select('id,display_name,bio,is_active,user_id,account:profiles!teachers_user_id_fkey(full_name,phone,email)')
      .order('created_at');
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    teachers = r.data || [];
    $('#at-rows').innerHTML = teachers.length
      ? teachers.map((t) =>
          '<tr><td>' + esc(t.display_name) + '</td>' +
          '<td>' + (t.account
            ? esc(t.account.full_name) + ' <span class="ltr small muted">' + esc(t.account.phone || t.account.email || '') + '</span>'
            : '<span class="badge warn">مش مربوط</span>') + '</td>' +
          '<td>' + (t.is_active ? '<span class="badge new">ظاهر</span>' : '<span class="badge disabled">مخفي</span>') + '</td>' +
          '<td><a class="btn btn-ghost btn-sm" href="teacher.html?teacher=' + encodeURIComponent(t.id) + '">لوحته</a> ' +
          '<button type="button" class="btn btn-ghost btn-sm" data-link="' + esc(t.id) + '">ربط حساب</button> ' +
          '<button type="button" class="btn btn-ghost btn-sm" data-toggle="' + esc(t.id) + '">' + (t.is_active ? 'إخفاء' : 'إظهار') + '</button></td></tr>').join('')
      : '<tr><td colspan="4" class="muted">لسه مفيش مدرسين.</td></tr>';
    renderOverview();
    $('#as-teacher').innerHTML = teachers.map((t) =>
      '<option value="' + esc(t.id) + '">' + esc(t.display_name) + '</option>').join('') || '<option value="">ضيف مدرس الأول</option>';
  }

  function loginValue(raw) {
    const v = String(raw || '').trim();
    if (!v) return null;
    const n = normLogin(v);
    return n ? n.value : v;
  }

  $('#at-save').addEventListener('click', async () => {
    const name = $('#at-name').value.trim();
    if (!name) { toast('اكتب اسم المدرس.', 'error'); return; }
    const btn = $('#at-save');
    btn.disabled = true;
    const r = await sb.rpc('admin_add_teacher', {
      p_display_name: name,
      p_bio: $('#at-bio').value.trim(),
      p_login: loginValue($('#at-login').value)
    });
    btn.disabled = false;
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    $('#at-name').value = '';
    $('#at-bio').value = '';
    $('#at-login').value = '';
    toast('تمت إضافة المدرس', 'ok');
    await loadTeachers();
    renderSubjectSelects();
  });

  $('#at-rows').addEventListener('click', async (e) => {
    const link = e.target.closest('[data-link]');
    const tog = e.target.closest('[data-toggle]');
    if (link) {
      const v = window.prompt('اكتب رقم موبايل أو إيميل حساب المدرس (لازم يكون عمل حساب على المنصة):');
      const login = loginValue(v);
      if (!login) return;
      const r = await sb.rpc('admin_link_teacher', { p_teacher_id: link.dataset.link, p_login: login });
      if (r.error) { toast(errMsg(r.error), 'error'); return; }
      toast('تم ربط الحساب', 'ok');
      await loadTeachers();
    } else if (tog) {
      const t = teachers.find((x) => x.id === tog.dataset.toggle);
      if (!t) return;
      const r = await sb.from('teachers').update({ is_active: !t.is_active }).eq('id', t.id);
      if (r.error) { toast(errMsg(r.error), 'error'); return; }
      await loadTeachers();
    }
  });

  /* ---------- المواد ---------- */
  function renderSubjectSelects() {
    const opts = subjects.map((s) => '<option value="' + esc(s.id) + '">' + esc(subjectLabel(s)) + '</option>').join('');
    $('#ag-subject').innerHTML = opts || '<option value="">ضيف مادة الأول</option>';
    const keep = $('#ac-subject').value;
    $('#ac-subject').innerHTML = '<option value="">الكل</option>' + opts;
    if (subjects.some((s) => s.id === keep)) $('#ac-subject').value = keep;
  }

  $('#as-stage').innerHTML = '<option value="">اختار القسم</option>' +
    STAGES.map((x) => '<option value="' + x[0] + '">' + esc(x[1]) + '</option>').join('');

  function fillCats() {
    const stg = $('#as-stage').value;
    const title = { primary: 'المادة', prep: 'المادة', secondary: 'الشعبة', college: 'الكلية' }[stg] || 'المادة / الشعبة / الكلية';
    $('#as-cat-label').textContent = title;
    $('#as-cat').innerHTML = '<option value="">اختار ' + (stg ? title : 'القسم الأول') + '</option>' +
      (STAGE_CATS[stg] || []).map((c) => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('');
  }
  $('#as-stage').addEventListener('change', fillCats);
  fillCats();

  async function loadSubjects() {
    const r = await sb.from('subjects').select('id,name,grade,stage,category,teacher_id,is_active').order('created_at');
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    subjects = r.data || [];
    $('#as-rows').innerHTML = subjects.length
      ? subjects.map((s) =>
          '<tr><td>' + esc(s.name) + '</td><td>' + esc(stageName(s.stage)) + '</td><td>' + esc(s.category) + '</td><td>' + esc(s.grade) + '</td><td>' + esc(teacherName(s.teacher_id)) + '</td>' +
          '<td>' + (s.is_active ? '<span class="badge new">ظاهرة</span>' : '<span class="badge disabled">مخفية</span>') + '</td>' +
          '<td><button type="button" class="btn btn-ghost btn-sm" data-stoggle="' + esc(s.id) + '">' + (s.is_active ? 'إخفاء' : 'إظهار') + '</button></td></tr>').join('')
      : '<tr><td colspan="7" class="muted">لسه مفيش مواد.</td></tr>';
    renderSubjectSelects();
    renderOverview();
  }

  $('#as-save').addEventListener('click', async () => {
    const tid = $('#as-teacher').value;
    if (!tid) { toast('اختار المدرس.', 'error'); return; }
    const stg = $('#as-stage').value;
    if (!stg) { toast('اختار القسم.', 'error'); return; }
    const catv = $('#as-cat').value;
    if (!catv) { toast('اختار ' + ($('#as-cat-label').textContent || 'التصنيف') + '.', 'error'); return; }
    const name = $('#as-name').value.trim() || ((stg === 'primary' || stg === 'prep') ? catv : '');
    if (!name) { toast('اكتب اسم المادة.', 'error'); return; }
    const r = await sb.from('subjects').insert({ teacher_id: tid, name: name, stage: stg, category: catv, grade: $('#as-grade').value.trim() });
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    $('#as-name').value = '';
    $('#as-grade').value = '';
    toast('تمت إضافة المادة', 'ok');
    await loadSubjects();
  });

  $('#as-rows').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-stoggle]');
    if (!b) return;
    const s = subjects.find((x) => x.id === b.dataset.stoggle);
    if (!s) return;
    const r = await sb.from('subjects').update({ is_active: !s.is_active }).eq('id', s.id);
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    await loadSubjects();
  });

  /* ---------- الأكواد ---------- */
  function filteredCodes() {
    const sid = $('#ac-subject').value;
    const st = $('#ac-status').value;
    return codes.filter((c) => (!sid || c.subject_id === sid) && (!st || c.status === st));
  }
  function renderCodes() {
    const rows = filteredCodes();
    $('#ac-stats').innerHTML =
      '<div class="stat"><b>' + rows.length + '</b>إجمالي</div>' +
      '<div class="stat"><b>' + rows.filter((c) => c.status === 'used').length + '</b>مستخدم</div>' +
      '<div class="stat"><b>' + rows.filter((c) => c.status === 'new').length + '</b>جديد</div>' +
      '<div class="stat"><b>' + rows.filter((c) => c.status === 'disabled').length + '</b>موقوف</div>';
    $('#ac-rows').innerHTML = rows.length
      ? rows.map((c) => {
          let action = '';
          if (c.status === 'new') action = '<button type="button" class="btn btn-ghost btn-sm" data-cstatus="disabled" data-id="' + esc(c.id) + '">إيقاف</button>';
          else if (c.status === 'disabled') action = '<button type="button" class="btn btn-ghost btn-sm" data-cstatus="new" data-id="' + esc(c.id) + '">تشغيل</button>';
          return '<tr><td class="mono ltr">' + esc(fmtCode(c.code)) + '</td>' +
            '<td>' + esc(c.teacher ? c.teacher.display_name : '') + '</td>' +
            '<td>' + esc(c.subject ? c.subject.name : '') + '</td>' +
            '<td>' + esc(c.batch_label || '') + '</td>' +
            '<td><span class="badge ' + esc(c.status) + '">' + esc(STATUS_LABEL[c.status] || c.status) + '</span></td>' +
            '<td>' + esc(c.student ? c.student.full_name : '') + '</td>' +
            '<td class="ltr">' + esc(c.student ? c.student.phone || '' : '') + '</td>' +
            '<td>' + esc(fmtDate(c.used_at)) + '</td><td>' + action + '</td></tr>';
        }).join('')
      : '<tr><td colspan="9" class="muted">مفيش أكواد.</td></tr>';
  }
  async function loadCodes() {
    const r = await sb.from('codes').select(CODE_COLS).order('created_at', { ascending: false }).limit(5000);
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    codes = r.data || [];
    renderCodes();
    renderOverview();
  }
  $('#ac-subject').addEventListener('change', renderCodes);
  $('#ac-status').addEventListener('change', renderCodes);
  $('#ac-export').addEventListener('click', () => {
    const rows = filteredCodes();
    if (!rows.length) { toast('مفيش أكواد للتنزيل.', 'error'); return; }
    codesToCsv('codes.csv', rows);
  });
  $('#ac-rows').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-cstatus]');
    if (!b) return;
    // الشرط على الحالة بيمنع تغيير كود اتستخدم في نفس اللحظة
    const from = b.dataset.cstatus === 'disabled' ? 'new' : 'disabled';
    const r = await sb.from('codes').update({ status: b.dataset.cstatus }).eq('id', b.dataset.id).eq('status', from);
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    await loadCodes();
  });

  $('#ag-go').addEventListener('click', async () => {
    const sid = $('#ag-subject').value;
    const count = parseInt($('#ag-count').value, 10);
    if (!sid) { toast('اختار المدرس والمادة.', 'error'); return; }
    if (!(count >= 1 && count <= 1000)) { toast('العدد لازم يكون من 1 لـ 1000.', 'error'); return; }
    const s = subjects.find((x) => x.id === sid);
    if (!window.confirm('تولّد ' + count + ' كود لـ ' + (s ? subjectLabel(s) : '') + '؟')) return;
    const btn = $('#ag-go');
    btn.disabled = true;
    const r = await sb.rpc('generate_codes', { p_subject_id: sid, p_count: count, p_batch: $('#ag-batch').value.trim() });
    btn.disabled = false;
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    const made = r.data || [];
    lastBatch = made.map((c) => ({
      code: c.code, status: c.status, batch_label: c.batch_label, used_at: null, student: null,
      teacher: { display_name: s ? teacherName(s.teacher_id) : '' },
      subject: { name: s ? s.name : '' }
    }));
    $('#ag-info').textContent = 'تم توليد ' + made.length + ' كود لـ ' + (s ? subjectLabel(s) : '') + '. نزّل الملف وسلّمه للمدرس.';
    $('#ag-text').value = made.map((c) => fmtCode(c.code)).join('\n');
    $('#ag-out').hidden = false;
    toast('تم توليد الأكواد', 'ok');
    await loadCodes();
  });
  $('#ag-csv').addEventListener('click', () => {
    if (lastBatch.length) codesToCsv('codes-batch.csv', lastBatch);
  });

  /* ---------- الاشتراكات ---------- */
  async function loadEnrollments() {
    const r = await sb.from('enrollments')
      .select('id,created_at,device_id,subject_id,teacher_id,subject:subjects!enrollments_subject_id_fkey(name,grade),teacher:teachers!enrollments_teacher_id_fkey(display_name),student:profiles!enrollments_student_id_fkey(full_name,phone)')
      .order('created_at', { ascending: false }).limit(5000);
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    const rows = r.data || [];
    enrolls = rows;
    renderOverview();
    $('#ae-stats').innerHTML = '<div class="stat"><b>' + rows.length + '</b>اشتراك</div>';
    $('#ae-rows').innerHTML = rows.length
      ? rows.map((x) =>
          '<tr><td>' + esc(x.student ? x.student.full_name : '') + '</td>' +
          '<td class="ltr">' + esc(x.student ? x.student.phone || '' : '') + '</td>' +
          '<td>' + esc(x.teacher ? x.teacher.display_name : '') + '</td>' +
          '<td>' + esc(x.subject ? x.subject.name : '') + '</td>' +
          '<td>' + esc(fmtDate(x.created_at)) + '</td>' +
          '<td>' + (x.device_id ? '<span class="badge used">مربوط</span>' : '<span class="badge warn">مستني أول دخول</span>') + '</td>' +
          '<td>' + (x.device_id ? '<button type="button" class="btn btn-ghost btn-sm" data-reset="' + esc(x.id) + '">تصفير الجهاز</button> ' : '') +
          '<button type="button" class="btn btn-danger btn-sm" data-unenroll="' + esc(x.id) + '">إلغاء الاشتراك</button></td></tr>').join('')
      : '<tr><td colspan="7" class="muted">لسه مفيش اشتراكات.</td></tr>';
  }
  $('#ae-rows').addEventListener('click', async (e) => {
    const reset = e.target.closest('[data-reset]');
    const un = e.target.closest('[data-unenroll]');
    if (reset) {
      if (!window.confirm('تصفّر الجهاز؟ أول جهاز يدخل بعدها هو اللي هيتربط.')) return;
      const r = await sb.rpc('reset_device', { p_enrollment_id: reset.dataset.reset });
      if (r.error) { toast(errMsg(r.error), 'error'); return; }
      toast('تم تصفير الجهاز', 'ok');
      await loadEnrollments();
    } else if (un) {
      if (!window.confirm('تلغي اشتراك الطالب ده في المادة؟ الكود اللي استخدمه مش هيرجع.')) return;
      const r = await sb.from('enrollments').delete().eq('id', un.dataset.unenroll);
      if (r.error) { toast(errMsg(r.error), 'error'); return; }
      toast('تم إلغاء الاشتراك', 'ok');
      await loadEnrollments();
    }
  });


  /* ---------- لوحة المدرسين: كل مدرس بمواده وأكواده وطلابه + توليد أكواد سريع ---------- */
  function renderOverview() {
    const cnt = (arr, f) => arr.filter(f).length;
    $('#ov-stats').innerHTML =
      '<div class="stat"><b>' + teachers.length + '</b>مدرس</div>' +
      '<div class="stat"><b>' + subjects.length + '</b>مادة</div>' +
      '<div class="stat"><b>' + enrolls.length + '</b>اشتراك</div>' +
      '<div class="stat"><b>' + cnt(codes, (c) => c.status === 'new') + '</b>كود جديد</div>' +
      '<div class="stat"><b>' + cnt(codes, (c) => c.status === 'used') + '</b>كود مستخدم</div>';
    $('#ov-rows').innerHTML = teachers.length
      ? teachers.map((t) =>
          '<tr' + (t.id === ovOpen ? ' class="ov-on"' : '') + '><td><a href="#" data-ov="' + esc(t.id) + '"><strong>' + esc(t.display_name) + '</strong></a>' +
          (t.account ? '<br><span class="ltr small muted">' + esc(t.account.phone || t.account.email || '') + '</span>' : '<br><span class="badge warn">مش مربوط بحساب</span>') + '</td>' +
          '<td>' + (t.is_active ? '<span class="badge new">ظاهر</span>' : '<span class="badge disabled">مخفي</span>') + '</td>' +
          '<td>' + cnt(subjects, (s) => s.teacher_id === t.id) + '</td>' +
          '<td>' + cnt(enrolls, (e) => e.teacher_id === t.id) + '</td>' +
          '<td>' + cnt(codes, (c) => c.teacher_id === t.id && c.status === 'new') + '</td>' +
          '<td>' + cnt(codes, (c) => c.teacher_id === t.id && c.status === 'used') + '</td>' +
          '<td><button type="button" class="btn btn-sm" data-ov="' + esc(t.id) + '">' + (t.id === ovOpen ? 'إخفاء' : 'التفاصيل') + '</button></td></tr>').join('')
      : '<tr><td colspan="7" class="muted">ضيف أول مدرس من تبويب «إضافة مدرس».</td></tr>';
    renderOvDetail();
  }

  function renderOvDetail() {
    const box = $('#ov-detail');
    const t = teachers.find((x) => x.id === ovOpen);
    if (!t) { box.innerHTML = ''; return; }
    const subs = subjects.filter((s) => s.teacher_id === t.id);
    const studs = enrolls.filter((e) => e.teacher_id === t.id);
    let h = '<div class="card ov-card"><h3>' + esc(t.display_name) + '</h3>' +
      '<p><a class="btn btn-ghost btn-sm" href="teacher.html?teacher=' + encodeURIComponent(t.id) + '">افتح لوحة المدرس (محاضراته وامتحاناته ورسايله)</a></p>';
    h += '<h4>المواد والأكواد</h4>';
    if (!subs.length) {
      h += '<p class="muted small">المدرس ده ملوش مواد. ضيف له مادة من تبويب «المواد» الأول.</p>';
    } else {
      h += '<div class="table-wrap"><table><thead><tr><th>المادة</th><th>القسم</th><th>الطلاب</th><th>أكواد جديدة</th><th>مستخدمة</th><th>موقوفة</th><th>ولّد أكواد</th><th></th></tr></thead><tbody>' +
        subs.map((s) => {
          const cs = codes.filter((c) => c.subject_id === s.id);
          return '<tr><td>' + esc(s.name) + (s.grade ? ' <span class="small muted">(' + esc(s.grade) + ')</span>' : '') + '</td>' +
            '<td>' + esc(stageName(s.stage)) + (s.category ? ' · ' + esc(s.category) : '') + '</td>' +
            '<td>' + studs.filter((e) => e.subject_id === s.id).length + '</td>' +
            '<td>' + cs.filter((c) => c.status === 'new').length + '</td>' +
            '<td>' + cs.filter((c) => c.status === 'used').length + '</td>' +
            '<td>' + cs.filter((c) => c.status === 'disabled').length + '</td>' +
            '<td><input type="number" class="ov-count" min="1" max="1000" value="20" data-ovcount="' + esc(s.id) + '"> ' +
            '<button type="button" class="btn btn-sm" data-ovgen="' + esc(s.id) + '">ولّد</button></td>' +
            '<td><button type="button" class="btn btn-ghost btn-sm" data-ovcsv="' + esc(s.id) + '">تنزيل أكوادها</button></td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    h += '<div id="ov-out" hidden><p class="notice ok card small" id="ov-info"></p>' +
      '<textarea class="codes-out" id="ov-text" readonly></textarea>' +
      '<button type="button" class="btn btn-ghost" id="ov-batch-csv">تنزيل الأكواد دي CSV</button></div>';
    h += '<h4>الطلاب (' + studs.length + ')</h4>';
    h += studs.length
      ? '<div class="table-wrap"><table><thead><tr><th>الطالب</th><th>الموبايل</th><th>المادة</th><th>تاريخ الاشتراك</th><th>الجهاز</th></tr></thead><tbody>' +
        studs.map((x) =>
          '<tr><td>' + esc(x.student ? x.student.full_name : '') + '</td>' +
          '<td class="ltr">' + esc(x.student ? x.student.phone || '' : '') + '</td>' +
          '<td>' + esc(x.subject ? x.subject.name : '') + '</td>' +
          '<td>' + esc(fmtDate(x.created_at)) + '</td>' +
          '<td>' + (x.device_id ? '<span class="badge used">مربوط</span>' : '<span class="badge warn">مستني أول دخول</span>') + '</td></tr>').join('') +
        '</tbody></table></div>'
      : '<p class="muted small">مفيش طلاب مشتركين مع المدرس ده لحد دلوقتي.</p>';
    h += '</div>';
    box.innerHTML = h;
  }

  $('#ov-rows').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ov]');
    if (!b) return;
    e.preventDefault();
    ovOpen = ovOpen === b.dataset.ov ? '' : b.dataset.ov;
    renderOverview();
    if (ovOpen) $('#ov-detail').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  $('#ov-detail').addEventListener('click', async (e) => {
    const gen = e.target.closest('[data-ovgen]');
    const csv = e.target.closest('[data-ovcsv]');
    if (e.target.closest('#ov-batch-csv')) {
      if (ovBatch.length) codesToCsv('codes-batch.csv', ovBatch);
      return;
    }
    if (csv) {
      const rows = codes.filter((c) => c.subject_id === csv.dataset.ovcsv);
      if (!rows.length) { toast('المادة دي ملهاش أكواد لسه.', 'error'); return; }
      codesToCsv('codes.csv', rows);
      return;
    }
    if (!gen) return;
    const sid = gen.dataset.ovgen;
    const s = subjects.find((x) => x.id === sid);
    const inp = $('#ov-detail').querySelector('[data-ovcount="' + sid + '"]');
    const count = parseInt(inp ? inp.value : '', 10);
    if (!s) return;
    if (!(count >= 1 && count <= 1000)) { toast('العدد لازم يكون من 1 لـ 1000.', 'error'); return; }
    if (!window.confirm('تولّد ' + count + ' كود لـ ' + subjectLabel(s) + '؟')) return;
    gen.disabled = true;
    const r = await sb.rpc('generate_codes', { p_subject_id: sid, p_count: count, p_batch: '' });
    gen.disabled = false;
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    const made = r.data || [];
    ovBatch = made.map((c) => ({
      code: c.code, status: c.status, batch_label: c.batch_label, used_at: null, student: null,
      teacher: { display_name: teacherName(s.teacher_id) }, subject: { name: s.name }
    }));
    toast('تم توليد الأكواد', 'ok');
    await loadCodes();
    $('#ov-info').textContent = 'تم توليد ' + made.length + ' كود لـ ' + subjectLabel(s) + '. انسخهم أو نزّل الملف وسلّمه للمدرس.';
    $('#ov-text').value = made.map((c) => fmtCode(c.code)).join('\n');
    $('#ov-out').hidden = false;
  });

  setupTabs();
  await loadTeachers();
  await loadSubjects();
  await Promise.all([loadCodes(), loadEnrollments()]);
})();
