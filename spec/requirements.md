# Requirements Document: LokaLink System Improvements

## Introduction

This document specifies all requirements for comprehensive improvements, validations, UI/UX enhancements, and bug fixes for the LokaLink barangay e-services system. All changes preserve existing functionality, design, and database structure.

The LokaLink system serves residents and administrators of Barangay San Jose, Binan, Laguna. It enables online document requests, real-time tracking, and secure authentication.

## Requirements

### System Improvements

#### 1. Registration Form Improvements

1.1 **Input Fields**
- Requirement: Add descriptive placeholders to all input fields
- Fields: First Name, Last Name, Precinct, Email, Phone, Address, Password
- Format: Clear examples (e.g., "Juan", "09XXXXXXXXX", "123 Rizal St.")
- Priority: High
- Scope: Resident registration form, all entry points

1.2 **Character Limits**
- Requirement: Enforce character limits on all text inputs
- First/Last Name: 2-50 chars (letters, spaces, hyphens, apostrophes)
- Precinct: Max 20 chars (alphanumeric, hyphens, spaces)
- Email: Max 100 chars, valid format
- Phone: 11 chars (09XXXXXXXXX format)
- Address: 10-300 chars, must contain "San Jose" or "Biñan"
- Password: 8-64 chars
- Priority: High
- Scope: Validation, HTML maxlength attributes

1.3 **Form Cleanup**
- Requirement: Clear all form data when user exits registration
- Actions: Clear fields, errors, OTP state from localStorage
- Priority: High
- Scope: Modal close, X button, backdrop click

1.4 **Residency Validation**
- Requirement: Validate registration against masterlist
- Validation: Query /masterlist collection by firstName, lastName, precinct
- Rejection: If not found, display error
- Error: "Your name or precinct number were not found in the Barangay San Jose voter records."
- Priority: Critical
- Scope: Pre-account creation check

#### 2. OTP Verification & Rate Limiting

2.1 **Attempt Limits**
- Requirement: Limit OTP verification to 3 attempts
- Lockout: 15 minutes after 3rd failure
- Storage: localStorage persistence
- Reset: Resets on successful resend
- Priority: Critical

2.2 **Resend Cooldown**
- Requirement: 60-second cooldown between resends
- Display: Countdown timer "Resend OTP (45s)"
- Max Resends: 3 per session
- Storage: localStorage persistence
- Priority: High

2.3 **OTP Expiration**
- Requirement: OTP valid for 10 minutes
- Validation: Check expiration on verify attempt
- Error: "OTP has expired. Please request a new one."
- Priority: High

2.4 **Bypass Prevention**
- Requirement: Survive page refresh and prevent bypass
- Method: Restore state from localStorage on page load
- Enforcement: Recheck limits regardless of refresh
- Priority: High

#### 3. Form Validation & Error Handling

