'use strict';
/* الصفحة الرئيسية: محاضرات تعريفية لكل مدرس + قائمة المدرسين */

function subjLabel(s) {
  return [s.name, s.category && s.category !== s.name ? s.category : '', s.grade].filter(Boolean).join(' - ');
}

(async function () {
  const stageParam = new URLSearchParams(window.location.search).get('stage') || '';
  const stage = stageName(stageParam) ? stageParam : ''; // القسم المختار
  const catParam = new URLSearchParams(window.location.search).get('cat') || '';
  const cat = stage && (STAGE_CATS[stage] || []).indexOf(catParam) !== -1 ? catParam : '';
  const ctx = await initPage({ active: stage ? 'stage-' + stage : 'home' });
  if (!ctx) return;
  $('#hero-title').textContent = PLATFORM_NAME;
  $('#about-name').textContent = PLATFORM_NAME;
  if (CFG.DESIGNER) $('#about-designer').textContent = 'تصميم المنصة: ' + CFG.DESIGNER;
  const isTeacher = !!(ctx.profile && ctx.profile.role === 'teacher');
  if (isTeacher) {
    /* المدرس: من غير أقسام المنصة، بس المحاضرات التعريفية والمدرسين */
    document.body.classList.add('teacher-view');
    const b = $('#hero-signup');
    b.textContent = 'لوحة المدرس';
    b.href = 'teacher.html';
  } else if (ctx.user) {
    const b = $('#hero-signup');
    b.textContent = 'موادي';
    b.href = 'my-subjects.html';
  }

  $('#stages').innerHTML = STAGES.map((s) =>
    '<a class="stage-card' + (s[0] === stage ? ' active' : '') + '" href="index.html?stage=' + s[0] + '">' +
    '<span class="ico">' + s[2] + '</span><strong>' + esc(s[1]) + '</strong></a>').join('');
  if (stage) {
    const n = $('#stage-note');
    n.innerHTML = 'بتشوف دلوقتي قسم: <strong>' + esc(stageName(stage)) + '</strong> · <a href="index.html">عرض كل الأقسام</a>';
    n.hidden = false;
    const base = 'index.html?stage=' + stage;
    $('#cats-title').textContent = STAGE_CAT_TITLE[stage] || '';
    $('#cats').innerHTML =
      '<a class="chip cat' + (cat ? '' : ' active') + '" href="' + base + '">الكل</a>' +
      (STAGE_CATS[stage] || []).map((c) =>
        '<a class="chip cat' + (c === cat ? ' active' : '') + '" href="' + base + '&cat=' + encodeURIComponent(c) + '">' + esc(c) + '</a>').join('');
    $('#cats-wrap').hidden = false;
  }

  const [tRes, sRes, lRes] = await Promise.all([
    sb.from('teachers').select('id,display_name,bio,photo_url').eq('is_active', true).order('created_at'),
    sb.from('subjects').select('id,name,grade,stage,category,teacher_id,price_egp,pay_enabled').eq('is_active', true).order('created_at'),
    sb.from('lectures').select('id,title,youtube_id,subject_id,position').eq('is_intro', true).order('position')
  ]);
  const err = tRes.error || sRes.error || lRes.error;
  if (err) {
    $('#intros').innerHTML = '<p class="muted">' + esc(errMsg(err)) + '</p>';
    $('#teachers').innerHTML = '';
    return;
  }
  const subjects = (sRes.data || []).filter((s) => (!stage || s.stage === stage) && (!cat || s.category === cat));
  const teachers = (tRes.data || []).filter((t) => !stage || subjects.some((s) => s.teacher_id === t.id));
  const intros = lRes.data || [];
  const subjectById = {};
  subjects.forEach((s) => { subjectById[s.id] = s; });

  /* المحاضرات التعريفية مجمعة بالمدرس */
  let introsHtml = '';
  teachers.forEach((t) => {
    const mine = intros.filter((l) => subjectById[l.subject_id] && subjectById[l.subject_id].teacher_id === t.id && isYtId(l.youtube_id));
    if (!mine.length) return;
    introsHtml += '<div class="teacher-block"><h3>' + esc(t.display_name) + '</h3><div class="grid three">' +
      mine.map((l) => {
        const s = subjectById[l.subject_id];
        return '<a class="video-card" href="player.html?lecture=' + encodeURIComponent(l.id) + '">' +
          '<div class="thumb" style="background-image:url(\'https://i.ytimg.com/vi/' + l.youtube_id + '/hqdefault.jpg\')"></div>' +
          '<div class="body"><strong>' + esc(l.title) + '</strong>' +
          '<span class="small muted">' + esc(subjLabel(s)) + '</span></div></a>';
      }).join('') + '</div></div>';
  });
  /* من غير رسايل "لسه مفيش": القسم الفاضي بيختفي، وجوه قسم معين بنكتب "قريبا" */
  const soon = '<div class="card soon-card">✨ قريبًا إن شاء الله في القسم ده. تابعنا!</div>';
  $('#intros').innerHTML = introsHtml;
  $('#intros-title').hidden = !introsHtml;
  $('#intros').hidden = !introsHtml;

  /* المدرسين المشتركين */
  $('#teachers').innerHTML = teachers.length
    ? teachers.map((t) => {
        const subs = subjects.filter((s) => s.teacher_id === t.id);
        return '<div class="card"><div class="row">' +
          '<div class="avatar">' + esc((t.display_name || '?').trim().charAt(0)) + '</div>' +
          '<div><h3 style="margin:0">' + esc(t.display_name) + '</h3></div></div>' +
          (t.bio ? '<p class="small muted" style="margin-top:8px">' + esc(t.bio) + '</p>' : '') +
          '<div class="chips">' + subs.map((s) =>
            s.pay_enabled
              ? '<a class="chip pay" href="pay.html?subject=' + encodeURIComponent(s.id) + '">' + esc(subjLabel(s)) +
                (fmtMoney(s.price_egp) ? ' · ' + esc(fmtMoney(s.price_egp)) : '') + ' · <strong>اشترك</strong></a>'
              : '<span class="chip">' + esc(subjLabel(s)) + '</span>').join('') +
          '</div></div>';
      }).join('')
    : '';
  $('#teachers-title').hidden = !teachers.length;
  $('#teachers').hidden = !teachers.length && !stage;
  if (!teachers.length && stage) { $('#teachers').className = ''; $('#teachers').innerHTML = soon; }
})();


