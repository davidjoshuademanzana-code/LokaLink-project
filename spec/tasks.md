# Implementation Plan: LokaLink System Improvements

## Overview

This document outlines all implementation tasks for the LokaLink system improvements. Tasks are organized by category and include dependencies, priorities, and acceptance criteria. Total: 30+ tasks across 7 categories.

## Task Dependency Graph

\\\
A1 (Placeholders) ? A2 (Char Limits) ? A3 (Inline Errors)
                                           ?
                                    A4 (Multi-Field Errors)
                                           ?
                                    A5 (Real-Time Validation)
                                           ?
                                    A6 (Form Cleanup)
                                           ?
                                    A7 (Address Validation)
                                           ?
                                    A8 (Masterlist Validation)
                                           ?
B1 (UID Verification) ? B2 (Disabled Check) ? B3 (Email Verification)
                              ?                      ?
                        B4 (Real-Time Disable) ? B5 (Auth Sequence)
                              ?                      ?
                        B6 (URL Protection) ? B7 (Modal Open)

C1 (3-Attempt Limit) ? C2 (Resend Cooldown) ? C3 (OTP Expiration)
                              ?
                        C4 (Refresh Bypass)

D1 (Remove Badges) ? D2 (Remove Banner)
D3 (Add Icon) ? D4 (Pagination) ? D5 (Status Counts)
                      ?
                D6 (Active Filter)

E1 (Media Queries) ? E2 (Mobile Nav) ? E3 (Forms)
                           ?
                     E4 (Tables) ? E5 (Modals)

F1 (Auto-Focus) ? F2 (Auto-Scroll) ? F3 (Submit Prevention)

G1 (Admin Error) ? G2 (Profile X Button)
\\\

## Tasks

### CATEGORY A: Form Validation & Error Handling

#### A1: Add Input Placeholders
- **Status:** ready
- **Priority:** high
- **Effort:** 1 hour
- **Files:** Resident/index.html
- **Description:** Add placeholders to all input fields
- **Acceptance Criteria:**
  - All fields have descriptive placeholders
  - Placeholders match specification
  - No breaking changes

#### A2: Implement Character Limits
- **Status:** ready
- **Priority:** high
- **Effort:** 2 hours
- **Files:** Resident/index.html, Resident/script.js
- **Depends On:** A1
- **Description:** Add maxlength and validation
- **Acceptance Criteria:**
  - maxlength applied to HTML
  - Validation functions implemented
  - Errors display inline

#### A3: Add Per-Field Inline Error Display
- **Status:** ready
- **Priority:** critical
- **Effort:** 3 hours
- **Files:** Resident/script.js, Resident/style.css
- **Depends On:** A2
- **Description:** Display errors below fields in RED
- **Acceptance Criteria:**
  - Errors display inline
  - RED text color applied
  - Works on all forms

#### A4: Implement Multi-Field Error Handling
- **Status:** ready
- **Priority:** high
- **Effort:** 2 hours
- **Files:** Resident/script.js
- **Depends On:** A3
- **Description:** Show all errors, auto-scroll to first
- **Acceptance Criteria:**
  - All errors display simultaneously
  - Auto-scroll works
  - First field focused
  - Form not submitted

#### A5: Add Real-Time Field Validation
- **Status:** ready
- **Priority:** high
- **Effort:** 2 hours
- **Files:** Resident/script.js
- **Depends On:** A4
- **Description:** Validate on blur/input, clear on correction
- **Acceptance Criteria:**
  - Real-time validation works
  - Errors clear when corrected
  - No performance issues

#### A6: Implement Form Cleanup on Modal Close
- **Status:** ready
- **Priority:** high
- **Effort:** 1.5 hours
- **Files:** Resident/script.js
- **Depends On:** A5
- **Description:** Clear form, errors, OTP state on close
- **Acceptance Criteria:**
  - Form completely cleared
  - localStorage OTP state cleared
  - Modal reopens fresh

