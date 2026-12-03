# Feature Implementation: Live Employee GPS Tracking

Act as a senior full-stack developer. Implement a complete Live Employee GPS Tracking feature in my existing Attendance System.

## 1. Existing Technology Stack

- Frontend: React 19 + Vite
- Styling: Tailwind CSS v4
- Backend: Laravel
- Database: MySQL
- Real-time communication: Polling (`GET /api/tracking/active` every 10–15s; works on shared hosting without a WebSocket daemon)
- Map: Google Maps API (when `VITE_GOOGLE_MAPS_API_KEY` is set) with OpenStreetMap / Leaflet fallback (no API key required)
- Icons: lucide-react

IMPORTANT:
- Work with my existing project structure.
- Inspect the existing codebase before making changes.
- Reuse existing authentication, employee management, attendance, API, and UI components.
- Do not create duplicate tables, routes, components, or authentication systems.
- Do not break existing attendance functionality.
- Follow the current UI design system.
- Do not redesign the entire application.
- Write clean, maintainable, production-quality code.

## 2. Main Feature: Automatic GPS Tracking

GPS tracking must automatically start when an employee successfully checks in and stop when the employee successfully checks out.

Workflow:

1. Employee logs into the system.
2. Employee performs check-in.
3. System verifies successful attendance creation.
4. Request browser location permission.
5. Start collecting GPS coordinates.
6. Send location data to Laravel periodically.
7. Admin receives real-time employee location updates.
8. Save GPS history throughout the working session.
9. Employee checks out.
10. Stop GPS tracking and save the final location.

Tracking must be associated with the employee's attendance ID.

Only track employees during active attendance sessions. Clearly indicate when tracking is active. Employees must be able to see their tracking status.

## 3. GPS Tracking Logic

Implement browser Geolocation API.

Use:
- navigator.geolocation.watchPosition()
- enableHighAccuracy: true
- maximumAge: 0
- timeout: 15000

Recommended location update interval: 30 seconds.

Requirements:
- Collect latitude and longitude.
- Collect GPS accuracy.
- Record timestamp.
- Prevent duplicate location submissions.
- Validate coordinates.
- Avoid unnecessary API requests.
- Handle location permission denied.
- Handle GPS unavailable.
- Handle network disconnection.
- Handle browser refresh.
- Prevent multiple tracking sessions for one attendance record.

If the internet connection is lost:
- Temporarily queue location records locally.
- Synchronize pending records when the connection returns.
- Preserve their original timestamps.
- Do not fabricate missing GPS coordinates.

Important: Browser-based tracking may stop when a browser is closed, suspended, or running in the background. Do not claim continuous tracking when the browser cannot provide location updates.

## 4. Database Design

Inspect existing database tables first.

Create a migration for:

### employee_location_logs

Columns:

- id
- employee_id (foreign key)
- attendance_id (foreign key)
- latitude (decimal 10,7)
- longitude (decimal 10,7)
- accuracy (decimal 8,2, nullable)
- recorded_at (timestamp)
- created_at
- updated_at

Add appropriate indexes for:
- employee_id
- attendance_id
- recorded_at

Do not duplicate employee or attendance information unnecessarily.

Create appropriate Laravel model relationships.

## 5. Backend API

Implement secure Laravel API endpoints.

Suggested endpoints:

POST /api/tracking/start
POST /api/tracking/location
POST /api/tracking/stop

GET /api/tracking/active
GET /api/tracking/employees
GET /api/tracking/employees/{id}/history

Requirements:

- Authenticate every request.
- Validate all incoming data.
- Verify employee ownership of attendance records.
- Only accept location updates for active attendance sessions.
- Prevent employees from submitting locations for other employees.
- Restrict tracking dashboard and history access to authorized administrators.
- Apply rate limiting.
- Use database transactions where appropriate.

## 6. Real-Time Tracking

Use lightweight polling (`GET /api/tracking/active` every 10–15 seconds) so live tracking works reliably on shared hosting without requiring a WebSocket daemon.

When a new GPS location is received:

- Save it to MySQL.
- Update the employee's last-seen timestamp.
- Admin map fetches active locations automatically without refreshing the page.

Do not expose employee GPS coordinates to unauthorized users.

## 7. Admin Live Tracking Dashboard

Add a new sidebar menu item:

