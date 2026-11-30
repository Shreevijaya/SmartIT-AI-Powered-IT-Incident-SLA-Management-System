import type { UserRole } from "../types/itsm";

export const canEditIncidents = (role?: UserRole) =>
  role === "Admin" || role === "Manager" || role === "Engineer" || role === "Analyst";

export const canPostInternalNotes = (role?: UserRole) =>
  role === "Admin" || role === "Manager" || role === "Engineer" || role === "Analyst";

export const canManageSLA = (role?: UserRole) =>
  role === "Admin" || role === "Manager";

export const canAuthorKB = (role?: UserRole) =>
  role === "Admin" || role === "Manager" || role === "Engineer" || role === "Analyst";

export const canDeleteKB = (role?: UserRole) =>
  role === "Admin" || role === "Manager";

export const canManageUsers = (role?: UserRole) =>
  role === "Admin" || role === "Manager";

export const canManageDepartments = (role?: UserRole) =>
  role === "Admin" || role === "Manager";

export const canDeleteDepartments = (role?: UserRole) => role === "Admin";

export const canManageSettings = (role?: UserRole) =>
  role === "Admin" || role === "Manager";

export const canViewAuditLogs = (role?: UserRole) =>
  role === "Admin" || role === "Manager";

export const canResetWorkspace = (role?: UserRole) => role === "Admin";
