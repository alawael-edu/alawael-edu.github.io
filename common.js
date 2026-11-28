'use strict';
/* أدوات مشتركة لكل الصفحات */

const CFG = window.EDU_CONFIG || {};
const CONFIG_OK = !!(
  CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY &&
  !/YOUR_/.test(String(CFG.SUPABASE_URL) + String(CFG.SUPABASE_ANON_KEY))
);
const PLATFORM_NAME = CFG.PLATFORM_NAME || 'المنصة التعليمية';

/* ---------- رقم الجهاز (بيتخزن في المتصفح) ---------- */
function makeId() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return window.crypto.randomUUID();
  }
  const a = new Uint8Array(16);
  if (window.crypto && window.crypto.getRandomValues) {
    window.crypto.getRandomValues(a);
  } else {
    for (let i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

function getDeviceId() {
  const KEY = 'edu_device_id';
  try {
    let id = window.localStorage.getItem(KEY);
    if (!id || id.length < 16) {
      id = makeId();
      window.localStorage.setItem(KEY, id);
    }
    return id;
  } catch (e) {
    return makeId(); // المتصفح مانع التخزين: الجهاز مش هيتعرف المرة الجاية
  }
}
const DEVICE_ID = getDeviceId();

/* ---------- الاتصال بـ Supabase ---------- */
const sb = (CONFIG_OK && window.supabase && window.supabase.createClient)
  ? window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
      global: { headers: { 'x-device-id': DEVICE_ID } }
    })
  : null;

/* ---------- أدوات صغيرة ---------- */
const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

