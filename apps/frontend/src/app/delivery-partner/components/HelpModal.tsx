"use client";

import React, { useCallback, useEffect, useState } from "react";
import { X, Headphones, PhoneCall, FileQuestion, AlertTriangle, Send, Loader2 } from "lucide-react";
import type { SupportTicketDTO } from "@x-chicken/shared";
import { apiRequest } from "@/lib/apiClient";

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultSosOrderId?: string;
}

export function HelpModal({ isOpen, onClose, defaultSosOrderId }: HelpModalProps) {
  const [tickets, setTickets] = useState<SupportTicketDTO[]>([]);
  const [category, setCategory] = useState<SupportTicketDTO["category"]>(
    defaultSosOrderId ? "SAFETY_SOS" : "ORDER_ISSUE"
  );
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    try {
      const res = await apiRequest<{ tickets: SupportTicketDTO[] }>(
        "/api/v1/delivery/partner/support?page=1&limit=10"
      );
      setTickets(res.tickets);
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    apiRequest<{ tickets: SupportTicketDTO[] }>(
      "/api/v1/delivery/partner/support?page=1&limit=10"
    )
      .then((res) => {
        if (active) setTickets(res.tickets);
      })
      .catch(() => {
        // ignore transient error
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || subject.trim().length < 3 || description.trim().length < 5) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest("/api/v1/delivery/partner/support", {
        method: "POST",
        body: JSON.stringify({
          orderId: defaultSosOrderId || undefined,
          category,
          priority: category === "SAFETY_SOS" ? "SOS" : "MEDIUM",
          subject: subject.trim(),
          description: description.trim(),
        }),
      });
      setSubject("");
      setDescription("");
      setFeedback(
        category === "SAFETY_SOS"
          ? "SOS alert escalated to X-Chicken Admin Operations immediately."
          : "Support ticket submitted."
      );
      await loadTickets();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Failed to submit ticket.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div onClick={onClose} className="fixed inset-0 bg-black/50 backdrop-blur-xs" />

      <div className="relative w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl z-10 max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Headphones className="w-5 h-5 text-gray-800" />
            <h3 className="font-extrabold text-base text-gray-900 tracking-tight">
              Support, Safety &amp; SOS
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close support"
            className="p-1.5 text-gray-400 hover:text-gray-700 rounded-full hover:bg-gray-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="p-4 bg-red-50 rounded-2xl border border-red-200 space-y-2">
            <div className="flex items-center gap-2 text-red-900 font-bold text-xs">
              <AlertTriangle className="w-4 h-4 text-red-600" />
              <span>Emergency SOS</span>
            </div>
            <p className="text-xs text-red-800 leading-snug">
              Call emergency services or submit a high-priority SOS escalation ticket to Admin.
            </p>
            <a
              href="tel:112"
              className="w-full py-2.5 px-4 bg-[#D11243] hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-xs"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Call Emergency Services (112)</span>
            </a>
          </div>

          <form
            onSubmit={handleSubmitTicket}
            className="p-4 bg-gray-50 rounded-2xl border border-gray-100 space-y-3"
          >
            <h4 className="text-xs font-bold text-gray-900">Create Support / SOS Ticket</h4>
            {feedback && (
              <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-[11px] font-semibold text-blue-900">
                {feedback}
              </div>
            )}

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SupportTicketDTO["category"])}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold"
            >
              <option value="ORDER_ISSUE">Order Delivery Issue</option>
              <option value="SAFETY_SOS">Safety / Accident SOS Escalation</option>
              <option value="PAYOUT">Wallet / Payout Query</option>
              <option value="VEHICLE">Vehicle / Equipment</option>
              <option value="OTHER">Other Support</option>
            </select>

            <input
              type="text"
              required
              minLength={3}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Short subject"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs"
            />

            <textarea
              required
              minLength={5}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the issue clearly..."
              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs"
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{category === "SAFETY_SOS" ? "Send SOS Escalation" : "Submit Ticket"}</span>
            </button>
          </form>

          {tickets.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-gray-900">Your Support History</h4>
              {tickets.map((t) => (
                <div key={t.id} className="p-3 bg-white border border-gray-100 rounded-xl text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-gray-900">{t.subject}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
                      {t.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500">{t.description}</p>
                  {t.adminResponse && (
                    <p className="text-[11px] text-emerald-800 bg-emerald-50 p-2 rounded-lg mt-1">
                      Admin: {t.adminResponse}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <h4 className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
              <FileQuestion className="w-4 h-4 text-gray-500" />
              <span>FAQs &amp; Policies</span>
            </h4>
            <details className="p-3 bg-white border border-gray-100 rounded-xl text-xs">
              <summary className="font-semibold text-gray-800 cursor-pointer">
                Why does GPS turn off when I go Off Duty?
              </summary>
              <p className="mt-2 text-gray-600 leading-relaxed">
                GPS location syncing stops automatically when you are Off Duty and have no active
                delivery, conserving battery and respecting privacy.
              </p>
            </details>
          </div>
        </div>
      </div>
    </div>
  );
}
