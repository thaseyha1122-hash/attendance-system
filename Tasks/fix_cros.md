
# Fix React + Laravel CORS and API Connection Issues

Act as a senior full-stack developer. Diagnose and fix the API connection problems in my existing Attendance System.

## 1. Current Error

Frontend:
https://192.168.0.147:5174

Backend:
http://127.0.0.1:8000

Error:

Access to XMLHttpRequest has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.

Affected API:
GET /api/settings/branding

The API returns HTTP 200, but the browser blocks the response because the required CORS headers are missing.

## 2. Inspect the Existing Project First

Inspect:
- React Axios configuration.
- Frontend environment variables.
- Laravel config/cors.php.
- Laravel middleware configuration.
- Laravel API routes.
- Authentication configuration.
- Vite server configuration.
- HTTPS and local network configuration.

Identify the actual root cause before modifying files.

## 3. Fix Frontend API Configuration

Requirements:

- Remove hardcoded 127.0.0.1 API URLs.
- Use environment variables for API configuration.
- Configure one centralized Axios instance.
- Ensure all API requests use the same base URL.
- Avoid duplicate API configurations.
- Support local development and production environments.

Example:

VITE_API_URL=https://192.168.0.147:8000/api

Do not blindly use this URL if the backend does not support HTTPS. Configure the correct backend URL based on the actual environment.

## 4. Fix Laravel CORS

Configure Laravel CORS correctly.

Allow the development frontend origin:

https://192.168.0.147:5174

Requirements:
- Configure api/* paths.
- Support GET, POST, PUT, PATCH, DELETE, OPTIONS.
- Configure allowed headers correctly.
- Configure credentials only if required by the existing authentication method.
- Ensure OPTIONS preflight requests work.
- Ensure CORS headers are returned for successful and error responses.
- Do not use wildcard origins together with credentialed requests.

Inspect whether custom middleware, exceptions, proxies, or web server configuration are preventing CORS headers from being added.

## 5. Fix Local Network Communication

The frontend is accessed through a LAN IP address.

Ensure:
- Laravel listens on the correct network interface.
- API URL uses an address reachable from the frontend device.
- Do not use 127.0.0.1 when another device needs to access the backend.
- Configure HTTPS for both frontend and backend when using HTTPS.
- Prevent mixed-content errors.

## 6. Vite Configuration

Inspect vite.config.js.

Ensure the development server supports LAN access.

Example:

server: {
    host: '0.0.0.0',
    port: 5174,
    strictPort: true
}

Keep existing configuration and plugins.

## 7. Laravel Cache and Middleware

After changing Laravel configuration:

- Clear configuration cache.
- Clear application cache if necessary.
- Verify CORS middleware is active.
- Check that OPTIONS requests are not blocked by authentication middleware.
- Ensure API routes still work normally.

## 8. Security

- Do not disable browser CORS security.
- Do not use browser extensions as a workaround.
- Do not allow every origin in production.
- Do not expose private API credentials.
- Preserve existing authentication and authorization.
- Configure separate development and production origins.

## 9. Testing

Test the following:

1. GET /api/settings/branding.
2. OPTIONS preflight request.
3. React Axios requests.
4. Frontend accessed through LAN IP.
5. Backend accessed through LAN IP.
6. Authentication requests.
7. Other existing API endpoints.
8. Production API configuration.

Verify the actual response headers include:

Access-Control-Allow-Origin
Access-Control-Allow-Methods
Access-Control-Allow-Headers

## 10. Final Requirements

- Fix the root cause, not just hide the error.
- Do not rewrite the entire application.
- Do not modify unrelated features.
- Do not break attendance, authentication, employee management, or tracking.
- Keep the existing project architecture.
- Report every file modified.
- Explain the exact commands needed to restart the frontend and backend.
- Confirm which API URL should be used.

Implement and test the solution before declaring it fixed.