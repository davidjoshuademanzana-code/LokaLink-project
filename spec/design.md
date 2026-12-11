# Design: LokaLink System Improvements

## Overview

This document describes the design approach for implementing comprehensive improvements to the LokaLink barangay e-services system. The goal is to enhance form validation, security, mobile responsiveness, and user experience while preserving all existing functionality.

Design principles:
- Preserve existing structure, IDs, classes, and functionality
- Implement improvements incrementally
- Maintain security and data integrity
- Optimize for mobile users (primary audience)
- Provide clear error messages and validation feedback
- Ensure consistent behavior across all forms

## Architecture

### System Components

**Frontend Architecture:**
- Resident Portal: Resident/index.html, Resident/script.js, Resident/style.css
- Admin Portal: Admin/admin.html, Admin/admin.js, Admin/admin.css
- Shared: Firebase SDK, jQuery, EmailJS

**Backend Architecture:**
- Firebase Authentication: User login/registration
- Firestore Database: User data, requests, notifications
- Firestore Security Rules: Access control
- Cloud Functions (if used): Backend validation

**Data Flow:**
1. User input ? Frontend validation ? Firestore query ? Security rules ? Response
2. Firebase Auth ? UID retrieval ? Firestore verification ? Session creation
3. OTP generation ? localStorage storage ? SMS send ? User verification

### Validation Architecture

`
Input Event (blur/input)
    ?
Real-time Validation
    ?
Display/Clear Error Inline
    ?
(On form submit)
    ?
Multi-field Validation
    ?
Display All Errors
    ?
Auto-scroll to First Error
    ?
Block Submit if Any Error
`

### Authentication Architecture

`
User enters credentials
    ?
Firebase Auth verify
    ?
Get Firebase UID
    ?
Query Firestore user document
    ?
Verify UID matches
    ?
Verify email matches
    ?
Check accountStatus
    ?
If disabled: Block, show error
If active: Create session, show welcome
`

### OTP Rate Limiting Architecture

`
OTP Request
    ?
Generate OTP
    ?
Store in localStorage with expiration
    ?
Send SMS
    ?
Show OTP input screen
    ?
User attempts verification
    ?
Check lockout status
    ?
Check attempt count
    ?
Verify OTP
    ?
If wrong: Increment attempts, check if limit reached, lock if needed
If correct: Clear state, proceed
`

### Mobile Responsiveness Architecture

`
Device loads page
    ?
CSS media queries detect screen size
    ?
320-375px: Adjust fonts, stack layouts vertically
376-430px: Adjust margins, button sizes
431-600px: Optimize spacing
601-1024px: Tablet adjustments
1025px+: Desktop layout
`

## Components and Interfaces

### 1. Form Validation Component

