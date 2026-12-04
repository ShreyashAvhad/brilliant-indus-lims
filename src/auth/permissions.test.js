import { describe, expect, it } from "vitest";
import { canDo, COMPANY_DELETE_ROLES, PERMISSIONS } from "./permissions";

// What my_access() returns, with the starting permission grid for each role.
const GRID = {
  TECHNICIAN: ["generate_certificates", "add_company_uuc"],
  QA_REVIEWER: ["generate_certificates", "add_company_uuc", "approve_certificates"],
  LAB_MANAGER: ["generate_certificates", "add_company_uuc", "add_master", "approve_certificates"],
  ADMIN: ["generate_certificates", "add_company_uuc", "add_master", "manage_staff"],
};
const accessFor = (roles, { permissions, active = true } = {}) => ({
  active,
  roles,
  permissions: permissions ?? [...new Set(roles.flatMap((r) => GRID[r]))],
});

describe("company permissions by role", () => {
  it.each([
    ["TECHNICIAN", false],
    ["QA_REVIEWER", false],
    ["LAB_MANAGER", true],
    ["ADMIN", true],
  ])("%s: may add a company, delete=%s", (role, mayDelete) => {
    const access = accessFor([role]);
    expect(canDo(access, "add_company")).toBe(true);
    expect(canDo(access, "delete_company")).toBe(mayDelete);
  });

  it("adding a company doesn't depend on the grid", () => {
    expect(canDo(accessFor(["TECHNICIAN"], { permissions: [] }), "add_company")).toBe(true);
    // ...but adding a UUC still does.
    expect(canDo(accessFor(["TECHNICIAN"], { permissions: [] }), "add_company_uuc")).toBe(false);
  });

  it("deleting goes by role, not by a grid tick", () => {
    expect(canDo(accessFor(["TECHNICIAN"], { permissions: ["delete_company"] }), "delete_company")).toBe(false);
    expect(canDo(accessFor(["TECHNICIAN", "LAB_MANAGER"]), "delete_company")).toBe(true);
  });

  it("inactive or missing accounts can do nothing", () => {
    expect(canDo(accessFor(["ADMIN"], { active: false }), "add_company")).toBe(false);
    expect(canDo(accessFor(["ADMIN"], { active: false }), "delete_company")).toBe(false);
    expect(canDo(null, "add_company")).toBe(false);
    expect(canDo(null, "view_data")).toBe(false);
  });

  it("with staff login off, anyone may add but nobody may delete", () => {
    expect(canDo(null, "add_company", false)).toBe(true);
    expect(canDo(null, "delete_company", false)).toBe(false);
    expect(canDo(null, "manage_staff", false)).toBe(false);
  });

  it("the Permissions grid shows both rules as fixed", () => {
    const add = PERMISSIONS.find((p) => p.key === "add_company");
    const del = PERMISSIONS.find((p) => p.key === "delete_company");
    expect(add.lockedOn).toEqual(["TECHNICIAN", "QA_REVIEWER", "LAB_MANAGER", "ADMIN"]);
    expect(del.lockedOn).toEqual(COMPANY_DELETE_ROLES);
    expect(del.lockedOff).toBe(true);
  });
});
