'use strict';
/* تسجيل الدخول وإنشاء الحساب (نفس الملف للصفحتين) */

(async function () {
  const isSignup = !!$('#signup-form');
  const ctx = await initPage({ active: isSignup ? 'signup' : 'login' });
  if (!ctx) return;

  const next = safeNext(new URLSearchParams(window.location.search).get('next'));

  async function goHome() {
    const fresh = await getCtx(true);
    const role = fresh.profile ? fresh.profile.role : 'student';
    window.location.href = next || homeFor(role);
  }

  if (ctx.user) { await goHome(); return; }

  /* ---------- تسجيل دخول ---------- */
  if (!isSignup) {
    const btn = $('#login-btn');
    const doLogin = async () => {
      const login = normLogin($('#login-id').value);
      const pass = $('#login-pass').value;
      if (!login) { toast('اكتب رقم موبايل صحيح أو إيميل.', 'error'); return; }
      if (!pass) { toast('اكتب كلمة السر.', 'error'); return; }
      btn.disabled = true;
      const { error } = await sb.auth.signInWithPassword({ email: login.email, password: pass });
      btn.disabled = false;
      if (error) { toast(errMsg(error), 'error'); return; }
      await goHome();
    };
    btn.addEventListener('click', doLogin);
    $('#login-pass').addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
    return;
  }

  /* ---------- حساب جديد ---------- */
  let kind = 'phone';
  $$('#su-kind button').forEach((b) => b.addEventListener('click', () => {
    kind = b.dataset.kind;
    $$('#su-kind button').forEach((x) => x.classList.toggle('active', x === b));
    $('#su-email-box').hidden = kind !== 'email';
  }));

  const sbtn = $('#signup-btn');
  sbtn.addEventListener('click', async () => {
    const name = $('#su-name').value.trim();
    const phone = normPhone($('#su-phone').value);
    const pass = $('#su-pass').value;
    const pass2 = $('#su-pass2').value;
    if (name.length < 3) { toast('اكتب اسمك بالكامل.', 'error'); return; }
    if (!isPhone(phone)) { toast('اكتب رقم موبايل صحيح.', 'error'); return; }
    if (pass.length < 6) { toast('كلمة السر لازم تكون 6 حروف أو أكتر.', 'error'); return; }
    if (pass !== pass2) { toast('كلمتين السر مش زي بعض.', 'error'); return; }

    let email;
    if (kind === 'email') {
      email = $('#su-email').value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast('اكتب إيميل صحيح.', 'error'); return; }
    } else {
      email = normLogin(phone).email;
    }

    sbtn.disabled = true;
    const { data, error } = await sb.auth.signUp({
      email: email,
      password: pass,
      options: { data: { full_name: name, phone: phone } }
    });
    sbtn.disabled = false;
    if (error) { toast(errMsg(error), 'error'); return; }
    if (!data || !data.session) {
      // بيحصل لو "Confirm email" شغال في Supabase
      $('#signup-form').innerHTML =
        '<div class="card notice warn"><p>الحساب اتعمل بس محتاج تفعيل من الإيميل.</p>' +
        '<p class="small">(للإدارة: اقفل خيار Confirm email من إعدادات Supabase عشان التسجيل برقم الموبايل يشتغل.)</p></div>';
      return;
    }
    toast('تم إنشاء الحساب', 'ok');
    window.location.href = next || 'redeem.html';
  });
})();
