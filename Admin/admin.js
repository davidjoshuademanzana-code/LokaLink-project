import { adminAuth as auth, adminDb as db, isFirebaseConfigured } from "../firebase.js";
import { sendReadyForPickup, sendDisapproved, initEmailJS } from "../emailjs.js";
import { signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { doc, getDoc, getDocs, setDoc, collection, query, where, orderBy, limit, onSnapshot, updateDoc, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const TEXTBEE_API_KEY = 'txb_qZcDmVE21zOSF3pfjIDfPe35gLcOm2FA';
const TEXTBEE_DEVICE_ID = '6b0909a7db872db1aeda47ac';

async function sendSMS(phone, message) {
  try {
    // Format phone number
    var formatted = phone.replace(/\s+/g, '').replace(/-/g, '');
    if (formatted.startsWith('09')) formatted = '+63' + formatted.slice(1);
    else if (formatted.startsWith('9') && formatted.length === 10) formatted = '+63' + formatted;

    var res = await fetch('https://api.textbee.dev/api/v1/gateway/send-sms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': TEXTBEE_API_KEY },
      body: JSON.stringify({ recipients: [formatted], message: message, deviceId: TEXTBEE_DEVICE_ID })
    });
    if (!res.ok) console.error('SMS send failed:', await res.json());
    else console.log('SMS sent to', formatted);
  } catch(e) {
    console.error('SMS error:', e);
  }
}

