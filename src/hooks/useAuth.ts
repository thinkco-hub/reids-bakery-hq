import { useEffect, useState } from "react";
import { initialUsers } from "../data/initialUsers";
import { LAST_LOGIN_EMAIL_KEY, verifyPassword } from "../utils/auth";
import { recordAuditEvent } from "../utils/auditLog";
import { canAssignRole, canManageRoles, roleLabel } from "../utils/permissions";
import type { LoginCredentials, User, UserId, UserRole } from "../types/domain";

const ATTEMPTS_STORAGE_KEY = "bakery.loginAttempts";
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 60_000;

interface AttemptRecord {
  failedAttempts: number;
  lockedUntil: number | null;
}

type AttemptsByEmail = Record<string, AttemptRecord>;

function loadAttempts(): AttemptsByEmail {
  try {
    const raw = localStorage.getItem(ATTEMPTS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export type LoginResult = { ok: true } | { ok: false; error: string };
export type RoleChangeResult = { ok: true } | { ok: false; error: string };
export type UserActiveResult = { ok: true } | { ok: false; error: string };

function removeStoredItem(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore storage errors (e.g. private browsing)
  }
}

/**
 * Owns login/logout, per-email rate limiting, user role changes and account
 * activation. There is no persisted session — currentUser always starts null,
 * so a page refresh returns to the login page. The rate-limit record IS
 * persisted (localStorage), and exposed live via getLockedUntil so the UI
 * reflects an in-progress lockout immediately after a refresh, not just after
 * the next submit. Role changes and active status are session-only and reset to
 * the seed users on reload; any stale role override left by earlier builds is
 * cleared on mount and never read.
 */
export function useAuth() {
  const [users, setUsers] = useState<User[]>(() => initialUsers.map((u) => ({ ...u })));
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [attempts, setAttempts] = useState<AttemptsByEmail>(loadAttempts);

  useEffect(() => {
    removeStoredItem("bakery.userRoles");
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(ATTEMPTS_STORAGE_KEY, JSON.stringify(attempts));
    } catch {
      // ignore storage errors (e.g. private browsing)
    }
  }, [attempts]);

  /** Timestamp (ms) the given email is locked out until, or null if not locked. */
  const getLockedUntil = (email: string): number | null => {
    const key = email.trim().toLowerCase();
    return attempts[key]?.lockedUntil ?? null;
  };

  const login = async ({ email, password }: LoginCredentials): Promise<LoginResult> => {
    const key = email.trim().toLowerCase();
    const now = Date.now();
    const record = attempts[key];

    if (record?.lockedUntil && record.lockedUntil > now) {
      return { ok: false, error: "Too many failed attempts. Please wait for the lockout to expire." };
    }

    const user = users.find((u) => u.email.toLowerCase() === key && u.active);
    const valid = user ? await verifyPassword(password, user.passwordHash) : false;

    if (valid && user) {
      setAttempts((prev) => {
        const rest = { ...prev };
        delete rest[key];
        return rest;
      });
      removeStoredItem(LAST_LOGIN_EMAIL_KEY);
      setCurrentUser(user);
      recordAuditEvent({
        userId: user.id,
        userName: user.name,
        userRole: user.role,
        action: "auth.login.success",
        details: `${user.email} logged in`,
      });
      return { ok: true };
    }

    const existingRecord = attempts[key];
    const lockoutExpired = !!existingRecord?.lockedUntil && existingRecord.lockedUntil <= now;
    const prevRecord =
      existingRecord && !lockoutExpired ? existingRecord : { failedAttempts: 0, lockedUntil: null };
    const failedAttempts = prevRecord.failedAttempts + 1;
    const lockedUntil = failedAttempts >= MAX_ATTEMPTS ? now + LOCKOUT_MS : null;
    setAttempts((prev) => ({ ...prev, [key]: { failedAttempts, lockedUntil } }));

    recordAuditEvent({
      userId: null,
      userName: email.trim(),
      userRole: null,
      action: lockedUntil ? "auth.login.lockout" : "auth.login.failure",
      details: lockedUntil
        ? `Locked out for 60s after ${failedAttempts} failed attempts`
        : `Failed login attempt (${failedAttempts}/${MAX_ATTEMPTS})`,
    });

    return { ok: false, error: "Invalid email or password." };
  };

  const logout = () => {
    if (currentUser) {
      recordAuditEvent({
        userId: currentUser.id,
        userName: currentUser.name,
        userRole: currentUser.role,
        action: "auth.logout",
        details: `${currentUser.email} logged out`,
      });
    }
    removeStoredItem(LAST_LOGIN_EMAIL_KEY);
    setCurrentUser(null);
  };

  /** Changes a user's role on behalf of the signed-in user, enforcing who may assign what. */
  const updateUserRole = (userId: UserId, newRole: UserRole): RoleChangeResult => {
    if (!currentUser) return { ok: false, error: "You must be signed in." };
    const target = users.find((u) => u.id === userId);
    if (!target) return { ok: false, error: "User not found." };
    if (target.role === newRole) return { ok: true };

    if (!canAssignRole(currentUser.role, target.role, newRole)) {
      return { ok: false, error: "You don't have permission to make this role change." };
    }
    const activeSuperAdmins = users.filter((u) => u.active && u.role === "super_admin");
    if (target.role === "super_admin" && activeSuperAdmins.length <= 1) {
      return { ok: false, error: "There must be at least one Super Admin." };
    }

    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u)));
    // Keep the signed-in session in step so permissions update immediately.
    if (currentUser.id === userId) setCurrentUser({ ...currentUser, role: newRole });

    recordAuditEvent({
      userId: currentUser.id,
      userName: currentUser.name,
      userRole: currentUser.role,
      action: "user.role_changed",
      entityType: "User",
      entityId: userId,
      details: `Changed ${target.name}'s role from ${roleLabel(target.role)} to ${roleLabel(newRole)}`,
    });
    return { ok: true };
  };

  /** Activates or deactivates a user's account on behalf of the signed-in user. */
  const setUserActive = (userId: UserId, active: boolean): UserActiveResult => {
    if (!currentUser) return { ok: false, error: "You must be signed in." };
    const target = users.find((u) => u.id === userId);
    if (!target) return { ok: false, error: "User not found." };
    if (target.active === active) return { ok: true };

    if (!canManageRoles(currentUser.role)) {
      return { ok: false, error: "You don't have permission to change account status." };
    }
    if (!active && currentUser.id === userId) {
      return { ok: false, error: "You cannot deactivate your own account." };
    }
    const activeSuperAdmins = users.filter((u) => u.active && u.role === "super_admin");
    if (!active && target.role === "super_admin" && activeSuperAdmins.length <= 1) {
      return { ok: false, error: "There must be at least one Super Admin." };
    }

    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, active } : u)));

    recordAuditEvent({
      userId: currentUser.id,
      userName: currentUser.name,
      userRole: currentUser.role,
      action: active ? "user.reactivated" : "user.deactivated",
      entityType: "User",
      entityId: userId,
      details: `${active ? "Reactivated" : "Deactivated"} ${target.name}'s account`,
    });
    return { ok: true };
  };

  return { users, currentUser, login, logout, getLockedUntil, updateUserRole, setUserActive };
}