#### A7: Fix Registration Validation for Precinct Address
- **Status:** ready
- **Priority:** high
- **Effort:** 1 hour
- **Files:** Resident/script.js
- **Depends On:** A6
- **Description:** Show errors immediately on blur
- **Acceptance Criteria:**
  - Errors display immediately
  - Error message below Precinct field
  - Errors persist until corrected

#### A8: Implement Residency Validation Against Masterlist
- **Status:** ready
- **Priority:** critical
- **Effort:** 2 hours
- **Files:** Resident/script.js
- **Depends On:** A7
- **Description:** Query masterlist, reject if not found
- **Acceptance Criteria:**
  - Masterlist validation works
  - Rejects unregistered residents
  - Error message clear and specific

---

### CATEGORY B: Authentication & Security Fixes

#### B1: Implement UID Verification After Firebase Auth
- **Status:** ready
- **Priority:** critical
- **Effort:** 2 hours
- **Files:** Resident/script.js
- **Description:** Verify Firebase UID matches Firestore
- **Acceptance Criteria:**
  - UID verification implemented
  - Firestore query verifies UID
  - Mismatch results in denial

#### B2: Add Disabled Account Check on Login
- **Status:** ready
- **Priority:** critical
- **Effort:** 2 hours
- **Files:** Resident/script.js
- **Depends On:** B1
- **Description:** Check accountStatus, block if disabled
- **Acceptance Criteria:**
  - Disabled users cannot login
  - Error displays clearly
  - Login modal stays open

#### B3: Prevent Email Switching Attack
- **Status:** ready
- **Priority:** critical
- **Effort:** 2 hours
- **Files:** Resident/script.js, firestore.rules
- **Depends On:** B2
- **Description:** Verify email matches, enforce UID-based access
- **Acceptance Criteria:**
  - Different email cannot access account
  - UID verification prevents attack
  - No session created

#### B4: Implement Real-Time Account Disable Detection
- **Status:** ready
- **Priority:** high
- **Effort:** 2 hours
- **Files:** Resident/script.js
- **Depends On:** B3
- **Description:** Add Firestore listener for account status changes
- **Acceptance Criteria:**
  - Real-time listener detects changes
  - User signed out immediately
  - Error message displays
  - Works across page loads

#### B5: Fix Authentication Sequence
- **Status:** ready
- **Priority:** critical
- **Effort:** 2 hours
- **Files:** Resident/script.js
- **Depends On:** B4
- **Description:** Proper auth sequence, no early welcome
- **Acceptance Criteria:**
  - Auth sequence implemented correctly
  - All checks execute in order
  - No welcome on failure
  - Welcome only on success

#### B6: Prevent Direct URL Access for Disabled Users
- **Status:** ready
- **Priority:** high
- **Effort:** 1.5 hours
- **Files:** Resident/script.js
- **Depends On:** B5
- **Description:** Check status on page load, block disabled users
- **Acceptance Criteria:**
  - Disabled users cannot access dashboard
  - Proper redirect on disabled
  - Works on tab refocus

#### B7: Implement Login Modal Open During Validation
- **Status:** ready
- **Priority:** medium
- **Effort:** 1 hour
- **Files:** Resident/script.js
- **Depends On:** B6
- **Description:** Keep modal open during validation, only close on success
- **Acceptance Criteria:**
  - Modal stays open on error
  - Modal closes on success
  - User can retry

---

### CATEGORY C: OTP & Rate Limiting

#### C1: Implement 3-Attempt OTP Limit with 15-Minute Lockout
- **Status:** ready
- **Priority:** critical
- **Effort:** 2 hours
- **Files:** Resident/script.js
- **Description:** Max 3 attempts, 15-min lockout, localStorage persistence
- **Acceptance Criteria:**
  - 3-attempt limit enforced
  - 15-min lockout applied
  - localStorage persistence works
  - Lockout survives refresh

#### C2: Implement 60-Second Resend Cooldown
- **Status:** ready
- **Priority:** high
- **Effort:** 2 hours
- **Files:** Resident/script.js
- **Depends On:** C1
- **Description:** 60-sec cooldown, countdown display, max 3 resends
- **Acceptance Criteria:**
  - 60-sec cooldown enforced
  - Countdown displays
  - Max 3 resends enforced
  - localStorage persistence