Live Tracking

Design a professional workforce management dashboard.

### Dashboard Summary Cards

- Total Employees Working
- Currently Tracking
- GPS Offline
- Location Permission Denied

### Map

Display:
- Employee markers.
- Employee names.
- Profile pictures if available.
- Current GPS positions.
- Last location update.
- Employee status.
- Movement routes.

When clicking an employee marker, show a popup containing:

- Employee name
- Employee ID
- Department
- Attendance status
- Check-in time
- Last GPS update
- GPS accuracy

### Employee List

Create a sidebar panel next to the map.

Display:
- Employee profile photo
- Employee name
- Department
- Check-in time
- GPS status
- Last updated time

Add:
- Search employee.
- Filter by department.
- Filter by GPS status.
- Filter by attendance status.
- Select employee to focus on their map marker.

### Map Controls

- Zoom in/out.
- Center map.
- Show all employees.
- Follow selected employee.
- Show/hide movement routes.

Keep the interface clean, responsive, and consistent with the existing dashboard.

## 8. Employee Location History

Create a detailed location history page.

Admin can:

- Select an employee.
- Select a date.
- View their recorded GPS points.
- View their movement route on the map.
- View the time of each location record.
- View the first and last recorded locations.
- View check-in and check-out locations.

Use recorded GPS points only. Never generate fake routes or estimated locations.

## 9. Automatic Tracking Lifecycle

Implement these rules:

CHECK-IN:
- Create attendance record successfully.
- Start tracking.
- Register the active tracking session.
- Send the first GPS location.

DURING WORK:
- Update GPS approximately every 30 seconds when available.
- Broadcast updates to authorized administrators.
- Save location history.
- Maintain pending updates during temporary network interruptions.

CHECK-OUT:
- Capture final GPS location when available.
- Save final location.
- Stop the Geolocation watcher using clearWatch().
- Mark tracking session as stopped.
- Prevent further location submissions for that attendance record.

BROWSER REFRESH:
- Check whether the employee has an active attendance session.
- Restore tracking if permission is available.
- Prevent duplicate watchers.

## 10. Security and Privacy

- Require HTTPS.
- Request explicit browser location permission.
- Display a visible GPS tracking indicator.
- Explain that tracking operates during active working hours.
- Stop tracking after check-out.
- Enforce employee and administrator permissions.
- Define configurable location-history retention.
- Never allow employees to view other employees' location histories.

## 11. UI/UX Requirements

Design should look like a real commercial workforce management system.

- Professional SaaS dashboard.
- Clean white cards.
- Existing sidebar and navbar.
- Responsive desktop, tablet, and mobile layouts.
- Consistent spacing and typography.
- Loading skeletons.
- Empty states.
- Error states.
- Clear GPS permission messages.
- Online, Offline, and Tracking indicators.

Avoid:
- Excessive gradients.
- Too many colors.
- Unnecessary animations.
- Overloaded dashboards.
- Fake map data in production.

## 12. Testing

Test these scenarios:

1. Employee checks in and tracking starts.
2. First GPS location is successfully saved.
3. GPS updates arrive every 30 seconds.
4. Admin sees location updates without refreshing.
5. Employee checks out and tracking stops.
6. Browser refresh restores an active tracking session.
7. Location permission is denied.
8. Internet disconnects and reconnects.
9. Employee cannot submit another employee's location.
10. Employee cannot submit locations after check-out.
11. Admin can view location history.
12. Unauthorized users cannot access tracking information.

## 13. Implementation Process

Work in phases:

Phase 1: Inspect existing attendance and authentication architecture.

Phase 2: Implement database migrations, models, and relationships.

Phase 3: Implement secure Laravel APIs.

Phase 4: Implement React GPS tracking lifecycle.

Phase 5: Implement automatic 10–15s live polling for the admin map.

Phase 6: Build Admin Live Tracking dashboard.

Phase 7: Build Location History page.

Phase 8: Test integration with existing attendance functionality.

After each phase:
- Explain which files were created or modified.
- Explain what was implemented.
- Identify any environment variables or API keys needed.
- Report any remaining issues.

Do not skip phases or replace working existing functionality.

Final goal: A fully integrated Live Employee GPS Tracking feature where tracking automatically starts at check-in, updates employee locations throughout the active shift, and stops at check-out.