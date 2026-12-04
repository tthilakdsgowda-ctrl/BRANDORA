"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Paperclip,
  Send,
  ShieldCheck,
  Ban,
  Flag,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { DashboardShell } from "@/components/DashboardShell";
import { Button, LinkButton } from "@/components/ui/Button";
import {
  B2B_CATEGORIES,
  B2B_ENQUIRY_STATUSES,
  B2B_INDUSTRIES,
  B2B_LISTING_TIERS,
  B2B_OPPORTUNITY_TYPES,
} from "@/lib/b2b/network";

interface MyBusiness {
  id: string;
  slug: string;
  company_name: string;
  country: string;
  industry: string;
  category_slug: string;
  business_type: string;
  description: string;
  official_url: string;
  contact_email: string;
  contact_phone: string;
  capabilities: string;
  min_order_quantity: number;
  moq_unit: string;
  approval_status: string;
  verification_status: string;
  listing_tier: string;
  views_count: number;
  enquiries_count: number;
  business_products?: Array<{
    id: string;
    title: string;
    product_type: string;
    moq: number;
    currency: string;
  }>;
}

interface WholesaleEnquiry {
  id: string;
  product_requirements: string;
  required_quantity: number;
  currency: string;
  destination_country: string;
  status: string;
  created_at: string;
  recipient?: { company_name?: string; slug?: string } | null;
}

interface B2bConversation {
  id: string;
  participant_one_id: string;
  participant_two_id: string;
  is_blocked: boolean;
  last_message_at: string;
  biz1?: { company_name?: string; slug?: string } | null;
  biz2?: { company_name?: string; slug?: string } | null;
}

interface B2bMessage {
  id: string;
  sender_id: string;
  body: string;
  attachment_url: string | null;
  attachment_name: string | null;
  created_at: string;
}

