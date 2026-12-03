import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  FileText,
  Image as ImageIcon,
  Menu,
  MessageSquarePlus,
  Paperclip,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
  Download,
} from 'lucide-react';
import type { PosterCopy, PosterFormat } from '../lib/posterRenderer';
import { renderAcademicChartSvg, renderAcademicMarkdown, splitAcademicContent } from '../lib/academicDocument';

export interface PendingChatAttachment {
  file: File;
  previewUrl: string;
}

export interface ChatMessageAttachment {
  name: string;
  type: string;
}

export interface AIChatMessage {
  role: 'user' | 'assistant';
  content: string;
  mode?: AssistantMode;
  attachments?: ChatMessageAttachment[];
  generatedImageUrl?: string;
  generatedImagePath?: string;
  rawImagePath?: string;
  designFormat?: PosterFormat;
  posterCopy?: PosterCopy;
  visualTitle?: string;
}

export type AssistantMode = 'chat' | 'assignment' | 'poster';

export interface SavedChatConversation {
  id: string;
  title: string;
  updated_at: string;
}

interface AIChatInterfaceProps {
  messages: AIChatMessage[];
  input: string;
  onInputChange: (value: string) => void;
  onSend: () => void;
  loading: boolean;
  mode: AssistantMode;
  onModeChange: (mode: AssistantMode) => void;
  attachments: PendingChatAttachment[];
  onAttach: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveAttachment: (index: number) => void;
  onNewChat: () => void;
  onOpenHistory: () => void;
  onOpenClasses: () => void;
  savedConversations: SavedChatConversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => Promise<boolean>;
  onDeleteConversation: (id: string) => void;
  onEditPoster: (messageIndex: number, copy: PosterCopy) => Promise<boolean>;
  onDeletePoster: (messageIndex: number) => void;
  onDownloadPoster: (message: AIChatMessage) => void;
  onExportDocument: (message: AIChatMessage, format: 'doc' | 'pdf') => void;
  posterSavingIndex: number | null;
  assignmentTitle: string;
}

const starters: Array<{ label: string; prompt: string; mode: AssistantMode; icon: typeof FileText }> = [
  { label: 'Write an assignment', prompt: 'Write a detailed assignment about ', mode: 'assignment', icon: FileText },
  { label: 'Explain a concept', prompt: 'Explain this concept clearly: ', mode: 'chat', icon: Sparkles },
  { label: 'Design a flyer or poster', prompt: 'Create a professional visual advert for [product or service], aimed at [audience]. Highlight [specific benefit or offer], use [brand and preferred colors], and include the call to action [desired action].', mode: 'poster', icon: ImageIcon },
  { label: 'Create an infographic', prompt: 'Create an educational infographic about ', mode: 'poster', icon: BookOpen },
];

