'use strict';
/* شات الطالب مع مدرس المادة (محادثة خاصة) */

(async function () {
  const ctx = await initPage({ active: 'subjects', roles: ['student', 'teacher', 'admin'] });
  if (!ctx) return;

  const subjectId = new URLSearchParams(window.location.search).get('subject') || '';
  const msg = $('#ch-msg');
  if (!UUID_RE.test(subjectId)) {
    msg.innerHTML = '<div class="card notice error">اللينك مش صحيح. ادخل من صفحة <a href="my-subjects.html">موادي</a>.</div>';
    return;
  }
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
  $('#ch-title').textContent = 'شات مع ' + sub.teacher_name;
  $('#ch-sub').textContent = sub.subject_name + (sub.grade ? ' - ' + sub.grade : '');
  $('#ch-back').href = 'player.html?subject=' + encodeURIComponent(subjectId);
  $('#ch-back').textContent = 'رجوع للمحاضرات';
  $('#ch-area').hidden = false;

  const log = $('#ch-log');
  const text = $('#ch-text');
  let threadId = null;

  async function refresh() {
    const t = await sb.from('chat_threads').select('id,is_blocked,unread_student')
      .eq('subject_id', subjectId).eq('student_id', ctx.user.id).maybeSingle();
    if (t.error) { msg.innerHTML = '<div class="card notice error">' + esc(errMsg(t.error)) + '</div>'; return; }
    const thread = t.data;
    let msgs = [];
    if (thread) {
      threadId = thread.id;
      const m = await sb.from('chat_messages').select('id,sender_role,body,created_at')
        .eq('thread_id', thread.id).order('created_at', { ascending: false }).limit(200);
      if (m.error) { msg.innerHTML = '<div class="card notice error">' + esc(errMsg(m.error)) + '</div>'; return; }
      msgs = (m.data || []).reverse();
      if (thread.unread_student > 0) await sb.rpc('chat_mark_read', { p_thread_id: thread.id });
    }
    const blocked = !!(thread && thread.is_blocked);
    msg.innerHTML = blocked ? '<div class="card notice warn">المدرس قفل الشات معاك في المادة دي. تقدر تقرا الرسايل القديمة بس.</div>' : '';
    text.disabled = blocked;
    $('#ch-send').disabled = blocked;
    renderChatLog(log, msgs, 'student', false);
  }

  async function send() {
    const body = text.value.trim();
    if (!body) return;
    $('#ch-send').disabled = true;
    const r = await sb.rpc('chat_send', { p_subject_id: subjectId, p_student_id: null, p_body: body });
    $('#ch-send').disabled = false;
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    text.value = '';
    $('#ch-count').textContent = '0 / 1000';
    await refresh();
    log.scrollTop = log.scrollHeight;
  }

  $('#ch-send').addEventListener('click', send);
  text.addEventListener('input', () => { $('#ch-count').textContent = text.value.length + ' / 1000'; });

  await refresh();
  startPolling(refresh, 8000);
})();
