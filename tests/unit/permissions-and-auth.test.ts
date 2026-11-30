import test from "node:test";
import assert from "node:assert/strict";
import {
  canAuthorKB,
  canDeleteDepartments,
  canDeleteKB,
  canEditIncidents,
  canManageDepartments,
  canManageSLA,
  canManageSettings,
  canManageUsers,
  canPostInternalNotes,
  canResetWorkspace,
  canViewAuditLogs,
} from "../../src/utils/permissions.ts";
import { signJwt, verifyJwt } from "../../src/middleware/auth.ts";
import { hashPassword, verifyPassword } from "../../src/db/seed.ts";

test("RBAC permission matrix enforces strict role separation", () => {
  // Admin has full access
  assert.equal(canEditIncidents("Admin"), true);
  assert.equal(canManageSLA("Admin"), true);
  assert.equal(canDeleteDepartments("Admin"), true);
  assert.equal(canResetWorkspace("Admin"), true);

  // Manager can manage SLA, users, KB, settings, audit logs, but NOT delete departments or reset workspace
  assert.equal(canManageSLA("Manager"), true);
  assert.equal(canManageUsers("Manager"), true);
  assert.equal(canDeleteKB("Manager"), true);
  assert.equal(canManageDepartments("Manager"), true);
  assert.equal(canViewAuditLogs("Manager"), true);
  assert.equal(canDeleteDepartments("Manager"), false);
  assert.equal(canResetWorkspace("Manager"), false);

  // Engineer & Analyst can work incidents and author KB, not admin ops
  for (const role of ["Engineer", "Analyst"] as const) {
    assert.equal(canEditIncidents(role), true);
    assert.equal(canPostInternalNotes(role), true);
    assert.equal(canAuthorKB(role), true);
    assert.equal(canDeleteKB(role), false);
    assert.equal(canManageSLA(role), false);
    assert.equal(canManageUsers(role), false);
    assert.equal(canManageSettings(role), false);
  }

  // Requester is strictly restricted from operator capabilities
  assert.equal(canEditIncidents("Requester"), false);
  assert.equal(canPostInternalNotes("Requester"), false);
  assert.equal(canAuthorKB("Requester"), false);
  assert.equal(canManageSLA("Requester"), false);
  assert.equal(canManageUsers("Requester"), false);
  assert.equal(canViewAuditLogs("Requester"), false);
  assert.equal(canResetWorkspace("Requester"), false);
});

test("JWT signJwt and verifyJwt validate claims and reject tampering", () => {
  const token = signJwt({ sub: "sarah.chen@smartit.corp", uid: "usr-sarah", role: "Admin" });
  const claims = verifyJwt(token);
  assert.ok(claims);
  assert.equal(claims.uid, "usr-sarah");
  assert.equal(claims.role, "Admin");

  // Tamper payload
  const parts = token.split(".");
  const tamperedPayload = Buffer.from(
    JSON.stringify({ sub: "evil@smartit.corp", uid: "usr-owen", role: "Admin", exp: 9999999999 })
  ).toString("base64url");
  assert.equal(verifyJwt(`${parts[0]}.${tamperedPayload}.${parts[2]}`), null);

  // Tamper signature
  assert.equal(verifyJwt(`${parts[0]}.${parts[1]}.invalid_sig`), null);

  // Malformed token
  assert.equal(verifyJwt("not.a.valid.jwt.token"), null);
});

test("scrypt hashPassword and verifyPassword match valid passwords and reject wrong ones", () => {
  const hash = hashPassword("SmartIT-Enterprise-2026!");
  assert.ok(hash.includes(":"));
  assert.equal(verifyPassword("SmartIT-Enterprise-2026!", hash), true);
  assert.equal(verifyPassword("wrong-password", hash), false);
  assert.equal(verifyPassword("anything", "malformed-hash"), false);
});
