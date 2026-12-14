import api from "./api.js";

const crudApi = (path) => ({
  list: (params, signal) => api.get(path, { params, signal }),
  get: (id) => api.get(`${path}/${id}`),
  create: (body) => api.post(path, body),
  update: (id, body) => api.put(`${path}/${id}`, body),
  remove: (id) => api.delete(`${path}/${id}`),
});

export const dashboardApi = { summary: (signal) => api.get("/dashboard", { signal }) };
export const metaApi = { get: () => api.get("/meta") };

export const assetApi = {
  ...crudApi("/assets"),
  history: (id) => api.get(`/assets/${id}/history`),
  exportHistory: (id) => api.get(`/assets/${id}/export/06F2`, { responseType: "blob" }),
  previewHistory: (id) => api.get(`/assets/${id}/export/06F2/preview`, { responseType: "text" }),
  nextId: (assetType) => api.get("/assets/next-id", { params: { assetType } }),
  bulk: (assets) => api.post("/assets/bulk", { assets }),
  stockLogs: (id) => api.get(`/assets/${id}/stock`),
  adjustStock: (id, body) => api.post(`/assets/${id}/stock`, body),
};

export const employeeApi = {
  ...crudApi("/employees"),
  assets: (id) => api.get(`/employees/${id}/assets`),
  departments: () => api.get("/employees/departments"),
};

export const transactionApi = {
  ...crudApi("/transactions"),
  complete: (id) => api.post(`/transactions/${id}/complete`),
  reject: (id, reason) => api.post(`/transactions/${id}/reject`, { reason }),
};

export const repairApi = {
  ...crudApi("/repairs"),
  submit: (id, body) => api.post(`/repairs/${id}/submit`, body),
  approve: (id) => api.post(`/repairs/${id}/approve`),
  sendBack: (id, reason) => api.post(`/repairs/${id}/return`, { reason }),
  components: (id) => api.get(`/repairs/${id}/components`),
};
export const componentApi = {
  list: (params, signal) => api.get("/components", { params, signal }),
  create: (body) => api.post("/components", body),
  update: (id, body) => api.put(`/components/${id}`, body),
  remove: (id) => api.delete(`/components/${id}`),
  installed: (deviceId) => api.get(`/components/device/${deviceId}`),
  deviceLogs: (deviceId) => api.get(`/components/device/${deviceId}/logs`),
  available: (params) => api.get("/components/available", { params }),
  history: (id) => api.get(`/components/${id}/history`),
  damage: (body) => api.post("/components/damage", body),
  install: (body) => api.post("/components/install", body),
  transfer: (body) => api.post("/components/transfer", body),
  returnToStock: (body) => api.post("/components/return-to-stock", body),
};

export const maintenanceApi = {
  ...crudApi("/maintenance"),
  performDesktop: (body) => api.post("/maintenance/desktop/perform", body),
  verify: (id, body) => api.post(`/maintenance/${id}/verify`, body),
};

export const serviceRequestApi = {
  ...crudApi("/service-requests"),
  stats: (signal) => api.get("/service-requests/stats", { signal }),
  technicians: () => api.get("/service-requests/technicians"),
  changeStatus: (id, body) => api.post(`/service-requests/${id}/status`, body),
  assign: (id, body) => api.post(`/service-requests/${id}/assign`, body),
};

// Reports: disposed / returned (naka-flatten nga items kada transaction)
export const reportApi = { flat: (name, params, signal) => api.get(`/reports/${name}`, { params, signal }) };