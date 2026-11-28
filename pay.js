'use strict';
/* الاشتراك بتحويل فودافون كاش / إنستاباي: الطالب يحوّل ويبعت طلب، والمدرس يأكد */

(async function () {
  const ctx = await initPage({ active: 'pay', roles: ['student', 'teacher', 'admin'] });
  if (!ctx) return;

  const subjectId = new URLSearchParams(window.location.search).get('subject') || '';
  const msg = $('#p-msg');
  const SUB_COLS = 'id,name,grade,category,is_active,price_egp,pay_enabled,pay_vodafone,pay_instapay,pay_note,teacher:teachers!subjects_teacher_id_fkey(display_name)';
  function label(s) { return s.name + (s.grade ? ' - ' + s.grade : ''); }

  async function loadMine() {
    let q = sb.from('payment_requests')
      .select('id,status,method,from_account,amount,reference,reject_reason,created_at,decided_at,subject:subjects!payment_requests_subject_id_fkey(name,grade)')
      .eq('student_id', ctx.user.id).order('created_at', { ascending: false }).limit(50);
    if (subjectId) q = q.eq('subject_id', subjectId);
    const r = await q;
    if (r.error) { $('#p-mine').innerHTML = '<div class="card notice error">' + esc(errMsg(r.error)) + '</div>'; return []; }
    const rows = r.data || [];
    $('#p-mine-title').hidden = !rows.length;
    $('#p-mine').innerHTML = rows.map((x) =>
      '<div class="card pay-req">' +
      '<div class="row spread wrap"><strong>' + esc(x.subject ? label(x.subject) : '') + '</strong>' + payBadge(x.status) + '</div>' +
      '<p class="small muted">' + esc(PAY_METHODS[x.method] || x.method) + ' • من <span class="ltr">' + esc(x.from_account) + '</span> • ' +
      esc(fmtMoney(x.amount)) + ' • ' + esc(fmtDate(x.created_at)) + '</p>' +
      (x.status === 'pending' ? '<p class="small">المدرس هيراجع التحويل ويفعّلك المادة. تابع من هنا أو من صفحة «موادي».</p>' : '') +
      (x.status === 'approved' ? '<p class="small">تم تفعيل المادة. <a href="my-subjects.html">افتح موادي</a></p>' : '') +
      (x.status === 'rejected' ? '<p class="small"><strong>سبب الرفض:</strong> ' + esc(x.reject_reason || 'مش مكتوب') + '</p>' : '') +
      '</div>').join('');
    return rows;
  }

  /* من غير مادة محددة: قائمة المواد اللي الدفع مفعّل فيها */
  if (!subjectId) {
    const r = await sb.from('subjects').select(SUB_COLS).eq('is_active', true).eq('pay_enabled', true).order('created_at');
    if (r.error) { msg.innerHTML = '<div class="card notice error">' + esc(errMsg(r.error)) + '</div>'; return; }
    const list = r.data || [];
    $('#p-pick').hidden = false;
    $('#p-subjects').innerHTML = list.length
      ? list.map((s) =>
          '<div class="card"><h3>' + esc(label(s)) + '</h3>' +
          '<p class="muted small">' + esc(s.teacher ? s.teacher.display_name : '') + '</p>' +
          '<div class="pay-price">' + esc(fmtMoney(s.price_egp)) + '</div>' +
          '<a class="btn" href="pay.html?subject=' + encodeURIComponent(s.id) + '">اشترك</a></div>').join('')
      : '<p class="muted">لسه مفيش مواد متاح فيها الدفع بالتحويل. اشتري كود من المدرس و<a href="redeem.html">فعّله</a>.</p>';
    await loadMine();
    return;
  }

  if (!UUID_RE.test(subjectId)) {
    msg.innerHTML = '<div class="card notice error">اللينك مش صحيح.</div>';
    return;
  }
  const [sRes, eRes] = await Promise.all([
    sb.from('subjects').select(SUB_COLS).eq('id', subjectId).maybeSingle(),
    sb.from('enrollments').select('id').eq('student_id', ctx.user.id).eq('subject_id', subjectId).limit(1)
  ]);
  if (sRes.error || eRes.error) {
    msg.innerHTML = '<div class="card notice error">' + esc(errMsg(sRes.error || eRes.error)) + '</div>';
    return;
  }
  const s = sRes.data;
  if (!s || !s.is_active) {
    msg.innerHTML = '<div class="card notice error">المادة مش موجودة.</div>';
    return;
  }
  const methods = [];
  if (s.pay_vodafone) methods.push(['vodafone', s.pay_vodafone]);
  if (s.pay_instapay) methods.push(['instapay', s.pay_instapay]);

  $('#p-title').textContent = 'اشتراك في مادة';
  $('#p-subject').textContent = label(s);
  $('#p-teacher').textContent = s.teacher ? s.teacher.display_name : '';
  $('#p-price').textContent = fmtMoney(s.price_egp);
  $('#p-dest').innerHTML = methods.map((m) =>
    '<p>حوّل على <strong>' + esc(PAY_METHODS[m[0]]) + '</strong>: <strong class="ltr mono pay-num">' + esc(m[1]) + '</strong></p>').join('');
  $('#p-note').textContent = s.pay_note || '';
  $('#p-method').innerHTML = methods.map((m) => '<option value="' + m[0] + '">' + esc(PAY_METHODS[m[0]]) + '</option>').join('');
  if (s.price_egp) $('#p-amount').value = String(Number(s.price_egp));
  $('#p-area').hidden = false;

  async function refresh() {
    const mine = await loadMine();
    const enrolled = (eRes.data || []).length > 0 || mine.some((x) => x.status === 'approved');
    const pending = mine.some((x) => x.status === 'pending');
    let note = '';
    if (enrolled) note = '<div class="card notice ok">انت مشترك في المادة دي فعلا. <a href="my-subjects.html">افتح موادي</a></div>';
    else if (!s.pay_enabled || !methods.length) note = '<div class="card notice warn">الدفع بالتحويل مش متاح للمادة دي دلوقتي. اشتري كود من المدرس و<a href="redeem.html">فعّله</a>.</div>';
    else if (pending) note = '<div class="card notice warn">طلبك اتبعت وقيد المراجعة. استنى المدرس يأكد التحويل.</div>';
    msg.innerHTML = note;
    $('#p-form').hidden = !!note;
  }

  $('#p-send').addEventListener('click', async () => {
    const from = toLatinDigits($('#p-from').value).trim();
    const amount = Number(toLatinDigits($('#p-amount').value));
    if (from.length < 3) { toast('اكتب الرقم أو الحساب اللي حوّلت منه.', 'error'); return; }
    if (!isFinite(amount) || amount <= 0) { toast('اكتب المبلغ صح.', 'error'); return; }
    if (!window.confirm('متأكد إنك حوّلت المبلغ فعلا؟ الطلب هيتبعت للمدرس يراجعه.')) return;
    const btn = $('#p-send');
    btn.disabled = true;
    const r = await sb.rpc('request_payment', {
      p_subject_id: subjectId,
      p_method: $('#p-method').value,
      p_from: from,
      p_amount: amount,
      p_reference: $('#p-ref').value.trim(),
      p_device_id: DEVICE_ID
    });
    btn.disabled = false;
    if (r.error) { toast(errMsg(r.error), 'error'); return; }
    toast('طلبك اتبعت للمدرس.', 'ok');
    await refresh();
  });

  await refresh();
})();
