/**
 * Academic AI - Main Components
 * UI components for tertiary student assistance
 */

import React, { useState, useRef } from 'react';
import { Upload, Loader2, FileText, BookOpen, Sparkles, ChevronDown, Check, X, Settings } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import {
  useAcademicSession,
  useAssignmentDocument,
  useGeneratedContent,
  useResearchSources,
  useCitations,
  useStreamingGeneration,
} from '@/hooks/useAcademicAI';

interface AcademicAssistantProps {
  assignmentId: string;
  userId: string;
  onClose?: () => void;
}

/**
 * Main Academic Assistant Component
 */
export const AcademicAssistant: React.FC<AcademicAssistantProps> = ({
  assignmentId,
  userId,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'editor' | 'research' | 'citations'>('editor');
  const [selectedModel, setSelectedModel] = useState<'deepseek' | 'qwen' | 'llama'>('qwen');
  const [currentSection, setCurrentSection] = useState<string>('introduction');

  const { session, loading, generateContent, expandSection } = useAcademicSession(
    assignmentId,
    userId,
    selectedModel
  );

  const { sections } = useGeneratedContent(assignmentId);
  const { sources } = useResearchSources(assignmentId);
  const { bibliography } = useCitations(assignmentId, 'APA');
  const { isStreaming, streamedContent, appendContent } = useStreamingGeneration();

  const [userPrompt, setUserPrompt] = useState('');
  const [expandOpen, setExpandOpen] = useState(false);
  const [expandInstruction, setExpandInstruction] = useState('');

  const handleGenerate = async () => {
    if (!userPrompt.trim()) {
      toast({ title: 'Error', description: 'Please enter a prompt' });
      return;
    }

    try {
      await generateContent(currentSection, userPrompt, (chunk) => {
        appendContent(chunk);
      });

      toast({ title: 'Success', description: 'Content generated successfully' });
      setUserPrompt('');
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  };

  const handleExpand = async () => {
    const current = sections[currentSection];
    if (!current) {
      toast({ title: 'Error', description: 'No content to expand' });
      return;
    }

    try {
      await expandSection(current.id, expandInstruction, (chunk) => {
        appendContent(chunk);
      });

      toast({ title: 'Success', description: 'Content expanded successfully' });
      setExpandInstruction('');
      setExpandOpen(false);
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-gray-900 border-l border-gray-800">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-cyan-500/10 flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-cyan-300" />
          </div>
          <div>
            <h2 className="font-bold text-white">Academic Assistant</h2>
            <p className="text-xs text-gray-400">AI-powered writing co-pilot</p>
          </div>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-800 rounded-lg transition"
          >
            <X className="w-5 h-5 text-gray-400" />
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 px-6 py-3 border-b border-gray-800">
        <button
          onClick={() => setActiveTab('editor')}
          className={`px-4 py-2 rounded-lg font-medium transition text-sm ${
            activeTab === 'editor'
              ? 'bg-cyan-500/20 text-cyan-300'
              : 'text-gray-400 hover:text-gray-300'
          }`}
        >
          Editor
        </button>
        <button
          onClick={() => setActiveTab('research')}
          className={`px-4 py-2 rounded-lg font-medium transition text-sm ${
            activeTab === 'research'
              ? 'bg-cyan-500/20 text-cyan-300'
              : 'text-gray-400 hover:text-gray-300'
          }`}
        >
          Research ({sources.length})
        </button>
        <button
          onClick={() => setActiveTab('citations')}
          className={`px-4 py-2 rounded-lg font-medium transition text-sm ${
            activeTab === 'citations'
              ? 'bg-cyan-500/20 text-cyan-300'
              : 'text-gray-400 hover:text-gray-300'
          }`}
        >
          Citations
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'editor' && (
          <EditorTab
            currentSection={currentSection}
            setCurrentSection={setCurrentSection}
            sections={sections}
            userPrompt={userPrompt}
            setUserPrompt={setUserPrompt}
            isStreaming={isStreaming}
            streamedContent={streamedContent}
            onGenerate={handleGenerate}
            expandOpen={expandOpen}
            setExpandOpen={setExpandOpen}
            expandInstruction={expandInstruction}
            setExpandInstruction={setExpandInstruction}
            onExpand={handleExpand}
          />
        )}

        {activeTab === 'research' && (
          <ResearchTab sources={sources} />
        )}

        {activeTab === 'citations' && (
          <CitationsTab bibliography={bibliography} />
        )}
      </div>

      {/* Model Selection */}
      <div className="px-6 py-3 border-t border-gray-800 bg-gray-800/30">
        <div className="flex items-center gap-2 text-xs text-gray-400">
          <Settings className="w-4 h-4" />
          <span>Model:</span>
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value as any)}
            className="px-2 py-1 rounded bg-gray-700 text-gray-200 text-xs"
          >
            <option value="qwen">Qwen (Recommended)</option>
            <option value="deepseek">DeepSeek</option>
            <option value="llama">Llama3</option>
          </select>
        </div>
      </div>
    </div>
  );
};

/**
 * Editor Tab Component
 */
interface EditorTabProps {
  currentSection: string;
  setCurrentSection: (section: string) => void;
  sections: Record<string, any>;
  userPrompt: string;
  setUserPrompt: (prompt: string) => void;
  isStreaming: boolean;
  streamedContent: string;
  onGenerate: () => void;
  expandOpen: boolean;
  setExpandOpen: (open: boolean) => void;
  expandInstruction: string;
  setExpandInstruction: (instruction: string) => void;
  onExpand: () => void;
}

