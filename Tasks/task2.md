# Feature: Employee Certificate Management System

Implement a complete, professional Certificate Management System inside the existing Employee Performance module of my Attendance & Workforce Management System.

## 1. Main Objectives

Build a flexible certificate system where:
- Admin can browse multiple certificate templates.
- Admin can select, customize, and create certificate designs.
- Admin can preview certificates before issuing them.
- Admin can issue certificates to individual employees.
- Employees can view and download their own certificates.
- Admin can manage previously issued certificates.

Do not build this as a standalone application. Integrate it into the existing project architecture, authentication, authorization, database, UI components, and design system.

## 2. Navigation Structure

Under the existing Reports / Employee Performance section, add:

**Certificates & Recognition**
- Certificate Templates
- Issued Certificates
- Create Certificate

For employees, provide a My Certificates section in their employee portal/profile.

## 3. Certificate Template Gallery

Create a modern template gallery with multiple selectable designs.

Include these initial templates:

1. Employee of the Month
2. Certificate of Excellence
3. Perfect Attendance
4. Outstanding Performance
5. Most Punctual Employee
6. Productivity Award
7. Team Player Award
8. Long Service Award
9. Innovation Award
10. Certificate of Appreciation

Each template should have:
- A visual thumbnail.
- Template name and description.
- A4 landscape or portrait layout.
- Template category.
- Preview action.
- Customize action.
- Duplicate action (Admin only).

Allow Admin to create new templates and save customized designs for future use.

## 4. Certificate Customization Editor

Build a user-friendly visual certificate editor.

Admin should be able to customize:

### Design
- Background color.
- Border style and color.
- Decorative elements.
- Header and footer.
- Company logo.
- Award icons, medals, trophies, and seals.
- Background images or uploaded artwork.

### Typography
- Font family.
- Font size.
- Font weight.
- Text color.
- Text alignment.

Support English and Khmer fonts.

### Editable Certificate Content
- Company name.
- Certificate title.
- Recipient name.
- Award description.
- Achievement details.
- Award period.
- Issue date.
- Authorized person's name and position.
- Signature image.
- Certificate ID.

### Dynamic Variables

Support reusable placeholders:

{{company_name}}
{{employee_name}}
{{employee_id}}
{{department}}
{{position}}
{{certificate_title}}
{{award_description}}
{{award_period}}
{{issue_date}}
{{approved_by}}
{{certificate_id}}

Automatically replace placeholders with actual employee and award information when generating a certificate.

Allow Admin to:
- Customize structured certificate sections (header, title, recipient, body/description, period/date, seal/badge, and signature blocks) with optional custom text blocks.
- Upload background artwork, company logo, seal/badge, and signature images.
- Change colors, borders, alignments, and English/Khmer fonts.
- Save as a new template.
- Preview changes in real time (1:1 with PDF output).
- Reset to the original template.

## 5. Certificate Issuing Workflow

Create a step-by-step issuing process:

1. Select a certificate template.
2. Select an employee or multiple employees.
3. Enter award details.
4. Select the award period.
5. Preview the certificate.
6. Submit for approval if approval is required.
7. Admin/authorized manager approves.
8. Generate the final certificate PDF.
9. Save the certificate in the employee's certificate history.

Certificate information should be stored permanently and remain unchanged after issuance unless an authorized Admin performs a correction or revocation.

## 6. Employee Portal

Employees should have a My Certificates page.

Display certificates in a clean card layout with:
- Certificate thumbnail.
- Certificate title.
- Award date.
- Award period.
- Certificate ID.
- Download PDF action.
- View certificate action.

Employees must only access their own certificates.

## 7. Admin Certificate Management

Create an Issued Certificates management page.

Include:
- Search by employee name or certificate ID.
- Filter by certificate type.
- Filter by department.
- Filter by issue date.
- Filter by status.
- View certificate details.
- Download PDF.
- Reissue certificate.
- Revoke certificate with a reason.
- View certificate history.

Status options:
- Draft
- Pending Approval
- Issued
- Revoked

## 8. Certificate Verification

Every issued certificate must have a unique certificate ID.

Add a certificate verification feature using a unique public verification URL or QR code.

The verification page should display:
- Certificate ID.
- Employee name.
- Certificate title.
- Issue date.
- Issuing organization.
- Verification status.

Do not expose sensitive employee information on the public verification page.

## 9. PDF Generation

Generate professional, high-quality PDFs.

Requirements:
- A4 landscape and portrait support.
- High-resolution output.
- Proper Khmer Unicode font rendering (use a Khmer-safe renderer such as `mPDF` / headless Chromium or browser print-to-PDF with `Kantumruy Pro`, `Battambang`, or `Noto Sans Khmer` — avoid standard DomPDF without Khmer shaping support).
- Accurate layout and positioning.
- Embedded company logo and signature.
- Consistent margins and spacing.
- Printable without clipping.

The downloaded PDF must match the certificate preview as closely as possible.

## 10. Database Design

Design appropriate database tables for:
- certificate_templates
- issued_certificates
- certificate_approvals (if required)
- certificate_audit_logs

Store template configurations and design elements in a structured format such as JSON where appropriate.

Store generated PDF files and uploaded certificate assets (logos, backgrounds, signatures) in the existing configured file storage system (e.g., `certificates/YYYY/MM/...` on R2/local disk). Do not store PDF binary data directly in the database.

Use proper foreign keys, indexes, validation, and relationships.

## 11. UI/UX Requirements

Follow the existing system's UI design language.

Design should be:
- Professional and modern.
- Clean enterprise SaaS style.
- Responsive on desktop, tablet, and mobile.
- Easy for HR/Admin users.
- Consistent with existing navigation and components.

The certificate gallery should visually show different designs instead of displaying only a list of template names.

Use a real-time preview editor with a clear editing panel and certificate canvas.

Avoid unnecessary gradients, excessive shadows, oversized cards, and AI-generated-looking UI.

## 12. Security and Permissions

Implement role-based permissions using explicit permission slugs integrated with the existing Roles & Permissions system:
- `certificates.view_own` — Employee: View and download only their own issued certificates.
- `certificates.view_all` — Manager/Admin: View issued certificates across employees.
- `certificates.manage` — Admin/HR: Create/customize/duplicate templates and issue/reissue certificates.
- `certificates.approve` — Authorized Manager/Admin: Approve or reject pending certificates.
- `certificates.revoke` — Admin/Super Admin: Revoke issued certificates with a reason.

Super Admin has full access. Validate all requests on the backend. Do not rely on frontend restrictions alone.

## 13. Implementation Instructions

Before coding:
1. Inspect the existing project structure.
2. Identify the current framework, database, authentication, roles, storage, and UI components.
3. Inspect the existing Employee Performance module.
4. Reuse existing components and conventions.
5. Identify any existing certificate or employee-award functionality to avoid duplication.

Implement the feature incrementally:
- Database migrations and models.
- Backend API and permissions.
- Template gallery.
- Certificate editor.
- Issuing and approval workflow.
- PDF generation.
- Employee certificate portal.
- Verification page.

Do not break existing attendance, reporting, employee, or task management functionality.

Do not create fake data for production.
Do not replace existing project architecture.
Do not leave placeholder buttons or non-functional interactions.

After implementation, run migrations, verify permissions, test PDF generation including Khmer text, and test the full workflow from template selection to employee download.

At the end, provide a summary of changed files, database migrations, API endpoints, and testing results.