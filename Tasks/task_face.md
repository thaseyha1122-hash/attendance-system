# Implement Employee Face Verification for Attendance System

I want to implement a complete web-based Face Verification system in my existing Attendance System.

## Existing Technology Stack
- Frontend: React 19 + Vite
- Styling: Tailwind CSS v4
- Backend: Laravel REST API
- Database: MySQL

IMPORTANT:
First inspect my existing project architecture, employee module, authentication, attendance module, database migrations, API routes, and permissions.

Do not recreate existing modules or break current attendance functionality. Reuse the existing architecture and coding conventions.

## 1. Employee Face Registration

Create a Face Registration feature in the employee profile.

Requirements:
- Employees can register their faces using the browser webcam.
- Request camera permission.
- Display a live camera preview.
- Guide employees to position their faces correctly.
- Capture multiple face samples from different angles.
- Validate lighting, face visibility, and image quality.
- Generate biometric face templates (embeddings).
- Securely store biometric templates.
- Display registration status:
  - Not Registered
  - Registered
  - Update Required
- Allow authorized administrators to reset or update employee face registration.
- Prevent unauthorized access to another employee's biometric information.

Registration should normally happen once. Do not require registration for every attendance action.

## 2. Daily Face Verification

Integrate face verification into the existing Check-in and Check-out workflows.

Every time an employee clicks Check-in or Check-out:

1. Open the browser camera.
2. Detect exactly one face.
3. Check face positioning and image quality.
4. Perform liveness detection.
5. Reject printed photos and screen/video replay attacks.
6. Generate a live face embedding.
7. Compare it with the employee's registered face template.
8. Validate the verification result.
9. Allow attendance submission only when verification succeeds.

Do not rely on blinking alone for liveness detection.

Use a dedicated passive liveness detection SDK or a properly evaluated anti-spoofing model.

## 3. Face Matching

Requirements:
- Compare live face embeddings with the registered face template.
- Use a configurable similarity threshold.
- Reject unmatched faces.
- Reject low-quality images.
- Handle multiple faces in the camera frame.
- Do not automatically register a new face during daily verification.
- Do not allow employees to verify against another employee's template.

## 4. Attendance Integration

Integrate with my existing attendance logic.

**Check-in:**
- Verify employee identity.
- Verify liveness.
- Check attendance rules.
- Record check-in time after successful verification.

**Check-out:**
- Repeat liveness verification.
- Repeat face matching.
- Record check-out time after successful verification.

Both actions must use the same registered employee face template.

Prevent duplicate check-ins and check-outs using backend validation and database transactions.

## 5. MySQL Database Design

Inspect existing database tables before creating migrations.

Create or update tables only when necessary.

Suggested tables:

**employee_face_profiles**
- id
- employee_id
- status
- registered_at
- updated_at
- created_at

**employee_face_templates**
- id
- employee_face_profile_id
- template_data
- model_version
- created_at
- updated_at

**face_verification_logs**
- id
- employee_id
- verification_type
- liveness_status
- face_match_status
- similarity_score
- verification_status
- failure_reason
- verified_at
- created_at

Requirements:
- Use MySQL-compatible Laravel migrations.
- Add appropriate foreign keys and indexes.
- Use encrypted storage for biometric templates.
- Do not store unnecessary raw video or face images.
- Apply appropriate biometric data retention and deletion policies.
- Never expose biometric templates through normal employee APIs.

## 6. Backend API

Follow existing Laravel API conventions.

Suggested endpoints:

- POST /api/face/register
- GET /api/face/profile
- POST /api/face/verify
- POST /api/attendance/check-in
- POST /api/attendance/check-out
- DELETE /api/face/profile (authorized reset only)

Use Laravel:
- Form Requests for validation.
- Controllers for HTTP handling.
- Services for face verification logic.
- Policies or middleware for permissions.
- Database transactions for attendance records.

Do not trust a frontend boolean such as `verified: true`.

Use server-validated SDK sessions, signed verification tokens, or server-side verification of trusted evidence. Ensure verification results are bound to the authenticated employee and a single attendance action, with expiration and replay protection.

## 7. Frontend UI/UX

Create reusable React components:

- FaceRegistration.jsx
- FaceVerification.jsx
- FaceCamera.jsx
- FaceGuide.jsx
- LivenessStatus.jsx
- FaceMatchStatus.jsx

Design requirements:
- Clean and modern interface.
- Responsive for desktop and mobile browsers.
- Clear camera permission instructions.
- Face positioning guide.
- Loading and verification progress states.
- Success and failure feedback.
- Retry verification option.
- Camera error handling.

Suggested verification states:

1. Initializing Camera
2. Detecting Face
3. Checking Liveness
4. Matching Face
5. Verification Successful
6. Verification Failed

Do not make the interface look overly futuristic or AI-generated. Follow my existing Attendance System design.

## 8. Security and Reliability

- Require HTTPS in production.
- Secure all biometric endpoints.
- Implement API rate limiting.
- Protect against replay and request tampering.
- Validate all verification results on the backend.
- Protect biometric templates using encryption and access controls.
- Log verification attempts without exposing sensitive biometric information.
- Provide an authorized manual verification fallback for camera or service failures.
- Record manual overrides with administrator identity and reason.

## 9. Development Workflow

Implement this feature in stages:

Stage 1: Inspect existing project architecture and attendance workflow.

Stage 2: Design MySQL database migrations and backend services.

Stage 3: Implement employee face registration.

Stage 4: Implement browser camera and liveness detection.

Stage 5: Implement face matching.

Stage 6: Integrate verification into Check-in and Check-out.

Stage 7: Implement error handling, security, and automated tests.

Stage 8: Test the complete workflow.

IMPORTANT DEVELOPMENT RULES:
- Do not use fake face verification.
- Do not simulate successful liveness detection.
- Do not claim photo/video anti-spoofing works unless a real solution is integrated and tested.
- Do not break existing attendance features.
- Do not duplicate existing database tables.
- Explain all required dependencies and external SDK costs.
- If a required liveness solution is not configured, fail safely instead of accepting attendance as verified.

Before implementation, provide a short analysis of the existing architecture and proposed changes.