import api from "./api";

// Ang api interceptor mobalik na sa response.data, mao nga direkta ang resulta dinhi.
export const syncApi = {
  status: (check = false) => api.get("/sync/status", { params: check ? { check: 1 } : {} }),
  run: (direction = "both") => api.post("/sync/run", { direction }, { timeout: 0 }),
  restore: () => api.post("/sync/restore", { confirm: true }, { timeout: 0 }),

  // Backup
  exportBackup: () => api.get("/sync/backup/export", { responseType: "blob", timeout: 0 }),
  importBackup: (file, mode = "merge") =>
    api.post(`/sync/backup/import?mode=${mode}`, file, {
      headers: { "Content-Type": "application/octet-stream" },
      timeout: 0,
    }),
  backupToCloud: () => api.post("/sync/backup/cloud", {}, { timeout: 0 }),
  cloudBackups: () => api.get("/sync/backup/cloud"),
  downloadCloudBackup: (id) => api.get(`/sync/backup/cloud/${id}`, { responseType: "blob", timeout: 0 }),
};

// Files (local + cloud storage). Pananglitan:
//   const saved = await filesApi.upload(file, { refModel: "Asset", refId: asset._id });
//   <img src={filesApi.url(saved.id)} />   // mo-gana lang kung naay token header; gamita ang filesApi.blobUrl
export const filesApi = {
  list: (params) => api.get("/files", { params }),
  upload: (file, { refModel, refId } = {}) =>
    api.post("/files", file, {
      params: { name: file.name, refModel, refId },
      headers: { "Content-Type": file.type || "application/octet-stream" },
      timeout: 0,
    }),
  remove: (id) => api.delete(`/files/${id}`),
  // Para sa <img>/<iframe> (kinahanglan ang Authorization header, mao nga blob URL)
  blobUrl: async (id) => URL.createObjectURL(await api.get(`/files/${id}`, { responseType: "blob" })),
};

export const saveBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
};