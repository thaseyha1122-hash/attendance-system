import { api } from './api'

export const trackingService = {
  start: (payload) => api.post('/tracking/start', payload).then((r) => r.data),
  sendLocation: (payload) => api.post('/tracking/location', payload).then((r) => r.data),
  stop: (payload) => api.post('/tracking/stop', payload).then((r) => r.data),
  active: (params = {}) => api.get('/tracking/active', { params }).then((r) => r.data),
  employees: () => api.get('/tracking/employees').then((r) => r.data),
  history: (employeeId, params = {}) => api.get(`/tracking/employees/${employeeId}/history`, { params }).then((r) => r.data),
}
