# Feature Enhancement: Employee Profile-Based Live Tracking

Update the existing Live Tracking module in my Attendance System.

## 1. Main Concept

Instead of displaying all employee information directly on the map, create an employee profile list.

Admin can click an employee's profile to view their complete live tracking details.

Keep the interface clean, professional, modern, and user-friendly.

Do not redesign the entire application. Follow the existing design system and reuse existing components.

## 2. Employee List UI

Create an employee list panel on the Live Tracking page.

Each employee item should display:

- Employee profile photo
- Employee full name
- Employee ID
- Job position or department
- Attendance status
- GPS tracking status
- Last location update time

Example:

Seyha
Office Staff
EMP001
● Tracking Active

Vicheka
Sales Staff
EMP002
● GPS Offline

### Employee List Features

- Search by employee name or ID.
- Filter by department.
- Filter by attendance status.
- Filter by GPS tracking status.
- Sort by employee name or latest location update.
- Highlight the currently selected employee.

Clicking an employee profile should open their detail view.

## 3. Employee Detail View

When the admin clicks an employee, open a right-side drawer or detail panel.

Use a clean profile header:

- Employee profile photo
- Full name
- Employee ID
- Department
- Job position
- Current attendance status
- GPS tracking status

### Attendance Information

Display:

- Check-in time
- Check-in location
- Current working duration
- Last GPS update
- Check-out time, if completed

### Live Location Information

Display:

- Current latitude
- Current longitude
- GPS accuracy
- Last updated timestamp
- Current readable address, if reverse geocoding is available

### Tracking Information

Display:

- Tracking started time
- Total recorded GPS points
- Tracking duration
- GPS connection status

## 4. Employee Tracking Map

When an employee is selected:

- Focus the map on that employee's latest GPS coordinates.
- Display their current location marker.
- Display their movement route for the current attendance session.
- Update their marker automatically when new GPS coordinates arrive.
- Keep the selected employee's details synchronized with real-time updates.

Add map controls:

- Zoom in/out.
- Center on employee.
- Show full movement route.
- Follow employee.
- Reset map view.

When selecting another employee, update the detail panel and map accordingly.

## 5. Tracking History

Inside the employee detail view, add a Location History section.

Allow admin to:

- View today's tracking history.
- Select a specific date.
- View GPS coordinates and timestamps.
- View the movement route.
- See the first and last recorded location.

Only display actual recorded GPS data.

## 6. UI Layout

Desktop layout:

- Left sidebar: Existing application navigation.
- Main content: Employee list.
- Map: Large central area.
- Right panel: Selected employee details.

On smaller screens:

- Employee list should be accessible through a collapsible panel.
- Employee details should open in a drawer.
- Map should remain responsive.

Use existing Tailwind CSS components and lucide-react icons.

Avoid:
- Too many cards.
- Excessive gradients.
- Unnecessary animations.
- Overloaded information.
- Fake employee locations.

## 7. Real-Time Integration

Use the existing Laravel API and WebSocket implementation.

When an employee sends a new GPS location:

- Update their employee list status.
- Update their current location.
- Update the map marker.
- Update the selected employee's GPS information.
- Update their last location timestamp.

Do not reload the entire page for GPS updates.

Use private channels and existing authorization rules.

## 8. Important Requirements

- Reuse existing employee profile data.
- Reuse existing attendance records.
- Reuse the employee location logs table.
- Do not create duplicate database tables.
- Do not generate fake GPS data.
- Do not break existing attendance functionality.
- Respect employee location privacy.
- Only authorized administrators can view employee tracking details.

## 9. Final Expected Experience

Admin opens Live Tracking.

Admin sees a list of employees with profile photos and tracking statuses.

Admin clicks Seyha's profile.

The detail panel opens and displays Seyha's information, attendance details, and live GPS status.

The map automatically focuses on Seyha's current location and displays the route recorded since check-in.

When Seyha moves, the map and employee details update automatically.

Implement this feature in the existing project and explain all files created or modified.