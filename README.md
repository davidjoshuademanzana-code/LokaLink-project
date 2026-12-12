# LokaLink - Barangay San Jose E-Services Platform

A modern web-based system for managing barangay certificate requests and tracking in real-time. Residents can request documents online, track their progress, and receive instant notifications. Admin staff can manage requests, verify residents, and generate reports.

## Features

### For Residents
- **User Registration & Authentication** - Email or phone-based signup with OTP verification
- **Document Requests** - Request barangay certificates (Clearance, Residency, Indigency, etc.)
- **Request Tracking** - Real-time status updates with detailed timeline
- **Notifications** - In-app and email notifications for request updates
- **My Requests** - View all submitted requests with current status
- **User Profile** - Manage profile information and upload photo
- **Public Tracker** - Search requests by tracking number without login

### For Admin
- **Request Management** - View, review, and process resident requests
- **Status Workflow** - Multi-stage request progression (Submitted → Under Review → Ready → Released)
- **Resident Verification** - Verify resident profiles before processing
- **Approvals/Disapprovals** - Approve or reject requests with reason documentation
- **Monthly Reports** - Generate PDF reports of completed requests
- **Resident Management** - Manage resident accounts and permissions

## Tech Stack

### Frontend
- HTML5, CSS3, JavaScript (Vanilla JS with jQuery)
- Firebase Authentication & Firestore
- EmailJS for notifications

### Backend
- Firebase Cloud Functions
- Firestore Security Rules

## Project Structure

LokaLink-project/
├── Resident/        # Resident portal
├── Admin/           # Admin dashboard
├── functions/       # Cloud Functions
├── firebase.js      # Firebase config
└── README.md

## Deployment

Deployed on Firebase Hosting at: https://lokalink-project.web.app

Deploy updates:
```
firebase deploy --only hosting
firebase deploy
```

## Support

Contact: Barangay San Jose, Binan, Laguna

---
Version: 1.0 | December 2024
