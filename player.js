'use strict';
/*
 * مشغل المحاضرات
 *  - الفيديو يوتيوب من غير أزرار يوتيوب، وفوقه طبقة شفافة تمنع الضغط على أي لينك أو كليك يمين
 *  - علامة مائية متحركة باسم الطالب ورقمه
 *  - أزرار تحكم خاصة بالمنصة
 */

(async function () {
  const ctx = await initPage({ active: 'subjects' });
  if (!ctx) return;

  const params = new URLSearchParams(window.location.search);
  let subjectId = params.get('subject');
  let lectureId = params.get('lecture');
  const msg = $('#player-msg');
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  function fail(html) {
    msg.innerHTML = '<div class="card notice warn">' + html + '</div>';
  }

  if ((subjectId && !UUID.test(subjectId)) || (lectureId && !UUID.test(lectureId)) || (!subjectId && !lectureId)) {
    fail('<p>اللينك مش صحيح.</p><a class="btn" href="index.html">الرئيسية</a>');
    return;
  }

  /* ---------- تحميل البيانات (قواعد الحماية في السيرفر هي اللي بتحدد المسموح) ---------- */
  const COLS = 'id,title,description,youtube_id,is_intro,position,subject_id';
  let current = null;
  if (lectureId) {
    const r = await sb.from('lectures').select(COLS).eq('id', lectureId).maybeSingle();
    if (r.error) { fail(esc(errMsg(r.error))); return; }
    current = r.data;
    if (current && !subjectId) subjectId = current.subject_id;
  }

  let lectures = [];
  if (subjectId) {
    const r = await sb.from('lectures').select(COLS).eq('subject_id', subjectId).order('position').order('created_at');
    if (r.error) { fail(esc(errMsg(r.error))); return; }
    lectures = (r.data || []).filter((l) => isYtId(l.youtube_id));
  }
  if (!current) current = lectures.find((l) => l.id === lectureId) || lectures[0] || null;

  if (!current || !isYtId(current.youtube_id)) {
    if (!ctx.user) {
      fail('<p>المحاضرات دي للمشتركين. سجل دخول وفعّل كود المادة.</p>' +
        '<a class="btn" href="login.html?next=' + encodeURIComponent('player.html' + window.location.search) + '">تسجيل دخول</a>');
    } else {
      fail('<p><strong>مش مسموحلك تفتح المحاضرات دي من هنا.</strong></p>' +
        '<p class="small">يا إما لسه مفعّلتش كود المادة، يا إما الكود مفعّل على موبايل أو متصفح تاني. افتح من نفس الجهاز اللي فعّلت منه.</p>' +
        '<a class="btn" href="redeem.html">فعّل كود</a> <a class="btn btn-ghost" href="my-subjects.html">موادي</a>');
    }
    return;
  }

  /* ---------- المحاضرات المدفوعة بتشتغل جوه التطبيق بس (التطبيق بيمنع تصوير الشاشة) ---------- */
  {
    const role = ctx.profile ? ctx.profile.role : '';
    const inApp = /AlawaelApp/.test(navigator.userAgent);
    // الآيفون مفيش له تطبيق لسه: بيفتح من المتصفح بالعلامة المائية
    const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (!current.is_intro && !inApp && !isIOS && role !== 'admin' && role !== 'teacher') {
      fail('<p><strong>المحاضرات بتتفتح من تطبيق المنصة بس.</strong></p>' +
        '<p class="small">حمّل التطبيق على موبايل أندرويد، سجل دخول بنفس حسابك، وافتح المحاضرة من جواه.</p>' +
        '<a class="btn" href="alawael.apk">📥 حمّل التطبيق (أندرويد)</a> <a class="btn btn-ghost" href="my-subjects.html">موادي</a>');
      return;
    }
  }

  let subjectLine = '';
  {
    const r = await sb.from('subjects').select('name,grade,teacher:teachers!subjects_teacher_id_fkey(display_name)').eq('id', current.subject_id).maybeSingle();
    if (r.data) {
      subjectLine = r.data.name + (r.data.grade ? ' - ' + r.data.grade : '') +
        (r.data.teacher ? ' • ' + r.data.teacher.display_name : '');
    }
  }

  $('#player-area').hidden = false;

  /* ---------- عناصر الصفحة ---------- */
  const wrap = $('#player-wrap');
  const shield = $('#shield');
  const bigPlay = $('#big-play');
  const wm = $('#watermark');
  const cPlay = $('#c-play');
  const cSeek = $('#c-seek');
  const cTime = $('#c-time');
  const cSpeed = $('#c-speed');
  const cFull = $('#c-full');
  const soundBtn = $('#sound-btn');

  function showMeta() {
    $('#lec-title').textContent = current.title;
    $('#lec-sub').textContent = subjectLine;
    $('#lec-desc').textContent = current.description || '';
    document.title = current.title + ' | ' + PLATFORM_NAME;
    $('#playlist').innerHTML = lectures.length
      ? lectures.map((l, i) =>
          '<a href="#" data-id="' + esc(l.id) + '"' + (l.id === current.id ? ' class="active"' : '') + '>' +
          '<span class="num">' + (i + 1) + '</span><span>' + esc(l.title) +
          (l.is_intro ? ' <span class="badge new">تعريفية</span>' : '') + '</span></a>').join('')
      : '<p class="muted small">دي محاضرة تعريفية. فعّل كود المادة عشان تشوف باقي المحاضرات.</p>';
  }
  showMeta();

  /* لينكات الامتحانات والشات: للطالب اللي فاتح محاضرات المادة (مش التعريفية بس) */
  if (ctx.user && current.subject_id && lectures.some((l) => !l.is_intro)) {
    $('#link-exams').href = 'exams.html?subject=' + encodeURIComponent(current.subject_id);
    $('#link-chat').href = 'chat.html?subject=' + encodeURIComponent(current.subject_id);
    $('#subject-links').hidden = false;
  }

  /* ---------- العلامة المائية ---------- */
  const wmText = ctx.profile
    ? (ctx.profile.full_name || '') + ' • ' + (ctx.profile.phone || ctx.profile.email || '')
    : PLATFORM_NAME;
  function placeWatermark() {
    // لو حد شال العلامة من الصفحة بنرجعها
    if (!wm.isConnected) wrap.appendChild(wm);
    wm.hidden = false;
    wm.style.display = '';
    wm.style.opacity = '';
    wm.style.visibility = '';
    if (wm.textContent !== wmText) wm.textContent = wmText;
    const maxX = Math.max(0, wrap.clientWidth - wm.offsetWidth - 8);
    const maxY = Math.max(0, wrap.clientHeight - wm.offsetHeight - 56);
    wm.style.left = Math.round(8 + Math.random() * maxX) + 'px';
    wm.style.top = Math.round(8 + Math.random() * maxY) + 'px';
  }
  placeWatermark();
  setInterval(placeWatermark, 4000);

  /* ---------- منع الكليك يمين والسحب واختصارات الحفظ ---------- */
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('dragstart', (e) => e.preventDefault());
  document.addEventListener('keydown', (e) => {
    const k = (e.key || '').toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (k === 's' || k === 'u' || k === 'p')) e.preventDefault();
  });

  /* ---------- مشغل يوتيوب ---------- */
  let player = null;
  let ready = false;
  let started = false;
  let seeking = false;

  function fmt(t) {
    t = Math.max(0, Math.floor(t || 0));
    const h = Math.floor(t / 3600);
    const m = Math.floor((t % 3600) / 60);
    const s = t % 60;
    const mm = h ? String(m).padStart(2, '0') : String(m);
    return (h ? h + ':' : '') + mm + ':' + String(s).padStart(2, '0');
  }
  function isPlaying() {
    return ready && player.getPlayerState && player.getPlayerState() === 1;
  }
  function refreshUi() {
    if (!ready) return;
    const playing = isPlaying();
    cPlay.textContent = playing ? '⏸' : '▶';
    bigPlay.hidden = playing;
    if (started) shield.classList.remove('cover');
    const dur = player.getDuration ? player.getDuration() : 0;
    const cur = player.getCurrentTime ? player.getCurrentTime() : 0;
    cTime.textContent = fmt(cur) + ' / ' + fmt(dur);
    if (!seeking && dur > 0) cSeek.value = String(Math.round((cur / dur) * 1000));
  }

  function play() {
    if (!ready) return;
    player.playVideo();
    // بعض الموبايلات بترفض التشغيل بالصوت من غير لمسة مباشرة: نشغل صامت ونعرض زر الصوت
    setTimeout(() => {
      if (!isPlaying() && !started) {
        player.mute();
        player.playVideo();
        soundBtn.hidden = false;
      }
    }, 1500);
  }
  function toggle() {
    if (!ready) return;
    if (isPlaying()) player.pauseVideo(); else play();
  }

  shield.addEventListener('click', toggle);
  cPlay.addEventListener('click', toggle);
  soundBtn.addEventListener('click', () => {
    if (ready) { player.unMute(); player.setVolume(100); }
    soundBtn.hidden = true;
  });
  cSeek.addEventListener('input', () => { seeking = true; });
  cSeek.addEventListener('change', () => {
    if (ready) {
      const dur = player.getDuration() || 0;
      player.seekTo((Number(cSeek.value) / 1000) * dur, true);
    }
    seeking = false;
  });
  cSpeed.addEventListener('change', () => {
    if (ready) player.setPlaybackRate(Number(cSpeed.value));
  });

  const reqFs = wrap.requestFullscreen || wrap.webkitRequestFullscreen;
  if (!reqFs) {
    cFull.hidden = true;
  } else {
    cFull.addEventListener('click', () => {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      if (fsEl) {
        (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else {
        reqFs.call(wrap);
      }
    });
  }

  // وقف الفيديو لو الطالب ساب الصفحة
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && isPlaying()) player.pauseVideo();
  });

  $('#playlist').addEventListener('click', (e) => {
    const a = e.target.closest('a[data-id]');
    if (!a) return;
    e.preventDefault();
    const l = lectures.find((x) => x.id === a.dataset.id);
    if (!l || l.id === current.id) return;
    current = l;
    showMeta();
    const u = new URL(window.location.href);
    u.searchParams.set('subject', current.subject_id);
    u.searchParams.set('lecture', current.id);
    window.history.replaceState(null, '', u.toString());
    if (ready) {
      started = false;
      shield.classList.add('cover');
      cSeek.value = '0';
      player.loadVideoById(current.youtube_id);
      player.setPlaybackRate(Number(cSpeed.value));
    }
    wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  window.onYouTubeIframeAPIReady = function () {
    player = new window.YT.Player('yt', {
      videoId: current.youtube_id,
      host: 'https://www.youtube-nocookie.com',
      playerVars: {
        controls: 0, rel: 0, modestbranding: 1, playsinline: 1,
        disablekb: 1, fs: 0, iv_load_policy: 3, origin: window.location.origin
      },
      events: {
        onReady: function () { ready = true; refreshUi(); },
        onStateChange: function (ev) {
          if (ev.data === 1) started = true;
          refreshUi();
        },
        onError: function () {
          fail('<p>الفيديو مش بيفتح. بلّغ المدرس. (للمدرس: اتأكد إن الفيديو "غير مدرج" والتضمين مسموح.)</p>');
        }
      }
    });
    setInterval(refreshUi, 500);
  };
  const tag = document.createElement('script');
  tag.src = 'https://www.youtube.com/iframe_api';
  tag.onerror = function () { fail('<p>مش قادرين نحمّل مشغل الفيديو. اتأكد من الإنترنت وحدّث الصفحة.</p>'); };
  document.head.appendChild(tag);
})();
