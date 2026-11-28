'use strict';
/* لوحة المدرس: محاضراته، أكواده، طلابه. (الأدمن يقدر يفتحها لأي مدرس) */

(async function () {
  const ctx = await initPage({ active: 'teacher', roles: ['teacher', 'admin'] });
  if (!ctx) return;

  const isAdmin = ctx.profile.role === 'admin';
  const tMsg = $('#t-msg');
  let teacherId = null;
  let subjects = [];
  let lectures = [];
  let codes = [];
  let editingId = null;

  /* ---------- تحديد المدرس ---------- */
  if (isAdmin) {
    const r = await sb.from('teachers').select('id,display_name').order('created_at');
    const list = r.data || [];
    if (!list.length) {
      tMsg.innerHTML = '<div class="card notice warn">لسه مفيش مدرسين. ضيف مدرس من <a href="admin.html">لوحة الإدارة</a>.</div>';
      return;
    }
    const wanted = new URLSearchParams(window.location.search).get('teacher');
    const sel = $('#t-select');
    sel.innerHTML = list.map((t) => '<option value="' + esc(t.id) + '">' + esc(t.display_name) + '</option>').join('');
    teacherId = list.some((t) => t.id === wanted) ? wanted : list[0].id;
    sel.value = teacherId;
    $('#t-pick').hidden = false;
    sel.addEventListener('change', async () => { teacherId = sel.value; await loadAll(); });
  } else {
    if (!ctx.teacher || !ctx.teacher.is_active) {
      tMsg.innerHTML = '<div class="card notice warn">حسابك لسه مش مربوط بقسم مدرس. كلّم الإدارة.</div>';
      return;
    }
    teacherId = ctx.teacher.id;
    $('#t-title').textContent = 'لوحة المدرس: ' + ctx.teacher.display_name;
  }
  $('#t-body').hidden = false;

  function subjectLabel(s) { return s.name + (s.grade ? ' - ' + s.grade : ''); }

  /* ---------- المواد ---------- */
  async function loadSubjects() {
    const r = await sb.from('subjects').select('id,name,grade,is_active').eq('teacher_id', teacherId).order('created_at');
    if (r.error) { toast(errMsg(r.error), 'error'); subjects = []; } else { subjects = r.data || []; }
    const opts = subjects.map((s) => '<option value="' + esc(s.id) + '">' + esc(subjectLabel(s)) + '</option>').join('');
    $('#l-subject').innerHTML = opts || '<option value="">مفيش مواد</option>';
    $('#c-subject').innerHTML = '<option value="">كل المواد</option>' + opts;
    if (!subjects.length) {
      tMsg.innerHTML = '<div class="card notice warn">لسه مفيش مواد في القسم ده. الإدارة هي اللي بتضيف المواد.</div>';
    } else {
      tMsg.innerHTML = '';
    }
  }

  /* ---------- المحاضرات ---------- */
  function resetForm() {
    editingId = null;
    $('#l-form-title').textContent = 'إضافة محاضرة';
    $('#l-title').value = '';
    $('#l-yt').value = '';
    $('#l-desc').value = '';
    $('#l-intro').checked = false;
    $('#l-pos').value = String(lectures.length + 1);
    $('#l-cancel').hidden = true;
  }

  async function loadLectures() {
    const sid = $('#l-subject').value;
    lectures = [];
    if (sid) {
      const r = await sb.from('lectures').select('id,title,description,youtube_id,is_intro,position,created_at')
        .eq('subject_id', sid).order('position').order('created_at');
      if (r.error) toast(errMsg(r.error), 'error'); else lectures = r.data || [];
    }
    $('#l-rows').innerHTML = lectures.length
      ? lectures.map((l) =>
          '<tr><td>' + esc(l.position) + '</td><td class="wrap">' + esc(l.title) + '</td>' +
          '<td>' + (l.is_intro ? '<span class="badge new">تعريفية</span>' : '<span class="badge used">للمشتركين</span>') + '</td>' +
          '<td>' + esc(fmtDate(l.created_at)) + '</td>' +
          '<td><a class="btn btn-ghost btn-sm" href="player.html?subject=' + encodeURIComponent(sid) + '&lecture=' + encodeURIComponent(l.id) + '">عرض</a> ' +
          '<button type="button" class="btn btn-ghost btn-sm" data-edit="' + esc(l.id) + '">تعديل</button> ' +
          '<button type="button" class="btn btn-danger btn-sm" data-del="' + esc(l.id) + '">حذف</button></td></tr>').join('')
      : '<tr><td colspan="5" class="muted">لسه مفيش محاضرات في المادة دي.</td></tr>';
    resetForm();
  }

  $('#l-subject').addEventListener('change', loadLectures);
  $('#l-cancel').addEventListener('click', resetForm);

  $('#l-save').addEventListener('click', async () => {
    const sid = $('#l-subject').value;
    const title = $('#l-title').value.trim();
    const yt = ytId($('#l-yt').value);
    if (!sid) { toast('اختار المادة.', 'error'); return; }
    if (!title) { toast('اكتب عنوان المحاضرة.', 'error'); return; }
    if (!yt) { toast('لينك يوتيوب مش صحيح.', 'error'); return; }
    const row = {
      subject_id: sid,
      title: title,
      youtube_id: yt,
      description: $('#l-desc').value.trim(),
      is_intro: $('#l-intro').checked,
      position: Math.max(0, parseInt($('#l-pos').value, 10) || 0)
    };
    const btn = $('#l-save');
    btn.disabled = true;
    const r = editingId
      ? await sb.from('lectures').update(row).eq('id', editingId)
      : await sb.from('lectures').insert(row);
    btn.disabled = false;
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    toast('تم الحفظ', 'ok');
    await loadLectures();
  });

  $('#l-rows').addEventListener('click', async (e) => {
    const ed = e.target.closest('[data-edit]');
    const del = e.target.closest('[data-del]');
    if (ed) {
      const l = lectures.find((x) => x.id === ed.dataset.edit);
      if (!l) return;
      editingId = l.id;
      $('#l-form-title').textContent = 'تعديل محاضرة';
      $('#l-title').value = l.title;
      $('#l-yt').value = 'https://youtu.be/' + l.youtube_id;
      $('#l-desc').value = l.description || '';
      $('#l-intro').checked = !!l.is_intro;
      $('#l-pos').value = String(l.position);
      $('#l-cancel').hidden = false;
      $('#l-title').focus();
    } else if (del) {
      if (!window.confirm('تحذف المحاضرة دي؟')) return;
      const r = await sb.from('lectures').delete().eq('id', del.dataset.del);
      if (r.error) { toast(errMsg(r.error), 'error'); return; }
      toast('تم الحذف', 'ok');
      await loadLectures();
    }
  });

  /* ---------- الأكواد (قراءة فقط) ---------- */
  function filteredCodes() {
    const sid = $('#c-subject').value;
    const st = $('#c-status').value;
    return codes.filter((c) => (!sid || c.subject_id === sid) && (!st || c.status === st));
  }
  function renderCodes() {
    const rows = filteredCodes();
    const used = rows.filter((c) => c.status === 'used').length;
    const fresh = rows.filter((c) => c.status === 'new').length;
    $('#c-stats').innerHTML =
      '<div class="stat"><b>' + rows.length + '</b>إجمالي</div>' +
      '<div class="stat"><b>' + used + '</b>مستخدم</div>' +
      '<div class="stat"><b>' + fresh + '</b>متاح للبيع</div>';
    $('#c-rows').innerHTML = rows.length
      ? rows.map((c) =>
          '<tr><td class="mono ltr">' + esc(fmtCode(c.code)) + '</td>' +
          '<td>' + esc(c.subject ? c.subject.name : '') + '</td>' +
          '<td>' + esc(c.batch_label || '') + '</td>' +
          '<td><span class="badge ' + esc(c.status) + '">' + esc(STATUS_LABEL[c.status] || c.status) + '</span></td>' +
          '<td>' + esc(c.student ? c.student.full_name : '') + '</td>' +
          '<td class="ltr">' + esc(c.student ? c.student.phone || '' : '') + '</td>' +
          '<td>' + esc(fmtDate(c.used_at)) + '</td></tr>').join('')
      : '<tr><td colspan="7" class="muted">مفيش أكواد.</td></tr>';
  }
  async function loadCodes() {
    const r = await sb.from('codes')
      .select('id,code,status,batch_label,subject_id,created_at,used_at,subject:subjects!codes_subject_id_fkey(name),teacher:teachers!codes_teacher_id_fkey(display_name),student:profiles!codes_used_by_fkey(full_name,phone)')
      .eq('teacher_id', teacherId).order('created_at', { ascending: false }).limit(5000);
    if (r.error) { toast(errMsg(r.error), 'error'); codes = []; } else { codes = r.data || []; }
    renderCodes();
  }
  $('#c-subject').addEventListener('change', renderCodes);
  $('#c-status').addEventListener('change', renderCodes);
  $('#c-export').addEventListener('click', () => {
    const rows = filteredCodes();
    if (!rows.length) { toast('مفيش أكواد للتنزيل.', 'error'); return; }
    codesToCsv('codes.csv', rows);
  });

  /* ---------- الطلاب ---------- */
  async function loadStudents() {
    const r = await sb.from('enrollments')
      .select('id,created_at,device_id,subject:subjects!enrollments_subject_id_fkey(name,grade),student:profiles!enrollments_student_id_fkey(full_name,phone)')
      .eq('teacher_id', teacherId).order('created_at', { ascending: false }).limit(5000);
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    const rows = r.data || [];
    $('#s-stats').innerHTML = '<div class="stat"><b>' + rows.length + '</b>اشتراك</div>';
    $('#s-rows').innerHTML = rows.length
      ? rows.map((x) =>
          '<tr><td>' + esc(x.student ? x.student.full_name : '') + '</td>' +
          '<td class="ltr">' + esc(x.student ? x.student.phone || '' : '') + '</td>' +
          '<td>' + esc(x.subject ? subjectLabel(x.subject) : '') + '</td>' +
          '<td>' + esc(fmtDate(x.created_at)) + '</td>' +
          '<td>' + (x.device_id ? '<span class="badge used">مربوط</span>' : '<span class="badge warn">مستني أول دخول</span>') + '</td>' +
          '<td>' + (x.device_id ? '<button type="button" class="btn btn-ghost btn-sm" data-reset="' + esc(x.id) + '">تصفير الجهاز</button>' : '') + '</td></tr>').join('')
      : '<tr><td colspan="6" class="muted">لسه مفيش طلاب مشتركين.</td></tr>';
  }
  $('#s-rows').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-reset]');
    if (!b) return;
    if (!window.confirm('تصفّر الجهاز؟ الطالب هيقدر يفتح من موبايل جديد، وأول جهاز يدخل بعدها هو اللي هيتربط.')) return;
    const r = await sb.rpc('reset_device', { p_enrollment_id: b.dataset.reset });
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    toast('تم تصفير الجهاز', 'ok');
    await loadStudents();
  });

  async function loadAll() {
    await loadSubjects();
    await Promise.all([loadLectures(), loadCodes(), loadStudents()]);
    await window.TeacherExtra.reload();   // الامتحانات + الرسائل + طلبات الدفع
  }

  window.TeacherExtra.init({
    getTeacherId: () => teacherId,
    getSubjects: () => subjects,
    subjectLabel: subjectLabel,
    isAdmin: isAdmin,
    reloadCore: () => Promise.all([loadCodes(), loadStudents()])
  });
  setupTabs((name) => { window.TeacherExtra.onTab(name); });
  await loadAll();
})();
