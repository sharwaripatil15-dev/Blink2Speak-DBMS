# Blink2Speak DBMS — College Viva Cheat-Sheet & Examiner Q&A

This cheat-sheet maps all database theory concepts to their exact physical implementation in the codebase and provides answers to 10 likely external examiner questions.

---

## 🗺️ Concept Mapping Guide

| DBMS Concept | Where it Appears in the Project | Exact SQL / Code Reference |
| :--- | :--- | :--- |
| **Primary & Foreign Keys** | All 16 database tables | `database/schema.sql` (e.g., `Patient.hospital_id -> Hospital.hospital_id`) |
| **Referential Integrity Actions** | `ON DELETE CASCADE`, `ON DELETE SET NULL`, `ON DELETE RESTRICT` | `database/schema.sql` (Deleting patient cascades to sessions/settings; deleting device sets session device_id to NULL) |
| **Check Constraints** | Value domain validation | `database/schema.sql` (`CHECK (age > 0 AND age <= 120)`, `CHECK (accuracy BETWEEN 0 AND 100)`) |
| **Normalization (1NF -> 3NF)** | Formal decomposition of clinical communication log | `docs/normalization.md` (Elimination of partial & transitive dependencies) |
| **Automated Database Triggers** | Emergency alarm generation & Audit logging | `database/triggers.sql` (`trg_auto_create_emergency_alert`, `trg_audit_patient_update`) |
| **Stored Procedures & ACID Transactions** | Transaction management with `COMMIT` & `ROLLBACK` | `database/procedures.sql` (`EndSession`, `GetPatientReport`, `AcknowledgeAlert`) |
| **Relational Views** | Reusable query abstractions for clinicians | `database/views.sql` (`v_patient_alert_summary`, `v_caregiver_workload`, `v_session_accuracy`) |
| **Composite B-Tree Indexes** | Query optimization on high-frequency streaming events | `database/indexes.sql` (`Blink_Event(session_id, timestamp)`, `Message_History(patient_id, timestamp)`) |
| **Window Functions (RANK)** | Top-used messages partitioned per patient | `database/queries.sql` (Query 1: `DENSE_RANK() OVER (PARTITION BY patient_id ORDER BY COUNT(*) DESC)`) |
| **Window Functions (LAG)** | Clinical progress tracking between consecutive sessions | `database/queries.sql` (Query 6: `LAG(s.accuracy, 1) OVER (PARTITION BY patient_id ORDER BY start_time)`) |
| **Many-to-Many Relationship** | Bridge table linking patients and caregivers with temporal dates | `database/schema.sql` (`Patient_Caregiver_Assignment` with composite PK) |
| **SQL Injection Prevention** | Parameterized queries with prepared statements | `backend/db.js` (`pool.query(sql, params)`) and all route handlers |

---

## 🎓 Top 10 Examiner Questions & High-Scoring Answers

### Q1: Why did you choose 3NF over BCNF or 2NF for this system?
**Answer**:
"We normalized the database to 3NF because it completely eliminates insertion, deletion, and update anomalies caused by partial dependencies (2NF) and transitive dependencies (3NF), such as separating hospital address from the patient record and phrase categories from saved messages. We stopped at 3NF rather than BCNF because our functional dependencies have simple superkeys on the left-hand side, meaning the schema satisfies 3NF and BCNF simultaneously while preserving all functional dependencies without requiring redundant joins for standard clinical operations."

---

### Q2: How does the system automatically raise an emergency alert? Is it done in Node.js or in MySQL?
**Answer**:
"The emergency alert is generated directly inside the database engine via an `AFTER INSERT` trigger (`trg_auto_create_emergency_alert` in `database/triggers.sql`). When a message is inserted into `Message_History`, the trigger checks for distress keywords like 'help', 'pain', or 'breathe' using `LIKE` pattern matching. If matched, it automatically inserts a row into the `Alert` table with severity 'High' or 'Critical'. This ensures that even if a message is inserted through a mobile app, external API, or hospital IoT device, emergency alerts are guaranteed at the DBMS level without relying on frontend code."

---

