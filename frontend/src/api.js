import axios from 'axios';

const api = axios.create({
  baseURL: '/api/v1',
  headers: { 'Content-Type': 'application/json' },
  timeout: 15_000,
});

// ── Bookings ──────────────────────────────────────────────────────────────────
export const getBookings    = (phone, includePast = false) =>
  api.get(`/bookings`, { params: { phone, includePast } });

export const getAllBookings  = (timeMin, timeMax) =>
  api.get(`/bookings/all`, { params: { timeMin, timeMax } });

export const getBooking     = (ref) =>
  api.get(`/bookings/${ref}`);

export const createBooking  = (data) =>
  api.post(`/bookings`, data);

export const cancelBooking  = (ref) =>
  api.delete(`/bookings/${ref}`);

export const updateBooking  = (ref, data) =>
  api.patch(`/bookings/${ref}`, data);

export const checkAvailability = (date) =>
  api.post(`/bookings/availability`, { date });

export const getDriverAvailability = (date) =>
  api.get(`/bookings/drivers-availability`, { params: { date } });

export const getWeeklyDriverAvailability = (weekStart) =>
  api.get(`/bookings/weekly-driver-availability`, { params: { weekStart } });

// ── Health ────────────────────────────────────────────────────────────────────
export const getHealth  = () => axios.get('/health');
export const getDrivers = () => axios.get('/health').then(r => r.data?.services?.drivers ?? []);

export default api;

// ── Logs ──────────────────────────────────────────────────────────────────────
export const getLogs = (params) =>
  api.get('/logs', { params });

// ── Users / Employees ─────────────────────────────────────────────────────────
export const getUsers = () =>
  api.get('/users');

export const addEmployee    = (data)     => api.post(`/users`, data);
export const editEmployee   = (id, data) => api.put(`/users/${id}`, data);
export const deleteEmployee = (id)       => api.delete(`/users/${id}`);

export const getBookingsByEmail = (email, includePast = true) =>
  api.get('/bookings/all', { params: { email, includePast } });

export const getBookingsByName  = (name, includePast = true) =>
  api.get('/bookings/all', { params: { name, includePast } });

// ── Driver profiles ───────────────────────────────────────────────────────────
export const getDriverProfiles  = ()          => api.get('/drivers');
export const getDriverProfile   = (id)        => api.get(`/drivers/${id}`);
export const updateDriverProfile = (id, data) => api.put(`/drivers/${id}`, data);

// ── Zone detection ────────────────────────────────────────────────────────────
export const detectZone = (address) =>
  api.get('/zone', { params: { address } });

// ── Customers ─────────────────────────────────────────────────────────────────
export const getCustomers    = ()         => api.get('/users/customers');
export const addCustomer     = (data)     => api.post('/users/customers', data);
export const updateCustomer  = (id, data) => api.put(`/users/customers/${id}`, data);
export const deleteCustomer  = (id)       => api.delete(`/users/customers/${id}`);