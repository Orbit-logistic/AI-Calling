"use client";

import React, { useState, useRef, useEffect } from "react";
import { Mic, Square, PhoneCall, X, Building2, MessageSquare, Play } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  getVoiceTonePreset,
  normalizeSpeechText,
  VOICE_TONE_PRESETS,
  type VoiceTonePreset,
} from "@/lib/ai/voice-tone";
import { REALTIME_ENGINE_LABEL } from "@/lib/ai/voice-engine";

type EngineMode = "nexus" | "classic";

const REALTIME_TURN_URL = "/api/admin/ai-engines/realtime-turn";

/** Recorded browser audio (webm/ogg/mp4) -> base64 of 16 kHz mono 16-bit PCM, the Nexus engine's input format. */
async function blobToPcm16kBase64(blob: Blob): Promise<string> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  } finally {
    ctx.close().catch(() => {});
  }
  const frames = Math.max(1, Math.ceil(decoded.duration * 16000));
  const offline = new OfflineAudioContext(1, frames, 16000);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start();
  const f32 = (await offline.startRendering()).getChannelData(0);
  const bytes = new Uint8Array(f32.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < f32.length; i++) {
    const v = Math.max(-1, Math.min(1, f32[i]));
    view.setInt16(i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

export default function TestVoiceAgentModal({
  onClose,
  organizations,
}: {
  onClose: () => void;
  organizations?: Array<{ id: string; name: string }>;
}) {
  const [isRecording, setIsRecording] = useState(false);
  const [status, setStatus] = useState("Standby");

  const [selectedOrgId, setSelectedOrgId] = useState("");
  const [greeting, setGreeting] = useState(
    "नमस्ते, म यहाँको एआई सहायक हुँ। हजुरलाई कसरी सहयोग गर्न सक्छु?"
  );
  const [voiceTonePreset, setVoiceTonePreset] = useState<VoiceTonePreset>("neutral");
  const [chatHistory, setChatHistory] = useState<{ role: "agent" | "user"; text: string }[]>([]);
  const [knowledgeContext, setKnowledgeContext] = useState("");
  const [availability, setAvailability] = useState<{ orgId: string; available: boolean } | null>(null);
  const nexusAvailable = availability && availability.orgId === selectedOrgId ? availability.available : null;
  const [engineMode, setEngineMode] = useState<EngineMode>("classic");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const STT_URL = "/api/proxy/stt";
  const LLM_URL = "/api/proxy/llm";
  const TTS_URL = "/api/proxy/tts";

  useEffect(() => {
    if (!selectedOrgId) return;
    let active = true;
    fetch(`/api/admin/organizations/${selectedOrgId}/knowledge-base`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data.success && data.data && data.data.length > 0) {
          setKnowledgeContext(
            "USE THIS CONTEXT TO ANSWER: " + data.data.map((kb: { content: string }) => kb.content).join("\n")
          );
        } else {
          setKnowledgeContext("");
        }
      })
      .catch((err) => console.warn("KB Fetch Error:", err));
    return () => {
      active = false;
    };
  }, [selectedOrgId]);

  // Which engine this client's calls run on: use the Nexus engine (live model voice) when one is set up.
  useEffect(() => {
    let active = true;
    fetch(`${REALTIME_TURN_URL}?organizationId=${encodeURIComponent(selectedOrgId)}`)
      .then((res) => (res.ok ? res.json() : { available: false }))
      .then((data: { available?: boolean }) => {
        if (!active) return;
        const available = Boolean(data.available);
        setAvailability({ orgId: selectedOrgId, available });
        setEngineMode(available ? "nexus" : "classic");
      })
      .catch(() => {
        if (!active) return;
        setAvailability({ orgId: selectedOrgId, available: false });
        setEngineMode("classic");
      });
    return () => {
      active = false;
    };
  }, [selectedOrgId]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const playBuffer = async (audioArrayBuffer: ArrayBuffer) => {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const audioContext = new AudioCtx();
    const audioBuffer = await audioContext.decodeAudioData(audioArrayBuffer);
    const source = audioContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(audioContext.destination);
    source.start(0);
    return new Promise<void>((resolve) => {
      source.onended = () => {
        audioContext.close().catch(() => {});
        resolve();
      };
    });
  };

  /** One Nexus engine turn: the live model hears the caller (or gets the greeting) and answers in its own voice. */
  const nexusTurn = async (payload: { greeting?: string; audioPcm16kBase64?: string; history?: typeof chatHistory }) => {
    const res = await fetch(REALTIME_TURN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organizationId: selectedOrgId || undefined, knowledgeContext, ...payload }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      message?: string;
      audioWavBase64?: string;
      userText?: string;
      agentText?: string;
    } | null;
    if (!res.ok || !data?.ok || !data.audioWavBase64) {
      throw new Error(data?.message || `${REALTIME_ENGINE_LABEL} request failed`);
    }
    return { ...data, audio: base64ToArrayBuffer(data.audioWavBase64) };
  };

  const playAudio = async (text: string) => {
    const ttsRes = await fetch(TTS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        organizationId: selectedOrgId || undefined,
        voiceTonePreset,
      }),
    });

    if (!ttsRes.ok) {
      const errData = await ttsRes.json().catch(() => ({ error: "TTS failed" }));
      throw new Error(errData.error || "TTS request failed");
    }

    return playBuffer(await ttsRes.arrayBuffer());
  };

  const startSimulatedCall = async () => {
    const displayGreeting = normalizeSpeechText(greeting);
    setChatHistory([{ role: "agent", text: displayGreeting || greeting }]);
    try {
      if (engineMode === "nexus") {
        setStatus(`Connecting to ${REALTIME_ENGINE_LABEL}...`);
        const turn = await nexusTurn({ greeting: displayGreeting || greeting });
        setChatHistory([{ role: "agent", text: turn.agentText || displayGreeting || greeting }]);
        setStatus(`Agent is speaking greeting (${REALTIME_ENGINE_LABEL})...`);
        await playBuffer(turn.audio);
        setStatus("Connected (Nexus engine). Click Reply to speak.");
        return;
      }
      setStatus("Agent is speaking greeting (TTS)...");
      await playAudio(greeting);
      setStatus("Connected (Pipeline Active). Click Reply to speak.");
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "TTS Failed";
      setStatus(`Error: ${message}`);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const mimeType = recorder.mimeType || "audio/webm";
        const ext = mimeType.includes("mp4") ? "mp4" : mimeType.includes("ogg") ? "ogg" : "webm";
        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
        await processTurn(audioBlob, ext);
      };

      recorder.start();
      setIsRecording(true);
      setStatus("Listening (Recording audio)...");
    } catch {
      setStatus("Error: Microphone access denied.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setStatus("Processing audio...");
    }
  };

  const processTurn = async (audioBlob: Blob, ext: string) => {
    if (engineMode === "nexus") {
      try {
        setStatus(`${REALTIME_ENGINE_LABEL} is listening and replying...`);
        const audioPcm16kBase64 = await blobToPcm16kBase64(audioBlob);
        const turn = await nexusTurn({ audioPcm16kBase64, history: chatHistory });
        setChatHistory([
          ...chatHistory,
          { role: "user", text: turn.userText || "(your speech)" },
          { role: "agent", text: turn.agentText || "(spoken reply)" },
        ]);
        setStatus(`Speaking (${REALTIME_ENGINE_LABEL})...`);
        await playBuffer(turn.audio);
        setStatus("Standby. You can speak again.");
      } catch (error: unknown) {
        console.error(error);
        setStatus(`Error: ${error instanceof Error ? error.message : "Nexus engine failed"}`);
      }
      return;
    }
    try {
      // Step A: Speech to Text
      setStatus("1/3 Transcribing (STT)...");
      const formData = new FormData();
      formData.append("file", audioBlob, `speech.${ext}`);
      if (selectedOrgId) {
        formData.append("organizationId", selectedOrgId);
      }

      const sttRes = await fetch(STT_URL, { method: "POST", body: formData });
      if (!sttRes.ok) {
        const errData = await sttRes.json().catch(() => ({ error: "STT failed" }));
        throw new Error(errData.error || "STT request failed");
      }
      const userText = (await sttRes.text()).trim();
      if (!userText) {
        setStatus("No speech detected. Try speaking again.");
        return;
      }

      const updatedHistory = [...chatHistory, { role: "user" as const, text: userText }];
      setChatHistory(updatedHistory);

      // Step B: LLM Generation
      setStatus("2/3 Thinking (LLM)...");
      const llmRes = await fetch(LLM_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: userText,
          history: chatHistory,
          knowledgeContext,
          organizationId: selectedOrgId || undefined,
        }),
      });
      const llmData = await llmRes.json();
      if (!llmRes.ok) {
        throw new Error(llmData.error || "LLM request failed");
      }
      const botReply = String(llmData.response || "").trim();
      setChatHistory([...updatedHistory, { role: "agent", text: botReply }]);

      // Step C: Text to Speech
      setStatus("3/3 Speaking (TTS)...");
      await playAudio(String(llmData.speechText || botReply).trim());

      setStatus("Standby. You can speak again.");
    } catch (error: unknown) {
      console.error(error);
      const message = error instanceof Error ? error.message : "Pipeline Failed";
      setStatus(`Error: ${message}`);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-gray-900/50 dark:bg-slate-950/80 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="bg-white dark:bg-slate-900 text-gray-900 dark:text-white rounded-xl w-full max-w-2xl border border-gray-200 dark:border-indigo-500/30 shadow-2xl overflow-hidden relative flex flex-col max-h-[90vh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-gray-200 dark:border-slate-800 p-6 bg-gray-50 dark:bg-slate-900/50">
            <h2 className="text-xl font-bold flex items-center gap-3">
              <div className="w-10 h-10 bg-indigo-100 dark:bg-indigo-500/20 rounded-lg flex items-center justify-center shadow-[0_0_15px_rgba(99,102,241,0.2)]">
                <PhoneCall className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              </div>
              Voice Agent Call Simulator
            </h2>
            <button onClick={onClose} className="text-gray-500 dark:text-slate-400 hover:text-gray-900 dark:hover:text-white transition-colors">
              <X className="w-6 h-6" />
            </button>
          </div>

          {/* Body */}
          <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-6">
            {/* Configuration */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-gray-50 dark:bg-slate-950/50 p-4 rounded-lg border border-gray-200 dark:border-slate-800">
                <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-2 uppercase flex items-center gap-2">
                  <Building2 className="w-4 h-4" /> 1. Select Organization (RAG)
                </label>
                <select
                  value={selectedOrgId}
                  onChange={(e) => {
                    const newOrgId = e.target.value;
                    setSelectedOrgId(newOrgId);
                    if (!newOrgId) {
                      setKnowledgeContext("");
                    }
                    const org = organizations?.find((o) => o.id === newOrgId);
                    if (org) {
                      if (org.name === "Changunarayan Municipality") {
                        setGreeting(
                          "नमस्ते, म चाँगुनारायण नगरपालिकाको एआई सहायक हुँ। हजुरलाई कसरी सहयोग गर्न सक्छु?"
                        );
                      } else {
                        setGreeting(`नमस्ते, म ${org.name} को एआई सहायक हुँ। हजुरलाई कसरी सहयोग गर्न सक्छु?`);
                      }
                    } else {
                      setGreeting("नमस्ते, म यहाँको एआई सहायक हुँ। हजुरलाई कसरी सहयोग गर्न सक्छु?");
                    }
                  }}
                  className="w-full bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-lg px-4 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="">-- Generic Assistant --</option>
                  {organizations?.map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-gray-50 dark:bg-slate-950/50 p-4 rounded-lg border border-gray-200 dark:border-slate-800">
                <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-2 uppercase flex items-center gap-2">
                  <MessageSquare className="w-4 h-4" /> 2. Welcome Greeting
                </label>
                <textarea
                  value={greeting}
                  onChange={(e) => setGreeting(e.target.value)}
                  rows={5}
                  className="w-full resize-none bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-lg px-4 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  placeholder="नमस्ते, म तपाईंलाई कसरी सहयोग गर्न सक्छु?"
                />
                <p className="mt-2 text-xs text-gray-500 dark:text-slate-400">
                  Write your welcome greeting in Nepali. Markdown symbols such as ** and # are not spoken.
                </p>
              </div>
            </div>

            <section className="rounded-lg border border-gray-200 dark:border-slate-800 bg-gray-50 dark:bg-slate-950/50 p-4">
              <label
                htmlFor="simulator-tone-preset"
                className="block text-xs font-bold uppercase text-gray-500 dark:text-slate-400 mb-2"
              >
                3. Voice Settings · Tone Preset
              </label>
              <select
                id="simulator-tone-preset"
                value={voiceTonePreset}
                onChange={(e) => setVoiceTonePreset(getVoiceTonePreset(e.target.value))}
                className="w-full sm:max-w-xs bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-lg px-4 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                {Object.entries(VOICE_TONE_PRESETS).map(([value, preset]) => (
                  <option key={value} value={value}>
                    {preset.label}
                  </option>
                ))}
              </select>
              <p className="mt-2 text-xs text-gray-500 dark:text-slate-400">
                {VOICE_TONE_PRESETS[voiceTonePreset].rate}% rate · {VOICE_TONE_PRESETS[voiceTonePreset].pitch}st
                base pitch · {VOICE_TONE_PRESETS[voiceTonePreset].breakMs}ms sentence pause
              </p>
            </section>

            <section className="rounded-lg border border-gray-200 dark:border-slate-800 bg-gray-50 dark:bg-slate-950/50 p-4">
              <span className="block text-xs font-bold uppercase text-gray-500 dark:text-slate-400 mb-2">4. Voice Engine</span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!nexusAvailable || chatHistory.length > 0}
                  onClick={() => setEngineMode("nexus")}
                  className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                    engineMode === "nexus"
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-300 border-gray-300 dark:border-slate-700"
                  }`}
                >
                  {REALTIME_ENGINE_LABEL} (live voice)
                </button>
                <button
                  type="button"
                  disabled={chatHistory.length > 0}
                  onClick={() => setEngineMode("classic")}
                  className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                    engineMode === "classic"
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-300 border-gray-300 dark:border-slate-700"
                  }`}
                >
                  Classic pipeline (STT → LLM → TTS)
                </button>
              </div>
              <p className="mt-2 text-xs text-gray-500 dark:text-slate-400">
                {nexusAvailable === null
                  ? "Checking which engine this client uses..."
                  : nexusAvailable
                    ? `This client's calls run on the ${REALTIME_ENGINE_LABEL}. The tone preset applies only to the classic pipeline.`
                    : `No ${REALTIME_ENGINE_LABEL} is set up for this client, so the classic pipeline is used.`}
              </p>
            </section>

            {/* Start Call Button */}
            {chatHistory.length === 0 && (
              <div className="flex justify-center">
                <button
                  onClick={startSimulatedCall}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 px-8 rounded-full shadow-[0_0_15px_rgba(16,185,129,0.4)] flex items-center gap-2 transition-all transform hover:scale-105"
                >
                  <Play className="w-5 h-5 fill-current" /> Simulate Call Connection
                </button>
              </div>
            )}

            {/* Chat History */}
            {chatHistory.length > 0 && (
              <div className="flex-1 bg-gray-50 dark:bg-slate-950 rounded-lg border border-gray-200 dark:border-slate-800 p-4 overflow-y-auto min-h-[200px] flex flex-col gap-4">
                {chatHistory.map((msg, idx) => (
                  <div key={idx} className={`flex ${msg.role === "agent" ? "justify-start" : "justify-end"}`}>
                    <div
                      className={`max-w-[80%] p-3 rounded-2xl text-sm ${
                        msg.role === "agent"
                          ? "bg-indigo-100 dark:bg-indigo-900/50 text-indigo-900 dark:text-indigo-100 rounded-tl-none border border-indigo-200 dark:border-indigo-500/20"
                          : "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-900 dark:text-emerald-100 rounded-tr-none border border-emerald-200 dark:border-emerald-500/20"
                      }`}
                    >
                      <p className="text-[10px] uppercase font-bold opacity-50 mb-1">
                        {msg.role === "agent"
                          ? engineMode === "nexus"
                            ? `AI Agent (${REALTIME_ENGINE_LABEL})`
                            : "AI Agent (TTS)"
                          : engineMode === "nexus"
                            ? "You"
                            : "You (STT)"}
                      </p>
                      {msg.text}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-gray-200 dark:border-slate-800 pt-4">
              <div className="text-sm text-gray-500 dark:text-slate-400">Status:</div>
              <span
                className={`text-xs px-3 py-1 rounded-full border font-mono font-medium shadow-sm transition-colors ${
                  status.includes("Error")
                    ? "bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 border-red-200 dark:border-red-700/50"
                    : "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-700/50"
                }`}
              >
                {status}
              </span>
            </div>

            {/* Mic Controls */}
            {chatHistory.length > 0 && (
              <div className="flex justify-center pb-2">
                {!isRecording ? (
                  <button
                    onClick={startRecording}
                    className="flex items-center gap-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white px-8 py-4 rounded-full font-bold transition-all shadow-[0_0_20px_rgba(79,70,229,0.3)] hover:shadow-[0_0_25px_rgba(79,70,229,0.5)] transform hover:-translate-y-0.5"
                  >
                    <Mic className="w-5 h-5" /> Reply to Agent
                  </button>
                ) : (
                  <button
                    onClick={stopRecording}
                    className="flex items-center gap-3 bg-gradient-to-r from-red-600 to-pink-600 hover:from-red-500 hover:to-pink-500 text-white px-8 py-4 rounded-full font-bold transition-all animate-pulse shadow-[0_0_20px_rgba(220,38,38,0.4)]"
                  >
                    <Square className="w-5 h-5 fill-current" /> Stop & Send
                  </button>
                )}
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
