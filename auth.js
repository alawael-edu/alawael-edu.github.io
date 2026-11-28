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

  /* ---------- خطوة كود التأكيد اللي بيوصل على الإيميل ---------- */
  const RESEND_WAIT = 60;
  function showVerify(box, email, opts) {
    opts = opts || {};
    box.innerHTML =
      '<div class="notice ok"><p><b>اكتب الكود اللي وصلك على الإيميل</b></p>' +
      '<p class="small">بعتنا كود تأكيد على <span class="ltr">' + esc(email) + '</span></p></div>' +
      '<label for="vf-code">كود التأكيد</label>' +
      '<input type="text" id="vf-code" class="ltr" style="width:100%;text-align:center;letter-spacing:6px;font-size:1.3rem" ' +
        'inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="------">' +
      '<p></p>' +
      '<button type="button" class="btn btn-block" id="vf-go">تأكيد</button>' +
      '<p></p>' +
      '<button type="button" class="btn btn-ghost btn-block" id="vf-resend">ابعت الكود تاني</button>' +
      '<p class="center small muted" style="margin-top:12px">لو الكود موصلش، بص في فولدر الرسائل غير المرغوب فيها (Spam).</p>' +
      '<p class="center small"><a href="' + (isSignup ? 'signup.html' : 'login.html') + '">كتبت الإيميل غلط؟ ارجع</a></p>';

    const codeEl = $('#vf-code');
    const goBtn = $('#vf-go');
    const reBtn = $('#vf-resend');
    let timer = null;

    function cooldown() {
      let left = RESEND_WAIT;
      reBtn.disabled = true;
      reBtn.textContent = 'ابعت الكود تاني (' + left + ')';
      if (timer) clearInterval(timer);
      timer = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          clearInterval(timer); timer = null;
          reBtn.disabled = false;
          reBtn.textContent = 'ابعت الكود تاني';
        } else {
          reBtn.textContent = 'ابعت الكود تاني (' + left + ')';
        }
      }, 1000);
    }

    async function resend(silent) {
      reBtn.disabled = true;
      const { error } = await sb.auth.resend({ type: 'signup', email: email });
      if (error) {
        toast(errMsg(error), 'error');
      } else if (!silent) {
        toast('بعتنالك كود جديد على الإيميل.', 'ok');
      }
      cooldown();
    }

    async function verify() {
      const token = toLatinDigits(codeEl.value).replace(/\D/g, '');
      if (!/^\d{6,8}$/.test(token)) { toast('اكتب الكود اللي وصلك (أرقام بس).', 'error'); return; }
      goBtn.disabled = true;
      const { data, error } = await sb.auth.verifyOtp({ email: email, token: token, type: 'signup' });
      goBtn.disabled = false;
      if (error) { toast(errMsg(error), 'error'); return; }
      if (!data || !data.session) { toast('الحساب اتأكد. سجل دخول دلوقتي.', 'ok'); window.location.href = 'login.html'; return; }
      toast('تم تأكيد الحساب', 'ok');
      if (isSignup) window.location.href = next || 'redeem.html';
      else await goHome();
    }

    goBtn.addEventListener('click', verify);
    codeEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') verify(); });
    reBtn.addEventListener('click', () => resend(false));
    codeEl.focus();

    if (opts.resendNow) resend(true); else cooldown();
  }

  /* ---------- تسجيل دخول ---------- */
  if (!isSignup) {
    const btn = $('#login-btn');
    const doLogin = async () => {
      const login = normLogin($('#login-id').value);
      const pass = $('#login-pass').value;
      if (!login) { toast('اكتب إيميل صحيح.', 'error'); return; }
      if (!pass) { toast('اكتب كلمة السر.', 'error'); return; }
      btn.disabled = true;
      const { error } = await sb.auth.signInWithPassword({ email: login.email, password: pass });
      btn.disabled = false;
      if (error) {
        const raw = String(error.message || '') + ' ' + String(error.code || '');
        if (login.kind === 'email' && /email not confirmed|email_not_confirmed/i.test(raw)) {
          // الحساب موجود بس الإيميل لسه متأكدش: نبعتله كود ونفتح خطوة التأكيد
          showVerify($('#login-form'), login.email, { resendNow: true });
          return;
        }
        toast(errMsg(error), 'error');
        return;
      }
      await goHome();
    };
    btn.addEventListener('click', doLogin);
    $('#login-pass').addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
    return;
  }

  /* ---------- حساب جديد ---------- */
  const sbtn = $('#signup-btn');
  sbtn.addEventListener('click', async () => {
    const name = $('#su-name').value.trim();
    const email = $('#su-email').value.trim().toLowerCase();
    const phone = normPhone($('#su-phone').value);
    const pass = $('#su-pass').value;
    const pass2 = $('#su-pass2').value;
    if (name.length < 3) { toast('اكتب اسمك بالكامل.', 'error'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast('اكتب إيميل صحيح.', 'error'); return; }
    if (!isPhone(phone)) { toast('اكتب رقم موبايل صحيح.', 'error'); return; }
    if (pass.length < 6) { toast('كلمة السر لازم تكون 6 حروف أو أكتر.', 'error'); return; }
    if (pass !== pass2) { toast('كلمتين السر مش زي بعض.', 'error'); return; }

    sbtn.disabled = true;
    const { data, error } = await sb.auth.signUp({
      email: email,
      password: pass,
      options: { data: { full_name: name, phone: phone } }
    });
    sbtn.disabled = false;
    if (error) { toast(errMsg(error), 'error'); return; }

    if (data && data.session) {
      // "Confirm email" مقفول في Supabase: الحساب اتفتح على طول
      toast('تم إنشاء الحساب', 'ok');
      window.location.href = next || 'redeem.html';
      return;
    }
    // لو الإيميل متسجل ومتأكد قبل كده، Supabase بيرجع مستخدم من غير identities ومن غير خطأ
    if (data && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      toast(errMsg({ message: 'User already registered' }), 'error');
      return;
    }
    showVerify($('#signup-form'), email, { resendNow: false });
  });
})();
