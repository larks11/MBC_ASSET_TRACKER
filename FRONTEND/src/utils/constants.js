
export const ASSET_STATUSES = ["Active", "Available", "Damaged", "For Repair", "Disposed"];

export const ASSET_TYPES = [
  "Desktop", "Laptop", "Monitor", "Keyboard", "Mouse", "AVR", "UPS", "Service Printer", "CCTV Camera",
  "CCTV Power Supply", "Digital Video Recorder", "Network Video Recorder", "Printer", "Photocopier",
  "Wireless Devices", "Switch Hub", "External HDD", "Telephone", "Biometric", "Camera", "PABX", "Telefax",
  "POE Switch", "Unmanned Aerial Vehicle (Drone)", "Speaker", "Flash Drive", "Projector", "Network Storage",
  "Smart Phone", "Server",
];

export const REPAIR_STATUSES = ["For Repair", "For Release", "Repaired", "Damaged"];
export const TXN_STATUSES = ["Pending", "Completed", "Rejected"];

export const COMPANIES = ["MAC", "CSC", "PMI", "BAD", "OMHAS", "OCS"];
export const SYSTEM_TYPES = ["64-bit", "32-bit", "N/A"];
export const ADDON_NAMES = ["RAM", "Motherboard", "Internal Storage - DC", "Internal Storage - LC", "Power Supply", "Video Card"];
export const DOCUMENT_TYPES = ["RF", "MR", "Project Turnover"];

// Service requests
export const SR_STATUSES = ["Pending", "Approved", "In Progress", "On Hold", "Completed", "Rejected"];
export const SR_PRIORITIES = ["Low", "Medium", "High", "Urgent"];
export const SR_TYPES = [
  "Hardware Problem",
  "Software Problem",
  "Network / Internet Problem",
  "Printer Problem",
  "CCTV / Security System",
  "Account / Access Problem",
  "Installation Request",
  "Maintenance Request",
  "Other",
];

// Add-on specifications
export const RAM_SIZES = ["2GB", "4GB", "8GB", "12GB", "16GB", "32GB", "64GB", "128GB"];

export const STORAGE_SIZES = [
  "120GB", "128GB", "240GB", "250GB", "256GB", "320GB",
  "480GB", "500GB", "512GB", "1TB", "2TB", "4TB",
];

export const ADDON_STATUSES = ["Active", "Available", "Damaged"];
