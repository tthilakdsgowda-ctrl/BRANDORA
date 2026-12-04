"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  EyeOff,
  Loader2,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";

interface CommunityKpis {
  totalCommunityMembers: number;
  activeCreators: number;
  publishedPosts: number;
  reportedContent: number;
  popularCollections: number;
  totalEngagements: number;
  moderationActions: number;
}

interface CommunityReportRow {
  id: string;
  target_type: string;
  target_id: string;
  reason: string;
  details: string | null;
  status: string;
  created_at: string;
  reporter?: {
    full_name?: string | null;
    email?: string | null;
  } | null;
}

interface CreatorApplicationRow {
  id: string;
  user_id: string;
  portfolio_url: string | null;
  social_handles: string | null;
  niche: string | null;
  pitch: string;
  status: string;
  reviewer_notes: string | null;
  created_at: string;
  profile?: {
    full_name?: string | null;
    email?: string | null;
  } | null;
}

interface ModerationHistoryRow {
  id: string;
  action_type: string;
  target_type: string;
  target_id: string;
  reason: string | null;
  created_at: string;
}

interface AdminCommunityPanelProps {
  onNotice: (notice: { type: "success" | "error"; text: string }) => void;
}

export function AdminCommunityPanel({ onNotice }: AdminCommunityPanelProps) {
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [kpis, setKpis] = useState<CommunityKpis | null>(null);
  const [reports, setReports] = useState<CommunityReportRow[]>([]);
  const [creatorApplications, setCreatorApplications] = useState<CreatorApplicationRow[]>([]);
  const [moderationHistory, setModerationHistory] = useState<ModerationHistoryRow[]>([]);

  const [manualPostId, setManualPostId] = useState("");
  const [manualCommentId, setManualCommentId] = useState("");
  const [manualUserId, setManualUserId] = useState("");
  const [moderationReason, setModerationReason] = useState("");

  const loadCommunityData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/community");
      const json = await res.json();
      if (!res.ok) {
        onNotice({ type: "error", text: json.error ?? "Failed to load community moderation data." });
        return;
      }
      setKpis(json.kpis ?? null);
      setReports(json.reports ?? []);
      setCreatorApplications(json.creatorApplications ?? []);
      setModerationHistory(json.moderationHistory ?? []);
    } catch {
      onNotice({ type: "error", text: "Network error loading community moderation panel." });
    } finally {
      setLoading(false);
    }
  }, [onNotice]);

  useEffect(() => {
    void loadCommunityData();
  }, [loadCommunityData]);

  const sendModerationPatch = async (payload: Record<string, unknown>, key: string, successText: string) => {
    setBusyId(key);
    try {
      const res = await fetch("/api/admin/community", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotice({ type: "error", text: json.error ?? "Moderation action failed." });
        return;
      }
      onNotice({ type: "success", text: successText });
      setModerationReason("");
      await loadCommunityData();
    } catch {
      onNotice({ type: "error", text: "Network error performing moderation action." });
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !kpis) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-[#E5E7EB] bg-white p-12 text-sm text-[#6B7280]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#4F46E5]" />
        Loading BRANDORA Community moderation console...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-[#111827]">Community Moderation &amp; Creator Approvals</h2>
          <p className="text-sm text-[#6B7280]">
            Review reported content, process creator applications, manage post appeals, and enforce community guidelines.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadCommunityData()}
          className="inline-flex items-center gap-2 rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-xs font-semibold text-[#374151] hover:bg-[#F9FAFB]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {kpis && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280]">
              <span>Community Members</span>
              <Users className="h-4 w-4 text-[#4F46E5]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#111827]">{kpis.totalCommunityMembers}</p>
            <p className="mt-0.5 text-xs text-[#6B7280]">{kpis.activeCreators} active creators</p>
          </div>

          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280]">
              <span>Published Posts</span>
              <MessageSquare className="h-4 w-4 text-[#059669]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#111827]">{kpis.publishedPosts}</p>
            <p className="mt-0.5 text-xs text-[#6B7280]">{kpis.totalEngagements} total engagements</p>
          </div>

          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280]">
              <span>Open Reports</span>
              <AlertTriangle className="h-4 w-4 text-[#D97706]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#111827]">{kpis.reportedContent}</p>
            <p className="mt-0.5 text-xs text-[#6B7280]">{kpis.moderationActions} recorded actions</p>
          </div>

          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280]">
              <span>Public Collections</span>
              <Sparkles className="h-4 w-4 text-[#7C3AED]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#111827]">{kpis.popularCollections}</p>
            <p className="mt-0.5 text-xs text-[#6B7280]">Curated discovery boards</p>
          </div>
        </div>
      )}

      {/* Creator Applications */}
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-[#111827]">Creator Program Applications</h3>
          <span className="rounded-full bg-[#EEF2FF] px-2.5 py-1 text-xs font-semibold text-[#4338CA]">
            {creatorApplications.length} total
          </span>
        </div>

        {creatorApplications.length === 0 ? (
          <p className="text-sm text-[#6B7280]">No creator applications submitted yet.</p>
        ) : (
          <div className="space-y-3">
            {creatorApplications.map((app) => (
              <div
                key={app.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-[#E5E7EB] p-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#111827]">
                      {app.profile?.full_name || app.profile?.email || app.user_id}
                    </span>
                    <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5 text-xs font-medium text-[#374151]">
                      {app.status}
                    </span>
                    {app.niche && (
                      <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-xs font-medium text-[#047857]">
                        {app.niche}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#4B5563]">{app.pitch}</p>
                  <div className="flex flex-wrap gap-3 text-xs text-[#6B7280]">
                    {app.social_handles && <span>Handles: {app.social_handles}</span>}
                    {app.portfolio_url && <span>Portfolio: {app.portfolio_url}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === app.id}
                    onClick={() =>
                      void sendModerationPatch(
                        { target: "creator_application", id: app.id, status: "approved" },
                        app.id,
                        "Creator application approved and verified badge assigned."
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-50"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === app.id}
                    onClick={() =>
                      void sendModerationPatch(
                        { target: "creator_application", id: app.id, status: "under_review" },
                        app.id,
                        "Application marked under review."
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-xs font-semibold text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-50"
                  >
                    Review
                  </button>
                  <button
                    type="button"
                    disabled={busyId === app.id}
                    onClick={() =>
                      void sendModerationPatch(
                        {
                          target: "creator_application",
                          id: app.id,
                          status: "rejected",
                          reason: moderationReason || "Does not meet current creator guidelines.",
                        },
                        app.id,
                        "Creator application rejected."
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-[#DC2626] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50"
                  >
                    <UserX className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reported Content Queue */}
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-[#111827]">Reported Content &amp; Appeals Queue</h3>
          <span className="rounded-full bg-[#FEF3C7] px-2.5 py-1 text-xs font-semibold text-[#92400E]">
            {reports.length} reports
          </span>
        </div>

        {reports.length === 0 ? (
          <p className="text-sm text-[#6B7280]">No community reports recorded.</p>
        ) : (
          <div className="space-y-3">
            {reports.map((report) => (
              <div
                key={report.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-[#E5E7EB] p-4 lg:flex-row lg:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-[#F3F4F6] px-2 py-0.5 font-mono text-xs text-[#111827]">
                      {report.target_type}:{report.target_id}
                    </span>
                    <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-xs font-medium text-[#4338CA]">
                      {report.status}
                    </span>
                    <span className="text-xs font-semibold text-[#B91C1C]">{report.reason}</span>
                  </div>
                  {report.details && <p className="text-xs text-[#4B5563]">{report.details}</p>}
                  <p className="text-[11px] text-[#6B7280]">
                    Reported by {report.reporter?.full_name || report.reporter?.email || "Member"} •{" "}
                    {new Date(report.created_at).toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {report.target_type === "post" && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === report.id}
                        onClick={() =>
                          void sendModerationPatch(
                            {
                              target: "moderate_post",
                              id: report.target_id,
                              action: "remove_post",
                              reason: moderationReason || report.reason,
                            },
                            report.id,
                            "Post removed by moderation."
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-[#DC2626] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50"
                      >
                        <EyeOff className="h-3.5 w-3.5" />
                        Remove Post
                      </button>
                      <button
                        type="button"
                        disabled={busyId === report.id}
                        onClick={() =>
                          void sendModerationPatch(
                            {
                              target: "moderate_post",
                              id: report.target_id,
                              action: "approve_appeal",
                              reason: moderationReason || "Appeal reviewed and approved.",
                            },
                            report.id,
                            "Post appeal approved and restored."
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-[#059669] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Approve Appeal
                      </button>
                    </>
                  )}

                  {report.target_type === "comment" && (
                    <button
                      type="button"
                      disabled={busyId === report.id}
                      onClick={() =>
                        void sendModerationPatch(
                          {
                            target: "moderate_comment",
                            id: report.target_id,
                            reason: moderationReason || report.reason,
                          },
                          report.id,
                          "Comment hidden by moderation."
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#DC2626] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      Hide Comment
                    </button>
                  )}

                  {report.target_type === "user" && (
                    <button
                      type="button"
                      disabled={busyId === report.id}
                      onClick={() =>
                        void sendModerationPatch(
                          {
                            target: "suspend_user",
                            id: report.target_id,
                            suspend: true,
                            reason: moderationReason || report.reason,
                          },
                          report.id,
                          "User community account suspended."
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#DC2626] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Suspend User
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busyId === report.id}
                    onClick={() =>
                      void sendModerationPatch(
                        { target: "report", id: report.id, status: "resolved", reason: moderationReason || undefined },
                        report.id,
                        "Report marked resolved."
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] px-2.5 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F9FAFB] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" />
                    Resolve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === report.id}
                    onClick={() =>
                      void sendModerationPatch(
                        { target: "report", id: report.id, status: "dismissed", reason: moderationReason || undefined },
                        report.id,
                        "Report dismissed."
                      )
                    }
                    className="rounded-lg border border-[#E5E7EB] px-2.5 py-1.5 text-xs font-semibold text-[#6B7280] hover:bg-[#F9FAFB] disabled:opacity-50"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Direct Moderation & Appeals Controls */}
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm">
        <h3 className="text-base font-bold text-[#111827]">Direct Post, Comment &amp; User Actions</h3>
        <p className="mt-1 text-xs text-[#6B7280]">
          Apply moderation notes or resolve appeals directly by UUID when reviewing escalated cases.
        </p>

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div className="space-y-2 rounded-xl border border-[#E5E7EB] p-3.5">
            <label className="block text-xs font-semibold text-[#374151]">Post ID</label>
            <input
              value={manualPostId}
              onChange={(e) => setManualPostId(e.target.value)}
              placeholder="Post UUID"
              className="w-full rounded-lg border border-[#D1D5DB] px-3 py-1.5 text-xs"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!manualPostId.trim() || busyId === "manual-post"}
                onClick={() =>
                  void sendModerationPatch(
                    {
                      target: "moderate_post",
                      id: manualPostId.trim(),
                      action: "remove_post",
                      reason: moderationReason || "Removed by admin moderation",
                    },
                    "manual-post",
                    "Post removed."
                  )
                }
                className="rounded-lg bg-[#DC2626] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
              >
                Remove
              </button>
              <button
                type="button"
                disabled={!manualPostId.trim() || busyId === "manual-post"}
                onClick={() =>
                  void sendModerationPatch(
                    {
                      target: "moderate_post",
                      id: manualPostId.trim(),
                      action: "restore_post",
                      reason: moderationReason || "Restored by admin",
                    },
                    "manual-post",
                    "Post restored."
                  )
                }
                className="rounded-lg bg-[#059669] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
              >
                Restore
              </button>
              <button
                type="button"
                disabled={!manualPostId.trim() || busyId === "manual-post"}
                onClick={() =>
                  void sendModerationPatch(
                    {
                      target: "moderate_post",
                      id: manualPostId.trim(),
                      action: "reject_appeal",
                      reason: moderationReason || "Appeal rejected",
                    },
                    "manual-post",
                    "Appeal rejected."
                  )
                }
                className="rounded-lg border border-[#D1D5DB] px-2.5 py-1 text-xs font-semibold text-[#374151] disabled:opacity-50"
              >
                Reject Appeal
              </button>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-[#E5E7EB] p-3.5">
            <label className="block text-xs font-semibold text-[#374151]">Comment ID</label>
            <input
              value={manualCommentId}
              onChange={(e) => setManualCommentId(e.target.value)}
              placeholder="Comment UUID"
              className="w-full rounded-lg border border-[#D1D5DB] px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              disabled={!manualCommentId.trim() || busyId === "manual-comment"}
              onClick={() =>
                void sendModerationPatch(
                  {
                    target: "moderate_comment",
                    id: manualCommentId.trim(),
                    reason: moderationReason || "Comment removed by moderation",
                  },
                  "manual-comment",
                  "Comment hidden."
                )
              }
              className="rounded-lg bg-[#DC2626] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
            >
              Hide Comment
            </button>
          </div>

          <div className="space-y-2 rounded-xl border border-[#E5E7EB] p-3.5">
            <label className="block text-xs font-semibold text-[#374151]">Member User ID</label>
            <input
              value={manualUserId}
              onChange={(e) => setManualUserId(e.target.value)}
              placeholder="Profile User UUID"
              className="w-full rounded-lg border border-[#D1D5DB] px-3 py-1.5 text-xs"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!manualUserId.trim() || busyId === "manual-user"}
                onClick={() =>
                  void sendModerationPatch(
                    {
                      target: "suspend_user",
                      id: manualUserId.trim(),
                      suspend: true,
                      reason: moderationReason || "Suspended for policy violation",
                    },
                    "manual-user",
                    "User suspended."
                  )
                }
                className="rounded-lg bg-[#DC2626] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
              >
                Suspend
              </button>
              <button
                type="button"
                disabled={!manualUserId.trim() || busyId === "manual-user"}
                onClick={() =>
                  void sendModerationPatch(
                    {
                      target: "suspend_user",
                      id: manualUserId.trim(),
                      suspend: false,
                      reason: moderationReason || "Suspension lifted",
                    },
                    "manual-user",
                    "User reinstated."
                  )
                }
                className="rounded-lg bg-[#059669] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
              >
                Reinstate
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3">
          <input
            value={moderationReason}
            onChange={(e) => setModerationReason(e.target.value)}
            placeholder="Optional moderation note / reason recorded in audit log..."
            className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs"
          />
        </div>
      </div>

      {/* Moderation Activity Log */}
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm">
        <h3 className="mb-3 text-base font-bold text-[#111827]">Recent Moderation Audit Log</h3>
        {moderationHistory.length === 0 ? (
          <p className="text-sm text-[#6B7280]">No moderation actions recorded yet.</p>
        ) : (
          <div className="divide-y divide-[#F3F4F6]">
            {moderationHistory.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div>
                  <span className="font-semibold text-[#111827]">{item.action_type}</span>{" "}
                  <span className="text-[#6B7280]">
                    on {item.target_type} ({item.target_id})
                  </span>
                  {item.reason && <span className="ml-2 text-[#4B5563]">— {item.reason}</span>}
                </div>
                <span className="text-[#9CA3AF]">{new Date(item.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
