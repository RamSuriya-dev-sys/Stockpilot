import { useState } from 'react';
import { Shield, UserCheck, UserX, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useToast } from '../components/Toast';
import { ConfirmDialog } from '../components/Modal';
import { adminUpdateUser, adminDeleteUser } from '../lib/db';
import { extractFriendlyError } from '../lib/firebase';
import { formatDateTime } from '../lib/format';
import type { UserProfile } from '../lib/types';

export function UsersPage() {
  const { profile, isAdmin } = useAuth();
  const { users } = useData();
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<UserProfile | null>(null);

  if (!isAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <Shield className="w-8 h-8 text-slate-400 mx-auto mb-2" />
        <p className="text-sm font-semibold text-[#142D4E]">Administrator Access Required</p>
        <p className="text-xs text-slate-500 mt-1">Only administrators can view and manage user accounts and roles.</p>
      </div>
    );
  }

  const updateUserField = async (target: UserProfile, patch: Partial<Pick<UserProfile, 'role' | 'canRecordTransactions' | 'isActive'>>) => {
    setBusyId(target.id);
    try {
      await adminUpdateUser(target.id, {
        displayName: target.displayName,
        role: patch.role ?? target.role,
        canRecordTransactions: patch.canRecordTransactions ?? target.canRecordTransactions,
        isActive: patch.isActive ?? target.isActive,
        department: target.department,
        phone: target.phone,
      });
      toast.success(`Updated permissions for ${target.displayName}.`);
    } catch (err) {
      toast.error(extractFriendlyError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusyId(deleting.id);
    try {
      await adminDeleteUser(deleting.id);
      toast.success(`Removed user record for ${deleting.displayName}.`);
      setDeleting(null);
    } catch (err) {
      toast.error(extractFriendlyError(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="text-sm font-bold text-[#142D4E]">Role-Based Access Control</h2>
        <p className="text-xs text-slate-600 mt-1">
          Admins have full access to products, suppliers, AI standardization, reports, and user management. Staff can view inventory, and record purchases/sales/stock adjustments only when permitted below.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500 font-medium">
                <th className="px-5 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Record Purchases &amp; Sales</th>
                <th className="px-4 py-3">Account Status</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const isSelf = u.id === profile?.uid;
                const busy = busyId === u.id;
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <p className="font-medium text-[#1E293B]">
                        {u.displayName} {isSelf && <span className="text-xs text-[#2563EB]">(You)</span>}
                      </p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        disabled={isSelf || busy}
                        value={u.role}
                        onChange={(e) =>
                          updateUserField(u, { role: e.target.value as 'admin' | 'staff' })
                        }
                        className="px-2.5 py-1.5 border border-slate-200 rounded-md text-xs bg-white disabled:opacity-60"
                      >
                        <option value="staff">Staff</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={u.role === 'admin' || busy}
                          checked={u.role === 'admin' || u.canRecordTransactions}
                          onChange={(e) =>
                            updateUserField(u, { canRecordTransactions: e.target.checked })
                          }
                          className="rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
                        />
                        <span>{u.role === 'admin' ? 'Always allowed' : u.canRecordTransactions ? 'Permitted' : 'View only'}</span>
                      </label>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {u.isActive ? (
                        <span className="inline-flex items-center gap-1 font-medium text-teal-700">
                          <UserCheck className="w-3.5 h-3.5" /> Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-red-700">
                          <UserX className="w-3.5 h-3.5" /> Inactive
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTime(u.createdAt)}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      {!isSelf && (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => updateUserField(u, { isActive: !u.isActive })}
                            className="text-xs font-medium text-[#2563EB] hover:underline disabled:opacity-50"
                          >
                            {u.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setDeleting(u)}
                            title="Delete user profile"
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        loading={Boolean(busyId)}
        title="Remove User Profile"
        description={`Remove "${deleting?.displayName}" (${deleting?.email}) from StockPilot? They will no longer be able to access workspace data.`}
        confirmLabel="Remove User"
      />
    </div>
  );
}
