import { ingestAlarming } from './heartbeat';

export const ADMIN_HTML = String.raw`<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>إدارة دروس سليمان الرحيلي</title>
<style>
:root{--bg:#f6f1e6;--card:#ebe3cc;--brown:#5b2b00;--gold:#a67c37;--red:#c8321c;--text:#1c0b1a}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 system-ui,-apple-system,"Segoe UI",Tahoma,"Noto Naskh Arabic",sans-serif;overflow-x:hidden}
main{max-width:640px;margin:0 auto;padding:12px 16px 48px}
h1{color:var(--brown);font-size:22px;margin:8px 0}
h2{color:var(--brown);font-size:18px;margin:24px 0 8px;border-bottom:2px solid var(--gold);padding-bottom:4px}
h3{font-size:16px;margin:0 0 8px;color:var(--brown)}
.card{background:var(--card);border-radius:10px;padding:12px;margin:10px 0}
label{display:block;font-size:14px;margin:8px 0 2px}
input,select,textarea{width:100%;padding:8px;border:1px solid var(--gold);border-radius:6px;background:#fff;color:var(--text);font:inherit}
textarea{min-height:70px;direction:ltr;text-align:left}
input[type=checkbox]{width:auto}
.days{display:flex;flex-wrap:wrap;gap:4px 12px}
.days label{display:flex;align-items:center;gap:4px;margin:2px 0}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:0 8px}
button{background:var(--brown);color:#fff;border:0;border-radius:6px;padding:9px 14px;font:inherit;margin-top:10px;cursor:pointer}
button:disabled{opacity:.5;cursor:default}
button.danger{background:var(--red)}
button.ghost{background:transparent;color:var(--brown);border:1px solid var(--brown)}
.msg{margin-top:8px;font-size:14px;min-height:1.2em}
.msg.ok{color:#1d6b2f}.msg.err{color:var(--red)}
.warn{color:var(--red);font-size:14px}
.row{display:flex;justify-content:space-between;align-items:center;gap:8px}
.muted{color:var(--gold);font-size:13px}
[hidden]{display:none!important}
</style>
</head>
<body>
<main>
<div class="row"><h1>إدارة دروس سليمان الرحيلي</h1><button id="logout" class="ghost" hidden>خروج</button></div>

<section id="login" class="card" hidden>
  <label for="tok">رمز الإدارة</label>
  <input id="tok" type="password" autocomplete="current-password">
  <button id="login-btn">دخول</button>
  <div class="msg" id="login-msg"></div>
</section>

<div id="app" hidden>
  <div class="msg" id="load-msg"></div>
  <h2>الدورات</h2>
  <div id="courses"></div>

  <div class="msg" id="ingest-status"></div>
  <div class="msg" id="alerts-status"></div>
  <h2>يحتاج انتباهاً</h2>
  <div id="attention"></div>
  <h2>الاستثناءات</h2>
  <div id="exceptions"></div>
  <form id="exc-form" class="card">
    <h3>إضافة استثناء</h3>
    <label for="exc-course">الدورة</label>
    <select id="exc-course"></select>
    <label for="exc-kind">النوع</label>
    <select id="exc-kind">
      <option value="cancel">إلغاء</option>
      <option value="pause">توقف</option>
      <option value="extra">درس إضافي</option>
      <option value="move">تأجيل</option>
    </select>
    <div class="grid">
      <div><label for="exc-from">من تاريخ</label><input id="exc-from" type="date" required></div>
      <div><label for="exc-to">إلى تاريخ (اختياري)</label><input id="exc-to" type="date"></div>
    </div>
    <label for="exc-time">الوقت (اختياري)</label>
    <input id="exc-time" type="time">
    <label for="exc-note">ملاحظة</label>
    <input id="exc-note" type="text">
    <button type="submit">إضافة</button>
    <div class="msg" id="exc-msg"></div>
  </form>

  <h2>آخر الدروس</h2>
  <div id="lessons"></div>
  <form id="add-form" class="card">
    <h3>إضافة درس يدوياً</h3>
    <label for="add-course">الدورة</label>
    <select id="add-course" required></select>
    <div class="grid">
      <div><label for="add-section">الكتاب (اختياري)</label><input id="add-section" type="text" placeholder="كتاب الشهادات"></div>
      <div><label for="add-number">رقم الدرس في الكتاب</label><input id="add-number" type="number" min="1" required></div>
    </div>
    <label for="add-date">التاريخ الهجري</label>
    <input id="add-date" type="text" dir="ltr" placeholder="1448/6/9" required>
    <label for="add-start">بداية الدرس</label>
    <input id="add-start" type="text" placeholder="قوله: ...">
    <label for="add-file">التسجيل (mp3 أو m4a)</label>
    <input id="add-file" type="file" accept=".mp3,.m4a,audio/mpeg,audio/mp4" required>
    <label for="add-ref">رقم المنشور في القناة (اختياري، مثل tg:1200)</label>
    <input id="add-ref" type="text" dir="ltr" placeholder="tg:1200">
    <label><input id="add-notify" type="checkbox"> إرسال تنبيه للمستمعين</label>
    <button type="submit">رفع وإضافة</button>
    <div class="msg" id="add-msg"></div>
  </form>

  <h2>البث المباشر</h2>
  <div class="card">
    <label for="live-mode">وضع البث</label>
    <select id="live-mode">
      <option value="embed">embed</option>
      <option value="direct">direct</option>
    </select>
    <p class="warn">لا تفعّل البث المباشر من الرابط المباشر إلا بعد موافقة أصحاب القناة على Mixlr</p>
    <button id="live-save">حفظ</button>
    <div class="msg" id="live-msg"></div>
  </div>

  <h2>أدوات</h2>
  <div class="card">
    <h3>إرسال تنبيه تجريبي</h3>
    <label for="push-topic">الموضوع (topic)</label>
    <input id="push-topic" type="text" dir="ltr" placeholder="c-tafsir-saadi-live">
    <button id="push-btn">إرسال تنبيه تجريبي</button>
    <div class="msg" id="push-msg"></div>
  </div>
</div>
</main>
<script>
(function () {
  var KEY = 'sualruhaily-admin-token';
  var DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  var KINDS = { cancel: 'إلغاء', pause: 'توقف', extra: 'درس إضافي', move: 'تأجيل' };
  var courses = [];
  var $ = function (id) { return document.getElementById(id); };

  function getToken() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function setToken(v) { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch (e) {} }

  function el(tag, props, children) {
    var n = document.createElement(tag);
    for (var k in props || {}) {
      if (k === 'text') n.textContent = props[k];
      else if (k in n) n[k] = props[k];
      else n.setAttribute(k, props[k]);
    }
    (children || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function field(label, input) {
    var wrap = el('div');
    wrap.appendChild(el('label', { text: label }));
    wrap.appendChild(input);
    return wrap;
  }
  function say(id, text, ok) {
    var n = $(id);
    n.textContent = text;
    n.className = 'msg ' + (ok ? 'ok' : 'err');
  }

  function showLogin(msg) {
    $('login').hidden = false;
    $('app').hidden = true;
    $('logout').hidden = true;
    $('login-msg').textContent = msg || '';
    $('login-msg').className = 'msg err';
  }

  function api(path, method, body) {
    var opts = { method: method || 'GET', headers: { Authorization: 'Bearer ' + getToken() } };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    return fetch(path, opts).then(function (res) {
      if (res.status === 401) {
        setToken('');
        showLogin('الرمز غير صحيح، أدخله من جديد');
        throw new Error('unauthorized');
      }
      if (!res.ok) {
        return res.json().catch(function () { return {}; }).then(function (j) {
          throw new Error(j.error || ('خطأ ' + res.status));
        });
      }
      return res.status === 204 ? null : res.json();
    });
  }

  function errText(e) { return 'تعذر التنفيذ: ' + e.message; }

  function courseCard(c, isNew) {
    var idInput = isNew ? el('input', { type: 'text', dir: 'ltr', placeholder: 'tafsir-saadi-2' }) : null;
    var title = el('input', { value: c.title });
    var slot = el('select');
    slot.appendChild(el('option', { value: 'fajr', text: 'الفجر' }));
    slot.appendChild(el('option', { value: 'asr', text: 'العصر' }));
    slot.appendChild(el('option', { value: 'maghrib', text: 'المغرب' }));
    slot.value = c.slot;
    var offset = el('input', { type: 'number', min: 0, max: 120, value: String(c.offsetMin) });
    var place = el('input', { value: c.place || '', placeholder: 'مسجد قباء' });
    var series = el('input', { type: 'number', min: 0, value: String(c.seriesId) });
    var pdfs = el('textarea', { value: c.pdfUrls.join('\n') });
    var edition = el('input', { value: c.edition || '', placeholder: 'طبعة دار ابن الجوزي' });
    var offsets = el('input', { dir: 'ltr', value: (c.pageOffsets || []).join(', '), placeholder: '2, 2, 2' });
    var active = el('input', { type: 'checkbox', checked: c.active });
    var boxes = DAYS.map(function (d, i) {
      var cb = el('input', { type: 'checkbox', checked: c.weekdays.indexOf(i) >= 0 });
      return { cb: cb, node: el('label', {}, [cb, document.createTextNode(d)]) };
    });
    var msg = el('div', { className: 'msg' });
    var save = el('button', { text: 'حفظ الدورة' });
    save.onclick = function () {
      var body = {
        title: title.value.trim(),
        slot: slot.value,
        place: place.value.trim(),
        weekdays: boxes.map(function (b, i) { return b.cb.checked ? i : -1; }).filter(function (i) { return i >= 0; }),
        offsetMin: Number(offset.value),
        seriesId: Number(series.value),
        pdfUrls: pdfs.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean),
        edition: edition.value.trim() || null,
        pageOffsets: offsets.value.replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x660); }).split(/[\s,،]+/).filter(Boolean).map(Number),
        active: active.checked
      };
      var id = isNew ? idInput.value.trim() : c.id;
      if (isNew && !/^[a-z0-9-]{1,40}$/.test(id)) { msg.textContent = 'معرّف الدورة: حروف إنجليزية صغيرة وأرقام و- فقط'; msg.className = 'msg err'; return; }
      api('/api/admin/courses/' + encodeURIComponent(id), 'PUT', body).then(function () {
        msg.textContent = 'تم الحفظ'; msg.className = 'msg ok';
        if (isNew) return reloadCourses();
      }, function (e) { msg.textContent = errText(e); msg.className = 'msg err'; });
    };
    return el('div', { className: 'card' }, [
      isNew ? el('h3', { text: 'إضافة دورة' }) : el('h3', { text: c.id }),
      isNew ? el('p', { className: 'muted', text: 'عند انتهاء كتاب: اجعل دورته غير فعّالة، وأضف الكتاب الجديد هنا بمعرّف دورة جديد ورقم سلسلته. لا تغيّر رقم السلسلة لدورة موجودة.' }) : null,
      isNew ? field('معرّف الدورة (حروف إنجليزية صغيرة وأرقام و-)', idInput) : null,
      field('العنوان', title),
      field('المكان', place),
      el('div', { className: 'grid' }, [field('الفترة', slot), field('دقائق بعد الأذان/العصر/الغروب', offset)]),
      el('label', { text: 'أيام الدرس' }),
      el('div', { className: 'days' }, boxes.map(function (b) { return b.node; })),
      field('رقم السلسلة', series),
      field('روابط PDF (رابط في كل سطر)', pdfs),
      field('الطبعة (تظهر مع أرقام الصفحات حين لا يُربط الكتاب)', edition),
      field('فرق الصفحات لكل جزء: رقم صفحة PDF ناقص الرقم المطبوع عليها، بترتيب الروابط', offsets),
      el('label', {}, [active, document.createTextNode(' الدورة فعّالة')]),
      save, msg
    ]);
  }

  function renderCourses() {
    var box = $('courses');
    box.textContent = '';
    courses.forEach(function (c) { box.appendChild(courseCard(c, false)); });
    box.appendChild(courseCard({ id: '', title: '', slot: 'fajr', place: '', weekdays: [], offsetMin: 25, seriesId: 0, pdfUrls: [], edition: null, pageOffsets: [], active: true }, true));
    var add = $('add-course');
    add.textContent = '';
    courses.forEach(function (c) { add.appendChild(el('option', { value: c.id, text: c.title })); });
    var sel = $('exc-course');
    sel.textContent = '';
    sel.appendChild(el('option', { value: '', text: 'كل الدورات' }));
    courses.forEach(function (c) { sel.appendChild(el('option', { value: c.id, text: c.title })); });
  }

  function loadExceptions() {
    return api('/api/admin/exceptions').then(function (list) {
      var box = $('exceptions');
      box.textContent = '';
      if (!list.length) box.appendChild(el('p', { className: 'muted', text: 'لا توجد استثناءات قادمة' }));
      list.forEach(function (x) {
        var course = courses.filter(function (c) { return c.id === x.courseId; })[0];
        var range = x.dateFrom + (x.dateTo ? ' ← ' + x.dateTo : '') + (x.time ? ' ' + x.time : '');
        var del = el('button', { className: 'danger', text: 'حذف' });
        del.style.marginTop = '0';
        del.onclick = function () {
          api('/api/admin/exceptions/' + x.id, 'DELETE').then(function () {
            say('exc-msg', 'تم حذف الاستثناء', true);
            return loadExceptions();
          }, function (e) { say('exc-msg', errText(e), false); });
        };
        box.appendChild(el('div', { className: 'card row' }, [
          el('div', {}, [
            el('strong', { text: KINDS[x.kind] || x.kind }),
            document.createTextNode(' · ' + (course ? course.title : 'كل الدورات')),
            el('div', { className: 'muted', text: range + (x.note ? ' · ' + x.note : '') })
          ]),
          del
        ]));
      });
    }).catch(function (e) { if (e.message !== 'unauthorized') say('exc-msg', errText(e), false); });
  }

  function lessonCard(courseId, l) {
    var fields = [
      ['startPoint', 'نقطة البداية', 'text', l.startPoint],
      ['pdfIndex', 'رقم ملف PDF', 'number', l.pdfIndex],
      ['startPage', 'صفحة البداية (في ملف PDF)', 'number', l.startPage],
      ['endPoint', 'نقطة النهاية', 'text', l.endPoint],
      ['endPage', 'صفحة النهاية (في ملف PDF)', 'number', l.endPage],
      ['endPdfIndex', 'رقم ملف PDF للنهاية (إن اختلف)', 'number', l.endPdfIndex]
    ];
    var inputs = fields.map(function (f) {
      var inp = el('input', { type: f[2], value: f[3] === null || f[3] === undefined ? '' : String(f[3]) });
      if (f[2] === 'number') inp.min = /pdfIndex/i.test(f[0]) ? 0 : 1;
      return inp;
    });
    var msg = el('div', { className: 'msg' });
    var save = el('button', { text: 'حفظ الدرس' });
    save.onclick = function () {
      var patch = {};
      fields.forEach(function (f, i) {
        var raw = inputs[i].value.trim();
        var orig = f[3] === null || f[3] === undefined ? '' : String(f[3]);
        if (raw === orig) return;
        if (raw === '') { if (f[0] !== 'startPoint') patch[f[0]] = null; return; }
        patch[f[0]] = f[2] === 'number' ? Number(raw) : raw;
      });
      if (!Object.keys(patch).length) { msg.textContent = 'لا توجد تغييرات'; msg.className = 'msg'; return; }
      api('/api/admin/lessons/' + encodeURIComponent(courseId) + '/' + l.number, 'PATCH', patch).then(function () {
        fields.forEach(function (f, i) { if (patch[f[0]] !== undefined) f[3] = patch[f[0]]; });
        msg.textContent = 'تم الحفظ'; msg.className = 'msg ok';
      }, function (e) { msg.textContent = errText(e); msg.className = 'msg err'; });
    };
    var parts = [el('h3', { text: l.label + ' · ' + l.hijriDate })];
    if (l.dateFlag) parts.push(el('p', { className: 'msg err', text: '⚠ تاريخ غير مطابق لأيام الدرس' }));
    fields.forEach(function (f, i) { parts.push(field(f[1], inputs[i])); });
    parts.push(save, msg);
    return el('div', { className: 'card' }, parts);
  }

  function sectionOrder(courseId) {
    var box = el('div');
    var msg = el('div', { className: 'msg' });
    function render(order) {
      box.textContent = '';
      if (order.length < 2) return;
      box.appendChild(el('p', { className: 'muted', text: 'ترتيب الأبواب (الأخير في القائمة هو الأحدث)' }));
      order.forEach(function (name, i) {
        function move(d) {
          var next = order.slice();
          next.splice(i, 1);
          next.splice(i + d, 0, name);
          api('/api/admin/sections/' + encodeURIComponent(courseId), 'PUT', { order: next }).then(function () {
            render(next);
            loadLessons().catch(loadFailed);
          }, function (e) { msg.textContent = errText(e); msg.className = 'msg err'; });
        }
        var up = el('button', { text: '↑', className: 'ghost' });
        var down = el('button', { text: '↓', className: 'ghost' });
        up.disabled = i === 0;
        down.disabled = i === order.length - 1;
        up.onclick = function () { move(-1); };
        down.onclick = function () { move(1); };
        box.appendChild(el('div', { className: 'row' }, [el('span', { text: (i + 1) + '. ' + name }), up, down]));
      });
      box.appendChild(msg);
    }
    api('/api/admin/sections/' + encodeURIComponent(courseId)).then(render, function (e) { msg.textContent = errText(e); box.appendChild(msg); });
    return box;
  }

  var lessonsLoad = 0;
  function loadLessons() {
    var box = $('lessons');
    var load = ++lessonsLoad;
    return Promise.all(courses.map(function (c) {
      return fetch('/api/courses/' + encodeURIComponent(c.id) + '/lessons?limit=10').then(function (r) {
        if (!r.ok) throw new Error('خطأ ' + r.status);
        return r.json();
      }).then(function (list) {
        var section = el('div', {}, [el('h3', { text: c.title }), sectionOrder(c.id)]);
        if (!list.length) section.appendChild(el('p', { className: 'muted', text: 'لا توجد دروس بعد' }));
        list.forEach(function (l) { section.appendChild(lessonCard(c.id, l)); });
        return section;
      });
    })).then(function (sections) {
      if (load !== lessonsLoad) return;
      box.textContent = '';
      sections.forEach(function (s) { box.appendChild(s); });
    });
  }

  function loadMode() {
    return fetch('/api/state').then(function (r) {
      if (!r.ok) throw new Error('خطأ ' + r.status);
      return r.json();
    }).then(function (s) {
      $('live-mode').value = s.live.mode;
    });
  }

  var ingestAlarming = ${String(ingestAlarming)};

  function beatLine(id, beat, label, empty) {
    var box = $(id);
    if (!beat) { box.className = 'msg'; box.textContent = empty; return; }
    box.className = ingestAlarming(beat, Date.now()) ? 'msg err' : 'msg ok';
    box.textContent = label + new Date(beat.at).toLocaleString('ar') + ' — ' + beat.summary;
  }

  function loadIngestStatus() {
    return api('/api/admin/heartbeats').then(function (r) {
      beatLine('ingest-status', r.ingest, 'آخر قراءة لقناة التلغرام: ', 'لم تُقرأ القناة بعد');
      beatLine('alerts-status', r.alerts, 'آخر إرسال للتنبيهات: ', 'لم تُرسل التنبيهات بعد');
    }).catch(function (e) { if (e.message !== 'unauthorized') say('ingest-status', errText(e), false); });
  }

  var ATTENTION = {
    missing: ['درس بلا تسجيل', 'أضف التسجيل يدوياً، أو سجّل إلغاءً أو توقفاً لذلك اليوم'],
    gap: ['رقم ناقص في التسلسل', 'أضف الدرس الناقص يدوياً، أو تجاهله إن لم يُعقد'],
    audio: ['مقطع صوتي لم يُصنَّف', 'افتح المنشور في القناة وأضف الدرس يدوياً'],
    failed: ['فشل التنزيل أو الرفع', 'أضف الدرس يدوياً من المنشور'],
    conflict: ['تعارض في رقم الدرس', 'تحقق من المنشور وأضف الدرس يدوياً'],
    notice: ['إعلان توقف أو استئناف', 'سجّل التوقف أو الإلغاء في «الاستثناءات» أدناه، ثم اضغط تجاهل']
  };

  function attentionText(x) {
    var parts = [x.courseTitle || 'دورة غير معروفة'];
    if (x.date) parts.push(x.date + (x.liveSeen ? ' · رُصد بث مباشر' : ' · لم يُرصد بث مباشر'));
    if (x.number !== null) parts.push((x.section ? x.section + ' ' : '') + 'رقم ' + x.number);
    if (x.ref) parts.push(x.ref);
    if (x.detail) parts.push(x.detail);
    return parts.join(' · ');
  }

  function loadAttention() {
    return api('/api/admin/attention').then(function (list) {
      var box = $('attention');
      box.textContent = '';
      if (!list.length) box.appendChild(el('p', { className: 'muted', text: 'لا شيء يحتاج انتباهاً' }));
      list.forEach(function (x) {
        var kind = ATTENTION[x.kind] || [x.kind, ''];
        var dismiss = el('button', { className: 'ghost', text: 'تجاهل' });
        dismiss.style.marginTop = '0';
        dismiss.onclick = function () {
          api('/api/admin/attention/dismiss', 'POST', { key: x.key }).then(loadAttention, function (e) { say('load-msg', errText(e), false); });
        };
        box.appendChild(el('div', { className: 'card row' }, [
          el('div', {}, [
            el('strong', { text: kind[0] }),
            document.createTextNode(' · ' + attentionText(x)),
            el('div', { className: 'muted', text: kind[1] })
          ]),
          dismiss
        ]));
      });
    }).catch(function (e) { if (e.message !== 'unauthorized') say('load-msg', errText(e), false); });
  }

  function start() {
    $('login').hidden = true;
    $('app').hidden = false;
    $('logout').hidden = false;
    $('load-msg').textContent = '';
    reloadCourses().then(function () {
      return Promise.all([loadExceptions(), loadMode(), loadIngestStatus(), loadAttention()]);
    }).catch(loadFailed);
  }

  function loadFailed(e) {
    if (e.message !== 'unauthorized') say('load-msg', errText(e), false);
  }

  function reloadCourses() {
    return api('/api/admin/courses').then(function (list) {
      courses = list;
      renderCourses();
      loadLessons().catch(loadFailed);
    });
  }

  $('login-btn').onclick = function () {
    var v = $('tok').value.trim();
    if (!v) return;
    setToken(v);
    $('tok').value = '';
    start();
  };
  $('logout').onclick = function () { setToken(''); showLogin(''); };

  $('exc-form').onsubmit = function (ev) {
    ev.preventDefault();
    var body = {
      courseId: $('exc-course').value || null,
      kind: $('exc-kind').value,
      dateFrom: $('exc-from').value,
      dateTo: $('exc-to').value || null,
      time: $('exc-time').value || null,
      note: $('exc-note').value.trim()
    };
    api('/api/admin/exceptions', 'POST', body).then(function () {
      say('exc-msg', 'تمت إضافة الاستثناء', true);
      $('exc-note').value = '';
      return loadExceptions();
    }, function (e) { say('exc-msg', errText(e), false); });
  };

  var AUDIO_TYPES = { mp3: 'audio/mpeg', m4a: 'audio/mp4' };
  function uploadMedia(courseId, file, id) {
    var ext = file.name.split('.').pop().toLowerCase();
    if (!AUDIO_TYPES[ext]) return Promise.reject(new Error('الملف يجب أن يكون mp3 أو m4a'));
    return fetch('/api/admin/media/lessons/' + courseId + '/' + id + '.' + ext, {
      method: 'PUT',
      headers: { Authorization: 'Bearer ' + getToken(), 'Content-Type': AUDIO_TYPES[ext] },
      body: file
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (j) {
        if (!res.ok) throw new Error(j.error || ('خطأ ' + res.status));
        return j.url;
      });
    });
  }

  // Mirrors normalizeHijri on the server, so a bad date is caught before a long upload.
  function validHijri(raw) {
    var parts = raw.replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x660); }).split(/\s*[\/-]\s*/);
    if (parts.length !== 3 || !parts.every(function (p) { return /^[0-9]+$/.test(p); })) return false;
    var dmy = parts[0].length === 4 ? [parts[2], parts[1], parts[0]] : parts;
    return dmy[2].length === 4 && +dmy[0] >= 1 && +dmy[0] <= 30 && +dmy[1] >= 1 && +dmy[1] <= 12;
  }

  var uploaded = null;   // kept so a retry after a refused create does not upload the same file again
  $('add-form').onsubmit = function (ev) {
    ev.preventDefault();
    var courseId = $('add-course').value;
    var file = $('add-file').files[0];
    var ref = $('add-ref').value.trim();
    if (ref && !/^tg:[0-9]+$/.test(ref)) { say('add-msg', 'رقم المنشور يكتب هكذا: tg:1200', false); return; }
    if (!validHijri($('add-date').value.trim())) { say('add-msg', 'التاريخ الهجري يكتب هكذا: 1448/6/9', false); return; }
    var fileKey = [courseId, file.name, file.size, file.lastModified].join('|');
    var reuse = uploaded && uploaded.fileKey === fileKey ? uploaded : null;
    var id = reuse ? reuse.id : String(Date.now());
    var button = $('add-form').querySelector('button');
    button.disabled = true;
    say('add-msg', reuse ? 'التسجيل مرفوع، جارٍ إضافة الدرس…' : 'جارٍ رفع التسجيل…', true);
    (reuse ? Promise.resolve(reuse.url) : uploadMedia(courseId, file, id)).then(function (url) {
      uploaded = { fileKey: fileKey, id: id, url: url };
      return api('/api/admin/lessons', 'POST', {
        courseId: courseId,
        section: $('add-section').value.trim(),
        sectionNumber: Number($('add-number').value),
        hijriDate: $('add-date').value.trim(),
        startPoint: $('add-start').value.trim(),
        recordingUrl: url,
        sourceRef: ref || 'manual:' + id,
        notify: $('add-notify').checked,
        createOnly: true
      });
    }).then(function (r) {
      uploaded = null;
      say('add-msg', 'تمت إضافة الدرس رقم ' + r.number + (r.dateFlag ? ' · ⚠ تاريخ غير مطابق لأيام الدرس' : ''), true);
      $('add-form').reset();
      return Promise.all([loadLessons(), loadAttention()]);
    }).catch(function (e) { say('add-msg', errText(e), false); }).then(function () { button.disabled = false; });
  };

  $('live-save').onclick = function () {
    api('/api/admin/settings/live_mode', 'PUT', { value: $('live-mode').value }).then(
      function () { say('live-msg', 'تم حفظ وضع البث', true); },
      function (e) { say('live-msg', errText(e), false); });
  };

  $('push-btn').onclick = function () {
    var topic = $('push-topic').value.trim();
    if (!topic) { say('push-msg', 'أدخل اسم الموضوع', false); return; }
    api('/api/admin/test-push', 'POST', { topic: topic }).then(
      function () { say('push-msg', 'تم إرسال التنبيه التجريبي', true); },
      function (e) { say('push-msg', errText(e), false); });
  };

  if (getToken()) start(); else showLogin('');
})();
</script>
</body>
</html>
`;