3.1 **Inline Error Display**
- Requirement: Display errors directly below input fields
- Styling: RED text color (#b42318)
- Timing: Show on validation failure, clear on correction
- Scope: All forms (registration, sign-in, password reset, profile)
- Priority: Critical

3.2 **Multi-Field Errors**
- Requirement: Display all invalid field errors simultaneously
- Auto-scroll: Scroll to first invalid field
- Focus: Set cursor on first invalid field
- Submission: Block submission until all errors resolved
- Priority: High

3.3 **Real-Time Validation**
- Requirement: Validate fields as user interacts
- Trigger: On blur/input events
- Clear: Error disappears when user corrects input
- Scope: All forms, all fields
- Priority: High

#### 4. Authentication & Security

4.1 **UID Verification**
- Requirement: Verify Firebase UID matches Firestore record
- Sequence: Firebase Auth ? Get UID ? Query Firestore ? Verify UID matches
- Enforcement: Reject if UID doesn't match
- Priority: Critical

4.2 **Disabled Account Check**
- Requirement: Block login for disabled accounts
- Check: Query accountStatus field
- Action: If disabled, deny access, show error
- Error: "Your account has been disabled. Please contact the barangay office."
- Modal: Keep login modal open
- Priority: Critical

4.3 **Email Verification**
- Requirement: Verify authenticated email matches registered email
- Check: After Firebase Auth, verify email matches Firestore record
- Action: Reject if email doesn't match
- Priority: Critical

4.4 **Real-Time Disable Detection**
- Requirement: Sign out user if account becomes disabled while logged in
- Method: Firestore listener on user document
- Action: Immediate sign-out, error display
- Priority: High

4.5 **Session Protection**
- Requirement: Block direct URL access for disabled users
- Check: Recheck auth status on page load
- Action: Redirect if disabled
- Priority: High

#### 5. Document & UI Improvements

5.1 **Homepage Cleanup**
- Requirement: Remove numbered badges from document cards
- Action: Remove 01, 02, 03, etc. badges
- Scope: All document service cards
- Priority: Medium

5.2 **Badge Removal**
- Requirement: Remove "OFFICIAL RESIDENT E-SERVICES" badge
- Action: Adjust spacing, maintain balance
- Scope: Homepage hero section
- Priority: Medium

5.3 **Request Button Icon**
- Requirement: Add document icon to "Request a document" button
- Placement: Inside yellow circle
- Styling: Dark green, centered
- Priority: Medium

5.4 **Pagination**
- Requirement: Add pagination to requests listing
- Items per page: 10
- Controls: Previous/Next buttons, page numbers
- Scope: My Requests page, Admin requests page
- Priority: High

5.5 **Status Counts in Dropdown**
- Requirement: Move status counts into dropdown menu
- Format: "Submitted (5)", "Under Review (3)", etc.
- Statuses: 7 total (Submitted, Under Review, Approved, Ready for Pickup, Released, Disapproved, Cancelled)
- Dynamic: Auto-update with request changes
- Priority: High

5.6 **Active Filter**
- Requirement: Add filter for active requests only
- Definition: Stages 1-4 (not released/disapproved/cancelled)
- Scope: Admin portal
- Priority: High

#### 6. Mobile Responsiveness

6.1 **Responsive Breakpoints**
- Requirement: Optimize for multiple screen sizes
- Breakpoints: 320px, 375px, 430px, 1024px, 1025px+
- Approach: Mobile-first CSS media queries
- Priority: High

6.2 **Mobile Navigation**
- Requirement: Compact mobile-friendly navigation
- Features: Hamburger menu if needed, accessible logout
- Priority: High

6.3 **Touch Targets**
- Requirement: Minimum 44-48px button/link sizes
- Spacing: Adequate gap between interactive elements
- Priority: High

6.4 **Form Responsiveness**
- Requirement: Full-width inputs, readable text, no overflow
- Validation: Error messages visible
- Priority: High

6.5 **Modal Responsiveness**
- Requirement: Keep modals within screen bounds
- Features: Internal scrolling, full-screen on small phones
- Priority: High

#### 7. Keyboard Navigation

7.1 **Auto-Focus Between Fields**
- Requirement: Pressing Enter/Next moves to next field
- Sequence: First Name ? Last Name ? Precinct ? DoB ? Sex ? Address
- Priority: High

7.2 **Auto-Scroll**
- Requirement: Focused field stays visible
- Method: element.scrollIntoView({ behavior: 'smooth' })
- Priority: High

7.3 **Submit Prevention**
- Requirement: Enter key doesn't prematurely submit form
- Action: Only submit on final field or explicit button
- Priority: High

#### 8. Admin Portal

8.1 **Login Error Message**
- Requirement: Distinguish authorization vs authentication errors
- Auth failure: "Incorrect email or password."
- Auth success but no admin role: "This account does not have admin access."
- Display: Below password field
- Priority: High

8.2 **My Profile Close Button**
- Requirement: Add X button to close My Profile modal
- Position: Upper-right corner
- Behavior: Close modal, return to dashboard, preserve session
- Priority: Medium

## Glossary

- **UID**: Firebase Authentication unique identifier
- **Firestore**: Cloud database used for user and request data
- **accountStatus**: Field in Firestore user document (values: active, pending_verification, disabled, etc.)
- **Masterlist**: Collection of verified residents in Firestore
- **Rate Limiting**: Restricting number of attempts/actions in time period
- **OTP**: One-Time Password for verification

