'use strict';
/* تفعيل كود: الكود بيتربط بالطالب وبالجهاز ده */

(async function () {
  const ctx = await initPage({ active: 'redeem', roles: ['student', 'teacher', 'admin'] });
  if (!ctx) return;

  const input = $('#code');
  const btn = $('#redeem-btn');
  const out = $('#redeem-result');

  input.addEventListener('input', () => {
    const raw = toLatinDigits(input.value).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    input.value = raw.length > 5 ? raw.slice(0, 5) + '-' + raw.slice(5) : raw;
  });

  async function redeem() {
    const code = input.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (code.length !== 10) { toast('الكود 10 حروف وأرقام.', 'error'); return; }
    btn.disabled = true;
    const { data, error } = await sb.rpc('redeem_code', { p_code: code, p_device_id: DEVICE_ID });
    btn.disabled = false;
    if (error) {
      out.innerHTML = '<div class="card notice error" style="margin-top:16px">' + esc(errMsg(error)) + '</div>';
      return;
    }
    input.value = '';
    out.innerHTML =
      '<div class="card notice ok" style="margin-top:16px"><strong>تم التفعيل</strong>' +
      '<p>' + esc(data.subject_name || '') + ' - ' + esc(data.teacher_name || '') + '</p>' +
      '<a class="btn" href="player.html?subject=' + encodeURIComponent(data.subject_id) + '">ابدأ المحاضرات</a></div>';
  }

  btn.addEventListener('click', redeem);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') redeem(); });
})();
