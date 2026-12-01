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

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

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

    const audioArrayBuffer = await ttsRes.arrayBuffer();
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

  const startSimulatedCall = async () => {
    const displayGreeting = normalizeSpeechText(greeting);
    setChatHistory([{ role: "agent", text: displayGreeting || greeting }]);
    setStatus("Agent is speaking greeting (TTS)...");
    try {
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
                        {msg.role === "agent" ? "AI Agent (TTS)" : "You (STT)"}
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
