# Blink2Speak DBMS — Pre-Presentation Testing & Demo Checklist

Use this step-by-step verification guide before your presentation to ensure the backend, database, hardware permissions, and all four role portals work smoothly.

---

## 🔑 Demo Accounts Reference

| Role | Username | Password | Default Portal |
| :--- | :--- | :--- | :--- |
| **Patient** | `patient_ramesh` (or `patient_anita`, `patient_vijay`) | `password123` | `patient.html` |
| **Caregiver** | `care_priya` (or `care_rahul`) | `password123` | `caregiver.html` |
| **Doctor** | `dr_arun` | `password123` | `doctor.html` |
| **Admin** | `admin` | `password123` | `admin.html` |

---

## 1. Server, Database & Automated Sanity Check

- [ ] **Restart backend on port `3000`:** Stop any older running `node` process and start a fresh instance from `backend/`:
  ```powershell
  cd backend
  npm start
  ```
  Confirm startup logs show `Blink2Speak DBMS Backend running at http://localhost:3000`.
- [ ] **Verify MySQL connection (or Demo Fallback):**
  - If using live MySQL: confirm `Connected to MySQL database "blink2speak_db"` appears in the terminal. If tables are missing or stale, run `npm run init-db` in `backend/`.
  - Check health endpoint in browser or curl: `http://localhost:3000/api/health` returns `"status": "online"`.
- [ ] **Run the automated RBAC & API integration suite:**
  ```powershell
  node backend/test_audit_fixes.js
  ```
  Confirm **29 Passed, 0 Failed** (covers logins, RBAC lockouts, stored procedures, SSE stream, caregiver replies, handover, predictive suggestions, custom shortcuts, and longitudinal analytics).

---

## 2. Hardware & Browser Permissions (Test on Presentation Laptop)

- [ ] **Webcam & Lighting Check:**
  - Open `http://localhost:3000/asepcaminput.html` as `patient_ramesh`.
  - Click **Start Camera** and grant webcam access.
  - Confirm MediaPipe eye landmarks render and the lighting pill displays **`☀️ Good Lighting`** (reposition lamp/screen if it reads `Dim Lighting` or `Face Not Visible`).
- [ ] **Audio & Speech Synthesis (TTS):**
  - Verify laptop speakers are unmuted.
  - Open `asepsettingin.html` → click **🔊 Test Voice Settings** → confirm voice output and click chime are audible.
- [ ] **Backup Input Check:**
  - Confirm `pressconvert.html` (**Tap to Speak** via Spacebar or mouse click) works smoothly in case room lighting or venue Wi-Fi affects MediaPipe CDN loading.

---

## 3. Live Multi-Role Demo Verification

> **Tip:** Open **Window A** in a normal browser tab logged in as **Patient** (`patient_ramesh`) and **Window B** in an Incognito/separate profile logged in as **Caregiver** (`care_priya`) side-by-side.

### A. Patient Flow (`patient_ramesh`)
- [ ] **Theme, Calibration & Accessibility (`asepsettingin.html`):**
  - Toggle Light/Dark mode (`Warm Amber & Slate` palette).
  - Run **✨ Launch 10-Second Eye Calibration Wizard** (webcam or tap fallback) and verify sensitivity/dash duration update.
  - Test **High-Contrast Mode**, **Text Size Scale**, and **Speech Language** selector → click **Save settings**.
- [ ] **Quick Alert + Two-Way Caregiver Confirmation (`patient.html` ↔ `caregiver.html`):**
  - In **Window A**, click **🆘 EMERGENCY HELP**.
  - Confirm TTS speaks and the alert appears immediately in **Window B** with the audio alarm and **`● Live Stream Active`** badge.
  - In **Window B**, click **Acknowledge** and a quick-reply chip (e.g., **`💬 On my way`**).
  - Confirm **Window A** immediately displays the **💬 Caregiver Response** banner, plays a chime, and speaks the reply.
- [ ] **Blink-to-Speak, Smart Predictions & Custom Shortcuts (`asepcaminput.html`):**
  - Blink short (`dot`) and long (`dash`) sequences and verify decoded text updates.
  - Test **Smart Predictions** bar (click suggestion or press `1` / `2` / `3`).
  - Test a custom prescribed shortcut (e.g., `..` → *"Please adjust pillow / posture"*).
- [ ] **Hands-Free Auto-Scan (`patient.html` & `asepsavedmsg.html`):**
  - Click **🔄 Auto-Scan: OFF** to turn it ON.
  - Confirm the highlight cycles across buttons/phrase cards and pressing `Space` or `Enter` triggers the highlighted item.
- [ ] **Quick Guide & Inactivity Watchdog (`patient-assist.js`):**
  - Confirm the floating **Quick Guide** button (bottom-left) opens with page tips and the Morse reference chart.
- [ ] **Offline Queue & Auto-Sync (Optional Demo):**
  - In DevTools → Network → set throttling to **Offline**.
  - Trigger a quick alert or saved phrase → confirm **`📡 Offline (1 queued)`** badge appears.
  - Switch back to **Online** → confirm automatic sync toast (`Synced 1 offline message to DBMS!`).

### B. Caregiver Flow (`care_priya`)
- [ ] On `caregiver.html`:
  - Click **🔔 Desktop Alerts** and allow notifications.
  - Test **Acknowledge** and **Resolve** buttons on an active alert.
  - Test **✏️ Custom reply** on a patient card.
  - Click **📋 Shift Handover** → confirm pending/acknowledged/resolved KPIs, open alerts, and recent messages load in the modal.

### C. Doctor Flow (`dr_arun`)
- [ ] On `doctor.html`:
  - Click **📋 View Full Report (SP: GetPatientReport)** → verify demographics, session metrics, and the **📈 Longitudinal Accuracy & Blink Latency Trend** SVG chart render.
  - Click **🖨️ Print / Save PDF** → verify clean print preview without sidebar/backdrop clutter.
  - Click **📝 Update Notes & Severity** → save a clinical note update.
  - Click **⚡ Blink Shortcuts** → add and delete a custom blink pattern (e.g., `.-.`).
- [ ] On `analytics.html`:
  - Confirm all 4 KPI cards load.
  - Confirm **📈 Session Accuracy Trend** and **📊 Daily Communication Volume** SVG charts render.
  - Confirm `DENSE_RANK()`, caregiver response times, `LAG()` progression table, and `GetPatientReport` lookup work without console errors.

### D. Admin & RBAC Flow (`admin`)
- [ ] On `admin.html`:
  - Confirm Users directory, Patient-Caregiver Care Schedules, Connected Hardware Devices, and **Audit_Log** tables render.
  - Test creating/toggling or assigning a caregiver if demonstrating CRUD.
- [ ] **RBAC Lockout Verification:**
  - Confirm non-patient roles (`Caregiver`, `Doctor`, `Admin`) are redirected if navigating directly to `patient.html` or `asepcaminput.html`.

---

## 4. Final 2-Minute Pre-Stage Reset

- [ ] Open DevTools Console across your demo tabs and confirm **zero uncaught red JS errors**.
- [ ] Reset **High-Contrast Mode** and **Text Size Scale** back to `Normal` in `asepsettingin.html` if you tested them, so the default **Warm Amber & Slate** UI displays cleanly.
- [ ] Keep `http://localhost:3000/login.html` open for one-click role switching during Q&A.
