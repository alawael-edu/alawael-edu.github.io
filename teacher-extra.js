'use strict';
/* لوحة المدرس (إضافات): الامتحانات + الرسائل + طلبات الدفع.
   بيتحمل قبل teacher.js، و teacher.js بينادي TeacherExtra.init / reload / onTab */

window.TeacherExtra = (function () {
  let api = null;          // { getTeacherId, getSubjects, subjectLabel, isAdmin }
  let ready = false;
  let activeTab = '';

  function subjOptions(withAll) {
    const opts = api.getSubjects().map((s) => '<option value="' + esc(s.id) + '">' + esc(api.subjectLabel(s)) + '</option>').join('');
    return (withAll ? '<option value="">كل المواد</option>' : '') + (opts || (withAll ? '' : '<option value="">مفيش مواد</option>'));
  }
  function subjName(id) {
    const s = api.getSubjects().find((x) => x.id === id);
    return s ? api.subjectLabel(s) : '';
  }
  function setBadge(tab, n) {
    const b = document.querySelector('[data-tab="' + tab + '"] .tab-badge');
    if (!b) return;
    b.textContent = n > 0 ? String(n) : '';
    b.hidden = !(n > 0);
  }

  /* ================= الامتحانات ================= */
  let exams = [];
  let xEditing = null;      // رقم الامتحان اللي بيتعدل
  let xResults = [];
  let xResultsExam = null;

  function qBlock(q) {
    q = q || { body: '', options: ['', ''], correct: 0, points: 1 };
    const uid = 'q' + Math.random().toString(36).slice(2, 9);
    const d = document.createElement('div');
    d.className = 'card q-edit';
    let opts = '';
    for (let k = 0; k < 4; k++) {
      opts += '<div class="q-opt"><input type="radio" name="' + uid + '" value="' + k + '"' + (q.correct === k ? ' checked' : '') +
        ' aria-label="الإجابة الصح"><input type="text" class="q-opt-text" maxlength="300" placeholder="الاختيار ' + (k + 1) + (k > 1 ? ' (اختياري)' : '') +
        '" value="' + esc(q.options[k] || '') + '"></div>';
    }
    d.innerHTML =
      '<div class="row spread"><strong class="q-num"></strong>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-qdel>مسح السؤال</button></div>' +
      '<textarea class="q-body" maxlength="1000" rows="2" placeholder="نص السؤال">' + esc(q.body) + '</textarea>' +
      '<p class="small muted">اكتب الاختيارات وعلّم على الدايرة جنب الإجابة الصح:</p>' + opts +
      '<label class="small">الدرجة <input type="number" class="q-points" min="1" max="100" value="' + esc(q.points || 1) + '" style="width:90px"></label>';
    return d;
  }
  function renumber() {
    $$('#x-qs .q-edit').forEach((d, i) => { d.querySelector('.q-num').textContent = 'سؤال ' + (i + 1); });
  }
  function xReset() {
    xEditing = null;
    $('#x-form-title').textContent = 'امتحان جديد';
    $('#x-title').value = '';
    $('#x-duration').value = '';
    $('#x-published').checked = false;
    $('#x-qs').innerHTML = '';
    $('#x-qs').appendChild(qBlock());
    renumber();
    $('#x-cancel').hidden = true;
  }
  function collectQuestions() {
    const out = [];
    let bad = 0;
    $$('#x-qs .q-edit').forEach((d, i) => {
      const body = d.querySelector('.q-body').value.trim();
      const texts = Array.prototype.map.call(d.querySelectorAll('.q-opt-text'), (x) => x.value.trim());
      const picked = d.querySelector('input[type="radio"]:checked');
      const pickedIdx = picked ? Number(picked.value) : -1;
      const options = [];
      let correct = -1;
      texts.forEach((t, k) => {
        if (!t) return;
        if (k === pickedIdx) correct = options.length;
        options.push(t);
      });
      const points = Math.round(Number(toLatinDigits(d.querySelector('.q-points').value)) || 1);
      if (!body || options.length < 2 || correct < 0 || points < 1 || points > 100) { if (!bad) bad = i + 1; return; }
      out.push({ body: body, options: options, correct: correct, points: points });
    });
    return { list: out, bad: bad };
  }

  async function loadExams() {
    const sid = $('#x-subject').value;
    exams = [];
    if (sid) {
      const r = await sb.from('exams').select('id,title,duration_minutes,is_published,question_count,total_points,created_at')
        .eq('subject_id', sid).order('created_at');
      if (r.error) toast(errMsg(r.error), 'error'); else exams = r.data || [];
      if (exams.length) {
        const a = await sb.from('exam_attempts').select('exam_id').in('exam_id', exams.map((e) => e.id)).limit(10000);
        const counts = {};
        (a.data || []).forEach((x) => { counts[x.exam_id] = (counts[x.exam_id] || 0) + 1; });
        exams.forEach((e) => { e.attempt_count = counts[e.id] || 0; });
      }
    }
    $('#x-rows').innerHTML = exams.length
      ? exams.map((e) => {
          const n = e.attempt_count || 0;
          return '<tr><td class="wrap">' + esc(e.title) + '</td>' +
            '<td>' + esc(e.question_count) + ' / ' + esc(e.total_points) + '</td>' +
            '<td>' + (e.duration_minutes ? esc(e.duration_minutes) + ' د' : '-') + '</td>' +
            '<td>' + (e.is_published ? '<span class="badge new">منشور</span>' : '<span class="badge used">مخفي</span>') + '</td>' +
            '<td>' + n + '</td>' +
            '<td><button type="button" class="btn btn-ghost btn-sm" data-xres="' + esc(e.id) + '">النتائج</button> ' +
            '<button type="button" class="btn btn-ghost btn-sm" data-xpub="' + esc(e.id) + '">' + (e.is_published ? 'إخفاء' : 'نشر') + '</button> ' +
            (n ? '' : '<button type="button" class="btn btn-ghost btn-sm" data-xedit="' + esc(e.id) + '">تعديل</button> ' +
              '<button type="button" class="btn btn-danger btn-sm" data-xdel="' + esc(e.id) + '">مسح</button>') + '</td></tr>';
        }).join('')
      : '<tr><td colspan="6" class="muted">لسه مفيش امتحانات في المادة دي.</td></tr>';
    $('#x-results').hidden = true;
  }

  async function xEdit(id) {
    const e = exams.find((x) => x.id === id);
    if (!e) return;
    const r = await sb.from('exam_questions').select('id,position,body,options,points,key:exam_answer_keys(correct_index)')
      .eq('exam_id', id).order('position');
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    xEditing = id;
    $('#x-form-title').textContent = 'تعديل امتحان';
    $('#x-title').value = e.title;
    $('#x-duration').value = e.duration_minutes || '';
    $('#x-published').checked = !!e.is_published;
    const box = $('#x-qs');
    box.innerHTML = '';
    (r.data || []).forEach((q) => {
      const k = Array.isArray(q.key) ? q.key[0] : q.key;
      box.appendChild(qBlock({ body: q.body, options: q.options || [], correct: k ? k.correct_index : 0, points: q.points }));
    });
    if (!box.children.length) box.appendChild(qBlock());
    renumber();
    $('#x-cancel').hidden = false;
    $('#x-form-title').scrollIntoView({ behavior: 'smooth' });
  }

  async function xSave() {
    const sid = $('#x-subject').value;
    if (!sid) { toast('اختار المادة الأول.', 'error'); return; }
    const title = $('#x-title').value.trim();
    if (!title) { toast('اكتب عنوان الامتحان.', 'error'); return; }
    const durRaw = toLatinDigits($('#x-duration').value).trim();
    const dur = durRaw ? Math.round(Number(durRaw)) : null;
    if (dur !== null && (!isFinite(dur) || dur < 1 || dur > 600)) { toast('مدة الامتحان لازم تكون من دقيقة لـ 600 دقيقة.', 'error'); return; }
    const c = collectQuestions();
    if (c.bad) { toast('سؤال ' + c.bad + ' ناقص: لازم نص، واختيارين على الأقل، والإجابة الصح تكون على اختيار مكتوب.', 'error'); return; }
    if (!c.list.length) { toast('ضيف سؤال واحد على الأقل.', 'error'); return; }
    const btn = $('#x-save');
    btn.disabled = true;
    const r = await sb.rpc('save_exam', {
      p_exam_id: xEditing, p_subject_id: sid, p_title: title, p_duration: dur,
      p_published: $('#x-published').checked, p_questions: c.list
    });
    btn.disabled = false;
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    toast('تم حفظ الامتحان', 'ok');
    xReset();
    await loadExams();
  }

  async function xShowResults(id) {
    const e = exams.find((x) => x.id === id);
    if (!e) return;
    const r = await sb.from('exam_attempts')
      .select('id,started_at,submitted_at,score,total,is_late,student:profiles!exam_attempts_student_id_fkey(full_name,phone)')
      .eq('exam_id', id).order('submitted_at', { ascending: false }).limit(5000);
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    xResults = r.data || [];
    xResultsExam = e;
    $('#x-results-title').textContent = 'نتائج: ' + e.title;
    $('#x-res-rows').innerHTML = xResults.length
      ? xResults.map((a) =>
          '<tr><td>' + esc(a.student ? a.student.full_name : '') + '</td>' +
          '<td class="ltr">' + esc(a.student ? a.student.phone || '' : '') + '</td>' +
          '<td>' + (a.submitted_at ? '<strong>' + esc(a.score) + '</strong>' : '-') + '</td>' +
          '<td>' + esc(a.submitted_at ? a.total : e.total_points) + '</td>' +
          '<td>' + (a.submitted_at ? esc(fmtDate(a.submitted_at)) + (a.is_late ? ' <span class="badge disabled">الوقت خلص</span>' : '')
                                   : '<span class="badge warn">بدأ ومسلّمش</span>') + '</td></tr>').join('')
      : '<tr><td colspan="5" class="muted">لسه مفيش طلاب حلّوا الامتحان ده.</td></tr>';
    $('#x-results').hidden = false;
    $('#x-results').scrollIntoView({ behavior: 'smooth' });
  }

  function bindExams() {
    $('#x-subject').addEventListener('change', async () => { xReset(); await loadExams(); });
    $('#x-add-q').addEventListener('click', () => {
      if ($$('#x-qs .q-edit').length >= 100) { toast('الحد الأقصى 100 سؤال.', 'error'); return; }
      $('#x-qs').appendChild(qBlock());
      renumber();
    });
    $('#x-qs').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-qdel]');
      if (!b) return;
      if ($$('#x-qs .q-edit').length <= 1) { toast('لازم سؤال واحد على الأقل.', 'error'); return; }
      b.closest('.q-edit').remove();
      renumber();
    });
    $('#x-save').addEventListener('click', xSave);
    $('#x-cancel').addEventListener('click', xReset);
    $('#x-rows').addEventListener('click', async (ev) => {
      const t = ev.target;
      const res = t.closest('[data-xres]');
      const pub = t.closest('[data-xpub]');
      const ed = t.closest('[data-xedit]');
      const del = t.closest('[data-xdel]');
      if (res) { await xShowResults(res.dataset.xres); return; }
      if (ed) { await xEdit(ed.dataset.xedit); return; }
      if (pub) {
        const e = exams.find((x) => x.id === pub.dataset.xpub);
        if (!e) return;
        const r = await sb.rpc('set_exam_published', { p_exam_id: e.id, p_published: !e.is_published });
        if (r.error) { toast(errMsg(r.error), 'error'); return; }
        toast(e.is_published ? 'الامتحان اتخفى عن الطلاب' : 'الامتحان اتنشر للطلاب', 'ok');
        await loadExams();
        return;
      }
      if (del) {
        if (!window.confirm('تمسح الامتحان ده نهائي؟')) return;
        const r = await sb.rpc('delete_exam', { p_exam_id: del.dataset.xdel });
        if (r.error) { toast(errMsg(r.error), 'error'); return; }
        toast('تم مسح الامتحان', 'ok');
        if (xEditing === del.dataset.xdel) xReset();
        await loadExams();
      }
    });
    $('#x-res-export').addEventListener('click', () => {
      if (!xResults.length) { toast('مفيش نتائج للتنزيل.', 'error'); return; }
      downloadCsv('exam-results.csv', ['الطالب', 'الموبايل', 'الدرجة', 'من', 'وقت التسليم', 'ملاحظة'],
        xResults.map((a) => [
          a.student ? a.student.full_name : '', a.student ? a.student.phone || '' : '',
          a.submitted_at ? a.score : '', a.submitted_at ? a.total : (xResultsExam ? xResultsExam.total_points : ''),
          fmtDate(a.submitted_at), a.submitted_at ? (a.is_late ? 'الوقت خلص' : '') : 'بدأ ومسلّمش'
        ]));
    });
  }

  /* ================= الرسائل ================= */
  let threads = [];
  let openThread = null;

  async function loadThreads() {
    const r = await sb.from('chat_threads')
      .select('id,subject_id,student_id,is_blocked,unread_teacher,last_message_at,last_message_text,student:profiles!chat_threads_student_id_fkey(full_name,phone)')
      .eq('teacher_id', api.getTeacherId()).not('last_message_at', 'is', null)
      .order('last_message_at', { ascending: false }).limit(500);
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    threads = r.data || [];
    setBadge('chat', threads.reduce((n, t) => n + (t.unread_teacher || 0), 0));
    $('#m-threads').innerHTML = threads.length
      ? threads.map((t) =>
          '<button type="button" class="thread' + (openThread === t.id ? ' active' : '') + '" data-thread="' + esc(t.id) + '">' +
          '<span class="row spread"><strong>' + esc(t.student ? t.student.full_name : 'طالب') + '</strong>' +
          (t.unread_teacher ? '<span class="badge disabled">' + esc(t.unread_teacher) + '</span>' : '') + '</span>' +
          '<span class="small muted"><span class="ltr">' + esc(t.student ? t.student.phone || '' : '') + '</span> • ' + esc(subjName(t.subject_id)) +
          (t.is_blocked ? ' • <span class="badge disabled">محظور</span>' : '') + '</span>' +
          '<span class="small thread-last">' + esc(t.last_message_text) + '</span>' +
          '<span class="small muted">' + esc(fmtDate(t.last_message_at)) + '</span></button>').join('')
      : '<p class="muted">لسه مفيش رسايل من الطلاب.</p>';
  }

  async function loadMessages() {
    const t = threads.find((x) => x.id === openThread);
    if (!t) { $('#m-chat').hidden = true; return; }
    const r = await sb.from('chat_messages').select('id,sender_role,body,created_at')
      .eq('thread_id', t.id).order('created_at', { ascending: false }).limit(200);
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    $('#m-chat').hidden = false;
    $('#m-chat-title').textContent = (t.student ? t.student.full_name : 'طالب') + ' • ' + subjName(t.subject_id);
    $('#m-block').textContent = t.is_blocked ? 'فك الحظر' : 'حظر الطالب من الشات';
    renderChatLog($('#m-log'), (r.data || []).reverse(), 'teacher', true);
    if (t.unread_teacher > 0) {
      const m = await sb.rpc('chat_mark_read', { p_thread_id: t.id });
      if (!m.error && !api.isAdmin) { t.unread_teacher = 0; }
    }
  }

  async function chatRefresh() {
    await loadThreads();
    if (openThread) await loadMessages();
  }

  function bindChat() {
    $('#m-threads').addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-thread]');
      if (!b) return;
      openThread = b.dataset.thread;
      const log = $('#m-log');
      log.dataset.sig = '';
      log.dataset.once = '';
      await loadMessages();
      await loadThreads();
      $('#m-chat').scrollIntoView({ behavior: 'smooth' });
    });
    $('#m-send').addEventListener('click', async () => {
      const t = threads.find((x) => x.id === openThread);
      const body = $('#m-text').value.trim();
      if (!t || !body) return;
      $('#m-send').disabled = true;
      const r = await sb.rpc('chat_send', { p_subject_id: t.subject_id, p_student_id: t.student_id, p_body: body });
      $('#m-send').disabled = false;
      if (r.error) { toast(errMsg(r.error), 'error'); return; }
      $('#m-text').value = '';
      await chatRefresh();
      const log = $('#m-log');
      log.scrollTop = log.scrollHeight;
    });
    $('#m-block').addEventListener('click', async () => {
      const t = threads.find((x) => x.id === openThread);
      if (!t) return;
      if (!t.is_blocked && !window.confirm('تحظر الطالب ده من الشات في المادة دي؟ مش هيقدر يبعتلك رسايل لحد ما تفك الحظر.')) return;
      const r = await sb.rpc('chat_set_blocked', { p_thread_id: t.id, p_blocked: !t.is_blocked });
      if (r.error) { toast(errMsg(r.error), 'error'); return; }
      toast(t.is_blocked ? 'تم فك الحظر' : 'تم حظر الطالب من الشات', 'ok');
      await chatRefresh();
    });
    $('#m-log').addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-msgdel]');
      if (!b) return;
      if (!window.confirm('تمسح الرسالة دي؟')) return;
      const r = await sb.rpc('chat_delete_message', { p_message_id: b.dataset.msgdel });
      if (r.error) { toast(errMsg(r.error), 'error'); return; }
      await chatRefresh();
    });
    startPolling(async () => { if (ready && activeTab === 'chat') await chatRefresh(); }, 8000);
  }

  /* ================= طلبات الدفع ================= */
  let payRows = [];
  let paySubjects = [];

  async function loadPaySettings() {
    const r = await sb.from('subjects').select('id,name,grade,price_egp,pay_enabled,pay_vodafone,pay_instapay,pay_note')
      .eq('teacher_id', api.getTeacherId()).order('created_at');
    if (r.error) { toast(errMsg(r.error), 'error'); paySubjects = []; } else { paySubjects = r.data || []; }
    fillPayForm();
  }
  function fillPayForm() {
    const s = paySubjects.find((x) => x.id === $('#p-subject').value);
    $('#p-price').value = s && s.price_egp !== null && s.price_egp !== undefined ? String(Number(s.price_egp)) : '';
    $('#p-enabled').checked = !!(s && s.pay_enabled);
    $('#p-vodafone').value = s ? s.pay_vodafone || '' : '';
    $('#p-instapay').value = s ? s.pay_instapay || '' : '';
    $('#p-note').value = s ? s.pay_note || '' : '';
  }

  async function loadCodesLeft() {
    const subs = api.getSubjects();
    const counts = await Promise.all(subs.map((s) =>
      sb.from('codes').select('id', { count: 'exact', head: true }).eq('subject_id', s.id).eq('status', 'new')));
    $('#p-codes').innerHTML = subs.length
      ? subs.map((s, i) => {
          const n = counts[i].error ? '؟' : (counts[i].count || 0);
          return '<div class="stat' + (n === 0 ? ' zero' : '') + '"><b>' + n + '</b>كود متاح: ' + esc(api.subjectLabel(s)) + '</div>';
        }).join('')
      : '';
  }

  async function loadPayments() {
    const r = await sb.from('payment_requests')
      .select('id,subject_id,student_name,student_phone,method,from_account,amount,reference,status,reject_reason,created_at,decided_at')
      .eq('teacher_id', api.getTeacherId()).order('created_at', { ascending: false }).limit(2000);
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    payRows = r.data || [];
    const pending = payRows.filter((x) => x.status === 'pending');
    const done = payRows.filter((x) => x.status !== 'pending');
    setBadge('payments', pending.length);
    const cells = (x) =>
      '<td>' + esc(x.student_name) + '</td><td class="ltr">' + esc(x.student_phone) + '</td>' +
      '<td>' + esc(subjName(x.subject_id)) + '</td><td>' + esc(PAY_METHODS[x.method] || x.method) + '</td>' +
      '<td class="ltr">' + esc(x.from_account) + '</td><td>' + esc(fmtMoney(x.amount)) + '</td>' +
      '<td class="wrap">' + esc(x.reference) + '</td><td>' + esc(fmtDate(x.created_at)) + '</td>';
    $('#p-pending').innerHTML = pending.length
      ? pending.map((x) => '<tr>' + cells(x) +
          '<td><button type="button" class="btn btn-sm" data-pok="' + esc(x.id) + '">تأكيد</button> ' +
          '<button type="button" class="btn btn-danger btn-sm" data-pno="' + esc(x.id) + '">رفض</button></td></tr>').join('')
      : '<tr><td colspan="9" class="muted">مفيش طلبات مستنية.</td></tr>';
    $('#p-history').innerHTML = done.length
      ? done.map((x) => '<tr>' + cells(x) + '<td>' + payBadge(x.status) +
          (x.status === 'rejected' && x.reject_reason ? '<div class="small muted">' + esc(x.reject_reason) + '</div>' : '') +
          '<div class="small muted">' + esc(fmtDate(x.decided_at)) + '</div></td></tr>').join('')
      : '<tr><td colspan="9" class="muted">لسه مفيش طلبات اتراجعت.</td></tr>';
  }

  async function payRefresh() {
    await Promise.all([loadPayments(), loadCodesLeft()]);
  }

  function bindPayments() {
    $('#p-subject').addEventListener('change', fillPayForm);
    $('#p-save').addEventListener('click', async () => {
      const sid = $('#p-subject').value;
      if (!sid) { toast('اختار المادة الأول.', 'error'); return; }
      const raw = toLatinDigits($('#p-price').value).trim();
      const price = raw ? Number(raw) : null;
      if (price !== null && (!isFinite(price) || price < 0)) { toast('اكتب السعر صح.', 'error'); return; }
      const r = await sb.rpc('set_subject_payment', {
        p_subject_id: sid, p_price: price, p_enabled: $('#p-enabled').checked,
        p_vodafone: toLatinDigits($('#p-vodafone').value).trim(), p_instapay: $('#p-instapay').value.trim(),
        p_note: $('#p-note').value.trim()
      });
      if (r.error) { toast(errMsg(r.error), 'error'); return; }
      toast('تم حفظ إعدادات الدفع', 'ok');
      const keep = sid;
      await loadPaySettings();
      $('#p-subject').value = keep;
      fillPayForm();
    });
    $('#p-pending').addEventListener('click', async (ev) => {
      const ok = ev.target.closest('[data-pok]');
      const no = ev.target.closest('[data-pno]');
      if (ok) {
        if (!window.confirm('اتأكدت إن التحويل وصل محفظتك فعلا؟ التأكيد هيفعّل المادة للطالب ويستهلك كود من أكواد المادة.')) return;
        ok.disabled = true;
        const r = await sb.rpc('approve_payment', { p_request_id: ok.dataset.pok });
        ok.disabled = false;
        if (r.error) { toast(errMsg(r.error), 'error'); return; }
        toast('تم التأكيد وتفعيل المادة للطالب', 'ok');
        await payRefresh();
        if (api.reloadCore) await api.reloadCore();
      } else if (no) {
        const reason = window.prompt('سبب الرفض (هيظهر للطالب):', '');
        if (reason === null) return;
        const r = await sb.rpc('reject_payment', { p_request_id: no.dataset.pno, p_reason: reason });
        if (r.error) { toast(errMsg(r.error), 'error'); return; }
        toast('تم رفض الطلب', 'ok');
        await payRefresh();
      }
    });
    $('#p-export').addEventListener('click', () => {
      if (!payRows.length) { toast('مفيش طلبات للتنزيل.', 'error'); return; }
      downloadCsv('payments.csv',
        ['الطالب', 'الموبايل', 'المادة', 'الطريقة', 'حوّل من', 'المبلغ', 'ملاحظة التحويل', 'وقت الطلب', 'الحالة', 'سبب الرفض', 'وقت المراجعة'],
        payRows.map((x) => [
          x.student_name, x.student_phone, subjName(x.subject_id), PAY_METHODS[x.method] || x.method, x.from_account, x.amount,
          x.reference, fmtDate(x.created_at), (PAY_STATUS[x.status] || [x.status])[0], x.reject_reason, fmtDate(x.decided_at)
        ]));
    });
  }

  /* ================= الربط مع teacher.js ================= */
  function init(a) {
    api = a;
    bindExams();
    bindChat();
    bindPayments();
  }
  async function reload() {
    ready = false;
    openThread = null;
    $('#m-chat').hidden = true;
    $('#x-subject').innerHTML = subjOptions(false);
    $('#p-subject').innerHTML = subjOptions(false);
    xReset();
    await Promise.all([loadExams(), loadThreads(), loadPaySettings(), payRefresh()]);
    ready = true;
  }
  async function onTab(name) {
    activeTab = name;
    if (!ready) return;
    if (name === 'chat') await chatRefresh();
    if (name === 'payments') await payRefresh();
  }

  return { init: init, reload: reload, onTab: onTab };
})();
