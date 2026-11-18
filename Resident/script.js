import { auth, db, isFirebaseConfigured } from "../firebase.js";
import { sendRequestConfirmation } from "../brevo.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import {
  doc,
  setDoc,
  getDoc,
  serverTimestamp,
  writeBatch
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

$(function () {
  var arrow = '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  var services = [
    { title: 'Barangay Clearance', desc: 'For employment, IDs, banking, and legal transactions.', cls: 'c-green',
      icon: '<path d="M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>' },
    { title: 'Certificate of Residency', desc: 'Official proof of residence and good moral character.', cls: 'c-lime',
      icon: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-6h6v6"/>' },
    { title: 'Certificate of Indigency', desc: 'For medical, DSWD, scholarship, and legal assistance.', cls: 'c-yellow',
      icon: '<path d="M12 21s-8-4.9-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.100-8 11-8 11z"/>' },
    { title: 'First Time Job Seeker', desc: 'RA 11261 certificate for first-time employment.', cls: 'c-orange',
      icon: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>' },
    { title: 'Certificate of Cohabitation', desc: 'Katibayan ng pagsasama for cohabiting partners.', cls: 'c-teal',
      icon: '<circle cx="9" cy="8" r="3.5"/><path d="M2 21c0-3.600 3.100-6 7-6s7 2.400 7 6"/><path d="M16 4.500a3.500 3.500 0 0 1 0 7M18 15c2.400.800 4 2.600 4 6"/>' },
    { title: 'Business Clearance', desc: 'Barangay clearance for new or renewing businesses.', cls: 'c-green',
      icon: '<path d="M4 9 5.500 4h13L20 9z"/><path d="M5 9v11h14V9"/><path d="M10 20v-5h4v5"/>' }
  ];

  var steps = [
    { t: 'Register an account', d: 'Create your verified resident profile using your address and precinct details.' },
    { t: 'Choose & submit', d: 'Select a service, complete your details, and attach the requirements.' },
    { t: 'We verify', d: 'Barangay personnel review your profile, precinct, and submitted details.' },
    { t: 'Pick it up', d: 'Get notified when your signed document is ready at the release window.' }
  ];

  // Render service cards
  $.each(services, function (i, s) {
    var n = ('0' + (i + 1)).slice(-2);
    $('#serviceGrid').append(
      '<article class="card" data-id="' + i + '" data-title="' + s.title + '">' +
        '<span class="num">' + n + '</span>' +
        '<div class="ico ' + s.cls + '"><svg viewBox="0 0 24 24">' + s.icon + '</svg></div>' +
        '<h3>' + s.title + '</h3><p>' + s.desc + '</p>' +
        '<div class="foot"><a href="#" class="apply">Apply ' + arrow + '</a></div>' +
      '</article>'
    );
  });

  // Render steps
  $.each(steps, function (i, s) {
    $('#steps').append(
      '<div class="step"><div class="n">0' + (i + 1) + '</div><h4>' + s.t + '</h4><span>' + s.d + '</span></div>'
    );
  });

  // Toast helper
  var toastTimer;
  function toast(msg) {
    var $t = $('#toast').text(msg).addClass('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $t.removeClass('show'); }, 2400);
  }

  /* ---------- Request modal (3 steps, all 6 services) ---------- */
  // Same order as the `services` array above
  var meta = [
    { extra: null,
      purposes: ['Local employment', 'Government ID application', 'School or scholarship', 'Medical assistance', 'Other legal purpose'] },
    { extra: null,
      purposes: ['Local employment', 'Government ID application', 'School or scholarship', 'Bank or financial transaction', 'Other legal purpose'] },
    { extra: null,
      purposes: ['Medical assistance', 'DSWD assistance', 'Scholarship application', 'Legal assistance', 'Other legal purpose'] },
    { extra: null,
      purposes: ['Private employment', 'Government employment', 'Government ID application', 'Other (first-time employment)'] },
    { extra: { label: "Partner's full name", placeholder: 'Enter your partner\'s full name' },
      purposes: ['Insurance or benefits', 'School requirement', 'Visa or travel', 'Other legal purpose'] },
    { extra: { label: 'Business name', placeholder: 'Enter your business name' },
      purposes: ['New business permit', 'Business renewal', 'Change of business address', 'Other legal purpose'] }
  ];
  var profile = { name: '', precinct: '', address: '' };
  var st = null;

  function esc(v) { return $('<div>').text(v).html(); }

  function openModal(i) {
    if (!user) { toast('Please sign in or register to request a document.'); openOvl('#signinModal'); return; }
    if (user.role === 'admin') { toast('Admin accounts cannot request documents. Please use the Admin portal.'); return; }
    if (!auth.currentUser.emailVerified) {
      auth.currentUser.reload().then(function () { return auth.currentUser.getIdToken(true); }).then(function () {
        if (auth.currentUser.emailVerified) openModal(i);
        else toast('Please verify your email first. We sent a link to ' + auth.currentUser.email + '.');
      }).catch(function (e) { console.error(e); toast('Could not check your email verification. Try again.'); });
      return;
    }
    // Always start at step 2 (details) since the service is already chosen from the card
    st = { step: 2, sel: (i !== null && i !== undefined) ? i : 0, purpose: '', extra: '', agree: false, done: false };
    render();
    $('#modal').addClass('open').attr('aria-hidden', 'false');
    $('body').css('overflow', 'hidden');
  }
  function closeModal() {
    $('#modal').removeClass('open').attr('aria-hidden', 'true');
    $('body').css('overflow', '');
  }

  function canContinue() {
    var m = meta[st.sel];
    if (st.step === 1) return st.sel !== null;
    if (st.step === 2) return !!st.purpose && (!m.extra || $.trim(st.extra) !== '');
    return st.agree;
  }
  function refreshNext() { $('#mNext').prop('disabled', !canContinue()); }

  function render() {
    var m = meta[st.sel], s = services[st.sel], html = '';

    $('#mStep').text(st.done ? 'SUBMITTED' : 'STEP ' + (st.step - 1) + ' OF 2');
    $('#mProg i').each(function (k) { $(this).toggleClass('on', st.done || k < (st.step - 1)); });
    $('#mFoot').toggle(!st.done);
    $('#mBack').text(st.step === 2 ? 'Cancel' : 'Back');
    $('#mNext').html((st.step === 3 ? 'Submit request ' : 'Continue ') + arrow);

    if (st.done) {
      html = '<div class="done"><div class="tick"><svg viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg></div>' +
        '<h4>Request submitted</h4>' +
        '<p>Your request for <b>' + esc(s.title) + '</b> is now with barangay personnel. You can follow its progress with the reference number below.</p>' +
        '<div class="ref">' + st.ref + '</div><br>' +
        '<button class="m-next" id="mTrack" style="margin:26px auto 0">Track my request ' + arrow + '</button></div>';
    } else if (st.step === 1) {
      html = '<h4>Choose a service</h4><p class="sub">All listed barangay documents are free of charge.</p><div class="opts">';
      $.each(services, function (i, sv) {
        html += '<button class="opt' + (i === st.sel ? ' sel' : '') + '" data-i="' + i + '">' +
          '<span class="ico ' + sv.cls + '"><svg viewBox="0 0 24 24">' + sv.icon + '</svg></span>' + sv.title + '</button>';
      });
      html += '</div>';
    } else if (st.step === 2) {
      html = '<h4>' + esc(services[st.sel].title) + '</h4><p class="sub">Review your verified profile and tell us what the document is for.</p>' +
        '<div class="row2"><div class="field"><label>Full name</label><input readonly value="' + esc(profile.name) + '"></div>' +
        '<div class="field"><label>Precinct number</label><input readonly value="' + esc(profile.precinct) + '"></div></div>' +
        '<div class="field"><label>Residential address</label><input readonly value="' + esc(profile.address) + '"></div>';
      if (m.extra) {
        html += '<div class="field"><label>' + m.extra.label + '</label><input id="fExtra" placeholder="' + esc(m.extra.placeholder) + '" value="' + esc(st.extra) + '"></div>';
      }
      html += '<div class="field"><label>Purpose of request</label><select id="fPurpose"><option value="">Select a purpose</option>';
      $.each(m.purposes, function (_, p) {
        html += '<option' + (p === st.purpose ? ' selected' : '') + '>' + p + '</option>';
      });
      html += '</select></div>';
    } else {
      html = '<h4>Review your request</h4><p class="sub">Please confirm that these details are correct before submitting.</p><div class="summary">' +
        '<div><b>Document</b>' + esc(s.title) + '</div>' +
        '<div><b>Resident</b>' + esc(profile.name) + '</div>' +
        '<div><b>Precinct</b>' + esc(profile.precinct) + '</div>' +
        '<div><b>Address</b>' + esc(profile.address) + '</div>' +
        (m.extra ? '<div><b>' + m.extra.label.replace("'s full name", '') + '</b>' + esc(st.extra) + '</div>' : '') +
        '<div><b>Purpose</b>' + esc(st.purpose) + '</div>' +
        '<div><b>Fee</b>FREE</div></div>' +
        '<label class="agree"><input type="checkbox" id="fAgree"' + (st.agree ? ' checked' : '') + '> I confirm that the information above is true and may be verified against barangay records.</label>';
    }
    $('#mBody').html(html).scrollTop(0);
    refreshNext();
  }

  // Open from cards, Apply links and the hero button
  $('#serviceGrid').on('click', '.card', function (e) {
    e.preventDefault();
    openModal(+$(this).data('id'));
  });
  $('.open-modal').on('click', function (e) {
    e.preventDefault();
    $('html, body').animate({ scrollTop: $('#services').offset().top - 77 }, 500);
  });

  // Step 1: pick a service
  $('#mBody').on('click', '.opt', function () {
    var i = +$(this).data('i');
    if (i !== st.sel) { st.sel = i; st.purpose = ''; st.extra = ''; }
    $('.opt').removeClass('sel'); $(this).addClass('sel');
    refreshNext();
  });
  // Step 2 / 3 inputs
  $('#mBody').on('change', '#fPurpose', function () { st.purpose = $(this).val(); refreshNext(); });
  $('#mBody').on('input', '#fExtra', function () { st.extra = $(this).val(); refreshNext(); });
  $('#mBody').on('change', '#fAgree', function () { st.agree = this.checked; refreshNext(); });

  // Navigation
  function newRef() {
    var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', b = crypto.getRandomValues(new Uint8Array(8)), s = '';
    for (var i = 0; i < 8; i++) s += a[b[i] % a.length];
    return 'LL-' + new Date().getFullYear() + '-' + s;
  }
  $('#mNext').on('click', async function () {
    if (!canContinue()) return;
    if (st.step < 3) { st.step++; render(); return; }
    var $btn = $(this).prop('disabled', true);
    try {
      var ref;
      for (var tries = 0; ; tries++) {
        ref = newRef();
        try {
          var batch = writeBatch(db);
          batch.set(doc(db, 'requests', ref), {
            ref: ref, uid: user.uid, residentName: profile.name, precinct: profile.precinct, address: profile.address,
            service: services[st.sel].title, purpose: st.purpose, extra: st.extra || '', stage: 1,
            createdAt: serverTimestamp(), updatedAt: serverTimestamp()
          });
          // Public tracker copy: only the service name and status, never personal details.
          batch.set(doc(db, 'tracking', ref), { ref: ref, service: services[st.sel].title, stage: 1, createdAt: serverTimestamp() });
          await batch.commit();
          break;
        } catch (e) {
          if (tries >= 2 || e.code !== 'permission-denied') throw e; // permission-denied here = reference already taken, retry
        }
      }
      st.ref = ref; st.done = true; render();
      // Send confirmation email with tracking number
      try {
        await sendRequestConfirmation({
          toEmail: user.email,
          toName: profile.name,
          refNumber: ref,
          service: services[st.sel].title
        });
      } catch (e) { console.error('Email notification failed:', e); }
    } catch (error) {
      console.error('Request submit error:', error);
      toast('Could not submit your request. Please try again.');
      refreshNext();
    }
  });
  $('#mBack').on('click', function () {
    if (st.step === 2) closeModal(); else { st.step--; render(); }
  });
  $('#mBody').on('click', '#mTrack', function () {
    closeModal();
    openTrack(st.ref);
  });

  // Close: X button, backdrop click, Esc
  $('#mClose').on('click', closeModal);
  $('#modal').on('mousedown', function (e) { if (e.target === this) closeModal(); });
  $(document).on('keydown', function (e) { if (e.key === 'Escape') closeModal(); });

  /* ---------- Track / Sign in / Register popups ---------- */
  function openOvl(sel) {
    closeOvl();
    $(sel).addClass('open').attr('aria-hidden', 'false');
    $('body').css('overflow', 'hidden');
  }
  function closeOvl() {
    $('.ovl').removeClass('open').attr('aria-hidden', 'true');
    if (!$('#modal').hasClass('open')) $('body').css('overflow', '');
  }
  $('.ovl-close').on('click', closeOvl);
  $('.ovl').on('mousedown', function (e) { if (e.target === this) closeOvl(); });
  $(document).on('keydown', function (e) { if (e.key === 'Escape') closeOvl(); });

  // Openers
  $(document).on('click', '.signin, .to-signin', function (e) { e.preventDefault(); openOvl('#signinModal'); $('#siEmail').focus(); });
  $(document).on('click', '.btn-register, .to-register', function (e) { e.preventDefault(); openOvl('#registerModal'); $('#rgFirst').focus(); });
  $('.open-track').on('click', function (e) { e.preventDefault(); openTrack(''); });
  $('#rgBirth').attr('max', new Date().toISOString().split('T')[0]);

  // Tracker
  var stages = [
    { t: 'Submitted', d: '' },
    { t: 'Under review', d: 'Your resident details are being verified.' },
    { t: 'Approved', d: 'Your request was approved by barangay personnel.' },
    { t: 'Ready for pickup', d: 'Your signed document is ready at the release window.' },
    { t: 'Released', d: 'The document was released to the resident.' }
  ];

  function fmtDate(t) {
    return t.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) + ' · ' +
           t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  async function checkStatus() {
    var ref = $.trim($('#trRef').val()).toUpperCase(), r = null, html = '';
    if (!ref) {
      html = '<p class="err">Enter your reference number, for example LL-2026-K7M4P2XQ.</p>';
    } else {
      if (/^LL-\d{4}-[A-Z2-9]{8}$/.test(ref) && isFirebaseConfigured) {
        $('#trResult').html('<p class="hint" style="margin-top:20px">Checking status…</p>');
        try {
          var snap = await getDoc(doc(db, 'tracking', ref));
          if (snap.exists()) {
            var d = snap.data();
            r = { title: d.service, stage: Math.min(Math.max(+d.stage || 1, 1), 5),
                  date: fmtDate(d.createdAt && d.createdAt.toDate ? d.createdAt.toDate() : new Date()) };
          }
        } catch (error) {
          console.error('Tracker error:', error);
          $('#trResult').html('<p class="err">Unable to check the status right now. Please try again.</p>');
          return;
        }
      }
      if (!r) {
        html = '<p class="err">No request found for ' + esc(ref) + '. Check the reference number and try again.</p>';
      } else {
        html = '<div class="t-card"><div><small>' + esc(r.title) + '</small><strong>' + esc(ref) + '</strong></div>' +
          '<span class="chip' + (r.stage >= 4 ? ' ok' : '') + '">' + stages[r.stage - 1].t + '</span></div><div class="tl">';
        $.each(stages, function (i, sv) {
          var n = i + 1, cls = n < r.stage ? 'done' : (n === r.stage ? 'cur' : 'pend'), desc;
          if (n === 1) desc = 'Received on ' + r.date;
          else desc = n <= r.stage ? sv.d : 'Waiting for the previous step.';
          html += '<div class="tl-i ' + cls + '"><div class="dot">' +
            (cls === 'done' ? '<svg viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg>' : n) +
            '</div><div><h5>' + sv.t + '</h5><p>' + esc(desc) + '</p></div></div>';
        });
        html += '</div>';
      }
    }
    $('#trResult').html(html);
  }
  function openTrack(ref) {
    openOvl('#trackModal');
    $('#trRef').val(ref || '');
    if (ref) checkStatus(); else $('#trResult').empty();
  }
  $('#trackForm').on('submit', function (e) { e.preventDefault(); checkStatus(); });

  /* ---------- Firebase Authentication, resident profile, logout, forgot password ---------- */
  var user = null;

  function initials(n) {
    var p = $.trim(n || '').split(/\s+/);
    return ((p[0] || '').charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase() || 'U';
  }

  function setUser(u) {
    user = u;
    profile.name = u ? (u.name || u.email || 'Resident') : '';
    profile.precinct = u && u.precinct ? u.precinct : '';
    profile.address = u && u.address ? u.address : '';

    $('#header').toggleClass('logged-in', !!u);
    $('#userAv').text(u ? initials(profile.name) : '');
    $('#userName').text(u ? profile.name.split(' ')[0] : '');
  }

  async function loadResidentProfile(firebaseUser) {
    const profileRef = doc(db, "users", firebaseUser.uid);
    const profileSnap = await getDoc(profileRef);
    const data = profileSnap.exists() ? profileSnap.data() : {};

    setUser({
      uid: firebaseUser.uid,
      email: firebaseUser.email || '',
      name: data.fullName || firebaseUser.displayName || (firebaseUser.email || 'Resident').split('@')[0],
      precinct: data.precinct || '',
      address: data.address || '',
      role: data.role || 'resident'
    });
  }

  onAuthStateChanged(auth, async function (firebaseUser) {
    if (!firebaseUser) {
      setUser(null);
      return;
    }
    try {
      await loadResidentProfile(firebaseUser);
    } catch (error) {
      console.error("Could not load resident profile:", error);
      setUser({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        name: firebaseUser.displayName || 'Resident',
        precinct: '',
        address: ''
      });
    }
  });

  $('#logoutBtn').on('click', async function () {
    try {
      await signOut(auth);
      closeModal();
      closeOvl();
      toast('You have been logged out.');
    } catch (error) {
      toast('Unable to log out. Please try again.');
      console.error(error);
    }
  });

  $('.to-forgot').on('click', function (e) {
    e.preventDefault();
    var typed = $('#siEmail').val();
    openOvl('#forgotModal');
    $('#fpEmail').val(typed).prop('disabled', false);
    $('#fpErr, #fpMsg').text('');
    $('#fpSendCode').prop('disabled', false).text('Send reset link');
    $('#fpEmail').focus();
  });

  // Firebase sends a secure password-reset link; the browser never handles the password itself.
  $('#fpSendCode').off('click').on('click', async function () {
    var email = $.trim($('#fpEmail').val()).toLowerCase();
    $('#fpErr').text('');
    $('#fpMsg').text('');
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      $('#fpErr').text('Enter a valid email address.');
      return;
    }
    if (!isFirebaseConfigured) { $('#fpErr').text('Firebase is not configured yet. Add your project settings to firebase.js.'); return; }

    var $btn = $(this);
    $btn.prop('disabled', true).text('Sending...');
    try {
      await sendPasswordResetEmail(auth, email);
      $('#fpMsg').text('If an account exists for this email, Firebase will send a password reset link. Check your inbox.');
      $btn.text('Link requested ✓');
    } catch (error) {
      console.error("Password reset error:", error);
      $('#fpErr').text(error.code === 'auth/invalid-email'
        ? 'Enter a valid email address.'
        : 'Unable to send the reset email. Please check the address and try again.');
      $btn.prop('disabled', false).text('Send reset link');
    }
  });

  // The reset email link is handled by Firebase's hosted password-reset flow.
  $('#forgotForm').off('submit').on('submit', function (e) {
    e.preventDefault();
    $('#fpSendCode').trigger('click');
  });

  // Sign in with Firebase Authentication.
  $('#signinForm').on('submit', async function (e) {
    e.preventDefault();
    var email = $.trim($('#siEmail').val()).toLowerCase();
    var pass = $('#siPass').val();

    if (!/^\S+@\S+\.\S+$/.test(email)) return $('#siErr').text('Enter a valid email address.');
    if (!pass) return $('#siErr').text('Enter your password.');
    if (!isFirebaseConfigured) return $('#siErr').text('Firebase is not configured yet. Add your project settings to firebase.js.');

    var $submit = $(this).find('[type="submit"]').first();
    $submit.prop('disabled', true);
    $('#siErr').text('');

    try {
      const credential = await signInWithEmailAndPassword(auth, email, pass);

      // Check role before allowing login
      const profileSnap = await getDoc(doc(db, "users", credential.user.uid));
      const role = profileSnap.exists() ? profileSnap.data().role : 'resident';
      if (role === 'admin') {
        await signOut(auth);
        $('#siErr').text('Admin accounts must log in via the Admin portal.');
        return;
      }

      await loadResidentProfile(credential.user);
      this.reset();
      closeOvl();
      toast('Welcome back, ' + profile.name.split(' ')[0] + '!');
    } catch (error) {
      console.error("Sign-in error:", error);
      var message = 'Unable to sign in. Please check your email and password.';
      if (error.code === 'auth/user-not-found' || error.code === 'auth/invalid-credential' ||
          error.code === 'auth/wrong-password') {
        message = 'Incorrect email or password.';
      } else if (error.code === 'auth/too-many-requests') {
        message = 'Too many attempts. Please try again later.';
      }
      $('#siErr').text(message);
    } finally {
      $submit.prop('disabled', false);
    }
  });

  // Register the resident in Firebase Authentication, then save their profile in Firestore.
  $('#registerForm').on('submit', async function (e) {
    e.preventDefault();
    var form = this;
    var f = {
      first:    $.trim($('#rgFirst').val()),
      last:     $.trim($('#rgLast').val()),
      precinct: $.trim($('#rgPrecinct').val()),
      birth:    $('#rgBirth').val(),
      sex:      $('#rgSex').val(),
      address:  $.trim($('#rgAddress').val()),
      email:    $.trim($('#rgEmail').val()).toLowerCase(),
      pass:     $('#rgPass').val(),
      confirm:  $('#rgConfirm').val()
    }, msg = '';

    if (!f.first || !f.last)       msg = 'Enter your first and last name.';
    else if (!f.precinct)          msg = 'Enter your precinct number.';
    else if (!f.birth)             msg = 'Enter your birthday.';
    else if (!f.sex)               msg = 'Select your sex.';
    else if (!f.address)           msg = 'Enter your complete barangay address.';
    else if (!f.email)             msg = 'Enter your email address.';
    else if (!/^\S+@\S+\.\S+$/.test(f.email)) msg = 'Enter a valid email address.';
    else if (!f.pass)              msg = 'Enter a password.';
    else if (f.pass.length < 8)    msg = 'Password must be at least 8 characters.';
    else if (f.pass !== f.confirm) msg = 'Passwords do not match. Please re-enter.';

    if (!msg && !isFirebaseConfigured) msg = 'Firebase is not configured yet. Add your project settings to firebase.js.';
    $('#rgErr').text(msg);
    if (msg) return;

    var $submit = $(form).find('[type="submit"]').first();
    $submit.prop('disabled', true);
    $('#rgErr').text('');

    try {
      const credential = await createUserWithEmailAndPassword(auth, f.email, f.pass);
      const fullName = f.first + ' ' + f.last;

      await updateProfile(credential.user, { displayName: fullName });
      try { await sendEmailVerification(credential.user); } catch (e) { console.error('Verification email failed:', e); }

      await setDoc(doc(db, "users", credential.user.uid), {
        uid: credential.user.uid,
        fullName: fullName,
        firstName: f.first,
        lastName: f.last,
        email: f.email,
        precinct: f.precinct,
        birthdate: f.birth,
        sex: f.sex,
        address: f.address,
        role: "resident",
        accountStatus: "pending_verification",
        isActive: true,
        createdAt: serverTimestamp()
      });

      await loadResidentProfile(credential.user);
      form.reset();

      var $form = $(form);
      $form.hide();
      var $success = $('<div class="done" style="padding:10px 0 0">' +
        '<div class="tick"><svg viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg></div>' +
        '<h4>Account created!</h4>' +
        '<p>Welcome to LokaLink, <b>' + esc(f.first) + '</b>. Your resident profile has been saved.</p>' +
        '<button class="btn-full rg-done" type="button" style="max-width:260px;margin:24px auto 0">Get started ' +
          '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>' +
        '</div>');
      $form.parent().append($success);

      $(document).off('click.firebaseRegister', '.rg-done').on('click.firebaseRegister', '.rg-done', function () {
        $success.remove();
        $form.show();
        closeOvl();
        toast('Welcome to LokaLink, ' + f.first + '!');
      });
    } catch (error) {
      console.error("Registration error:", error);
      var message = 'Unable to create your account. Please try again.';
      if (error.code === 'auth/email-already-in-use') message = 'An account with that email already exists. Try signing in instead.';
      else if (error.code === 'auth/invalid-email') message = 'Enter a valid email address.';
      else if (error.code === 'auth/weak-password') message = 'Your password is too weak. Use at least 8 characters.';
      else if (error.code === 'permission-denied' || error.code === 'firestore/permission-denied') {
        message = 'Your account was created, but Firestore blocked the profile save. Check your Firestore security rules.';
      }
      $('#rgErr').text(message);
    } finally {
      $submit.prop('disabled', false);
    }
  });

  // Smooth scroll for in-page links
  $('a[href^="#"]').not('[href="#"]').on('click', function (e) {
    var $target = $($(this).attr('href'));
    if ($target.length) {
      e.preventDefault();
      $('html, body').animate({ scrollTop: $target.offset().top - 77 }, 500);
    }
  });

  // Header shadow + active nav link on scroll
  function onScroll() {
    var y = $(window).scrollTop();
    $('#header').toggleClass('scrolled', y > 10);

    var current = 'home';
    $('#home, #services, #track').each(function () {
      if (y + 140 >= $(this).offset().top) current = this.id;
    });
    $('.nav a').removeClass('active').filter('[data-target="' + current + '"]').addClass('active');
  }
  $(window).on('scroll', onScroll);
  onScroll();
});
