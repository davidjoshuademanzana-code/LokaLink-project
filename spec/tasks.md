# Implementation Plan: LokaLink System Improvements

## Overview
Complete implementation of 35+ tasks across 7 categories for LokaLink improvements. Organized with dependencies and priorities.

---

## Task Dependency Graph

\\\json
{
  "waves": [
    {
      "wave": 1,
      "tasks": ["A1-add-input-placeholders", "D1-remove-numbered-badges"]
    },
    {
      "wave": 2,
      "tasks": ["A2-implement-character-limits", "D2-remove-official-badge"]
    },
    {
      "wave": 3,
      "tasks": ["A3-add-inline-errors", "D3-add-document-icon"]
    },
    {
      "wave": 4,
      "tasks": ["A4-multi-field-errors"]
    },
    {
      "wave": 5,
      "tasks": ["A5-real-time-validation"]
    },
    {
      "wave": 6,
      "tasks": ["A6-form-cleanup", "B1-uid-verification"]
    },
    {
      "wave": 7,
      "tasks": ["A7-address-validation", "B2-disabled-check"]
    },
    {
      "wave": 8,
      "tasks": ["A8-masterlist-validation", "B3-email-verification"]
    },
    {
      "wave": 9,
      "tasks": ["B4-realtime-disable", "C1-otp-attempts"]
    },
    {
      "wave": 10,
      "tasks": ["B5-auth-sequence", "C2-resend-cooldown"]
    },
    {
      "wave": 11,
      "tasks": ["B6-url-protection", "C3-otp-expiration"]
    },
    {
      "wave": 12,
      "tasks": ["B7-modal-open", "C4-refresh-bypass"]
    },
    {
      "wave": 13,
      "tasks": ["D4-pagination", "E1-media-queries"]
    },
    {
      "wave": 14,
      "tasks": ["D5-status-counts", "E2-mobile-nav"]
    },
    {
      "wave": 15,
      "tasks": ["D6-active-filter", "E3-mobile-forms"]
    },
    {
      "wave": 16,
      "tasks": ["E4-mobile-tables"]
    },
    {
      "wave": 17,
      "tasks": ["E5-mobile-modals"]
    },
    {
      "wave": 18,
      "tasks": ["F1-auto-focus"]
    },
    {
      "wave": 19,
      "tasks": ["F2-auto-scroll"]
    },
    {
      "wave": 20,
      "tasks": ["F3-submit-prevention"]
    },
    {
      "wave": 21,
      "tasks": ["G1-admin-error", "G2-profile-x-button"]
    }
  ]
}
\\\

---

## Tasks

### Wave 1: Initial UI Cleanup & Placeholders

#### A1-add-input-placeholders
- **Status:** not_started
- **Priority:** high
- **Effort:** 1h
- **Files:** Resident/index.html
- **Description:** Add descriptive placeholders to all input fields
- **Acceptance Criteria:**
  - All fields have helpful placeholders
  - Format matches specification
  - Desktop and mobile display correctly

**Sub-tasks:**
- Add placeholders to registration form fields
- Add placeholders to sign-in form
- Add placeholders to password reset form
- Add placeholders to profile form
- Verify placeholders visible on all screen sizes

---

#### D1-remove-numbered-badges
- **Status:** not_started
- **Priority:** medium
- **Effort:** 1h
- **Files:** Resident/index.html, Resident/style.css
- **Description:** Remove numbered badges (01-06) from document cards
- **Acceptance Criteria:**
  - Badges removed from all cards
  - Cards properly aligned
  - No layout shifting

**Sub-tasks:**
- Find and remove badge elements
- Adjust CSS spacing
- Test desktop and mobile layouts

---

### Wave 2: Character Limits & Badge Removal

#### A2-implement-character-limits
- **Status:** not_started
- **Priority:** high
- **Effort:** 2h
- **Depends:** A1
- **Files:** Resident/index.html, Resident/script.js
- **Description:** Add maxlength attributes and validation logic

**Acceptance Criteria:**
- maxlength applied to HTML
- Validation functions implemented
- Errors display inline
- No form submission with invalid lengths

**Sub-tasks:**
- Add maxlength to HTML inputs
- Create validation functions
- Test with various inputs

---

#### D2-remove-official-badge
- **Status:** not_started
- **Priority:** medium
- **Effort:** 0.5h
- **Depends:** D1
- **Files:** Resident/index.html, Resident/style.css
- **Description:** Remove "OFFICIAL RESIDENT E-SERVICES" badge
- **Acceptance Criteria:**
  - Badge removed
  - Spacing balanced
  - No excessive white space

**Sub-tasks:**
- Find badge element
- Remove from HTML
- Adjust CSS spacing

---

### Wave 3: Inline Error Display & Document Icon

#### A3-add-inline-errors
- **Status:** not_started
- **Priority:** critical
- **Effort:** 3h
- **Depends:** A2
- **Files:** Resident/script.js, Resident/style.css
- **Description:** Display errors directly below input fields in RED

**Acceptance Criteria:**
- Errors display inline below fields
- RED text color (#b42318) applied
- Works on all forms throughout system
- No alert() pop-ups for form validation

**Sub-tasks:**
- Create fieldErr() function if needed
- Add inline error styling
- Apply to registration form
- Apply to sign-in form
- Apply to password reset
- Apply to profile form
- Test on mobile and desktop

---

#### D3-add-document-icon
- **Status:** not_started
- **Priority:** medium
- **Effort:** 1h
- **Depends:** D2
- **Files:** Resident/index.html, Resident/style.css
- **Description:** Add document icon inside yellow "Request" button circle

**Acceptance Criteria:**
- Document icon visible
- Icon centered horizontally and vertically
- Icon sized appropriately
- Icon responsive on mobile and desktop

**Sub-tasks:**
- Find request button element
- Add SVG or icon
- Position and center icon
- Adjust sizing for responsiveness

---

### Wave 4-12: Validation, Authentication, OTP

[Tasks A4-A8, B1-B7, C1-C4 follow similar structure with clear dependencies]

---

### Wave 13-17: Mobile Responsiveness

[Tasks D4-D6, E1-E5 follow similar structure]

---

### Wave 18-20: Keyboard Navigation

[Tasks F1-F3 follow similar structure]

---

### Wave 21: Admin Portal

#### G1-admin-error
- **Status:** not_started
- **Priority:** high
- **Effort:** 1h
- **Files:** Admin/admin.js, Admin/admin.html
- **Description:** Display "This account does not have admin access." for authorization failures

**Acceptance Criteria:**
- Authorization error displays
- Authentication error unchanged
- Error location same as existing
- Login form stays open

---

#### G2-profile-x-button
- **Status:** not_started
- **Priority:** medium
- **Effort:** 1.5h
- **Files:** Resident/index.html, Resident/script.js, Resident/style.css
- **Description:** Add X close button to My Profile modal

**Acceptance Criteria:**
- X button visible in correct position
- Button styled appropriately
- Click closes modal
- User not logged out
- Session preserved

---

## Notes

### Implementation Sequence
Execute tasks in wave order (1?21) to ensure dependencies are met.

### Testing at Each Wave
- Form validation: Multiple input combinations
- UI changes: Desktop and mobile layouts
- Authentication: Disabled accounts, different emails
- Mobile: Test at 320px, 375px, 430px, 1024px

### Code Quality
- Reuse existing validation helpers
- Follow existing code style
- Add comments for complex logic
- Preserve IDs/classes
- No duplicate functions

### Success Criteria
- All 35+ tasks completed
- No breaking changes
- All existing features work
- Mobile users have better experience
- System more secure
- Tests pass on all devices

