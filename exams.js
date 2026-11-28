'use strict';
/* امتحانات المادة للطالب: القائمة + الحل + النتيجة */

(async function () {
  const ctx = await initPage({ active: 'subjects', roles: ['student', 'teacher', 'admin'] });
  if (!ctx) return;

  const subjectId = new URLSearchParams(window.location.search).get('subject') || '';
  const msg = $('#x-msg');
  if (!UUID_RE.test(subjectId)) {
    msg.innerHTML = '<div class="card notice error">اللينك مش صحيح. ادخل من صفحة <a href="my-subjects.html">موادي</a>.</div>';
    return;
  }

  /* نفس قاعدة المحاضرات: مشترك + من الجهاز المربوط */
  const ms = await sb.rpc('my_subjects', { p_device_id: DEVICE_ID });
  if (ms.error) { msg.innerHTML = '<div class="card notice error">' + esc(errMsg(ms.error)) + '</div>'; return; }
  const sub = (ms.data || []).find((r) => r.subject_id === subjectId);
  if (!sub) {
    msg.innerHTML = '<div class="card notice warn">انت مش مشترك في المادة دي. <a href="redeem.html">فعّل كود</a> الأول.</div>';
    return;
  }
  if (!sub.device_ok) {
    msg.innerHTML = '<div class="card notice warn"><strong>المادة دي مفعّلة على جهاز تاني.</strong> افتحها من نفس الموبايل والمتصفح اللي فعّلت منه.</div>';
    return;
  }
  $('#x-sub').textContent = sub.subject_name + (sub.grade ? ' - ' + sub.grade : '') + ' • ' + sub.teacher_name;
  $('#x-back').href = 'player.html?subject=' + encodeURIComponent(subjectId);
  $('#x-back').textContent = 'رجوع للمحاضرات';

  let exams = [];
  let attempts = {};
  let currentId = null;
  let questions = [];
  let answers = {};
  let timer = null;
  let deadline = 0;
  let submitting = false;

  function show(which) {
    $('#x-list').hidden = which !== 'list';
    $('#x-take').hidden = which !== 'take';
    $('#x-result').hidden = which !== 'result';
    window.scrollTo(0, 0);
  }
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
  function storeKey() { return 'edu_exam_' + currentId; }

  async function loadList() {
    stopTimer();
    currentId = null;
    const [eRes, aRes] = await Promise.all([
      sb.from('exams').select('id,title,duration_minutes,question_count,total_points,created_at')
        .eq('subject_id', subjectId).eq('is_published', true).order('created_at'),
      sb.from('exam_attempts').select('exam_id,submitted_at,score,total').eq('student_id', ctx.user.id)
    ]);
    const err = eRes.error || aRes.error;
    if (err) { msg.innerHTML = '<div class="card notice error">' + esc(errMsg(err)) + '</div>'; return; }
    msg.innerHTML = '';
    exams = eRes.data || [];
    attempts = {};
    (aRes.data || []).forEach((a) => { attempts[a.exam_id] = a; });
    $('#x-list').innerHTML = exams.length
      ? exams.map((e) => {
          const a = attempts[e.id];
          const meta = e.question_count + ' سؤال • ' + e.total_points + ' درجة' +
            (e.duration_minutes ? ' • ' + e.duration_minutes + ' دقيقة' : ' • من غير وقت');
          let action;
          if (a && a.submitted_at) {
            action = '<p><span class="badge new">اتحل</span> درجتك: <strong>' + esc(a.score) + ' / ' + esc(a.total) + '</strong></p>' +
              '<button type="button" class="btn btn-ghost" data-open="' + esc(e.id) + '">شوف إجاباتك</button>';
          } else if (a) {
            action = '<p><span class="badge warn">بدأت ومسلّمتش</span></p>' +
              '<button type="button" class="btn" data-open="' + esc(e.id) + '">كمّل الامتحان</button>';
          } else {
            action = '<button type="button" class="btn" data-start="' + esc(e.id) + '">ابدأ الامتحان</button>';
          }
          return '<div class="card"><h3>' + esc(e.title) + '</h3><p class="muted small">' + esc(meta) + '</p>' + action + '</div>';
        }).join('')
      : '<div class="card center muted">لسه مفيش امتحانات في المادة دي.</div>';
    show('list');
  }

  function renderResult(d) {
    stopTimer();
    try { sessionStorage.removeItem(storeKey()); } catch (e) { /* مش مهم */ }
    $('#x-result-title').textContent = d.title || 'نتيجة الامتحان';
    $('#x-score').textContent = d.score + ' / ' + d.total;
    $('#x-result-note').textContent = d.is_late
      ? 'الوقت خلص قبل التسليم، فالامتحان اتسجل بصفر.'
      : 'اتسلّم: ' + fmtDate(d.submitted_at);
    $('#x-review').innerHTML = (d.review || []).map((q, i) => {
      const opts = (q.options || []).map((o, k) => {
        let cls = 'opt';
        let tag = '';
        if (k === q.correct) { cls += ' right'; tag = ' ✔ الإجابة الصح'; }
        if (k === q.chosen && k !== q.correct) { cls += ' wrong'; tag = ' ✘ إجابتك'; }
        if (k === q.chosen && k === q.correct) tag = ' ✔ إجابتك صح';
        return '<div class="' + cls + '">' + esc(o) + '<span class="small">' + tag + '</span></div>';
      }).join('');
      return '<div class="card exam-q ' + (q.ok ? 'ok' : 'bad') + '">' +
        '<p class="q-head"><strong>' + (i + 1) + '. ' + esc(q.body) + '</strong> <span class="badge ' + (q.ok ? 'new' : 'disabled') + '">' +
        (q.ok ? q.points : 0) + ' / ' + esc(q.points) + '</span></p>' + opts +
        (q.chosen === null || q.chosen === undefined ? '<p class="small muted">مجاوبتش على السؤال ده.</p>' : '') + '</div>';
    }).join('');
    show('result');
  }

  function renderTake(d) {
    questions = d.questions || [];
    answers = {};
    try { answers = JSON.parse(sessionStorage.getItem(storeKey()) || '{}') || {}; } catch (e) { answers = {}; }
    $('#x-exam-title').textContent = d.title || '';
    $('#x-questions').innerHTML = questions.map((q, i) =>
      '<div class="card exam-q"><p class="q-head"><strong>' + (i + 1) + '. ' + esc(q.body) + '</strong> <span class="small muted">(' + esc(q.points) + ' درجة)</span></p>' +
      (q.options || []).map((o, k) =>
        '<label class="opt"><input type="radio" name="q-' + esc(q.id) + '" data-q="' + esc(q.id) + '" value="' + k + '"' +
        (answers[q.id] === k ? ' checked' : '') + '> <span>' + esc(o) + '</span></label>').join('') + '</div>').join('');
    const t = $('#x-timer');
    stopTimer();
    if (d.duration_minutes) {
      deadline = Date.now() + (d.seconds_left || 0) * 1000;
      t.hidden = false;
      const tick = () => {
        const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
        t.textContent = '⏱ ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
        t.classList.toggle('low', left <= 60);
        if (left <= 0) { stopTimer(); submit(true); }
      };
      tick();
      timer = setInterval(tick, 1000);
    } else {
      t.hidden = true;
    }
    show('take');
  }

  async function open(id, isStart) {
    const e = exams.find((x) => x.id === id);
    if (!e) return;
    if (isStart) {
      const warn = 'تبدأ الامتحان دلوقتي؟ الامتحان بيتحل مرة واحدة بس.' +
        (e.duration_minutes ? '\nالوقت ' + e.duration_minutes + ' دقيقة وهيبدأ يتحسب أول ما تدوس موافق، ومش بيقف لو قفلت الصفحة.' : '');
      if (!window.confirm(warn)) return;
    }
    const r = await sb.rpc('start_exam', { p_exam_id: id });
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    currentId = id;
    if (r.data && r.data.status === 'submitted') renderResult(r.data); else renderTake(r.data || {});
  }

  async function submit(auto) {
    if (submitting || !currentId) return;
    if (!auto) {
      const missing = questions.filter((q) => answers[q.id] === undefined).length;
      const text = missing
        ? 'في ' + missing + ' سؤال من غير إجابة. تسلّم برضو؟'
        : 'تسلّم الامتحان؟ مش هتقدر تعدّل بعد التسليم.';
      if (!window.confirm(text)) return;
    }
    submitting = true;
    $('#x-submit').disabled = true;
    const r = await sb.rpc('submit_exam', { p_exam_id: currentId, p_answers: answers });
    submitting = false;
    $('#x-submit').disabled = false;
    if (r.error) {
      toast(errMsg(r.error), 'error');
      if (auto) await loadList();
      return;
    }
    if (auto) toast('الوقت خلص، والامتحان اتسلّم.', 'info');
    renderResult(r.data || {});
  }

  $('#x-list').addEventListener('click', (e) => {
    const s = e.target.closest('[data-start]');
    const o = e.target.closest('[data-open]');
    if (s) open(s.dataset.start, true);
    else if (o) open(o.dataset.open, false);
  });
  $('#x-questions').addEventListener('change', (e) => {
    const i = e.target.closest('input[data-q]');
    if (!i) return;
    answers[i.dataset.q] = Number(i.value);
    try { sessionStorage.setItem(storeKey(), JSON.stringify(answers)); } catch (err) { /* مش مهم */ }
  });
  $('#x-submit').addEventListener('click', () => submit(false));
  $('#x-result-back').addEventListener('click', loadList);
  window.addEventListener('beforeunload', (e) => {
    if (currentId && !$('#x-take').hidden) { e.preventDefault(); e.returnValue = ''; }
  });

  await loadList();
})();