#### C3: Implement OTP Expiration (10 Minutes)
- **Status:** ready
- **Priority:** high
- **Effort:** 1.5 hours
- **Files:** Resident/script.js
- **Depends On:** C2
- **Description:** OTP valid 10 min, reject if expired
- **Acceptance Criteria:**
  - OTP expires after 10 min
  - Expired OTP rejected
  - Error message clear
  - User can request new

#### C4: Prevent OTP Bypass via Page Refresh
- **Status:** ready
- **Priority:** high
- **Effort:** 1.5 hours
- **Files:** Resident/script.js
- **Depends On:** C3
- **Description:** Restore state on refresh, prevent bypass
- **Acceptance Criteria:**
  - State restored on refresh
  - Lockout enforced after refresh
  - Cooldown continues
  - Bypass prevented

---

### CATEGORY D: Document & UI Improvements

#### D1: Remove Numbered Badges from Document Cards
- **Status:** ready
- **Priority:** medium
- **Effort:** 1 hour
- **Files:** Resident/index.html, Resident/style.css
- **Description:** Remove 01-06 badges, adjust spacing
- **Acceptance Criteria:**
  - Badges removed
  - Cards aligned properly
  - No layout shifting

#### D2: Remove "OFFICIAL RESIDENT E-SERVICES" Badge
- **Status:** ready
- **Priority:** medium
- **Effort:** 0.5 hours
- **Files:** Resident/index.html, Resident/style.css
- **Depends On:** D1
- **Description:** Remove badge, adjust spacing
- **Acceptance Criteria:**
  - Badge removed
  - Spacing balanced
  - No empty space

#### D3: Add Document Icon to Request Button
- **Status:** ready
- **Priority:** medium
- **Effort:** 1 hour
- **Files:** Resident/index.html, Resident/style.css
- **Depends On:** D2
- **Description:** Add icon inside yellow circle
- **Acceptance Criteria:**
  - Icon visible
  - Icon centered
  - Responsive

#### D4: Implement Pagination on Requests Page
- **Status:** ready
- **Priority:** high
- **Effort:** 3 hours
- **Files:** Resident/script.js, Resident/index.html, Resident/style.css
- **Description:** 10 items/page, Previous/Next, page numbers
- **Acceptance Criteria:**
  - Pagination works
  - 10 items per page
  - Search/filter work across pages

#### D5: Move Status Counts to Dropdown
- **Status:** ready
- **Priority:** high
- **Effort:** 2 hours
- **Files:** Resident/script.js, Resident/index.html
- **Depends On:** D4
- **Description:** Move counts into Status dropdown
- **Acceptance Criteria:**
  - Counts in dropdown
  - All statuses displayed
  - Dynamic updates

#### D6: Add Active Requests Filter
- **Status:** ready
- **Priority:** high
- **Effort:** 2 hours
- **Files:** Resident/script.js, Admin/admin.js
- **Depends On:** D5
- **Description:** Filter for stages 1-4 only
- **Acceptance Criteria:**
  - Active filter works
  - Correct filtering
  - Counts update

---

### CATEGORY E: Mobile Responsiveness

#### E1: Implement Mobile-First CSS Media Queries
- **Status:** ready
- **Priority:** high
- **Effort:** 4 hours
- **Files:** Resident/style.css, Admin/admin.css
- **Description:** Responsive breakpoints: 320px, 375px, 430px, 1024px
- **Acceptance Criteria:**
  - Media queries implemented
  - No horizontal scrolling
  - Text readable
  - Touch targets 44-48px

#### E2: Optimize Navigation for Mobile
- **Status:** ready
- **Priority:** high
- **Effort:** 2 hours
- **Files:** Resident/index.html, Resident/style.css
- **Depends On:** E1
- **Description:** Hamburger menu, compact nav
- **Acceptance Criteria:**
  - Nav works on mobile
  - Logo visible
  - Easy to access

