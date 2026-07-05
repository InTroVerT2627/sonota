/**
 * dashboard/components/CacheInspector.tsx
 *
 * Cache management interface featuring a manual approve/reject utility,
 * response payload editor, JSON diff viewer, and Mock Pack import/export manager.
 */

"use client";

import { useEffect, useState } from "react";
import type { RecordedCall } from "../../shared/types";

interface CacheInspectorProps {
  events: any[];
  activeSessionId: string | null;
}

export default function CacheInspector({
  events,
  activeSessionId,
}: CacheInspectorProps) {
  const [calls, setCalls] = useState<RecordedCall[]>([]);
  const [selectedCall, setSelectedCall] = useState<RecordedCall | null>(null);
  const [editedResponse, setEditedResponse] = useState<string>("");
  const [isEditing, setIsEditing] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  const activeId = activeSessionId || (events[0] && "sessionId" in events[0] ? events[0].sessionId : null);

  const fetchSessionCalls = async () => {
    if (!activeId) return;
    try {
      const res = await fetch(`/api/sessions?id=${activeId}`);
      if (res.ok) {
        const data = (await res.json()) as { calls: RecordedCall[] };
        setCalls(data.calls || []);
      }
    } catch (err) {
      console.error("Failed to load session calls", err);
    }
  };

  useEffect(() => {
    if (activeId) {
      void fetchSessionCalls();
    }
  }, [activeId, events]);

  const handleSelectCall = (call: RecordedCall) => {
    setSelectedCall(call);
    setEditedResponse(call.responseBody);
    setIsEditing(false);
    setStatusMsg("");
  };

  const handleRejectCall = async (id: string) => {
    try {
      const res = await fetch(`/api/calls?id=${id}`, { method: "DELETE" });
      if (res.ok) {
        setCalls((prev) => prev.filter((c) => c.id !== id));
        if (selectedCall?.id === id) {
          setSelectedCall(null);
        }
        setStatusMsg("Entry successfully rejected (deleted) from cache.");
      }
    } catch (err) {
      setStatusMsg("Failed to delete cache entry.");
    }
  };

  const handleApproveEdit = async () => {
    if (!selectedCall) return;
    try {
      const res = await fetch(`/api/calls?id=${selectedCall.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ responseBody: editedResponse }),
      });
      if (res.ok) {
        setCalls((prev) =>
          prev.map((c) =>
            c.id === selectedCall.id ? { ...c, responseBody: editedResponse } : c
          )
        );
        setSelectedCall((prev) => (prev ? { ...prev, responseBody: editedResponse } : null));
        setIsEditing(false);
        setStatusMsg("Entry successfully edited and approved!");
      }
    } catch (err) {
      setStatusMsg("Failed to update cache entry.");
    }
  };

  const handleExport = () => {
    if (!activeId) return;
    window.open(`/api/sessions?id=${activeId}&export=true`);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const res = await fetch("/api/sessions/import", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: text,
      });
      if (res.ok) {
        setStatusMsg("Mock pack imported successfully!");
        void fetchSessionCalls();
      } else {
        setStatusMsg("Failed to import mock pack.");
      }
    } catch (err) {
      setStatusMsg("Error parsing imported file.");
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-3xl shadow-md overflow-hidden relative flex flex-col h-[500px]">
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-blue-600" />
      {/* Header */}
      <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 mt-1">
        <span className="text-xs font-semibold tracking-wider uppercase text-[#374151]">
          📦 Cache Manager & Inspector
        </span>
        <div className="flex gap-2">
          {activeId && (
            <button
              onClick={handleExport}
              className="px-2 py-0.5 text-[10px] font-semibold bg-blue-50 border border-blue-200 rounded hover:bg-blue-600 hover:text-white text-[#2563EB] cursor-pointer transition-colors"
            >
              Export Pack
            </button>
          )}
          <label className="px-2 py-0.5 text-[10px] font-semibold bg-gray-50 border border-gray-200 rounded hover:bg-gray-100 text-black cursor-pointer transition-colors">
            Import
            <input type="file" accept=".json" onChange={handleImport} className="hidden" />
          </label>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Left Column: Cache List */}
        <div className="w-1/3 border-r border-gray-200 overflow-y-auto">
          {calls.length === 0 ? (
            <div className="text-center text-xs text-[#6B7280] p-8">No cached calls found.</div>
          ) : (
            <div className="flex flex-col">
              {calls.map((c) => (
                <button
                  key={c.id}
                  onClick={() => handleSelectCall(c)}
                  className={`w-full text-left p-3 border-b border-gray-200 hover:bg-gray-50/55 transition-colors flex flex-col gap-1 cursor-pointer ${
                    selectedCall?.id === c.id ? "bg-gray-100/70" : ""
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <span className="font-mono text-[10px] text-black font-bold">{c.method}</span>
                    <span className={`text-[9px] px-1 rounded uppercase font-semibold ${c.isSafe ? "bg-blue-50 text-[#2563EB] border border-blue-200" : "bg-red-50 text-[#DC2626] border border-red-200"}`}>
                      {c.isSafe ? "Safe" : "Unsafe"}
                    </span>
                  </div>
                  <div className="font-mono text-[9px] text-[#6B7280] break-all line-clamp-1">{c.url}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Cache Detail & Diff Editor */}
        <div className="flex-1 p-4 overflow-y-auto flex flex-col gap-3">
          {statusMsg && (
            <div className="bg-gray-50 border border-gray-200 text-xs px-3 py-2 rounded text-[#374151]">
              {statusMsg}
            </div>
          )}

          {selectedCall ? (
            <div className="flex flex-col gap-3 h-full">
              {/* Endpoint Meta */}
              <div className="flex justify-between items-start border-b border-gray-200 pb-2">
                <div>
                  <div className="font-semibold text-black break-all text-xs">{selectedCall.url}</div>
                  <div className="text-[10px] text-[#6B7280] mt-1 flex gap-2">
                    <span>Status: <strong className="text-black font-semibold">{selectedCall.statusCode}</strong></span>
                    <span>Cost: <strong className="text-black font-semibold">${selectedCall.estimatedCost.toFixed(4)}</strong></span>
                    <span>Tokens: <strong className="text-black font-semibold">{selectedCall.promptTokens + selectedCall.completionTokens}</strong></span>
                  </div>
                </div>
                <button
                  onClick={() => void handleRejectCall(selectedCall.id)}
                  className="px-2.5 py-1 text-[10px] font-bold bg-red-600 hover:bg-red-700 text-white rounded cursor-pointer transition-colors shadow-sm"
                >
                  Reject Cache
                </button>
              </div>

              {/* Request Payload View */}
              {selectedCall.requestBody && (
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280] mb-1">Request Payload</div>
                  <pre className="p-2.5 bg-gray-50 border border-gray-200 rounded text-[10px] font-mono text-[#374151] overflow-x-auto max-h-[80px]">
                    {selectedCall.requestBody}
                  </pre>
                </div>
              )}

              {/* Response Payload Viewer/Editor */}
              <div className="flex-1 flex flex-col min-h-[140px]">
                <div className="flex justify-between items-center mb-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">Response Payload</span>
                  {!isEditing ? (
                    <button
                      onClick={() => setIsEditing(true)}
                      className="text-[10px] text-[#2563EB] hover:underline cursor-pointer font-bold"
                    >
                      Edit & Approve
                    </button>
                  ) : (
                    <div className="flex gap-2">
                      <button
                        onClick={handleApproveEdit}
                        className="text-[10px] text-[#2563EB] hover:underline font-bold cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => { setIsEditing(false); setEditedResponse(selectedCall.responseBody); }}
                        className="text-[10px] text-[#6B7280] hover:underline cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>

                {isEditing ? (
                  <textarea
                    value={editedResponse}
                    onChange={(e) => setEditedResponse(e.target.value)}
                    className="w-full flex-1 p-2 bg-white border border-gray-200 rounded font-mono text-[10px] text-black focus:outline-blue-500 resize-none min-h-[120px]"
                  />
                ) : (
                  <pre className="w-full flex-1 p-2.5 bg-gray-50 border border-gray-200 rounded text-[10px] font-mono text-[#374151] overflow-y-auto max-h-[160px] whitespace-pre-wrap break-all">
                    {selectedCall.responseBody}
                  </pre>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs text-[#6B7280]">
              Select a cached call to inspect, edit, or reject.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