$(function () {
  // Password show/hide toggle
  $(document).on('click', '.pw-toggle', function() {
    var target = $(this).data('target');
    var $input = $('#' + target);
    var isPassword = $input.attr('type') === 'password';
    $input.attr('type', isPassword ? 'text' : 'password');
    $(this).find('svg').html(isPassword
      ? '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>'
      : '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>');
  });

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
                 reason: x.reason || '', date: x.createdAt && x.createdAt.toDate ? x.createdAt.toDate() : new Date() };
      });
      loaded.r = true; refresh();
    }, listenError));
    unsubs.push(onSnapshot(query(collection(db, 'users'), where('role', '==', 'resident')), function (snap) {
      residents = snap.docs.map(function (d) {
        var x = d.data();
        return { id: d.id, name: x.fullName || x.email || 'Resident', precinct: x.precinct || '', address: x.address || '',
                 email: x.email || '', phone: x.phone || '', verified: x.accountStatus === 'verified', disabled: x.accountStatus === 'disabled' };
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
    if (!u) {
      stopListening();
      showApp(false);
      return;
    }
    try {
      if (u.email.toLowerCase() !== ADMIN_EMAIL) {
        await signOut(auth);
        // Redirect to resident portal if not admin
        window.location.href = '/';
        return;
      }
      var snap = await getDoc(doc(db, 'users', u.uid));
      if (snap.exists() && snap.data().role === 'admin') {
        $('#adUserEmail').text(u.email || '');
        showApp(true);
        listen();
      } else {
        await signOut(auth);
        // Redirect to resident portal if not admin role
        window.location.href = '/';
      }
    } catch (err) {
      console.error('Admin check failed:', err);
      await signOut(auth);
      // Redirect to resident portal on error
      window.location.href = '/';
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
    var total = $.grep(requests, function (r) { return r.stage !== 0 && r.stage !== -1; }).length;
    var cards = [
      { l: 'Total requests',       n: total,            cls: 'c-green',  i: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>' },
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
    $.each(requests, function (_, r) {
      if (counts[r.service] !== undefined && r.stage !== 0 && r.stage !== -1) counts[r.service]++;
    });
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
              (!isInactive && r.stage >= 1 && r.stage <= 2 ? '<button class="ad-btn danger" data-disapprove="' + r.id + '">Disapprove</button>' : '') +
              '</td></tr>';
    });
    $('#adRequests').html(html || '<tr><td colspan="6" class="ad-empty">' + (!loaded.r ? 'Loading requests…' : (requests.length ? 'No requests match your search.' : 'No requests yet.')) + '</td></tr>');
  }

  function renderResidents() {
    var q = $.trim($('#rsSearch').val()).toLowerCase(), html = '';
    $.each(residents, function (_, r) {
      var contact = r.email || r.phone || '';
      if (q && (r.name + ' ' + r.precinct + ' ' + contact).toLowerCase().indexOf(q) === -1) return;
      html += '<tr><td><b>' + esc(r.name) + '</b></td><td>' + esc(r.precinct) + '</td><td class="muted">' + esc(r.address) +
              '</td><td class="muted">' + esc(contact) + '</td><td><span class="chip ok">Verified</span></td>' +
              '<td class="act"><button class="ad-btn ghost" data-edit-resident="' + r.id + '">Edit</button> ' +
              (r.disabled
                ? '<button class="ad-btn" data-toggle-resident="' + r.id + '" data-disabled="true" data-name="' + esc(r.name) + '">Enable</button>'
                : '<button class="ad-btn danger" data-toggle-resident="' + r.id + '" data-disabled="false" data-name="' + esc(r.name) + '">Disable</button>'
              ) + '</td></tr>';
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
    if (!r) return;
    if (r.stage >= 5) {
      toast('This request has already been released.');
      return;
    }
    if (r.stage === 0) {
      toast('This request has been disapproved and cannot be advanced.');
      return;
    }
    if (r.stage === -1) {
      toast('This request has been cancelled and cannot be advanced.');
      return;
    }
    var n = r.stage + 1;
    try {
      var batch = writeBatch(db);
      batch.update(doc(db, 'requests', id), { stage: n, updatedAt: serverTimestamp() });
      batch.update(doc(db, 'tracking', id), { stage: n });
      await batch.commit();
      toast(id + ' → ' + stages[n - 1].t);

      try {
        var res = resOf(r);
        var userSnap = await getDoc(doc(db, 'users', r.rid));
        var userData = userSnap.exists() ? userSnap.data() : {};
        var email = userData.email || null;
        var phone = userData.phone || null;

        // Update existing notification or create new one
        var notifTitle = '';
        var notifMessage = '';
        if (n === 2) {
          notifTitle = 'Under Review';
          notifMessage = 'Your request for ' + r.service + ' (Ref: ' + id + ') is now under review.';
        } else if (n === 3) {
          notifTitle = 'Request Approved';
          notifMessage = 'Your request for ' + r.service + ' (Ref: ' + id + ') has been approved. Wait for the ready for pickup notification.';
        } else if (n === 4) {
          notifTitle = 'Ready for Pickup';
          notifMessage = 'Your request for ' + r.service + ' (Ref: ' + id + ') is ready for pickup at the barangay office.';
        } else if (n === 5) {
          notifTitle = 'Released';
          notifMessage = 'Your request for ' + r.service + ' (Ref: ' + id + ') has been released.';
        }
        if (notifTitle) {
          // Find existing notification for this request
          var notifSnap = await getDocs(query(
            collection(db, 'notifications'),
            where('userId', '==', r.rid),
            where('requestId', '==', id)
          ));
          if (!notifSnap.empty) {
            // Update existing notification
            await updateDoc(notifSnap.docs[0].ref, {
              title: notifTitle,
              message: notifMessage,
              read: false,
              createdAt: serverTimestamp()
            });
          } else {
            // Create new notification if none exists
            await setDoc(doc(db, 'notifications', r.rid + '_' + Date.now()), {
              userId: r.rid,
              title: notifTitle,
              message: notifMessage,
              requestId: id,
              read: false,
              createdAt: serverTimestamp()
            });
          }
        }

        // Send email notification for users with email
        if (n === 4 && email) {
          await sendReadyForPickup({ toEmail: email, toName: res.name, refNumber: id, service: r.service });
        }
      } catch (e) { console.error('Notification failed:', e); }
    } catch (err) {
      console.error('Update failed:', err);
      toast('Could not update the request. Please try again.');
    }
  }

  async function disapprove(id) {
    var r = request(id);
    if (!r) return;
    if (r.stage === 0) {
      toast('This request has already been disapproved.');
      return;
    }
    if (r.stage === -1) {
      toast('This request has been cancelled by the resident and cannot be disapproved.');
      return;
    }
    if (r.stage >= 3) {
      toast('This request has already been approved and cannot be disapproved.');
      return;
    }
    var reason = prompt('Reason for disapproval (optional):');
    if (reason === null) return; // User clicked Cancel on the prompt
    reason = reason || 'No reason provided.';
    try {
      var batch = writeBatch(db);
      batch.update(doc(db, 'requests', id), { stage: 0, reason: reason, updatedAt: serverTimestamp() });
      batch.update(doc(db, 'tracking', id), { stage: 0, reason: reason });
      await batch.commit();
      toast(id + ' → Disapproved');

      // Update existing notification to disapproved
      try {
        var notifSnap = await getDocs(query(
          collection(db, 'notifications'),
          where('userId', '==', r.rid),
          where('requestId', '==', id)
        ));
        if (!notifSnap.empty) {
          await updateDoc(notifSnap.docs[0].ref, {
            title: 'Request Disapproved',
            message: 'Your request for ' + r.service + ' (Ref: ' + id + ') has been disapproved. Reason: ' + reason,
            read: false,
            createdAt: serverTimestamp()
          });
        } else {
          await setDoc(doc(db, 'notifications', r.rid + '_' + Date.now()), {
            userId: r.rid,
            title: 'Request Disapproved',
            message: 'Your request for ' + r.service + ' (Ref: ' + id + ') has been disapproved. Reason: ' + reason,
            requestId: id,
            read: false,
            createdAt: serverTimestamp()
          });
        }
      } catch (e) { console.error('Disapproval notification failed:', e); }

      // Fetch the updated request to ensure the modal shows the latest data
      var updatedSnap = await getDoc(doc(db, 'requests', id));
      if (updatedSnap.exists()) {
        var updatedData = updatedSnap.data();
        var updatedRequest = {
          id: id,
          rid: updatedData.uid,
          residentName: updatedData.residentName,
          precinct: updatedData.precinct,
          address: updatedData.address,
          service: updatedData.service || '',
          purpose: updatedData.purpose || '',
          extra: updatedData.extra || '',
          stage: updatedData.stage !== undefined ? +updatedData.stage : 1,
          reason: updatedData.reason || '',
          date: updatedData.createdAt && updatedData.createdAt.toDate ? updatedData.createdAt.toDate() : new Date()
        };
        // Update the local requests array with the fresh data
        var idx = requests.findIndex(function(req) { return req.id === id; });
        if (idx !== -1) {
          requests[idx] = updatedRequest;
        }
        // Refresh the modal if it's open
        if ($('#adModal').hasClass('open') && detailId === id) {
          openDetail(id);
        }
      }

      try {
        var res = resOf(r);
        var userSnap = await getDoc(doc(db, 'users', r.rid));
        var userData = userSnap.exists() ? userSnap.data() : {};
        var email = userData.email || null;
        var phone = userData.phone || null;

        // Add in-app notification for all users
        await setDoc(doc(db, 'notifications', r.rid + '_' + Date.now()), {
          userId: r.rid,
          title: 'Request Disapproved',
          message: 'Your request for ' + r.service + ' (Ref: ' + id + ') has been disapproved. Reason: ' + reason,
          requestId: id,
          read: false,
          createdAt: serverTimestamp()
        });

        // Send email notification for users with email
        if (email) {
          await sendDisapproved({ toEmail: email, toName: res.name, refNumber: id, service: r.service, reason: reason });
        }
      } catch (e) { console.error('Disapproval notification failed:', e); }
    } catch (err) {
      console.error('Disapprove failed:', err);
      toast('Could not disapprove the request. Please try again.');
    }
  }

  // Generate PDF Report
  $(document).on('click', '#adGenerateReport', function() {
    var { jsPDF } = window.jspdf;
    var doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    var now = new Date();
    var currentMonth = now.getMonth();
    var currentYear = now.getFullYear();
    var monthName = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    var pageW = doc.internal.pageSize.width;
    var pageH = doc.internal.pageSize.height;

    // Filter requests for current month only (only completed/released requests)
    var monthRequests = $.grep(requests, function(r) {
      var d = r.date instanceof Date ? r.date : new Date(r.date);
      return d.getMonth() === currentMonth && d.getFullYear() === currentYear && r.stage === 5;
    });

    // Count per service
    var counts = {};
    $.each(serviceNames, function(_, n) {
      counts[n] = { total: 0 };
    });
    $.each(monthRequests, function(_, r) {
      if (!counts[r.service]) return;
      counts[r.service].total++;
    });

    var grandTotal = 0;
    $.each(serviceNames, function(_, n) {
      grandTotal += counts[n].total;
    });

    // ── Top border line ──
    doc.setFillColor(224, 170, 12);
    doc.rect(0, 0, pageW, 3, 'F');

    // ── Logo ──
    if (typeof LOGO_BASE64 !== 'undefined') {
      doc.addImage(LOGO_BASE64, 'PNG', 14, 8, 22, 22);
    }

    // ── Header text ──
    doc.setTextColor(22, 101, 52);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('BARANGAY SAN JOSE', 40, 15);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(80, 80, 80);
    doc.text('City of Biñan, Laguna', 40, 21);
    doc.text('LokaLink E-Services Portal', 40, 27);

    // ── Divider ──
    doc.setDrawColor(22, 101, 52);
    doc.setLineWidth(0.5);
    doc.line(14, 33, pageW - 14, 33);

    // ── Report Title ──
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(22, 101, 52);
    doc.text('MONTHLY DOCUMENT REQUESTS REPORT', pageW / 2, 41, { align: 'center' });

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(80, 80, 80);
    doc.text('Period: ' + monthName, pageW / 2, 48, { align: 'center' });

    // ── Divider 2 ──
    doc.setDrawColor(220, 220, 220);
    doc.setLineWidth(0.3);
    doc.line(14, 52, pageW - 14, 52);

    // ── Table ──
    var tableData = [];
    $.each(serviceNames, function(_, n) {
      var c = counts[n];
      tableData.push([n, c.total]);
    });

    doc.autoTable({
      startY: 56,
      head: [['Document / Service', 'Total']],
      body: tableData,
      foot: [['GRAND TOTAL', grandTotal]],
      headStyles: {
        fillColor: [22, 101, 52],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 10,
        halign: 'center',
        cellPadding: 5,
        overflow: 'hidden'
      },
      footStyles: {
        fillColor: [22, 101, 52],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 10,
        halign: 'left',
        cellPadding: 5
      },
      bodyStyles: { fontSize: 10, cellPadding: 5 },
      columnStyles: {
        0: { cellWidth: 150, halign: 'left' },
        1: { cellWidth: 32, halign: 'center' }
      },
      didParseCell: function(data) {
        if (data.section === 'foot' && data.column.index === 1) {
          data.cell.styles.halign = 'center';
        }
      },
      alternateRowStyles: { fillColor: [245, 250, 245] },
      margin: { left: 14, right: 14 },
      showFoot: 'lastPage'
    });

    // ── Signature lines ──
    var sigY = doc.lastAutoTable.finalY + 24;
    // Left - Secretary
    doc.setDrawColor(180, 180, 180);
    doc.setLineWidth(0.3);
    doc.line(14, sigY, 88, sigY);
    doc.setFontSize(9);
    doc.setTextColor(60, 60, 60);
    doc.setFont('helvetica', 'bold');
    doc.text('Barangay Secretary', 51, sigY + 5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(120, 120, 120);
    doc.text('Barangay San Jose, City of Biñan', 51, sigY + 10, { align: 'center' });

    // Right - Captain
    doc.setDrawColor(180, 180, 180);
    doc.line(pageW - 88, sigY, pageW - 14, sigY);
    doc.setFontSize(9);
    doc.setTextColor(60, 60, 60);
    doc.setFont('helvetica', 'bold');
    doc.text('Barangay Captain', pageW - 51, sigY + 5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(120, 120, 120);
    doc.text('Barangay San Jose, City of Biñan', pageW - 51, sigY + 10, { align: 'center' });

    // ── Bottom border ──
    doc.setFillColor(22, 101, 52);
    doc.rect(0, pageH - 10, pageW, 10, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text('LokaLink E-Services · Barangay San Jose · City of Biñan, Laguna', pageW / 2, pageH - 4, { align: 'center' });

    doc.save('LokaLink-Report-' + monthName.replace(' ', '-') + '.pdf');
    toast('PDF report for ' + monthName + ' downloaded!');
  });

  // Edit Resident - close
  $(document).on('click', '#adEditResidentModal .ovl-close, #adEditResidentModal .m-close', function() {
    $('#adEditResidentModal').removeClass('open').attr('aria-hidden', 'true');
    $('body').css('overflow', '');
  });

  // Edit Resident - open
  $(document).on('click', '[data-edit-resident]', async function() {
    var id = $(this).data('edit-resident');
    try {
      var snap = await getDoc(doc(db, 'users', id));
      if (!snap.exists()) return toast('Resident not found.');
      var d = snap.data();
      $('#adEditResidentId').val(id);
      $('#adEditFirst').val(d.firstName || '');
      $('#adEditLast').val(d.lastName || '');
      $('#adEditPrecinct').val(d.precinct || '');
      $('#adEditBirth').val(d.birthdate || '');
      $('#adEditSex').val(d.sex || '');
      $('#adEditAddress').val(d.address || '');
      $('#adEditErr').text('');
      $('#adEditResidentModal').addClass('open').attr('aria-hidden', 'false');
      $('body').css('overflow', 'hidden');
    } catch(e) {
      console.error(e);
      toast('Could not load resident data.');
    }
  });

  $('#adEditResidentForm').on('submit', async function(e) {
    e.preventDefault();
    var id = $('#adEditResidentId').val();
    var first = $.trim($('#adEditFirst').val());
    var last = $.trim($('#adEditLast').val());
    var precinct = $.trim($('#adEditPrecinct').val());
    var birth = $('#adEditBirth').val();
    var sex = $('#adEditSex').val();
    var address = $.trim($('#adEditAddress').val());

    if (!first || !last) return $('#adEditErr').text('Enter first and last name.');
    if (!precinct) return $('#adEditErr').text('Enter precinct number.');
    if (!address) return $('#adEditErr').text('Enter address.');

    var $btn = $(this).find('[type="submit"]').prop('disabled', true).text('Saving...');
    try {
      await updateDoc(doc(db, 'users', id), {
        firstName: first,
        lastName: last,
        fullName: first + ' ' + last,
        precinct: precinct,
        birthdate: birth,
        sex: sex,
        address: address
      });
      toast('Resident profile updated!');
      $('#adEditResidentModal').removeClass('open').attr('aria-hidden', 'true');
      $('body').css('overflow', '');
    } catch(e) {
      console.error(e);
      $('#adEditErr').text('Could not save changes. Please try again.');
    } finally {
      $btn.prop('disabled', false).text('Save Changes');
    }
  });

  // Disable/Enable Resident
  $(document).on('click', '[data-toggle-resident]', async function() {
    var id = $(this).data('toggle-resident');
    var name = $(this).data('name');
    var isDisabled = $(this).data('disabled') === true || $(this).data('disabled') === 'true';
    var action = isDisabled ? 'enable' : 'disable';
    if (!confirm('Are you sure you want to ' + action + ' the account of ' + name + '?')) return;
    try {
      await updateDoc(doc(db, 'users', id), {
        accountStatus: isDisabled ? 'verified' : 'disabled',
        isActive: isDisabled ? true : false
      });
      toast(name + '\'s account has been ' + action + 'd.');
    } catch(e) {
      console.error(e);
      toast('Could not ' + action + ' account. Please try again.');
    }
  });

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

    // Fetch resident photo first
    getDoc(doc(db, 'users', r.rid)).then(function(userSnap) {
      var photoURL = userSnap.exists() ? userSnap.data().photoURL : null;

      var photoHtml = photoURL
        ? '<div style="text-align:center;margin-bottom:16px">' +
          '<img src="' + photoURL + '" style="width:90px;height:90px;object-fit:cover;border-radius:50%;border:3px solid var(--green-700);display:inline-block">' +
          '<p style="font-size:11px;font-weight:700;color:var(--muted);margin-top:8px;letter-spacing:.08em">RESIDENT PHOTO</p>' +
          '</div>'
        : '<div style="text-align:center;margin-bottom:16px">' +
          '<div style="width:90px;height:90px;border-radius:50%;background:#fde8e8;border:3px solid #e2b4ae;display:grid;place-items:center;margin:0 auto;font-size:32px;color:#b42318">' +
          '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg></div>' +
          '<p style="font-size:11px;font-weight:700;color:#b42318;margin-top:8px;letter-spacing:.08em">NO PHOTO UPLOADED</p>' +
          '</div>';

      var html = '<div class="ad-modal-grid"><div>' + photoHtml +
        '<div class="summary" style="margin-top:0">' +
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
      var noPhoto = !photoURL;

      html += '</div></div>';

      if (noPhoto && r.stage >= 1 && r.stage <= 4) {
        html += '<div style="background:#fde8e8;border:1px solid #fcc;border-radius:12px;padding:12px 16px;margin-top:16px;font-size:12.5px;color:#b42318;font-weight:600;display:flex;align-items:center;gap:8px">' +
          '<svg viewBox="0 0 24 24" style="font-size:16px;flex-shrink:0"><circle cx="12" cy="12" r="9"/><path d="M12 7v5M12 16v.5"/></svg>' +
          'This resident has not uploaded a photo. Verify identity before approving.' +
          '</div>';
      }

      html += '<div class="ad-detail-foot"><button class="ad-btn ghost" id="adClose">Close</button>' +
        (!isInactive && next ? '<button class="ad-btn"' + (noPhoto ? ' disabled title="Resident has no photo uploaded"' : '') + ' data-advance="' + r.id + '">' + next + '</button>' : '') +
        (!isInactive && r.stage >= 1 && r.stage <= 2 ? '<button class="ad-btn danger" data-disapprove="' + r.id + '">Disapprove</button>' : '') +
        '</div>';

      $('#adMRef').text(r.id);
      $('#adMTitle').text(r.service);
      $('#adMBody').html(html);
      openOvl();
    }).catch(function() {
      $('#adMRef').text(r.id);
      $('#adMTitle').text(r.service);
      openOvl();
    });
  }

  $(document).on('click', '[data-view-req]', function () { openDetail($(this).data('view-req')); });
  $(document).on('click', '#adClose, .ovl-close', closeOvl);
  $('#adModal').on('mousedown', function (e) { if (e.target === this) closeOvl(); });
  $(document).on('keydown', function (e) { if (e.key === 'Escape') closeOvl(); });
});
