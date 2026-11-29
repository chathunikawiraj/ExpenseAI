import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '../../components/layout/AppShell';
import { Modal } from '../../components/common/Modal';
import { EmptyState, Skeleton } from '../../components/common/EmptyState';
import { ResourceStatus } from '../../components/common/ResourceStatus';
import { useToast } from '../../components/common/Toast';
import {
  AlertTriangle,
  CheckCircle,
  FileText,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  Tag,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { adminApi } from '../../services/apiService';
import type { AdminCategory, AdminStats, AdminUser } from '../../types';

export const AdminDashboardPage: React.FC = () => {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<'users' | 'categories'>('users');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ACTIVE' | 'SUSPENDED' | ''>('');
  const [page, setPage] = useState(1);
  const [usersList, setUsersList] = useState<AdminUser[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [defaultCats, setDefaultCats] = useState<AdminCategory[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [editingCategory, setEditingCategory] = useState<AdminCategory | null>(null);
  const [isAddCatModalOpen, setIsAddCatModalOpen] = useState(false);
  const [deleteUserTarget, setDeleteUserTarget] = useState<AdminUser | null>(null);
  const [deleteCategoryTarget, setDeleteCategoryTarget] = useState<AdminCategory | null>(null);

  const loadAdminData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [nextStats, users, categories] = await Promise.all([
        adminApi.getStats(),
        adminApi.getUsers({
          search: searchTerm || undefined,
          status: statusFilter || undefined,
          page,
          limit: 20,
        }),
        adminApi.getDefaultCategories(true),
      ]);
      setStats(nextStats);
      setUsersList(users.data);
      setTotalPages(users.meta.totalPages);
      setDefaultCats(categories);
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : 'The server request failed.');
    } finally {
      setIsLoading(false);
    }
  }, [page, searchTerm, statusFilter]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  useEffect(() => {
    setPage(1);
  }, [searchTerm, statusFilter]);

  const toggleUserStatus = async (user: AdminUser) => {
    const nextStatus = user.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    setIsSaving(true);
    try {
      const response = await adminApi.updateUserStatus(user.id, nextStatus);
      setUsersList((items) => items.map((item) => item.id === user.id ? response.user : item));
      showToast(`User ${user.name} is now ${nextStatus}.`, 'success');
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Could not update this user.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const deleteUser = async () => {
    if (!deleteUserTarget) return;
    setIsSaving(true);
    try {
      await adminApi.deleteUser(deleteUserTarget.id);
      setUsersList((items) => items.filter((user) => user.id !== deleteUserTarget.id));
      setDeleteUserTarget(null);
      showToast('User account deleted successfully.', 'success');
      await loadAdminData();
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Could not delete this user.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const saveCategoryName = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newCatName.trim()) return;
    setIsSaving(true);
    try {
      if (editingCategory) {
        const updated = await adminApi.updateDefaultCategory(editingCategory.id, { name: newCatName.trim() });
        setDefaultCats((items) => items.map((item) => item.id === updated.id ? updated : item));
        showToast(`Default category "${updated.name}" updated.`, 'success');
      } else {
        const created = await adminApi.createDefaultCategory({ name: newCatName.trim() });
        setDefaultCats((items) => [...items, created].sort((a, b) => a.name.localeCompare(b.name)));
        showToast(`Default category "${created.name}" created.`, 'success');
      }
      setNewCatName('');
      setEditingCategory(null);
      setIsAddCatModalOpen(false);
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Could not save this category.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const setCategoryActive = async (category: AdminCategory, isActive: boolean) => {
    setIsSaving(true);
    try {
      const updated = await adminApi.updateDefaultCategory(category.id, { isActive });
      setDefaultCats((items) => items.map((item) => item.id === updated.id ? updated : item));
      showToast(`Default category ${isActive ? 'reactivated' : 'deactivated'}.`, 'success');
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Could not update this category.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const deleteCategory = async () => {
    if (!deleteCategoryTarget) return;
    setIsSaving(true);
    try {
      const response = await adminApi.deleteDefaultCategory(deleteCategoryTarget.id);
      setDefaultCats((items) => items.map((item) =>
        item.id === deleteCategoryTarget.id
          ? { ...item, deactivatedAt: response.category?.deactivatedAt ?? new Date().toISOString() }
          : item
      ));
      if (response.status === 'DELETED') {
        setDefaultCats((items) => items.filter((item) => item.id !== deleteCategoryTarget.id));
      }
      setDeleteCategoryTarget(null);
      showToast(response.status === 'DELETED'
        ? 'Default category deleted.'
        : 'Default category deactivated because it is referenced.', 'success');
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Could not delete this category.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AppShell isAdmin>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-navy tracking-tight flex items-center gap-2">
            <span>Admin Operator Portal</span>
            <ShieldAlert className="w-6 h-6 text-primary" />
          </h1>
          <p className="text-xs text-navy-muted mt-0.5">System health, user accounts and default categories.</p>
        </div>
        <div className="flex items-center gap-2 px-3.5 py-1.5 bg-purple-50 text-primary border border-purple-200 rounded-full text-xs font-bold">
          <Lock className="w-4 h-4" />
          <span>Zero Transaction Access</span>
        </div>
      </div>

      <ResourceStatus isLoading={isLoading} error={loadError} onRetry={() => void loadAdminData()} />

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6" aria-label="Loading administration statistics">
          {[0, 1, 2, 3].map((index) => <Skeleton key={index} className="h-28 rounded-4xl" />)}
        </div>
      ) : stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            { label: 'Total Users', value: stats.totalUsers, detail: `${stats.newRegistrations} new in period`, icon: Users, style: 'bg-white' },
            { label: 'Active Users', value: stats.activeUsers, detail: `Last ${stats.activityPeriodDays} days`, icon: UserCheck, style: 'bg-card-blue' },
            { label: 'Receipt Uploads', value: stats.totalReceiptUploads, detail: 'Platform total', icon: FileText, style: 'bg-card-lavender' },
            { label: 'OCR Success', value: `${stats.ocrSuccessRate.toFixed(1)}%`, detail: 'Completed jobs', icon: CheckCircle, style: 'bg-white' },
          ].map(({ label, value, detail, icon: Icon, style }) => (
            <div key={label} className={`${style} rounded-4xl p-6 shadow-comet flex items-center justify-between`}>
              <div>
                <span className="text-xs font-semibold text-navy-muted">{label}</span>
                <h3 className="text-2xl font-extrabold text-navy mt-1">{typeof value === 'number' ? value.toLocaleString() : value}</h3>
                <span className="text-[11px] text-navy-muted mt-1 block">{detail}</span>
              </div>
              <div className="w-12 h-12 rounded-3xl bg-white text-primary flex items-center justify-center shadow-sm">
                <Icon className="w-6 h-6" />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="bg-white rounded-3xl p-4 shadow-comet flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 bg-[#F8F9FE] p-1 rounded-full border border-gray-100">
          <button onClick={() => setActiveTab('users')} className={`px-5 py-1.5 rounded-full text-xs font-bold ${activeTab === 'users' ? 'bg-primary text-white' : 'text-navy-muted'}`}>
            User Accounts
          </button>
          <button onClick={() => setActiveTab('categories')} className={`px-5 py-1.5 rounded-full text-xs font-bold ${activeTab === 'categories' ? 'bg-primary text-white' : 'text-navy-muted'}`}>
            Default Categories
          </button>
        </div>
        {activeTab === 'users' ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px]">
              <input
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Search name or email..."
                className="w-full pl-9 pr-4 py-1.5 bg-[#F8F9FE] text-xs text-navy rounded-full border border-gray-200"
              />
              <Search className="w-3.5 h-3.5 text-navy-muted absolute left-3 top-1/2 -translate-y-1/2" />
            </div>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as '' | 'ACTIVE' | 'SUSPENDED')}
              className="px-3 py-1.5 bg-[#F8F9FE] text-xs text-navy rounded-full border border-gray-200"
              aria-label="Filter account status"
            >
              <option value="">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
          </div>
        ) : (
          <button
            onClick={() => { setEditingCategory(null); setNewCatName(''); setIsAddCatModalOpen(true); }}
            className="px-5 py-2 bg-primary text-white text-xs font-bold rounded-full shadow-comet-glow flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add category
          </button>
        )}
      </div>

      {activeTab === 'users' && (
        <div className="bg-white rounded-4xl p-6 sm:p-7 shadow-comet overflow-hidden">
          {usersList.length ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="border-b border-gray-100 text-[11px] font-bold text-navy-muted uppercase">
                    <tr>
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Joined</th>
                      <th className="py-3 px-4 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {usersList.map((user) => (
                      <tr key={user.id} className="hover:bg-navy-light/40">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-navy">{user.name}</div>
                          <div className="text-[10px] text-navy-muted">{user.email}</div>
                        </td>
                        <td className="py-3.5 px-4"><span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-navy">{user.role}</span></td>
                        <td className="py-3.5 px-4"><span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${user.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{user.status}</span></td>
                        <td className="py-3.5 px-4 text-navy-muted">{new Date(user.createdAt).toLocaleDateString()}</td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => void toggleUserStatus(user)}
                              className="px-3 py-1 rounded-full text-[11px] font-bold border border-gray-200"
                            >
                              {user.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
                            </button>
                            <button type="button" onClick={() => setDeleteUserTarget(user)} className="p-1.5 text-navy-muted hover:text-rose-600" title={`Delete ${user.name}`}>
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between mt-4 text-xs">
                <span className="text-navy-muted">Page {page} of {totalPages}</span>
                <div className="flex gap-2">
                  <button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="px-3 py-1 rounded-full border disabled:opacity-40">Previous</button>
                  <button disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} className="px-3 py-1 rounded-full border disabled:opacity-40">Next</button>
                </div>
              </div>
            </>
          ) : !isLoading ? (
            <EmptyState title="No users found" description="Try changing your search or status filter." />
          ) : null}
        </div>
      )}

      {activeTab === 'categories' && (
        <div className="bg-white rounded-4xl p-6 sm:p-7 shadow-comet">
          {defaultCats.length ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {defaultCats.map((category) => (
                <div key={category.id} className={`p-4 rounded-3xl border flex flex-col gap-3 ${category.deactivatedAt ? 'border-rose-100 bg-rose-50/40' : 'border-gray-100 bg-[#F8F9FE]'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Tag className="w-4 h-4 text-primary flex-shrink-0" />
                      <span className="text-xs font-bold text-navy truncate">{category.name}</span>
                    </div>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full ${category.deactivatedAt ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                      {category.deactivatedAt ? 'Inactive' : 'Active'}
                    </span>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => { setEditingCategory(category); setNewCatName(category.name); setIsAddCatModalOpen(true); }}
                      className="px-3 py-1 text-[11px] font-bold text-navy border border-gray-200 rounded-full"
                    >
                      Edit
                    </button>
                    {category.deactivatedAt ? (
                      <button type="button" onClick={() => void setCategoryActive(category, true)} className="px-3 py-1 text-[11px] font-bold text-emerald-700 rounded-full border border-emerald-200">Reactivate</button>
                    ) : (
                      <button type="button" onClick={() => setDeleteCategoryTarget(category)} className="p-1.5 text-navy-muted hover:text-rose-600" title={`Deactivate ${category.name}`}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : !isLoading ? (
            <EmptyState title="No default categories" description="Create the first platform-wide category." />
          ) : null}
        </div>
      )}

      <Modal
        isOpen={isAddCatModalOpen}
        onClose={() => { setIsAddCatModalOpen(false); setEditingCategory(null); }}
        title={editingCategory ? 'Edit Default Category' : 'Add Default Category'}
        subtitle="This category is system-wide and not a user's private custom category."
      >
        <form onSubmit={saveCategoryName} className="flex flex-col gap-4">
          <label className="text-xs font-bold text-navy">
            Category name
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={newCatName}
              onChange={(event) => setNewCatName(event.target.value)}
              className="mt-1 w-full px-4 py-2.5 bg-[#F8F9FE] text-xs font-medium text-navy rounded-2xl border border-gray-200"
            />
          </label>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setIsAddCatModalOpen(false)} className="px-5 py-2.5 bg-gray-100 text-navy text-xs font-bold rounded-full">Cancel</button>
            <button type="submit" disabled={isSaving} className="px-6 py-2.5 bg-primary text-white text-xs font-bold rounded-full disabled:opacity-60">{isSaving ? 'Saving...' : 'Save Category'}</button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(deleteUserTarget)}
        onClose={() => setDeleteUserTarget(null)}
        title="Delete user account?"
        subtitle={deleteUserTarget ? `${deleteUserTarget.name} and associated data will be deleted after confirmation.` : ''}
      >
        <div className="flex items-start gap-3 text-xs text-rose-700">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          <p>This action cannot be undone. Your own account and the last active administrator are protected.</p>
        </div>
        <div className="flex justify-end gap-3 mt-5">
          <button type="button" onClick={() => setDeleteUserTarget(null)} className="px-5 py-2.5 bg-gray-100 text-navy text-xs font-bold rounded-full">Cancel</button>
          <button type="button" disabled={isSaving} onClick={() => void deleteUser()} className="px-5 py-2.5 bg-rose-600 text-white text-xs font-bold rounded-full disabled:opacity-60">{isSaving ? 'Deleting...' : 'Delete account'}</button>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(deleteCategoryTarget)}
        onClose={() => setDeleteCategoryTarget(null)}
        title="Deactivate or delete category?"
        subtitle={deleteCategoryTarget ? `${deleteCategoryTarget.name} will be deactivated if it is referenced by transactions or budgets.` : ''}
      >
        <div className="flex justify-end gap-3 mt-2">
          <button type="button" onClick={() => setDeleteCategoryTarget(null)} className="px-5 py-2.5 bg-gray-100 text-navy text-xs font-bold rounded-full">Cancel</button>
          <button type="button" disabled={isSaving} onClick={() => void deleteCategory()} className="px-5 py-2.5 bg-rose-600 text-white text-xs font-bold rounded-full disabled:opacity-60">{isSaving ? 'Applying...' : 'Confirm'}</button>
        </div>
      </Modal>
    </AppShell>
  );
};