function esc(v) {
  return String(v === null || v === undefined ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function toLatinDigits(s) {
  return String(s || '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
}

/* توحيد شكل رقم الموبايل: أرقام بس، و +20 تتحول لـ 0 */
function normPhone(s) {
  let d = toLatinDigits(s).replace(/\D/g, '');
  if (d.length === 14 && d.startsWith('0020')) d = '0' + d.slice(4);
  else if (d.length === 12 && d.startsWith('20')) d = '0' + d.slice(2);
  return d;
}
function isPhone(d) { return /^\d{8,15}$/.test(d); }

/* خانة الدخول: إيميل حقيقي أو رقم موبايل -> إيميل داخلي */
function normLogin(input) {
  const v = String(input || '').trim();
  if (v.includes('@')) return { kind: 'email', value: v.toLowerCase(), email: v.toLowerCase() };
  const p = normPhone(v);
  if (!isPhone(p)) return null;
  return { kind: 'phone', value: p, email: p + '@' + (CFG.PHONE_EMAIL_DOMAIN || 'phone.edu-platform.example') };
}

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

function fmtCode(c) {
  const s = String(c || '');
  return s.length === 10 ? s.slice(0, 5) + '-' + s.slice(5) : s;
}

/* استخراج رقم فيديو يوتيوب من لينك أو رقم مباشر */
function ytId(input) {
  const v = String(input || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(v)) return v;
  const m = v.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}
function isYtId(v) { return /^[A-Za-z0-9_-]{11}$/.test(String(v || '')); }

const STATUS_LABEL = { new: 'جديد', used: 'مستخدم', disabled: 'موقوف' };

/* ---------- رسائل الأخطاء بالعربي ---------- */
const ERR_MAP = [
  /* الامتحانات */
  ['EXAM_NOT_FOUND', 'الامتحان ده مش موجود أو لسه متنشرش.'],
  ['EXAM_NOT_STARTED', 'لازم تبدأ الامتحان الأول.'],
  ['EXAM_ALREADY_SUBMITTED', 'انت سلّمت الامتحان ده قبل كده. كل امتحان بيتحل مرة واحدة.'],
  ['EXAM_HAS_ATTEMPTS', 'في طلاب دخلوا الامتحان ده، فمينفعش يتعدل أو يتمسح. تقدر تخفيه بس.'],
  ['EXAM_BAD_TITLE', 'اكتب عنوان الامتحان.'],
  ['EXAM_BAD_DURATION', 'مدة الامتحان لازم تكون من دقيقة لـ 600 دقيقة.'],
  ['EXAM_NO_QUESTIONS', 'ضيف سؤال واحد على الأقل (والحد الأقصى 100 سؤال).'],
  ['EXAM_BAD_QUESTION', 'في سؤال ناقص: كل سؤال لازم يكون له نص، واختيارين على الأقل، وإجابة صح متحددة.'],
  ['NO_ACCESS', 'انت مش مشترك في المادة دي، أو فاتح من جهاز غير اللي فعّلت منه.'],
  /* الشات */
  ['CHAT_BLOCKED', 'المدرس قفل الشات معاك في المادة دي.'],
  ['CHAT_RATE_LIMIT', 'بعت رسايل كتير بسرعة. استنى دقيقة وجرب تاني.'],
  ['CHAT_BAD_BODY', 'الرسالة فاضية أو أطول من 1000 حرف.'],
  ['CHAT_NOT_ENROLLED', 'الطالب ده مش مشترك في المادة دي.'],
  /* الدفع */
  ['NO_CODES_LEFT', 'مفيش أكواد متاحة للمادة دي. اطلب أكواد جديدة من إدارة المنصة.'],
  ['PAY_ALREADY_ENROLLED', 'الطالب ده بقى مشترك في المادة فعلا. ارفض الطلب ده.'],
  ['PAY_PENDING_EXISTS', 'ليك طلب دفع لسه قيد المراجعة للمادة دي. استنى رد المدرس.'],
  ['PAY_NOT_PENDING', 'الطلب ده اتراجع قبل كده.'],
  ['PAY_DISABLED', 'الدفع الأونلاين مش متاح للمادة دي دلوقتي. اشتري كود من المدرس.'],
  ['PAY_BAD_METHOD', 'اختار طريقة الدفع (فودافون كاش أو إنستاباي).'],
  ['PAY_BAD_FROM', 'اكتب الرقم أو الحساب اللي حوّلت منه.'],
  ['PAY_BAD_AMOUNT', 'اكتب المبلغ صح.'],
  ['PAY_BAD_REFERENCE', 'ملاحظة التحويل طويلة. اختصرها.'],
  ['PAY_TOO_MANY', 'بعت طلبات دفع كتير النهارده. جرب تاني بكرة أو كلّم المدرس.'],
  ['PAY_NO_PRICE', 'اكتب سعر المادة قبل ما تفعّل الدفع.'],
  ['PAY_NO_DEST', 'اكتب رقم فودافون كاش أو عنوان إنستاباي قبل ما تفعّل الدفع.'],
  ['PAY_BAD_SETTINGS', 'بيانات الدفع طويلة زيادة. اختصرها.'],
  ['CODE_NOT_FOUND', 'الكود ده مش موجود. راجع الحروف والأرقام.'],
  ['CODE_USED', 'الكود ده اتستخدم قبل كده.'],
  ['CODE_DISABLED', 'الكود ده موقوف. كلّم المدرس.'],
  ['ALREADY_ENROLLED', 'انت مشترك في المادة دي قبل كده، مش محتاج كود تاني ليها.'],
  ['NOT_LOGGED_IN', 'لازم تسجل دخول الأول.'],
  ['BAD_DEVICE', 'مش قادرين نتعرف على الجهاز. افتح الموقع من المتصفح العادي (مش التصفح الخفي).'],
  ['NOT_ADMIN', 'الصلاحية دي للإدارة بس.'],
  ['NOT_ALLOWED', 'مش مسموحلك بالعملية دي.'],
  ['ACCOUNT_NOT_FOUND', 'مفيش حساب بالرقم أو الإيميل ده. خلي المدرس يعمل حساب الأول من صفحة "حساب جديد".'],
  ['ALREADY_TEACHER', 'الحساب ده مربوط بمدرس تاني.'],
  ['SUBJECT_NOT_FOUND', 'المادة مش موجودة.'],
  ['BAD_COUNT', 'العدد لازم يكون من 1 لـ 1000.'],
  ['BAD_NAME', 'اكتب الاسم.'],
  ['NOT_FOUND', 'العنصر مش موجود.'],
  ['Invalid login credentials', 'الإيميل أو كلمة السر غلط.'],
  ['User already registered', 'الإيميل ده متسجل بيه حساب قبل كده. جرب تسجل دخول.'],
  ['user_already_exists', 'الإيميل ده متسجل بيه حساب قبل كده. جرب تسجل دخول.'],
  ['email_exists', 'الإيميل ده متسجل بيه حساب قبل كده. جرب تسجل دخول.'],
  ['otp_expired', 'الكود غلط أو مدته خلصت. دوس «ابعت الكود تاني» واكتب الكود الجديد.'],
  ['Token has expired or is invalid', 'الكود غلط أو مدته خلصت. دوس «ابعت الكود تاني» واكتب الكود الجديد.'],
  ['over_email_send_rate_limit', 'اتبعت رسايل كتير في وقت قصير. استنى شوية وجرب تاني.'],
  ['rate limit', 'اتبعت رسايل كتير في وقت قصير. استنى شوية وجرب تاني.'],
  ['For security purposes', 'استنى دقيقة وبعدين اطلب الكود تاني.'],
  ['email_address_invalid', 'الإيميل ده مش مقبول. اكتب إيميل حقيقي شغال.'],
  ['Unable to validate email address', 'الإيميل مكتوب غلط. راجعه وجرب تاني.'],
  ['Error sending confirmation', 'معرفناش نبعت الكود على الإيميل دلوقتي. جرب تاني بعد شوية.'],
  ['Password should be at least', 'كلمة السر قصيرة. خليها 6 حروف أو أكتر.'],
  ['Database error saving new user', 'رقم الموبايل ده مستخدم في حساب تاني.'],
  ['Email not confirmed', 'الإيميل لسه متأكدش. سجل دخول بالإيميل وهنبعتلك كود التأكيد.'],
  ['email_not_confirmed', 'الإيميل لسه متأكدش. سجل دخول بالإيميل وهنبعتلك كود التأكيد.'],
  ['invalid', 'البيانات المكتوبة مش مقبولة. راجعها وجرب تاني.'],
  ['Failed to fetch', 'مفيش اتصال بالإنترنت أو السيرفر مش بيرد. جرب تاني.']
];
function errMsg(err) {
  const raw = err && (err.message || err.error_description || err.msg) ? String(err.message || err.error_description || err.msg) : String(err || '');
  const full = (raw + ' ' + (err && err.code ? String(err.code) : '')).toLowerCase();
  for (const pair of ERR_MAP) {
    if (full.indexOf(pair[0].toLowerCase()) !== -1) return pair[1];
  }
  return 'حصلت مشكلة. جرب تاني. (' + raw.slice(0, 120) + ')';
}

/* ---------- إشعار صغير ---------- */
let toastTimer = null;
function toast(msg, type) {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.className = 'show ' + (type || 'info');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, 4000);
}

/* ---------- المستخدم الحالي ---------- */
let ctxCache = null;
async function getCtx(force) {
  if (ctxCache && !force) return ctxCache;
  const ctx = { user: null, profile: null, teacher: null };
  if (sb) {
    const res = await sb.auth.getSession();
    const session = res && res.data ? res.data.session : null;
    if (session) {
      ctx.user = session.user;
      const p = await sb.from('profiles').select('id,full_name,phone,email,role').eq('id', session.user.id).maybeSingle();
      ctx.profile = p.data || null;
      if (ctx.profile && ctx.profile.role !== 'student') {
        const t = await sb.from('teachers').select('id,display_name,is_active').eq('user_id', session.user.id).maybeSingle();
        ctx.teacher = t.data || null;
      }
    }
  }
  ctxCache = ctx;
  return ctx;
}

function homeFor(role) {
  if (role === 'admin') return 'admin.html';
  if (role === 'teacher') return 'teacher.html';
  return 'my-subjects.html';
}

async function logout() {
  if (sb) await sb.auth.signOut();
  window.location.href = 'index.html';
}

/* ---------- أقسام المنصة ---------- */
const STAGES = [
  ['primary', 'التعليم الابتدائي', '📘'],
  ['prep', 'التعليم الإعدادي', '📗'],
  ['secondary', 'التعليم الثانوي', '📙'],
  ['college', 'تعليم الكليات', '🎓']
];
/* التصنيفات جوه كل قسم: مواد (ابتدائي/إعدادي)، شُعب (ثانوي)، كليات. عدّل القوايم دي براحتك. */
const STAGE_CATS = {
  primary: ['اللغة العربية', 'الرياضيات', 'العلوم', 'الدراسات الاجتماعية', 'اللغة الإنجليزية', 'التربية الدينية'],
  prep: ['اللغة العربية', 'الرياضيات', 'العلوم', 'الدراسات الاجتماعية', 'اللغة الإنجليزية', 'اللغة الفرنسية', 'التربية الدينية', 'الحاسب الآلي'],
  secondary: ['أدبي', 'علمي رياضة', 'علمي علوم'],
  college: ['حقوق', 'تجارة', 'آداب', 'تربية']
};
const STAGE_CAT_TITLE = { primary: 'المواد', prep: 'المواد', secondary: 'الشُعب', college: 'الكليات' };
function stageName(k) { const s = STAGES.find((x) => x[0] === k); return s ? s[1] : ''; }

/* ---------- الشريط العلوي ---------- */
function renderHeader(ctx, active) {
  const el = $('#site-header');
  if (!el) return;
  const role = ctx && ctx.profile ? ctx.profile.role : null;
  const isTeacher = role === 'teacher';
  const links = isTeacher ? [] : [['index.html', 'الرئيسية', 'home']];
  if (isTeacher) {
    /* واجهة المدرس: لوحته بس + الرئيسية (المحاضرات التعريفية) */
    links.push(['teacher.html#lectures', '🎬 محاضراتي', 'teacher']);
    links.push(['teacher.html#students', '👥 طلابي', 't-students']);
    links.push(['teacher.html#exams', '📝 الامتحانات', 't-exams']);
    links.push(['teacher.html#chat', '💬 الرسائل', 't-chat']);
    links.push(['teacher.html#payments', '💳 طلبات الدفع', 't-payments']);
    links.push(['teacher.html#codes', '🔑 الأكواد', 't-codes']);
    links.push(['index.html', 'الرئيسية (المحاضرات التعريفية)', 'home']);
  } else if (ctx && ctx.user) {
    links.push(['my-subjects.html', 'موادي', 'subjects']);
    links.push(['redeem.html', 'تفعيل كود', 'redeem']);
    if (role === 'teacher' || role === 'admin') links.push(['teacher.html', 'لوحة المدرس', 'teacher']);
    if (role === 'admin') links.push(['admin.html', 'لوحة الإدارة', 'admin']);
  } else {
    links.push(['login.html', 'تسجيل دخول', 'login']);
    links.push(['signup.html', 'حساب جديد', 'signup']);
  }
  if (!isTeacher) STAGES.forEach((s) => links.push(['index.html?stage=' + s[0], s[1], 'stage-' + s[0]]));
  if (!isTeacher && !/AlawaelApp/.test(navigator.userAgent)) links.push(['alawael.apk', '📥 حمّل التطبيق (أندرويد)', 'app']);
  if (!isTeacher) links.push(['index.html#about', 'من نحن', 'about']);
  const nav = links.map((l) =>
    '<a href="' + l[0] + '"' + (l[2] === active ? ' class="active"' : '') + '>' + esc(l[1]) + '</a>'
  ).join('');
  const who = ctx && ctx.user
    ? '<span class="who">' + esc((ctx.profile && ctx.profile.full_name) || '') + '</span>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="logout-btn">خروج</button>'
    : '';
  /* السوشيال والتواصل في القائمة الجانبية */
  const c = CFG.CONTACT || {};
  const dg = (v) => String(v || '').replace(/[^0-9]/g, '');
  const intl = (v) => { const d = dg(v); return d.charAt(0) === '0' ? '2' + d : d; };
  const safeUrl = (v) => { v = String(v || '').trim(); return /^https:\/\//i.test(v) ? v : ''; };
  const soc = [];
  [['FACEBOOK', 'فيسبوك'], ['YOUTUBE', 'يوتيوب'], ['TIKTOK', 'تيك توك'],
   ['INSTAGRAM', 'إنستجرام'], ['TELEGRAM', 'تيليجرام']].forEach((p) => {
    const u = safeUrl(c[p[0]]);
    if (u) soc.push('<a href="' + esc(u) + '" target="_blank" rel="noopener">' + p[1] + '</a>');
  });
  if (dg(c.WHATSAPP)) soc.push('<a href="https://wa.me/' + intl(c.WHATSAPP) + '" target="_blank" rel="noopener">واتساب</a>');
  if (dg(c.PHONE)) soc.push('<a href="tel:+' + intl(c.PHONE) + '">اتصل: <span class="ltr">' + dg(c.PHONE) + '</span></a>');
  const social = soc.length ? '<div class="side-title">تابعنا وتواصل معانا</div>' + soc.join('') : '';
  const credit = CFG.DESIGNER ? '<div class="side-credit">تصميم المنصة: ' + esc(CFG.DESIGNER) + '</div>' : '';
  el.innerHTML =
    '<div class="bar">' +
      '<button type="button" class="menu-btn" id="menu-btn" aria-label="القائمة">☰</button>' +
      '<a class="brand" href="index.html"><img src="logo.png" alt="" width="36" height="36">' + esc(PLATFORM_NAME) + '</a>' +
    '</div>' +
    '<div id="side-overlay"></div>' +
    '<nav id="main-nav" aria-label="القائمة الجانبية">' +
      '<div class="side-head"><img src="logo.png" alt="" width="40" height="40"><strong>' + esc(PLATFORM_NAME) + '</strong>' +
      '<button type="button" class="menu-btn" id="menu-close" aria-label="إغلاق">✕</button></div>' +
      nav + who + social + credit +
    '</nav>';
  const lb = $('#logout-btn');
  if (lb) lb.addEventListener('click', logout);
  const setOpen = (on) => {
    $('#main-nav').classList.toggle('open', on);
    $('#side-overlay').classList.toggle('open', on);
  };
  $('#menu-btn').addEventListener('click', () => setOpen(true));
  $('#menu-close').addEventListener('click', () => setOpen(false));
  $('#side-overlay').addEventListener('click', () => setOpen(false));
  $$('#main-nav a').forEach((x) => x.addEventListener('click', () => setOpen(false)));
}

/*
 * بداية كل صفحة:
 *   opts.active : اسم اللينك النشط
 *   opts.roles  : لو موجودة، الصفحة للأدوار دي بس (وإلا تحويل لتسجيل الدخول)
 * بترجع ctx أو null لو الصفحة مش هتكمل.
 */
async function initPage(opts) {
  opts = opts || {};
  document.title = (document.title ? document.title + ' | ' : '') + PLATFORM_NAME;
  if (!CONFIG_OK || !sb) {
    renderHeader(null, opts.active);
    const main = $('main');
    if (main) {
      main.innerHTML =
        '<div class="card notice warn"><h2>المنصة لسه مش متوصلة</h2>' +
        '<p>افتح الملف <code>js/config.js</code> وحط بيانات مشروع Supabase، وبعدين ارفع الموقع تاني. الخطوات في ملف README.</p></div>';
    }
    return null;
  }
  let ctx;
  try {
    ctx = await getCtx();
  } catch (e) {
    renderHeader(null, opts.active);
    toast(errMsg(e), 'error');
    return null;
  }
  renderHeader(ctx, opts.active);
  if (opts.roles) {
    if (!ctx.user) {
      const here = (window.location.pathname.split('/').pop() || 'index.html') + window.location.search;
      window.location.href = 'login.html?next=' + encodeURIComponent(here);
      return null;
    }
    const role = ctx.profile ? ctx.profile.role : 'student';
    if (opts.roles.indexOf(role) === -1) {
      window.location.href = homeFor(role);
      return null;
    }
  }
  return ctx;
}

/* لينك الرجوع بعد الدخول: صفحات الموقع نفسه بس */
function safeNext(v) {
  return /^[a-z-]+\.html(\?[A-Za-z0-9=&_-]*)?$/.test(String(v || '')) ? v : null;
}

/* ---------- CSV ---------- */
function csvCell(v) {
  let s = String(v === null || v === undefined ? '' : v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // حماية من معادلات Excel
  return '"' + s.replace(/"/g, '""') + '"';
}
function downloadCsv(filename, header, rows) {
  const lines = [header.map(csvCell).join(',')].concat(rows.map((r) => r.map(csvCell).join(',')));
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function codesToCsv(filename, rows) {
  downloadCsv(
    filename,
    ['الكود', 'المدرس', 'المادة', 'الدفعة', 'الحالة', 'الطالب', 'موبايل الطالب', 'تاريخ الاستخدام'],
    rows.map((c) => [
      fmtCode(c.code),
      c.teacher ? c.teacher.display_name : '',
      c.subject ? c.subject.name : '',
      c.batch_label || '',
      STATUS_LABEL[c.status] || c.status,
      c.student ? c.student.full_name : '',
      c.student ? c.student.phone || '' : '',
      fmtDate(c.used_at)
    ])
  );
}

/* ---------- تبويبات ---------- */
function setupTabs(onShow) {
  const btns = $$('[data-tab]');
  function show(name) {
    btns.forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    $$('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== name; });
    if (onShow) onShow(name);
  }
  btns.forEach((b) => b.addEventListener('click', () => show(b.dataset.tab)));
  const fromHash = () => {
    const h = (window.location.hash || '').slice(1);
    return btns.some((b) => b.dataset.tab === h) ? h : '';
  };
  if (btns.length) show(fromHash() || btns[0].dataset.tab);
  window.addEventListener('hashchange', () => { const h = fromHash(); if (h) show(h); });
  return show;
}

/* ---------- مشترك: الدفع والشات ---------- */
const PAY_METHODS = { vodafone: 'فودافون كاش', instapay: 'إنستاباي' };
const PAY_STATUS = { pending: ['قيد المراجعة', 'warn'], approved: ['مقبول', 'new'], rejected: ['مرفوض', 'disabled'] };
function payBadge(status) {
  const p = PAY_STATUS[status] || [status, 'new'];
  return '<span class="badge ' + p[1] + '">' + esc(p[0]) + '</span>';
}
function fmtMoney(v) {
  const n = Number(v);
  if (v === null || v === undefined || v === '' || !isFinite(n)) return '';
  return (Math.round(n * 100) / 100) + ' ج';
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* رسم رسائل الشات: نص عادي بس (من غير لينكات)، وبيحافظ على مكان التمرير */
function renderChatLog(box, msgs, myRole, canDelete) {
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  const sig = msgs.map((m) => m.id).join(',');
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  box.innerHTML = msgs.length
    ? msgs.map((m) =>
        '<div class="msg ' + (m.sender_role === myRole ? 'mine' : 'theirs') + '">' +
        '<div class="msg-body">' + esc(m.body) + '</div>' +
        '<div class="msg-meta">' + esc(fmtDate(m.created_at)) +
        (canDelete ? ' · <button type="button" class="msg-del" data-msgdel="' + esc(m.id) + '">مسح</button>' : '') +
        '</div></div>').join('')
    : '<p class="muted center small">لسه مفيش رسايل. ابدأ انت.</p>';
  if (atBottom || !box.dataset.once) { box.scrollTop = box.scrollHeight; box.dataset.once = '1'; }
}

/* تكرار كل 8 ثواني طول ما الصفحة ظاهرة، ويقف لما تتخفى */
function startPolling(fn, ms) {
  let timer = null;
  let busy = false;
  async function tick() {
    if (busy || document.hidden) return;
    busy = true;
    try { await fn(); } catch (e) { /* نجرب تاني في الدورة الجاية */ }
    busy = false;
  }
  function start() { if (!timer) timer = setInterval(tick, ms || 8000); }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop(); else { start(); tick(); }
  });
  if (!document.hidden) start();
  return { start: start, stop: stop, now: tick };
}

/* تثبيت المنصة كتطبيق على الموبايل */
(function () {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
  var deferred = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    if (document.getElementById('install-app')) return;
    var b = document.createElement('button');
    b.id = 'install-app'; b.type = 'button'; b.className = 'btn';
    b.textContent = '📲 ثبّت التطبيق';
    b.addEventListener('click', function () {
      if (!deferred) return;
      deferred.prompt();
      deferred.userChoice.then(function () { deferred = null; b.remove(); });
    });
    document.body.appendChild(b);
  });
  window.addEventListener('appinstalled', function () {
    var b = document.getElementById('install-app'); if (b) b.remove();
  });
})();

/* جوه التطبيق نفسه: نخفي زرار تحميل التطبيق */
if (/AlawaelApp/.test(navigator.userAgent)) document.documentElement.classList.add('in-app');
