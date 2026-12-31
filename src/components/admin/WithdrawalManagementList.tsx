"use client";

import React, { useState, useMemo } from "react";
import { 
  Banknote, 
  CheckCircle, 
  XCircle, 
  Copy, 
  Check, 
  Landmark, 
  AlertCircle, 
  Search, 
  User, 
  Mail, 
  Phone, 
  ExternalLink, 
  X, 
  Loader2,
  Clock,
  ArrowUpRight
} from "lucide-react";

export interface WithdrawalVendor {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  bank_name: string | null;
  account_number: string | null;
  account_name: string | null;
  business_name: string | null;
}

export interface Withdrawal {
  id: string;
  vendor_id: string;
  amount: number;
  requested_at: string;
  status: string;
  processed_at?: string;
  kind?: string;
  transfer_reference?: string | null;
  vendor?: WithdrawalVendor;
}

interface Props {
  withdrawals: Withdrawal[];
  onAction: (id: string, action: "approve" | "reject", transferReference?: string) => Promise<void>;
  loadingIds?: Set<string>;
}

export default function WithdrawalManagementList({ withdrawals, onAction, loadingIds = new Set() }: Props) {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [kindFilter, setKindFilter] = useState<"all" | "organizer_sale" | "affiliate">("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedWithdrawal, setSelectedWithdrawal] = useState<Withdrawal | null>(null);
  const [transferReference, setTransferReference] = useState("");
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Copy helper
  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId((current) => (current === id ? null : current));
    }, 2000);
  };

  // Filtered withdrawals
  const filteredWithdrawals = useMemo(() => {
    return withdrawals.filter((w) => {
      // Status filter
      if (statusFilter !== "all" && w.status !== statusFilter) return false;
      // Kind filter
      const itemKind = w.kind || "organizer_sale";
      if (kindFilter !== "all" && itemKind !== kindFilter) return false;

      // Search term
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const vendorName = w.vendor?.name?.toLowerCase() || "";
        const vendorEmail = w.vendor?.email?.toLowerCase() || "";
        const bankName = w.vendor?.bank_name?.toLowerCase() || "";
        const accountNumber = w.vendor?.account_number?.toLowerCase() || "";
        const accountName = w.vendor?.account_name?.toLowerCase() || "";
        const vendorId = w.vendor_id?.toLowerCase() || "";

        return (
          vendorName.includes(query) ||
          vendorEmail.includes(query) ||
          bankName.includes(query) ||
          accountNumber.includes(query) ||
          accountName.includes(query) ||
          vendorId.includes(query)
        );
      }

      return true;
    });
  }, [withdrawals, statusFilter, kindFilter, searchTerm]);

  // Aggregate metrics
  const metrics = useMemo(() => {
    const pending = withdrawals.filter((w) => w.status === "pending");
    const approved = withdrawals.filter((w) => w.status === "approved");
    const totalPendingAmount = pending.reduce((sum, w) => sum + Number(w.amount || 0), 0);
    const totalApprovedAmount = approved.reduce((sum, w) => sum + Number(w.amount || 0), 0);

    return {
      pendingCount: pending.length,
      pendingAmount: totalPendingAmount,
      approvedCount: approved.length,
      approvedAmount: totalApprovedAmount,
    };
  }, [withdrawals]);

  const handleExecuteAction = async (id: string, action: "approve" | "reject") => {
    setActionBusyId(id);
    try {
      await onAction(id, action, action === "approve" ? transferReference.trim() : undefined);
      setTransferReference("");
      if (selectedWithdrawal?.id === id) {
        setSelectedWithdrawal(null);
      }
    } catch {
      // The page has already shown what went wrong.
    } finally {
      setActionBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Telemetry Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-[20px] bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">
            <span>Pending Payouts</span>
            <Clock className="w-4 h-4 text-gold-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-zinc-900 dark:text-white">
            {metrics.pendingCount}
          </div>
          <div className="text-xs text-zinc-500 mt-1">
            ₦{metrics.pendingAmount.toLocaleString()} awaiting transfer
          </div>
        </div>

        <div className="rounded-[20px] bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">
            <span>Processed Volume</span>
            <CheckCircle className="w-4 h-4 text-bamboo-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-bamboo-600 dark:text-bamboo-400">
            ₦{metrics.approvedAmount.toLocaleString()}
          </div>
          <div className="text-xs text-zinc-500 mt-1">
            {metrics.approvedCount} successfully paid
          </div>
        </div>

        <div className="rounded-[20px] bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">
            <span>Bank Coverage</span>
            <Landmark className="w-4 h-4 text-[#FF3D1F]" />
          </div>
          <div className="text-2xl font-bold font-mono text-zinc-900 dark:text-white">
            {withdrawals.filter((w) => w.vendor?.account_number).length} / {withdrawals.length}
          </div>
          <div className="text-xs text-zinc-500 mt-1">
            Requests with active NUBAN
          </div>
        </div>

        <div className="rounded-[20px] bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">
            <span>Standard Fee</span>
            <Banknote className="w-4 h-4 text-zinc-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-zinc-900 dark:text-white">
            ₦50.00
          </div>
          <div className="text-xs text-zinc-500 mt-1">
            Per withdrawal transfer
          </div>
        </div>
      </div>

      {/* Search and Filters Controls Dock */}
      <div className="flex flex-col md:flex-row gap-3 justify-between items-stretch md:items-center bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 p-4 rounded-[20px] shadow-sm">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search vendor name, email, bank name, or account number..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-zinc-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-full pl-11 pr-4 py-2 text-sm focus:outline-none focus:border-black dark:focus:border-white transition-colors text-zinc-900 dark:text-white placeholder:text-zinc-400"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="bg-zinc-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-full px-4 py-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200 focus:outline-none transition-colors"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending Approval</option>
            <option value="approved">Approved & Paid</option>
            <option value="rejected">Rejected</option>
          </select>

          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as any)}
            className="bg-zinc-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-full px-4 py-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200 focus:outline-none transition-colors"
          >
            <option value="all">All Sources</option>
            <option value="organizer_sale">Organizer Ticket Sales</option>
            <option value="affiliate">Amplify Affiliate Commissions</option>
          </select>
        </div>
      </div>

      {/* Main Table Container */}
      <div className="rounded-[20px] overflow-hidden border border-black/[0.08] dark:border-white/10 bg-white dark:bg-[#16181A] shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-black/[0.08] dark:border-white/10 text-xs uppercase font-semibold text-zinc-500 bg-zinc-50/50 dark:bg-white/[0.02]">
                <th className="p-4">Beneficiary / Vendor</th>
                <th className="p-4">Destination Bank Account</th>
                <th className="p-4">Source</th>
                <th className="p-4">Amount to Wire</th>
                <th className="p-4">Requested At</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06] text-sm">
              {filteredWithdrawals.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-sm text-zinc-500">
                    No withdrawal requests match your search or filter criteria.
                  </td>
                </tr>
              ) : (
                filteredWithdrawals.map((w) => {
                  const isPending = w.status === "pending";
                  const isApproved = w.status === "approved";
                  const isRejected = w.status === "rejected";
                  const isBusy = actionBusyId === w.id || loadingIds.has(w.id);
                  const bank = w.vendor?.bank_name;
                  const accountNumber = w.vendor?.account_number;
                  const accountName = w.vendor?.account_name;
                  const hasBank = !!(accountNumber && bank);

                  return (
                    <tr key={w.id} className="hover:bg-zinc-50/70 dark:hover:bg-white/[0.02] transition-colors align-top">
                      {/* Beneficiary Info */}
                      <td className="p-4">
                        <div className="flex items-start gap-2.5">
                          <div className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-white/10 flex items-center justify-center shrink-0 text-zinc-700 dark:text-zinc-300 font-bold text-xs uppercase">
                            {w.vendor?.name ? w.vendor.name.charAt(0) : "V"}
                          </div>
                          <div>
                            <div className="font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                              {w.vendor?.name || "Unknown Vendor"}
                            </div>
                            <div className="text-xs text-zinc-500 mt-0.5 flex items-center gap-1">
                              <Mail className="w-3 h-3 text-zinc-400" />
                              {w.vendor?.email || "No email on record"}
                            </div>
                            {w.vendor?.phone && (
                              <div className="text-[11px] text-zinc-400 mt-0.5 flex items-center gap-1">
                                <Phone className="w-3 h-3 text-zinc-400" />
                                {w.vendor.phone}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Bank Account Details — Core Highlight */}
                      <td className="p-4">
                        {hasBank ? (
                          <div className="space-y-1.5">
                            {/* Bank Name */}
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                              <Landmark className="w-3.5 h-3.5 text-[#FF3D1F]" />
                              <span>{bank}</span>
                            </div>

                            {/* Account Number with 1-click Copy */}
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-sm text-zinc-900 dark:text-white tracking-wider bg-zinc-100 dark:bg-white/5 px-2.5 py-0.5 rounded-full border border-black/5 dark:border-white/10">
                                {accountNumber}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopy(accountNumber!, `row-${w.id}`)}
                                title="Copy account number"
                                className="p-1 rounded-full hover:bg-zinc-200 dark:hover:bg-white/10 text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
                              >
                                {copiedId === `row-${w.id}` ? (
                                  <Check className="w-3.5 h-3.5 text-bamboo-600 dark:text-bamboo-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                              {copiedId === `row-${w.id}` && (
                                <span className="text-[10px] font-semibold text-bamboo-600 dark:text-bamboo-400 animate-in fade-in">
                                  Copied!
                                </span>
                              )}
                            </div>

                            {/* Account Holder Name */}
                            {accountName && (
                              <div className="text-[11px] text-zinc-500 font-medium truncate max-w-[200px]" title={accountName}>
                                Beneficiary: <span className="text-zinc-700 dark:text-zinc-300 font-semibold">{accountName}</span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-gold-500/10 text-gold-600 dark:text-gold-400 border border-gold-500/20">
                            <AlertCircle className="w-3.5 h-3.5 text-gold-500" />
                            No bank account linked
                          </div>
                        )}
                      </td>

                      {/* Source */}
                      <td className="p-4">
                        {w.kind === "affiliate" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FF3D1F]/10 text-[#FF3D1F] border border-[#FF3D1F]/20 uppercase tracking-wider">
                            Amplify Affiliate
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-zinc-100 dark:bg-white/10 text-zinc-700 dark:text-zinc-300 border border-black/5 dark:border-white/5 uppercase tracking-wider">
                            Organizer Sale
                          </span>
                        )}
                      </td>

                      {/* Amount to Wire */}
                      <td className="p-4">
                        <div className="font-bold text-base text-zinc-900 dark:text-white font-mono">
                          ₦{Number(w.amount || 0).toLocaleString()}
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          ₦50 fee covered
                        </div>
                      </td>

                      {/* Requested At */}
                      <td className="p-4">
                        <div className="text-xs text-zinc-800 dark:text-zinc-200 font-medium">
                          {new Date(w.requested_at).toLocaleDateString("en-NG", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </div>
                        <div className="text-[11px] text-zinc-500 font-mono">
                          {new Date(w.requested_at).toLocaleTimeString("en-NG", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="p-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider border ${
                          isPending
                            ? "bg-gold-500/10 text-gold-600 dark:text-gold-400 border-gold-500/20"
                            : isApproved
                            ? "bg-bamboo-500/10 text-bamboo-600 dark:text-bamboo-400 border-bamboo-500/20"
                            : "bg-[#FF3D1F]/10 text-[#FF3D1F] border-[#FF3D1F]/20"
                        }`}>
                          {isPending && <span className="w-1.5 h-1.5 rounded-full bg-gold-500 animate-pulse" />}
                          {w.status}
                        </span>
                        {isApproved && w.processed_at && (
                          <div className="text-[10px] text-zinc-400 mt-1">
                            Paid {new Date(w.processed_at).toLocaleDateString("en-NG", { month: "short", day: "numeric" })}
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => { setTransferReference(""); setSelectedWithdrawal(w); }}
                            title="View Payout Voucher Sheet"
                            className="p-1.5 rounded-full border border-black/10 dark:border-white/10 hover:border-black/30 dark:hover:border-white/30 text-zinc-600 dark:text-zinc-300 transition-colors"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </button>

                          {isPending && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => { setTransferReference(""); setSelectedWithdrawal(w); }}
                                title="Check the account and mark as paid"
                                className="px-3 py-1 rounded-full bg-bamboo-600 hover:bg-bamboo-700 text-white font-semibold text-xs transition-colors flex items-center gap-1 shadow-sm disabled:opacity-50"
                              >
                                {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleExecuteAction(w.id, "reject")}
                                title="Reject Request"
                                className="px-3 py-1 rounded-full bg-[#FF3D1F]/10 hover:bg-[#FF3D1F]/20 text-[#FF3D1F] border border-[#FF3D1F]/20 font-semibold text-xs transition-colors flex items-center gap-1 disabled:opacity-50"
                              >
                                {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payout Details Voucher Modal */}
      {selectedWithdrawal && (
        <div 
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          data-lenis-prevent="true"
        >
          <div className="modal-panel rounded-[24px] bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 p-6 sm:p-8 max-w-lg w-full shadow-2xl relative space-y-6 animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-black/[0.06] dark:border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-bamboo-500/10 border border-bamboo-500/20 flex items-center justify-center text-bamboo-600 dark:text-bamboo-400">
                  <Landmark className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-lg font-heading text-zinc-900 dark:text-white">
                    Payout Voucher Details
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Verify account beneficiary before wiring funds.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedWithdrawal(null)}
                className="p-1 rounded-full text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Payout Amount Banner */}
            <div className="p-4 rounded-[16px] bg-zinc-50 dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/10 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 block">
                  Amount to Transfer
                </span>
                <span className="text-2xl font-bold font-mono text-zinc-900 dark:text-white">
                  ₦{Number(selectedWithdrawal.amount || 0).toLocaleString()}
                </span>
              </div>
              <div className="text-right">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider border ${
                  selectedWithdrawal.status === "pending"
                    ? "bg-gold-500/10 text-gold-600 dark:text-gold-400 border-gold-500/20"
                    : selectedWithdrawal.status === "approved"
                    ? "bg-bamboo-500/10 text-bamboo-600 dark:text-bamboo-400 border-bamboo-500/20"
                    : "bg-[#FF3D1F]/10 text-[#FF3D1F] border-[#FF3D1F]/20"
                }`}>
                  {selectedWithdrawal.status}
                </span>
                <div className="text-[11px] text-zinc-400 mt-1">
                  Type: {selectedWithdrawal.kind === "affiliate" ? "Affiliate Commission" : "Event Ticket Sales"}
                </div>
              </div>
            </div>

            {/* Bank Beneficiary Details Block */}
            <div className="space-y-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Destination Bank Account
              </h4>

              {selectedWithdrawal.vendor?.account_number ? (
                <div className="space-y-3 p-4 rounded-[16px] bg-white dark:bg-black/40 border border-black/[0.08] dark:border-white/10">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-500">Bank Name</span>
                    <span className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                      <Landmark className="w-3.5 h-3.5 text-[#FF3D1F]" />
                      {selectedWithdrawal.vendor.bank_name || "N/A"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between border-t border-black/[0.06] dark:border-white/10 pt-2.5">
                    <span className="text-xs text-zinc-500">Account Number (NUBAN)</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-base text-zinc-900 dark:text-white tracking-widest bg-zinc-100 dark:bg-white/10 px-3 py-0.5 rounded-full">
                        {selectedWithdrawal.vendor.account_number}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(selectedWithdrawal.vendor!.account_number!, "modal-copy")}
                        className="p-1 rounded-full hover:bg-zinc-200 dark:hover:bg-white/10 text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
                        title="Copy account number"
                      >
                        {copiedId === "modal-copy" ? (
                          <Check className="w-4 h-4 text-bamboo-600 dark:text-bamboo-400" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-black/[0.06] dark:border-white/10 pt-2.5">
                    <span className="text-xs text-zinc-500">Account Holder Name</span>
                    <span className="text-sm font-bold text-zinc-900 dark:text-white">
                      {selectedWithdrawal.vendor.account_name || selectedWithdrawal.vendor.name || "N/A"}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-[16px] bg-gold-500/10 border border-gold-500/20 text-gold-600 dark:text-gold-400 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>The user has not linked their settlement bank details yet in their vendor profile settings.</span>
                </div>
              )}
            </div>

            {/* Vendor Profile Info */}
            <div className="space-y-2 border-t border-black/[0.06] dark:border-white/10 pt-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-500 flex items-center gap-1.5"><User className="w-3.5 h-3.5" /> Full Name</span>
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">{selectedWithdrawal.vendor?.name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500 flex items-center gap-1.5"><Mail className="w-3.5 h-3.5" /> Email Address</span>
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">{selectedWithdrawal.vendor?.email || "—"}</span>
              </div>
              {selectedWithdrawal.vendor?.phone && (
                <div className="flex items-center justify-between">
                  <span className="text-zinc-500 flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" /> Phone</span>
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200">{selectedWithdrawal.vendor.phone}</span>
                </div>
              )}
            </div>

            {selectedWithdrawal.status === "pending" ? (
              <label className="block text-sm font-semibold text-zinc-900 dark:text-white">
                Bank transfer reference
                <input
                  value={transferReference}
                  maxLength={120}
                  onChange={(e) => setTransferReference(e.target.value)}
                  className="mt-1 min-h-12 w-full rounded-xl border border-black/15 bg-white px-4 font-mono text-sm outline-none focus-visible:border-[#FF3D1F] dark:border-white/15 dark:bg-black/40"
                />
                <span className="mt-1 block text-xs font-normal text-zinc-500">Send the money first, then paste the reference from your bank.</span>
              </label>
            ) : (
              selectedWithdrawal.transfer_reference && (
                <p className="text-sm text-zinc-700 dark:text-zinc-300">Transfer reference: <span className="font-mono font-semibold">{selectedWithdrawal.transfer_reference}</span></p>
              )
            )}

            {/* Actions in Modal */}
            <div className="flex items-center gap-3 pt-2">
              {selectedWithdrawal.status === "pending" ? (
                <>
                  <button
                    type="button"
                    disabled={actionBusyId === selectedWithdrawal.id || !transferReference.trim()}
                    onClick={() => handleExecuteAction(selectedWithdrawal.id, "approve")}
                    className="flex-1 py-3 rounded-full bg-bamboo-600 hover:bg-bamboo-700 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
                  >
                    {actionBusyId === selectedWithdrawal.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle className="w-4 h-4" />
                    )}
                    Mark Approved & Paid
                  </button>
                  <button
                    type="button"
                    disabled={actionBusyId === selectedWithdrawal.id}
                    onClick={() => handleExecuteAction(selectedWithdrawal.id, "reject")}
                    className="px-5 py-3 rounded-full bg-[#FF3D1F]/10 hover:bg-[#FF3D1F]/20 text-[#FF3D1F] border border-[#FF3D1F]/20 font-semibold text-sm transition-colors disabled:opacity-50"
                  >
                    Reject
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setSelectedWithdrawal(null)}
                  className="w-full py-3 rounded-full bg-black dark:bg-white text-white dark:text-black font-semibold text-sm hover:opacity-90 transition-opacity"
                >
                  Close Payout Sheet
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
