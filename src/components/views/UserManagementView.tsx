import { useId, useState } from "react";
import SelectField from "../common/SelectField";
import DeleteConfirmDialog from "../common/DeleteConfirmDialog";
import SearchField from "../common/SearchField";
import Table, { TableHead } from "../common/Table";
import EmptyState from "../common/EmptyState";
import Badge from "../common/Badge";
import Button from "../common/Button";
import Toast from "../common/Toast";
import { useAnnounce } from "../common/Announcer";
import { ALL_ROLES, ROLE_LABELS, canAssignRole, canManageRoles } from "../../utils/permissions";
import type { RoleChangeResult, UserActiveResult } from "../../hooks/useAuth";
import type { User, UserId, UserRole } from "../../types/domain";

interface UserManagementViewProps {
  users: User[];
  currentUser: User;
  onChangeRole: (userId: UserId, newRole: UserRole) => RoleChangeResult;
  onSetActive: (userId: UserId, active: boolean) => UserActiveResult;
}

interface Feedback {
  type: "success" | "error";
  message: string;
}

export default function UserManagementView({
  users,
  currentUser,
  onChangeRole,
  onSetActive,
}: UserManagementViewProps) {
  const headingId = useId();
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [pendingDeactivate, setPendingDeactivate] = useState<User | null>(null);
  const [search, setSearch] = useState("");
  const mayManage = canManageRoles(currentUser.role);
  const announce = useAnnounce();

  const activeUsers = users.filter((u) => u.active);

  const query = search.trim().toLowerCase();
  const filteredUsers = query
    ? users.filter(
        (user) =>
          user.name.toLowerCase().includes(query) ||
          user.email.toLowerCase().includes(query) ||
          ROLE_LABELS[user.role].toLowerCase().includes(query)
      )
    : users;

  const handleChange = (user: User, newRole: UserRole) => {
    const result = onChangeRole(user.id, newRole);
    const message = result.ok ? `${user.name} is now ${ROLE_LABELS[newRole]}.` : result.error;
    if (result.ok) announce(message);
    setFeedback({ type: result.ok ? "success" : "error", message });
  };

  const handleSetActive = (user: User, active: boolean) => {
    const result = onSetActive(user.id, active);
    const message = result.ok
      ? active
        ? `${user.name}'s account has been reactivated.`
        : `${user.name}'s account has been deactivated.`
      : result.error;
    if (result.ok) announce(message);
    setFeedback({ type: result.ok ? "success" : "error", message });
  };

  const roleState = (user: User) => {
    const options = ALL_ROLES.map((role) => ({
      role,
      allowed: role === user.role || canAssignRole(currentUser.role, user.role, role),
    }));
    return {
      options,
      locked: options.every((option) => option.role === user.role || !option.allowed),
    };
  };

  const renderAccountAction = (user: User, locked: boolean, className = "") => {
    if (!mayManage) {
      return <p className="text-xs text-gray-500">You do not have permission to change account status</p>;
    }
    if (user.id === currentUser.id) {
      return <p className="text-xs text-gray-500">You cannot deactivate your own account</p>;
    }
    if (locked) {
      return <p className="text-xs text-gray-500">Only a Super Admin can change this role</p>;
    }
    return (
      <Button
        size="sm"
        variant={user.active ? "ghostDanger" : "ghostSuccess"}
        className={className}
        onClick={() => (user.active ? setPendingDeactivate(user) : handleSetActive(user, true))}
        aria-label={`${user.active ? "Deactivate" : "Reactivate"} ${user.name}`}
      >
        {user.active ? "Deactivate" : "Reactivate"}
      </Button>
    );
  };

  return (
    <div className="max-w-6xl mx-auto animate-fadeIn pb-10 w-full">
      <header className="mb-6 md:mb-8">
        <h2 id={headingId} className="text-3xl font-bold text-ink">Roles</h2>
        <p className="text-gray-500 mt-1">
          Assign roles and manage account status. A role controls which views a user can open.
        </p>
      </header>

      {feedback?.type === "error" && (
        <div
          role="alert"
          className="mb-4 px-4 py-3 rounded-lg text-sm font-medium border bg-red-50 text-red-700 border-red-200"
        >
          {feedback.message}
        </div>
      )}

      <p role="status" className="text-sm text-gray-500 mb-3">
        {query
          ? `${filteredUsers.length} of ${users.length} ${users.length === 1 ? "user" : "users"} shown`
          : `${activeUsers.length} active ${activeUsers.length === 1 ? "user" : "users"}`}
      </p>

      <div className="bg-white border border-gray-200 rounded-lg p-2 mb-4 flex shadow-sm">
        <SearchField
          value={search}
          onChange={setSearch}
          ariaLabel="Search users by name, email or role"
          placeholder="Search name, email or role..."
        />
      </div>

      {users.length === 0 ? (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <EmptyState title="No users." hint="Accounts appear here once they are created." />
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <EmptyState
            title="No users match your search."
            action={
              <Button size="sm" variant="ghostBrand" onClick={() => setSearch("")}>
                Clear search
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="max-[769px]:hidden">
            <Table label="Roles list" labelledBy={headingId} minWidth="min-w-[760px]">
              <TableHead>
                <th scope="col" className="px-6 py-4">User</th>
                <th scope="col" className="px-6 py-4">Email</th>
                <th scope="col" className="px-6 py-4">Role</th>
                <th scope="col" className="px-6 py-4">Status</th>
                <th scope="col" className="px-6 py-4">Actions</th>
              </TableHead>
              <tbody className="divide-y divide-gray-200 text-sm">
                {filteredUsers.map((user) => {
                  const isSelf = user.id === currentUser.id;
                  const { options, locked } = roleState(user);

                  return (
                    <tr key={user.id} className="hover:bg-gray-50/50 transition-colors">
                      <th scope="row" className="px-6 py-4 text-left font-normal">
                        <span className="font-medium text-ink">{user.name}</span>
                        {isSelf && (
                          <Badge family="micro" tone="attention" className="ml-2">
                            You
                          </Badge>
                        )}
                      </th>
                      <td className="px-6 py-4 text-gray-600">{user.email}</td>
                      <td className="px-6 py-4">
                        <SelectField
                          value={user.role}
                          disabled={locked}
                          onChange={(e) => handleChange(user, e.target.value as UserRole)}
                          aria-label={`Role for ${user.name}`}
                          wrapperClassName="w-fit"
                          className="pl-3 py-1.5 border border-gray-200 rounded-md bg-white text-sm text-gray-800 focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none disabled:bg-gray-50 disabled:text-gray-500 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {options.map(({ role, allowed }) => (
                            <option key={role} value={role} disabled={!allowed}>
                              {ROLE_LABELS[role]}
                            </option>
                          ))}
                        </SelectField>
                        {locked && (
                          <p className="text-xs text-gray-500 mt-1">
                            Only a Super Admin can change this role
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <Badge family="micro" tone={user.active ? "success" : "neutral"}>
                          {user.active ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="px-6 py-4">{renderAccountAction(user, locked)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </div>
          <div className="hidden max-[769px]:grid gap-3">
            {filteredUsers.map((user) => {
              const isSelf = user.id === currentUser.id;
              const { options, locked } = roleState(user);

              return (
                <article
                  key={user.id}
                  className="rounded-lg border border-gray-200 bg-white px-4 py-3.5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-ink">
                        {user.name}
                        {isSelf && (
                          <Badge family="micro" tone="attention" className="ml-2">
                            You
                          </Badge>
                        )}
                      </p>
                      <p className="truncate text-sm text-gray-600">{user.email}</p>
                    </div>
                    <Badge family="micro" tone={user.active ? "success" : "neutral"} className="shrink-0">
                      {user.active ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                  <div className="mt-3 grid gap-2">
                    <SelectField
                      value={user.role}
                      disabled={locked}
                      onChange={(e) => handleChange(user, e.target.value as UserRole)}
                      aria-label={`Role for ${user.name}`}
                      wrapperClassName="w-full"
                      className="w-full min-h-[2.75rem] pl-3 py-1.5 border border-gray-200 rounded-md bg-white text-sm text-gray-800 focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none disabled:bg-gray-50 disabled:text-gray-500 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {options.map(({ role, allowed }) => (
                        <option key={role} value={role} disabled={!allowed}>
                          {ROLE_LABELS[role]}
                        </option>
                      ))}
                    </SelectField>
                    {locked && (
                      <p className="text-xs text-gray-500">Only a Super Admin can change this role</p>
                    )}
                    {renderAccountAction(user, locked, "min-h-[2.75rem] w-full")}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {feedback?.type === "success" && (
        <Toast message={feedback.message} onClose={() => setFeedback(null)} />
      )}

      {pendingDeactivate && (
        <DeleteConfirmDialog
          title="Deactivate this account?"
          message={`Deactivating ${pendingDeactivate.name} (${pendingDeactivate.email}) blocks their sign-in until the account is reactivated. The account and its audit history are kept.`}
          confirmLabel="Deactivate"
          onConfirm={() => {
            handleSetActive(pendingDeactivate, false);
            setPendingDeactivate(null);
          }}
          onCancel={() => setPendingDeactivate(null)}
        />
      )}
    </div>
  );
}
