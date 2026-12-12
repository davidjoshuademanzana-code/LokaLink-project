import { auth, db, isFirebaseConfigured } from "../firebase.js";
import { initEmailJS } from "../emailjs.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  deleteUser,
  fetchSignInMethodsForEmail
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import {
  doc,
  setDoc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  orderBy,
  serverTimestamp,
  writeBatch,
  updateDoc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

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
  var arrow = '';
  var myRequestsUnsub = null;
  var notificationsUnsub = null;
  var trackingUnsub = null;
  var statusUnsub = null;
  var lastNotifCount = 0;
  var firstNotifLoad = true;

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
    $('#serviceGrid').append(
      '<article class="card" data-id="' + i + '" data-title="' + s.title + '">' +
        '<div class="ico ' + s.cls + '"><svg viewBox="0 0 24 24">' + s.icon + '</svg></div>' +
        '<h3>' + s.title + '</h3><p>' + s.desc + '</p>' +
      '</article>'
    );
  });

  // Render steps
  $.each(steps, function (i, s) {
    $('#steps').append(
      '<div class="step"><h4>' + s.t + '</h4><span>' + s.d + '</span></div>'
    );
  });

  // Toast helper ? type: 'success' | 'error' | 'warning' | 'info'
  var toastTimer;
  function toast(msg, type) {
    var $t = $('#toast');
    $t.text(msg)
      .removeClass('toast-success toast-error toast-warning toast-info')
      .addClass(type ? 'toast-' + type : 'toast-success')
      .addClass('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $t.removeClass('show'); }, 3000);
  }
  // Custom confirm dialog
  function showConfirm(title, msg, onYes, danger) {
    $('#confirmTitle').text(title);
    $('#confirmMsg').text(msg);
    if (danger) $('#confirmYes').css({'background':'#b42318','border-color':'#b42318'});
    else $('#confirmYes').css({'background':'','border-color':''});
    // Open without closing other modals
    $('#confirmModal').addClass('open').attr('aria-hidden','false').removeAttr('inert');
    $('#confirmYes').off('click.confirm').on('click.confirm', function() {
      $('#confirmModal').removeClass('open').attr('aria-hidden','true').attr('inert','');
      onYes();
    });
    $('#confirmNo, #confirmCancel').off('click.confirm').on('click.confirm', function() {
      $('#confirmModal').removeClass('open').attr('aria-hidden','true').attr('inert','');
    });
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

  // Simple auth check - just verify user is logged in
  function isUserLoggedIn() {
    return auth.currentUser !== null && user !== null;
  }

  // Check if user has access to protected features
  async function checkUserAccess() {
    if (!auth.currentUser) return { allowed: false, reason: 'not_authenticated' };
    try {
      const profileSnap = await getDoc(doc(db, "users", auth.currentUser.uid));
      if (!profileSnap.exists()) {
        // Profile doesn't exist yet - allow anyway if user is in memory
        if (user) return { allowed: true, profile: user };
        return { allowed: false, reason: 'no_profile' };
      }
      const data = profileSnap.data();
      if (data.accountStatus === "disabled") {
        await signOut(auth);
        return { allowed: false, reason: 'disabled', message: 'Your account has been disabled. Please contact the barangay office.' };
      }
      if (data.role === "admin") {
        await signOut(auth);
        return { allowed: false, reason: 'admin', message: 'Admin accounts cannot access resident features.' };
      }
      return { allowed: true, profile: data };
    } catch (error) {
      console.error('Access check failed:', error);
      // If user is in memory, allow it anyway
      if (user) return { allowed: true, profile: user };
      return { allowed: false, reason: 'error', message: 'Unable to verify your account status. Please try again.' };
    }
  }

  // Show the centered disabled-account notice (blurred backdrop via .ovl)
  function showAccountDisabled() {
    openOvl('#disabledModal');
  }

  // Real-time watcher: auto sign out if the account gets disabled while the resident is on the site
  function watchAccountStatus(uid) {
    if (statusUnsub) { statusUnsub(); statusUnsub = null; }
    statusUnsub = onSnapshot(doc(db, 'users', uid), function (snap) {
      if (snap.exists() && snap.data().accountStatus === 'disabled') {
        signOut(auth).then(showAccountDisabled).catch(function (e) { console.error('Disabled sign-out failed:', e); });
      }
    }, function (err) { console.error('Account status listener error:', err); });
  }

  function openModal(i) {
    if (!user) { toast('Please sign in or register to request a document.', 'info'); openOvl('#signinModal'); return; }
    if (user.role === 'admin') { toast('Admin accounts cannot request documents. Please use the Admin portal.', 'warning'); return; }
    // Additional check for disabled users
    checkUserAccess().then(function(access) {
      if (!access.allowed) {
        if (access.reason === 'disabled') {
          showAccountDisabled();
        } else if (access.reason === 'admin') {
          openOvl('#signinModal');
          $('#siPassErr').text(access.message).addClass('show');
        }
        return;
      }
      // Skip email verification check - users already verify during registration
      // If needed in future, can add back with: var emailVerifiedAtReg = user && user.emailVerifiedAtRegistration;
      // Always start at step 2 (details) since the service is already chosen from the card
      st = { step: 2, sel: (i !== null && i !== undefined) ? i : 0, purpose: '', extra: '', agree: false, done: false };
      render();
      $('#modal').addClass('open').attr('aria-hidden', 'false').removeAttr('inert');
      $('body').css('overflow', 'hidden');
    });
  }
  function closeModal() {
    $('#modal').removeClass('open').attr('aria-hidden', 'true').attr('inert', '');
    $('body').css('overflow', '');
  }

  function canContinue() {
    var m = meta[st.sel];
    if (st.step === 1) return st.sel !== null;
    if (st.step === 2) {
      var isOther = st.purpose && st.purpose.toLowerCase().indexOf('other') !== -1;
      return !!st.purpose && (!m.extra || $.trim(st.extra) !== '') && (!isOther || $.trim(st.otherPurpose || '') !== '');
    }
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
        '<p>Your request for <b>' + esc(s.title) + '</b> is now with barangay personnel.</p>' +
        '<div style="margin-top:20px"><p style="font-size:11px;font-weight:700;letter-spacing:.12em;color:var(--muted);margin-bottom:8px">TRACKING NUMBER</p>' +
        '<div class="ref">' + st.ref + '</div></div>' +
        '<p style="font-size:13px;color:var(--muted);margin-top:16px">You can check the progress of your request in <b>My Requests</b>.</p>' +
        '<button class="m-next" id="mViewRequests" style="margin:20px auto 0">View My Requests </button></div>';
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
      html += '<div class="field" id="fOtherWrap" style="display:' + (st.purpose && st.purpose.toLowerCase().indexOf('other') !== -1 ? 'block' : 'none') + '">' +
        '<label>Please specify</label>' +
        '<textarea id="fOtherPurpose" placeholder="Describe your purpose..." style="height:80px">' + (st.otherPurpose || '') + '</textarea>' +
        '</div>';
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
  $('#mBody').on('change', '#fPurpose', function () {
    st.purpose = $(this).val();
    var isOther = st.purpose.toLowerCase().indexOf('other') !== -1;
    $('#fOtherWrap').toggle(isOther);
    if (!isOther) st.otherPurpose = '';
    refreshNext();
  });
  $('#mBody').on('input', '#fOtherPurpose', function () { st.otherPurpose = $(this).val(); refreshNext(); });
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
      // Check if resident already has an active request for the same service
      var activeSnap = await getDocs(query(
        collection(db, 'requests'),
        where('uid', '==', user.uid),
        where('service', '==', services[st.sel].title)
      ));
      var hasActive = false;
      activeSnap.forEach(function(d) {
        var s = d.data().stage;
        // Active = stages 1-4 only. Released(5), Disapproved(0), Cancelled(-1) are inactive.
        if (s >= 1 && s <= 4) hasActive = true;
      });
      if (hasActive) {
        toast('You already have an active request for ' + services[st.sel].title + '. Please wait until it is released or disapproved.', 'warning');
        $btn.prop('disabled', false);
        return;
      }

      var ref;
      for (var tries = 0; ; tries++) {
        ref = newRef();
        try {
          var batch = writeBatch(db);
          batch.set(doc(db, 'requests', ref), {
            ref: ref, uid: user.uid, residentName: profile.name, precinct: profile.precinct, address: profile.address,
            service: services[st.sel].title, purpose: (st.purpose.toLowerCase().indexOf('other') !== -1 && st.otherPurpose) ? st.otherPurpose : st.purpose, extra: st.extra || '', stage: 1,
            createdAt: serverTimestamp(), updatedAt: serverTimestamp()
          });
          batch.set(doc(db, 'tracking', ref), { ref: ref, service: services[st.sel].title, stage: 1, createdAt: serverTimestamp() });
          await batch.commit();
          break;
        } catch (e) {
          if (tries >= 2 || e.code !== 'permission-denied') throw e;
        }
      }
      st.ref = ref; st.done = true; render();

      // Add in-app notification
      await addNotification(user.uid, 'Request Submitted', 'Your request for ' + services[st.sel].title + ' has been submitted. Tracking number: ' + ref, ref);
    } catch (error) {
      console.error('Request submit error:', error);
      toast('Could not submit your request. Please try again.', 'error');
      refreshNext();
    }
  });
  $('#mBack').on('click', function () {
    if (st.step === 2) closeModal(); else { st.step--; render(); }
  });
  $('#mBody').on('click', '#mViewRequests', function () {
    closeModal();
    openMyRequests();
  });

  // Close: X button, backdrop click, Esc
  $('#mClose').on('click', closeModal);
  $('#modal').on('mousedown', function (e) { if (e.target === this) closeModal(); });
  $(document).on('keydown', function (e) { if (e.key === 'Escape') closeModal(); });

  /* ---------- Track / Sign in / Register popups ---------- */
  function openOvl(sel) {
    closeOvl();
    $(sel).addClass('open').attr('aria-hidden', 'false').removeAttr('inert');
    $('body').css('overflow', 'hidden');
  }
  function closeOvl() {
    $('.ovl-close').blur();
    // Clear register form if closing register modal
    if ($('#registerModal').hasClass('open')) {
      $('#registerForm')[0].reset();
      $('#rgErr, #rgOtpErr').text('').removeAttr('style');
      $('.field input, .field select, .field textarea').removeClass('error');
      $('.field-err').text('').removeClass('show');
      $('#rgPage1').show();
      $('#rgPage2').hide();
      $('#rgEmailSection').show();
      $('#rgPhoneSection').hide();
      $('#rgUseEmail').addClass('active');
      $('#rgUsePhone').removeClass('active');
      clearRegFormCache();
          $('#rgSuccess').remove();
      $('#rgPhotoStep').remove(); // Remove photo step if it exists
      setRgStep(1);
      phoneVerified = false;
      rgFormData = {};
      $('.ovl-close, #registerModal .m-close').show();
      $(document).off('keydown.regblock');
    }
    $('.ovl').removeClass('open').attr('aria-hidden', 'true').attr('inert', '');
    if (!$('#modal').hasClass('open')) $('body').css('overflow', '');
    // Cleanup my requests listener
    if (myRequestsUnsub) {
      myRequestsUnsub();
      myRequestsUnsub = null;
    }
    // Cleanup notifications listener
    //     if (notificationsUnsub) {
    //       notificationsUnsub();
    //       notificationsUnsub = null;

    // Cleanup tracking listener
    if (trackingUnsub) {
      trackingUnsub();
      trackingUnsub = null;
    }
  }
  // ovl-close buttons ? if on photo upload step, show error and cancel
  $(document).on('click', '.ovl-close', function() {
    if ($('#registerModal').hasClass('open') && $('#rgPhotoStep').length) {
      // Close panel first
      closeOvl();
      // Show error message after panel closes
      setTimeout(function() {
        toast('Failed to create an account. Please try again.', 'error');
      }, 300);
      return;
    }
    closeOvl();
  });

  // Backdrop click ? if on photo upload step, show error and cancel
  $(document).on('mousedown', '.ovl', function (e) {
    if (e.target !== this) return;
    if ($(this).attr('id') === 'registerModal' && $('#rgPhotoStep').length) {
      // Close panel first
      closeOvl();
      // Show error message after panel closes
      setTimeout(function() {
        toast('Failed to create an account. Please try again.', 'error');
      }, 300);
      return;
    }
    closeOvl();
  });

  // Escape key ? if on photo upload step, show error and cancel
  $(document).on('keydown', function (e) {
    if (e.key === 'Escape') {
      if ($('#registerModal').hasClass('open') && $('#rgPhotoStep').length) {
        // Close panel first
        closeOvl();
        // Show error message after panel closes
        setTimeout(function() {
          toast('Failed to create an account. Please try again.', 'error');
        }, 300);
        return;
      }
      closeOvl();
    }
  });

  // Openers
  $(document).on('click', '.signin, .to-signin', function (e) { e.preventDefault(); openOvl('#signinModal'); $('#siEmail').focus(); });
  $(document).on('click', '.btn-register, .to-register', function (e) { e.preventDefault(); openOvl('#registerModal'); $('#rgFirst').focus(); });
  $('.open-track').on('click', function (e) { e.preventDefault(); openTrack(''); });
  $('#rgBirth').attr('max', new Date().toISOString().split('T')[0]);


  // localStorage helpers for registration form persistence
  function saveRegFormData() {
    var formData = {
      rgFirst: $('#rgFirst').val(),
      rgLast: $('#rgLast').val(),
      rgPrecinct: $('#rgPrecinct').val(),
      rgBirth: $('#rgBirth').val(),
      rgSex: $('#rgSex').val(),
      rgAddress: $('#rgAddress').val(),
      rgEmail: $('#rgEmail').val(),
      rgPhone: $('#rgPhone').val(),
      rgPass: $('#rgPass').val(),
      rgConfirm: $('#rgConfirm').val(),
      rgPassPhone: $('#rgPassPhone').val(),
      rgConfirmPhone: $('#rgConfirmPhone').val(),
      useEmail: $('#rgUseEmail').hasClass('active')
    };
    localStorage.setItem('rgFormCache', JSON.stringify(formData));
  }

  function loadRegFormData() {
    try {
      var cached = localStorage.getItem('rgFormCache');
      if (!cached) return false;
      var data = JSON.parse(cached);
      
      $('#rgFirst').val(data.rgFirst || '');
      $('#rgLast').val(data.rgLast || '');
      $('#rgPrecinct').val(data.rgPrecinct || '');
      $('#rgBirth').val(data.rgBirth || '');
      $('#rgSex').val(data.rgSex || '');
      $('#rgAddress').val(data.rgAddress || '');
      $('#rgEmail').val(data.rgEmail || '');
      $('#rgPhone').val(data.rgPhone || '');
      $('#rgPass').val(data.rgPass || '');
      $('#rgConfirm').val(data.rgConfirm || '');
      $('#rgPassPhone').val(data.rgPassPhone || '');
      $('#rgConfirmPhone').val(data.rgConfirmPhone || '');
      
      // Restore email/phone toggle state
      if (data.useEmail) {
        $('#rgUseEmail').addClass('active'); $('#rgUsePhone').removeClass('active');
        $('#rgEmailSection').show(); $('#rgPhoneSection').hide();
      } else {
        $('#rgUseEmail').removeClass('active'); $('#rgUsePhone').addClass('active');
        $('#rgEmailSection').hide(); $('#rgPhoneSection').show();
      }
      return true;
    } catch(e) {
      console.error('Failed to load cached form data:', e);
      return false;
    }
  }

  function clearRegFormCache() {
    localStorage.removeItem('rgFormCache');
  }

  // Auto-save registration form data on input
  $(document).on('input change', '#registerForm input, #registerForm select, #registerForm textarea', function() {
    saveRegFormData();
  });

  // Load cached form data when registration modal opens
  $(document).on('click', '.btn-register, .to-register', function (e) {
    e.preventDefault();
    openOvl('#registerModal');
    // Try to restore cached data
    setTimeout(function() {
      loadRegFormData();
      $('#rgFirst').focus();
    }, 100);
  });


  // localStorage helpers for profile form persistence
  function saveProfileFormData() {
    var formData = {
      pfFirst: $('#pfFirst').val(),
      pfLast: $('#pfLast').val(),
      pfPrecinct: $('#pfPrecinct').val(),
      pfBirth: $('#pfBirth').val(),
      pfSex: $('#pfSex').val(),
      pfAddress: $('#pfAddress').val()
    };
    localStorage.setItem('pfFormCache', JSON.stringify(formData));
  }

  function loadProfileFormData() {
    try {
      var cached = localStorage.getItem('pfFormCache');
      if (!cached) return false;
      var data = JSON.parse(cached);
      
      $('#pfFirst').val(data.pfFirst || '');
      $('#pfLast').val(data.pfLast || '');
      $('#pfPrecinct').val(data.pfPrecinct || '');
      $('#pfBirth').val(data.pfBirth || '');
      $('#pfSex').val(data.pfSex || '');
      $('#pfAddress').val(data.pfAddress || '');
      return true;
    } catch(e) {
      console.error('Failed to load cached profile data:', e);
      return false;
    }
  }

  function clearProfileFormCache() {
    localStorage.removeItem('pfFormCache');
  }

  // Auto-save profile form data on input
  $(document).on('input change', '#profileForm input, #profileForm select, #profileForm textarea', function() {
    saveProfileFormData();
  });

  // Load cached profile data when profile modal opens
  $('#myProfileBtn').off('click.pfcache').on('click.pfcache', function() {
    setTimeout(function() {
      if ($('#myProfileModal').hasClass('open')) {
        loadProfileFormData();
      }
    }, 100);
  });

  // Clear cache when profile is saved
  $(document).off('submit.pfcache').on('submit.pfcache', '#profileForm', function(e) {
    // After successful save, clear cache (see profile save handler)
  });


  // localStorage helpers for forgot password form persistence
  function saveForgotFormData() {
    var formData = {
      fpEmail: $('#fpEmail').val(),
      fpPhone: $('#fpPhone').val(),
      useEmail: $('#fpUseEmail').hasClass('active')
    };
    localStorage.setItem('fpFormCache', JSON.stringify(formData));
  }

  function loadForgotFormData() {
    try {
      var cached = localStorage.getItem('fpFormCache');
      if (!cached) return false;
      var data = JSON.parse(cached);
      
      $('#fpEmail').val(data.fpEmail || '');
      $('#fpPhone').val(data.fpPhone || '');
      
      // Restore email/phone toggle state
      if (data.useEmail) {
        $('#fpUseEmail').addClass('active'); $('#fpUsePhone').removeClass('active');
        $('#fpEmailSection').show(); $('#fpPhoneSection').hide();
      } else {
        $('#fpUseEmail').removeClass('active'); $('#fpUsePhone').addClass('active');
        $('#fpEmailSection').hide(); $('#fpPhoneSection').show();
      }
      return true;
    } catch(e) {
      console.error('Failed to load cached forgot password data:', e);
      return false;
    }
  }

  function clearForgotFormCache() {
    localStorage.removeItem('fpFormCache');
  }

  // Auto-save forgot password form data on input
  $(document).on('input change', '#forgotForm input', function() {
    saveForgotFormData();
  });

  // Load cached forgot password data when modal opens
  $(document).on('click', '.to-forgot, .forgot', function(e) {
    e.preventDefault();
    openOvl('#forgotModal');
    setTimeout(function() {
      loadForgotFormData();
      if ($('#fpUseEmail').hasClass('active')) $('#fpEmail').focus();
      else $('#fpPhone').focus();
    }, 100);
  });

  // Clear cache when password reset is complete
  $(document).off('click.fpclose').on('click.fpclose', '#forgotModal .m-close, #forgotModal .ovl-close', function() {
    // Clear cache when user closes the forgot password modal
    clearForgotFormCache();
  });

  // -- OTP Box Logic --------------------------------------------------------
  function initOtpBoxes(boxesId, hiddenId) {
    var $boxes = $('#' + boxesId + ' .otp-box');
    var $hidden = $('#' + hiddenId);

    function syncHidden() {
      var val = '';
      $boxes.each(function() { val += $(this).val(); });
      $hidden.val(val);
    }

    $boxes.on('input', function() {
      var $box = $(this);
      // Only allow digits
      $box.val($box.val().replace(/[^0-9]/g, '').slice(-1));
      if ($box.val()) {
        $box.addClass('filled');
        var next = $boxes.index(this) + 1;
        if (next < $boxes.length) $boxes.eq(next).focus();
      } else {
        $box.removeClass('filled');
      }
      syncHidden();
    });

    $boxes.on('keydown', function(e) {
      var idx = $boxes.index(this);
      if (e.key === 'Backspace') {
        if (!$(this).val() && idx > 0) {
          $boxes.eq(idx - 1).val('').removeClass('filled').focus();
          syncHidden();
        } else {
          $(this).val('').removeClass('filled');
          syncHidden();
        }
        e.preventDefault();
      }
      if (e.key === 'ArrowLeft' && idx > 0) $boxes.eq(idx - 1).focus();
      if (e.key === 'ArrowRight' && idx < $boxes.length - 1) $boxes.eq(idx + 1).focus();
    });

    $boxes.on('paste', function(e) {
      e.preventDefault();
      var pasted = (e.originalEvent.clipboardData || window.clipboardData).getData('text').replace(/[^0-9]/g, '').slice(0, 6);
      $boxes.each(function(i) {
        var v = pasted[i] || '';
        $(this).val(v);
        if (v) $(this).addClass('filled'); else $(this).removeClass('filled');
      });
      syncHidden();
      var focusIdx = Math.min(pasted.length, $boxes.length - 1);
      $boxes.eq(focusIdx).focus();
    });

    $boxes.on('focus', function() {
      $(this).select();
    });

    // Clear error styling on input
    $boxes.on('input', function() {
      $boxes.removeClass('error');
      $('#' + boxesId).closest('.auth-body, #rgPage2').find('.err').text('').removeAttr('style');
    });
  }

  // Initialize both OTP box groups
  initOtpBoxes('rgOtpBoxes', 'rgOtp');
  initOtpBoxes('fpOtpBoxes', 'fpOtp');
  function fieldErr(id, msg) {
    var $span = $('#' + id);
    if (msg) { $span.text(msg).addClass('show'); $('#' + id.replace('Err','')).addClass('error'); }
    else      { $span.text('').removeClass('show'); $('#' + id.replace('Err','')).removeClass('error'); }
  }
  function clearAllFieldErrs() {
    $('.field-err').text('').removeClass('show');
    $('.field input, .field select, .field textarea').removeClass('error');
  }
  function scrollToFirstErr(formSel) {
    var $first = $(formSel + ' .field-err.show, ' + formSel + ' .err:not(:empty)').first();
    if ($first.length) {
      $first[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
      var $input = $first.closest('.field').find('input, select, textarea').first();
      if ($input.length) $input.focus();
    }
  }

  // Auto-clear field errors on user input
  $(document).on('input change', '#rgFirst', function() {
    var v = $.trim($(this).val());
    var nameRegex = /^[a-zA-Z?-??-??-?\s\-'\.]+$/;
    if (!v) fieldErr('rgFirstErr','First name is required.');
    else if (v.length < 2) fieldErr('rgFirstErr','At least 2 characters.');
    else if (!nameRegex.test(v)) fieldErr('rgFirstErr','Letters only, no numbers or symbols.');
    else fieldErr('rgFirstErr','');
  });
  $(document).on('input change', '#rgLast', function() {
    var v = $.trim($(this).val());
    var nameRegex = /^[a-zA-Z?-??-??-?\s\-'\.]+$/;
    if (!v) fieldErr('rgLastErr','Last name is required.');
    else if (v.length < 2) fieldErr('rgLastErr','At least 2 characters.');
    else if (!nameRegex.test(v)) fieldErr('rgLastErr','Letters only, no numbers or symbols.');
    else fieldErr('rgLastErr','');
  });
  $(document).on('blur', '#rgPrecinct', function() {
    var v = $.trim($(this).val());
    if (!v) fieldErr('rgPrecinctErr','Precinct number is required.');
    else if (!/^[a-zA-Z0-9\-\s]+$/.test(v)) fieldErr('rgPrecinctErr','Alphanumeric characters only.');
    else fieldErr('rgPrecinctErr','');
  });
  $(document).on('change', '#rgBirth', function() {
    var v = $(this).val();
    if (!v) { fieldErr('rgBirthErr','Birthday is required.'); return; }
    var age = new Date().getFullYear() - new Date(v).getFullYear();
    var m = new Date().getMonth() - new Date(v).getMonth();
    if (m < 0 || (m === 0 && new Date().getDate() < new Date(v).getDate())) age--;
    if (age < 18) fieldErr('rgBirthErr','Must be at least 18 years old.');
    else if (age > 120) fieldErr('rgBirthErr','Enter a valid birthday.');
    else fieldErr('rgBirthErr','');
  });
  $(document).on('change', '#rgSex', function() {
    fieldErr('rgSexErr', !$(this).val() ? 'Please select your sex.' : '');
  });
  $(document).on('input blur', '#rgAddress', function() {
    var v = $.trim($(this).val());
    var addr = v.toLowerCase();
    if (!v) fieldErr('rgAddressErr','Address is required.');
    else if (v.length < 10) fieldErr('rgAddressErr','Please enter a more complete address.');
    // Address validation removed - allow any address
    else fieldErr('rgAddressErr','');
  });
  $(document).on('input', '#rgEmail', function() {
    var v = $.trim($(this).val());
    if (!v) fieldErr('rgEmailErr','Email is required.');
    else if (!/^\S+@\S+\.\S+$/.test(v)) fieldErr('rgEmailErr','Enter a valid email address.');
    else fieldErr('rgEmailErr','');
  });
  $(document).on('input', '#rgPass', function() {
    var v = $(this).val();
    if (!v) fieldErr('rgPassErr','Password is required.');
    else if (v.length < 8) fieldErr('rgPassErr','At least 8 characters required.');
    else fieldErr('rgPassErr','');
    // Also recheck confirm
    var c = $('#rgConfirm').val();
    if (c) fieldErr('rgConfirmErr', c !== v ? 'Passwords do not match.' : '');
  });
  $(document).on('input', '#rgConfirm', function() {
    fieldErr('rgConfirmErr', $(this).val() !== $('#rgPass').val() ? 'Passwords do not match.' : '');
  });
  $(document).on('input', '#rgPhone', function() {
    var v = $.trim($(this).val());
    if (!v) fieldErr('rgPhoneErr','Mobile number is required.');
    else if (!/^09\d{9}$/.test(v)) fieldErr('rgPhoneErr','Enter a valid number (09XXXXXXXXX).');
    else fieldErr('rgPhoneErr','');
  });
  $(document).on('input', '#rgPassPhone', function() {
    var v = $(this).val();
    if (!v) fieldErr('rgPassPhoneErr','Password is required.');
    else if (v.length < 8) fieldErr('rgPassPhoneErr','At least 8 characters required.');
    else fieldErr('rgPassPhoneErr','');
    var c = $('#rgConfirmPhone').val();
    if (c) fieldErr('rgConfirmPhoneErr', c !== v ? 'Passwords do not match.' : '');
  });
  $(document).on('input', '#rgConfirmPhone', function() {
    fieldErr('rgConfirmPhoneErr', $(this).val() !== $('#rgPassPhone').val() ? 'Passwords do not match.' : '');
  });

  // Sign-in real-time clearing
  $(document).on('input', '#siEmail', function() {
    if ($.trim($(this).val())) fieldErr('siEmailErr','');
  });
  $(document).on('input', '#siPass', function() {
    if ($(this).val()) fieldErr('siPassErr','');
  });


  // Forgot password email validation (real-time)
  $(document).on('input', '#fpEmail', function() {
    var v = $.trim($(this).val());
    if (!v) fieldErr('fpEmailErr', 'Email is required.');
    else if (!/^\S+@\S+\.\S+$/.test(v)) fieldErr('fpEmailErr', 'Enter a valid email address.');
    else fieldErr('fpEmailErr', '');
  });

  // Forgot password phone validation (real-time)
  $(document).on('input', '#fpPhone', function() {
    var v = $.trim($(this).val());
    if (!v) fieldErr('fpPhoneErr', 'Mobile number is required.');
    else if (!/^09\d{9}$/.test(v)) fieldErr('fpPhoneErr', 'Enter a valid number (09XXXXXXXXX).');
    else fieldErr('fpPhoneErr', '');
  });

  // Password reset - new password validation (real-time)
  $(document).on('input', '#fpNewPass', function() {
    var v = $(this).val();
    if (!v) fieldErr('fpNewPassErr', 'Password is required.');
    else if (v.length < 8) fieldErr('fpNewPassErr', 'At least 8 characters required.');
    else fieldErr('fpNewPassErr', '');
    // Also recheck confirm
    var c = $('#fpConfirmPass').val();
    if (c) fieldErr('fpConfirmPassErr', c !== v ? 'Passwords do not match.' : '');
  });

  // Password reset - confirm password validation (real-time)
  $(document).on('input', '#fpConfirmPass', function() {
    fieldErr('fpConfirmPassErr', $(this).val() !== $('#fpNewPass').val() ? 'Passwords do not match.' : '');
  });

  // Profile edit - first name validation (real-time)
  $(document).on('input change', '#pfFirst', function() {
    var v = $.trim($(this).val());
    var nameRegex = /^[a-zA-Z\u00C0-\u00FF\u0100-\u017F\s\-'\.]*$/;
    if (!v) fieldErr('pfFirstErr', 'First name is required.');
    else if (v.length < 2) fieldErr('pfFirstErr', 'At least 2 characters.');
    else if (!nameRegex.test(v)) fieldErr('pfFirstErr', 'Letters only, no numbers or symbols.');
    else fieldErr('pfFirstErr', '');
  });

  // Profile edit - last name validation (real-time)
  $(document).on('input change', '#pfLast', function() {
    var v = $.trim($(this).val());
    var nameRegex = /^[a-zA-Z\u00C0-\u00FF\u0100-\u017F\s\-'\.]*$/;
    if (!v) fieldErr('pfLastErr', 'Last name is required.');
    else if (v.length < 2) fieldErr('pfLastErr', 'At least 2 characters.');
    else if (!nameRegex.test(v)) fieldErr('pfLastErr', 'Letters only, no numbers or symbols.');
    else fieldErr('pfLastErr', '');
  });

  // Profile edit - precinct validation (real-time)
  $(document).on('blur', '#pfPrecinct', function() {
    var v = $.trim($(this).val());
    if (!v) fieldErr('pfPrecinctErr', 'Precinct number is required.');
    else if (!/^[a-zA-Z0-9\-\s]+$/.test(v)) fieldErr('pfPrecinctErr', 'Alphanumeric characters only.');
    else fieldErr('pfPrecinctErr', '');
  });

  // Profile edit - birthday validation (real-time)
  $(document).on('change', '#pfBirth', function() {
    var v = $(this).val();
    if (!v) { fieldErr('pfBirthErr', 'Birthday is required.'); return; }
    var age = new Date().getFullYear() - new Date(v).getFullYear();
    var m = new Date().getMonth() - new Date(v).getMonth();
    if (m < 0 || (m === 0 && new Date().getDate() < new Date(v).getDate())) age--;
    if (age < 18) fieldErr('pfBirthErr', 'Must be at least 18 years old.');
    else if (age > 120) fieldErr('pfBirthErr', 'Enter a valid birthday.');
    else fieldErr('pfBirthErr', '');
  });

  // Profile edit - sex validation (real-time)
  $(document).on('change', '#pfSex', function() {
    fieldErr('pfSexErr', !$(this).val() ? 'Please select your sex.' : '');
  });

  // Profile edit - address validation (real-time)
  $(document).on('input blur', '#pfAddress', function() {
    var v = $.trim($(this).val());
    var addr = v.toLowerCase();
    if (!v) fieldErr('pfAddressErr', 'Address is required.');
    else if (v.length < 10) fieldErr('pfAddressErr', 'Please enter a more complete address.');
    // Address restriction removed - allow any address
    else fieldErr('pfAddressErr', '');
  });

  const TEXTBEE_API_KEY = 'txb_G3ZdnlYl3o1LYHLvZO2s6mQd9T9kOLde';
  const TEXTBEE_DEVICE_ID = '6b1c571464373929b06c8d2d';
  const otpStore = {};
  var phoneVerified = false;
  var rgFormData = {};

  // OTP rate limit constants
  
  // FIX #18: Standardize error messages
  var ErrorMessages = {
    PHONE_REQUIRED: 'Mobile number is required.',
    PHONE_INVALID: 'Enter a valid phone number (09-XXX-XXX-XXXX).',
    PHONE_DUPLICATE: 'This phone number is already registered. Please sign in instead.',
    PHONE_FORMAT_INVALID: 'Invalid phone format. Please enter 09-XXX-XXX-XXXX',
    OTP_REQUIRED: 'Enter a valid 6-digit OTP (numbers only).',
    OTP_INCOMPLETE: 'Enter all 6 digits.',
    OTP_EXPIRED: 'OTP has expired. Please request a new one.',
    OTP_INVALID: 'Invalid OTP. Try again.',
    OTP_LOCKED: 'Too many incorrect attempts (5 max). Verification is locked for 15 minutes for security.',
    OTP_ATTEMPT_LIMIT: 'Attempt(s) remaining.'
  };
    var OTP_MAX_ATTEMPTS = 3;
  var OTP_LOCKOUT_MS   = 15 * 60 * 1000; // 15 minutes lockout
  var OTP_RESEND_COOLDOWN = 60;           // 60 seconds between resends
  var OTP_MAX_RESENDS  = 3;               // max resends per session
  var resendTimer = null;

  function sanitizePhone(phone) {
    if (!phone) return null;
    // Remove all formatting (dashes, spaces, etc)
    var cleaned = phone.replace(/[^\d]/g, '');
    // Check if it matches the format: 09XXXXXXXXX (11 digits starting with 09)
    if (!/^09\d{9}$/.test(cleaned)) return null;
    return cleaned;
  }
  function getOtpFromStorage(phone) {
    try {
      var raw = localStorage.getItem('otp_code_' + phone);
      return raw ? JSON.parse(raw) : null;
    } catch(e) { return null; }
  }

  function saveOtpToStorage(phone, otp, expires) {
    try {
      localStorage.setItem('otp_code_' + phone, JSON.stringify({ otp: otp, expires: expires }));
    } catch(e) { console.error('Failed to save OTP to localStorage:', e); }
  }

  function clearOtpFromStorage(phone) {
    try { localStorage.removeItem('otp_code_' + phone); } catch(e) {}
  }

  function getOtpState(phone) {
    try {
      var raw = localStorage.getItem('otp_state_' + phone);
      return raw ? JSON.parse(raw) : null;
    } catch(e) { return null; }
  }

  function saveOtpState(phone, state) {
    try { localStorage.setItem('otp_state_' + phone, JSON.stringify(state)); } catch(e) {}
  }

  function clearOtpState(phone) {
    try { localStorage.removeItem('otp_state_' + phone); } catch(e) {}
  }

  function startResendCooldown(phone) {
    var state = getOtpState(phone) || {};
    state.resendUnlockAt = Date.now() + OTP_RESEND_COOLDOWN * 1000;
    saveOtpState(phone, state);

    var $btn = $('#rgResendOtp');
    clearInterval(resendTimer);
    resendTimer = setInterval(function() {
      var remaining = Math.ceil((state.resendUnlockAt - Date.now()) / 1000);
      if (remaining <= 0) {
        clearInterval(resendTimer);
        $btn.prop('disabled', false).text('Resend OTP');
      } else {
        $btn.prop('disabled', true).text('Resend OTP (' + remaining + 's)');
      }
    }, 1000);
  }

  async function sendSMS(phone, message) {
    try {
      var formatted = phone.replace(/\s+/g, '').replace(/-/g, '');
      if (formatted.startsWith('09')) formatted = '+63' + formatted.slice(1);
      else if (formatted.startsWith('9') && formatted.length === 10) formatted = '+63' + formatted;

      console.log('TextBee API call - Phone:', formatted);
      var res = await fetch('https://api.textbee.dev/api/v1/gateway/send-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': TEXTBEE_API_KEY },
        body: JSON.stringify({ recipients: [formatted], message: message })
      });
      if (!res.ok) {
        var errorData = await res.json();
        console.error('SMS send failed - Status:', res.status, 'Error:', errorData);
      } else {
        console.log('SMS sent to', formatted);
      }
    } catch(e) {
      console.error('SMS error:', e);
    }
  }

  async function addNotification(userId, title, message, requestId) {
    try {
      console.log('Adding notification:', { userId, title, message, requestId });
      await setDoc(doc(db, 'notifications', userId + '_' + Date.now()), {
        userId: userId,
        title: title,
        message: message,
        requestId: requestId || null,
        read: false,
        createdAt: serverTimestamp()
      });
      console.log('Notification added successfully');
    } catch(e) {
      console.error('Failed to add notification:', e);
    }
  }

  function setRgStep(step) {
    $('#rgStep1Ind, #rgStep2Ind, #rgStep3Ind').removeClass('active done');
    if (step === 1) { $('#rgStep1Ind').addClass('active'); }
    if (step === 2) { $('#rgStep1Ind').addClass('done'); $('#rgStep2Ind').addClass('active'); }
    if (step === 3) { $('#rgStep1Ind, #rgStep2Ind').addClass('done'); $('#rgStep3Ind').addClass('active'); }
  }

  // Toggle Email/Phone
  $('#rgUseEmail').on('click', function() {
    $(this).addClass('active'); $('#rgUsePhone').removeClass('active');
    $('#rgEmailSection').show(); $('#rgPhoneSection').hide();
    phoneVerified = false;
  });
  $('#rgUsePhone').on('click', function() {
    $(this).addClass('active'); $('#rgUseEmail').removeClass('active');
    $('#rgPhoneSection').show(); $('#rgEmailSection').hide();
  });

  // Clear register form when modal is closed
  function clearRegisterForm() {
    // Clear OTP state from localStorage if phone was set
    if (rgFormData && rgFormData.phone) {
      clearOtpState(rgFormData.phone);
    }
    clearInterval(resendTimer);
    $('#registerForm')[0].reset();
    $('#rgErr, #rgOtpErr').text('').removeAttr('style');
    $('.field input, .field select, .field textarea').removeClass('error');
    $('#rgPage1').show();
    $('#rgPage2').hide();
    $('#rgEmailSection').show();
    $('#rgPhoneSection').hide();
    $('#rgUseEmail').addClass('active');
    $('#rgUsePhone').removeClass('active');
    clearRegFormCache();
          $('#rgSuccess').remove();
    setRgStep(1);
    phoneVerified = false;
    rgFormData = {};
    $('.ovl-close, #registerModal .m-close').show();
    $(document).off('keydown.regblock');
  }

  // Clear form on X close or backdrop click for register modal
  $('#registerModal .m-close, #registerModal.ovl').on('click', function(e) {
    if (e.target === this || $(e.target).hasClass('m-close') || $(e.target).closest('.m-close').length) {
      clearRegisterForm();
    }
  });

  // Allow Enter key to trigger Continue button click (with validation)
  $('#registerForm').on('keydown', function(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      $('#rgNextBtn').click();
    }
  });

  // Continue button ? validate Step 1 then proceed
  $('#rgNextBtn').on('click', async function() {
    console.log('Continue button clicked');
    var usePhone = $('#rgUsePhone').hasClass('active');
    var f = {
      first:    $.trim($('#rgFirst').val()),
      last:     $.trim($('#rgLast').val()),
      precinct: $.trim($('#rgPrecinct').val()),
      birth:    $('#rgBirth').val(),
      sex:      $('#rgSex').val(),
      address:  $.trim($('#rgAddress').val()),
      email:    usePhone ? '' : $.trim($('#rgEmail').val()).toLowerCase(),
      phone:    usePhone ? $.trim($('#rgPhone').val()) : '',
      pass:     usePhone ? $('#rgPassPhone').val() : $('#rgPass').val(),
      confirm:  usePhone ? $('#rgConfirmPhone').val() : $('#rgConfirm').val(),
      usePhone: usePhone
    };
    var errors = false;
    var nameRegex = /^[a-zA-Z?-??-??-?\s\-'\.]+$/;
    var precinctRegex = /^[a-zA-Z0-9\-\s]+$/;

    // Clear all first
    clearAllFieldErrs();
    $('#rgErr').text('').removeAttr('style');

    // Validate each field and show inline errors
    if (!f.first) { fieldErr('rgFirstErr','First name is required.'); errors = true; }
    else if (f.first.length < 2) { fieldErr('rgFirstErr','At least 2 characters.'); errors = true; }
    else if (!nameRegex.test(f.first)) { fieldErr('rgFirstErr','Letters only, no numbers or symbols.'); errors = true; }
    else if (f.first.length > 50) { fieldErr('rgFirstErr','First name too long (max 50 characters).'); errors = true; }

    if (!f.last) { fieldErr('rgLastErr','Last name is required.'); errors = true; }
    else if (f.last.length < 2) { fieldErr('rgLastErr','At least 2 characters.'); errors = true; }
    else if (!nameRegex.test(f.last)) { fieldErr('rgLastErr','Letters only, no numbers or symbols.'); errors = true; }
    else if (f.last.length > 50) { fieldErr('rgLastErr','Last name too long (max 50 characters).'); errors = true; }

    if (!f.precinct) { fieldErr('rgPrecinctErr','Precinct number is required.'); errors = true; }
    else if (!precinctRegex.test(f.precinct)) { fieldErr('rgPrecinctErr','Alphanumeric characters only.'); errors = true; }
    else if (f.precinct.length > 20) { fieldErr('rgPrecinctErr','Precinct number too long (max 20 characters).'); errors = true; }

    if (!f.birth) { fieldErr('rgBirthErr','Birthday is required.'); errors = true; }
    else {
      var birthDate = new Date(f.birth);
      var today = new Date();
      var age = today.getFullYear() - birthDate.getFullYear();
      var monthDiff = today.getMonth() - birthDate.getMonth();
      if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) age--;
      if (age < 18) { fieldErr('rgBirthErr','Must be at least 18 years old.'); errors = true; }
      else if (age > 120) { fieldErr('rgBirthErr','Enter a valid birthday.'); errors = true; }
    }

    if (!f.sex) { fieldErr('rgSexErr','Please select your sex.'); errors = true; }

    if (!f.address) { fieldErr('rgAddressErr','Address is required.'); errors = true; }
    else if (f.address.length < 10) { fieldErr('rgAddressErr','Please enter a more complete address.'); errors = true; }
    else if (f.address.length > 300) { fieldErr('rgAddressErr','Address too long (max 300 characters).'); errors = true; }
    else {
      var addr = f.address.toLowerCase();
      // Address validation removed - allow any address
    }

    if (usePhone) {
      if (!f.phone) { fieldErr('rgPhoneErr','Mobile number is required.'); errors = true; }
      else if (!/^09\d{9}$/.test(f.phone.replace(/-/g, ""))) { fieldErr('rgPhoneErr','Enter a valid number (09XXXXXXXXX).'); errors = true; }
      // Length check redundant - regex validates exactly 11 digits { fieldErr('rgPhoneErr','Phone number too long (max 11 characters).'); errors = true; }
      if (!f.pass) { fieldErr('rgPassPhoneErr','Password is required.'); errors = true; }
      else if (f.pass.length < 8) { fieldErr('rgPassPhoneErr','At least 8 characters required.'); errors = true; }
      else if (f.pass.length > 64) { fieldErr('rgPassPhoneErr','Password too long.'); errors = true; }
      if (f.pass && f.pass !== f.confirm) { fieldErr('rgConfirmPhoneErr','Passwords do not match.'); errors = true; }
    } else {
      if (!f.email) { fieldErr('rgEmailErr','Email is required.'); errors = true; }
      else if (f.email.length > 100) { fieldErr('rgEmailErr','Email too long.'); errors = true; }
      else if (!/^\S+@\S+\.\S+$/.test(f.email)) { fieldErr('rgEmailErr','Enter a valid email address.'); errors = true; }
      if (!f.pass) { fieldErr('rgPassErr','Password is required.'); errors = true; }
      else if (f.pass.length < 8) { fieldErr('rgPassErr','At least 8 characters required.'); errors = true; }
      else if (f.pass.length > 64) { fieldErr('rgPassErr','Password too long.'); errors = true; }
      if (f.pass && f.pass !== f.confirm) { fieldErr('rgConfirmErr','Passwords do not match.'); errors = true; }
    }

    if (errors) {
      console.log('Validation errors found:', errors);
      console.log('Form data:', f);
      scrollToFirstErr('#rgPage1');
      return;
    }
    console.log('Validation passed, proceeding to masterlist check');

    // All validation now handled above with per-field inline errors

    // Validate against masterlist AND check for duplicate registration
    var $btn = $('#rgNextBtn').prop('disabled', true).text('Checking records...');
    console.log('Starting masterlist check for:', { first: f.first.toUpperCase(), last: f.last.toUpperCase(), precinct: f.precinct.toUpperCase() });
    try {
      // Simple masterlist check using compound query
      console.log('Starting masterlist check for:', { first: f.first.toUpperCase(), last: f.last.toUpperCase(), precinct: f.precinct.toUpperCase() });
      // Check masterlist for valid resident
      console.log('Checking masterlist for:', { first: f.first.toUpperCase(), last: f.last.toUpperCase(), precinct: f.precinct.toUpperCase() });
      var masterSnap = await getDocs(query(collection(db,'masterlist'), where('firstName','==',f.first.toUpperCase()), where('lastName','==',f.last.toUpperCase())));
      if (masterSnap.empty) {
        fieldErr('rgPrecinctErr', 'Your name is not found in our resident database. Please verify your information.');
        $btn.prop('disabled', false).text('Continue');
        scrollToFirstErr('#rgPage1');
        return;
      }
      
      // Check if precinct matches
      var precinctMatch = false;
      masterSnap.forEach(function(doc) {
        if (doc.data().precinct === f.precinct.toUpperCase()) {
          precinctMatch = true;
        }
      });
      if (!precinctMatch) {
        fieldErr('rgPrecinctErr', 'The precinct number does not match our records for your name.');
        $btn.prop('disabled', false).text('Continue');
        scrollToFirstErr('#rgPage1');
        return;
      }
      
      // Check for duplicate registration
      var fullName = f.first.trim() + ' ' + f.last.trim();
      var dupSnap = await getDocs(query(collection(db,'users'), where('fullName','==',fullName), where('precinct','==',f.precinct)));
      if (!dupSnap.empty) {
        fieldErr('rgPrecinctErr', 'A resident with this name and precinct number is already registered.');
        $btn.prop('disabled', false).text('Continue');
        scrollToFirstErr('#rgPage1');
        return;
      }
      $('#rgFirst, #rgLast, #rgPrecinct').removeClass('error');

      // Check duplicate - simple Firestore check
      if (!f.usePhone) {
        console.log('Checking email registration duplicates');
        var emailSnap = await getDocs(query(collection(db,'users'), where('email','==',f.email)));
        console.log('Email check result:', emailSnap.empty ? 'EMPTY' : 'FOUND');
        if (!emailSnap.empty) {
          console.log('Email already registered');
          fieldErr('rgEmailErr', 'This email is already registered. Please sign in instead.');
          $btn.prop('disabled', false).text('Continue');
          scrollToFirstErr('#rgPage1');
          return;
        }
        // Check Firebase Auth for existing email (catch orphaned Auth accounts)
        console.log('Checking Firebase Auth for existing email:', f.email);
        try {
          var authMethods = await fetchSignInMethodsForEmail(auth, f.email);
          console.log('Auth methods found:', authMethods);
          if (authMethods && authMethods.length > 0) {
            console.log('Email already exists in Firebase Auth');
            fieldErr('rgEmailErr', 'This email is already registered. Please sign in instead.');
            $btn.prop('disabled', false).text('Continue');
            scrollToFirstErr('#rgPage1');
            return;
          }
        } catch (authErr) {
          console.log('Auth check result (error means email not found):', authErr.message);
        }
      } else {
        // Check phone duplicate
        var phoneSnap = await getDocs(query(collection(db,'users'), where('phone','==',f.phone)));
        console.log('Phone check result:', phoneSnap.empty ? 'EMPTY' : 'FOUND');
        if (!phoneSnap.empty) {
          fieldErr('rgPhoneErr', 'This phone number is already registered. Please sign in instead.');
          $btn.prop('disabled', false).text('Continue');
          scrollToFirstErr('#rgPage1');
          return;
        }
        // Check Firebase Auth for existing phone
        var phoneEmail = f.phone.replace(/^0/, '') + '@phone.lokalink.com';
        console.log('Checking Firebase Auth for existing phone email:', phoneEmail);
        try {
          var authMethods = await fetchSignInMethodsForEmail(auth, phoneEmail);
          console.log('Auth methods found for phone:', authMethods);
          if (authMethods && authMethods.length > 0) {
            console.log('Phone already exists in Firebase Auth');
            fieldErr('rgPhoneErr', 'This phone number is already registered. Please sign in instead.');
            $btn.prop('disabled', false).text('Continue');
            scrollToFirstErr('#rgPage1');
            return;
          }
        } catch (authErr) {
          console.log('Auth check result for phone (error means not found):', authErr.message);
        }
      }

      // NEW: Check if name + precinct combination already registered as a user (regardless of email)
      console.log('Checking for duplicate name + precinct registration...');
      var dupNamePrecinctSnap = await getDocs(query(
        collection(db, 'users'),
        where('firstNameLower', '==', f.first.toLowerCase()),
        where('lastNameLower', '==', f.last.toLowerCase()),
        where('precinct', '==', f.precinct.toUpperCase())
      ));
      console.log('Name + precinct check result:', dupNamePrecinctSnap.empty ? 'EMPTY' : 'FOUND');
      if (!dupNamePrecinctSnap.empty) {
        console.log('Name + precinct already registered with different email');
        fieldErr('rgPrecinctErr', 'This name and precinct number are already registered with a different email. Please sign in with that email instead.');
        $('#rgFirst, #rgLast, #rgPrecinct').addClass('error');
        $btn.prop('disabled', false).text('Continue');
        scrollToFirstErr('#rgPage1');
        return;
      }

    } catch (e) {
      console.error('Masterlist check failed:', e);
      console.error('Registration check error:', e.message || e);
      console.error('Error code:', e.code);
      console.error('Error stack:', e.stack);
      // Only show error if it is NOT a permission/index error
      if (e.code === 'permission-denied') {
        console.log('Permission denied - likely Firestore rules issue');
        $btn.prop('disabled', false).text('Continue');
        return;
      }
      // Show more specific error based on error code
      var errorMsg = 'Failed to verify your details. Please try again.';
      if (e.code === 'failed-precondition') {
        errorMsg = 'Database index missing. Please contact support.';
      } else if (e.code === 'unavailable') {
        errorMsg = 'Network error. Please check your connection and try again.';
      }
      $('#rgErr').text(errorMsg).attr('style', 'color: #b42318 !important;');
      $btn.prop('disabled', false).text('Continue');
      return;
    }

    $btn.prop('disabled', false).text('Continue');

    // FIX #13 & #17: Add loginEmail with sanitized phone
    if (usePhone) {
      var sanitized = sanitizePhone(f.phone);
      if (!sanitized) {
        console.error('Invalid phone format:', f.phone);
        $('#rgErr').text('Invalid phone format. Please enter 09-XXX-XXX-XXXX').attr('style', 'color: #b42318 !important;');
        $btn.prop('disabled', false).text('Continue');
        return;
      }
      // Store the clean phone format and create loginEmail
      f.phone = sanitized; // Store clean format in form data
      f.loginEmail = sanitized.replace(/^0/, '') + '@phone.lokalink.com';
      console.log('Phone stored as:', f.phone, '=> loginEmail:', f.loginEmail);
    } else {
      f.loginEmail = f.email;
    }
    rgFormData = f;
    console.log('All checks passed, proceeding to next step. usePhone:', usePhone);

    if (usePhone) {
      // Generate OTP client-side
      var generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
      var otpExpires = Date.now() + 10 * 60 * 1000;
      otpStore[f.phone] = { otp: generatedOtp, expires: otpExpires };
      saveOtpToStorage(f.phone, generatedOtp, otpExpires);

      // Go to OTP page
      var $btn = $(this).prop('disabled', true).text('Sending OTP...');
      try {
        // Format phone number with country code if needed
        var phoneToSend = f.phone;
        if (phoneToSend.startsWith('09')) {
          phoneToSend = '+63' + phoneToSend.substring(1);
        }

        console.log('Registration OTP - TextBee API call - Phone:', phoneToSend);
        var res = await fetch('https://api.textbee.dev/api/v1/gateway/send-sms', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': TEXTBEE_API_KEY
          },
          body: JSON.stringify({
            recipients: [phoneToSend],
            message: 'Your LokaLink verification code is: ' + generatedOtp + '. Valid for 10 minutes.'
          })
        });
        if (!res.ok) {
          var errorData = await res.json();
          console.error('Registration OTP TextBee error - Status:', res.status, 'Error:', errorData);
          throw new Error(errorData.message || errorData.error || 'Failed to send OTP');
        }
        $('#rgOtpDesc').text('We sent a 6-digit code to ' + f.phone + '. Enter it below.');
        $('#rgPage1').hide();
        $('#rgPage2').show();
        $('#rgOtpErr').text('').removeAttr('style');
        $('#rgOtp').val('');
        $('#rgOtpBoxes .otp-box').val('').removeClass('filled error');
        $('#rgOtpBoxes .otp-box').first().focus();
        setRgStep(2);

        // Initialize OTP state in localStorage
        var existingState = getOtpState(f.phone) || {};
        saveOtpState(f.phone, {
          attempts: 0,
          resendCount: (existingState.resendCount || 0),
          lockedUntil: existingState.lockedUntil || null,
          resendUnlockAt: Date.now() + OTP_RESEND_COOLDOWN * 1000
        });
        startResendCooldown(f.phone);

        // If already locked, show immediately
        var currentState = getOtpState(f.phone);
        if (currentState.lockedUntil && Date.now() < currentState.lockedUntil) {
          var mins = Math.ceil((currentState.lockedUntil - Date.now()) / 60000);
          $('#rgOtpErr').text('OTP is locked for ' + mins + ' more minute(s).').attr('style', 'color: #b42318 !important;');
          $('#rgVerifyOtp').prop('disabled', true);
          $('#rgOtp').prop('disabled', true);
        }
      } catch(e) {
        console.error('SMS send error:', e);
        $('#rgErr').text(e.message || 'Failed to send OTP. Try again.').attr('style', 'color: #b42318 !important;');
      } finally {
        $btn.prop('disabled', false).text('Continue');
      }
    } else {
      // Email - check email and proceed to verification (DON'T create account yet)
      console.log('Email registration - checking email, will create account after all steps');
      rgFormData = f;
      $btn.prop('disabled', false).text('Continue');
      
      try {
        var loginEmail = f.email;
        
        // Check if email already exists
        var methods = await fetchSignInMethodsForEmail(auth, loginEmail);
        if (methods.length > 0) {
          fieldErr('rgEmailErr', 'This email is already registered. Please sign in instead.');
          $btn.prop('disabled', false).text('Continue');
          return;
        }
        
        // Store for later account creation
        rgFormData.loginEmail = loginEmail;
        console.log('Email checked. Proceeding to verification screen.');
        
        // Show verification prompt - NO ACCOUNT CREATED YET
        showEmailVerificationStep(f);
      } catch (err) {
        console.error('Email check error:', err);
        $btn.prop('disabled', false).text('Continue');
        if (err.code === 'auth/email-already-in-use') {
          fieldErr('rgEmailErr', 'This email is already registered. Please sign in instead.');
        } else {
          $('#rgErr').text('Error: ' + err.message).attr('style', 'color: #b42318 !important;');
        }
      }
    }
  });

  // Verify OTP then create account
  $('#rgVerifyOtp').on('click', async function() {
    var otp = $.trim($('#rgOtp').val());
    var phone = rgFormData.phone;
    $('#rgOtp').removeClass('error');

    if (!otp || otp.length !== 6) {
      $('#rgOtpErr').text('Enter the 6-digit OTP.').attr('style', 'color: #b42318 !important;');
      $('#rgOtpBoxes .otp-box').addClass('error');
      return;
    }

    // Check lockout
    var state = getOtpState(phone) || { attempts: 0 };
    if (state.lockedUntil && Date.now() < state.lockedUntil) {
      var mins = Math.ceil((state.lockedUntil - Date.now()) / 60000);
      $('#rgOtpErr').text('Too many incorrect attempts (5 max). Please try again in ' + mins + ' minute(s).').attr('style', 'color: #b42318 !important;');
      $('#rgVerifyOtp').prop('disabled', true);
      $('#rgOtp').prop('disabled', true).addClass('error');
      return;
    }

    var $btn = $(this).prop('disabled', true).text('Verifying...');
    $('#rgOtpErr').text('').removeAttr('style');
    try {
      var stored = otpStore[phone] || getOtpFromStorage(phone);
      if (!stored) throw new Error('No OTP found. Please request a new one.');
      if (Date.now() > stored.expires) throw new Error('OTP has expired. Please request a new one.');

      if (otp !== stored.otp) {
        // Increment attempts
        state.attempts = (state.attempts || 0) + 1;
        var remaining = OTP_MAX_ATTEMPTS - state.attempts;

        if (state.attempts >= OTP_MAX_ATTEMPTS) {
          state.lockedUntil = Date.now() + OTP_LOCKOUT_MS;
          saveOtpState(phone, state);
          $('#rgOtpErr').text('Too many incorrect attempts. OTP verification is locked for 15 minutes.').attr('style', 'color: #b42318 !important;');
          $('#rgVerifyOtp').prop('disabled', true);
          $('#rgOtp').prop('disabled', true).addClass('error');
        } else {
          saveOtpState(phone, state);
          $('#rgOtpErr').text('Invalid OTP. ' + remaining + ' attempt(s) remaining.').attr('style', 'color: #b42318 !important;');
          $('#rgOtpBoxes .otp-box').addClass('error');
          $btn.prop('disabled', false).text('Verify & Create Account');
        }
        return;
      }

      // OTP correct ? clear state and proceed
      clearOtpState(phone);
      delete otpStore[phone];
      clearOtpFromStorage(phone);
      clearInterval(resendTimer);
      phoneVerified = true;
      showPhotoStep(rgFormData);
    } catch(e) {
      $('#rgOtpErr').text(e.message || 'Invalid OTP. Try again.').attr('style', 'color: #b42318 !important;');
      $('#rgOtp').addClass('error');
      $btn.prop('disabled', false).text('Verify & Create Account');
    }
  });

  // Resend OTP
  $('#rgResendOtp').on('click', async function(e) {
    e.preventDefault();
    var phone = rgFormData.phone;
    var state = getOtpState(phone) || {};

    // Check lockout
    if (state.lockedUntil && Date.now() < state.lockedUntil) {
      var mins = Math.ceil((state.lockedUntil - Date.now()) / 60000);
      $('#rgOtpErr').text('OTP is locked for ' + mins + ' more minute(s). Please wait.').attr('style', 'color: #b42318 !important;');
      return;
    }

    // Check resend cooldown
    if (state.resendUnlockAt && Date.now() < state.resendUnlockAt) {
      var secs = Math.ceil((state.resendUnlockAt - Date.now()) / 1000);
      $('#rgOtpErr').text('Please wait ' + secs + ' second(s) before requesting a new OTP.').attr('style', 'color: #b42318 !important;');
      return;
    }

    // Check max resends
    if ((state.resendCount || 0) >= OTP_MAX_RESENDS) {
      $('#rgOtpErr').text('Maximum OTP resend limit reached. Please try again later.').attr('style', 'color: #b42318 !important;');
      $('#rgResendOtp').prop('disabled', true).text('Limit reached');
      return;
    }

    try {
      var phoneToSend = phone.startsWith('09') ? '+63' + phone.substring(1) : phone;

      // Generate new OTP
      var newOtp = Math.floor(100000 + Math.random() * 900000).toString();
      var newOtpExpires = Date.now() + 10 * 60 * 1000;
      otpStore[phone] = { otp: newOtp, expires: newOtpExpires };
      saveOtpToStorage(phone, newOtp, newOtpExpires);

      var res = await fetch('https://api.textbee.dev/api/v1/gateway/send-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': TEXTBEE_API_KEY },
        body: JSON.stringify({
          recipients: [phoneToSend],
          message: 'Your LokaLink verification code is: ' + newOtp + '. Valid for 10 minutes.'
        })
      });
      if (!res.ok) {
        var errorData = await res.json();
        throw new Error(errorData.message || errorData.error || 'Failed to resend OTP');
      }

      // Update state
      state.resendCount = (state.resendCount || 0) + 1;
      state.attempts = 0; // reset attempts on new OTP
      state.resendUnlockAt = Date.now() + OTP_RESEND_COOLDOWN * 1000;
      saveOtpState(phone, state);

      toast('OTP resent to ' + phone);
      $('#rgOtp').val('').prop('disabled', false).focus();
      $('#rgOtpBoxes .otp-box').val('').removeClass('filled error');
      $('#rgOtpBoxes .otp-box').first().focus();
      $('#rgVerifyOtp').prop('disabled', false).text('Verify & Create Account');
      $('#rgOtpErr').text('').removeAttr('style');
      startResendCooldown(phone);
    } catch(e) {
      console.error('SMS resend error:', e);
      $('#rgOtpErr').text(e.message || 'Failed to resend OTP.').attr('style', 'color: #b42318 !important;');
    }
  });

  // Back to Step 1
  $('#rgBackToStep1').on('click', function(e) {
    e.preventDefault();
    $('#rgPage2').hide();
    $('#rgPage1').show();
    setRgStep(1);
  });

  // Show email verification step - does NOT create account yet
  function showEmailVerificationStep(f) {
    console.log('showEmailVerificationStep - will verify email before creating account');
    $('#rgPage1, #rgPage2').hide();
    $('#rgPhotoStep').remove();
    setRgStep(2);
    $('.ovl-close, #registerModal .m-close').hide();
    
    $('#registerForm').append(
      '<div id="rgEmailVerifyStep" style="padding:10px 0 0;text-align:center">' +
      '<div style="width:56px;height:56px;border-radius:50%;background:var(--green-100);display:grid;place-items:center;margin:0 auto 16px;font-size:26px">' +
      '<svg viewBox="0 0 24 24"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22 6 12 13 2 6"/></svg>' +
      '</div>' +
      '<h4 style="font-size:18px;font-weight:700;color:var(--green-900);margin-bottom:8px">Verify your email</h4>' +
      '<p style="font-size:13px;color:var(--muted);margin-bottom:20px">We sent a verification link to <b>' + esc(f.email) + '</b>. Click the link in your email to verify.</p>' +
      '<p style="font-size:12px;color:var(--muted);margin-bottom:20px"><small>Check your spam/promotions folder if needed. We\'ll automatically continue once verified.</small></p>' +
      '<div id="rgVerifySpinner" style="text-align:center;margin:20px 0"><svg viewBox="0 0 50 50" style="width:40px;height:40px;animation:spin 1s linear infinite;margin:0 auto;display:block"><circle cx="25" cy="25" r="20" fill="none" stroke="var(--green-700)" stroke-width="3" stroke-dasharray="31.4 94.2"/></svg><p style="font-size:12px;color:var(--muted);margin-top:8px">Waiting for verification...</p></div>' +
      '<div class="err" id="rgEmailVerifyErr" style="text-align:center;margin-bottom:16px"></div>' +
      '</div>'
    );
    
    // Add CSS animation for spinner if not already added
    if (!document.querySelector('style[data-spin-animation]')) {
      var style = document.createElement('style');
      style.setAttribute('data-spin-animation', 'true');
      style.textContent = '@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }';
      document.head.appendChild(style);
    }
    
    // Create a temporary account ONLY for email verification
    var tempUser = null;
    var createTempAccount = async function() {
      try {
        var cred = await createUserWithEmailAndPassword(auth, rgFormData.loginEmail, rgFormData.pass);
        tempUser = cred.user;
        console.log('Temp account created for verification');
        
        // Send verification email
        try {
          await sendEmailVerification(tempUser);
          console.log('? Verification email sent to:', rgFormData.loginEmail);
        } catch (emailErr) {
          console.error('? Email send failed:', emailErr.code);
        }
        
        // DON'T auto-start checking yet - wait for user to interact or stagger the start
        setTimeout(function() {
          console.log('Starting verification checks...');
          startVerificationChecks();
        }, 2000); // Wait 2 seconds before starting checks
      } catch(e) {
        console.error('Temp account creation error:', e);
        var errMsg = 'Failed to verify email. Please try again.';
        if (e.code === 'auth/email-already-in-use') {
          errMsg = 'This email is already registered. Please sign in instead.';
        } else if (e.code === 'auth/weak-password') {
          errMsg = 'Password must be at least 8 characters.';
        } else if (e.code === 'auth/invalid-email') {
          errMsg = 'Invalid email address.';
        }
        $("#rgEmailVerifyErr").text(errMsg).attr("style", "color: #b42318 !important;");
        clearInterval(emailCheckInterval);
        $("#rgVerifySpinner").html('');
      }
    };
    
    var emailCheckInterval = null;
    
    function startVerificationChecks() {
      // Auto-check email verification every 2 seconds
      var checkCount = 0;
      var maxChecks = 150; // 5 minutes max
      var signInAttemptInterval = 15; // Try sign-in refresh every 15 checks (30 seconds)
      
      emailCheckInterval = setInterval(async function() {
        checkCount++;
        
        try {
          if (!tempUser) return; // Wait for temp account to be created
          
          // Every 30 seconds, try a full sign-in refresh
          if (checkCount % signInAttemptInterval === 0 && checkCount > 0) {
            console.log('Verification check ' + checkCount + ': Full refresh at 30s interval...');
            
            try {
              var email = tempUser.email;
              var password = rgFormData.pass;
              
              // Sign out carefully
              await signOut(auth).catch(e => console.warn('Sign out warning:', e));
              
              // Wait
              await new Promise(resolve => setTimeout(resolve, 500));
              
              // Sign back in
              var result = await signInWithEmailAndPassword(auth, email, password);
              tempUser = result.user;
              console.log('Refresh complete. emailVerified:', result.user.emailVerified);
              
              if (result.user.emailVerified) {
                console.log('Email verified!');
                proceedAfterVerification();
                return;
              }
            } catch(refreshErr) {
              console.error('Refresh error:', refreshErr.code);
              // Continue checking, don't block
            }
          } else {
            // Light token refresh between full refreshes
            try {
              await tempUser.getIdTokenResult(true);
              if (tempUser.emailVerified) {
                console.log('Email verified on light check!');
                proceedAfterVerification();
                return;
              }
            } catch(e) {
              // Continue silently
            }
          }
          
          if (checkCount >= maxChecks) {
            clearInterval(emailCheckInterval);
            $('#rgVerifySpinner').html('');
            $('#rgEmailVerifyErr').text('Verification took too long. Please try again.').attr('style', 'color: #b42318 !important;');
          }
        } catch(e) {
          console.error('Auto-check error:', e.message);
        }
      }, 2000); // Check every 2 seconds
    }
    
    // Function to proceed after verification
    function proceedAfterVerification() {
      clearInterval(emailCheckInterval);
      $('#rgVerifySpinner').html('<div style="text-align:center;color:var(--green-700);font-weight:700;font-size:16px">Email verified!</div>');
      $('#rgEmailVerifyErr').text('').removeAttr('style');
      
      setTimeout(async function() {
        // Delete temp account - will recreate during photo upload completion
        try {
          if (tempUser) {
            await tempUser.delete();
            console.log('Temp account deleted');
          }
          await signOut(auth);
        } catch(e) {
          console.error('Cleanup error:', e);
        }
        
        console.log('Email verified! Proceeding to photo upload');
        $('#rgEmailVerifyStep').remove();
        showPhotoStep(rgFormData);
      }, 1000);
    }
    
    createTempAccount();
  }

  // Show photo upload step BEFORE creating account
  function showPhotoStep(f) {
    console.log('showPhotoStep called with:', f);
    // Hide all existing form pages
    $('#rgPage1, #rgPage2').hide();
    // Remove any old photo step
    $('#rgPhotoStep').remove();
    setRgStep(3);
    // Hide X button ? cannot close without completing
    $('.ovl-close, #registerModal .m-close').hide();
    // Don't block Escape - let the error handler handle it
    $(document).off('keydown.regblock');

    // Ensure register modal is visible
    $('#registerModal').addClass('open').attr('aria-hidden', 'false').removeAttr('inert');
    
    // Ensure registerForm is visible
    $('#registerForm').css('display', 'block');
    
    $('#registerForm').append(
      '<div id="rgPhotoStep" style="padding:10px 0 0;text-align:center">' +
      '<div style="width:56px;height:56px;border-radius:50%;background:var(--green-100);display:grid;place-items:center;margin:0 auto 16px;font-size:26px">' +
      '<svg viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>' +
      '</div>' +
      '<h4 style="font-size:18px;font-weight:700;color:var(--green-900);margin-bottom:8px">Upload your photo</h4>' +
      '<p style="font-size:13px;color:var(--muted);margin-bottom:20px">Please upload a valid ID or clear selfie photo. This is required to complete your registration.</p>' +
      '<div id="rgPhotoPreview" style="width:110px;height:110px;border-radius:50%;border:3px dashed var(--line);background:var(--bg);display:flex;align-items:center;justify-content:center;margin:0 auto 12px;overflow:hidden;cursor:pointer;transition:.2s">' +
      '<div style="text-align:center;color:var(--muted)">' +
      '<svg viewBox="0 0 24 24" style="font-size:28px;display:block;margin:0 auto 4px"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>' +
      '<span style="font-size:10px;font-weight:600">Click to upload</span>' +
      '</div></div>' +
      '<input type="file" id="rgPhoto" accept="image/*" style="display:none">' +
      '<p style="font-size:11.5px;color:var(--muted);margin-bottom:16px">Valid ID or clear selfie photo</p>' +
      '<div class="err" id="rgPhotoErr" style="text-align:center;margin-bottom:12px"></div>' +
      '<button class="btn-full rg-photo-back" type="button" style="max-width:280px;margin:0 auto 8px;background:var(--bg);color:var(--muted);border:1px solid var(--line)">Back</button>' +
      '<button class="btn-full rg-submit-btn" type="button" style="max-width:280px;margin:0 auto">Create Account</button>' +
      '</div>'
    );

    // Ensure photo step is visible
    $('#rgPhotoStep').css('display', 'block');
    console.log('Photo step added to DOM:', $('#rgPhotoStep').length);
    console.log('Register modal open:', $('#registerModal').hasClass('open'));
    console.log('Register form display:', $('#registerForm').css('display'));
    console.log('Photo step display:', $('#rgPhotoStep').css('display'));

    // Add click handler for photo preview
    $('#rgPhotoPreview').off('click.rgphoto').on('click.rgphoto', function() {
      $('#rgPhoto').click();
    });

    // Preview selected photo
    $(document).off('change.rgphoto').on('change.rgphoto', '#rgPhoto', function() {
      var file = this.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function(e) {
        $('#rgPhotoPreview').html('<img src="' + e.target.result + '" style="width:100%;height:100%;object-fit:cover;border-radius:50%">');
        $('#rgPhotoPreview').css('border', '3px solid var(--green-700)');
        $('#rgPhotoErr').text('');
      };
      reader.readAsDataURL(file);
    });

    // Back button handler
    $(document).off('click.rgphotoback').on('click.rgphotoback', '.rg-photo-back', function() {
      $('#rgPhotoStep').remove();
      $('#rgPage1').show();
      setRgStep(1);
      $('.ovl-close, #registerModal .m-close').show();
      $(document).off('keydown.regblock');
    });

    // Create Account button ? only runs after photo selected
    $(document).off('click.rgsubmit').on('click.rgsubmit', '.rg-submit-btn', async function() {
      var file = $('#rgPhoto')[0] && $('#rgPhoto')[0].files[0];
      if (!file) {
        $('#rgPhotoErr').text('Please upload a photo to continue.');
        $('#rgPhotoPreview').css('border', '3px dashed #b42318');
        return;
      }
      // Validate file type and size
      if (!file.type.startsWith('image/')) {
        $('#rgPhotoErr').text('Please upload an image file (JPG, PNG, etc.).');
        $('#rgPhotoPreview').css('border', '3px dashed #b42318');
        return;
      }
      if (file.size > 5 * 1024 * 1024) { // 5MB limit
        $('#rgPhotoErr').text('Image size must be less than 5MB.');
        $('#rgPhotoPreview').css('border', '3px dashed #b42318');
        return;
      }
      var $btn = $(this).prop('disabled', true).text('Uploading...');
      $('#rgPhotoErr').text('');
      try {
        // Upload photo to Cloudinary first
        var formData = new FormData();
        formData.append('file', file);
        formData.append('upload_preset', 'lokalink_profiles');
        formData.append('folder', 'lokalink/profiles');
        $btn.text('Uploading photo...');
        var res = await fetch('https://api.cloudinary.com/v1_1/osdb0krz/image/upload', { method: 'POST', body: formData });
        var data = await res.json();
        if (!data.secure_url) throw new Error('Photo upload failed');
        
        // NOW create the REAL account with verified email and photo
        $btn.text('Creating account...');
        var cred = await createUserWithEmailAndPassword(auth, rgFormData.loginEmail, rgFormData.pass);
        console.log('? Real account created:', cred.user.uid);
        
        // Send verification email one more time
        try {
          await sendEmailVerification(cred.user);
        } catch(e) {
          console.error('Final verification email send failed:', e);
        }
        
        // Create Firestore user document with photo
        $btn.text('Finalizing...');
        var fullName = rgFormData.first + ' ' + rgFormData.last;
        await setDoc(doc(db, "users", cred.user.uid), {
          uid: cred.user.uid,
          fullName: fullName,
          firstName: rgFormData.first,
          lastName: rgFormData.last,
          firstNameLower: rgFormData.first.toLowerCase(),
          lastNameLower: rgFormData.last.toLowerCase(),
          email: rgFormData.email,
          phone: '',
          loginEmail: rgFormData.loginEmail,
          precinct: rgFormData.precinct.toUpperCase(),
          birthdate: rgFormData.birth,
          sex: rgFormData.sex,
          address: rgFormData.address,
          photoURL: data.secure_url,
          role: "resident",
          accountStatus: "pending_verification",
          isActive: true,
          emailVerifiedAtRegistration: true,
          createdAt: serverTimestamp()
        });
        
        console.log('? Photo uploaded and Firestore user document created!');
        
        // Load resident profile
        await loadResidentProfile(cred.user);
        phoneVerified = false;
        var firstName = rgFormData.first;
        rgFormData = {};
        setRgStep(3);
        $('#rgPhotoStep').remove();
        
        $('#registerForm').append(
          '<div class="done" id="rgSuccess" style="padding:10px 0 0">'+
          '<div class="tick"><svg viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg></div>'+
          '<h4>Registration complete!</h4>'+
          '<p>Welcome to LokaLink, <b>' + esc(firstName) + '</b>! Your account has been created successfully.</p>'+
          '<button class="btn-full rg-done" type="button" style="max-width:260px;margin:24px auto 0">Get started </button>'+
          '</div>'
        );
        
        $(document).off('click.firebaseRegister', '.rg-done').on('click.firebaseRegister', '.rg-done', function() {
          clearRegFormCache();
          $('#rgSuccess').remove();
          $('.ovl-close, #registerModal .m-close').show();
          $(document).off('keydown.regblock');
          $('#rgPage1').show();
          $('#registerForm')[0].reset();
          setRgStep(1);
          closeOvl();
          setTimeout(function() {
            toast('Welcome to LokaLink!', 'success');
          }, 100);
        });
      } catch(e) {
        console.error('Photo upload error:', e);
        $('#rgPhotoErr').text(e.message || 'Failed to upload photo. Please try again.');
        $btn.prop('disabled', false).text('Complete Registration');
      }
    });
  }


  async function createAccount(f, photoURL) {
    if (!isFirebaseConfigured) { $('#rgErr').text('Firebase is not configured yet.').attr('style', 'color: #b42318 !important;'); return; }
    var credential = null;
    try {
      var loginEmail = f.usePhone ? f.phone.replace(/^0/, '') + '@phone.lokalink.com' : f.email;
      credential = await createUserWithEmailAndPassword(auth, loginEmail, f.pass);
      var fullName = f.first + ' ' + f.last;
      await updateProfile(credential.user, { displayName: fullName });
      await credential.user.reload(); // Reload user to ensure auth state is propagated
      await setDoc(doc(db, "users", credential.user.uid), {
        uid: credential.user.uid,
        fullName: fullName,
        firstName: f.first,
        lastName: f.last,
        firstNameLower: f.first.toLowerCase(),
        lastNameLower: f.last.toLowerCase(),
        email: f.usePhone ? '' : f.email,
        phone: f.usePhone ? f.phone : '',
        loginEmail: loginEmail,
        precinct: f.precinct.toUpperCase(),
        birthdate: f.birth,
        sex: f.sex,
        address: f.address,
        photoURL: photoURL || '',
        role: "resident",
        accountStatus: f.usePhone ? "pending_admin_verification" : "pending_verification",
        isActive: true,
        emailVerifiedAtRegistration: !f.usePhone,
        createdAt: serverTimestamp()
      });
      if (f.usePhone) {
        await setDoc(doc(db, "phoneToEmail", f.phone), { email: loginEmail, uid: credential.user.uid });
      }
      await loadResidentProfile(credential.user);
      phoneVerified = false;
      rgFormData = {};
      setRgStep(3);
      $('#rgPage1, #rgPage2').hide();
      if ($('#rgPhotoStep').length) $('#rgPhotoStep').remove();
      $('#registerForm').append(
        '<div class="done" id="rgSuccess" style="padding:10px 0 0">'+
        '<div class="tick"><svg viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg></div>'+
        '<h4>Registration complete!</h4>'+
        '<p>Welcome to LokaLink, <b>' + esc(f.first) + '</b>! Your account has been created successfully.</p>'+
        '<button class="btn-full rg-done" type="button" style="max-width:260px;margin:24px auto 0">Get started </button>'+
        '</div>'
      );
      $(document).off('click.firebaseRegister', '.rg-done').on('click.firebaseRegister', '.rg-done', function() {
        clearRegFormCache();
          $('#rgSuccess').remove();
        $('.ovl-close, #registerModal .m-close').show();
        $(document).off('keydown.regblock');
        $('#rgPage1').show();
        $('#registerForm')[0].reset();
        setRgStep(1);
        closeOvl();
        // Give auth state a moment to settle before closing modal
        setTimeout(function() {
          toast('Welcome to LokaLink, ' + f.first + '!', 'success');
        }, 100);
      });
    } catch (error) {
      console.error("Registration error:", error);
      console.error("Error code:", error.code);
      console.error("Error message:", error.message);
      var message = 'Failed to create an account. ' + (error.message || 'Please try again.');
      if (error.code === 'auth/email-already-in-use') message = 'This email is already registered. Please sign in instead.';
      else if (error.code === 'auth/weak-password') message = 'Password must be at least 8 characters.';
      else if (error.code === 'permission-denied') message = 'System error: ' + error.message;
      if (f.usePhone) {
        $('#rgOtpErr').text(message).attr('style', 'color: #b42318 !important;');
        $('#rgOtp').addClass('error');
      } else {
        fieldErr('rgEmailErr', message);
        if ($('#rgPhotoStep').length) { $('#rgPhotoStep').remove(); $('.ovl-close, #registerModal .m-close').show(); $('#rgPage1').show(); setRgStep(1); }
      }
    }
  }



  // My Requests
  $(document).on('click', '#myRequestsBtn', function (e) { e.preventDefault(); openMyRequests(); });

  // Notifications
  $(document).on('click', '#notificationsBtn', function (e) { e.preventDefault(); openNotifications(); });

  async function openNotifications() {
    if (!isUserLoggedIn()) {
      toast('Please sign in to view notifications.', 'info');
      openOvl('#signinModal');
      return;
    }
    openOvl('#notificationsModal');
    markNotificationsAsRead();
    $('#notificationsList').html('<p style="text-align:center;padding:30px;color:var(--muted)">Loading notifications?</p>');
    try {
      notificationsUnsub = onSnapshot(query(
        collection(db, 'notifications'),
        where('userId', '==', user.uid)
      ), function(snap) {
        var notifs = [];
        snap.forEach(function(d) { notifs.push({ id: d.id, ...d.data() }); });
        renderNotifications(notifs);
      }, function(err) {
        console.error('Real-time notifications listener error:', err);
        $('#notificationsList').html('<p style="text-align:center;padding:30px;color:#b42318">Could not load notifications. Please try again.</p>');
      });
    } catch(e) {
      console.error('Failed to set up notifications listener:', e);
      $('#notificationsList').html('<p style="text-align:center;padding:30px;color:#b42318">Could not load notifications. Please try again.</p>');
    }
  }
  function renderNotifications(notifs) {
    try {

      // Sort by createdAt client-side
      notifs.sort(function(a, b) {
        var da = a.createdAt && a.createdAt.toDate ? a.createdAt.toDate() : new Date(0);
        var db2 = b.createdAt && b.createdAt.toDate ? b.createdAt.toDate() : new Date(0);
        return db2 - da;
      });

      if (!notifs.length) {
        $('#notificationsList').html('<div style="text-align:center;padding:40px;color:var(--muted)"><svg viewBox="0 0 24 24" style="font-size:40px;margin-bottom:12px;display:block;margin-left:auto;margin-right:auto;opacity:.5"><path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"/></svg>No notifications yet.<br><small>You\'ll see updates here.</small></div>');
        return;
      }

      var html = '<div class="notif-list">';
      $.each(notifs, function (_, n) {
        var time = n.createdAt && n.createdAt.toDate ? n.createdAt.toDate().toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}) : '';
        var title = (n.title || '').toLowerCase();
        var typeClass = 'notif-submitted';
        var icon = '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>';
        if (title.includes('ready')) {
          typeClass = 'notif-ready';
          icon = '<svg viewBox="0 0 24 24"><path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/></svg>';
        } else if (title.includes('released')) {
          typeClass = 'notif-released';
          icon = '<svg viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg>';
        } else if (title.includes('approved')) {
          typeClass = 'notif-approved';
          icon = '<svg viewBox="0 0 24 24"><path d="M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/></svg>';
        } else if (title.includes('disapproved') || title.includes('rejected')) {
          typeClass = 'notif-disapproved';
          icon = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/></svg>';
        } else if (title.includes('cancelled')) {
          typeClass = 'notif-cancelled';
          icon = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9 12h6"/></svg>';
        } else if (title.includes('review')) {
          typeClass = 'notif-approved';
          icon = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>';
        }
        var readClass = n.read ? 'notif-read' : 'unread';
        html += '<div class="notif-item ' + typeClass + ' ' + readClass + '" data-id="' + n.id + '">';
        html += '<div class="notif-icon">' + icon + '</div>';
        html += '<div class="notif-body">';
        html += '<div class="notif-title">' + esc(n.title) + '</div>';
        html += '<div class="notif-msg">' + esc(n.message) + '</div>';
        html += '<div class="notif-time">' + time + '</div>';
        if (n.requestId) {
          html += '<a href="#" style="display:inline-flex;align-items:center;gap:4px;margin-top:8px;font-size:12px;color:var(--green-700);font-weight:600;text-decoration:none" data-track="' + n.requestId + '">View Request <svg viewBox="0 0 24 24" style="width:12px;height:12px;stroke:currentColor;fill:none;stroke-width:2"><path d="M5 12h14M12 5l7 7-7 7"/></svg></a>';
        }
        html += '</div>';
        html += '<div class="notif-dot"></div>';
        html += '</div>';
      });
      html += '</div>';
      $('#notificationsList').html(html);
    } catch(e) {
      console.error('Failed to load notifications:', e);
      $('#notificationsList').html('<p style="text-align:center;padding:30px;color:#b42318">Could not load notifications. Please try again.</p>');
    }
  }

  // Track notification from notification
  $(document).on('click', '[data-track]', function(e) {
    e.preventDefault();
    var ref = $(this).data('track');
    closeOvl();
    openTrack(ref);
  });

  // Mark notifications as read when modal is closed
  $(document).on('click', '#notificationsModal .m-close, #notificationsModal', function(e) {
    if (e.target === this || $(e.target).hasClass('m-close')) {
      markNotificationsAsRead();
    }
  });

  async function markNotificationsAsRead() {
    if (!user) return;
    try {
      var snap = await getDocs(query(
        collection(db, 'notifications'),
        where('userId', '==', user.uid)
      ));
      var batch = writeBatch(db);
      var hasUnread = false;
      snap.forEach(function(d) {
        if (!d.data().read) {
          batch.update(d.ref, { read: true });
          hasUnread = true;
        }
      });
      if (hasUnread) {
        await batch.commit();
        $('#notifBadge').prop('hidden', true);
      }
    } catch(e) {
      console.error('Failed to mark notifications as read:', e);
    }
  }

  // Clear all notifications
  $(document).on('click', '#clearNotifsBtn', async function () {
    if (!user) return;
    showConfirm('Clear Notifications', 'Clear all notifications? This cannot be undone.', async function() {
      try {
        var snap = await getDocs(query(collection(db, 'notifications'), where('userId', '==', user.uid)));
        var batch = writeBatch(db);
        snap.forEach(function(d) { batch.delete(d.ref); });
        await batch.commit();
        $('#notifBadge').prop('hidden', true);
        toast('All notifications cleared.', 'success');
        openNotifications();
      } catch(e) {
        console.error('Failed to clear notifications:', e);
        toast('Could not clear notifications. Please try again.', 'error');
      }
    }, false);
  });

  function renderMyRequests(reqs) {
    reqs.sort(function(a, b) {
      var da = a.createdAt && a.createdAt.toDate ? a.createdAt.toDate() : new Date(0);
      var db2 = b.createdAt && b.createdAt.toDate ? b.createdAt.toDate() : new Date(0);
      return db2 - da;
    });

    if (!reqs.length) {
      $('#myRequestsList').html('<div class="my-req-empty"><svg viewBox="0 0 24 24" style="font-size:40px;margin-bottom:12px;display:block;margin-left:auto;margin-right:auto"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>No requests yet.<br><small>Submit a request to see it here.</small></div>');
      return;
    }

    var stageLabels = ['', 'Submitted', 'Under review', 'Approved', 'Ready for pickup', 'Released'];
    var html = '';
    $.each(reqs, function(_, r) {
      var stage = r.stage;
      var statusChip = '';
      if (stage === -1) statusChip = '<span class="chip" style="background:#fde8e8;color:#b42318">Cancelled</span>';
      else if (stage === 0) statusChip = '<span class="chip" style="background:#fde8e8;color:#b42318">Disapproved</span>';
      else if (stage === 5) statusChip = '<span class="chip ok">Released</span>';
      else if (stage === 4) statusChip = '<span class="chip ok">Ready for pickup</span>';
      else if (stage === 3) statusChip = '<span class="chip info">Approved</span>';
      else if (stage === 2) statusChip = '<span class="chip">Under review</span>';
      else statusChip = '<span class="chip">Submitted</span>';

      html += '<div class="my-req-item">';
      html += '<div class="my-req-top"><div><div class="my-req-title">' + esc(r.service) + '</div><div class="my-req-ref">' + r.id + '</div></div>' + statusChip + '</div>';

      // Timeline
      if (stage === -1) {
        html += '<div class="my-req-status-row cancelled"><svg viewBox="0 0 24 24" style="font-size:16px"><path d="M6 6l12 12M18 6 6 18"/></svg>You cancelled this request.</div>';
      } else if (stage === 0) {
        html += '<div class="my-req-status-row disapproved"><svg viewBox="0 0 24 24" style="font-size:16px"><path d="M6 6l12 12M18 6 6 18"/></svg>Disapproved: ' + esc(r.reason || 'No reason provided.') + '</div>';
      } else {
        html += '<div class="my-req-tl">';
        for (var i = 1; i <= 5; i++) {
          var cls = i < stage ? 'done' : (i === stage ? 'cur' : 'pend');
          var dot = cls === 'done' ? '<svg viewBox="0 0 24 24" style="font-size:12px"><path d="m5 12 5 5L20 7"/></svg>' : i;
          html += '<div class="my-req-tl-i ' + cls + '"><div class="my-req-tl-dot ' + cls + '">' + dot + '</div><span>' + stageLabels[i] + '</span></div>';
        }
        html += '</div>';
      }

      // Cancel button ? only for stage 1
      if (stage === 1) {
        html += '<button class="my-req-cancel" data-cancel-req="' + r.id + '"><svg viewBox="0 0 24 24" style="font-size:13px"><path d="M6 6l12 12M18 6 6 18"/></svg>Cancel this request</button>';
      }

      html += '</div>';
    });
    $('#myRequestsList').html(html);

    // Update badge
    var activeCount = reqs.filter(function(r) { return r.stage >= 1 && r.stage <= 4; }).length;
    if (activeCount > 0) {
      $('#reqBadge').text(activeCount).prop('hidden', false);
    } else {
      $('#reqBadge').prop('hidden', true);
    }
  }

  async function openMyRequests() {
    if (!isUserLoggedIn()) {
      toast('Please sign in to view your requests.', 'info');
      openOvl('#signinModal');
      return;
    }
    openOvl('#myRequestsModal');
    $('#reqBadge').prop('hidden', true); // Clear My Requests badge when viewing
    $('#myRequestsList').html('<p style="text-align:center;padding:30px;color:var(--muted)">Loading your requests?</p>');
    try {
      // Clean up previous listener if exists
      if (myRequestsUnsub) {
        myRequestsUnsub();
        myRequestsUnsub = null;
      }
      // Set up real-time listener
      myRequestsUnsub = onSnapshot(query(
        collection(db, 'requests'),
        where('uid', '==', user.uid)
      ), function(snap) {
        var reqs = [];
        snap.forEach(function(d) { reqs.push({ id: d.id, ...d.data() }); });
        renderMyRequests(reqs);
      }, function(err) {
        console.error('Real-time listener error:', err);
        $('#myRequestsList').html('<p style="text-align:center;padding:30px;color:#b42318">Could not load requests. Please try again.</p>');
      });
    } catch(e) {
      console.error('Failed to set up listener:', e);
      $('#myRequestsList').html('<p style="text-align:center;padding:30px;color:#b42318">Could not load requests. Please try again.</p>');
    }
  }

  // Cancel from My Requests
  $(document).on('click', '[data-cancel-req]', async function () {
    var access = await checkUserAccess();
    if (!access.allowed) {
      if (access.reason === 'disabled') {
        showAccountDisabled();
      } else if (access.reason === 'admin') {
        openOvl('#signinModal');
        $('#siPassErr').text(access.message).addClass('show');
      } else {
        toast('Please sign in to manage your requests.', 'info');
        openOvl('#signinModal');
      }
      return;
    }
    var refId = $(this).data('cancel-req');
    showConfirm('Cancel Request', 'Are you sure you want to cancel this request?', async function() {
      try {
        var reqSnap = await getDoc(doc(db, 'requests', refId));
        if (!reqSnap.exists()) { toast('Request not found.', 'error'); return; }
        var currentStage = reqSnap.data().stage;
        if (currentStage !== 1) {
          if (currentStage === 0) toast('This request has already been disapproved and cannot be cancelled.', 'warning');
          else if (currentStage === -1) toast('This request has already been cancelled.', 'warning');
          else if (currentStage >= 3) toast('This request has already been approved and cannot be cancelled.', 'warning');
          else toast('This request cannot be cancelled at this stage.', 'warning');
          return;
        }
        await updateDoc(doc(db, 'requests', refId), { stage: -1, updatedAt: serverTimestamp() });
        await updateDoc(doc(db, 'tracking', refId), { stage: -1 });
        try {
          var notifSnap = await getDocs(query(collection(db, 'notifications'), where('userId', '==', user.uid), where('requestId', '==', refId)));
          if (!notifSnap.empty) {
            await updateDoc(notifSnap.docs[0].ref, { title: 'Request Cancelled', message: 'Your request has been cancelled.', read: false, createdAt: serverTimestamp() });
          }
        } catch (e) { console.error('Cancel notification update failed:', e); }
        toast('Request cancelled.', 'success');
        openMyRequests();
      } catch (e) {
        console.error('Cancel failed:', e);
        toast('Could not cancel. Please try again.', 'error');
      }
    }, false);
  });

  // My Profile
  $(document).on('click', '#myProfileBtn', function(e) { e.preventDefault(); openMyProfile(); });

  async function openMyProfile() {
    if (!isUserLoggedIn()) {
      toast('Please sign in to view your profile.', 'info');
      openOvl('#signinModal');
      return;
    }
    openOvl('#myProfileModal');
    try {
      var snap = await getDoc(doc(db, 'users', user.uid));
      var d = snap.exists() ? snap.data() : {};
      $('#pfFirst').val(d.firstName || '');
      $('#pfLast').val(d.lastName || '');
      $('#pfPrecinct').val(d.precinct || '');
      $('#pfBirth').val(d.birthdate || '');
      $('#pfSex').val(d.sex || '');
      $('#pfAddress').val(d.address || '');
      
      // Display email or phone number (whichever was registered)
      if (d.email) {
        $('#pfEmail').val(d.email);
      } else if (d.phone) {
        $('#pfEmail').val(d.phone);
      } else if (user.email && user.email.endsWith('@phone.lokalink.com')) {
        // Extract phone number from the login email format
        var phoneNum = user.email.replace('@phone.lokalink.com', '');
        $('#pfEmail').val('0' + phoneNum);
      } else {
        $('#pfEmail').val(user.email || '');
      }

      // Show photo
      if (d.photoURL) {
        $('#pfPhotoPreview').html('<img src="' + d.photoURL + '" style="width:100px;height:100px;object-fit:cover;border-radius:50%;border:3px solid var(--green-700);display:block;margin:0 auto 10px">');
      } else {
        $('#pfPhotoPreview').html('<div style="width:100px;height:100px;border-radius:50%;background:var(--green-100);display:grid;place-items:center;margin:0 auto 10px;font-size:36px;color:var(--green-700)"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg></div>');
      }

      $('#pfErr, #pfMsg').text('');
    } catch (e) {
      console.error('Load profile failed:', e);
    }
  }

  // Add click handler for profile photo upload button
  $(document).on('click', '#pfUploadBtn', function() {
    $('#pfPhotoInput').click();
  });

  // Upload new photo from My Profile
  $(document).on('change', '#pfPhotoInput', async function() {
    var access = await checkUserAccess();
    if (!access.allowed) {
      if (access.reason === 'disabled') {
        showAccountDisabled();
      } else if (access.reason === 'admin') {
        openOvl('#signinModal');
        $('#siPassErr').text(access.message).addClass('show');
      }
      return;
    }
    var file = this.files[0];
    if (!file) return;
    var $btn = $('#pfUploadBtn').prop('disabled', true).text('Uploading...');
    try {
      var formData = new FormData();
      formData.append('file', file);
      formData.append('upload_preset', 'lokalink_profiles');
      formData.append('folder', 'lokalink/profiles');
      var res = await fetch('https://api.cloudinary.com/v1_1/osdb0krz/image/upload', {
        method: 'POST',
        body: formData
      });
      var data = await res.json();
      if (data.secure_url) {
        await updateDoc(doc(db, 'users', user.uid), { photoURL: data.secure_url });
        $('#pfPhotoPreview').html('<img src="' + data.secure_url + '" style="width:100px;height:100px;object-fit:cover;border-radius:50%;border:3px solid var(--green-700);display:block;margin:0 auto 10px">');
        toast('Photo updated!', 'success');
      }
    } catch (e) {
      console.error('Photo upload failed:', e);
      toast('Photo upload failed. Please try again.', 'error');
    } finally {
      $btn.prop('disabled', false).text('Change photo');
    }
  });

  // Make all profile fields read-only
  $('#pfFirst, #pfLast, #pfPrecinct, #pfBirth, #pfSex, #pfAddress, #pfEmail').prop('readonly', true).css({'opacity': '.6', 'cursor': 'not-allowed'});
  $('#pfSex').prop('disabled', true);
  $('#profileForm [type="submit"]').hide();

  $('#profileForm').on('submit', function(e) {
    e.preventDefault();
  });

  // Tracker
  var stages = [
    { t: 'Submitted', d: '' },
    { t: 'Under review', d: 'Your resident details are being verified.' },
    { t: 'Approved', d: 'Your request was approved by barangay personnel.' },
    { t: 'Ready for pickup', d: 'Your signed document is ready at the release window.' },
    { t: 'Released', d: 'The document was released to the resident.' }
  ];

  function fmtDate(t) {
    return t.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) + ' ? ' +
           t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  function renderTrackingStatus(r, ref) {
    var html = '';
    if (r.stage === 0) {
      html = '<div class="t-card"><div><small>' + esc(r.title) + '</small><strong>' + esc(ref) + '</strong></div>' +
        '<span class="chip danger">DISAPPROVED</span></div><div class="tl">' +
        '<div class="tl-i cur"><div class="dot"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></div><div><h5>Disapproved</h5><p>' + esc(r.reason || 'No reason provided.') + '</p></div></div></div>';
    } else if (r.stage === -1) {
      html = '<div class="t-card"><div><small>' + esc(r.title) + '</small><strong>' + esc(ref) + '</strong></div>' +
        '<span class="chip">CANCELLED</span></div><div class="tl">' +
        '<div class="tl-i cur"><div class="dot"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></div><div><h5>Cancelled by resident</h5><p>The resident cancelled this request.</p></div></div></div>';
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
    $('#trResult').html(html);
  }

  function setupTrackingListener(ref) {
    // Clean up previous listener
    if (trackingUnsub) {
      trackingUnsub();
      trackingUnsub = null;
    }

    if (!ref || !/^LL-\d{4}-[A-Z2-9]{8}$/.test(ref) || !isFirebaseConfigured) {
      $('#trResult').html('<p class="err">Enter a valid reference number, for example LL-2026-K7M4P2XQ.</p>');
      return;
    }

    $('#trResult').html('<p class="hint" style="margin-top:20px">Loading status?</p>');

    trackingUnsub = onSnapshot(doc(db, 'tracking', ref), function(snap) {
      if (!snap.exists()) {
        $('#trResult').html('<p class="err">No request found for ' + esc(ref) + '. Check the reference number and try again.</p>');
        return;
      }
      var d = snap.data();
      var r = { title: d.service, stage: +d.stage || 1, reason: d.reason || '',
                date: fmtDate(d.createdAt && d.createdAt.toDate ? d.createdAt.toDate() : new Date()) };
      renderTrackingStatus(r, ref);
    }, function(error) {
      console.error('Tracking listener error:', error);
      $('#trResult').html('<p class="err">Unable to check the status right now. Please try again.</p>');
    });
  }

  function checkStatus() {
    var ref = $.trim($('#trRef').val()).toUpperCase();
    if (!ref) {
      $('#trResult').html('<p class="err">Enter your reference number, for example LL-2026-K7M4P2XQ.</p>');
      return;
    }
    setupTrackingListener(ref);
  }

  function openTrack(ref) {
    openOvl('#trackModal');
    $('#trRef').val(ref || '');
    if (ref) setupTrackingListener(ref); else $('#trResult').empty();
  }
  $('#trackForm').on('submit', function (e) { e.preventDefault(); checkStatus(); });

  $('#trSearchBtn').on('click', function() { var ref = $.trim($('#trRef').val()).toUpperCase(); $('#trErr').text('').hide(); if (!ref) { $('#trErr').text('Please enter a tracking number.').show(); return; } setupTrackingListener(ref); });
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

    if (u && u.photoURL) {
      $('#userAv').html('<img src="' + u.photoURL + '" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">').hide();
    } else {
      $('#userAv').html(u ? initials(profile.name) : '').hide();
    }

    $('#userName').text(u ? profile.name.split(' ')[0] : '').hide();
  }

  async function loadResidentProfile(firebaseUser) {
    const profileRef = doc(db, "users", firebaseUser.uid);
    const profileSnap = await getDoc(profileRef);
    const data = profileSnap.exists() ? profileSnap.data() : {};

    // Block disabled accounts
    if (data.accountStatus === 'disabled') {
      await signOut(auth);
      showAccountDisabled();
      return;
    }

    setUser({
      uid: firebaseUser.uid,
      email: firebaseUser.email || '',
      name: data.fullName || firebaseUser.displayName || (firebaseUser.email || 'Resident').split('@')[0],
      precinct: data.precinct || '',
      address: data.address || '',
      photoURL: data.photoURL || '',
      role: data.role || 'resident',
      emailVerifiedAtRegistration: data.emailVerifiedAtRegistration || false
    });

    // Watch for the account being disabled while the resident is on the site
    watchAccountStatus(firebaseUser.uid);

    // Update active requests badge
    try {
      var snap = await getDocs(query(collection(db, 'requests'), where('uid', '==', firebaseUser.uid)));
      var activeCount = 0;
      snap.forEach(function(d) { var s = d.data().stage; if (s >= 1 && s <= 4) activeCount++; });
      if (activeCount > 0) $('#reqBadge').text(activeCount).prop('hidden', false);
      else $('#reqBadge').prop('hidden', true);
    } catch(e) { console.error('Badge count failed:', e); }

    // Update notification badge
    try {
      var notifSnap = await getDocs(query(
        collection(db, 'notifications'),
        where('userId', '==', firebaseUser.uid)
      ));
      var notifCount = 0;
      notifSnap.forEach(function(d) { if (!d.data().read) notifCount++; });
      lastNotifCount = notifCount;
      if (notifCount > 0) $('#notifBadge').text(notifCount > 9 ? '9+' : notifCount).prop('hidden', false);
      else $('#notifBadge').prop('hidden', true);
    } catch(e) {
      console.error('Notification badge count failed:', e);
      $('#notifBadge').prop('hidden', true);
    }

    // Set up real-time notification listener
    console.log('firebaseUser.uid for listener:', firebaseUser.uid);
    setupNotificationListener(firebaseUser.uid);
  }

  function setupNotificationListener(userId) {
        if (notificationsUnsub) {
      notificationsUnsub();
      notificationsUnsub = null;
    }

        notificationsUnsub = onSnapshot(query(
      collection(db, 'notifications'),
      where('userId', '==', userId)
    ), function(snap) {
      var unreadCount = 0;
      var newNotification = null;

            snap.forEach(function(d) {
        var data = d.data();
        if (!data.read) {
          unreadCount++;
          if (!newNotification) newNotification = { id: d.id, ...data };
        }
      });

      // Update badge
      if (unreadCount > 0) {
        $('#notifBadge').text(unreadCount > 9 ? '9+' : unreadCount).prop('hidden', false);
      } else {
        $('#notifBadge').prop('hidden', true);
      }

      // Show toast only for new notifications after initial load
      if (!firstNotifLoad && unreadCount > lastNotifCount && newNotification) {
        toast(newNotification.title || 'New notification');
      }
      firstNotifLoad = false;
      lastNotifCount = unreadCount;
    }, function(err) {
      console.error('Notification listener error:', err);
    });
  }

  onAuthStateChanged(auth, async function (firebaseUser) {
    if (!firebaseUser) {
      setUser(null);
      if (notificationsUnsub) { notificationsUnsub(); notificationsUnsub = null; }
      if (statusUnsub) { statusUnsub(); statusUnsub = null; }
      lastNotifCount = 0;
      firstNotifLoad = true;
      return;
    }
    try {
      const access = await checkUserAccess();
      if (!access.allowed) {
        if (access.reason === 'disabled') {
          setUser(null);
          showAccountDisabled();
        } else if (access.reason === 'admin') {
          setUser(null);
          openOvl("#signinModal");
          $("#siPassErr").text(access.message).addClass("show");
        } else if (access.reason === 'not_authenticated') {
          setUser(null);
          await signOut(auth);
        } else if (access.reason === 'no_profile') {
          // Don't sign out yet - profile might still be syncing
          console.log('Profile not found yet, retrying in 1s');
          setTimeout(function() {
            if (auth.currentUser) {
              auth.currentUser.reload().catch(function(e) {
                if (e.code === 'auth/user-token-expired') {
                  console.log('Token expired, signing out');
                  signOut(auth).catch(function() {});
                } else {
                  console.error('Reload error:', e);
                }
              });
            }
          }, 1000);
        } else {
          // For other errors, try to load profile anyway
          await loadResidentProfile(firebaseUser);
        }
        return;
      }
      await loadResidentProfile(firebaseUser);
      // Check if user is trying to access a protected page via direct URL
      var currentPath = window.location.pathname;
      if (currentPath.includes('/dashboard') || currentPath.includes('/requests') || currentPath.includes('/profile')) {
        // These are protected pages - ensure user is properly authenticated
        if (!user) {
          await signOut(auth);
          window.location.href = '/Resident/index.html';
          return;
        }
      }
    } catch (error) {
      console.error("Session check failed:", error);
      setUser(null);
    }
  });
  $('#logoutBtn').on('click', async function () {
    try {
      await signOut(auth);
      closeModal();
      closeOvl();
      toast('You have been logged out.', 'success');
    } catch (error) {
      toast('Unable to log out. Please try again.', 'error');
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

  $('#fpSendCode').off('click').on('click', async function () {
    var email = $.trim($('#fpEmail').val()).toLowerCase();
    $('#fpErr').text('');
    $('#fpMsg').text('');
    $('#fpEmail').removeClass('error');
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      $('#fpErr').text('Enter a valid email address.').attr('style', 'color: #b42318 !important;');
      $('#fpEmail').addClass('error');
      return;
    }
    if (!isFirebaseConfigured) { $('#fpErr').text('Firebase is not configured yet. Add your project settings to firebase.js.'); return; }

    var $btn = $(this);
    $btn.prop('disabled', true).text('Sending OTP...');
    try {
      var res = await fetch('https://lokalink-sms-api.vercel.app/api/send-otp-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email })
      });
      var data = await res.json();
      fpResetEmail = email;
      openOvl('#fpOtpModal');
      $('#fpOtpDesc').text('We sent a 6-digit code to ' + email + '. Enter it below.');
      $('#fpOtp').val('').focus();
      $btn.prop('disabled', false).text('Send OTP');
    } catch (error) {
      console.error('Email OTP error:', error);
      $('#fpErr').text(error.message || 'Failed to send OTP. Please try again.').attr('style', 'color: #b42318 !important;');
      $btn.prop('disabled', false).text('Send OTP');
    }
  });

  // The reset email link is handled by Firebase's hosted password-reset flow.
  $('#forgotForm').off('submit').on('submit', function (e) {
    e.preventDefault();
    var usePhone = $('#fpUsePhone').hasClass('active');
    if (usePhone) {
      $('#fpSendOtp').trigger('click');
    } else {
      $('#fpSendCode').trigger('click');
    }
  });
  // Enter key on email/phone input triggers the correct button
  $('#fpEmail').off('keydown.fp').on('keydown.fp', function(e) {
    if (e.key === 'Enter') { e.preventDefault(); $('#fpSendCode').trigger('click'); }
  });
  $('#fpPhone').off('keydown.fp').on('keydown.fp', function(e) {
    if (e.key === 'Enter') { e.preventDefault(); $('#fpSendOtp').trigger('click'); }
  });
  // Enter key on OTP input triggers verify
  $('#fpOtp').off('keydown.fp').on('keydown.fp', function(e) {
    if (e.key === 'Enter') { e.preventDefault(); $('#fpResetBtn').trigger('click'); }
  });

  // Toggle Email/Phone in Forgot Password
  $('#fpUseEmail').on('click', function() {
    $(this).addClass('active'); $('#fpUsePhone').removeClass('active');
    $('#fpEmailSection').show(); $('#fpPhoneSection').hide();
  });
  $('#fpUsePhone').on('click', function() {
    $(this).addClass('active'); $('#fpUseEmail').removeClass('active');
    $('#fpPhoneSection').show(); $('#fpEmailSection').hide();
  });

  // OTP store for password reset
  var fpOtpStore = {};
  var fpResetEmail = '';
  var fpResetPhone = '';
  var fpLastOtpSent = 0;
  var fpOtpCooldown = 60000; // 60 seconds cooldown
  var fpResendTimer = null;

  function getFpOtpState(key) {
    try { var r = localStorage.getItem('fp_otp_' + key); return r ? JSON.parse(r) : null; } catch(e) { return null; }
  }
  function saveFpOtpState(key, state) {
    try { localStorage.setItem('fp_otp_' + key, JSON.stringify(state)); } catch(e) {}
  }
  function clearFpOtpState(key) {
    try { localStorage.removeItem('fp_otp_' + key); } catch(e) {}
  }

  function startFpResendCooldown(key) {
    var state = getFpOtpState(key) || {};
    state.resendUnlockAt = Date.now() + OTP_RESEND_COOLDOWN * 1000;
    saveFpOtpState(key, state);
    fpLastOtpSent = Date.now();

    var $btn = $('#fpResendOtp');
    clearInterval(fpResendTimer);
    fpResendTimer = setInterval(function() {
      var remaining = Math.ceil((state.resendUnlockAt - Date.now()) / 1000);
      if (remaining <= 0) {
        clearInterval(fpResendTimer);
        $btn.prop('disabled', false).text('Resend OTP');
      } else {
        $btn.prop('disabled', true).text('Resend OTP (' + remaining + 's)');
      }
    }, 1000);
  }

  // Send password reset link via email
  $('#fpSendCode').off('click').on('click', async function () {
    var email = $.trim($('#fpEmail').val());
    $('#fpErr').text('');
    $('#fpEmail').removeClass('error');

    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      $('#fpErr').text('Enter a valid email address.').attr('style', 'color: #b42318 !important;');
      $('#fpEmail').addClass('error');
      return;
    }

    var $btn = $(this).prop('disabled', true).text('Sending...');
    try {
      // Check if email exists in Firestore (search by loginEmail or email field)
      var usersSnap = await getDocs(query(
        collection(db, 'users'),
        where('loginEmail', '==', email)
      ));
      
      var userDoc = null;
      if (usersSnap.empty) {
        // Also try searching by email field (for phone users)
        var usersSnap2 = await getDocs(query(
          collection(db, 'users'),
          where('email', '==', email)
        ));
        if (usersSnap2.empty) {
          throw new Error('This email is not registered.');
        }
        userDoc = usersSnap2.docs[0];
      } else {
        userDoc = usersSnap.docs[0];
      }
      
      // Store user info for backend
      window.fpResetUid = userDoc.id;
      window.fpResetEmail = email; 

      // Generate OTP for email users
      var generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
      console.log('Generated OTP for email:', generatedOtp);

      // Store OTP with email as key
      fpOtpStore[email] = {
        otp: generatedOtp,
        expires: Date.now() + 10 * 60 * 1000
      };
      fpResetEmail = email; 
      window.fpResetEmail = email; 

      // Send OTP via backend API
      try {
        var emailRes = await fetch('https://lokalink-sms-api.vercel.app/api/send-otp-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email, otp: generatedOtp })
        });
        if (!emailRes.ok) {
          var emailErr = await emailRes.json();
          console.warn('Backend OTP email failed:', emailErr);
        }
      } catch(emailError) {
        console.warn('OTP email failed:', emailError);
      }

      // Initialize OTP state
      saveFpOtpState(email, {
        attempts: 0,
        resendCount: 0,
        resendUnlockAt: Date.now() + OTP_RESEND_COOLDOWN * 1000
      });

      // Show OTP modal
      closeOvl();
      openOvl('#fpOtpModal');
      $('#fpOtpDesc').text('We sent a 6-digit code to ' + email + '. Enter it below.');
      $('#fpOtp').val('');
      $('#fpOtpBoxes .otp-box').val('').removeClass('filled error');
      setTimeout(function(){ $('#fpOtpBoxes .otp-box').first().focus(); }, 100);

      toast('OTP sent to ' + email, 'success');
    } catch (error) {
      console.error('Password reset email error:', error);
      var msg = error.message || 'Failed to send reset email.';
      if (error.code === 'auth/user-not-found') msg = 'This email is not registered.';
      $('#fpErr').text(msg).attr('style', 'color: #b42318 !important;');
    } finally {
      $btn.prop('disabled', false).text('Send reset link');
    }
  });

  // Send OTP for password reset via phone
  $('#fpSendOtp').off('click').on('click', async function () {
    console.log('=== Send OTP Clicked ===');
    var $btn = $(this).prop('disabled', true).text('Sending OTP...');
    var phone = $.trim($('#fpPhone').val());
    $('#fpErr').text('');
    $('#fpPhone').removeClass('error');

    console.log('Phone entered:', phone);

    if (!phone || !/^09\d{9}$/.test(phone.replace(/-/g, ""))) {
      $('#fpErr').text('Enter a valid phone number.').attr('style', 'color: #b42318 !important;');
      $('#fpPhone').addClass('error');
      $btn.prop('disabled', false).text('Send OTP');
      return;
    }

    // Check cooldown and rate limits from localStorage
    var fpState = getFpOtpState(phone) || {};
    if (fpState.resendUnlockAt && Date.now() < fpState.resendUnlockAt) {
      var secs = Math.ceil((fpState.resendUnlockAt - Date.now()) / 1000);
      $('#fpErr').text('Please wait ' + secs + ' seconds before requesting another OTP.').attr('style', 'color: #b42318 !important;');
      $btn.prop('disabled', false).text('Send OTP');
      return;
    }
    if ((fpState.resendCount || 0) >= OTP_MAX_RESENDS) {
      $('#fpErr').text('Maximum OTP request limit reached. Please try again later.').attr('style', 'color: #b42318 !important;');
      $btn.prop('disabled', false).text('Send OTP');
      return;
    }

    // Generate 6-digit OTP
    var generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
    console.log('Generated OTP:', generatedOtp);

    try {
      // Format phone number with country code if needed
      var phoneToSend = phone;
      if (phoneToSend.startsWith('09')) {
        phoneToSend = '+63' + phoneToSend.substring(1);
      }
      console.log('Phone to send:', phoneToSend);

      // Send OTP via TextBee (without deviceId - will use default/enabled device)
      var res = await fetch('https://api.textbee.dev/api/v1/gateway/send-sms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': TEXTBEE_API_KEY
        },
        body: JSON.stringify({
          recipients: [phoneToSend],
          message: 'Your LokaLink password reset code is: ' + generatedOtp + '. Valid for 10 minutes.'
        })
      });

      console.log('API Response Status:', res.status);

      if (!res.ok) {
        var errorData = await res.json();
        console.error('TextBee error:', errorData);
        throw new Error(errorData.message || errorData.error || 'Failed to send OTP');
      }

      var responseData = await res.json();
      console.log('Password Reset TextBee API Response:', responseData);

      // Update last sent time
      fpLastOtpSent = Date.now();

      // Store OTP
      fpOtpStore[phone] = {
        otp: generatedOtp,
        expires: Date.now() + 10 * 60 * 1000
      };
      fpResetPhone = phone;

      // Initialize state and start cooldown
      saveFpOtpState(phone, {
        attempts: 0,
        resendCount: (fpState.resendCount || 0) + 1,
        resendUnlockAt: Date.now() + OTP_RESEND_COOLDOWN * 1000
      });
      startFpResendCooldown(phone);

      // Show OTP modal
      closeOvl();
      openOvl('#fpOtpModal');
      $('#fpOtpDesc').text('We sent a 6-digit code to ' + phone + '. Enter it below.');
      $('#fpOtp').val('');
      $('#fpOtpBoxes .otp-box').val('').removeClass('filled error');
      setTimeout(function(){ $('#fpOtpBoxes .otp-box').first().focus(); }, 100);
      $('#fpOtpErr').text('');

      toast('OTP sent to ' + phone);
    } catch (error) {
      console.error('SMS send error:', error);
      console.error('Error details:', error.message);

      // Fallback: Show OTP in modal even if SMS fails
      fpOtpStore[phone] = {
        otp: generatedOtp,
        expires: Date.now() + 10 * 60 * 1000
      };
      fpResetPhone = phone;

      closeOvl();
      openOvl('#fpOtpModal');
      $('#fpOtpDesc').text('SMS failed. Your OTP is: ' + generatedOtp);
      $('#fpOtp').val('').focus();
      $('#fpOtpErr').text('');

      toast('OTP: ' + generatedOtp + ' (SMS failed, use this code)');
    } finally {
      $btn.prop('disabled', false).text('Send OTP');
    }
  });

  // Verify OTP and reset password
  $('#fpResetBtn').off('click').on('click', async function () {
    var otp = $.trim($('#fpOtp').val());
    var newPass = $('#fpNewPass').val();
    var confirmPass = $('#fpConfirmPass').val();

    $('#fpOtp').removeClass('error');
    $('#fpNewPass').removeClass('error');
    $('#fpConfirmPass').removeClass('error');
    $('#fpOtpErr').text('');

    // Check if password section is visible
    var isPasswordSectionVisible = $('#fpNewPassModal').attr('aria-hidden') === 'false';

    if (!isPasswordSectionVisible) {
      // Step 1: Verify OTP only
      console.log('Verifying OTP...');
      console.log('Entered OTP:', otp);
      console.log('Stored phone:', fpResetPhone);
      console.log('OTP Store:', fpOtpStore);

      // Determine which identifier is being used (email or phone)
      var fpResetIdentifier = window.fpResetEmail || fpResetPhone;
      var isEmailReset = !!window.fpResetEmail;

      if (!otp || otp.length !== 6 || !/^\d{6}$/.test(otp)) {
        $('#fpOtpErr').text('Enter the 6-digit OTP code (numbers only).').attr('style', 'color: #b42318 !important;');
        $('#fpOtpBoxes .otp-box').addClass('error');
        return;
      }

      // Check lockout
      var fpState = getFpOtpState(fpResetIdentifier) || {};
      if (fpState.lockedUntil && Date.now() < fpState.lockedUntil) {
        var mins = Math.ceil((fpState.lockedUntil - Date.now()) / 60000);
        $('#fpOtpErr').text('Too many incorrect attempts (5 max). Please try again in ' + mins + ' minute(s).').attr('style', 'color: #b42318 !important;');
        $('#fpResetBtn').prop('disabled', true);
        $('#fpOtp').prop('disabled', true).addClass('error');
        return;
      }

      var $btn = $(this);
      $btn.prop('disabled', true).text('Verifying OTP...');

      try {
        if (isEmailReset) {
          // Verify via Vercel for email users
          var res = await fetch('https://lokalink-sms-api.vercel.app/api/verify-otp-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: window.fpResetEmail, otp: otp })
          });
          var data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Invalid OTP');
        } else {
          // Verify locally for phone users
          var stored = fpOtpStore[fpResetIdentifier];
          if (!stored) throw new Error('No OTP found. Please request a new one.');
          if (Date.now() > stored.expires) throw new Error('OTP has expired. Please request a new one.');
          if (otp !== stored.otp) throw new Error('Invalid OTP. Try again.');
        }

        // OTP verified - open new password modal
        clearFpOtpState(fpResetIdentifier);
        openOvl('#fpNewPassModal');
        document.getElementById('fpNewPass').removeAttribute('readonly');
        document.getElementById('fpNewPass').focus();
        $btn.prop('disabled', false).text('Verify OTP');

      } catch (error) {
        console.error('OTP verification error:', error);
        // Track failed attempts for phone OTP
        if (!isEmailReset) {
          var fpState = getFpOtpState(fpResetIdentifier) || { attempts: 0 };
          fpState.attempts = (fpState.attempts || 0) + 1;
          var attemptsLeft = OTP_MAX_ATTEMPTS - fpState.attempts;
          if (fpState.attempts >= OTP_MAX_ATTEMPTS) {
            fpState.lockedUntil = Date.now() + OTP_LOCKOUT_MS;
            saveFpOtpState(fpResetIdentifier, fpState);
            $('#fpOtpErr').text('Too many incorrect attempts. OTP verification is locked for 15 minutes.').attr('style', 'color: #b42318 !important;');
            $('#fpResetBtn').prop('disabled', true);
            $('#fpOtp').prop('disabled', true).addClass('error');
          } else {
            saveFpOtpState(fpResetIdentifier, fpState);
            $('#fpOtpErr').text((error.message || 'Invalid OTP.') + ' ' + attemptsLeft + ' attempt(s) remaining.').attr('style', 'color: #b42318 !important;');
            if (error.message && (error.message.includes('Invalid OTP') || error.message.includes('expired'))) {
              $('#fpOtp').addClass('error');
            }
          }
        } else {
          $('#fpOtpErr').text(error.message || 'Failed to verify OTP.').attr('style', 'color: #b42318 !important;');
          if (error.message && (error.message.includes('Invalid OTP') || error.message.includes('expired'))) {
            $('#fpOtp').addClass('error');
          }
        }
      } finally {
        if (!$('#fpNewPassModal').attr('aria-hidden') === 'false') {
          $btn.prop('disabled', false).text('Verify OTP');
        }
      }
    } else {
      // Step 2: Update password
      if (!newPass || newPass.length < 8) {
        $('#fpOtpErr').text('Password must be at least 8 characters.').attr('style', 'color: #b42318 !important;');
        $('#fpNewPass').addClass('error');
        return;
      }

      if (newPass !== confirmPass) {
        $('#fpNewPassErr').text('Passwords do not match.');
        $('#fpConfirmPass').addClass('error');
        return;
      }

      var $btn = $(this).find('[type="submit"]').prop('disabled', true).text('Updating...');
      var fpResetIdentifier2 = window.fpResetEmail || fpResetPhone;
      var isEmailReset2 = !!window.fpResetEmail;
      // Extract phone number from loginEmail if phone field is empty
      var phoneToSend = fpResetPhone || '';
      if (!isEmailReset2 && !phoneToSend) {
        // Try to get phone from user document
        try {
          var userDoc = await getDoc(doc(db, "users", window.fpResetUid));
          if (userDoc.exists()) {
            var userData = userDoc.data();
            if (userData.phone && userData.phone.trim() !== '') {
              phoneToSend = userData.phone;
            } else if (userData.loginEmail && userData.loginEmail.includes('@phone.lokalink.com')) {
              // Extract phone number from loginEmail (e.g., 9947117659@phone.lokalink.com -> 09947117659)
              var phoneFromEmail = userData.loginEmail.split('@')[0];
              if (phoneFromEmail.length === 10) {
                phoneToSend = '0' + phoneFromEmail;
              } else {
                phoneToSend = phoneFromEmail;
              }
            }
          }
        } catch(e) {
          console.error('Error getting user document:', e);
        }
      }
      try {
        var res = await fetch('https://lokalink-sms-api.vercel.app/api/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: isEmailReset2
            ? JSON.stringify({ email: window.fpResetEmail, newPassword: newPass })
            : JSON.stringify({ phone: phoneToSend, newPassword: newPass })
        });
        var data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to update password');
        delete fpOtpStore[fpResetIdentifier3];
        fpResetPhone = '';
        fpResetEmail = '';
        window.fpResetEmail = '';
      closeOvl();
      toast('Password updated! Please sign in with your new password.', 'success');
      } catch (error) {
        console.error('Password update error:', error);
        $('#fpNewPassErr').text(error.message || 'Failed to update password.');
      } finally {
        $btn.prop('disabled', false).text('Update Password');
      }
    }
  });
  // New Password Form submit
  $('#fpNewPassForm').on('submit', async function(e) {
    e.preventDefault();
    var newPass = $('#fpNewPass').val();
    var confirmPass = $('#fpConfirmPass').val();
    $('#fpNewPassErr').text('');

    if (!newPass || newPass.length < 8) {
      $('#fpNewPassErr').text('Password must be at least 8 characters.');
      return;
    }
    if (newPass !== confirmPass) {
      $('#fpNewPassErr').text('Passwords do not match.');
      return;
    }

    var $btn = $(this).find('[type="submit"]').prop('disabled', true).text('Updating...');
    var fpResetIdentifier3 = window.fpResetEmail || fpResetPhone;
    var isEmailReset3 = !!window.fpResetEmail;
    // Extract phone number from loginEmail if phone field is empty
    var phoneToSend = fpResetPhone || '';
    if (!isEmailReset3 && !phoneToSend) {
      // Try to get phone from user document
      try {
        var userDoc = await getDoc(doc(db, "users", window.fpResetUid));
        if (userDoc.exists()) {
          var userData = userDoc.data();
          if (userData.phone && userData.phone.trim() !== '') {
            phoneToSend = userData.phone;
          } else if (userData.loginEmail && userData.loginEmail.includes('@phone.lokalink.com')) {
            // Extract phone number from loginEmail (e.g., 9947117659@phone.lokalink.com -> 09947117659)
            var phoneFromEmail = userData.loginEmail.split('@')[0];
            if (phoneFromEmail.length === 10) {
              phoneToSend = '0' + phoneFromEmail;
            } else {
              phoneToSend = phoneFromEmail;
            }
          }
        }
      } catch(e) {
        console.error('Error getting user document:', e);
      }
    }
    try {
      var res = await fetch('https://lokalink-sms-api.vercel.app/api/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: isEmailReset3
          ? JSON.stringify({ email: window.fpResetEmail, newPassword: newPass })
          : JSON.stringify({ phone: phoneToSend, newPassword: newPass })
      });
      var data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update password');
      delete fpOtpStore[fpResetIdentifier3];
        fpResetPhone = '';
        fpResetEmail = '';
        window.fpResetEmail = '';
      closeOvl();
      toast('Password updated! Please sign in with your new password.', 'success');
    } catch (error) {
      console.error('Password update error:', error);
      $('#fpNewPassErr').text(error.message || 'Failed to update password.');
    } finally {
      $btn.prop('disabled', false).text('Update Password');
    }
  });
  // Restrict OTP input to numbers only
  $('#fpOtp').on('input', function() {
    this.value = this.value.replace(/[^0-9]/g, '').substring(0, 6);
  });

  // Resend OTP for password reset
  $('#fpResendOtp').off('click').on('click', async function () {
    var fpResetIdentifier = window.fpResetEmail || fpResetPhone;
    if (!fpResetIdentifier) return;

    var fpState = getFpOtpState(fpResetIdentifier) || {};

    // Check lockout
    if (fpState.lockedUntil && Date.now() < fpState.lockedUntil) {
      var mins = Math.ceil((fpState.lockedUntil - Date.now()) / 60000);
      $('#fpOtpErr').text('OTP is locked for ' + mins + ' more minute(s). Please wait.').attr('style', 'color: #b42318 !important;');
      return;
    }

    // Check resend cooldown
    if (fpState.resendUnlockAt && Date.now() < fpState.resendUnlockAt) {
      var secs = Math.ceil((fpState.resendUnlockAt - Date.now()) / 1000);
      $('#fpOtpErr').text('Please wait ' + secs + ' second(s) before requesting a new OTP.').attr('style', 'color: #b42318 !important;');
      return;
    }

    // Check max resends
    if ((fpState.resendCount || 0) >= OTP_MAX_RESENDS) {
      $('#fpOtpErr').text('Maximum OTP resend limit reached. Please try again later.').attr('style', 'color: #b42318 !important;');
      $('#fpResendOtp').prop('disabled', true).text('Limit reached');
      return;
    }

    var $btn = $(this);
    $btn.prop('disabled', true).text('Resending...');

    try {
      var isEmailReset = fpResetPhone.includes('@');
      if (isEmailReset) {
        var res = await fetch('https://lokalink-sms-api.vercel.app/api/send-otp-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: fpResetPhone })
        });
        var data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to resend OTP');
      } else {
        var generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
        var phoneToSend = fpResetPhone.startsWith('09') ? '+63' + fpResetPhone.substring(1) : fpResetPhone;
        var res = await fetch('https://api.textbee.dev/api/v1/gateway/send-sms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-api-key': TEXTBEE_API_KEY },
          body: JSON.stringify({ recipients: [phoneToSend], message: 'Your LokaLink password reset code is: ' + generatedOtp + '. Valid for 10 minutes.' })
        });
        if (!res.ok) { var err = await res.json(); throw new Error(err.message || 'Failed to resend OTP'); }
        fpOtpStore[fpResetIdentifier] = { otp: generatedOtp, expires: Date.now() + 10 * 60 * 1000 };
      }

      // Update state
      fpState.resendCount = (fpState.resendCount || 0) + 1;
      fpState.attempts = 0;
      saveFpOtpState(fpResetIdentifier, fpState);
      startFpResendCooldown(fpResetIdentifier);

      $('#fpOtp').val('').prop('disabled', false).focus();
      $('#fpOtpBoxes .otp-box').val('').removeClass('filled error');
      $('#fpOtpBoxes .otp-box').first().focus();
      $('#fpResetBtn').prop('disabled', false).text('Verify OTP');
      $('#fpOtpErr').text('').removeAttr('style');
      toast('OTP resent to ' + fpResetIdentifier);
    } catch (error) {
      console.error('Resend error:', error);
      $('#fpOtpErr').text(error.message || 'Failed to resend OTP.').attr('style', 'color: #b42318 !important;');
    } finally {
      if ($btn.text() !== 'Limit reached') $btn.prop('disabled', false).text('Resend OTP');
    }
  });

  // Sign in with Firebase Authentication.
  $('#signinForm').on('submit', async function (e) {
    e.preventDefault();
    var input = $.trim($('#siEmail').val()).toLowerCase();
    var pass = $('#siPass').val();

    // Determine if input is email or phone number
    var isEmail = /^\S+@\S+\.\S+$/.test(input);
    var isPhone = /^0\d{9,10}$/.test(input); // Philippine mobile format
    
    var loginEmail = input;
    if (isPhone) {
      // Convert phone number to the same format used during registration
      loginEmail = input.replace(/^0/, '') + '@phone.lokalink.com';
    }

    if (!input) {
      fieldErr('siEmailErr','Enter your email or phone number.');
      $('#siEmail').focus();
      return;
    }
    if (!isEmail && !isPhone) {
      fieldErr('siEmailErr','Enter a valid email address or phone number.');
      $('#siEmail').focus();
      return;
    }
    if (!pass) {
      fieldErr('siPassErr','Enter your password.');
      $('#siPass').focus();
      return;
    }
    if (!isFirebaseConfigured) return $('#siErr').text('Firebase is not configured yet. Add your project settings to firebase.js.');

    var $submit = $(this).find('[type="submit"]').first();
    $submit.prop('disabled', true);
    $('#siErr').text('').removeAttr('style');
    $('#siEmail, #siPass').removeClass('error');

    try {
      const credential = await signInWithEmailAndPassword(auth, loginEmail, pass);
      const uid = credential.user.uid;

      // Step 3-4: Retrieve Firestore record and verify UID matches
      const profileSnap = await getDoc(doc(db, "users", uid));
      if (!profileSnap.exists()) {
        await signOut(auth);
        fieldErr('siPassErr', 'No resident account found for this credential.');
        $('#siPass').addClass('error');
        return;
      }
      const profileData = profileSnap.data();

      // Step 4: Verify UID matches Firestore record
      if (profileData.uid && profileData.uid !== uid) {
        await signOut(auth);
        fieldErr('siPassErr', 'Account verification failed. Please contact the barangay office.');
        return;
      }

      // Step 5: Verify registered email matches
      const storedLoginEmail = profileData.loginEmail || profileData.email || '';
      if (storedLoginEmail && loginEmail.toLowerCase() !== storedLoginEmail.toLowerCase()) {
        await signOut(auth);
        fieldErr('siPassErr', 'Incorrect email or password.');
        $('#siEmail, #siPass').addClass('error');
        return;
      }

      // Step 6-7: Check account status ? disabled check BEFORE anything else
      if (profileData.accountStatus === 'disabled') {
        await signOut(auth);
        showAccountDisabled();
        return;
      }

      // Block admin from resident portal
      const role = profileData.role || 'resident';
      if (role === 'admin') {
        await signOut(auth);
        fieldErr('siPassErr', 'Error: This account does not have resident access. Please use the Admin portal.');
        $('#siPass').addClass('error');
        return;
      }

      // Step 8-9: All checks passed ? load profile and welcome
      await loadResidentProfile(credential.user);
      this.reset();
      closeOvl();
      toast('Welcome back, ' + profile.name.split(' ')[0] + '!', 'success');
    } catch (error) {
      console.error("Sign-in error:", error);
      var message = 'Unable to sign in. Please check your email/phone number and password.';
      if (error.code === 'auth/user-not-found' || error.code === 'auth/invalid-credential' ||
          error.code === 'auth/wrong-password') {
        message = 'Incorrect email/phone number or password.';
        $('#siEmail, #siPass').addClass('error');
      } else if (error.code === 'auth/too-many-requests') {
        message = 'Too many attempts. Please try again later.';
      }
      fieldErr('siPassErr', message);
    } finally {
      $submit.prop('disabled', false);
    }
  });

  // Registration handled by rgNextBtn and createAccount function above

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































































































