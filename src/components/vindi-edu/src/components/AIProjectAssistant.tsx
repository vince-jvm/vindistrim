import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { generateContent } from '../lib/openai';
import { extractTextFromFile } from '@/lib/document-text-extractor';
import { useAuth } from '../contexts/AuthContext';
import { buildPrompt } from '../lib/assignmentPromptLibrary';
import { exportAcademicDocument, type AcademicDocumentImage } from '../lib/academicDocument';
import { deleteStudioAsset, deleteStudioProject, generateStudioAsset, getStudioAssetUrl, getStudioProjects, saveGeneratedStudioAsset, saveStudioProject, type StudioProject } from '@/services/marketingStudio';
import { createVindiStreamServicesDesign, getVisualRequestDetails, parsePosterDesign, renderProfessionalPoster, type PosterCopy, type PosterDesign, type PosterFormat } from '../lib/posterRenderer';
import { buildVindiStreamInternalContext, getVindiStreamBrandName } from '../lib/vindiStreamKnowledge';
import AIChatInterface, { type AIChatMessage, type AssistantMode, type PendingChatAttachment, type SavedChatConversation } from './AIChatInterface';
import {
  Sparkles,
  Send,
  Trash2,
  Save,
  RotateCcw,
  BookOpen,
  History,
  ArrowRight,
  Loader2,
  AlertCircle,
  CheckCircle,
  Clock,
  Copy,
  Share2,
  Upload,
  FileText,
  PanelLeft,
  PanelRight,
  Sun,
  Moon,
  Monitor,
} from 'lucide-react';
import { useTheme } from '@/components/theme-provider';
import { useBrandingSettings } from '@/lib/branding';

interface AssignmentRecord {
  id: string;
  title: string;
  assignment_type: string;
  subject: string;
  content: string;
  follow_ups: string[];
  created_at: string;
}

interface AssignmentSection {
  id: string;
  assignment_id: string;
  title: string;
  order: number;
  content: string;
  word_count: number;
  token_count: number;
  updated_at: string;
}

interface VersionRecord {
  id: string;
  version_number: number;
  section_id: string;
  action: string;
  timestamp: string;
  word_count: number;
  ai_prompt: string;
  content: string;
}

interface QualityReview {
  overall?: number;
  grammar?: number;
  academicTone?: number;
  criticalThinking?: number;
  flow?: number;
  coherence?: number;
  argumentStrength?: number;
  evidenceQuality?: number;
  citationQuality?: number;
  originality?: number;
  readability?: number;
  recommendations?: string[];
}

interface EnrolledClass {
  id: string;
  name: string;
  subject: string;
  teacher: string;
  enrolledDate: string;
}

