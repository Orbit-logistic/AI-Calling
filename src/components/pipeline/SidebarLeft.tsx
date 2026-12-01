'use client';

import React from 'react';
import {
  FileText,
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  MessageCircle,
  Bot,
  Mail,
  Users,
  Settings,
  Zap,
  Clock,
  Activity,
  ShieldCheck,
} from 'lucide-react';

const NODE_TYPES = [
  {
    category: 'TRIGGERS',
    items: [
      {
        type: 'custom',
        data: {
          label: 'Inbound Voice Call',
          roleType: 'inbound_trigger',
          icon: 'inbound',
          color: 'blue',
          type: 'trigger',
          layout: 'vertical',
          sublabel: 'Answers customer calls on your voice line',
        },
      },
      {
        type: 'custom',
        data: {
          label: 'Outbound Campaign',
          roleType: 'outbound_trigger',
          icon: 'outbound',
          color: 'green',
          type: 'trigger',
          layout: 'vertical',
          sublabel: 'Initiates automated customer calls',
        },
      },
    ],
  },
  {
    category: 'VOICE AI & ROUTING',
    items: [
      {
        type: 'custom',
        data: {
          label: 'AI Voice Agent',
          roleType: 'ai_agent',
          icon: 'ai',
          color: 'purple',
          layout: 'horizontal',
          sublabel: 'Greets caller & answers using Knowledge Base',
          hasToggle: true,
          toggleLabel: 'Knowledge Base RAG',
          toggleEnabled: true,
          language: 'ne-NP',
          greeting: 'नमस्ते, म तपाईंलाई कसरी सहयोग गर्न सक्छु?',
          systemPrompt: 'Answer politely, clearly, and concisely based on organization instructions.',
        },
      },
      {
        type: 'custom',
        data: {
          label: 'Condition (If/Else)',
          roleType: 'condition',
          icon: 'logic',
          layout: 'horizontal',
          sublabel: 'Branch by caller intent or request',
          conditionRule: 'Caller requests human support',
        },
      },
      {
        type: 'custom',
        data: {
          label: 'Transfer to Staff',
          roleType: 'transfer',
          icon: 'prospect',
          color: 'orange',
          layout: 'horizontal',
          sublabel: 'Route caller to staff extension',
          targetExtension: '100',
        },
      },
      {
        type: 'custom',
        data: {
          label: 'Hold / Pause',
          roleType: 'delay',
          icon: 'delay',
          layout: 'horizontal',
          sublabel: 'Brief wait before next step',
          duration: 3,
          unit: 'Seconds',
        },
      },
    ],
  },
  {
    category: 'POST-CALL & RESULTS',
    items: [
      {
        type: 'custom',
        data: {
          label: 'Make AI Call',
          roleType: 'outbound_call',
          icon: 'phone',
          color: 'blue',
          layout: 'horizontal',
          sublabel: 'Place outbound AI follow-up call',
          script: '',
        },
      },
      {
        type: 'custom',
        data: {
          label: 'WhatsApp Follow-up',
          roleType: 'whatsapp',
          icon: 'whatsapp',
          color: 'green',
          layout: 'horizontal',
          sublabel: 'Send call summary or confirmation',
          templateName: 'Call Summary Follow-up',
        },
      },
      {
        type: 'custom',
        data: {
          label: 'Email Notification',
          roleType: 'email',
          icon: 'email',
          layout: 'horizontal',
          sublabel: 'Notify team with call transcript',
        },
      },
      {
        type: 'custom',
        data: {
          label: 'Save Call Outcome',
          roleType: 'crm_log',
          icon: 'action',
          type: 'end',
          layout: 'horizontal',
          sublabel: 'Record summary & transcript to CRM',
          outcomeTag: 'Resolved by AI',
        },
      },
    ],
  },
];

interface SidebarLeftProps {
  onResourceClick?: (id: string) => void;
  counts?: {
    agents: number;
    knowledgeBases: number;
    totalCalls: number;
    isServiceReady: boolean;
  };
}