export default function AIChatInterface({
  messages,
  input,
  onInputChange,
  onSend,
  loading,
  mode,
  onModeChange,
  attachments,
  onAttach,
  onRemoveAttachment,
  onNewChat,
  onOpenHistory,
  onOpenClasses,
  savedConversations,
  activeConversationId,
  onSelectConversation,
  onRenameConversation,
  onDeleteConversation,
  onEditPoster,
  onDeletePoster,
  onDownloadPoster,
  onExportDocument,
  posterSavingIndex,
  assignmentTitle,
}: AIChatInterfaceProps) {
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(min-width: 1024px)').matches
  );
  const [renamingChatId, setRenamingChatId] = useState<string | null>(null);
  const [renamingChatTitle, setRenamingChatTitle] = useState('');
  const [editingPosterIndex, setEditingPosterIndex] = useState<number | null>(null);
  const [posterDraft, setPosterDraft] = useState<PosterCopy | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const desktopViewport = window.matchMedia('(min-width: 1024px)');
    const syncSidebarWithViewport = () => setSidebarOpen(desktopViewport.matches);
    syncSidebarWithViewport();
    desktopViewport.addEventListener('change', syncSidebarWithViewport);
    return () => desktopViewport.removeEventListener('change', syncSidebarWithViewport);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const selectStarter = (starter: typeof starters[number]) => {
    onModeChange(starter.mode);
    onInputChange(starter.prompt);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!loading && input.trim()) onSend();
  };

  const sidebar = (
    <aside className="vindi-edu-ai-sidebar flex w-full shrink-0 flex-col bg-[#202123] p-3 text-slate-100 lg:w-[260px]">
      <button
        type="button"
        onClick={onNewChat}
        className="vindi-edu-ai-new-chat flex w-full items-center gap-3 rounded-lg border border-white/15 px-3 py-3 text-left text-sm transition hover:bg-white/10"
      >
        <MessageSquarePlus className="h-4 w-4" />
        <span className="flex-1 font-medium">New chat</span>
        <Plus className="h-4 w-4 text-slate-400" />
      </button>

      <div className="vindi-edu-ai-sidebar-scroll">
        <nav className="mt-4 space-y-1">
          <button type="button" onClick={onOpenHistory} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-slate-300 transition hover:bg-white/10 hover:text-white">
            <FileText className="h-4 w-4" />
            Document history
          </button>
          <button type="button" onClick={onOpenClasses} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-slate-300 transition hover:bg-white/10 hover:text-white">
            <BookOpen className="h-4 w-4" />
            My classes
          </button>
        </nav>

        <div className="mt-6 border-t border-white/10 pt-4">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">Saved conversations</p>
          <div className="mt-2 space-y-1">
            {savedConversations.length ? savedConversations.map((conversation) => (
              <div key={conversation.id} className={`group rounded-lg ${activeConversationId === conversation.id ? 'bg-white/10' : 'hover:bg-white/[0.06]'}`}>
                {renamingChatId === conversation.id ? (
                  <form
                    className="flex items-center gap-1 p-1.5"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      if (await onRenameConversation(conversation.id, renamingChatTitle)) setRenamingChatId(null);
                    }}
                  >
                    <input autoFocus value={renamingChatTitle} onChange={(event) => setRenamingChatTitle(event.target.value)} aria-label="Conversation name" className="min-w-0 flex-1 rounded bg-[#343541] px-2 py-1.5 text-xs text-white outline-none focus:ring-1 focus:ring-violet-400" />
                    <button type="submit" aria-label="Save conversation name" className="rounded p-1.5 text-emerald-300 hover:bg-white/10">✓</button>
                    <button type="button" aria-label="Cancel rename" onClick={() => setRenamingChatId(null)} className="rounded p-1.5 text-slate-400 hover:bg-white/10"><X className="h-3.5 w-3.5" /></button>
                  </form>
                ) : (
                  <div className="flex items-center gap-1 px-2 py-1">
                    <button type="button" onClick={() => onSelectConversation(conversation.id)} className="min-w-0 flex-1 truncate py-1.5 text-left text-xs text-slate-300 hover:text-white" title={conversation.title}>
                      {conversation.title}
                    </button>
                    <button type="button" aria-label={`Rename ${conversation.title}`} onClick={() => { setRenamingChatId(conversation.id); setRenamingChatTitle(conversation.title); }} className="rounded p-1.5 text-slate-500 opacity-0 transition hover:bg-white/10 hover:text-white group-hover:opacity-100 focus:opacity-100">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" aria-label={`Delete ${conversation.title}`} onClick={() => onDeleteConversation(conversation.id)} className="rounded p-1.5 text-slate-500 opacity-0 transition hover:bg-red-500/15 hover:text-red-300 group-hover:opacity-100 focus:opacity-100">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )) : (
              <p className="px-3 py-2 text-xs text-slate-500">Your conversations will appear here.</p>
            )}
          </div>
        </div>

        <div className="mt-7 border-t border-white/10 pt-4">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">Your workspace</p>
          <div className="mt-2 truncate rounded-lg bg-white/[0.06] px-3 py-2.5 text-sm text-slate-300">
            {assignmentTitle || 'Start a new document'}
          </div>
        </div>
      </div>

      <div className="vindi-edu-ai-sidebar-footer mt-auto rounded-xl border border-white/10 bg-white/[0.04] p-3">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-violet-500/20 text-violet-300"><Sparkles className="h-4 w-4" /></span>
          Vindi AI
        </div>
        <p className="mt-2 text-xs leading-5 text-slate-400">Draft, study, and create visual ideas in one place.</p>
      </div>
    </aside>
  );

  return (
    <section className="vindi-edu-ai-chat relative flex w-full flex-col items-start rounded-2xl border border-slate-700 bg-[#343541] text-slate-100 shadow-xl lg:flex-row">
      {sidebarOpen && sidebar}

      <div className="vindi-edu-ai-chat-main flex w-full min-w-0 flex-1 flex-col">
        <header className="vindi-edu-ai-chat-header flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((open) => !open)}
              className="rounded-lg p-2 text-slate-300 hover:bg-white/10"
              aria-label={sidebarOpen ? 'Collapse navigation' : 'Expand navigation'}
              aria-expanded={sidebarOpen}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">Vindi AI <span className="font-normal text-slate-400">/ Research &amp; document studio</span></p>
            </div>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col">
          <div className="vindi-edu-ai-chat-scroll">
            {messages.length === 0 ? (
              <div className="vindi-edu-ai-empty-state mx-auto flex max-w-3xl flex-col justify-center px-5 py-12 sm:px-8">
                <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl border border-violet-300/20 bg-violet-400/10 text-violet-200">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h1 className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">What would you like to work on?</h1>
                <p className="mx-auto mt-3 max-w-xl text-center text-sm leading-6 text-slate-400">Enter any topic or module to develop research, assignments, worked solutions, reports, and visual content.</p>
                <div className="mt-8 grid gap-3 sm:grid-cols-2">
                  {starters.map(({ label, prompt, mode: starterMode, icon: Icon }) => (
                    <button key={label} type="button" onClick={() => selectStarter({ label, prompt, mode: starterMode, icon: Icon })} className="vindi-edu-ai-starter group flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.035] p-4 text-left transition hover:border-violet-300/30 hover:bg-white/[0.07]">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-violet-500/10 text-violet-200"><Icon className="h-4 w-4" /></span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-slate-100">{label}</span>
                        <span className="mt-1 block text-xs text-slate-400">{label === 'Design a poster' || label === 'Create an infographic' ? 'Generate a polished visual concept' : 'Start with a prompt and refine it together'}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-4xl py-5">
                {messages.map((message, index) => (
                  <article key={`${message.role}-${index}`} className={`vindi-edu-ai-message px-5 py-6 sm:px-8 ${message.role === 'assistant' ? 'is-assistant bg-[#444654]' : 'is-user'}`}>
                    <div className="mx-auto flex max-w-3xl gap-4">
                      <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${message.role === 'assistant' ? 'bg-violet-500 text-white' : 'bg-slate-600 text-slate-100'}`}>
                        {message.role === 'assistant' ? <Sparkles className="h-4 w-4" /> : <span className="text-xs font-semibold">YOU</span>}
                      </div>
                      <div className="min-w-0 flex-1 pt-1">
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{message.role === 'assistant' ? 'Vindi AI' : 'You'}</p>
                        {message.content && (
                          <div className="space-y-4 break-words text-sm leading-7 text-slate-100 [&_h1]:mb-3 [&_h1]:mt-6 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:mt-5 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mb-2 [&_h3]:mt-4 [&_h3]:text-lg [&_h3]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_p]:my-2 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-white/10 [&_td]:p-2 [&_th]:border [&_th]:border-white/10 [&_th]:bg-white/5 [&_th]:p-2 [&_th]:text-left">
                            {splitAcademicContent(message.content).map((part, partIndex) => part.type === 'text' ? (
                              <div key={`text-${partIndex}`} dangerouslySetInnerHTML={{ __html: renderAcademicMarkdown(part.content) }} />
                            ) : (
                              <figure key={`chart-${partIndex}`} className="overflow-hidden rounded-xl border border-white/10 bg-white p-3 text-slate-800">
                                <div dangerouslySetInnerHTML={{ __html: renderAcademicChartSvg(part.chart) }} />
                                <figcaption className="mt-1 text-center text-xs text-slate-500">{part.chart.title}</figcaption>
                                <table className="mt-3 w-full text-xs">
                                  <thead><tr><th>Category</th><th>Value</th></tr></thead>
                                  <tbody>{part.chart.data.map((point) => <tr key={`${point.label}-${point.value}`}><td>{point.label}</td><td>{point.value}</td></tr>)}</tbody>
                                </table>
                              </figure>
                            ))}
                          </div>
                        )}
                        {message.role === 'assistant' && message.content && (
                          <div className="mt-4 flex flex-wrap items-center gap-2">
                            <span className="mr-1 text-[11px] text-slate-500">Export:</span>
                            <button type="button" onClick={() => onExportDocument(message, 'doc')} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-300 transition hover:bg-white/10 hover:text-white">
                              <Download className="h-3.5 w-3.5" /> Word document
                            </button>
                            <button type="button" onClick={() => onExportDocument(message, 'pdf')} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-300 transition hover:bg-white/10 hover:text-white">
                              <Download className="h-3.5 w-3.5" /> PDF
                            </button>
                          </div>
                        )}
                        {!!message.attachments?.length && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {message.attachments.map((file, fileIndex) => (
                              <span key={`${file.name}-${fileIndex}`} className="inline-flex max-w-full items-center gap-2 rounded-lg border border-white/10 bg-black/10 px-3 py-2 text-xs text-slate-300">
                                {file.type.startsWith('image/') ? <ImageIcon className="h-4 w-4 shrink-0 text-violet-300" /> : <FileText className="h-4 w-4 shrink-0 text-violet-300" />}
                                <span className="truncate">{file.name}</span>
                              </span>
                            ))}
                          </div>
                        )}
                        {message.generatedImageUrl && (
                          <div className="mt-4 max-w-2xl overflow-hidden rounded-2xl border border-white/10 bg-[#202123] shadow-xl">
                            <img
                              src={message.generatedImageUrl}
                              alt={message.visualTitle || 'AI-generated professional poster or advertisement'}
                              className={`w-full object-contain ${message.designFormat === 'landscape' ? 'aspect-video' : message.designFormat === 'square' ? 'aspect-square' : 'aspect-[4/5]'}`}
                            />
                            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-slate-400">
                              <span>Finished design · saved to your conversations</span>
                              <div className="flex items-center gap-3">
                                <button type="button" onClick={() => onDownloadPoster(message)} className="font-medium text-violet-300 hover:text-violet-200">Download</button>
                                {message.posterCopy && message.rawImagePath && (
                                  <button
                                    type="button"
                                    onClick={() => { setEditingPosterIndex(index); setPosterDraft({ ...message.posterCopy! }); }}
                                    className="font-medium text-violet-300 hover:text-violet-200"
                                  >
                                    Edit design
                                  </button>
                                )}
                                {message.generatedImagePath && (
                                  <button type="button" onClick={() => onDeletePoster(index)} className="font-medium text-red-300 hover:text-red-200">
                                    Delete design
                                  </button>
                                )}
                              </div>
                            </div>
                            {editingPosterIndex === index && posterDraft && (
                              <form
                                className="space-y-3 border-t border-white/10 p-4"
                                onSubmit={async (event) => {
                                  event.preventDefault();
                                  if (await onEditPoster(index, posterDraft)) {
                                    setEditingPosterIndex(null);
                                    setPosterDraft(null);
                                  }
                                }}
                              >
                                {([
                                  ['eyebrow', 'Campaign label'],
                                  ['headline', 'Headline'],
                                  ['subheadline', 'Subheadline'],
                                  ['body', 'Supporting text'],
                                  ['callToAction', 'Call to action'],
                                  ['eventDetails', 'Event details'],
                                  ['footer', 'Footer'],
                                  ['brandName', 'Brand name'],
                                  ['accentColor', 'Accent color (hex)'],
                                ] as const).map(([field, label]) => (
                                  <label key={field} className="block text-xs text-slate-400">
                                    {label}
                                    {field === 'body' ? (
                                      <textarea value={posterDraft[field] || ''} onChange={(event) => setPosterDraft({ ...posterDraft, [field]: event.target.value })} rows={2} className="mt-1 w-full resize-y rounded-lg border border-white/10 bg-[#343541] px-3 py-2 text-sm text-white outline-none focus:border-violet-400" />
                                    ) : (
                                      <input value={posterDraft[field] || ''} onChange={(event) => setPosterDraft({ ...posterDraft, [field]: event.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-[#343541] px-3 py-2 text-sm text-white outline-none focus:border-violet-400" />
                                    )}
                                  </label>
                                ))}
                                <label className="block text-xs text-slate-400">
                                  Layout style
                                  <select value={posterDraft.layoutStyle || 'event'} onChange={(event) => {
                                    const value = event.currentTarget.value;
                                    setPosterDraft({ ...posterDraft, layoutStyle: value === 'features' || value === 'process' ? value : 'event' });
                                  }} className="mt-1 w-full rounded-lg border border-white/10 bg-[#343541] px-3 py-2 text-sm text-white outline-none focus:border-violet-400">
                                    <option value="features">Feature cards</option>
                                    <option value="process">Numbered steps</option>
                                    <option value="event">Event</option>
                                  </select>
                                </label>
                                <label className="block text-xs text-slate-400">
                                  Color theme
                                  <select value={posterDraft.colorMode || 'dark'} onChange={(event) => setPosterDraft({ ...posterDraft, colorMode: event.currentTarget.value === 'light' ? 'light' : 'dark' })} className="mt-1 w-full rounded-lg border border-white/10 bg-[#343541] px-3 py-2 text-sm text-white outline-none focus:border-violet-400">
                                    <option value="dark">Dark</option>
                                    <option value="light">Light</option>
                                  </select>
                                </label>
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between text-xs text-slate-400">
                                    <span>Highlights</span>
                                    {(posterDraft.highlights?.length || 0) < 4 && (
                                      <button type="button" onClick={() => setPosterDraft({ ...posterDraft, highlights: [...(posterDraft.highlights || []), { title: '', detail: '' }] })} className="font-medium text-violet-300 hover:text-violet-200">
                                        Add highlight
                                      </button>
                                    )}
                                  </div>
                                  {(posterDraft.highlights || []).map((highlight, highlightIndex) => (
                                    <div key={highlightIndex} className="grid gap-2 rounded-lg border border-white/10 p-2 sm:grid-cols-2">
                                      <input
                                        aria-label={`Highlight ${highlightIndex + 1} title`}
                                        value={highlight.title}
                                        onChange={(event) => {
                                          const highlights = [...(posterDraft.highlights || [])];
                                          highlights[highlightIndex] = { ...highlights[highlightIndex], title: event.target.value };
                                          setPosterDraft({ ...posterDraft, highlights });
                                        }}
                                        placeholder="Title"
                                        className="w-full rounded-lg border border-white/10 bg-[#343541] px-3 py-2 text-sm text-white outline-none focus:border-violet-400"
                                      />
                                      <div className="flex gap-2">
                                        <input
                                          aria-label={`Highlight ${highlightIndex + 1} detail`}
                                          value={highlight.detail}
                                          onChange={(event) => {
                                            const highlights = [...(posterDraft.highlights || [])];
                                            highlights[highlightIndex] = { ...highlights[highlightIndex], detail: event.target.value };
                                            setPosterDraft({ ...posterDraft, highlights });
                                          }}
                                          placeholder="Detail"
                                          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#343541] px-3 py-2 text-sm text-white outline-none focus:border-violet-400"
                                        />
                                        <button type="button" onClick={() => setPosterDraft({ ...posterDraft, highlights: (posterDraft.highlights || []).filter((_, itemIndex) => itemIndex !== highlightIndex) })} className="rounded-lg px-2 text-xs text-red-300 hover:bg-white/10" aria-label={`Remove highlight ${highlightIndex + 1}`}>
                                          Remove
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                                <div className="flex justify-end gap-2">
                                  <button type="button" onClick={() => { setEditingPosterIndex(null); setPosterDraft(null); }} className="rounded-lg px-3 py-2 text-xs text-slate-300 hover:bg-white/10">Cancel</button>
                                  <button type="submit" disabled={posterSavingIndex === index} className="rounded-lg bg-violet-500 px-3 py-2 text-xs font-medium text-white hover:bg-violet-400 disabled:opacity-50">
                                    {posterSavingIndex === index ? 'Saving…' : 'Save design'}
                                  </button>
                                </div>
                              </form>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
                {loading && (
                  <div className="vindi-edu-ai-message is-assistant bg-[#444654] px-5 py-6 sm:px-8">
                    <div className="mx-auto flex max-w-3xl items-center gap-3 text-sm text-slate-300">
                      <span className="grid h-8 w-8 place-items-center rounded-full bg-violet-500 text-white"><Sparkles className="h-4 w-4 animate-pulse" /></span>
                      {mode === 'poster' ? 'Creating your visual…' : 'Thinking…'}
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          <div className="vindi-edu-ai-composer-area shrink-0 px-4 pb-4 pt-3 sm:px-8">
            <div className="mx-auto max-w-3xl">
              {!!attachments.length && (
                <div className="mb-2 flex flex-wrap gap-2">
                  {attachments.map((attachment, index) => (
                    <div key={`${attachment.file.name}-${attachment.file.lastModified}`} className="relative flex max-w-[220px] items-center gap-2 rounded-xl border border-white/10 bg-[#40414f] p-2 pr-8">
                      {attachment.file.type.startsWith('image/') ? (
                        <img src={attachment.previewUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                      ) : (
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-violet-500/15 text-violet-200"><FileText className="h-5 w-5" /></span>
                      )}
                      <span className="truncate text-xs text-slate-200">{attachment.file.name}</span>
                      <button type="button" onClick={() => onRemoveAttachment(index)} aria-label={`Remove ${attachment.file.name}`} className="absolute right-1.5 top-1.5 rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-white"><X className="h-3.5 w-3.5" /></button>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={submit} className="vindi-edu-ai-composer rounded-2xl border border-white/15 bg-[#40414f] shadow-lg transition focus-within:border-white/25">
                <textarea
                  value={input}
                  onChange={(event) => onInputChange(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      if (!loading && input.trim()) onSend();
                    }
                  }}
                  rows={2}
                  placeholder={mode === 'poster' ? 'What are you promoting, who is it for, what is the key benefit, and what should viewers do next?' : mode === 'assignment' ? 'Enter your topic or module, then describe the document, level, format, and any requirements…' : 'Message Vindi AI…'}
                  className="max-h-40 min-h-[56px] w-full resize-y bg-transparent px-4 pt-4 text-sm leading-6 text-white outline-none placeholder:text-slate-400"
                  aria-label="Message Vindi AI"
                />
                <div className="flex items-center justify-between gap-2 px-3 pb-3">
                  <div className="flex items-center gap-1">
                    <input ref={fileInputRef} type="file" multiple accept=".pdf,.doc,.docx,.txt,.md,.png,.jpg,.jpeg,.webp" onChange={onAttach} className="hidden" />
                    <button type="button" onClick={() => fileInputRef.current?.click()} className="inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-slate-300 transition hover:bg-white/10 hover:text-white">
                      <Paperclip className="h-4 w-4" /><span className="hidden sm:inline">Attach files</span>
                    </button>
                    <span className="hidden h-5 w-px bg-white/10 sm:block" />
                    <select aria-label="Assistant mode" value={mode} onChange={(event) => onModeChange(event.target.value as AssistantMode)} className="max-w-28 rounded-lg border-0 bg-transparent px-1 py-2 text-xs text-slate-300 outline-none sm:hidden">
                      <option value="chat">Chat</option>
                      <option value="assignment">Assignment</option>
                      <option value="poster">Visual</option>
                    </select>
                    <div className="hidden items-center gap-1 sm:flex">
                      {([
                        { id: 'chat', label: 'Chat' },
                        { id: 'assignment', label: 'Assignment' },
                        { id: 'poster', label: 'Visual' },
                      ] as const).map((option) => (
                          <button key={option.id} type="button" onClick={() => onModeChange(option.id)} className={`rounded-lg px-2.5 py-2 text-xs transition ${mode === option.id ? 'bg-violet-500/20 text-violet-200' : 'text-slate-400 hover:bg-white/10 hover:text-white'}`}>
                            {option.id === 'assignment' ? 'Research / Document' : option.label}
                          </button>
                      ))}
                    </div>
                  </div>
                  <button type="submit" disabled={loading || !input.trim()} aria-label="Send message" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-violet-500 text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:bg-slate-600 disabled:text-slate-400">
                    <ArrowUp className="h-5 w-5" />
                  </button>
                </div>
              </form>
              <p className="mt-2 text-center text-[11px] text-slate-500">AI can make mistakes. Review generated work and cite sources before submitting.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