const EditorTab: React.FC<EditorTabProps> = ({
  currentSection,
  setCurrentSection,
  sections,
  userPrompt,
  setUserPrompt,
  isStreaming,
  streamedContent,
  onGenerate,
  expandOpen,
  setExpandOpen,
  expandInstruction,
  setExpandInstruction,
  onExpand,
}) => {
  const sectionOptions = [
    'Introduction',
    'Literature Review',
    'Methodology',
    'Results',
    'Discussion',
    'Conclusion',
  ];

  const currentContent = sections[currentSection.toLowerCase()]?.content || streamedContent;

  return (
    <div className="space-y-4 p-6">
      {/* Section Selector */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-gray-300">Section</label>
        <select
          value={currentSection}
          onChange={(e) => setCurrentSection(e.target.value)}
          className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white"
        >
          {sectionOptions.map((section) => (
            <option key={section} value={section.toLowerCase().replace(/\s+/g, '_')}>
              {section}
            </option>
          ))}
        </select>
      </div>

      {/* Prompt Input */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-gray-300">Instructions</label>
        <textarea
          value={userPrompt}
          onChange={(e) => setUserPrompt(e.target.value)}
          placeholder="Describe what you want this section to include..."
          className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white placeholder-gray-500 focus:border-cyan-500 outline-none resize-none h-24"
        />
      </div>

      {/* Generate Button */}
      <button
        onClick={onGenerate}
        disabled={isStreaming}
        className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-cyan-500 text-white font-medium hover:bg-cyan-600 disabled:opacity-50 disabled:cursor-not-allowed transition"
      >
        {isStreaming ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Generating...
          </>
        ) : (
          <>
            <Sparkles className="w-4 h-4" />
            Generate Content
          </>
        )}
      </button>

      {/* Expand Button */}
      {currentContent && (
        <button
          onClick={() => setExpandOpen(!expandOpen)}
          className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-purple-500/20 border border-purple-500/30 text-purple-300 font-medium hover:bg-purple-500/30 transition"
        >
          <ChevronDown className="w-4 h-4" />
          Expand Section
        </button>
      )}

      {/* Expand Options */}
      {expandOpen && (
        <div className="space-y-2 p-3 rounded-lg bg-gray-800/50 border border-gray-700">
          <p className="text-xs text-gray-400">How would you like to expand this?</p>
          <div className="space-y-2">
            {[
              'Add more academic depth',
              'Include real-world examples',
              'Add recent research findings',
              'Simplify technical language',
              'Add counter-arguments',
            ].map((option) => (
              <button
                key={option}
                onClick={() => {
                  setExpandInstruction(option);
                  onExpand();
                }}
                className="w-full text-left px-3 py-2 rounded text-sm text-gray-300 hover:bg-gray-700/50 transition"
              >
                {option}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Generated Content Preview */}
      {currentContent && (
        <div className="space-y-2">
          <label className="text-sm font-medium text-gray-300">Generated Content</label>
          <div className="p-4 rounded-lg bg-gray-800/50 border border-gray-700 max-h-48 overflow-y-auto text-sm text-gray-300 font-mono">
            {currentContent.substring(0, 500)}
            {currentContent.length > 500 && '...'}
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Research Tab Component
 */
const ResearchTab: React.FC<{ sources: any[] }> = ({ sources }) => {
  return (
    <div className="p-6 space-y-4">
      {sources.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <BookOpen className="w-12 h-12 text-gray-600 mb-4" />
          <p className="text-gray-400">No research sources yet</p>
          <p className="text-xs text-gray-500">Generate content to find related sources</p>
        </div>
      ) : (
        sources.map((source, idx) => (
          <div key={idx} className="p-3 rounded-lg bg-gray-800/50 border border-gray-700">
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <h4 className="font-medium text-white text-sm line-clamp-2">{source.source_title}</h4>
                <p className="text-xs text-gray-400 mt-1">
                  {source.source_authors?.join(', ') || 'Unknown author'}
                </p>
              </div>
              <span className="text-xs px-2 py-1 rounded bg-cyan-500/20 text-cyan-300">
                {Math.round(source.relevance_score * 100)}%
              </span>
            </div>
            {source.source_url && (
              <a
                href={source.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-cyan-400 hover:underline"
              >
                View Source →
              </a>
            )}
          </div>
        ))
      )}
    </div>
  );
};

/**
 * Citations Tab Component
 */
const CitationsTab: React.FC<{ bibliography: string }> = ({ bibliography }) => {
  return (
    <div className="p-6 space-y-4">
      {bibliography ? (
        <>
          <div className="space-y-2">
            <h4 className="font-medium text-white">Bibliography</h4>
            <div className="p-4 rounded-lg bg-gray-800/50 border border-gray-700 max-h-96 overflow-y-auto text-sm text-gray-300 space-y-3 font-mono">
              {bibliography.split('\n\n').map((citation, idx) => (
                <div key={idx} className="text-xs leading-relaxed">
                  {citation}
                </div>
              ))}
            </div>
          </div>
          <button className="w-full px-4 py-2 rounded-lg bg-cyan-500/20 border border-cyan-500/30 text-cyan-300 text-sm font-medium hover:bg-cyan-500/30 transition">
            Copy Bibliography
          </button>
        </>
      ) : (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <FileText className="w-12 h-12 text-gray-600 mb-4" />
          <p className="text-gray-400">No citations yet</p>
          <p className="text-xs text-gray-500">Citations will appear here as you generate content</p>
        </div>
      )}
    </div>
  );
};

export default AcademicAssistant;