export function SidebarLeft({ onResourceClick, counts }: SidebarLeftProps) {
  const [activeTab, setActiveTab] = React.useState<'workflow' | 'resources'>('workflow');

  const onDragStart = (event: React.DragEvent, nodeType: string, nodeData: Record<string, unknown>) => {
    event.dataTransfer.setData('application/reactflow', nodeType);
    event.dataTransfer.setData('application/reactflow-data', JSON.stringify(nodeData));
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <div className="w-80 glass-sidebar-purple p-5 flex flex-col gap-6 overflow-y-auto z-10 shadow-2xl">
      {/* Top Tabs */}
      <div className="flex items-center p-1 bg-white/10 rounded-full border border-white/5 flex-shrink-0">
        <button
          onClick={() => setActiveTab('workflow')}
          className={`flex-1 py-2 px-4 rounded-full text-sm font-semibold transition-all text-center ${
            activeTab === 'workflow'
              ? 'bg-white/20 text-white shadow-sm'
              : 'text-white/60 hover:text-white'
          }`}
        >
          Call Flow
        </button>
        <button
          onClick={() => setActiveTab('resources')}
          className={`flex-1 py-2 px-4 rounded-full text-sm font-semibold transition-all text-center ${
            activeTab === 'resources'
              ? 'bg-white/20 text-white shadow-sm'
              : 'text-white/60 hover:text-white'
          }`}
        >
          Resources
        </button>
      </div>

      {activeTab === 'workflow' ? (
        <div className="flex-1 flex flex-col gap-7 pb-4">
          {NODE_TYPES.map((group, i) => (
            <div key={i}>
              <h3 className="text-[11px] font-bold text-white/50 uppercase tracking-widest mb-3.5 flex items-center gap-2">
                {group.category}
              </h3>
              <div className="grid grid-cols-2 gap-3">
                {group.items.map((item, j) => (
                  <div
                    key={j}
                    draggable
                    onDragStart={(e) => onDragStart(e, item.type, item.data)}
                    className="flex flex-col items-center justify-center p-3.5 h-26 bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/25 rounded-2xl cursor-grab active:cursor-grabbing transition-all shadow-sm hover:shadow-md group"
                  >
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-2 text-white/75 group-hover:text-white group-hover:scale-110 transition-all">
                      {item.data.icon === 'inbound' && <PhoneIncoming className="w-5 h-5" strokeWidth={1.6} />}
                      {item.data.icon === 'outbound' && <PhoneOutgoing className="w-5 h-5" strokeWidth={1.6} />}
                      {item.data.icon === 'phone' && <Phone className="w-5 h-5" strokeWidth={1.6} />}
                      {item.data.icon === 'whatsapp' && <MessageCircle className="w-5 h-5" strokeWidth={1.6} />}
                      {item.data.icon === 'email' && <Mail className="w-5 h-5" strokeWidth={1.6} />}
                      {item.data.icon === 'ai' && <Bot className="w-5 h-5" strokeWidth={1.6} />}
                      {item.data.icon === 'action' && <Zap className="w-5 h-5" strokeWidth={1.6} />}
                      {item.data.icon === 'delay' && <Clock className="w-5 h-5" strokeWidth={1.6} />}
                      {item.data.icon === 'logic' && <Settings className="w-5 h-5" strokeWidth={1.6} />}
                      {item.data.icon === 'prospect' && <Users className="w-5 h-5" strokeWidth={1.6} />}
                    </div>
                    <div className="text-xs font-medium text-white/85 group-hover:text-white text-center leading-tight">
                      {item.data.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex-1 flex flex-col gap-4 pb-4">
          <div
            onClick={() => onResourceClick?.('prompts')}
            className="p-4 bg-white/5 border border-white/10 rounded-2xl hover:bg-white/10 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-indigo-500/20 text-indigo-400 rounded-lg">
                  <Bot className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-white group-hover:text-indigo-300 transition-colors">
                  AI Scripts &amp; Greetings
                </h3>
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/10 text-white/70">
                {counts?.agents ?? 0}
              </span>
            </div>
            <p className="text-xs text-white/55 leading-relaxed">
              Manage your organization&apos;s call greetings, assistant persona, and response scripts.
            </p>
          </div>

          <div
            onClick={() => onResourceClick?.('knowledge')}
            className="p-4 bg-white/5 border border-white/10 rounded-2xl hover:bg-white/10 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-orange-500/20 text-orange-400 rounded-lg">
                  <FileText className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-white group-hover:text-orange-300 transition-colors">
                  Knowledge Base
                </h3>
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/10 text-white/70">
                {counts?.knowledgeBases ?? 0}
              </span>
            </div>
            <p className="text-xs text-white/55 leading-relaxed">
              Add FAQs, office hours, and service details referenced automatically during live calls.
            </p>
          </div>

          <div
            onClick={() => onResourceClick?.('service')}
            className="p-4 bg-white/5 border border-white/10 rounded-2xl hover:bg-white/10 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-lg">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-white group-hover:text-emerald-300 transition-colors">
                  Voice Service Status
                </h3>
              </div>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                  counts?.isServiceReady
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {counts?.isServiceReady ? 'Ready' : 'Pending'}
              </span>
            </div>
            <p className="text-xs text-white/55 leading-relaxed">
              View your assigned public phone numbers, channel capacity, and service readiness.
            </p>
          </div>

          <div
            onClick={() => onResourceClick?.('results')}
            className="p-4 bg-white/5 border border-white/10 rounded-2xl hover:bg-white/10 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-sky-500/20 text-sky-400 rounded-lg">
                  <Activity className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-white group-hover:text-sky-300 transition-colors">
                  Recent Call Results
                </h3>
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/10 text-white/70">
                {counts?.totalCalls ?? 0}
              </span>
            </div>
            <p className="text-xs text-white/55 leading-relaxed">
              Inspect recent call outcomes, call durations, and AI conversation summaries.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
