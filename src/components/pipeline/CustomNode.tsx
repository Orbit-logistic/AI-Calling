import React, { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import {
  FileText,
  Phone,
  MessageCircle,
  Bot,
  Mail,
  Users,
  Settings,
  Zap,
  Clock,
  Search,
  PhoneIncoming,
  PhoneOutgoing,
} from 'lucide-react';

const iconMap: Record<string, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  source: FileText,
  phone: Phone,
  inbound: PhoneIncoming,
  outbound: PhoneOutgoing,
  whatsapp: MessageCircle,
  ai: Bot,
  email: Mail,
  prospect: Users,
  logic: Settings,
  action: Zap,
  delay: Clock,
  search: Search,
};

interface PipelineNodeData {
  label?: string;
  sublabel?: string;
  icon?: string;
  color?: string;
  type?: string;
  layout?: string;
  roleType?: string;
  hasToggle?: boolean;
  toggleLabel?: string;
  toggleEnabled?: boolean;
}

export const CustomNode = memo(({ data, selected }: { data: PipelineNodeData; selected?: boolean }) => {
  const Icon = (data.icon ? iconMap[data.icon] : undefined) || Settings;
  const isCondition = data.roleType === 'condition' || data.label === 'Condition (If/Else)';

  return (
    <div
      className={`
        relative min-w-[250px] max-w-[290px] rounded-2xl border backdrop-blur-2xl transition-all duration-200
        ${
          selected
            ? 'border-indigo-400/70 bg-slate-900/90 shadow-[0_0_28px_rgba(99,102,241,0.28)]'
            : 'border-white/20 bg-slate-900/75 hover:bg-slate-900/85 hover:border-white/35'
        }
      `}
    >
      {/* Input Handle */}
      {data.type !== 'trigger' && (
        <Handle
          type="target"
          position={Position.Top}
          className="w-3 h-3 bg-white border-2 border-slate-900 -mt-1.5"
        />
      )}

      {data.layout === 'horizontal' ? (
        <div className="p-4 flex items-center gap-3.5">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              data.color === 'blue'
                ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                : data.color === 'green'
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : data.color === 'purple'
                    ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                    : data.color === 'orange'
                      ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                      : 'bg-white/10 text-white/80 border border-white/15'
            }`}
          >
            <Icon className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <div className="flex-1 min-w-0 text-left">
            <h3 className="text-sm font-semibold text-white tracking-wide truncate">{data.label}</h3>
            {data.sublabel && <p className="text-xs text-white/60 mt-0.5 line-clamp-2">{data.sublabel}</p>}
          </div>
        </div>
      ) : (
        <div className="p-5 flex flex-col items-center gap-3">
          <div
            className={`
              w-14 h-14 rounded-2xl flex items-center justify-center shrink-0
              ${data.color === 'blue' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : ''}
              ${data.color === 'green' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : ''}
              ${data.color === 'purple' ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30' : ''}
              ${data.color === 'orange' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' : ''}
              ${!data.color ? 'bg-white/10 text-white/75 border border-white/20' : ''}
            `}
          >
            <Icon className="w-7 h-7" strokeWidth={1.6} />
          </div>

          <div className="text-center">
            <h3 className="text-[15px] font-semibold text-white tracking-wide">{data.label}</h3>
            {data.sublabel && <p className="text-xs text-white/60 mt-1 line-clamp-2">{data.sublabel}</p>}
          </div>
        </div>
      )}

      {data.hasToggle && (
        <div className="w-full flex items-center justify-between px-4 pb-3.5 border-t border-white/10 pt-2.5">
          <span className="text-xs text-white/60 font-medium">{data.toggleLabel || 'Knowledge Base'}</span>
          <div
            className={`w-8 h-4.5 rounded-full relative transition-colors ${
              data.toggleEnabled !== false ? 'bg-emerald-500' : 'bg-slate-600'
            }`}
          >
            <div
              className={`absolute top-0.5 w-3.5 h-3.5 bg-white rounded-full shadow-sm transition-all ${
                data.toggleEnabled !== false ? 'right-0.5' : 'left-0.5'
              }`}
            />
          </div>
        </div>
      )}

      {data.type !== 'end' && !isCondition && (
        <Handle
          type="source"
          position={Position.Bottom}
          className="w-3 h-3 bg-white border-2 border-slate-900 -mb-1.5"
        />
      )}

      {isCondition && (
        <>
          <Handle
            type="source"
            id="true"
            position={Position.Bottom}
            className="w-3 h-3 bg-emerald-400 border-2 border-slate-900 -mb-1.5 !left-1/3"
          />
          <Handle
            type="source"
            id="false"
            position={Position.Bottom}
            className="w-3 h-3 bg-amber-400 border-2 border-slate-900 -mb-1.5 !left-2/3"
          />
          <div className="absolute -bottom-6 w-full flex justify-between px-8 text-[10px] font-bold pointer-events-none">
            <span className="text-emerald-400/90">Yes</span>
            <span className="text-amber-400/90">No</span>
          </div>
        </>
      )}
    </div>
  );
});

CustomNode.displayName = 'CustomNode';