function tryParseJson(value: string): any {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function isStoredChatMessage(value: unknown): value is AIChatMessage {
  if (!value || typeof value !== 'object') return false;
  const message = value as Record<string, unknown>;
  return (message.role === 'user' || message.role === 'assistant') && typeof message.content === 'string';
}

export default function AIProjectAssistant() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const { branding } = useBrandingSettings();
  const [activeTab, setActiveTab] = useState<'generate' | 'history' | 'classes'>('generate');

  // Generate tab state
  const [assignmentTitle, setAssignmentTitle] = useState('');
  const [difficulty, setDifficulty] = useState('hard');

  // AI Response state
  const [aiResponse, setAiResponse] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [followUpQuestion, setFollowUpQuestion] = useState('');
  const [assignmentSections, setAssignmentSections] = useState<AssignmentSection[]>([]);
  const [activeSectionId, setActiveSectionId] = useState<string>('');
  const [workspaceAssignmentId, setWorkspaceAssignmentId] = useState<string>('');
  const [workspaceTitle, setWorkspaceTitle] = useState('');
  const [workspaceSubject, setWorkspaceSubject] = useState('');
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceDirty, setWorkspaceDirty] = useState(false);
  const [assignmentCollapsed, setAssignmentCollapsed] = useState(false);
  const [showSidebarNav, setShowSidebarNav] = useState(false);
  const [allFollowUps, setAllFollowUps] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [attachedFiles, setAttachedFiles] = useState<PendingChatAttachment[]>([]);
  const [selectedText, setSelectedText] = useState('');
  const [showSelectionActions, setShowSelectionActions] = useState(false);
  const [chatMessages, setChatMessages] = useState<AIChatMessage[]>([]);
  const [documentImages, setDocumentImages] = useState<AcademicDocumentImage[]>([]);
  const [savedConversations, setSavedConversations] = useState<StudioProject[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [posterSavingIndex, setPosterSavingIndex] = useState<number | null>(null);
  const [composerMode, setComposerMode] = useState<AssistantMode>('chat');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [versionHistory, setVersionHistory] = useState<VersionRecord[]>([]);
  const [selectedVersionId, setSelectedVersionId] = useState<string>('');
  const [qualityReview, setQualityReview] = useState<QualityReview | null>(null);
  const [autosaveLabel, setAutosaveLabel] = useState('Not saved yet');
  const [researchMode, setResearchMode] = useState(false);
  const [researchQuery, setResearchQuery] = useState('');
  const [researchResult, setResearchResult] = useState('');
  const [researchLoading, setResearchLoading] = useState(false);
  const responseRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const attachmentUrls = useRef(new Set<string>());
  const activeConversationIdRef = useRef<string | null>(null);
  const conversationConfigRef = useRef<Record<string, unknown>>({});
  const conversationOwnerRef = useRef(user?.id ?? null);

  useEffect(() => () => {
    attachmentUrls.current.forEach((url) => URL.revokeObjectURL(url));
    attachmentUrls.current.clear();
  }, []);

  // History state
  const [assignmentHistory, setAssignmentHistory] = useState<AssignmentRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Classes state
  const [enrolledClasses, setEnrolledClasses] = useState<EnrolledClass[]>([]);
  const [classesLoading, setClassesLoading] = useState(false);

  // Load history on tab change
  useEffect(() => {
    if (activeTab === 'history') {
      loadAssignmentHistory();
    } else if (activeTab === 'classes') {
      loadEnrolledClasses();
    }
  }, [activeTab]);

  useEffect(() => {
    const nextOwnerId = user?.id ?? null;
    if (conversationOwnerRef.current !== nextOwnerId) {
      conversationOwnerRef.current = nextOwnerId;
      attachmentUrls.current.forEach((url) => URL.revokeObjectURL(url));
      attachmentUrls.current.clear();
      activeConversationIdRef.current = null;
      conversationConfigRef.current = {};
      setActiveConversationId(null);
      setChatMessages([]);
      setChatInput('');
      setAttachedFiles([]);
      setAssignmentTitle('');
    }

    if (!user?.id) {
      setSavedConversations([]);
      return;
    }

    let active = true;
    getStudioProjects()
      .then((projects) => {
        if (!active) return;
        const conversations = projects.filter((project) =>
          project.config.source === 'vindi-edu-ai-assistant',
        );
        setSavedConversations(conversations);
      })
      .catch((error) => {
        if (active) setError(error instanceof Error ? error.message : 'Could not load saved AI conversations.');
      });

    return () => {
      active = false;
    };
  }, [user?.id]);

  const countWords = (value: string) => {
    const cleaned = value.trim();
    if (!cleaned) return 0;
    return cleaned.split(/\s+/).filter(Boolean).length;
  };

  const cleanGeneratedText = (value: string) =>
    value
      .replace(/^```(?:markdown|md|text)?\s*/i, '')
      .replace(/```$/i, '')
      .trim();

  const getActiveSection = () => assignmentSections.find((section) => section.id === activeSectionId) || assignmentSections[0];

  const getSectionContext = () => {
    const currentSection = getActiveSection();
    if (!currentSection) return null;

    const currentIndex = assignmentSections.findIndex((section) => section.id === currentSection.id);
    const previousSection = currentIndex > 0 ? assignmentSections[currentIndex - 1] : null;
    const nextSection = currentIndex >= 0 && currentIndex < assignmentSections.length - 1 ? assignmentSections[currentIndex + 1] : null;

    return { currentSection, previousSection, nextSection };
  };

  const buildAssignmentContext = (titleOverride?: string, requirementsOverride?: string, knowledgeQuery?: string) => {
    const title = titleOverride || workspaceTitle || assignmentTitle || 'Academic topic';
    const requirements = requirementsOverride || 'Follow the topic and instructions provided in the user prompt.';
    return {
      title,
      subject: workspaceSubject || 'As specified in the prompt',
      assignmentType: 'As requested in the prompt',
      academicLevel: 'As specified in the prompt',
      requirements,
      internalKnowledge: buildVindiStreamInternalContext(
        [title, requirements, knowledgeQuery].filter(Boolean).join('\n'),
        branding,
        theme,
      ),
    };
  };

  const persistConversation = async (
    messages: AIChatMessage[],
    projectId = activeConversationIdRef.current,
  ): Promise<string> => {
    const existing = projectId ? savedConversations.find((conversation) => conversation.id === projectId) : undefined;
    const configTitle = typeof conversationConfigRef.current.title === 'string' ? conversationConfigRef.current.title : '';
    const title = existing?.title || configTitle || messages.find((message) => message.role === 'user')?.content.slice(0, 120) || 'New Vindi AI conversation';
    const storedMessages = messages.map((message) => {
      const savedMessage = { ...message };
      delete savedMessage.generatedImageUrl;
      return savedMessage;
    });
    const saved = await saveStudioProject({
      ...(projectId ? { id: projectId } : {}),
      title,
      project_type: messages.some((message) => message.generatedImagePath || message.rawImagePath) || typeof conversationConfigRef.current.raw_image_path === 'string'
        ? 'ad'
        : 'copy',
      status: messages.some((message) => message.generatedImagePath) ? 'completed' : 'draft',
      config: {
        ...conversationConfigRef.current,
        source: 'vindi-edu-ai-assistant',
        chat_messages: storedMessages,
      },
    });

    activeConversationIdRef.current = saved.id;
    conversationConfigRef.current = saved.config;
    setActiveConversationId(saved.id);
    setSavedConversations((current) => [saved, ...current.filter((conversation) => conversation.id !== saved.id)]);
    return saved.id;
  };

  const openSavedConversation = async (id: string) => {
    const conversation = savedConversations.find((item) => item.id === id);
    const stored = conversation?.config.chat_messages;
    if (!conversation) {
      setError('This saved conversation could not be found.');
      return;
    }

    setChatLoading(true);
    setError('');
    clearAttachments();
    setDocumentImages([]);
    try {
      const legacyImagePath = typeof conversation.config.generatedImagePath === 'string'
        ? conversation.config.generatedImagePath
        : '';
      const messages = Array.isArray(stored)
        ? stored.filter(isStoredChatMessage)
        : typeof conversation.config.prompt === 'string'
        ? [
            { role: 'user' as const, content: conversation.config.prompt, mode: 'poster' as const },
            ...(legacyImagePath ? [{
              role: 'assistant' as const,
              content: 'This saved artwork was generated in an earlier version of Vindi AI.',
              generatedImagePath: legacyImagePath,
              rawImagePath: legacyImagePath,
              visualTitle: conversation.title,
            }] : []),
          ]
        : [];
      const restored = await Promise.all(messages.map(async (message) => (
        message.generatedImagePath
          ? { ...message, generatedImageUrl: await getStudioAssetUrl(message.generatedImagePath) }
          : message
      )));
      activeConversationIdRef.current = conversation.id;
      conversationConfigRef.current = conversation.config;
      setActiveConversationId(conversation.id);
      setChatMessages(restored);
      setAssignmentTitle(conversation.title);
      setChatInput('');
      setComposerMode('chat');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not load this saved conversation.');
    } finally {
      setChatLoading(false);
    }
  };

  const renameConversation = async (id: string, title: string): Promise<boolean> => {
    const conversation = savedConversations.find((item) => item.id === id);
    const nextTitle = title.trim().slice(0, 160);
    if (!conversation || !nextTitle) {
      setError('Enter a conversation name before saving.');
      return false;
    }

    try {
      const saved = await saveStudioProject({
        id,
        title: nextTitle,
        project_type: conversation.project_type,
        status: conversation.status,
        config: { ...conversation.config, title: nextTitle },
      });
      setSavedConversations((current) => current.map((item) => item.id === id ? saved : item));
      if (activeConversationIdRef.current === id) {
        conversationConfigRef.current = saved.config;
        setAssignmentTitle(nextTitle);
      }
      setSuccess('Conversation renamed.');
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not rename this conversation.');
      return false;
    }
  };

  const removeConversation = async (id: string) => {
    const conversation = savedConversations.find((item) => item.id === id);
    if (!conversation || !window.confirm(`Delete "${conversation.title}" and its generated designs? This cannot be undone.`)) return;

    try {
      await deleteStudioProject(id);
      setSavedConversations((current) => current.filter((item) => item.id !== id));
      if (activeConversationIdRef.current === id) {
        startNewChat();
      }
      setSuccess('Conversation and generated designs deleted.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not delete this conversation.');
    }
  };

  const editPoster = async (messageIndex: number, posterCopy: PosterCopy): Promise<boolean> => {
    const message = chatMessages[messageIndex];
    const projectId = activeConversationIdRef.current;
    if (!message?.rawImagePath || !projectId) {
      setError('This design cannot be edited because its original artwork is missing.');
      return false;
    }

    setPosterSavingIndex(messageIndex);
    setError('');
    try {
      const rawImageUrl = await getStudioAssetUrl(message.rawImagePath);
      const format = message.designFormat || 'portrait';
      const editedBlob = await renderProfessionalPoster(rawImageUrl, posterCopy, format);
      const editedAsset = await saveGeneratedStudioAsset(projectId, editedBlob, {
        source: 'vindi-edu-ai-assistant',
        role: 'finished-poster',
        format,
        copy: posterCopy,
      });
      const updatedMessages = chatMessages.map((item, index) => index === messageIndex
        ? { ...item, generatedImagePath: editedAsset.path, generatedImageUrl: editedAsset.signedUrl, posterCopy }
        : item);
      const previousConfig = conversationConfigRef.current;
      conversationConfigRef.current = {
        ...conversationConfigRef.current,
        poster_copy: posterCopy,
        final_image_path: editedAsset.path,
      };
      try {
        await persistConversation(updatedMessages, projectId);
      } catch (error) {
        conversationConfigRef.current = previousConfig;
        throw error;
      }
      setChatMessages(updatedMessages);
      if (message.generatedImagePath) {
        try {
          await deleteStudioAsset(message.generatedImagePath);
        } catch (cleanupError) {
          setError(cleanupError instanceof Error ? `Design updated, but the previous version could not be removed: ${cleanupError.message}` : 'Design updated, but the previous version could not be removed.');
          return true;
        }
      }
      setSuccess('Design updated and saved.');
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not update this design.');
      return false;
    } finally {
      setPosterSavingIndex(null);
    }
  };

  const downloadPoster = async (message: AIChatMessage) => {
    if (!message.generatedImageUrl) return;
    try {
      const response = await fetch(message.generatedImageUrl);
      if (!response.ok) throw new Error('Could not download the finished design.');
      const downloadUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `${(message.visualTitle || 'vindi-design').replace(/[^\w-]+/g, '-').toLowerCase()}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not download the finished design.');
    }
  };

  const deletePoster = async (messageIndex: number) => {
    const message = chatMessages[messageIndex];
    const projectId = activeConversationIdRef.current;
    if (!message || !projectId || !window.confirm('Delete this generated design and its source artwork?')) return;

    const updatedMessages = chatMessages.map((item, index) => index === messageIndex
      ? {
          ...item,
          content: 'This generated design was deleted.',
          generatedImageUrl: undefined,
          generatedImagePath: undefined,
          rawImagePath: undefined,
          posterCopy: undefined,
        }
      : item);
    try {
      const updatedConfig = { ...conversationConfigRef.current };
      if (updatedConfig.final_image_path === message.generatedImagePath) {
        delete updatedConfig.final_image_path;
        delete updatedConfig.poster_copy;
        delete updatedConfig.design_format;
        delete updatedConfig.design_kind;
      }
      if (updatedConfig.generatedImagePath === message.generatedImagePath) delete updatedConfig.generatedImagePath;
      if (updatedConfig.raw_image_path === message.rawImagePath) {
        delete updatedConfig.raw_image_path;
        delete updatedConfig.visual_prompt;
      }
      const previousConfig = conversationConfigRef.current;
      conversationConfigRef.current = updatedConfig;
      try {
        await persistConversation(updatedMessages, projectId);
      } catch (error) {
        conversationConfigRef.current = previousConfig;
        throw error;
      }
      setChatMessages(updatedMessages);
      const assetPaths = [message.generatedImagePath, message.rawImagePath].filter((path): path is string => !!path);
      const results = await Promise.allSettled(assetPaths.map((path) => deleteStudioAsset(path)));
      const failedRemovals = results.filter((result) => result.status === 'rejected');
      if (failedRemovals.length) {
        const detail = failedRemovals.map((result) => result.status === 'rejected' && result.reason instanceof Error ? result.reason.message : 'Asset cleanup failed.').join(' ');
        setError(`The design was removed from your conversation, but storage cleanup failed: ${detail}`);
        return;
      }
      setSuccess('Generated design deleted.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not delete this design.');
    }
  };

  const createVersionRecord = async (sectionId: string, action: string, prompt: string, content: string) => {
    const nextVersionNumber = versionHistory.filter((item) => item.section_id === sectionId).length + 1;
    const record: VersionRecord = {
      id: `${sectionId}-${Date.now()}`,
      version_number: nextVersionNumber,
      section_id: sectionId,
      action,
      timestamp: new Date().toISOString(),
      word_count: countWords(content),
      ai_prompt: prompt,
      content,
    };

    setVersionHistory((prev) => [record, ...prev]);
    setSelectedVersionId(record.id);

    try {
      await supabase.from('assignment_section_versions').insert({
        section_id: sectionId,
        version_number: nextVersionNumber,
        action,
        content,
        word_count: countWords(content),
        ai_prompt: prompt,
        created_at: record.timestamp,
      });
    } catch (dbError) {
      console.warn('Version history persistence unavailable; using local state only.', dbError);
    }

    return record;
  };

  const runQualityReview = async (sectionContent: string) => {
    if (!sectionContent) return;

    try {
      const context = buildAssignmentContext(undefined, undefined, sectionContent);
      const reviewText = await generateContent({
        type: 'assignment',
        subject: context.subject,
        grade: context.academicLevel,
        topic: context.title,
        format: 'quality-review',
        context: buildPrompt('qualityReview', {
          ...context,
          currentSection: sectionContent,
        }),
        userId: user?.id || 'anonymous',
      });

      const parsed = tryParseJson(cleanGeneratedText(reviewText));
      if (parsed) {
        setQualityReview(parsed);
      }
    } catch (error) {
      console.warn('Quality review failed', error);
    }
  };

  const runSmartSuggestions = async (sectionContent: string) => {
    if (!sectionContent) return;

    try {
      const context = buildAssignmentContext(undefined, undefined, sectionContent);
      const suggestionText = await generateContent({
        type: 'assignment',
        subject: context.subject,
        grade: context.academicLevel,
        topic: context.title,
        format: 'smart-suggestions',
        context: buildPrompt('smartSuggestions', {
          ...context,
          currentSection: sectionContent,
        }),
        userId: user?.id || 'anonymous',
      });

      const lines = cleanGeneratedText(suggestionText)
        .split(/\n/)
        .map((line) => line.replace(/^[-*•]\s*/, '').trim())
        .filter(Boolean)
        .slice(0, 6);

      setSuggestions(lines);
    } catch (error) {
      console.warn('Smart suggestions failed', error);
    }
  };

  const handleAttachmentUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;

    const allowed = ['.pdf', '.doc', '.docx', '.txt', '.md', '.png', '.jpg', '.jpeg', '.webp'];
    const availableSlots = Math.max(0, 5 - attachedFiles.length);
    const accepted: PendingChatAttachment[] = [];
    const issues: string[] = [];
    let imageCount = attachedFiles.filter(({ file }) => file.type.startsWith('image/')).length;
    let totalImageBytes = attachedFiles.reduce(
      (total, attachment) => total + (attachment.file.type.startsWith('image/') ? attachment.file.size : 0),
      0,
    );

    for (const file of files) {
      const fileName = file.name.toLowerCase();
      if (!allowed.some((extension) => fileName.endsWith(extension))) {
        issues.push(`${file.name}: unsupported file type.`);
        continue;
      }
      if (file.size > 15 * 1024 * 1024) {
        issues.push(`${file.name}: files must be 15MB or less.`);
        continue;
      }
      const isImage = /\.(png|jpe?g|webp)$/i.test(file.name);
      if (isImage && !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
        issues.push(`${file.name}: use a PNG, JPG, or WebP image.`);
        continue;
      }
      if (isImage && imageCount >= 4) {
        issues.push('Attach up to four images per message.');
        continue;
      }
      if (isImage && totalImageBytes + file.size > 3 * 1024 * 1024) {
        issues.push('Images attached to one message must total 3MB or less.');
        continue;
      }
      if (accepted.length >= availableSlots) {
        issues.push('Attach up to five files per message.');
        break;
      }

      totalImageBytes += isImage ? file.size : 0;
      imageCount += isImage ? 1 : 0;
      const previewUrl = isImage ? URL.createObjectURL(file) : '';
      if (previewUrl) attachmentUrls.current.add(previewUrl);
      accepted.push({ file, previewUrl });
    }

    if (accepted.length) {
      setAttachedFiles((current) => [...current, ...accepted]);
      setError(issues.length ? issues.join(' ') : '');
    } else if (issues.length) {
      setError(issues.join(' '));
    }
  };

  const removeAttachment = (index: number) => {
    setAttachedFiles((current) => {
      const removed = current[index];
      if (removed?.previewUrl) {
        URL.revokeObjectURL(removed.previewUrl);
        attachmentUrls.current.delete(removed.previewUrl);
      }
      return current.filter((_, fileIndex) => fileIndex !== index);
    });
  };

  const clearAttachments = (files = attachedFiles) => {
    files.forEach(({ previewUrl }) => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        attachmentUrls.current.delete(previewUrl);
      }
    });
    setAttachedFiles((current) => current.filter((attachment) => !files.includes(attachment)));
  };

  const buildAttachmentContext = async (files: PendingChatAttachment[]) => {
    if (!files.length) return '';
    const contextParts = await Promise.all(files.map(async ({ file }) => {
      if (file.type.startsWith('image/')) {
        return `The student attached an image named "${file.name}". The image is also included as a visual input.`;
      }

      const extractedText = await extractTextFromFile(file);
      return `Document: ${file.name}\n${extractedText.slice(0, 12000)}`;
    }));
    return contextParts.join('\n\n').slice(0, 24000);
  };

  const buildImageAttachments = async (files: PendingChatAttachment[]) => {
    const imageFiles = files.filter(({ file }) => file.type.startsWith('image/'));
    return Promise.all(imageFiles.map(({ file }) => new Promise<{
      name: string;
      mimeType: string;
      dataUrl: string;
    }>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') {
          reject(new Error(`Could not read ${file.name}.`));
          return;
        }
        resolve({ name: file.name, mimeType: file.type, dataUrl: reader.result });
      };
      reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
      reader.readAsDataURL(file);
    })));
  };

  const createWorkspace = async (titleOverride?: string) => {
    const title = titleOverride?.trim() || assignmentTitle.trim();
    if (!title) {
      setError('Please enter an assignment title or topic');
      return null;
    }

    if (!user?.id) {
      setError('You must be logged in to use AI assistance');
      return null;
    }

    setWorkspaceLoading(true);
    setError('');
    setSuccess('');

    try {
      const selectedSubject = 'As specified in the prompt';
      const assignmentTitleValue = title;
      let assignmentId = `local-${Date.now()}`;

      try {
        const { data: assignmentData, error: assignmentError } = await supabase
          .from('assignment_history')
          .insert({
            student_id: user.id,
            title: assignmentTitleValue,
            assignment_type: 'As requested in the prompt',
            subject: selectedSubject,
            content: '',
            follow_ups: [],
            created_at: new Date().toISOString(),
          })
          .select('id')
          .single();

        if (!assignmentError && assignmentData?.id) {
          assignmentId = assignmentData.id;
        }
      } catch (dbError) {
        console.warn('Assignment history insert unavailable, continuing with local workspace.', dbError);
      }

      const createdSections = [assignmentTitleValue].map((sectionTitle, index) => ({
        id: `${assignmentId}-${index}`,
        assignment_id: assignmentId,
        title: sectionTitle,
        order: index,
        content: '',
        word_count: 0,
        token_count: 0,
        updated_at: new Date().toISOString(),
      }));

      try {
        await supabase.from('assignment_sections').insert(createdSections);
      } catch (sectionError) {
        console.warn('Assignment sections table is unavailable; using local workspace state.', sectionError);
      }

      setWorkspaceAssignmentId(assignmentId);
      setWorkspaceTitle(assignmentTitleValue);
      setWorkspaceSubject(selectedSubject);
      setAssignmentSections(createdSections);
      setActiveSectionId(createdSections[0].id);
      setAiResponse('');
      setSuccess('Document workspace created for your topic. Ask Vindi AI to develop any section or deliverable.');
      return { assignmentId, createdSections };
    } catch (error: any) {
      setError(error.message || 'Could not create the workspace');
      return null;
    } finally {
      setWorkspaceLoading(false);
    }
  };

  const loadWorkspaceSections = async (assignmentId: string) => {
    if (!assignmentId) return;

    try {
      const { data, error } = await supabase
        .from('assignment_sections')
        .select('*')
        .eq('assignment_id', assignmentId)
        .order('order', { ascending: true });

      if (error) throw error;

      const nextSections = data || [];
      setAssignmentSections(nextSections as AssignmentSection[]);
      if (nextSections.length > 0 && !nextSections.some((section) => section.id === activeSectionId)) {
        setActiveSectionId(nextSections[0].id);
      }
    } catch (error: any) {
      console.warn('Failed to load workspace sections from the database, using local state instead.', error);
    }
  };

  const updateSectionContent = async (sectionId: string, content: string, sectionsOverride?: AssignmentSection[]) => {
    const sourceSections = sectionsOverride ?? assignmentSections;
    const section = sourceSections.find((item) => item.id === sectionId);
    if (!section) return;

    const updatedSections = sourceSections.map((item) => item.id === sectionId ? { ...item, content, word_count: countWords(content), updated_at: new Date().toISOString() } : item);
    setAssignmentSections(updatedSections);
    setWorkspaceDirty(true);

    try {
      await supabase
        .from('assignment_sections')
        .update({
          content,
          word_count: countWords(content),
          updated_at: new Date().toISOString(),
        })
        .eq('id', sectionId);
    } catch (error: any) {
      console.warn('Section persistence failed; using local workspace state.', error);
    }
  };

  const applySectionAction = async (action: string) => {
    const section = getActiveSection();
    if (!section) return;

    const context = getSectionContext();
    const assignmentContext = buildAssignmentContext(undefined, undefined, `${action}\n${section.content}`);
    const prompt = buildPrompt(action === 'Expand' ? 'sectionExpansion' : action === 'Humanize' ? 'humanize' : action === 'Simplify' ? 'simplify' : action === 'Academic Tone' ? 'professionalTone' : action === 'Add References' ? 'addReferences' : action === 'Improve Critical Analysis' ? 'improveCriticalAnalysis' : action === 'Add Examples' ? 'sectionExpansion' : action === 'Add Statistics' ? 'sectionExpansion' : action === 'Explain' ? 'explain' : action === 'Summarize' ? 'summarize' : action === 'Shorten' ? 'simplify' : action === 'Duplicate' ? 'sectionRewrite' : 'sectionRewrite', {
      ...assignmentContext,
      currentSection: section.content,
      previousSection: context?.previousSection?.content,
      nextSection: context?.nextSection?.content,
      references: assignmentContext.requirements,
      currentWordCount: countWords(section.content),
      action,
    });

    setLoading(true);
    setError('');
    try {
      const generatedText = await generateContent({
        type: 'assignment',
        subject: assignmentContext.subject,
        grade: assignmentContext.academicLevel,
        topic: assignmentContext.title,
        format: action,
        context: prompt,
        userId: user?.id || 'anonymous',
      });

      const cleaned = cleanGeneratedText(generatedText);
      await updateSectionContent(section.id, cleaned);
      await createVersionRecord(section.id, action, prompt, cleaned);
      setAutosaveLabel('Saved just now');
      setAiResponse(cleaned);
      setSuccess(`Section updated with ${action}.`);
    } catch (error: any) {
      setError(error.message || 'The section action failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectionAction = async (action: string) => {
    if (!selectedText.trim()) return;

    setLoading(true);
    try {
      const assignmentContext = buildAssignmentContext(undefined, selectedText, selectedText);
      const generatedText = await generateContent({
        type: 'assignment',
        subject: assignmentContext.subject,
        grade: assignmentContext.academicLevel,
        topic: assignmentContext.title,
        format: action,
        context: `Rewrite only the selected text. Action: ${action}. Selected text: ${selectedText}\n\n${assignmentContext.internalKnowledge}`,
        userId: user?.id || 'anonymous',
      });

      const cleaned = cleanGeneratedText(generatedText);
      const section = getActiveSection();
      if (section) {
        const currentContent = section.content;
        const updatedContent = currentContent.replace(selectedText, cleaned);
        await updateSectionContent(section.id, updatedContent);
        await createVersionRecord(section.id, action, `Selection action: ${action}`, updatedContent);
      }
      setShowSelectionActions(false);
      setSelectedText('');
      setSuccess(`Selection updated with ${action}.`);
    } catch (error: any) {
      setError(error.message || 'The selection action failed');
    } finally {
      setLoading(false);
    }
  };

  const runMissingContentCheck = async () => {
    if (!assignmentSections.length) return;

    try {
      const combinedContent = assignmentSections.map((section) => `## ${section.title}\n${section.content}`).join('\n\n');
      const assignmentContext = buildAssignmentContext(undefined, undefined, combinedContent);
      const response = await generateContent({
        type: 'assignment',
        subject: assignmentContext.subject,
        grade: assignmentContext.academicLevel,
        topic: assignmentContext.title,
        format: 'missing-content',
        context: buildPrompt('missingContent', {
          ...assignmentContext,
          currentSection: combinedContent,
        }),
        userId: user?.id || 'anonymous',
      });

      const issues = cleanGeneratedText(response)
        .split(/\n/)
        .map((line) => line.replace(/^[-*•]\s*/, '').trim())
        .filter(Boolean)
        .slice(0, 8);

      setSuggestions(issues.length ? issues : ['No obvious gaps detected.']);
    } catch (error: any) {
      console.warn('Missing content detection failed', error);
    }
  };

  const handleResearchQuery = async () => {
    if (!researchQuery.trim()) return;

    setResearchLoading(true);
    setResearchResult('');
    try {
      const assignmentContext = buildAssignmentContext(undefined, researchQuery, researchQuery);
      const questionPrompt = buildPrompt('complexQuestionAnswer', {
        ...assignmentContext,
        researchTask: researchQuery,
        userRequest: researchQuery,
        currentSection: 'Follow the topic and instructions provided in the user prompt.',
      });

      const response = await generateContent({
        type: 'assignment',
        subject: assignmentContext.subject,
        grade: assignmentContext.academicLevel,
        topic: assignmentContext.title,
        format: 'deep-research',
        context: buildPrompt('deepResearchReport', {
          ...assignmentContext,
          researchTask: researchQuery,
          userRequest: researchQuery,
        }),
        userId: user?.id || 'anonymous',
      });
      setResearchResult(cleanGeneratedText(response));
    } catch (error: any) {
      setResearchResult(error.message || 'Research assistance failed.');
    } finally {
      setResearchLoading(false);
    }
  };

  const exportDocument = (message: AIChatMessage, format: 'doc' | 'pdf') => {
    const title = workspaceTitle || assignmentTitle || message.visualTitle || 'Vindi AI document';
    const images = new Map(documentImages.map((image) => [image.src, image]));
    [...chatMessages, message].forEach((chatMessage) => {
      if (chatMessage.generatedImageUrl) {
        images.set(chatMessage.generatedImageUrl, {
          name: chatMessage.visualTitle || 'Vindi AI generated visual',
          src: chatMessage.generatedImageUrl,
        });
      }
    });

    try {
      exportAcademicDocument(format, title, message.content, [...images.values()]);
      setSuccess(format === 'pdf'
        ? 'PDF print preview opened. Choose Save as PDF to download your document.'
        : 'Word-compatible document downloaded.');
      setError('');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not export this document.');
    }
  };

  const handleChatSubmit = async () => {
    if (!chatInput.trim()) return;

    const userMessage = chatInput.trim();
    const modeAtSubmit = composerMode;
    const sentAttachments = attachedFiles;
    const imageMetadata = sentAttachments.map(({ file }) => ({ name: file.name, type: file.type }));
    let conversationMessages = [...chatMessages, { role: 'user' as const, content: userMessage, mode: modeAtSubmit, attachments: imageMetadata }];
    let attachmentsPrepared = false;
    setChatInput('');
    setChatLoading(true);
    setError('');

    try {
      const attachmentContext = await buildAttachmentContext(sentAttachments);
      const imageAttachments = await buildImageAttachments(sentAttachments);
      attachmentsPrepared = true;
      clearAttachments(sentAttachments);
      if (imageAttachments.length) {
        setDocumentImages(imageAttachments.map(({ name, dataUrl }) => ({ name, src: dataUrl })));
      }
      const conversationId = await persistConversation(conversationMessages);
      setChatMessages(conversationMessages);
      const visualRequest = getVisualRequestDetails(userMessage);
      const internalVindiContext = buildVindiStreamInternalContext(
        `${userMessage}\n${attachmentContext}`,
        branding,
        theme,
      );

      if (modeAtSubmit === 'poster' || visualRequest.isVisualRequest) {
        const format: PosterFormat = /\b(square|instagram post|social post)\b/i.test(userMessage)
          ? 'square'
          : /\b(landscape|horizontal|banner|cover photo)\b/i.test(userMessage)
          ? 'landscape'
          : 'portrait';
        const isAdvertisement = visualRequest.isAdvertisement;
        const requestedBrandName = getVindiStreamBrandName(userMessage, branding);
        const isVindiEducationRequest = /\bvindi\s*edu(?:cation)?\b/i.test(userMessage);
        const isSpecificVindiFeatureRequest = /\b(?:marketplace|shopping|seller|live streaming|streaming|channels?|chat rooms?|live chat|school|education|students?|teachers?|parents?|ai marketing|marketing studio|payments?|billing|mukuru|mtn momo|paypal)\b/i.test(userMessage);
        const isVindiStreamServicesBrief = !!requestedBrandName
          && !isVindiEducationRequest
          && !isSpecificVindiFeatureRequest
          && /\b(?:services?|servives?|platform|features?)\b/i.test(userMessage);
        const servicesBrandName = requestedBrandName || branding.appName || 'VindiStream';
        const visualTitle = isVindiStreamServicesBrief
          ? `${servicesBrandName} services`
          : visualRequest.title;
        const designPrompt = `Act as a senior advertising creative director and editorial poster designer. Create a distinctive, modern ${isAdvertisement ? 'commercial flyer' : 'educational poster'} tailored to this exact brief, not a generic template. Identify the intended audience, core message, strongest verified benefit, and action. Keep the headline to 2–7 memorable words, body copy concise, and highlights concrete and scannable. Do not use vague productivity/workflow claims, filler slogans, or advertising clichés. Use only supplied or verified facts; never invent integrations, percentages, prices, dates, guarantees, features, contact details, or results.\n\nReturn only JSON with keys "headline", "eyebrow", "subheadline", "body", "callToAction", "brandName", "accentColor", "colorMode", "layoutStyle", "highlights", "eventDetails", "footer", and "artDirection". Use up to four short highlights. Choose a disciplined palette (accentColor must be a six-digit hex color), a clear type hierarchy, and an art-directed hero concept that communicates this subject at a glance. Set colorMode to "light" or "dark" and layoutStyle to "features", "process", or "event". Include eventDetails or footer only when the user supplied those exact details. Use the configured brand name exactly for VindiStream; use VindiEducation only when that product is named. For VindiStream, select service names only from the internal feature reference and never invent product claims.\n\nIf reference images are attached, study their composition, palette, typography, and visual mood, then create original work without copying their text, logo, or unrelated identity. The artwork prompt must describe a specific visual concept, not a stock-photo search. Avoid staged business meetings, generic teams around laptops, random floating icons, clip art, and unrelated scenery. The image model must not render text, lettering, logos, watermarks, labels, or fake interface copy; all typography is added afterward.\n\nUser brief:\n${userMessage}\n\nInternal brand and feature reference:\n${internalVindiContext || 'No VindiStream reference applies to this request.'}\n\nReference notes:\n${attachmentContext || 'No written reference notes.'}`;
        const parsedDesign: PosterDesign = isVindiStreamServicesBrief
          ? createVindiStreamServicesDesign(servicesBrandName)
          : parsePosterDesign(
            cleanGeneratedText(await generateContent({
              type: 'visual',
              subject: buildAssignmentContext().subject,
              grade: buildAssignmentContext().academicLevel,
              topic: visualTitle,
              format: 'poster-ad-design-plan',
              context: designPrompt,
              imageAttachments,
              userId: user?.id || 'anonymous',
            })),
            visualTitle,
            requestedBrandName || '',
          );
        const design: PosterDesign = requestedBrandName && !isVindiStreamServicesBrief
          ? { ...parsedDesign, brandName: requestedBrandName }
          : parsedDesign;
        const educationBrief = /\b(education|school|learning|student|teacher|course|classroom)\b/i.test(`${userMessage} ${attachmentContext}`);
        const sceneGuidance = educationBrief
          ? 'Show an authentic, contemporary learning scene with engaged learners and a teacher using a real learning environment; avoid mountains, sunrise landscapes, staged stock-photo poses, and unrelated scenery.'
          : 'Depict the actual product or service in a believable context; avoid unrelated scenery, generic landscapes, and staged stock-photo poses.';
        const highlightConcepts = design.highlights?.map(({ title, detail }) => `${title}: ${detail}`).join('; ');
        const imagePrompt = `Create original, premium full-bleed artwork for "${visualTitle}", not a finished flyer, poster, layout, or mockup. Brief: ${userMessage.slice(0, 360)}. Art direction: ${design.artDirection}. Supporting visual cues: ${highlightConcepts || design.subheadline || design.body}. ${sceneGuidance} Use brand colors ${design.accentColor} and a ${design.colorMode} visual treatment. Internal brand reference: ${internalVindiContext || 'No VindiStream brand reference applies.'} Make the hero concept specific, art-directed, and visually striking; keep important subjects in the upper half and within the central 80% of the frame. Preserve the lower half as low-detail negative space for a professionally typeset panel. Prefer a custom editorial illustration or carefully art-directed product scene over generic stock-photo compositions. Do not render text, letters, numbers, logos, watermarks, labels, fake interface copy, panels, cards, badges, borders, or frames.`;
        conversationConfigRef.current = {
          ...conversationConfigRef.current,
          title: visualTitle,
          design_kind: isAdvertisement ? 'advertisement' : 'poster',
          design_format: format,
          poster_copy: design,
          visual_prompt: imagePrompt,
        };
        await saveStudioProject({
          id: conversationId,
          title: visualTitle,
          project_type: 'ad',
          status: 'generating',
          config: conversationConfigRef.current,
        });
        setAssignmentTitle(visualTitle);

        const visual = await generateStudioAsset({
          action: 'image',
          project_id: conversationId,
          prompt: imagePrompt,
          format,
        });
        if (!visual.available) {
          throw new Error(visual.reason || 'AI image generation is not available right now.');
        }
        if (!visual.signed_url || !visual.path) {
          throw new Error('The image service returned no usable artwork. Please try again.');
        }
        conversationConfigRef.current = {
          ...conversationConfigRef.current,
          raw_image_path: visual.path,
        };
        await saveStudioProject({
          id: conversationId,
          title: visualTitle,
          project_type: 'ad',
          status: 'draft',
          config: conversationConfigRef.current,
        });
        const rawImageUrl = visual.signed_url;
        const posterBlob = await renderProfessionalPoster(rawImageUrl, design, format);
        const finalAsset = await saveGeneratedStudioAsset(conversationId, posterBlob, {
          source: 'vindi-edu-ai-assistant',
          role: 'finished-poster',
          format,
          copy: design,
        });
        const assistantMessage: AIChatMessage = {
          role: 'assistant',
          content: `Your ${isAdvertisement ? 'advertisement' : 'poster'} is ready. You can edit its text or download the finished design.`,
          generatedImageUrl: finalAsset.signedUrl,
          generatedImagePath: finalAsset.path,
          rawImagePath: visual.path,
          designFormat: format,
          posterCopy: design,
          visualTitle,
        };
        conversationMessages = [...conversationMessages, assistantMessage];
        await saveStudioProject({
          id: conversationId,
          title: visualTitle,
          project_type: 'ad',
          status: 'completed',
          config: {
            ...conversationConfigRef.current,
            raw_image_path: visual.path,
            final_image_path: finalAsset.path,
            chat_messages: conversationMessages.map(({ generatedImageUrl: _url, ...message }) => message),
          },
        });
        conversationConfigRef.current = {
          ...conversationConfigRef.current,
          raw_image_path: visual.path,
          final_image_path: finalAsset.path,
        };
        setChatMessages(conversationMessages);
        await persistConversation(conversationMessages, conversationId);
        return;
      }

      if (modeAtSubmit === 'assignment') {
        const generated = await generateAssignment(userMessage, attachmentContext, imageAttachments);
        if (generated) {
          conversationMessages = [...conversationMessages, { role: 'assistant', content: generated }];
          setChatMessages(conversationMessages);
          await persistConversation(conversationMessages, conversationId);
        }
        return;
      }

      const conversationContext = chatMessages.slice(-8).map((message) =>
        `${message.role === 'user' ? 'Student' : 'Assistant'}: ${message.content}`,
      ).join('\n\n');
      const section = getActiveSection();
      const context = buildAssignmentContext(
        userMessage.slice(0, 100),
        undefined,
        `${userMessage}\n${conversationContext}\n${attachmentContext}`,
      );
      const prompt = buildPrompt('assignmentMemory', {
        title: context.title,
        subject: context.subject,
        assignmentType: context.assignmentType,
        academicLevel: context.academicLevel,
        requirements: 'Follow the topic and instructions provided in the current user prompt.',
        currentSection: section?.content || 'No section selected',
        previousSection: assignmentSections.find((item) => item.id === activeSectionId)?.content,
        nextSection: assignmentSections.find((item) => item.id === activeSectionId)?.content,
        references: 'No references provided',
        wordLimit: 'No explicit limit',
        userRequest: `${conversationContext ? `Earlier conversation:\n${conversationContext}\n\n` : ''}${userMessage}\n\nAttached source context:\n${attachmentContext || 'No files attached.'}`,
      });

      const response = await generateContent({
        type: 'assignment',
        subject: context.subject,
        grade: context.academicLevel,
        topic: context.title,
        format: 'chat',
        context: prompt,
        imageAttachments,
        userId: user?.id || 'anonymous',
      });

      const cleaned = cleanGeneratedText(response);
      const shouldEditSection = /section|paragraph|rewrite|expand|humanize|simplify|academic|tone|conclusion|introduction|discussion|references|examples|statistics|explain|summarize|shorten|critical|distinction/i.test(userMessage) && !/document-wide|whole assignment|entire assignment|all sections/i.test(userMessage);
      if (shouldEditSection && section) {
        await updateSectionContent(section.id, cleaned);
        await createVersionRecord(section.id, 'chat', userMessage, cleaned);
        setAutosaveLabel('Saved just now');
        conversationMessages = [...conversationMessages, { role: 'assistant', content: `Updated ${section.title}.` }];
      } else {
        conversationMessages = [...conversationMessages, { role: 'assistant', content: cleaned }];
      }
      setChatMessages(conversationMessages);
      await persistConversation(conversationMessages, conversationId);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Sorry, I could not assist right now.';
      if (sentAttachments.length && !attachmentsPrepared) {
        setChatInput(userMessage);
        setError(message);
        return;
      }
      conversationMessages = [...conversationMessages, { role: 'assistant', content: message }];
      setChatMessages(conversationMessages);
      try {
        await persistConversation(conversationMessages);
      } catch (saveError) {
        setError(saveError instanceof Error ? `Conversation could not be saved: ${saveError.message}` : 'Conversation could not be saved.');
      }
    } finally {
      setChatLoading(false);
      setComposerMode('chat');
    }
  };

  const generateAssignment = async (
    promptOverride?: string,
    attachmentContext?: string,
    imageAttachments?: Array<{ name: string; mimeType: string; dataUrl: string }>,
  ): Promise<string | null> => {
    const selectedSubject = 'As specified in the prompt';
    const titleForGeneration = promptOverride?.trim().slice(0, 120) || assignmentTitle.trim() || '';

    if (!titleForGeneration) {
      setError('Please enter an assignment title or topic');
      return null;
    }

    if (!user?.id) {
      setError('You must be logged in to use AI assistance');
      return null;
    }

    setAssignmentTitle(titleForGeneration);
    setLoading(true);
    setStreaming(true);
    setError('');
    setSuccess('');
    setAiResponse('');
    setAllFollowUps([]);
    setFollowUpQuestion('');

    try {
      const attachmentText = attachmentContext ?? await buildAttachmentContext(attachedFiles);
      const images = imageAttachments ?? await buildImageAttachments(attachedFiles);
      const instructionContext = [promptOverride, attachmentText].filter(Boolean).join('\n\n');
      const questionType = /research|analyze|compare|evaluate|report|findings|investigate|detailed|deep|critique|summary|study|analysis/i.test(instructionContext || titleForGeneration)
        ? 'complexQuestionAnswer'
        : 'assignmentGeneration';

      const generatedText = await generateContent(
        {
          type: 'assignment',
          subject: selectedSubject,
          grade: 'As specified in the prompt',
          topic: titleForGeneration,
          format: 'As requested in the prompt',
          context: buildPrompt(questionType, {
            ...buildAssignmentContext(titleForGeneration, instructionContext),
            requirements: instructionContext || 'No extra requirements provided.',
            currentSection: instructionContext || 'No existing section provided.',
            researchTask: (instructionContext || titleForGeneration).trim(),
          }),
          difficulty: difficulty as 'easy' | 'medium' | 'hard',
          userId: user.id,
          imageAttachments: images,
          stream: true,
        },
        (chunk) => {
          setAiResponse((prev) => prev + chunk);
        }
      );

      let nextAssignmentId = workspaceAssignmentId;
      let nextSections = assignmentSections;
      if (!nextAssignmentId) {
        const workspace = await createWorkspace(titleForGeneration);
        nextAssignmentId = workspace?.assignmentId || '';
        nextSections = workspace?.createdSections || nextSections;
      }

      const section = nextSections.find((item) => item.id === activeSectionId) || nextSections[0];
      if (section && nextAssignmentId) {
        await updateSectionContent(section.id, generatedText, nextSections);
      }

      setAiResponse(generatedText);
      setSuccess(nextAssignmentId ? 'AI content drafted into the selected section.' : 'The response is saved in this conversation; a structured workspace could not be created.');
      setTimeout(() => {
        responseRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
      return generatedText;
    } catch (error) {
      console.error('AI Generation Error:', error);
      setError(error instanceof Error ? error.message : 'Error generating assignment. Please try again.');
      return null;
    } finally {
      setLoading(false);
      setStreaming(false);
    }
  };

  const handleFollowUp = async () => {
    if (!followUpQuestion.trim()) {
      setError('Please enter a follow-up question');
      return;
    }

    const selectedSubject = 'As specified in the prompt';

    setLoading(true);
    setError('');

    try {
      const assignmentContext = buildAssignmentContext(undefined, followUpQuestion, followUpQuestion);
      const followUpContent = await generateContent({
        type: 'assignment',
        subject: selectedSubject,
        grade: 'university',
        topic: `Follow-up: ${followUpQuestion}. Original assignment: ${assignmentTitle}. Previous response: ${aiResponse.substring(0, 500)}`,
        format: 'Follow-up',
        context: buildPrompt('complexQuestionAnswer', {
          ...assignmentContext,
          requirements: `Follow the instructions and context in the conversation.\n\nFollow-up question: ${followUpQuestion}`,
          currentSection: aiResponse || 'No prior output available.',
          researchTask: followUpQuestion,
          userRequest: followUpQuestion,
        }),
        userId: user.id,
      });

      const updatedResponse = aiResponse
        ? aiResponse + `\n\n---\n\n**Follow-up Question:** ${followUpQuestion}\n\n**Response:**\n${followUpContent}`
        : followUpContent;
      setAiResponse(updatedResponse);
      const section = assignmentSections.find((item) => item.id === activeSectionId) || assignmentSections[0];
      if (section && workspaceAssignmentId) {
        await updateSectionContent(section.id, updatedResponse, assignmentSections);
      }
      setAllFollowUps([...allFollowUps, followUpQuestion]);
      setFollowUpQuestion('');
      
      setTimeout(() => {
        responseRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } catch (error: any) {
      console.error('Follow-up Error:', error);
      setError(error.message || 'Error processing follow-up question.');
    } finally {
      setLoading(false);
    }
  };

  const restoreSectionVersion = async () => {
    const version = versionHistory.find((item) => item.id === selectedVersionId);
    const section = activeSection;

    if (!version || !section) {
      setError('Select a saved version to restore first.');
      return;
    }

    setLoading(true);
    try {
      await updateSectionContent(section.id, version.content);
      await createVersionRecord(section.id, 'restore-version', `Restored version ${version.version_number}`, version.content);
      setSuccess(`Restored version ${version.version_number} for ${section.title}.`);
    } catch (error: any) {
      setError(error.message || 'Unable to restore the selected version.');
    } finally {
      setLoading(false);
    }
  };

  const saveAssignment = async () => {
    if (!user?.id) {
      setError('You must be logged in to save your work');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const selectedSubject = 'As specified in the prompt';
      const content = aiResponse || activeSection?.content || '';
      if (!content) {
        setError('Nothing to save yet. Generate or type some content first.');
        return;
      }
      const { error: insertError } = await supabase.from('assignment_history').insert({
        student_id: user.id,
        title: workspaceTitle || assignmentTitle,
        assignment_type: 'As requested in the prompt',
        subject: workspaceSubject || selectedSubject,
        content,
        follow_ups: allFollowUps,
        created_at: new Date().toISOString(),
      });

      if (insertError) throw insertError;

      setSuccess('✓ Assignment saved successfully to your history!');
      setTimeout(() => {
        setSuccess('');
        // Reset form
        setAssignmentTitle('');
        setAiResponse('');
        setAllFollowUps([]);
        setFollowUpQuestion('');
      }, 2000);
    } catch (error: any) {
      console.error('Save Error:', error);
      setError(error.message || 'Error saving assignment.');
    } finally {
      setLoading(false);
    }
  };

  const loadAssignmentHistory = async () => {
    if (!user?.id) return;

    setHistoryLoading(true);
    setError('');

    try {
      const { data, error: fetchError } = await supabase
        .from('assignment_history')
        .select('*')
        .eq('student_id', user.id)
        .eq('is_deleted', false)
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;

      setAssignmentHistory(data || []);
      if (!data || data.length === 0) {
        setSuccess('No saved assignments yet. Generate one to get started!');
      }
    } catch (error: any) {
      console.error('Load History Error:', error);
      setError(error.message || 'Error loading assignment history.');
    } finally {
      setHistoryLoading(false);
    }
  };

  const deleteAssignment = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this assignment?')) {
      return;
    }

    setLoading(true);
    setError('');

    try {
      const { error: updateError } = await supabase
        .from('assignment_history')
        .update({ is_deleted: true })
        .eq('id', id)
        .eq('student_id', user?.id);

      if (updateError) throw updateError;

      setAssignmentHistory(assignmentHistory.filter((a) => a.id !== id));
      setSuccess('Assignment deleted successfully');
      setTimeout(() => setSuccess(''), 2000);
    } catch (error: any) {
      console.error('Delete Error:', error);
      setError(error.message || 'Error deleting assignment.');
    } finally {
      setLoading(false);
    }
  };

  const loadEnrolledClasses = async () => {
    if (!user?.id) return;

    setClassesLoading(true);
    setError('');

    try {
      // Fetch enrolled classes from database
      const { data: enrollments, error: enrollError } = await supabase
        .from('class_enrollments')
        .select('class_id, enrollment_date')
        .eq('student_id', user.id)
        .eq('status', 'active')
        .order('enrollment_date', { ascending: false });

      if (enrollError) throw enrollError;

      const classIds = (enrollments || []).map((item) => item.class_id).filter(Boolean);
      const { data: classRows, error: classError } = classIds.length > 0
        ? await supabase
            .from('classes')
            .select('id, name, subject, teacher_id')
            .in('id', classIds)
        : { data: [], error: null };

      if (classError) throw classError;

      const classById = new Map((classRows || []).map((classRow) => [classRow.id, classRow]));
      const classes = (enrollments || []).map((item: any) => ({
        id: item.class_id,
        name: classById.get(item.class_id)?.name || 'Class',
        subject: classById.get(item.class_id)?.subject || 'General',
        teacher: classById.get(item.class_id)?.teacher_id || 'Teacher',
        enrolledDate: item.enrollment_date,
      }));

      setEnrolledClasses(classes);

      if (classes.length === 0) {
        setError('No enrolled classes found. You will be able to use the AI assistant once you are enrolled in classes.');
      }
    } catch (error: any) {
      console.error('Load Classes Error:', error);
      setError(error.message || 'Error loading enrolled classes.');
    } finally {
      setClassesLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setSuccess('Copied to clipboard!');
    setTimeout(() => setSuccess(''), 2000);
  };

  useEffect(() => {
    if (workspaceAssignmentId) {
      loadWorkspaceSections(workspaceAssignmentId);
    }
  }, [workspaceAssignmentId]);

  const activeSection = assignmentSections.find((section) => section.id === activeSectionId) || assignmentSections[0];
  const selectedVersion = versionHistory.find((item) => item.id === selectedVersionId) || null;
  const startNewChat = () => {
    clearAttachments();
    activeConversationIdRef.current = null;
    conversationConfigRef.current = {};
    setActiveConversationId(null);
    setChatMessages([]);
    setDocumentImages([]);
    setChatInput('');
    setComposerMode('chat');
    setAssignmentTitle('');
    setAiResponse('');
    setAllFollowUps([]);
    setFollowUpQuestion('');
    setAssignmentSections([]);
    setWorkspaceAssignmentId('');
    setWorkspaceTitle('');
    setWorkspaceSubject('');
    setActiveSectionId('');
    setVersionHistory([]);
    setError('');
    setSuccess('');
  };
  const themeOptions = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
  ] as const;

  return (
    <div className={`vindi-edu-ai-assistant space-y-6 ${theme === 'dark' ? 'text-slate-100' : 'text-slate-900'}`}>
      {/* Error/Success Messages */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center gap-3 text-rose-700 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {success && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-center gap-3 text-emerald-700 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-200">
          <CheckCircle className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm">{success}</p>
        </div>
      )}

      {activeTab !== 'generate' && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-2 px-3 dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowSidebarNav((s) => !s)}
              className="flex items-center gap-2 rounded-lg bg-purple-50 px-3 py-2 text-sm font-medium text-purple-700"
            >
              <PanelLeft className="h-4 w-4" />
              Menu
            </button>
            <h3 className="text-sm font-semibold">AI Assignment Assistant</h3>
          </div>
          <div className="flex items-center gap-2">
            {themeOptions.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setTheme(id as any)}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition ${
                  theme === id
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Sidebar nav overlay for compact navigation */}
      {activeTab !== 'generate' && showSidebarNav && (
        <div className="fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/30" onClick={() => setShowSidebarNav(false)} />
          <aside className="absolute left-0 top-0 h-full w-64 bg-white border-r border-gray-200 p-4 dark:bg-slate-900 dark:border-slate-700">
            <div className="flex flex-col gap-2">
              {[
                { id: 'generate', label: 'Generate Project', icon: Sparkles },
                { id: 'history', label: 'My History', icon: History },
                { id: 'classes', label: 'My Classes', icon: BookOpen },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => { setActiveTab(id as any); setShowSidebarNav(false); }}
                  className={`w-full text-left rounded-lg px-3 py-2 text-sm transition ${activeTab === id ? 'bg-purple-600 text-white' : 'text-slate-700 hover:bg-slate-50'}`}
                >
                  <div className="flex items-center gap-2">
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </div>
                </button>
              ))}
            </div>
          </aside>
        </div>
      )}

      {/* Generate Tab */}
      {activeTab === 'generate' && (
        <div className="vindi-edu-ai-generate space-y-4">
          <AIChatInterface
            messages={chatMessages}
            input={chatInput}
            onInputChange={setChatInput}
            onSend={handleChatSubmit}
            loading={chatLoading || loading || streaming}
            mode={composerMode}
            onModeChange={setComposerMode}
            attachments={attachedFiles}
            onAttach={handleAttachmentUpload}
            onRemoveAttachment={removeAttachment}
            onNewChat={startNewChat}
            onOpenHistory={() => setActiveTab('history')}
            onOpenClasses={() => setActiveTab('classes')}
            savedConversations={savedConversations}
            activeConversationId={activeConversationId}
            onSelectConversation={openSavedConversation}
            onRenameConversation={renameConversation}
            onDeleteConversation={(id) => { void removeConversation(id); }}
            onEditPoster={editPoster}
            onDeletePoster={(index) => { void deletePoster(index); }}
            onDownloadPoster={(message) => { void downloadPoster(message); }}
            onExportDocument={exportDocument}
            posterSavingIndex={posterSavingIndex}
            assignmentTitle={assignmentTitle}
          />

        </div>
      )}

      {/* History Tab */}
      {activeTab === 'history' && (
        <div className="vindi-edu-ai-tab-content space-y-4">
          <h3 className="font-bold text-gray-900 flex items-center gap-2">
            <History className="w-5 h-5 text-purple-600" />
            Your Assignment History
          </h3>

          {historyLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
            </div>
          ) : assignmentHistory.length === 0 ? (
            <div className="bg-gray-50 rounded-xl p-8 text-center text-gray-600">
              <BookOpen className="w-12 h-12 mx-auto mb-3 opacity-40" />
              <p className="font-medium">No saved assignments yet</p>
              <p className="text-sm mt-1">Generate and save an assignment to see it here</p>
            </div>
          ) : (
            <div className="grid gap-4">
              {assignmentHistory.map((assignment) => (
                <div
                  key={assignment.id}
                  className="bg-white border border-gray-200 rounded-xl p-4 hover:shadow-md transition"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1 min-w-0">
                      <h4 className="font-medium text-gray-900 truncate">
                        {assignment.title}
                      </h4>
                      <div className="flex flex-wrap gap-2 mt-2">
                        <span className="inline-flex items-center gap-1 bg-purple-100 text-purple-700 px-2.5 py-0.5 rounded-full text-xs font-medium">
                          {assignment.assignment_type}
                        </span>
                        <span className="inline-flex items-center gap-1 bg-blue-100 text-blue-700 px-2.5 py-0.5 rounded-full text-xs font-medium">
                          {assignment.subject}
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={() => deleteAssignment(assignment.id)}
                      disabled={loading}
                      className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 p-2 rounded-lg transition flex-shrink-0"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>

                  <p className="text-xs text-gray-500 flex items-center gap-1 mb-3">
                    <Clock className="w-3.5 h-3.5" />
                    {new Date(assignment.created_at).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>

                  <div className="bg-gray-50 rounded-lg p-3 max-h-32 overflow-y-auto text-sm text-gray-700 mb-3 whitespace-pre-wrap">
                    {assignment.content.substring(0, 300)}
                    {assignment.content.length > 300 ? '...' : ''}
                  </div>

                  {assignment.follow_ups && assignment.follow_ups.length > 0 && (
                    <div className="text-xs text-gray-500 mb-3">
                      💬 {assignment.follow_ups.length} follow-up{assignment.follow_ups.length !== 1 ? 's' : ''}
                    </div>
                  )}

                  <button
                    onClick={() => copyToClipboard(assignment.content)}
                    className="w-full bg-blue-50 hover:bg-blue-100 text-blue-700 font-medium py-2 rounded-lg transition flex items-center justify-center gap-2 text-sm"
                  >
                    <Copy className="w-4 h-4" />
                    Copy Full Content
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Classes Tab */}
      {activeTab === 'classes' && (
        <div className="vindi-edu-ai-tab-content space-y-4">
          <h3 className="font-bold text-gray-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-purple-600" />
            Your Enrolled Classes
          </h3>

          {classesLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
            </div>
          ) : enrolledClasses.length === 0 ? (
            <div className="bg-gray-50 rounded-xl p-8 text-center text-gray-600">
              <BookOpen className="w-12 h-12 mx-auto mb-3 opacity-40" />
              <p className="font-medium">No enrolled classes</p>
              <p className="text-sm mt-1">Enroll in classes to see them here</p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {enrolledClasses.map((cls) => (
                <div
                  key={cls.id}
                  className="bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-4 hover:shadow-md transition cursor-pointer"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1 min-w-0">
                      <h4 className="font-semibold text-gray-900 mb-1">{cls.name}</h4>
                      <p className="text-sm text-gray-600">{cls.subject}</p>
                    </div>
                  </div>

                  <div className="space-y-2 text-sm text-gray-700 mb-4 pb-4 border-b border-blue-200">
                    <p>
                      <span className="font-medium">👨‍🏫 Instructor:</span> {cls.teacher}
                    </p>
                    <p className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-gray-500" />
                      <span className="font-medium">Enrolled:</span>
                      {new Date(cls.enrolledDate).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </p>
                  </div>

                  <button className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 rounded-lg transition flex items-center justify-center gap-2">
                    <ArrowRight className="w-4 h-4" />
                    View Class
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
