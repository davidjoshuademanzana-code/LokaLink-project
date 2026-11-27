import { adminAuth as auth, adminDb as db, isFirebaseConfigured } from "../firebase.js";
import { sendReadyForPickup, sendDisapproved, initEmailJS } from "../emailjs.js";
import { signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { doc, getDoc, collection, query, where, orderBy, limit, onSnapshot, updateDoc, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

$(function () {
  initEmailJS();

  var stages = [
    { t: 'Submitted',        d: '',                                                   next: 'Start review' },
    { t: 'Under review',     d: 'Resident details are being verified.',               next: 'Approve' },
    { t: 'Approved',         d: 'Approved by barangay personnel.',                    next: 'Mark ready' },
    { t: 'Ready for pickup', d: 'Signed document is ready at the release window.',    next: 'Mark released' },
    { t: 'Released',         d: 'Document released to the resident.',                 next: null }
  ];

  var residents = [], requests = [], loaded = { r: false, u: false }, detailId = null, unsubs = [];

  var serviceNames = ['Barangay Clearance', 'Certificate of Residency', 'Certificate of Indigency',
                      'First Time Job Seeker', 'Certificate of Cohabitation', 'Business Clearance'];

  /* ---------- Helpers ---------- */
  function esc(v) { return $('<div>').text(v).html(); }
  function resident(id) { return $.grep(residents, function (r) { return r.id === id; })[0]; }
  function request(id) { return $.grep(requests, function (r) { return r.id === id; })[0]; }
  function resOf(r) { return resident(r.rid) || { name: r.residentName || 'Resident', precinct: r.precinct || '', address: r.address || '' }; }
  function fmt(iso) {
    var d = new Date(iso);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ' · ' +
           d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  function chip(stage) {
    if (stage === 0) return '<span class="chip cancelled">Disapproved</span>';
    if (stage === -1) return '<span class="chip cancelled">Cancelled</span>';
    var cls = stage >= 4 ? ' ok' : (stage === 3 ? ' info' : '');
    return '<span class="chip' + cls + '">' + stages[stage - 1].t + '</span>';
  }
  function isActive(r) { return r.stage >= 1 && r.stage <= 5; }
  var toastTimer;
  function toast(msg) {
    var $t = $('#toast').text(msg).addClass('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $t.removeClass('show'); }, 2400);
  }

  /* ---------- Sign in / out ---------- */
  function showApp(on) {
    $('#adLogin').prop('hidden', on);
    $('#adApp').prop('hidden', !on);
    if (on) renderAll();
  }

  function refresh() {
    renderAll();
    if ($('#adModal').hasClass('open') && detailId) openDetail(detailId);
  }
  function listenError(err) { console.error('Firestore error:', err); toast('Could not load data. Check your Firestore rules.'); }
  function listen() {
    stopListening();
    unsubs.push(onSnapshot(query(collection(db, 'requests'), orderBy('createdAt', 'desc'), limit(200)), function (snap) {
      requests = snap.docs.map(function (d) {
        var x = d.data();
        var stage = x.stage !== undefined ? +x.stage : 1;
        return { id: d.id, rid: x.uid, residentName: x.residentName, precinct: x.precinct, address: x.address,
                 service: x.service || '', purpose: x.purpose || '', extra: x.extra || '', stage: stage,
                 date: x.createdAt && x.createdAt.toDate ? x.createdAt.toDate() : new Date() };
      });
      loaded.r = true; refresh();
    }, listenError));
    unsubs.push(onSnapshot(query(collection(db, 'users'), where('role', '==', 'resident')), function (snap) {
      residents = snap.docs.map(function (d) {
        var x = d.data();
        return { id: d.id, name: x.fullName || x.email || 'Resident', precinct: x.precinct || '', address: x.address || '',
                 email: x.email || '', verified: x.accountStatus === 'verified' };
      }).sort(function (a, b) { return a.name.localeCompare(b.name); });
      loaded.u = true; refresh();
    }, listenError));
  }
  function stopListening() {
    $.each(unsubs, function (_, f) { f(); });
    unsubs = []; requests = []; residents = []; loaded = { r: false, u: false }; detailId = null;
  }

  const ADMIN_EMAIL = "admin@lokalink.com";

  onAuthStateChanged(auth, async function (u) {
    if (!u) { stopListening(); return showApp(false); }
    try {
      if (u.email.toLowerCase() !== ADMIN_EMAIL) {
        await signOut(auth);
        $('#adErr').text('This account does not have admin access.');
        return;
      }
      var snap = await getDoc(doc(db, 'users', u.uid));
      if (snap.exists() && snap.data().role === 'admin') {
        $('#adUserEmail').text(u.email || '');
        showApp(true);
        listen();
      } else {
        await signOut(auth);
        $('#adErr').text('This account does not have admin access.');
      }
    } catch (err) {
      console.error('Admin check failed:', err);
      await signOut(auth);
      $('#adErr').text('Could not verify admin access. Please try again.');
    }
  });

  $('#adLoginForm').on('submit', async function (e) {
    e.preventDefault();
    var form = this, email = $.trim($('#adEmail').val()).toLowerCase(), pass = $('#adPass').val();
    if (!/^\S+@\S+\.\S+$/.test(email)) return $('#adErr').text('Enter a valid email address.');
    if (!pass) return $('#adErr').text('Enter your password.');
    if (!isFirebaseConfigured) return $('#adErr').text('Firebase is not configured yet.');
    var $btn = $(form).find('[type="submit"]').prop('disabled', true);
    $('#adErr').text('');
    try {
      await signInWithEmailAndPassword(auth, email, pass);
      form.reset();
    } catch (err) {
      console.error('Admin sign-in error:', err);
      $('#adErr').text(err.code === 'auth/too-many-requests' ? 'Too many attempts. Please try again later.' : 'Incorrect email or password.');
    } finally {
      $btn.prop('disabled', false);
    }
  });
  $('.ad-logout').on('click', async function () {
    try { await signOut(auth); } catch (err) { console.error(err); }
    closeOvl();
    setView('dashboard');
    showApp(false);
    toast('You have been logged out.');
  });

  /* ---------- Views ---------- */
  var titles = {
    dashboard: ['Dashboard', 'Overview of resident requests and activity.'],
    requests:  ['Requests', 'Review requests and move them through each step.'],
    residents: ['Residents', 'Registered residents and their verification status.']
  };
  function setView(v) {
    $('.ad-nav button').removeClass('on').filter('[data-view="' + v + '"]').addClass('on');
    $('.ad-view').removeClass('on');
    $('#view-' + v).addClass('on');
    $('#adTitle').text(titles[v][0]);
    $('#adSub').text(titles[v][1]);
    $('html, body').scrollTop(0);
  }
  $('.ad-nav button').on('click', function () { setView($(this).data('view')); });
  $(document).on('click', '[data-goto]', function () { setView($(this).data('goto')); });
  $('#adDate').text(new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }));

  /* ---------- Render ---------- */
  function renderStats() {
    var pending = $.grep(requests, function (r) { return r.stage >= 1 && r.stage <= 2; }).length;
    var ready = $.grep(requests, function (r) { return r.stage === 4; }).length;
    var released = $.grep(requests, function (r) { return r.stage === 5; }).length;
    var disapproved = $.grep(requests, function (r) { return r.stage === 0 || r.stage === -1; }).length;
    var cards = [
      { l: 'Total requests',       n: requests.length, cls: 'c-green',  i: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>' },
      { l: 'Pending review',       n: pending,         cls: 'c-yellow', i: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>' },
      { l: 'Ready for pickup',     n: ready,           cls: 'c-teal',   i: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>' },
      { l: 'Released',             n: released,        cls: 'c-lime',   i: '<path d="m5 12 5 5L20 7"/>' }
    ];
    var html = '';
    $.each(cards, function (_, c) {
      html += '<div class="ad-stat"><div><small>' + c.l + '</small><strong>' + c.n + '</strong></div>' +
              '<span class="ico ' + c.cls + '"><svg viewBox="0 0 24 24">' + c.i + '</svg></span></div>';
    });
    $('#adStats').html(html);
  }

  function sorted() {
    return requests.slice().sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  }

  function renderRecent() {
    var html = '';
    $.each(sorted().slice(0, 5), function (_, r) {
      html += '<tr><td class="ref">' + r.id + '</td><td>' + esc(resOf(r).name) + '</td><td class="muted">' +
              esc(r.service) + '</td><td>' + chip(r.stage) + '</td></tr>';
    });
    $('#adRecent').html(html || '<tr><td colspan="4" class="ad-empty">' + (loaded.r ? 'No requests yet.' : 'Loading requests…') + '</td></tr>');
  }

  function renderBars() {
    var max = 1, counts = {}, html = '';
    $.each(serviceNames, function (_, n) { counts[n] = 0; });
    $.each(requests, function (_, r) { if (counts[r.service] !== undefined) counts[r.service]++; });
    $.each(counts, function (_, c) { if (c > max) max = c; });
    $.each(serviceNames, function (_, n) {
      html += '<div class="ad-bar-row"><div><span>' + n + '</span><span>' + counts[n] + '</span></div>' +
              '<div class="ad-track"><i style="width:' + (counts[n] / max * 100) + '%"></i></div></div>';
    });
    $('#adBars').html(html);
  }

  function renderRequests() {
    var q = $.trim($('#rqSearch').val()).toLowerCase(), st = $('#rqStatus').val(), html = '';
    $.each(sorted(), function (_, r) {
      var res = resOf(r);
      if (st && String(r.stage) !== st) return;
      if (q && (r.id + ' ' + res.name).toLowerCase().indexOf(q) === -1) return;
      var isInactive = r.stage === 0 || r.stage === -1 || r.stage === 5;
      var next = r.stage >= 1 && r.stage <= 4 ? stages[r.stage - 1].next : null;
      html += '<tr><td class="ref">' + r.id + '</td><td>' + esc(res.name) + '</td><td class="muted">' + esc(r.service) +
              '</td><td class="muted">' + fmt(r.date) + '</td><td>' + chip(r.stage) + '</td><td class="act">' +
              '<button class="ad-btn ghost" data-view-req="' + r.id + '">View</button> ' +
              (!isInactive && next ? '<button class="ad-btn" data-advance="' + r.id + '">' + next + '</button> ' : '') +
              (!isInactive && r.stage >= 1 && r.stage <= 4 ? '<button class="ad-btn danger" data-disapprove="' + r.id + '">Disapprove</button>' : '') +
              '</td></tr>';
    });
    $('#adRequests').html(html || '<tr><td colspan="6" class="ad-empty">' + (!loaded.r ? 'Loading requests…' : (requests.length ? 'No requests match your search.' : 'No requests yet.')) + '</td></tr>');
  }

  function renderResidents() {
    var q = $.trim($('#rsSearch').val()).toLowerCase(), html = '';
    $.each(residents, function (_, r) {
      if (q && (r.name + ' ' + r.precinct + ' ' + r.email).toLowerCase().indexOf(q) === -1) return;
      html += '<tr><td><b>' + esc(r.name) + '</b></td><td>' + esc(r.precinct) + '</td><td class="muted">' + esc(r.address) +
              '</td><td class="muted">' + esc(r.email) + '</td><td><span class="chip' + (r.verified ? ' ok' : '') + '">' +
              (r.verified ? 'Verified' : 'Pending') + '</span></td><td class="act">' +
              (r.verified ? '' : '<button class="ad-btn" data-verify="' + r.id + '">Verify</button>') + '</td></tr>';
    });
    $('#adResidents').html(html || '<tr><td colspan="6" class="ad-empty">' + (!loaded.u ? 'Loading residents…' : (residents.length ? 'No residents match your search.' : 'No residents registered yet.')) + '</td></tr>');
  }

  function renderBanner() {
    var pending = $.grep(requests, function (r) { return r.stage >= 1 && r.stage <= 2; }).length;
    $('#adBanner').html(
      '<div><span class="pill">WELCOME BACK</span><h2>' +
      (pending ? pending + ' request' + (pending > 1 ? 's' : '') + ' waiting for your review.' : 'You are all caught up.') +
      '</h2><p>Keep every resident request moving, from submission to release.</p></div>' +
      '<button class="ad-btn" data-goto="requests">Review requests</button>'
    );
  }

  function renderAll() {
    var opts = '<option value="">All statuses</option>';
    $.each(stages, function (i, s) { opts += '<option value="' + (i + 1) + '">' + s.t + '</option>'; });
    opts += '<option value="0">Disapproved</option>';
    opts += '<option value="-1">Cancelled</option>';
    if (!$('#rqStatus').children().length) $('#rqStatus').html(opts);
    renderBanner(); renderStats(); renderRecent(); renderBars(); renderRequests(); renderResidents();
    renderNotifications();
  }

  function renderNotifications() {
    var pending = $.grep(requests, function (r) { return r.stage === 1; });
    var $badge = $('#adNotifBadge');
    var $list = $('#adNotifList');
    if (pending.length > 0) {
      $badge.text(pending.length).prop('hidden', false);
    } else {
      $badge.prop('hidden', true);
    }
    if (pending.length === 0) {
      $list.html('<div class="ad-notif-empty">No pending requests.</div>');
      return;
    }
    var html = '';
    $.each(pending.slice(0, 10), function (_, r) {
      var res = resOf(r);
      html += '<div class="ad-notif-item" data-view-req="' + r.id + '">' +
        '<strong>' + esc(res.name) + '</strong>' +
        '<span>' + esc(r.service) + ' · ' + r.id + '</span>' +
        '</div>';
    });
    $list.html(html);
  }

  $('#adNotifBtn').on('click', function (e) {
    e.stopPropagation();
    $('#adNotifDrop').prop('hidden', !$('#adNotifDrop').prop('hidden'));
  });
  $(document).on('click', function (e) {
    if (!$(e.target).closest('#adNotif').length) $('#adNotifDrop').prop('hidden', true);
  });
  $(document).on('click', '.ad-notif-item', function () {
    var id = $(this).data('view-req');
    $('#adNotifDrop').prop('hidden', true);
    setView('requests');
    openDetail(id);
  });

  $('#rqSearch').on('input', renderRequests);
  $('#rqStatus').on('change', renderRequests);
  $('#rsSearch').on('input', renderResidents);

  /* ---------- Actions ---------- */
  async function advance(id) {
    var r = request(id);
    if (!r || r.stage >= 5 || r.stage === 0 || r.stage === -1) return;
    var n = r.stage + 1;
    try {
      var batch = writeBatch(db);
      batch.update(doc(db, 'requests', id), { stage: n, updatedAt: serverTimestamp() });
      batch.update(doc(db, 'tracking', id), { stage: n });
      await batch.commit();
      toast(id + ' → ' + stages[n - 1].t);

      if (n === 4) {
        try {
          var res = resOf(r);
          var userSnap = await getDoc(doc(db, 'users', r.rid));
          var email = userSnap.exists() ? userSnap.data().email : null;
          if (email) {
            await sendReadyForPickup({ toEmail: email, toName: res.name, refNumber: id, service: r.service });
            toast('Email sent to ' + email);
          }
        } catch (e) { console.error('Ready for pickup email failed:', e); }
      }
    } catch (err) {
      console.error('Update failed:', err);
      toast('Could not update the request. Please try again.');
    }
  }

  async function disapprove(id) {
    var r = request(id);
    if (!r) return;
    var reason = prompt('Reason for disapproval (optional):') || 'No reason provided.';
    try {
      var batch = writeBatch(db);
      batch.update(doc(db, 'requests', id), { stage: 0, reason: reason, updatedAt: serverTimestamp() });
      batch.update(doc(db, 'tracking', id), { stage: 0 });
      await batch.commit();
      toast(id + ' → Disapproved');

      try {
        var res = resOf(r);
        var userSnap = await getDoc(doc(db, 'users', r.rid));
        var email = userSnap.exists() ? userSnap.data().email : null;
        if (email) {
          await sendDisapproved({ toEmail: email, toName: res.name, refNumber: id, service: r.service, reason: reason });
          toast('Disapproval email sent to ' + email);
        }
      } catch (e) { console.error('Disapproval email failed:', e); }
    } catch (err) {
      console.error('Disapprove failed:', err);
      toast('Could not disapprove the request. Please try again.');
    }
  }

  $(document).on('click', '[data-advance]', function () { advance($(this).data('advance')); });
  $(document).on('click', '[data-disapprove]', function () { disapprove($(this).data('disapprove')); });
  $(document).on('click', '[data-verify]', async function () {
    var r = resident($(this).attr('data-verify'));
    if (!r) return;
    try {
      await updateDoc(doc(db, 'users', r.id), { accountStatus: 'verified' });
      toast(r.name + ' is now verified');
    } catch (err) {
      console.error('Verify failed:', err);
      toast('Could not verify this resident. Please try again.');
    }
  });

  /* ---------- Request details popup ---------- */
  function openOvl() { $('#adModal').addClass('open').attr('aria-hidden', 'false'); $('body').css('overflow', 'hidden'); }
  function closeOvl() { detailId = null; $('#adModal').removeClass('open').attr('aria-hidden', 'true'); $('body').css('overflow', ''); }

  function openDetail(id) {
    var r = request(id);
    if (!r) return closeOvl();
    var res = resOf(r);
    detailId = id;
    var isInactive = r.stage === 0 || r.stage === -1 || r.stage === 5;
    var html = '<div class="ad-modal-grid"><div><div class="summary" style="margin-top:0">' +
      '<div><b>Resident</b>' + esc(res.name) + '</div>' +
      '<div><b>Precinct</b>' + esc(res.precinct) + '</div>' +
      '<div><b>Address</b>' + esc(res.address) + '</div>' +
      '<div><b>Service</b>' + esc(r.service) + '</div>' +
      '<div><b>Purpose</b>' + esc(r.purpose) + '</div>' +
      '<div><b>Fee</b>FREE</div>' +
      '<div><b>Status</b>' + chip(r.stage) + '</div>' +
      (r.reason ? '<div><b>Reason</b>' + esc(r.reason) + '</div>' : '') +
      '</div></div><div class="tl">';

    if (r.stage === 0) {
      html += '<div class="tl-i cur"><div class="dot"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></div><div><h5>Disapproved</h5><p>' + esc(r.reason || 'No reason provided.') + '</p></div></div>';
    } else if (r.stage === -1) {
      html += '<div class="tl-i cur"><div class="dot"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></div><div><h5>Cancelled by resident</h5><p>The resident cancelled this request.</p></div></div>';
    } else {
      $.each(stages, function (i, s) {
        var n = i + 1, cls = n < r.stage ? 'done' : (n === r.stage ? 'cur' : 'pend');
        var desc = n === 1 ? 'Received on ' + fmt(r.date) : (n <= r.stage ? s.d : 'Waiting for the previous step.');
        html += '<div class="tl-i ' + cls + '"><div class="dot">' +
          (cls === 'done' ? '<svg viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg>' : n) +
          '</div><div><h5>' + s.t + '</h5><p>' + esc(desc) + '</p></div></div>';
      });
    }

    var next = r.stage >= 1 && r.stage <= 4 ? stages[r.stage - 1].next : null;
    html += '</div></div><div class="ad-detail-foot"><button class="ad-btn ghost" id="adClose">Close</button>' +
      (!isInactive && next ? '<button class="ad-btn" data-advance="' + r.id + '">' + next + '</button>' : '') +
      (!isInactive && r.stage >= 1 && r.stage <= 4 ? '<button class="ad-btn danger" data-disapprove="' + r.id + '">Disapprove</button>' : '') +
      '</div>';
    $('#adMRef').text(r.id);
    $('#adMTitle').text(r.service);
    $('#adMBody').html(html);
    openOvl();
  }

  $(document).on('click', '[data-view-req]', function () { openDetail($(this).data('view-req')); });
  $(document).on('click', '#adClose, .ovl-close', closeOvl);
  $('#adModal').on('mousedown', function (e) { if (e.target === this) closeOvl(); });
  $(document).on('keydown', function (e) { if (e.key === 'Escape') closeOvl(); });
});
