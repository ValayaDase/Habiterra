'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowRight, Bot, Loader2, Send, Sparkles } from 'lucide-react';
import { aiApi, extractApiError } from '@/lib/api';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  suggestions?: string[];
  source?: 'gemini' | 'fallback';
}

const QUICK_PROMPTS = [
  'What should I prioritize today?',
  'Help me recover gently after missing a few days',
  'Suggest a balanced 1-hour study plan for tonight',
];

export default function MentorPage() {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content:
        'Hello! I’m your HABITERRA Accountability Mentor. I can see your real pending tasks, recent focus blocks, and island energy — ask me what to prioritize next or how to bounce back gently.',
    },
  ]);

  const recsQuery = useQuery({
    queryKey: ['ai-recommendations'],
    queryFn: aiApi.recommendations,
  });

  const chatMutation = useMutation({
    mutationFn: (text: string) =>
      aiApi.chat({
        message: text,
        history: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
      }),
    onSuccess: (res) => {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply,
          suggestions: res.suggestions,
          source: res.source,
        },
      ]);
    },
    onError: (err) => {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: extractApiError(err, 'Unable to reach mentor right now.'),
        },
      ]);
    },
  });

  const sendMessage = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || chatMutation.isPending) return;
    setMessages((prev) => [...prev, { role: 'user', content: trimmed }]);
    setInput('');
    chatMutation.mutate(trimmed);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Chat Area */}
      <div className="lg:col-span-8 habiterra-panel flex flex-col h-[72vh] min-h-[520px] overflow-hidden">
        <div className="border-b border-[#D6BFA5]/50 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#244B3C] text-[#FFFDF9]">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-bold text-[#244B3C]">AI Accountability Mentor</h2>
              <p className="text-xs text-[#907B67]">
                Reads your real HABITERRA context · Advisory only (never alters coins)
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#244B3C] text-[#FFFDF9]'
                    : 'bg-[#F7F1E8] text-[#594536] border border-[#D6BFA5]/50'
                }`}
              >
                <p className="whitespace-pre-line">{msg.content}</p>
                {msg.suggestions && msg.suggestions.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {msg.suggestions.map((s) => (
                      <button
                        key={s}
                        onClick={() => sendMessage(s)}
                        className="rounded-full bg-[#FFFDF9] border border-[#D6BFA5]/60 px-3 py-1 text-[11px] font-semibold text-[#244B3C] hover:bg-[#A8B9A0]/20 cursor-pointer"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {chatMutation.isPending && (
            <div className="flex items-center gap-2 text-xs text-[#907B67]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Reflecting on your study rhythm...
            </div>
          )}
        </div>

        <div className="border-t border-[#D6BFA5]/50 p-4 space-y-2.5 bg-[#FFFDF9]">
          <div className="flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((p) => (
              <button
                key={p}
                onClick={() => sendMessage(p)}
                className="rounded-full bg-[#F7F1E8] px-3 py-1 text-xs font-semibold text-[#594536] hover:bg-[#D6BFA5]/30 cursor-pointer"
              >
                {p}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask for study prioritization, focus tips, or gentle recovery..."
              className="flex-1 rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-3 text-sm focus:border-[#244B3C] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || chatMutation.isPending}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#244B3C] px-5 py-3 text-sm font-semibold text-[#FFFDF9] hover:bg-[#19392E] disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>

      {/* Daily Recommendations Sidebar */}
      <div className="lg:col-span-4 space-y-4">
        <div className="habiterra-panel p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#244B3C]" />
            <h3 className="font-bold text-[#244B3C]">Live Context Recommendations</h3>
          </div>

          {recsQuery.isLoading ? (
            <Loader2 className="h-5 w-5 animate-spin text-[#244B3C]" />
          ) : (
            <div className="space-y-3">
              {(recsQuery.data?.recommendations || []).map((rec) => (
                <div key={rec.id} className="rounded-2xl bg-[#F7F1E8] p-4 space-y-2">
                  <h4 className="text-sm font-bold text-[#244B3C]">{rec.title}</h4>
                  <p className="text-xs text-[#594536]">{rec.reason}</p>
                  <Link
                    href={rec.actionHref}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#244B3C] hover:underline"
                  >
                    {rec.actionLabel}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