export default function BusinessNetworkDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [tab, setTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: "info" | "error"; text: string } | null>(null);

  const [myBusinesses, setMyBusinesses] = useState<MyBusiness[]>([]);
  const [receivedEnquiries, setReceivedEnquiries] = useState<WholesaleEnquiry[]>([]);
  const [sentEnquiries, setSentEnquiries] = useState<WholesaleEnquiry[]>([]);
  const [conversations, setConversations] = useState<B2bConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string>("");
  const [messages, setMessages] = useState<B2bMessage[]>([]);
  const [myOpps, setMyOpps] = useState<Array<Record<string, unknown>>>([]);

  // Registration Form
  const [companyName, setCompanyName] = useState("");
  const [country, setCountry] = useState("");
  const [industry, setIndustry] = useState<string>(B2B_INDUSTRIES[0]);
  const [categorySlug, setCategorySlug] = useState<string>(B2B_CATEGORIES[0].slug);
  const [businessType, setBusinessType] = useState("OEM Manufacturer");
  const [officialUrl, setOfficialUrl] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [capabilities, setCapabilities] = useState("");
  const [description, setDescription] = useState("");
  const [moq, setMoq] = useState("100");

  // Product Form
  const [prodTitle, setProdTitle] = useState("");
  const [prodType, setProdType] = useState("Wholesale Supply");
  const [prodMoq, setProdMoq] = useState("100");

  // Verification Form
  const [regNo, setRegNo] = useState("");

  // Chat Compose
  const [msgBody, setMsgBody] = useState("");
  const [msgAttachUrl, setMsgAttachUrl] = useState<string | null>(null);
  const [msgAttachName, setMsgAttachName] = useState<string | null>(null);

  // Opportunity Form
  const [oppType, setOppType] = useState<string>(B2B_OPPORTUNITY_TYPES[0].value);
  const [oppTitle, setOppTitle] = useState("");
  const [oppDesc, setOppDesc] = useState("");
  const [oppCountries, setOppCountries] = useState("United States, United Kingdom, India");

  const loadAll = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [bizRes, enqRes, msgRes, oppRes] = await Promise.all([
        fetch("/api/b2b/businesses?mine=1", { cache: "no-store" }),
        fetch("/api/b2b/enquiries", { cache: "no-store" }),
        fetch(
          activeConvId
            ? `/api/b2b/messages?conversationId=${encodeURIComponent(activeConvId)}`
            : "/api/b2b/messages",
          { cache: "no-store" }
        ),
        fetch("/api/b2b/opportunities?mine=1", { cache: "no-store" }),
      ]);

      if (bizRes.ok) {
        const b = await bizRes.json();
        setMyBusinesses(b.businesses ?? []);
      }
      if (enqRes.ok) {
        const e = await enqRes.json();
        setReceivedEnquiries(e.received ?? []);
        setSentEnquiries(e.sent ?? []);
      }
      if (msgRes.ok) {
        const m = await msgRes.json();
        setConversations(m.conversations ?? []);
        setMessages(m.messages ?? []);
        if (!activeConvId && m.conversations?.length > 0) {
          setActiveConvId(m.conversations[0].id);
        }
      }
      if (oppRes.ok) {
        const o = await oppRes.json();
        setMyOpps(o.opportunities ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [user, activeConvId]);

  useEffect(() => {
    if (!authLoading) void loadAll();
  }, [authLoading, loadAll]);

  const primaryBiz = myBusinesses[0] ?? null;

  async function registerBusiness(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/b2b/businesses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        companyName,
        country,
        industry,
        categorySlug,
        businessType,
        officialUrl,
        contactEmail,
        capabilities,
        description,
        minOrderQuantity: Number(moq) || 50,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Failed to create business profile." });
      return;
    }
    setNotice({
      type: "info",
      text: "B2B business profile created (status: pending admin review).",
    });
    setCompanyName("");
    setOfficialUrl("");
    await loadAll();
  }

  async function addBusinessProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!primaryBiz) return;
    const res = await fetch("/api/b2b/businesses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_product",
        businessId: primaryBiz.id,
        title: prodTitle,
        productType: prodType,
        moq: Number(prodMoq) || primaryBiz.min_order_quantity,
      }),
    });
    if (res.ok) {
      setProdTitle("");
      setNotice({ type: "info", text: "Wholesale product/service added." });
      await loadAll();
    }
  }

  async function submitVerification(e: React.FormEvent) {
    e.preventDefault();
    if (!primaryBiz) return;
    const res = await fetch("/api/b2b/businesses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "request_verification",
        businessId: primaryBiz.id,
        registrationNumber: regNo,
        officialDomain: primaryBiz.official_url,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Verification submission failed." });
      return;
    }
    setRegNo("");
    setNotice({ type: "info", text: "B2B verification request submitted for admin review." });
    await loadAll();
  }

  async function updateEnquiryStatus(enquiryId: string, status: string) {
    const res = await fetch("/api/b2b/enquiries", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enquiryId, status }),
    });
    if (res.ok) {
      setNotice({ type: "info", text: `Enquiry updated to ${status}.` });
      await loadAll();
    }
  }

  async function uploadChatAttachment(file: File | null) {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/b2b/upload", { method: "POST", body: fd });
    const data = await res.json();
    if (res.ok) {
      setMsgAttachUrl(data.url);
      setMsgAttachName(data.name);
    } else {
      setNotice({ type: "error", text: data.error ?? "Attachment failed." });
    }
  }

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!activeConvId || !msgBody.trim()) return;
    const res = await fetch("/api/b2b/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        conversationId: activeConvId,
        body: msgBody,
        attachmentUrl: msgAttachUrl,
        attachmentName: msgAttachName,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Unable to send message." });
      return;
    }
    setMsgBody("");
    setMsgAttachUrl(null);
    setMsgAttachName(null);
    await loadAll();
  }

  async function toggleBlockConversation(conv: B2bConversation) {
    const res = await fetch("/api/b2b/messages", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: conv.is_blocked ? "unblock" : "block",
        conversationId: conv.id,
      }),
    });
    if (res.ok) {
      setNotice({
        type: "info",
        text: conv.is_blocked ? "Conversation unblocked." : "Conversation blocked.",
      });
      await loadAll();
    }
  }

  async function publishOpportunity(e: React.FormEvent) {
    e.preventDefault();
    if (!primaryBiz) return;
    const res = await fetch("/api/b2b/opportunities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessId: primaryBiz.id,
        opportunityType: oppType,
        title: oppTitle,
        description: oppDesc,
        targetCountries: oppCountries,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Failed to publish opportunity." });
      return;
    }
    setOppTitle("");
    setOppDesc("");
    setNotice({ type: "info", text: "Partnership opportunity published." });
    await loadAll();
  }

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-heading text-2xl font-bold text-[#0F172A]">
          BRANDORA Business Network Console
        </h1>
        <p className="mt-2 text-sm text-[#6B7280]">
          Sign in to register your manufacturing/wholesale company, respond to wholesale enquiries,
          and message verified B2B partners.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <LinkButton href="/auth" variant="primary">Sign In / Register</LinkButton>
          <LinkButton href="/business-network" variant="outline">Browse Directory</LinkButton>
        </div>
      </div>
    );
  }

  return (
    <DashboardShell
      eyebrow="BRANDORA Business Network"
      title={primaryBiz ? primaryBiz.company_name : "B2B Supplier & Partner Console"}
      subtitle="Manage wholesale profiles, enquiries, secure B2B messaging, verification, and partnership briefs."
      tabs={[
        { id: "overview", label: "Overview & Analytics" },
        { id: "profile", label: "Company Profile & Verify" },
        { id: "enquiries", label: "Wholesale Enquiries", badge: receivedEnquiries.length || "" },
        { id: "messages", label: "B2B Messaging", badge: conversations.length || "" },
        { id: "opportunities", label: "Partnerships", badge: myOpps.length || "" },
        { id: "premium", label: "Premium & Sponsored" },
      ]}
      activeTab={tab}
      onTabChange={setTab}
    >
      {notice && (
        <div
          className={`mb-5 rounded-xl px-4 py-3 text-xs font-medium ${
            notice.type === "error"
              ? "bg-rose-50 text-rose-700"
              : "bg-emerald-50 text-emerald-800"
          }`}
        >
          {notice.text}
        </div>
      )}

      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">B2B Profile Views</p>
              <p className="mt-1 font-heading text-2xl font-bold">{primaryBiz?.views_count ?? 0}</p>
            </div>
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">Wholesale Enquiries</p>
              <p className="mt-1 font-heading text-2xl font-bold text-[#315CF5]">
                {receivedEnquiries.length + sentEnquiries.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">Active Threads</p>
              <p className="mt-1 font-heading text-2xl font-bold">{conversations.length}</p>
            </div>
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">Verification Status</p>
              <p className="mt-1 font-heading text-xl font-bold capitalize">
                {primaryBiz?.verification_status ?? "Unregistered"}
              </p>
            </div>
          </div>

          {primaryBiz ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E5EB] bg-white p-6 text-xs">
              <div>
                <p className="font-semibold text-[#0F172A]">
                  Status: {primaryBiz.approval_status} · Tier: {primaryBiz.listing_tier}
                </p>
                <p className="mt-1 text-[#6B7280]">
                  MOQ: {primaryBiz.min_order_quantity} {primaryBiz.moq_unit} ·{" "}
                  {primaryBiz.country} · {primaryBiz.industry}
                </p>
              </div>
              <Link
                href={`/business-network/${primaryBiz.slug}`}
                className="rounded-lg border border-[#E2E5EB] px-4 py-2 font-semibold text-[#0F172A] hover:border-[#0F172A]"
              >
                View Public B2B Profile →
              </Link>
            </div>
          ) : (
            !loading && (
              <div className="rounded-2xl border border-[#E2E5EB] bg-[#F5F7FA] p-6 text-sm">
                <p className="font-semibold text-[#0F172A]">
                  Create your company B2B profile in the Company Profile tab to receive enquiries
                  and publish partnerships.
                </p>
              </div>
            )
          )}
        </div>
      )}

      {tab === "profile" && (
        <div className="space-y-6 text-xs">
          {!primaryBiz && (
            <form onSubmit={registerBusiness} className="space-y-3 rounded-2xl border border-[#E2E5EB] bg-white p-6">
              <h2 className="font-heading text-lg font-bold text-[#111111]">
                Register B2B Company Profile
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input required value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Company Name *" className="rounded-lg border border-[#E2E5EB] px-3 py-2" />
                <input required value={country} onChange={(e) => setCountry(e.target.value)} placeholder="Country *" className="rounded-lg border border-[#E2E5EB] px-3 py-2" />
                <select value={categorySlug} onChange={(e) => setCategorySlug(e.target.value)} className="rounded-lg border border-[#E2E5EB] bg-white px-3 py-2">
                  {B2B_CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                </select>
                <select value={industry} onChange={(e) => setIndustry(e.target.value)} className="rounded-lg border border-[#E2E5EB] bg-white px-3 py-2">
                  {B2B_INDUSTRIES.map((i) => <option key={i} value={i}>{i}</option>)}
                </select>
                <input required type="url" value={officialUrl} onChange={(e) => setOfficialUrl(e.target.value)} placeholder="Official HTTPS Website *" className="rounded-lg border border-[#E2E5EB] px-3 py-2" />
                <input required type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="Business Email *" className="rounded-lg border border-[#E2E5EB] px-3 py-2" />
                <input value={businessType} onChange={(e) => setBusinessType(e.target.value)} placeholder="Business Type (e.g. OEM, Wholesaler)" className="rounded-lg border border-[#E2E5EB] px-3 py-2" />
                <input type="number" min={1} value={moq} onChange={(e) => setMoq(e.target.value)} placeholder="Min Order Quantity" className="rounded-lg border border-[#E2E5EB] px-3 py-2" />
              </div>
              <input value={capabilities} onChange={(e) => setCapabilities(e.target.value)} placeholder="Manufacturing / Supply Capabilities" className="w-full rounded-lg border border-[#E2E5EB] px-3 py-2" />
              <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Company Overview" className="w-full rounded-lg border border-[#E2E5EB] px-3 py-2" />
              <Button type="submit" variant="primary" size="sm">Create B2B Profile</Button>
            </form>
          )}

          {primaryBiz && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <form onSubmit={addBusinessProduct} className="space-y-3 rounded-2xl border border-[#E2E5EB] bg-white p-6">
                <h3 className="font-heading text-base font-bold">Add Wholesale Product / Service</h3>
                <input required value={prodTitle} onChange={(e) => setProdTitle(e.target.value)} placeholder="Product / Service Name *" className="w-full rounded-lg border border-[#E2E5EB] px-3 py-2" />
                <div className="grid grid-cols-2 gap-2">
                  <input value={prodType} onChange={(e) => setProdType(e.target.value)} placeholder="Product Type" className="rounded-lg border border-[#E2E5EB] px-3 py-2" />
                  <input type="number" min={1} value={prodMoq} onChange={(e) => setProdMoq(e.target.value)} placeholder="MOQ" className="rounded-lg border border-[#E2E5EB] px-3 py-2" />
                </div>
                <Button type="submit" variant="primary" size="sm">Add Listing</Button>
              </form>

              <form onSubmit={submitVerification} className="space-y-3 rounded-2xl border border-[#E2E5EB] bg-white p-6">
                <h3 className="flex items-center gap-2 font-heading text-base font-bold">
                  <ShieldCheck className="h-4 w-4 text-[#C9A227]" />
                  Request Business Verification
                </h3>
                <input required value={regNo} onChange={(e) => setRegNo(e.target.value)} placeholder="Business Registration / Tax / Export License ID *" className="w-full rounded-lg border border-[#E2E5EB] px-3 py-2" />
                <Button type="submit" variant="outline" size="sm">Submit for Manual Review</Button>
              </form>
            </div>
          )}
        </div>
      )}

      {tab === "enquiries" && (
        <div className="space-y-6 text-xs">
          <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-3">
            <h2 className="font-heading text-base font-bold">Received Wholesale Enquiries ({receivedEnquiries.length})</h2>
            {receivedEnquiries.length === 0 ? (
              <p className="text-[#6B7280]">No received enquiries yet.</p>
            ) : (
              receivedEnquiries.map((eq) => (
                <div key={eq.id} className="rounded-xl border border-[#E2E5EB] p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#0F172A]">
                      Qty {eq.required_quantity} · {eq.destination_country} ({eq.currency})
                    </span>
                    <select
                      value={eq.status}
                      onChange={(e) => void updateEnquiryStatus(eq.id, e.target.value)}
                      className="rounded-lg border border-[#E2E5EB] bg-[#F5F7FA] px-2.5 py-1 font-mono text-[11px]"
                    >
                      {B2B_ENQUIRY_STATUSES.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </div>
                  <p className="text-[#374151]">{eq.product_requirements}</p>
                </div>
              ))
            )}
          </div>

          <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-3">
            <h2 className="font-heading text-base font-bold">Sent Enquiries ({sentEnquiries.length})</h2>
            {sentEnquiries.length === 0 ? (
              <p className="text-[#6B7280]">No outbound enquiries submitted yet.</p>
            ) : (
              sentEnquiries.map((eq) => (
                <div key={eq.id} className="flex items-center justify-between rounded-xl border border-[#E2E5EB] p-3">
                  <div>
                    <p className="font-semibold">{eq.recipient?.company_name ?? "Supplier"}</p>
                    <p className="text-[#6B7280]">{eq.product_requirements}</p>
                  </div>
                  <span className="rounded bg-[#F5F7FA] px-2.5 py-1 font-mono uppercase">{eq.status}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "messages" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
          <div className="rounded-2xl border border-[#E2E5EB] bg-white p-4 lg:col-span-4 space-y-2">
            <h2 className="font-heading text-sm font-bold">Conversations</h2>
            {conversations.length === 0 ? (
              <p className="text-[#6B7280]">No active B2B chats.</p>
            ) : (
              conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveConvId(c.id)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    activeConvId === c.id
                      ? "border-[#0F172A] bg-[#F5F7FA]"
                      : "border-[#E5E7EB] hover:bg-[#F5F7FA]"
                  }`}
                >
                  <p className="font-semibold text-[#0F172A]">
                    {c.biz2?.company_name || c.biz1?.company_name || "B2B Partner"}
                  </p>
                  <p className="text-[11px] text-[#6B7280]">
                    {c.is_blocked ? "Blocked" : `Updated ${c.last_message_at.slice(0, 10)}`}
                  </p>
                </button>
              ))
            )}
          </div>

          <div className="flex flex-col rounded-2xl border border-[#E2E5EB] bg-white p-4 lg:col-span-8">
            {activeConvId ? (
              <>
                <div className="mb-3 flex items-center justify-between border-b border-[#E5E7EB] pb-2">
                  <span className="font-semibold">Secure Participant Thread</span>
                  <div className="flex gap-2">
                    {conversations.find((c) => c.id === activeConvId) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void toggleBlockConversation(
                            conversations.find((c) => c.id === activeConvId)!
                          )
                        }
                      >
                        <Ban className="mr-1 h-3 w-3" />
                        {conversations.find((c) => c.id === activeConvId)?.is_blocked
                          ? "Unblock"
                          : "Block"}
                      </Button>
                    )}
                    <Link href="/legal/report-ip" className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] px-2.5 py-1 text-[11px] text-[#6B7280]">
                      <Flag className="h-3 w-3" />
                      Report Abuse
                    </Link>
                  </div>
                </div>

                <div className="h-64 flex-1 space-y-2 overflow-y-auto py-2">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`max-w-[80%] rounded-xl px-3.5 py-2 ${
                        m.sender_id === user?.id
                          ? "ml-auto bg-[#0F172A] text-white"
                          : "border border-[#E5E7EB] bg-[#F5F7FA] text-[#111111]"
                      }`}
                    >
                      <p>{m.body}</p>
                      {m.attachment_url && (
                        <a
                          href={m.attachment_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 block underline text-[11px]"
                        >
                          Attachment: {m.attachment_name || "File"}
                        </a>
                      )}
                    </div>
                  ))}
                </div>

                <form onSubmit={sendMessage} className="mt-3 flex flex-wrap gap-2 border-t border-[#E5E7EB] pt-3">
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E5E7EB] px-2.5 py-2">
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>{msgAttachName ? "Attached" : "File"}</span>
                    <input
                      type="file"
                      accept="application/pdf,image/png,image/jpeg,image/webp"
                      onChange={(e) => void uploadChatAttachment(e.target.files?.[0] ?? null)}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    value={msgBody}
                    onChange={(e) => setMsgBody(e.target.value)}
                    placeholder="Write message..."
                    className="flex-1 rounded-lg border border-[#E5E7EB] px-3 py-2"
                  />
                  <Button type="submit" size="sm" variant="primary">
                    <Send className="mr-1 h-3.5 w-3.5" />
                    Send
                  </Button>
                </form>
              </>
            ) : (
              <p className="py-12 text-center text-[#6B7280]">Select a conversation or send an enquiry to begin messaging.</p>
            )}
          </div>
        </div>
      )}

      {tab === "opportunities" && (
        <div className="space-y-6 text-xs">
          {primaryBiz && (
            <form onSubmit={publishOpportunity} className="space-y-3 rounded-2xl border border-[#E2E5EB] bg-white p-6">
              <h2 className="font-heading text-base font-bold">Publish B2B Partnership Opportunity</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <select value={oppType} onChange={(e) => setOppType(e.target.value)} className="rounded-lg border border-[#E2E5EB] bg-white px-3 py-2">
                  {B2B_OPPORTUNITY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
                <input value={oppCountries} onChange={(e) => setOppCountries(e.target.value)} placeholder="Target Countries (comma-separated)" className="rounded-lg border border-[#E2E5EB] px-3 py-2" />
              </div>
              <input required value={oppTitle} onChange={(e) => setOppTitle(e.target.value)} placeholder="Opportunity Headline *" className="w-full rounded-lg border border-[#E2E5EB] px-3 py-2" />
              <textarea required rows={3} value={oppDesc} onChange={(e) => setOppDesc(e.target.value)} placeholder="Terms, volume expectations, and partner requirements *" className="w-full rounded-lg border border-[#E2E5EB] px-3 py-2" />
              <Button type="submit" variant="primary" size="sm">Publish Opportunity</Button>
            </form>
          )}

          <div className="space-y-2">
            {myOpps.map((op) => (
              <div key={String(op.id)} className="rounded-xl border border-[#E2E5EB] bg-white p-4">
                <p className="font-semibold">{String(op.title)}</p>
                <p className="text-[#6B7280]">{String(op.opportunity_type)} · {String(op.status)}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "premium" && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4 text-xs">
          {B2B_LISTING_TIERS.map((tier) => (
            <div key={tier.tier} className="flex flex-col justify-between rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <div>
                <p className="font-heading text-base font-bold text-[#0F172A]">{tier.label}</p>
                <p className="mt-1 font-heading text-xl font-bold text-[#315CF5]">
                  ${(tier.monthlyCents / 100).toFixed(0)}
                  <span className="text-xs font-normal text-[#6B7280]">/mo</span>
                </p>
                <ul className="mt-3 space-y-1.5 text-[#4B5563]">
                  {tier.features.map((f) => <li key={f}>• {f}</li>)}
                </ul>
              </div>
              <LinkButton href="/dashboard/advertising" variant="outline" size="sm" className="mt-5">
                {tier.monthlyCents === 0 ? "Included Free" : "Upgrade / Sponsor Campaign →"}
              </LinkButton>
            </div>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
