'use strict';
/* مواد الطالب */

(async function () {
  const ctx = await initPage({ active: 'subjects', roles: ['student', 'teacher', 'admin'] });
  if (!ctx) return;

  const box = $('#subjects');
  const { data, error } = await sb.rpc('my_subjects', { p_device_id: DEVICE_ID });
  if (error) {
    box.innerHTML = '<div class="card notice error">' + esc(errMsg(error)) + '</div>';
    return;
  }
  const rows = data || [];
  if (!rows.length) {
    box.innerHTML =
      '<div class="card center"><p>لسه مفعّلتش أي مادة.</p>' +
      '<a class="btn" href="redeem.html">فعّل كود</a></div>';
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
      '<a class="btn" href="player.html?subject=' + encodeURIComponent(r.subject_id) + '">دخول المحاضرات</a></div>';
  }).join('');
})();