#### E3: Optimize Forms and Input Fields for Mobile
- **Status:** ready
- **Priority:** high
- **Effort:** 2 hours
- **Files:** Resident/index.html, Resident/style.css
- **Depends On:** E2
- **Description:** Full-width fields, readable labels, proper touch targets
- **Acceptance Criteria:**
  - Fields full-width
  - Touch targets proper
  - Labels readable

#### E4: Optimize Tables and Lists for Mobile
- **Status:** ready
- **Priority:** high
- **Effort:** 3 hours
- **Files:** Resident/script.js, Admin/admin.js, Resident/style.css, Admin/admin.css
- **Depends On:** E3
- **Description:** Card layouts, responsive tables
- **Acceptance Criteria:**
  - Tables responsive
  - Action buttons accessible
  - No horizontal scrolling

#### E5: Optimize Modals and Popups for Mobile
- **Status:** ready
- **Priority:** high
- **Effort:** 2 hours
- **Files:** Resident/script.js, Resident/style.css, Admin/admin.js
- **Depends On:** E4
- **Description:** Keep modals in bounds, internal scrolling
- **Acceptance Criteria:**
  - Modals fit mobile
  - No content cutoff
  - Scrolling works

---

### CATEGORY F: Keyboard Navigation

#### F1: Implement Auto-Focus Between Form Fields
- **Status:** ready
- **Priority:** high
- **Effort:** 2 hours
- **Files:** Resident/script.js
- **Description:** Enter key moves to next field
- **Acceptance Criteria:**
  - Auto-focus works
  - Tab works (browser default)
  - Mobile "Next" works

#### F2: Implement Auto-Scroll to Focused Field
- **Status:** ready
- **Priority:** high
- **Effort:** 1.5 hours
- **Files:** Resident/script.js
- **Depends On:** F1
- **Description:** Smooth scroll to keep field visible
- **Acceptance Criteria:**
  - Auto-scroll works
  - Smooth animation
  - Works on mobile/desktop

#### F3: Prevent Premature Form Submission
- **Status:** ready
- **Priority:** high
- **Effort:** 1 hour
- **Files:** Resident/script.js
- **Depends On:** F2
- **Description:** Only submit on final field or button
- **Acceptance Criteria:**
  - Enter doesn't prematurely submit
  - Fields navigate correctly
  - Submission only on button/final

---

### CATEGORY G: Admin Portal

#### G1: Update Admin Login Error Message
- **Status:** ready
- **Priority:** high
- **Effort:** 1 hour
- **Files:** Admin/admin.js, Admin/admin.html
- **Description:** "This account does not have admin access." for auth success but no role
- **Acceptance Criteria:**
  - Auth error unchanged
  - Auth error message displays correctly
  - Login form stays open

#### G2: Add X (Close) Button to My Profile
- **Status:** ready
- **Priority:** medium
- **Effort:** 1.5 hours
- **Files:** Resident/index.html, Resident/script.js, Resident/style.css
- **Description:** X button closes modal, preserves session
- **Acceptance Criteria:**
  - X button visible
  - Click closes modal
  - User not logged out
  - Session preserved

---

## Notes

### Implementation Sequence
1. **Phase 1 (Form Validation):** Tasks A1-A8
2. **Phase 2 (Authentication):** Tasks B1-B7
3. **Phase 3 (OTP):** Tasks C1-C4
4. **Phase 4 (UI Improvements):** Tasks D1-D6
5. **Phase 5 (Mobile):** Tasks E1-E5
6. **Phase 6 (Keyboard Nav):** Tasks F1-F3
7. **Phase 7 (Admin):** Tasks G1-G2

### Testing Requirements
- Each task requires testing
- Form validation: Multiple input combinations
- OTP: Simulate time progression
- Authentication: Disabled accounts, different emails
- Mobile: 320px, 375px, 430px, 1024px widths
- Cross-browser: Chrome, Firefox, Safari, Edge

### Code Quality Standards
- No duplicate functions
- Reuse existing validation helpers
- Follow existing code style
- Add comments for complex logic
- Preserve existing IDs/classes
- Maintain functionality

### Success Metrics
- All 30+ tasks completed
- No breaking changes
- All existing features work
- Mobile users have better experience
- System more secure
- Validation consistent
- Tests pass

