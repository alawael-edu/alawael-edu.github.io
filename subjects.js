'use strict';
/* مواد الطالب */

(async function () {
  const ctx = await initPage({ active: 'subjects', roles: ['student', 'teacher', 'admin'] });
  if (!ctx) return;

  const box = $('#subjects');

  /* طلبات الدفع بتاعتي (قيد المراجعة / مرفوض) */
  (async function () {
    const r = await sb.from('payment_requests')
      .select('id,status,reject_reason,created_at,subject_id,subject:subjects!payment_requests_subject_id_fkey(name,grade)')
      .eq('student_id', ctx.user.id).order('created_at', { ascending: false }).limit(30);
    if (r.error) return;
    const seen = {};
    const rows = (r.data || []).filter((x) => { if (seen[x.subject_id]) return false; seen[x.subject_id] = 1; return x.status !== 'approved'; });
    if (!rows.length) return;
    $('#pay-status').innerHTML = '<h2 class="section-title">طلبات الدفع</h2>' + rows.map((x) =>
      '<div class="card pay-req"><div class="row spread wrap"><strong>' +
      esc(x.subject ? x.subject.name + (x.subject.grade ? ' - ' + x.subject.grade : '') : '') + '</strong>' + payBadge(x.status) + '</div>' +
      '<p class="small muted">' + esc(fmtDate(x.created_at)) + '</p>' +
      (x.status === 'rejected'
        ? '<p class="small"><strong>سبب الرفض:</strong> ' + esc(x.reject_reason || 'مش مكتوب') + ' · <a href="pay.html?subject=' + encodeURIComponent(x.subject_id) + '">ابعت طلب جديد</a></p>'
        : '<p class="small">المدرس لسه بيراجع التحويل. أول ما يأكد، المادة هتظهر هنا.</p>') +
      '</div>').join('');
  })();
  const { data, error } = await sb.rpc('my_subjects', { p_device_id: DEVICE_ID });
  if (error) {
    box.innerHTML = '<div class="card notice error">' + esc(errMsg(error)) + '</div>';
    return;
  }
  const rows = data || [];
  if (!rows.length) {
    box.innerHTML =
      '<div class="card center"><p>لسه مفعّلتش أي مادة.</p>' +
      '<a class="btn" href="redeem.html">فعّل كود</a> <a class="btn btn-ghost" href="pay.html">اشترك بتحويل</a></div>';
    return;
  }
  box.innerHTML = rows.map((r) => {
    const head =
      '<h3>' + esc(r.subject_name) + (r.grade ? ' - ' + esc(r.grade) : '') + '</h3>' +
      '<p class="muted">' + esc(r.teacher_name) + ' • ' + esc(r.lecture_count) + ' محاضرة</p>';
    if (!r.device_ok) {
      return '<div class="card notice warn">' + head +
        '<p class="small"><strong>المادة دي مفعّلة على جهاز تاني.</strong> افتحها من نفس الموبايل والمتصفح اللي فعّلت منه الكود. لو غيّرت موبايلك كلّم المدرس يصفّرلك الجهاز.</p></div>';
    }
    return '<div class="card">' + head +
      '<div class="btn-row"><a class="btn" href="player.html?subject=' + encodeURIComponent(r.subject_id) + '">دخول المحاضرات</a>' +
      '<a class="btn btn-ghost" href="exams.html?subject=' + encodeURIComponent(r.subject_id) + '">الامتحانات</a>' +
      '<a class="btn btn-ghost" href="chat.html?subject=' + encodeURIComponent(r.subject_id) + '">شات مع المدرس</a></div></div>';
  }).join('');
})();