### Q3: Explain how you implemented ACID properties in the `EndSession` stored procedure.
**Answer**:
"In `database/procedures.sql`, `EndSession` wraps multiple operations inside an explicit `START TRANSACTION`:
1. It updates the `Session` end timestamp and calculated accuracy.
2. It resets the linked `Device` status to 'Active'.
3. It writes an entry into the `Audit_Log` in JSON format.
An `EXIT HANDLER FOR SQLEXCEPTION` catches any runtime failure and triggers `ROLLBACK`, guaranteeing **Atomicity**. **Consistency** is enforced through check constraints on accuracy (`CHECK (accuracy BETWEEN 0 AND 100)`). **Isolation** is maintained by MySQL InnoDB's row-level locking, and **Durability** is guaranteed once `COMMIT` completes."

---

### Q4: Why did you create a composite index on `Blink_Event(session_id, timestamp)`?
**Answer**:
"In our system, MediaPipe sends blink duration events rapidly during a calibration session (hundreds of blinks per hour). Doctors and algorithms frequently query events belonging to a specific session sorted chronologically: `WHERE session_id = ? ORDER BY timestamp ASC`. A single-column index on `session_id` would still require an expensive in-memory filesort for the timestamp. The composite index `(session_id, timestamp)` creates a sorted B-tree that satisfies both filtering and sorting in $O(\log N)$ time, eliminating temporary tables and filesort operations."

---

### Q5: What is the difference between a View and a Stored Procedure in your project?
**Answer**:
"- **View** (`v_patient_alert_summary`, `v_caregiver_workload`): A stored SQL query acting as a virtual table without parameters. It allows clinicians to query aggregated data (e.g. `SELECT * FROM v_caregiver_workload WHERE shift = 'Night'`) without seeing complex joins under the hood.
- **Stored Procedure** (`GetPatientReport`, `EndSession`): A compiled routine that accepts input/output parameters (`IN p_patient_id INT`), executes procedural logic, multi-table transactions (`START TRANSACTION / COMMIT / ROLLBACK`), and returns multiple result sets."

---

### Q6: How does the application prevent SQL Injection?
**Answer**:
"We never use string concatenation or template literals (`${var}`) to construct SQL queries. All database operations in `backend/routes/` execute through parameterized queries using the `mysql2/promise` library (`db.query('SELECT * FROM User_Account WHERE username = ?', [username])`). The MySQL server prepares the query syntax tree first and treats the parameters purely as literal values, rendering SQL injection techniques (like `' OR 1=1 --`) harmless."

---

### Q7: Explain the role of the `Patient_Caregiver_Assignment` table.
**Answer**:
"It implements a **Many-to-Many** relationship between `Patient` and `Caregiver`. A patient can have multiple caregivers across different shifts (e.g., day nurse and night nurse), and a caregiver is assigned to multiple patients. The composite primary key is `(patient_id, caregiver_id, start_date)`. It also supports temporal tracking via `start_date` and `end_date`, allowing historical audits of which caregiver was responsible for a patient on any given date."

---

### Q8: What SQL Window functions did you use, and why couldn't standard `GROUP BY` solve those queries?
**Answer**:
"We used `DENSE_RANK() OVER (PARTITION BY patient_id ORDER BY COUNT(*) DESC)` to determine the top 3 most-used phrases for each patient, and `LAG(accuracy, 1) OVER (PARTITION BY patient_id ORDER BY start_time)` to track accuracy progression between consecutive sessions. Standard `GROUP BY` collapses individual rows into a single summary row, losing the row identity. Window functions compute aggregations and relative offsets over a sliding partition while preserving individual row details."

---

### Q9: How are passwords stored, and how does Role-Based Access Control (RBAC) work?
**Answer**:
"Passwords are never stored in plaintext. They are hashed using `bcrypt` with a salt cost factor of 10 (`password_hash`). Upon successful login, the server signs a JSON Web Token (JWT) containing the `user_id`, `username`, and `role`. On subsequent requests, the `authenticateToken` middleware verifies the JWT signature, and `authorizeRoles('Doctor', 'Admin')` restricts access to authorized endpoints. In the database, the `role` is enforced via an `ENUM('Patient', 'Caregiver', 'Doctor', 'Admin')`."

---

### Q10: What happens when a patient is deleted from the database?
**Answer**:
"Because we established relational integrity rules with `ON DELETE CASCADE` on `Patient.user_id`, deleting a patient automatically removes their linked `User_Settings`, `Session`, `Blink_Event`, and `Message_History` records, preventing orphan records. Furthermore, our database trigger `trg_audit_patient_delete` executes `BEFORE/AFTER DELETE` and writes a snapshot of the deleted patient record into `Audit_Log` as a JSON string, ensuring healthcare compliance and auditability."
