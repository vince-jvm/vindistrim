import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase, SUPABASE_URL } from '@/lib/supabase';
import { MARKETING_STUDIO_PLANS } from '@/lib/marketingStudioPlans';
import { extractTextFromFile } from '@/lib/document-text-extractor';
import { toast } from '@/components/ui/use-toast';
import { useCart } from '@/contexts/CartContext';
import SubscriptionModal from '@/components/moc/SubscriptionModal';
import {
  Brain, Upload, FileText, Zap, Loader2, Copy, Download, Plus,
  AlertCircle, CheckCircle, X, ChevronDown, ChevronRight, Lock,
  Sparkles, RotateCw, Trash2, Share2, Maximize2
} from 'lucide-react';

interface AssignmentDoc {
  id: string;
  title: string;
  originalFile: string;
  fileType: string;
  uploadedAt: string;
  generatedContent: string;
  status: 'analyzing' | 'ready' | 'error';
  freeGeneration: boolean;
  expansionHistory: Array<{
    version: number;
    content: string;
    timestamp: string;
    prompt: string;
  }>;
}

const AIAssistant: React.FC = () => {
  const { user } = useAuth();
  const { cart, cartTotal } = useCart();
  const [activeTab, setActiveTab] = useState<'upload' | 'history' | 'pricing'>('upload');
  const [documents, setDocuments] = useState<AssignmentDoc[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<AssignmentDoc | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [generatedContent, setGeneratedContent] = useState('');
  const [expansionPrompt, setExpansionPrompt] = useState('');
  const [isExpanding, setIsExpanding] = useState(false);
  const [assignmentCollapsed, setAssignmentCollapsed] = useState(false);
  const [sectionName, setSectionName] = useState('');
  const [requirements, setRequirements] = useState('');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [userGenerations, setUserGenerations] = useState(0);
  const [hasPaidPlan, setHasPaidPlan] = useState(false);
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [showExpandModal, setShowExpandModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Load user's documents on mount
  useEffect(() => {
    if (user?.id) {
      loadDocuments();
      loadUserGenerationCount();
    }
  }, [user?.id]);

  const loadDocuments = async () => {
    try {
      const { data, error } = await supabase
        .from('ai_assignment_documents')
        .select('*')
        .eq('user_id', user?.id)
        .order('uploaded_at', { ascending: false });

      if (error) throw error;
      setDocuments(data || []);
    } catch (error) {
      console.error('Error loading documents:', error);
    }
  };

  const loadUserGenerationCount = async () => {
    try {
      const { data, error } = await supabase
        .from('ai_generations')
        .select('id')
        .eq('user_id', user?.id)
        .eq('free_generation', true);

      if (error) throw error;
      setUserGenerations(data?.length || 0);

      const { data: subscription } = await supabase
        .from('app_subscriptions')
        .select('plan')
        .eq('user_id', user?.id)
        .eq('status', 'active')
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      setHasPaidPlan(!!subscription && subscription.plan !== 'free');
    } catch (error) {
      console.error('Error loading generation count:', error);
    }
  };

  const canGenerateFree = userGenerations === 0;
  const canGenerate = canGenerateFree || hasPaidPlan;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/png',
      'image/jpeg',
      'image/jpg',
      'image/webp',
      'image/gif',
    ];

    if (!validTypes.includes(file.type) && !file.name.match(/\.(pdf|doc|docx|png|jpg|jpeg|webp|gif)$/i)) {
      toast({
        title: 'Invalid file type',
        description: 'Please upload an image, PDF, or Word document',
        variant: 'destructive',
      });
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      toast({
        title: 'File too large',
        description: 'Maximum file size is 15MB',
        variant: 'destructive',
      });
      return;
    }

    setUploadedFile(file);
  };

  const generateAssignment = async () => {
    if (!uploadedFile || !docTitle.trim()) {
      toast({
        title: 'Missing information',
        description: 'Please provide a title and upload a file',
        variant: 'destructive',
      });
      return;
    }

    if (!canGenerate) {
      setShowSubscriptionModal(true);
      return;
    }

    setIsAnalyzing(true);

    try {
      // Upload file to Supabase storage
      const fileExt = uploadedFile.name.split('.').pop();
      const fileName = `${user?.id}/${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('assignment-documents')
        .upload(fileName, uploadedFile);

      if (uploadError) throw uploadError;

      let extractedText = '';
      const fileNameLower = uploadedFile.name.toLowerCase();

      try {
        if (fileNameLower.match(/\.(png|jpg|jpeg|gif|webp)$/)) {
          extractedText = `[Image attachment: ${uploadedFile.name}] The assistant should analyze the visual content and answer based on the image details.`;
        } else {
          extractedText = await extractTextFromFile(uploadedFile);
        }
      } catch (fileReadError) {
        console.warn('Unable to fully read uploaded file; falling back to filename-based context.', fileReadError);
        extractedText = `[Attachment: ${uploadedFile.name}] The assistant should use the uploaded material as source context when responding.`;
      }

      // Create document record
      const docId = `doc_${Date.now()}`;
      const { error: docError } = await supabase
        .from('ai_assignment_documents')
        .insert({
          id: docId,
          user_id: user?.id,
          title: docTitle,
          original_file: fileName,
          file_type: fileExt,
          status: 'analyzing',
          free_generation: canGenerateFree,
        });

      if (docError) throw docError;

      // Get auth token for backend call
      const session = await supabase.auth.getSession();
      const token = session?.data?.session?.access_token;

      if (!token) throw new Error('Authentication required');

      // Call AI generation function via Supabase edge function
      const instruction = sectionName.trim()
        ? `Generate the section "${sectionName.trim()}" in full using the uploaded material. Produce the complete section content including title, objectives, step-by-step activities, examples, and any assessment guidance. ${requirements || ''}`
        : `Create a complete, ready-to-use assignment package for a tertiary student using the uploaded material. Include a clear title, objectives, learning outcomes, step-by-step activities, assessment rubric, and a polished final deliverable. Do not just explain how to do it; produce the actual project or assignment content including tasks, prompts, submission guidance, and grading criteria. ${requirements || ''}`;

      const response = await fetch(
        `${SUPABASE_URL}/functions/v1/ai-generate-assignment`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            documentId: docId,
            documentTitle: docTitle,
            extractedText: extractedText,
            fileType: fileExt,
            sectionName: sectionName || undefined,
            instruction,
          }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to generate assignment');
      }

      const result = await response.json();

      setGeneratedContent(result.generatedContent);
      setSelectedDocId(docId);
      setUploadedFile(null);
      setDocTitle('');
      loadDocuments();
      loadUserGenerationCount();

      toast({
        title: 'Assignment generated successfully!',
        description: 'Your AI-assisted assignment is ready.',
      });
    } catch (error) {
      console.error('Error generating assignment:', error);
      toast({
        title: 'Error generating assignment',
        description: error instanceof Error ? error.message : 'Please try again',
        variant: 'destructive',
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const expandContent = async (docId: string) => {
    if (!expansionPrompt.trim()) {
      toast({
        title: 'Enter expansion request',
        description: 'Please describe what you want to expand',
      });
      return;
    }

    setIsExpanding(true);

    try {
      // Get auth token for backend call
      const session = await supabase.auth.getSession();
      const token = session?.data?.session?.access_token;

      if (!token) throw new Error('Authentication required');

      const response = await fetch(
        `${SUPABASE_URL}/functions/v1/ai-expand-assignment`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            documentId: docId,
            expansionPrompt: `Turn the existing assignment into a fully actionable deliverable for the requested level. If the prompt asks for project or assignment development, create the actual task content, sub-questions, milestones, and rubric. Do not only instruct the student; generate the final assignment package itself. ${expansionPrompt}`,
          }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to expand assignment');
      }

      const result = await response.json();

      setGeneratedContent(result.expandedContent);
      setExpansionPrompt('');
      setShowExpandModal(false);
      loadDocuments();

      toast({
        title: 'Content expanded successfully!',
        description: 'Your previous content is preserved in version history.',
      });
    } catch (error) {
      console.error('Error expanding assignment:', error);
      toast({
        title: 'Error expanding content',
        description: error instanceof Error ? error.message : 'Please try again',
        variant: 'destructive',
      });
    } finally {
      setIsExpanding(false);
    }
  };

  const deleteDocument = async (docId: string) => {
    if (!window.confirm('Are you sure you want to delete this document?')) return;

    try {
      await supabase
        .from('ai_assignment_documents')
        .delete()
        .eq('id', docId);

      loadDocuments();
      toast({
        title: 'Document deleted',
      });
    } catch (error) {
      toast({
        title: 'Error deleting document',
        variant: 'destructive',
      });
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: 'Copied to clipboard!' });
  };

  const downloadContent = (docId: string, content: string) => {
    const element = document.createElement('a');
    element.setAttribute('href', 'data:text/plain;charset=utf-8,' + encodeURIComponent(content));
    element.setAttribute('download', `assignment_${docId}.txt`);
    element.style.display = 'none';
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-950 via-gray-900 to-black pt-24 md:pt-32">
      {/* Header */}
      <div className="sticky top-0 z-40 bg-gray-900/80 backdrop-blur-sm border-b border-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-500 to-blue-600 flex items-center justify-center">
                <Brain className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-white">AI Assignment Assistant</h1>
                <p className="text-sm text-gray-400">Powered by Advanced LLM Technology</p>
              </div>
            </div>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 hover:bg-gray-800 rounded-lg"
            >
              <ChevronDown className="w-6 h-6 text-white" />
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex justify-center">
        <div className="w-full">
        {/* Tab Navigation */}
        <div className="flex gap-2 mb-8 border-b border-gray-800 justify-center flex-wrap">
          {[
            { id: 'upload', label: 'Generate Assignment', icon: <Upload className="w-4 h-4" /> },
            { id: 'history', label: 'My Documents', icon: <FileText className="w-4 h-4" /> },
            { id: 'pricing', label: 'Plans & Pricing', icon: <Sparkles className="w-4 h-4" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3 py-3 font-medium text-xs sm:text-sm flex items-center gap-1.5 border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-purple-500 text-purple-400'
                  : 'border-transparent text-gray-400 hover:text-white'
              }`}
            >
              {tab.icon}
              <span className="hidden sm:inline">{tab.label}</span>
              <span className="sm:hidden">{tab.shortLabel}</span>
            </button>
          ))}
        </div>

        {/* Upload Tab */}
        {activeTab === 'upload' && (
          <div className="flex flex-col lg:flex-row justify-center gap-8 items-start">
            {/* Upload Section (collapsible) */}
            {!assignmentCollapsed ? (
              <div className="w-full lg:w-2xl">
              <div className="bg-gray-900/50 border border-gray-800 rounded-2xl p-8 space-y-6">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-white mb-2">Upload Your Materials</h2>
                    <p className="text-gray-400">Attach files and optionally request a specific section or chapter to generate.</p>
                  </div>
                  <div>
                    <button onClick={() => setAssignmentCollapsed(true)} className="text-sm px-3 py-1 rounded bg-gray-800 hover:bg-gray-700">Collapse</button>
                  </div>
                </div>

                {/* File Upload Area */}
                <div className="border-2 border-dashed border-gray-700 rounded-xl p-8 text-center hover:border-purple-500/50 transition-colors">
                  <input
                    type="file"
                    id="file-upload"
                    className="hidden"
                    accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.gif"
                    onChange={handleFileUpload}
                  />
                  <label htmlFor="file-upload" className="cursor-pointer">
                    <Upload className="w-12 h-12 text-gray-600 mx-auto mb-4" />
                    <p className="text-white font-medium">
                      {uploadedFile ? uploadedFile.name : 'Drop your file here or click to browse'}
                    </p>
                    <p className="text-gray-400 text-sm mt-2">Images, PDF, or Word files (max 15MB)</p>
                  </label>
                </div>

                {/* Title Input */}
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">Assignment Title</label>
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="Enter assignment or project title"
                    className="w-full px-4 py-2 bg-gray-800/50 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">Section / Chapter (optional)</label>
                  <input
                    type="text"
                    value={sectionName}
                    onChange={(e) => setSectionName(e.target.value)}
                    placeholder="e.g., Chapter 1: Background"
                    className="w-full px-4 py-2 bg-gray-800/50 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">Additional Requirements (optional)</label>
                  <textarea
                    value={requirements}
                    onChange={(e) => setRequirements(e.target.value)}
                    placeholder="Any constraints, word limits, or specific instructions"
                    className="w-full px-4 py-2 bg-gray-800/50 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-purple-500"
                    rows={3}
                  />
                </div>

                {/* Free Generation Info */}
                {canGenerateFree ? (
                  <div className="p-4 bg-green-500/10 border border-green-500/30 rounded-lg flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-green-400 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-green-400">Free Generation Available!</p>
                      <p className="text-sm text-green-400/80">You can generate one free assignment before needing to upgrade</p>
                    </div>
                  </div>
                ) : hasPaidPlan ? (
                  <div className="p-4 bg-green-500/10 border border-green-500/30 rounded-lg flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-green-400 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-green-400">Subscription Active</p>
                      <p className="text-sm text-green-400/80">Your plan includes continued AI assignment generation.</p>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-lg flex items-start gap-3">
                    <Lock className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="font-medium text-amber-400">Upgrade to Continue</p>
                      <p className="text-sm text-amber-400/80">You've used your free generation. Upgrade your plan to generate more assignments</p>
                    </div>
                    <button onClick={() => setShowSubscriptionModal(true)} className="shrink-0 rounded-lg bg-amber-400 px-3 py-2 text-sm font-semibold text-gray-950 hover:bg-amber-300">
                      View plans
                    </button>
                  </div>
                )}

                {/* Generate Button */}
                <button
                  onClick={generateAssignment}
                  disabled={isAnalyzing || !uploadedFile || !docTitle.trim() || !canGenerate}
                  className="w-full py-3 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-lg flex items-center justify-center gap-2 transition-all"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Analyzing & Generating...
                    </>
                  ) : (
                    <>
                      <Zap className="w-4 h-4" />
                      Generate with AI
                    </>
                  )}
                </button>
                </div>
              </div>
            ) : (
              <div className="w-16 lg:w-16 flex items-start">
                <button onClick={() => setAssignmentCollapsed(false)} className="px-2 py-2 rounded-lg bg-gray-800 text-white">Open</button>
              </div>
            )}

            {/* Generated Content Preview */}
            {generatedContent && (
              <div className="bg-gray-900/50 border border-gray-800 rounded-2xl p-6 space-y-4 h-fit sticky top-24">
                <h3 className="text-lg font-bold text-white">Generated Assignment</h3>
                <div className="bg-gray-800/50 rounded-lg p-4 max-h-96 overflow-y-auto text-gray-300 text-sm leading-relaxed">
                  {generatedContent.slice(0, 500)}...
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => copyToClipboard(generatedContent)}
                    className="flex-1 px-3 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-sm flex items-center justify-center gap-2"
                  >
                    <Copy className="w-4 h-4" />
                    Copy
                  </button>
                  <button
                    onClick={() => downloadContent(selectedDocId || '', generatedContent)}
                    className="flex-1 px-3 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-sm flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    Download
                  </button>
                </div>
                <button
                  onClick={() => setShowExpandModal(true)}
                  className="w-full px-3 py-2 bg-purple-600/20 hover:bg-purple-600/30 text-purple-400 rounded-lg text-sm flex items-center justify-center gap-2"
                >
                  <Maximize2 className="w-4 h-4" />
                  Ask for Expansion
                </button>
              </div>
            )}
          </div>
        )}

        {/* History Tab */}
        {activeTab === 'history' && (
          <div className="max-w-4xl mx-auto space-y-4">
            <h2 className="text-xl font-bold text-white mb-6">Your Generated Assignments</h2>
            {documents.length === 0 ? (
              <div className="text-center py-12">
                <FileText className="w-12 h-12 text-gray-600 mx-auto mb-4" />
                <p className="text-gray-400">No assignments generated yet</p>
              </div>
            ) : (
              documents.map((doc) => (
                <div key={doc.id} className="bg-gray-900/50 border border-gray-800 rounded-xl p-6 space-y-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <h3 className="text-lg font-bold text-white">{doc.title}</h3>
                      <p className="text-sm text-gray-400">
                        {new Date(doc.uploadedAt).toLocaleDateString()}
                        {doc.freeGeneration && <span className="ml-2 text-xs bg-green-500/20 text-green-400 px-2 py-1 rounded">Free</span>}
                      </p>
                    </div>
                    <button
                      onClick={() => deleteDocument(doc.id)}
                      className="p-2 hover:bg-gray-800 rounded-lg text-gray-400 hover:text-red-400"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="text-sm text-gray-300 line-clamp-3">{doc.generatedContent}</div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setSelectedDocId(doc.id);
                        setGeneratedContent(doc.generatedContent);
                      }}
                      className="flex-1 px-3 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-sm"
                    >
                      View Full
                    </button>
                    <button
                      onClick={() => setShowExpandModal(true)}
                      className="flex-1 px-3 py-2 bg-purple-600/20 hover:bg-purple-600/30 text-purple-400 rounded-lg text-sm"
                    >
                      Expand
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Pricing Tab */}
        {activeTab === 'pricing' && (
          <div className="flex justify-center">
            <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-6 max-w-6xl w-full">
            {[
              {
                name: MARKETING_STUDIO_PLANS.starter.name,
                price: `$${MARKETING_STUDIO_PLANS.starter.priceUsd}`,
                period: '/month',
                features: [`${MARKETING_STUDIO_PLANS.starter.videos} videos`, `${MARKETING_STUDIO_PLANS.starter.posters} posters`, `${MARKETING_STUDIO_PLANS.starter.text} AI text generations`],
              },
              {
                name: MARKETING_STUDIO_PLANS.pro.name,
                price: `$${MARKETING_STUDIO_PLANS.pro.priceUsd}`,
                period: '/month',
                features: [`${MARKETING_STUDIO_PLANS.pro.videos} videos`, `${MARKETING_STUDIO_PLANS.pro.posters} posters`, `${MARKETING_STUDIO_PLANS.pro.text.toLocaleString()} AI text generations`],
              },
              {
                name: MARKETING_STUDIO_PLANS.premium.name,
                price: `$${MARKETING_STUDIO_PLANS.premium.priceUsd}`,
                period: '/month',
                features: [`${MARKETING_STUDIO_PLANS.premium.videos} videos`, `${MARKETING_STUDIO_PLANS.premium.posters} posters`, `${MARKETING_STUDIO_PLANS.premium.text.toLocaleString()} AI text generations`],
              },
              {
                name: MARKETING_STUDIO_PLANS.enterprise.name,
                price: `$${MARKETING_STUDIO_PLANS.enterprise.priceUsd}`,
                period: '/month',
                features: ['Unlimited videos', 'Unlimited posters', 'Unlimited AI text generations'],
              },
            ].map((plan, idx) => (
              <div
                key={idx}
                className={`rounded-xl border-2 p-6 space-y-4 ${
                  plan.popular
                    ? 'border-purple-500 bg-purple-500/10'
                    : 'border-gray-800 bg-gray-900/50'
                }`}
              >
                {plan.popular && (
                  <span className="inline-block px-2 py-1 text-xs font-bold text-purple-400 bg-purple-500/20 rounded">
                    MOST POPULAR
                  </span>
                )}
                <h3 className="text-lg font-bold text-white">{plan.name}</h3>
                <div>
                  <span className="text-3xl font-bold text-white">{plan.price}</span>
                  <span className="text-gray-400">{plan.period}</span>
                </div>
                <ul className="space-y-2 text-sm text-gray-300">
                  {plan.features.map((feature, i) => (
                    <li key={i}>{feature}</li>
                  ))}
                </ul>
                <button
                  onClick={() => setShowSubscriptionModal(true)}
                  className={`w-full py-2 rounded-lg font-medium transition-colors ${
                    plan.popular
                      ? 'bg-purple-600 hover:bg-purple-700 text-white'
                      : 'bg-gray-800 hover:bg-gray-700 text-white'
                  }`}
                >
                  Choose Plan
                </button>
              </div>
            ))}
            </div>
          </div>
        )}
      </div>
        </div>

      <SubscriptionModal isOpen={showSubscriptionModal} onClose={() => setShowSubscriptionModal(false)} />

      {/* Expansion Modal */}
      {showExpandModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Expand Your Content</h3>
              <button
                onClick={() => setShowExpandModal(false)}
                className="p-2 hover:bg-gray-800 rounded-lg"
              >
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <textarea
              value={expansionPrompt}
              onChange={(e) => setExpansionPrompt(e.target.value)}
              placeholder="What would you like me to expand? e.g., 'Add more examples' or 'Explain this section better'"
              className="w-full h-24 px-4 py-3 bg-gray-800/50 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-purple-500"
            />
            <div className="flex gap-2">
              <button
                onClick={() => setShowExpandModal(false)}
                className="flex-1 px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={() => expandContent(selectedDocId || '')}
                disabled={isExpanding || !expansionPrompt.trim()}
                className="flex-1 px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded-lg flex items-center justify-center gap-2"
              >
                {isExpanding ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Expanding...
                  </>
                ) : (
                  <>
                    <RotateCw className="w-4 h-4" />
                    Expand
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AIAssistant;