// قسم "للمدرسين": رقم التواصل وحسابات السوشيال من config.js
(function renderJoin() {
  var c = (window.EDU_CONFIG && window.EDU_CONFIG.CONTACT) || {};
  var box = document.getElementById('join');
  var links = document.getElementById('join-links');
  if (!box || !links) return;
  function digits(v) { return String(v || '').replace(/[^0-9]/g, ''); }
  function intl(v) { var d = digits(v); return d.charAt(0) === '0' ? '2' + d : d; } // 010... -> 2010...
  function safeUrl(v) { v = String(v || '').trim(); return /^https:\/\//i.test(v) ? v : ''; }
  var items = [];
  if (digits(c.PHONE)) items.push(['tel:+' + intl(c.PHONE), 'اتصل: ' + digits(c.PHONE)]);
  if (digits(c.WHATSAPP)) items.push(['https://wa.me/' + intl(c.WHATSAPP), 'واتساب']);
  [['FACEBOOK', 'فيسبوك'], ['YOUTUBE', 'يوتيوب'], ['TIKTOK', 'تيك توك'],
   ['INSTAGRAM', 'إنستجرام'], ['TELEGRAM', 'تيليجرام']].forEach(function (p) {
    var u = safeUrl(c[p[0]]);
    if (u) items.push([u, p[1]]);
  });
  if (!items.length) return;
  items.forEach(function (it) {
    var a = document.createElement('a');
    a.className = 'btn btn-ghost';
    a.href = it[0];
    a.textContent = it[1];
    if (it[0].indexOf('http') === 0) { a.target = '_blank'; a.rel = 'noopener'; }
    links.appendChild(a);
  });
  box.hidden = false;
})();

/* الشخصية الكرتونية: بالونة صغيرة فوق على الشمال في الصفحة الرئيسية */
(function () {
  try { if (sessionStorage.getItem('mascot-off') === '1') return; } catch (e) {}
  var msgs = [
    'أهلا بيك! اشترك معانا وابدأ ذاكر صح 📚',
    'أقوى المدرسين في مكان واحد ✨',
    'اعمل حسابك دلوقتي في دقيقة 👇',
    'مدرس؟ ليك قسم عندنا، كلمنا 🎓'
  ];
  var box = document.createElement('div');
  box.id = 'mascot';
  var img = document.createElement('img');
  img.src = 'mascot.png'; img.alt = 'محمد السيد';
  var bub = document.createElement('div');
  bub.className = 'bubble';
  var a = document.createElement('a');
  a.href = 'signup.html'; a.textContent = msgs[0];
  var x = document.createElement('button');
  x.type = 'button'; x.className = 'x'; x.setAttribute('aria-label', 'إغلاق'); x.textContent = '×';
  x.addEventListener('click', function () {
    box.remove();
    try { sessionStorage.setItem('mascot-off', '1'); } catch (e) {}
  });
  bub.appendChild(a); bub.appendChild(x);
  box.appendChild(img); box.appendChild(bub);
  document.body.appendChild(box);
  var i = 0;
  setInterval(function () { i = (i + 1) % msgs.length; a.textContent = msgs[i]; }, 5000);
})();
