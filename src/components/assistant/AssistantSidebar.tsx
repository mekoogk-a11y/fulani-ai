import React from 'react';
import {
  BookOpen,
  Brain,
  History,
  MessageSquarePlus,
  Settings2,
  X,
} from 'lucide-react';
import type { TranslationBundle } from '../../i18n';
import type { AiConversation } from '../../types/database';
import type { Locale } from '../../types/dictionary';
import { useAuth } from '../../lib/auth/AuthContext';
import { FulaniAiEmblem } from '../ui/HeritageMotifs';

interface AssistantSidebarProps {
  locale: Locale;
  t: TranslationBundle;
  open: boolean;
  onCloseMobile: () => void;
  sessionId: string;
  conversations: AiConversation[];
  learnedCount: number;
  onNewChat: () => void;
  onLoadConversation: (conv: AiConversation) => void;
  onOpenMemory: () => void;
  onOpenSettings: () => void;
  onNavigate?: (path: string) => void;
}

export function AssistantSidebar({
  locale,
  t,
  open,
  onCloseMobile,
  sessionId,
  conversations,
  learnedCount,
  onNewChat,
  onLoadConversation,
  onOpenMemory,
  onOpenSettings,
  onNavigate,
}: AssistantSidebarProps) {
  const { user, signInWithGoogle } = useAuth();
  const vs = t.assistant.voiceStudio;

  return (
    <>
      {open && (
        <div
          aria-hidden="true"
          onClick={onCloseMobile}
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
        />
      )}

      <aside
        aria-label={vs.sidebarToggle}
        className={`${
          open ? 'translate-x-0 lg:w-72' : 'ltr:-translate-x-full rtl:translate-x-full lg:w-0 lg:overflow-hidden lg:border-0'
        } fixed lg:static inset-y-0 start-0 z-40 w-72 shrink-0 flex flex-col bg-[#F4EFE6] dark:bg-[#191613] border-e border-[#E2DDD2] dark:border-[#332E28] transition-all duration-200`}
      >
        <div className="p-3.5 flex items-center justify-between gap-2 border-b border-[#E2DDD2] dark:border-[#332E28]">
          <div className="flex items-center gap-2.5 min-w-0">
            <FulaniAiEmblem className="w-7 h-7 shrink-0" />
            <span className="font-serif text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB] truncate">
              {t.brand}
            </span>
          </div>
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-md text-[#57534E] dark:text-[#C7C1B8] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 space-y-2 border-b border-[#E2DDD2] dark:border-[#332E28]">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-[#9A3412] dark:bg-[#D97706] text-white text-xs font-semibold hover:bg-[#7C2D12] dark:hover:bg-[#B45309] transition-colors"
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>{vs.newChat}</span>
          </button>

          <div className="grid grid-cols-1 gap-1.5">
            <button
              type="button"
              onClick={() => {
                onOpenMemory();
                onCloseMobile();
              }}
              className="inline-flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#1E1B18] text-xs font-medium text-[#1C1917] dark:text-[#F5F2EB] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Brain className="w-3.5 h-3.5 shrink-0 text-[#9A3412] dark:text-[#D97706]" />
                <span className="truncate">{vs.memoryDrawer}</span>
              </span>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#F4EFE6] dark:bg-[#26221E] shrink-0">
                {learnedCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenSettings();
                onCloseMobile();
              }}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#1E1B18] text-xs font-medium text-[#1C1917] dark:text-[#F5F2EB] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
            >
              <Settings2 className="w-3.5 h-3.5 shrink-0 text-[#57534E] dark:text-[#C7C1B8]" />
              <span className="truncate">{vs.settingsDrawer}</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          <div className="flex items-center gap-1.5 px-1 text-[11px] font-mono uppercase tracking-wider text-[#78716C] dark:text-[#A8A29E]">
            <History className="w-3.5 h-3.5" />
            <span>{vs.historyTitle}</span>
          </div>

          {!user?.emailVerified ? (
            <div className="rounded-xl border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#1E1B18] p-3 space-y-2">
              <p className="text-xs text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
                {vs.signInHistoryHint}
              </p>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="w-full px-3 py-1.5 rounded-lg bg-[#9A3412] dark:bg-[#D97706] text-white text-xs font-medium"
              >
                {t.auth.signIn}
              </button>
            </div>
          ) : conversations.length === 0 ? (
            <p className="px-1 text-xs text-[#78716C] dark:text-[#A8A29E]">{vs.historyEmpty}</p>
          ) : (
            <div className="space-y-1">
              {conversations.slice(0, 25).map((conv) => {
                const active = conv.sessionId === sessionId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      onLoadConversation(conv);
                      onCloseMobile();
                    }}
                    className={`w-full text-start px-3 py-2 rounded-lg text-xs transition-colors ${
                      active
                        ? 'bg-white dark:bg-[#26221E] border border-[#9A3412]/50 dark:border-[#D97706]/50 text-[#1C1917] dark:text-[#F5F2EB] font-medium'
                        : 'text-[#57534E] dark:text-[#C7C1B8] hover:bg-white/70 dark:hover:bg-[#1E1B18]'
                    }`}
                  >
                    <p className="truncate">{conv.title || conv.sessionId}</p>
                    <p className="text-[10px] font-mono text-[#78716C] dark:text-[#A8A29E] truncate">
                      {conv.dialectId} · {conv.turnCount}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-3 border-t border-[#E2DDD2] dark:border-[#332E28] flex flex-wrap gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => onNavigate?.(`/${locale}/dictionary`)}
            className="inline-flex items-center gap-1 text-[#57534E] dark:text-[#C7C1B8] hover:text-[#9A3412] dark:hover:text-[#D97706]"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{t.nav.dictionary}</span>
          </button>
          <span className="text-[#D6CEBE] dark:text-[#332E28]">·</span>
          <button
            type="button"
            onClick={() => onNavigate?.(`/${locale}/dialects`)}
            className="text-[#57534E] dark:text-[#C7C1B8] hover:text-[#9A3412] dark:hover:text-[#D97706]"
          >
            {t.nav.dialects}
          </button>
          <span className="text-[#D6CEBE] dark:text-[#332E28]">·</span>
          <button
            type="button"
            onClick={() => onNavigate?.('/dashboard/governance')}
            className="text-[#57534E] dark:text-[#C7C1B8] hover:text-[#9A3412] dark:hover:text-[#D97706]"
          >
            {t.nav.dashboard}
          </button>
        </div>
      </aside>
    </>
  );
}
