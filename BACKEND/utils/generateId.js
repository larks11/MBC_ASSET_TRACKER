import { nextSeq, peekSeq } from "../models/Counter.js";

// Asset ID format: ICT-XX-00001  (XX = type code)
export const TYPE_CODES = {
  Desktop: "DC", Laptop: "LP", Monitor: "MT", Keyboard: "KB", Mouse: "MS", AVR: "AV", UPS: "PS",
  "Service Printer": "SP", "CCTV Camera": "CV", "CCTV Power Supply": "CS",
  "Digital Video Recorder": "DV", "Network Video Recorder": "NV", Printer: "PR", Photocopier: "PC",
  "Wireless Devices": "WD", "Switch Hub": "SH", "External HDD": "EH", Telephone: "TP", Biometric: "BM",
  Camera: "CM", PABX: "PB", Telefax: "TF", "POE Switch": "PE", "Unmanned Aerial Vehicle (Drone)": "UV",
  Speaker: "SK", "Flash Drive": "FD", Projector: "PJ", "Network Storage": "NS", "Smart Phone": "SM", Server: "SV",
  // add-ons
  RAM: "RM", Motherboard: "MB", "Internal Storage - DC": "ID", "Internal Storage - LC": "IL",
  "Power Supply": "PW", "Video Card": "VC",
  // daan nga types (para dili mabungkag ang existing assets)
  CCTV: "CV", DVR: "DV", NVR: "NV", Router: "RT", Switch: "ST", Biometrics: "BM", Tablet: "TB", "Access Point": "AP",
};

export const typeCode = (assetType = "") => TYPE_CODES[assetType] || "OT";
const pad = (n) => String(n).padStart(5, "0");

export async function generateAssetId(assetType) {
  const code = typeCode(assetType);
  const seq = await nextSeq(`asset:${code}`);
  return `ICT-${code}-${pad(seq)}`;
}

export async function previewAssetId(assetType) {
  const code = typeCode(assetType);
  return `ICT-${code}-${pad(await peekSeq(`asset:${code}`))}`;
}

// e.g. MR-2026-00001, TKT-2026-00001, SRF-2026-00001
export async function generateDocNo(prefix) {
  const year = new Date().getFullYear();
  const seq = await nextSeq(`doc:${prefix}:${year}`);
  return `${prefix}-${year}-${pad(seq)}`;
}