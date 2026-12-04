import { useId, useState } from "react";
import SelectField from "../common/SelectField";
import DeleteConfirmDialog from "../common/DeleteConfirmDialog";
import SearchField from "../common/SearchField";
import Table, { TableHead } from "../common/Table";
import EmptyState from "../common/EmptyState";
import Badge from "../common/Badge";
import Button from "../common/Button";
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
    setFeedback(
      result.ok
        ? { type: "success", message: `${user.name} is now ${ROLE_LABELS[newRole]}.` }
        : { type: "error", message: result.error }
    );
  };

  const handleSetActive = (user: User, active: boolean) => {
    const result = onSetActive(user.id, active);
    setFeedback(
      result.ok
        ? {
            type: "success",
            message: active
              ? `${user.name}'s account has been reactivated.`
              : `${user.name}'s account has been deactivated.`
          }
        : { type: "error", message: result.error }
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

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`mb-4 px-4 py-3 rounded-lg text-sm font-medium border ${
            feedback.type === "error"
              ? "bg-red-50 text-red-700 border-red-200"
              : "bg-green-50 text-green-700 border-green-200"
          }`}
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

      <Table label="Roles list" labelledBy={headingId} minWidth="min-w-[760px]">
        <TableHead>
          <th scope="col" className="px-6 py-4">User</th>
          <th scope="col" className="px-6 py-4">Email</th>
          <th scope="col" className="px-6 py-4">Role</th>
          <th scope="col" className="px-6 py-4">Status</th>
          <th scope="col" className="px-6 py-4">Actions</th>
        </TableHead>
        <tbody className="divide-y divide-gray-200 text-sm">
          {users.length === 0 ? (
            <tr>
              <td colSpan={5}>
                <EmptyState title="No users." hint="Accounts appear here once they are created." />
              </td>
            </tr>
          ) : filteredUsers.length === 0 ? (
            <tr>
              <td colSpan={5}>
                <EmptyState
                  title="No users match your search."
                  action={
                    <Button size="sm" variant="ghostBrand" onClick={() => setSearch("")}>
                      Clear search
                    </Button>
                  }
                />
              </td>
            </tr>
          ) : (
            filteredUsers.map((user) => {
              const isSelf = user.id === currentUser.id;
              const options = ALL_ROLES.map((role) => ({
                role,
                allowed:
                  role === user.role || canAssignRole(currentUser.role, user.role, role),
              }));
              const locked = options.every((o) => o.role === user.role || !o.allowed);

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
                  <td className="px-6 py-4">
                    {mayManage && !isSelf && !locked && (
                      <div className="flex justify-center">
                        <Button
                          size="sm"
                          variant={user.active ? "ghostDanger" : "ghostSuccess"}
                          onClick={() =>
                            user.active
                              ? setPendingDeactivate(user)
                              : handleSetActive(user, true)
                          }
                          aria-label={`${user.active ? "Deactivate" : "Reactivate"} ${user.name}`}
                        >
                          {user.active ? "Deactivate" : "Reactivate"}
                        </Button>
                      </div>
                    )}
                    {!mayManage ? (
                      <p className="text-xs text-gray-500 mt-1">
                        You do not have permission to change account status
                      </p>
                    ) : isSelf ? (
                      <p className="text-xs text-gray-500 mt-1">
                        You cannot deactivate your own account
                      </p>
                    ) : locked ? (
                      <p className="text-xs text-gray-500 mt-1">
                        Only a Super Admin can change this role
                      </p>
                    ) : null}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </Table>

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
