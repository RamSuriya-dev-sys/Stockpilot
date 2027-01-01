import { useState, type FormEvent } from 'react';
import {
  Sparkles,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Search,
  Trash2,
  Info,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useToast } from '../components/Toast';
import { ConfirmDialog } from '../components/Modal';
import {
  saveStandardizationSuggestions,
  approveSuggestion,
  rejectSuggestion,
  deleteSuggestion,
} from '../lib/db';
import { extractFriendlyError } from '../lib/firebase';
import { formatDateTime } from '../lib/format';
import type { ConfidenceLevel, StandardizationSuggestion } from '../lib/types';

interface ApiSuggestion {
  originalProductId: string;
  originalName: string;
  matchedProductId: string;
  matchedProductName: string;
  suggestedStandardName: string;
  suggestedCategory: string;
  suggestedUnit: string;
  matchingReason: string;
  confidenceLevel: ConfidenceLevel;
  possibleDuplicate: boolean;
  reviewRecommendation: string;
}

export function StandardizationPage() {
  const { profile, isAdmin, getIdToken } = useAuth();
  const { products, suggestions } = useData();
  const toast = useToast();

  const [scanning, setScanning] = useState(false);
  const [scanSummary, setScanSummary] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const [candidateName, setCandidateName] = useState('');
  const [candidateUnit, setCandidateUnit] = useState('');
  const [candidateCategory, setCandidateCategory] = useState('');
  const [candidateResults, setCandidateResults] = useState<ApiSuggestion[]>([]);
  const [checkingCandidate, setCheckingCandidate] = useState(false);

  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [confirmApprove, setConfirmApprove] = useState<StandardizationSuggestion | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const filteredSuggestions = suggestions.filter((s) =>
    statusFilter === 'all' ? true : s.status === statusFilter
  );

  const callStandardizeApi = async (body: Record<string, unknown>) => {
    const token = await getIdToken();
    const res = await fetch('/api/ai/standardize', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as {
      error?: string;
      summary?: string;
      suggestions?: ApiSuggestion[];
    };
    if (!res.ok) {
      throw new Error(data.error || 'AI standardization service is unavailable.');
    }
    return data;
  };

  const handleCatalogScan = async () => {
    if (!profile || !isAdmin) return;
    if (products.length === 0) {
      toast.info('Add products before running standardization analysis.');
      return;
    }
    setScanning(true);
    setApiError(null);
    setScanSummary(null);
    try {
      const data = await callStandardizeApi({
        products: products.slice(0, 100).map((p) => ({
          id: p.id,
          productCode: p.productCode,
          name: p.name,
          category: p.category,
          unit: p.unit,
          description: p.description || '',
        })),
      });
      const returned = data.suggestions || [];
      setScanSummary(data.summary || `Found ${returned.length} suggestion(s).`);
      if (returned.length > 0) {
        const saved = await saveStandardizationSuggestions(profile, returned);
        toast.success(`Saved ${saved} AI suggestion(s) for admin review.`);
      } else {
        toast.success('All scanned product names look clean and distinct.');
      }
    } catch (err) {
      const msg = extractFriendlyError(err);
      setApiError(msg);
      toast.error(msg);
    } finally {
      setScanning(false);
    }
  };

  const handleCandidateCheck = async (e: FormEvent) => {
    e.preventDefault();
    if (!candidateName.trim()) return;
    if (products.length === 0) {
      toast.info('Add products to the catalog first so AI can compare against them.');
      return;
    }
    setCheckingCandidate(true);
    setApiError(null);
    setCandidateResults([]);
    try {
      const data = await callStandardizeApi({
        products: products.slice(0, 100).map((p) => ({
          id: p.id,
          productCode: p.productCode,
          name: p.name,
          category: p.category,
          unit: p.unit,
          description: p.description || '',
        })),
        candidateName: candidateName.trim(),
        candidateUnit: candidateUnit.trim(),
        candidateCategory: candidateCategory.trim(),
      });
      setCandidateResults(data.suggestions || []);
      if ((data.suggestions || []).length === 0) {
        toast.info('No close duplicate matches found for that material name.');
      }
    } catch (err) {
      const msg = extractFriendlyError(err);
      setApiError(msg);
      toast.error(msg);
    } finally {
      setCheckingCandidate(false);
    }
  };

  const handleApprove = async () => {
    if (!profile || !confirmApprove) return;
    setActionBusy(true);
    try {
      await approveSuggestion(profile, confirmApprove);
      toast.success(`Approved standardization: "${confirmApprove.suggestedStandardName}". No records were merged or deleted.`);
      setConfirmApprove(null);
    } catch (err) {
      toast.error(extractFriendlyError(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleReject = async (s: StandardizationSuggestion) => {
    if (!profile) return;
    setActionBusy(true);
    try {
      await rejectSuggestion(profile, s);
      toast.success('Suggestion rejected.');
    } catch (err) {
      toast.error(extractFriendlyError(err));
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Intro & Action Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 text-[#0D9488] text-xs font-semibold mb-1.5">
            <Sparkles className="w-4 h-4" />
            <span>Powered by Google Gemini</span>
          </div>
          <h2 className="font-display text-lg font-bold text-[#142D4E]">
            AI Material Standardization Assistant
          </h2>
          <p className="text-sm text-slate-600 mt-1 leading-relaxed">
            Detect similar or duplicate material entries (for example, &ldquo;Cement 50 KG&rdquo;, &ldquo;50kg Cement Bag&rdquo;, and &ldquo;Cement Bag 50 Kilograms&rdquo;). The AI only suggests standardized names—admins review and approve every change, and records are never automatically merged or deleted.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={handleCatalogScan}
            disabled={scanning || products.length === 0}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#142D4E] text-white text-sm font-semibold rounded-lg hover:bg-[#1E3F6B] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" />
            {scanning ? 'Analyzing catalog...' : 'Analyze Catalog'}
          </button>
        )}
      </div>

      {apiError && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <span>{apiError}</span>
        </div>
      )}

      {scanSummary && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-teal-50 border border-teal-200 text-sm text-teal-900">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#0D9488]" />
          <span>{scanSummary}</span>
        </div>
      )}

      {/* Pre-Entry Candidate Name Checker */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-sm font-bold text-[#142D4E] mb-1">Check a Material Name Before Adding</h3>
        <p className="text-xs text-slate-500 mb-4">
          Enter a proposed material name to check for possible duplicates and get a standardized format suggestion.
        </p>
        <form onSubmit={handleCandidateCheck} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            required
            value={candidateName}
            onChange={(e) => setCandidateName(e.target.value)}
            placeholder="e.g., Cement Bag 50 Kilograms"
            className="sm:col-span-2 px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
          />
          <input
            value={candidateUnit}
            onChange={(e) => setCandidateUnit(e.target.value)}
            placeholder="Unit (e.g., Bag)"
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#2563EB]"
          />
          <button
            type="submit"
            disabled={checkingCandidate || products.length === 0}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#0D9488] text-white text-sm font-semibold rounded-lg hover:bg-teal-700 disabled:opacity-60 whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            {checkingCandidate ? 'Checking...' : 'Check Match'}
          </button>
        </form>

        {candidateResults.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
            {candidateResults.map((r, i) => (
              <div key={i} className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-[#142D4E]">
                    Suggested Standard Name: <span className="text-[#0D9488]">{r.suggestedStandardName}</span>
                  </p>
                  <span className={`text-xs font-semibold capitalize ${
                    r.confidenceLevel === 'high' ? 'text-teal-700' : r.confidenceLevel === 'medium' ? 'text-amber-700' : 'text-red-700'
                  }`}>
                    {r.confidenceLevel} confidence
                    {r.possibleDuplicate ? ' · Possible duplicate' : ''}
                  </span>
                </div>
                {r.matchedProductName && (
                  <p className="text-xs text-slate-600 mt-1">
                    Similar existing material: <span className="font-semibold">{r.matchedProductName}</span>
                  </p>
                )}
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{r.matchingReason}</p>
                <p className="text-xs text-slate-500 mt-1">{r.reviewRecommendation}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Suggestions Review Queue */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#142D4E]">Standardization Review Queue</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {suggestions.filter((s) => s.status === 'pending').length} pending admin decision
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {(['pending', 'approved', 'rejected', 'all'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                  statusFilter === tab ? 'bg-white text-[#142D4E]' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {filteredSuggestions.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">No {statusFilter === 'all' ? '' : statusFilter} suggestions</p>
            <p className="text-xs text-slate-500 mt-1">
              {isAdmin
                ? 'Click "Analyze Catalog" above to scan product names for inconsistencies and possible duplicates.'
                : 'An administrator can run AI catalog scans to generate standardization suggestions.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredSuggestions.map((s) => (
              <div key={s.id} className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-2 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className={`font-semibold capitalize ${
                      s.confidenceLevel === 'high' ? 'text-teal-700' : s.confidenceLevel === 'medium' ? 'text-amber-700' : 'text-red-700'
                    }`}>
                      {s.confidenceLevel} confidence
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={s.possibleDuplicate ? 'text-amber-700 font-medium' : 'text-slate-600'}>
                      {s.possibleDuplicate ? 'Possible duplicate match' : 'Name cleanup'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize font-medium text-[#142D4E]">{s.status}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatDateTime(s.createdAt)}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-xs text-slate-500">Original Material Name</p>
                      <p className="font-semibold text-[#1E293B] mt-0.5">{s.originalName}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Suggested Standard Name</p>
                      <p className="font-semibold text-[#0D9488] mt-0.5">{s.suggestedStandardName}</p>
                    </div>
                  </div>

                  {s.matchedProductName && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
                      Potential match with existing record: <strong>{s.matchedProductName}</strong>
                    </p>
                  )}

                  <p className="text-xs text-slate-600 leading-relaxed">
                    <strong>Matching reason:</strong> {s.matchingReason}
                  </p>
                  {(s.suggestedCategory || s.suggestedUnit) && (
                    <p className="text-xs text-slate-500">
                      {s.suggestedCategory && <>Suggested category: <strong>{s.suggestedCategory}</strong></>}
                      {s.suggestedCategory && s.suggestedUnit && ' · '}
                      {s.suggestedUnit && <>Suggested unit: <strong>{s.suggestedUnit}</strong></>}
                    </p>
                  )}
                  {s.reviewRecommendation && (
                    <p className="text-xs text-slate-500 italic">{s.reviewRecommendation}</p>
                  )}
                </div>

                {isAdmin && (
                  <div className="flex items-center gap-2 shrink-0">
                    {s.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => setConfirmApprove(s)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0D9488] text-white text-xs font-semibold rounded-lg hover:bg-teal-700 disabled:opacity-60 whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => handleReject(s)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      title="Delete suggestion"
                      onClick={async () => {
                        try {
                          await deleteSuggestion(s.id);
                          toast.success('Suggestion removed.');
                        } catch (err) {
                          toast.error(extractFriendlyError(err));
                        }
                      }}
                      className="p-2 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(confirmApprove)}
        onClose={() => setConfirmApprove(null)}
        onConfirm={handleApprove}
        loading={actionBusy}
        destructive={false}
        title="Approve Standardization"
        description={`Rename "${confirmApprove?.originalName}" to "${confirmApprove?.suggestedStandardName}"? The original name will be preserved in the product record, and no products will be merged or deleted.`}
        confirmLabel="Approve & Rename"
      />
    </div>
  );
}