**Function:** ieldErr(id, msg)
- Displays or clears error message below field
- Parameters: id (field element ID), msg (error message)
- Uses: RED text color (#b42318)
- Example: ieldErr('rgEmailErr', 'Enter a valid email address.')

**Real-time Validation:**
- Trigger: blur, input events on form fields
- Action: Validate field, call fieldErr() appropriately
- Clear: When user corrects input

**Multi-field Validation:**
- Trigger: Form submit
- Action: Validate all fields, display all errors
- Scroll: scrollToFirstErr('#formSelector')
- Focus: Set focus on first error field

### 2. Authentication Component

**UID Verification Flow:**
`javascript
1. Firebase Auth succeeds ? credential.user
2. Get UID: credential.user.uid
3. Query Firestore: doc(db, 'users', uid)
4. Verify authenticated email matches Firestore email
5. If mismatch: reject, throw error
6. Continue to next check (account status)
`

**Disabled Account Check:**
`javascript
1. Query Firestore user document
2. Check accountStatus field
3. If === 'disabled': 
   - Prevent session creation
   - Show error in login modal
   - Do NOT show welcome message
4. If === 'active':
   - Allow login
   - Create session
   - Show welcome message
`

**Real-time Disable Detection:**
`javascript
1. User logs in successfully
2. Set up Firestore listener: onSnapshot(userDoc, ...)
3. Watch accountStatus field
4. If changes to 'disabled':
   - Sign out immediately
   - Show error modal
   - Redirect to home/login
`

### 3. OTP Component

**Storage Strategy:**
- Key: otp_code_PHONE ? {otp, expires}
- Key: otp_state_PHONE ? {attempts, resendCount, lockedUntil, resendUnlockAt}

**Validation Logic:**
`javascript
1. Check localStorage for otp_code_PHONE
2. Check expiration: Date.now() > stored.expires
3. If expired: show error, require new OTP
4. Compare user input to stored OTP
5. If wrong:
   - Increment attempts in otp_state_PHONE
   - If attempts >= 3: set lockedUntil = now + 15min
   - Save state to localStorage
6. If correct: clear state, proceed
`

**Resend Cooldown:**
`javascript
1. Check otp_state_PHONE.resendUnlockAt
2. If Date.now() < resendUnlockAt: block resend
3. If resendCount >= 3: block resend
4. Otherwise: generate new OTP, send SMS, start cooldown
`

### 4. Mobile Navigation Component

**Desktop:** Full navigation bar
**Mobile (< 600px):** 
- Hamburger menu (3 lines icon)
- Collapsible nav items
- Logo visible
- Account/logout easy to find

### 5. Form Components

**Input Field:**
- maxlength attribute
- placeholder with example
- type="email|tel|password|text" appropriate
- aria-label for accessibility

**Error Message:**
- Displays below field
- RED text (#b42318)
- Uses fieldErr() function
- Clears on user correction

**Button:**
- Minimum 44-48px touch target on mobile
- Adequate spacing from other buttons
- Clear label describing action

## Data Models

### User Document (Firestore)
`
/users/{uid}
{
  uid: string,
  email: string,
  phone: string,
  fullName: string,
  firstName: string,
  lastName: string,
  precinct: string,
  birthdate: string,
  sex: string,
  address: string,
  photoURL: string,
  role: string (resident|admin),
  accountStatus: string (active|pending_verification|pending_admin_verification|disabled),
  isActive: boolean,
  createdAt: timestamp,
  ...
}
`

### OTP State (localStorage)
`
localStorage.otp_code_PHONE = {
  otp: "123456",
  expires: 1699565432000  // milliseconds
}

localStorage.otp_state_PHONE = {
  attempts: 0,
  resendCount: 0,
  lockedUntil: null,
  resendUnlockAt: 1699565432000
}
`

### Request Document (Firestore)
`
/requests/{ref}
{
  ref: string,
  uid: string,
  service: string,
  purpose: string,
  stage: number (1-5),
  createdAt: timestamp,
  ...
}
`

## Correctness Properties

### Authentication Correctness
- **Property:** Only authenticated users with correct UID can access their data
- **Verification:** UID matches Firestore record + email matches
- **Enforcement:** Firestore security rules + frontend validation

### OTP Correctness
- **Property:** OTP rate limits cannot be bypassed via refresh
- **Verification:** localStorage persists state across reloads
- **Enforcement:** Check state on page load, recheck on each attempt

### Disabled Account Correctness
- **Property:** Disabled users cannot access system
- **Verification:** Check accountStatus before creating session
- **Enforcement:** Real-time listener signs out if status changes

### Form Validation Correctness
- **Property:** All invalid fields show errors before submission
- **Verification:** Validate all fields, display all errors
- **Enforcement:** Block submit if any error exists

### Mobile Responsiveness Correctness
- **Property:** No horizontal scrolling at any breakpoint
- **Verification:** Test at 320px, 375px, 430px, 1024px
- **Enforcement:** CSS media queries, responsive design

## Error Handling

### Form Validation Errors
- Display: Inline, below field, RED text
- Action: Block submission
- Recovery: User corrects input, error clears

### Authentication Errors
- **Wrong credentials:** "Incorrect email or password."
- **Disabled account:** "Your account has been disabled. Please contact the barangay office."
- **No admin role:** "This account does not have admin access."
- **UID mismatch:** "Authentication failed. Please try again."
- **Email mismatch:** "Authentication failed. Please try again."

### OTP Errors
- **Wrong OTP:** "Invalid OTP. X attempt(s) remaining."
- **Too many attempts:** "Too many incorrect attempts. OTP is locked for 15 minutes."
- **Expired OTP:** "OTP has expired. Please request a new one."
- **Resend cooldown:** "Please wait X second(s) before requesting a new OTP."
- **Max resends:** "Maximum OTP resend limit reached. Please try again later."

### Firestore Errors
- **Permission denied:** "You don't have permission to perform this action."
- **Network error:** "Network error. Please check your connection and try again."
- **Database error:** "Database error. Please try again later."

### Recovery Actions
- Errors clear on user correction
- Forms can be retried multiple times
- OTP lockout has clear cooldown
- Authentication allows multiple attempts
- Disabled users can contact barangay office

