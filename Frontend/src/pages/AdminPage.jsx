import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  FileText,
  MailCheck,
  RefreshCw,
  Search,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import {
  deleteAdminUser,
  fetchAdminApplications,
  fetchAdminStats,
  fetchAdminUsers,
  updateAdminUser
} from '../services/api';

const formatShortDate = (isoStr) => {
  if (!isoStr) return '—';
  try {
    return new Date(isoStr).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  } catch {
    return isoStr;
  }
};

export const AdminPage = () => {
  const { user: currentUser } = useAuth();

  const [stats, setStats] = useState({
    totalUsers: 0,
    verifiedUsers: 0,
    activeUsers: 0,
    adminCount: 0,
    totalCvProfiles: 0,
    totalApplications: 0
  });
  const [users, setUsers] = useState([]);
  const [applications, setApplications] = useState([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [busyUserId, setBusyUserId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const fetchAdminPayload = useCallback(async () => {
    const [statsRes, usersRes, appsRes] = await Promise.all([
      fetchAdminStats(),
      fetchAdminUsers(),
      fetchAdminApplications()
    ]);

    if (statsRes) {
      setStats(statsRes);
    }
    setUsers(Array.isArray(usersRes) ? usersRes : usersRes?.users || []);
    setApplications(Array.isArray(appsRes) ? appsRes : appsRes?.applications || []);
  }, []);

  const loadAdminData = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      try {
        await fetchAdminPayload();
      } catch (err) {
        const detail = err?.response?.data?.detail || err.message || 'Unable to load admin telemetry.';
        toast.error(typeof detail === 'string' ? detail : 'Failed to load admin console.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [fetchAdminPayload]
  );

  useEffect(() => {
    let active = true;
    fetchAdminPayload()
      .catch((err) => {
        if (!active) return;
        const detail = err?.response?.data?.detail || err.message || 'Unable to load admin telemetry.';
        toast.error(typeof detail === 'string' ? detail : 'Failed to load admin console.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAdminPayload]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (q) {
        const matchesName = (u.fullName || '').toLowerCase().includes(q);
        const matchesEmail = (u.email || '').toLowerCase().includes(q);
        if (!matchesName && !matchesEmail) return false;
      }
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter === 'active' && !u.isActive) return false;
      if (statusFilter === 'suspended' && u.isActive) return false;
      if (statusFilter === 'verified' && !u.isVerified) return false;
      if (statusFilter === 'unverified' && u.isVerified) return false;
      return true;
    });
  }, [users, searchQuery, roleFilter, statusFilter]);

  const handleRoleChange = async (targetUser, nextRole) => {
    if (!nextRole || nextRole === targetUser.role) return;
    setBusyUserId(targetUser.id);
    try {
      const res = await updateAdminUser(targetUser.id, { role: nextRole });
      if (res?.user) {
        setUsers((prev) => prev.map((u) => (u.id === targetUser.id ? res.user : u)));
      }
      const refreshedStats = await fetchAdminStats();
      if (refreshedStats) setStats(refreshedStats);
      toast.success(`Updated ${targetUser.fullName}'s role to ${nextRole.toUpperCase()}.`);
    } catch (err) {
      const detail = err?.response?.data?.detail || err.message || 'Failed to update role.';
      toast.error(typeof detail === 'string' ? detail : 'Role update failed.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleToggleActive = async (targetUser) => {
    const nextActive = !targetUser.isActive;
    setBusyUserId(targetUser.id);
    try {
      const res = await updateAdminUser(targetUser.id, { isActive: nextActive });
      if (res?.user) {
        setUsers((prev) => prev.map((u) => (u.id === targetUser.id ? res.user : u)));
      }
      const refreshedStats = await fetchAdminStats();
      if (refreshedStats) setStats(refreshedStats);
      toast.success(
        nextActive
          ? `Reactivated ${targetUser.fullName}.`
          : `Suspended ${targetUser.fullName} and revoked active trusted sessions.`
      );
    } catch (err) {
      const detail = err?.response?.data?.detail || err.message || 'Failed to update status.';
      toast.error(typeof detail === 'string' ? detail : 'Status update failed.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDeleteUser = async (targetUser) => {
    setBusyUserId(targetUser.id);
    try {
      await deleteAdminUser(targetUser.id);
      setUsers((prev) => prev.filter((u) => u.id !== targetUser.id));
      setApplications((prev) => prev.filter((a) => a.userId !== targetUser.id));
      setConfirmDeleteId(null);
      const refreshedStats = await fetchAdminStats();
      if (refreshedStats) setStats(refreshedStats);
      toast.success(`Deleted ${targetUser.email} and associated platform records.`);
    } catch (err) {
      const detail = err?.response?.data?.detail || err.message || 'Failed to delete user.';
      toast.error(typeof detail === 'string' ? detail : 'Delete failed.');
    } finally {
      setBusyUserId(null);
    }
  };

  const verifiedRate =
    stats.totalUsers > 0 ? Math.round((stats.verifiedUsers / stats.totalUsers) * 100) : 0;

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Editorial Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-base-300">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="badge badge-sm font-bold tracking-wider uppercase bg-primary text-primary-content px-2.5 py-2">
              RBAC Command Console
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent bg-accent/10 px-2.5 py-0.5 rounded-full border border-accent/20">
              <ShieldCheck className="w-3.5 h-3.5" />
              Admin Authority Active
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-primary">
            NextJob Platform Administration
          </h1>
          <p className="text-sm text-base-content/65">
            Monitor registered talent, govern role-based permissions, and audit platform-wide Smart Apply activity.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadAdminData({ silent: true })}
          disabled={isLoading || isRefreshing}
          className="btn btn-sm btn-primary rounded-xl gap-2 self-start md:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>{isRefreshing ? 'Refreshing...' : 'Refresh Telemetry'}</span>
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card bg-base-100 border border-base-300 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-base-content/55">
              Total Registered Users
            </span>
            <div className="w-9 h-9 rounded-xl bg-primary/8 text-primary flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-primary">
              {isLoading ? '—' : stats.totalUsers}
            </span>
            <span className="text-xs font-medium text-base-content/55">
              {stats.adminCount} admin &bull; {stats.activeUsers} active
            </span>
          </div>
        </div>

        <div className="card bg-base-100 border border-base-300 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-base-content/55">
              Verified Users
            </span>
            <div className="w-9 h-9 rounded-xl bg-accent/10 text-accent flex items-center justify-center">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-primary">
              {isLoading ? '—' : stats.verifiedUsers}
            </span>
            <span className="text-xs font-semibold text-accent">
              {verifiedRate}% verified
            </span>
          </div>
        </div>

        <div className="card bg-base-100 border border-base-300 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-base-content/55">
              Uploaded CVs
            </span>
            <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-primary">
              {isLoading ? '—' : stats.totalCvProfiles}
            </span>
            <span className="text-xs font-medium text-base-content/55">
              synced profiles
            </span>
          </div>
        </div>

        <div className="card bg-base-100 border border-base-300 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-base-content/55">
              Total Job Applications
            </span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <Send className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-primary">
              {isLoading ? '—' : stats.totalApplications}
            </span>
            <span className="text-xs font-medium text-base-content/55">
              platform dispatches
            </span>
          </div>
        </div>
      </div>

      {/* User Management Table */}
      <div className="card bg-base-100 border border-base-300 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-base-300 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-primary flex items-center gap-2">
              <Shield className="w-4 h-4 text-accent" />
              User Directory &amp; Role Governance
            </h2>
            <p className="text-xs text-base-content/60 mt-0.5">
              Showing {filteredUsers.length} of {users.length} accounts persisted in Neon PostgreSQL.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-base-content/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name or email..."
                className="input input-sm input-bordered rounded-xl pl-8 w-56 text-xs bg-base-100"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter by role"
              className="select select-sm select-bordered rounded-xl text-xs bg-base-100"
            >
              <option value="all">All Roles</option>
              <option value="admin">Admins Only</option>
              <option value="user">Users Only</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="select select-sm select-bordered rounded-xl text-xs bg-base-100"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="verified">Verified</option>
              <option value="unverified">Unverified</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="table table-sm w-full">
            <thead>
              <tr className="bg-base-200/60 text-[11px] uppercase tracking-wider text-base-content/60">
                <th>User</th>
                <th>Role</th>
                <th>Verification</th>
                <th>Status</th>
                <th>Dispatch</th>
                <th className="text-center">CVs</th>
                <th className="text-center">Apps</th>
                <th>Joined</th>
                <th className="text-right">Controls</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-xs text-base-content/55">
                    <span className="loading loading-spinner loading-sm mr-2 align-middle" />
                    Loading registered users...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-xs text-base-content/55">
                    No users match the current search or filter criteria.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isSelf = currentUser?.id === u.id;
                  const isBusy = busyUserId === u.id;
                  return (
                    <tr key={u.id} className="hover:bg-base-200/35 border-b border-base-200">
                      <td>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-primary text-xs truncate max-w-[180px]">
                              {u.fullName}
                            </span>
                            {isSelf && (
                              <span className="badge badge-xs bg-primary text-primary-content font-bold border-none">
                                YOU
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-base-content/60 truncate max-w-[220px]">
                            {u.email}
                          </p>
                        </div>
                      </td>

                      <td>
                        <select
                          value={u.role}
                          disabled={isSelf || isBusy}
                          onChange={(e) => handleRoleChange(u, e.target.value)}
                          aria-label={`Role for ${u.email}`}
                          className={`select select-xs select-bordered rounded-lg text-[11px] font-semibold ${
                            u.role === 'admin'
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                              : 'bg-base-100 text-base-content'
                          }`}
                        >
                          <option value="user">user</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>

                      <td>
                        {u.isVerified ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-warning">
                            Pending
                          </span>
                        )}
                      </td>

                      <td>
                        {u.isActive ? (
                          <span className="badge badge-xs bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold py-2">
                            Active
                          </span>
                        ) : (
                          <span className="badge badge-xs bg-error/10 text-error border border-error/25 font-semibold py-2">
                            Suspended
                          </span>
                        )}
                      </td>

                      <td>
                        {u.googleGmailEnabled ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <MailCheck className="w-3.5 h-3.5 text-emerald-600" />
                            Gmail API
                          </span>
                        ) : (
                          <span className="text-[11px] text-base-content/50">NextJob Relay</span>
                        )}
                      </td>

                      <td className="text-center font-mono text-xs font-semibold text-primary">
                        {u.cvCount ?? 0}
                      </td>

                      <td className="text-center font-mono text-xs font-semibold text-primary">
                        {u.applicationCount ?? 0}
                      </td>

                      <td className="text-[11px] text-base-content/60 whitespace-nowrap">
                        {formatShortDate(u.createdAt)}
                      </td>

                      <td className="text-right whitespace-nowrap">
                        {isSelf ? (
                          <span className="text-[11px] text-base-content/45 italic">Protected</span>
                        ) : confirmDeleteId === u.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteUser(u)}
                              className="btn btn-xs btn-error rounded-lg text-white"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(null)}
                              className="btn btn-xs btn-ghost rounded-lg"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleActive(u)}
                              title={u.isActive ? 'Suspend user' : 'Activate user'}
                              className={`btn btn-xs btn-outline rounded-lg gap-1 ${
                                u.isActive
                                  ? 'border-amber-300 text-amber-800 hover:bg-amber-50'
                                  : 'border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                              }`}
                            >
                              {u.isActive ? (
                                <>
                                  <UserX className="w-3 h-3" />
                                  <span>Suspend</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="w-3 h-3" />
                                  <span>Activate</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(u.id)}
                              aria-label={`Delete ${u.email}`}
                              className="btn btn-xs btn-ghost text-error hover:bg-error/10 rounded-lg"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Platform Applications Log */}
      <div className="card bg-base-100 border border-base-300 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-base-300 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-primary flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-accent" />
              Platform Applications Log
            </h2>
            <p className="text-xs text-base-content/60 mt-0.5">
              Latest 50 Smart Apply and portal submissions across all NextJob users.
            </p>
          </div>
          <span className="badge badge-sm bg-base-200 border border-base-300 text-base-content/70 font-semibold">
            {applications.length} recent
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="table table-sm w-full">
            <thead>
              <tr className="bg-base-200/60 text-[11px] uppercase tracking-wider text-base-content/60">
                <th>Applicant</th>
                <th>Target Role &amp; Company</th>
                <th>Channel</th>
                <th>Status</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="text-center py-10 text-xs text-base-content/55">
                    <span className="loading loading-spinner loading-sm mr-2 align-middle" />
                    Loading platform applications...
                  </td>
                </tr>
              ) : applications.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-10 text-xs text-base-content/55">
                    <ShieldAlert className="w-4 h-4 inline mr-1.5 text-base-content/40" />
                    No job applications recorded across the platform yet.
                  </td>
                </tr>
              ) : (
                applications.map((appItem) => (
                  <tr key={appItem.id} className="hover:bg-base-200/35 border-b border-base-200">
                    <td>
                      <div className="min-w-0">
                        <p className="font-semibold text-primary text-xs truncate max-w-[180px]">
                          {appItem.applicantName || 'Candidate'}
                        </p>
                        <p className="text-[11px] text-base-content/60 truncate max-w-[220px]">
                          {appItem.applicantEmail}
                        </p>
                      </div>
                    </td>
                    <td>
                      <div className="min-w-0">
                        <p className="font-semibold text-primary text-xs truncate max-w-[260px]">
                          {appItem.jobTitle || appItem.title}
                        </p>
                        <p className="text-[11px] text-base-content/60 truncate max-w-[240px]">
                          {appItem.company}
                          {appItem.location ? ` • ${appItem.location}` : ''}
                        </p>
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-xs bg-base-200 border border-base-300 text-base-content/75 font-medium py-2 capitalize">
                        {appItem.applicationMode || appItem.method || 'portal'}
                      </span>
                    </td>
                    <td>
                      <span className="badge badge-xs bg-accent/10 text-accent border border-accent/25 font-semibold py-2">
                        {appItem.status || 'Applied'}
                      </span>
                    </td>
                    <td className="text-[11px] text-base-content/60 whitespace-nowrap">
                      {formatShortDate(appItem.createdAt || appItem.appliedAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AdminPage;
