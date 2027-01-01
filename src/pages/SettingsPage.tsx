import { useEffect, useState, type FormEvent } from 'react';
import { Database, Trash2, Save, Lock } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useToast } from '../components/Toast';
import { ConfirmDialog } from '../components/Modal';
import {
  saveBusinessSettings,
  updateOwnProfile,
  loadSampleData,
  removeSampleData,
} from '../lib/db';
import { extractFriendlyError } from '../lib/firebase';
import { LIMITS } from '../lib/format';
import type { DateFormatOption } from '../lib/types';

const CURRENCIES = [
  { code: 'INR', symbol: '₹', label: 'INR (₹) — Indian Rupee' },
  { code: 'USD', symbol: '$', label: 'USD ($) — US Dollar' },
  { code: 'EUR', symbol: '€', label: 'EUR (€) — Euro' },
  { code: 'GBP', symbol: '£', label: 'GBP (£) — British Pound' },
];

export function SettingsPage() {
  const { user, profile, isAdmin, changePassword } = useAuth();
  const { settings, hasSampleData } = useData();
  const toast = useToast();

  const [bizForm, setBizForm] = useState({
    businessName: settings.businessName,
    tagline: settings.tagline || 'Smart Inventory. Better Decisions.',
    address: settings.address || '',
    phone: settings.phone || '',
    email: settings.email || '',
    currency: settings.currency || 'INR',
    currencySymbol: settings.currencySymbol || '₹',
    dateFormat: (settings.dateFormat || 'DD/MM/YYYY') as DateFormatOption,
  });

  const [profileForm, setProfileForm] = useState({
    displayName: profile?.displayName || '',
    department: profile?.department || '',
    phone: profile?.phone || '',
  });

  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' });
  const [savingBiz, setSavingBiz] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [sampleBusy, setSampleBusy] = useState(false);
  const [confirmRemoveSample, setConfirmRemoveSample] = useState(false);

  const isPasswordAccount = user?.providerData.some((p) => p.providerId === 'password') ?? false;

  useEffect(() => {
    setBizForm({
      businessName: settings.businessName,
      tagline: settings.tagline || 'Smart Inventory. Better Decisions.',
      address: settings.address || '',
      phone: settings.phone || '',
      email: settings.email || '',
      currency: settings.currency || 'INR',
      currencySymbol: settings.currencySymbol || '₹',
      dateFormat: (settings.dateFormat || 'DD/MM/YYYY') as DateFormatOption,
    });
  }, [settings]);

  useEffect(() => {
    if (profile) {
      setProfileForm({
        displayName: profile.displayName || '',
        department: profile.department || '',
        phone: profile.phone || '',
      });
    }
  }, [profile]);

  const handleSaveBusiness = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !isAdmin) return;
    setSavingBiz(true);
    try {
      await saveBusinessSettings(profile.uid, {
        ...bizForm,
        sampleDataLoaded: settings.sampleDataLoaded,
      });
      toast.success('Business settings saved.');
    } catch (err) {
      toast.error(extractFriendlyError(err));
    } finally {
      setSavingBiz(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !profileForm.displayName.trim()) return;
    setSavingProfile(true);
    try {
      await updateOwnProfile(profile.uid, profileForm);
      toast.success('Your profile has been updated.');
    } catch (err) {
      toast.error(extractFriendlyError(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (pwForm.next.length < 6) {
      toast.error('New password must be at least 6 characters.');
      return;
    }
    if (pwForm.next !== pwForm.confirm) {
      toast.error('New passwords do not match.');
      return;
    }
    setSavingPw(true);
    try {
      await changePassword(pwForm.current, pwForm.next);
      setPwForm({ current: '', next: '', confirm: '' });
      toast.success('Password updated successfully.');
    } catch (err) {
      toast.error(extractFriendlyError(err));
    } finally {
      setSavingPw(false);
    }
  };

  const handleLoadSample = async () => {
    if (!profile) return;
    setSampleBusy(true);
    try {
      await loadSampleData(profile, settings);
      toast.success('Sample demo data loaded successfully.');
    } catch (err) {
      toast.error(extractFriendlyError(err));
    } finally {
      setSampleBusy(false);
    }
  };

  const handleRemoveSample = async () => {
    if (!profile) return;
    setSampleBusy(true);
    try {
      const count = await removeSampleData(profile, settings);
      toast.success(`Removed ${count} sample record(s). Real business data was not affected.`);
      setConfirmRemoveSample(false);
    } catch (err) {
      toast.error(extractFriendlyError(err));
    } finally {
      setSampleBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Business Settings */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-bold text-[#142D4E]">Business Settings</h2>
        <p className="text-xs text-slate-500 mt-0.5 mb-5">
          {isAdmin ? 'Configure your organization profile, currency, and date format.' : 'Only administrators can edit business settings.'}
        </p>
        <form onSubmit={handleSaveBusiness} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Business Name *</label>
              <input
                disabled={!isAdmin}
                required
                maxLength={LIMITS.NAME_MAX}
                value={bizForm.businessName}
                onChange={(e) => setBizForm({ ...bizForm, businessName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contact Email</label>
              <input
                disabled={!isAdmin}
                type="email"
                maxLength={LIMITS.EMAIL_MAX}
                value={bizForm.email}
                onChange={(e) => setBizForm({ ...bizForm, email: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contact Phone</label>
              <input
                disabled={!isAdmin}
                maxLength={LIMITS.PHONE_MAX}
                value={bizForm.phone}
                onChange={(e) => setBizForm({ ...bizForm, phone: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Business Address</label>
              <input
                disabled={!isAdmin}
                maxLength={LIMITS.ADDRESS_MAX}
                value={bizForm.address}
                onChange={(e) => setBizForm({ ...bizForm, address: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Currency</label>
              <select
                disabled={!isAdmin}
                value={bizForm.currency}
                onChange={(e) => {
                  const found = CURRENCIES.find((c) => c.code === e.target.value) || CURRENCIES[0];
                  setBizForm({ ...bizForm, currency: found.code, currencySymbol: found.symbol });
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white disabled:bg-slate-50"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date Format</label>
              <select
                disabled={!isAdmin}
                value={bizForm.dateFormat}
                onChange={(e) => setBizForm({ ...bizForm, dateFormat: e.target.value as DateFormatOption })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white disabled:bg-slate-50"
              >
                <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              </select>
            </div>
          </div>
          {isAdmin && (
            <button
              type="submit"
              disabled={savingBiz}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#142D4E] text-white text-xs font-semibold rounded-lg hover:bg-[#1E3F6B] disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {savingBiz ? 'Saving...' : 'Save Business Settings'}
            </button>
          )}
        </form>
      </section>

      {/* User Profile */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-bold text-[#142D4E]">User Profile</h2>
        <p className="text-xs text-slate-500 mt-0.5 mb-5">
          Signed in as <strong>{profile?.email}</strong> · Role: <span className="capitalize font-medium">{profile?.role}</span>
        </p>
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Display Name *</label>
              <input
                required
                maxLength={LIMITS.SHORT_NAME_MAX}
                value={profileForm.displayName}
                onChange={(e) => setProfileForm({ ...profileForm, displayName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
              <input
                maxLength={100}
                value={profileForm.department}
                onChange={(e) => setProfileForm({ ...profileForm, department: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                maxLength={LIMITS.PHONE_MAX}
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#142D4E] text-white text-xs font-semibold rounded-lg hover:bg-[#1E3F6B] disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {savingProfile ? 'Updating...' : 'Update Profile'}
          </button>
        </form>
      </section>

      {/* Change Password */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-bold text-[#142D4E] flex items-center gap-2">
          <Lock className="w-4 h-4 text-slate-500" />
          Change Password
        </h2>
        {!isPasswordAccount ? (
          <p className="text-xs text-slate-500 mt-2">
            You signed in with Google. Manage your password directly from your Google Account settings.
          </p>
        ) : (
          <form onSubmit={handleChangePassword} className="mt-4 space-y-4 max-w-md">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Current Password</label>
              <input
                type="password"
                required
                value={pwForm.current}
                onChange={(e) => setPwForm({ ...pwForm, current: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">New Password</label>
              <input
                type="password"
                required
                value={pwForm.next}
                onChange={(e) => setPwForm({ ...pwForm, next: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Confirm New Password</label>
              <input
                type="password"
                required
                value={pwForm.confirm}
                onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={savingPw}
              className="px-4 py-2 bg-[#142D4E] text-white text-xs font-semibold rounded-lg hover:bg-[#1E3F6B] disabled:opacity-60"
            >
              {savingPw ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        )}
      </section>

      {/* Sample Demo Data Manager (Admin Only) */}
      {isAdmin && (
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[#142D4E] flex items-center gap-2">
                <Database className="w-4 h-4 text-[#0D9488]" />
                Demo Sample Data
              </h2>
              <p className="text-xs text-slate-600 mt-1 max-w-xl">
                Load clearly tagged sample categories, suppliers, products (including duplicate cement variants for AI Standardization testing), and sample transactions. Removing sample data never deletes real business records.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!hasSampleData ? (
                <button
                  type="button"
                  disabled={sampleBusy}
                  onClick={handleLoadSample}
                  className="px-4 py-2 bg-[#0D9488] text-white text-xs font-semibold rounded-lg hover:bg-teal-700 disabled:opacity-60 whitespace-nowrap"
                >
                  {sampleBusy ? 'Loading...' : 'Load Sample Data'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={sampleBusy}
                  onClick={() => setConfirmRemoveSample(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 disabled:opacity-60 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove Sample Data
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Application Information */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-bold text-[#142D4E]">Application Information</h2>
        <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <dt className="text-slate-500">Application Name</dt>
            <dd className="font-semibold text-[#1E293B] mt-0.5">STOCKPILOT</dd>
          </div>
          <div>
            <dt className="text-slate-500">Tagline</dt>
            <dd className="font-semibold text-[#1E293B] mt-0.5">Smart Inventory. Better Decisions.</dd>
          </div>
          <div>
            <dt className="text-slate-500">Database</dt>
            <dd className="font-medium text-[#1E293B] mt-0.5">Firebase Cloud Firestore</dd>
          </div>
          <div>
            <dt className="text-slate-500">AI Matching Engine</dt>
            <dd className="font-medium text-[#1E293B] mt-0.5">Google Gemini (Server-side API)</dd>
          </div>
        </dl>
      </section>

      <ConfirmDialog
        open={confirmRemoveSample}
        onClose={() => setConfirmRemoveSample(false)}
        onConfirm={handleRemoveSample}
        loading={sampleBusy}
        title="Remove Sample Data"
        description="This will remove all records flagged as sample demo data (categories, suppliers, products, sample purchases/sales, and sample notifications). Your real business records will remain untouched."
        confirmLabel="Remove Sample Data"
      />
    </div>
  );
}
