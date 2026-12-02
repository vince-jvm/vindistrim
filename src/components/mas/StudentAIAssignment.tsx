import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Brain, Loader, AlertCircle, CheckCircle, Copy } from 'lucide-react';
import assignmentService from '@/lib/assignmentService';
import { schoolSupabase as supabase } from '@/lib/schoolSupabase';

interface StudentAIAssignmentProps {
  studentId: string;
  assignmentId?: string;
  assignmentTitle?: string;
}

export default function StudentAIAssignment({
  studentId,
  assignmentId,
  assignmentTitle,
}: StudentAIAssignmentProps) {
  const [title, setTitle] = useState(assignmentTitle || '');
  const [description, setDescription] = useState('');
  const [aiResponse, setAiResponse] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [copied, setCopied] = useState(false);

  const handleGenerateAI = async () => {
    if (!title.trim() || !description.trim()) {
      setError('Please fill in title and description');
      return;
    }

    setIsLoading(true);
    setError('');
    setSuccess('');
    setAiResponse('');

    try {
      // Call the generate-ai function
      const prompt = `You are an expert academic assistant providing comprehensive answers to student assignments. The student has the following assignment:

Title: ${title}

Instructions/Description: ${description}

Please provide a complete, detailed, and well-structured answer to this assignment. Your response should include:

1. **Introduction/Overview**: Start with a comprehensive introduction explaining the topic and main concepts
2. **Detailed Analysis**: Provide in-depth paragraphs exploring the subject matter with relevant examples and explanations
3. **Key Points**: Elaborate on critical concepts with detailed paragraphs
4. **Supporting Evidence**: Include relevant data, theories, examples, or case studies as applicable
5. **Detailed Explanation**: Write multiple paragraphs (at least 3-5) providing thorough coverage of the topic
6. **Conclusion**: Summarize the key findings and insights

Requirements:
- Write in professional academic style with proper grammar and structure
- Use clear paragraphs, not bullet points (except where necessary)
- Provide comprehensive coverage of the topic
- Include specific examples and practical applications
- Ensure the answer is complete and can be used for reference and learning
- Write with sufficient detail and depth appropriate for the assignment level
- Format with proper paragraph breaks and organization`;

      const response = await supabase.functions.invoke('generate-ai', {
        body: { prompt },
      });

      if (response.error) throw response.error;

      const generatedText = response.data?.response || response.data?.text || '';
      setAiResponse(generatedText);
      setSuccess('Complete assignment answer generated successfully!');

      // Save to AI attempts
      try {
        await assignmentService.saveAIAssignmentAttempt(
          studentId,
          assignmentId || null,
          title,
          description,
          description,
          generatedText,
          'assignment_writer',
          0 // tokens_used
        );
      } catch (err) {
        console.error('Error saving AI attempt:', err);
        // Don't fail the whole operation if saving fails
      }
    } catch (err) {
      console.error('Error generating AI response:', err);
      setError(err instanceof Error ? err.message : 'Failed to generate AI response');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyResponse = () => {
    navigator.clipboard.writeText(aiResponse);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Card className="w-full bg-slate-900 border-slate-700 p-6">
      <div className="flex items-center gap-2 mb-4">
        <Brain className="w-5 h-5 text-blue-400" />
        <h3 className="text-lg font-semibold text-white">AI Assignment Writer</h3>
        <span className="text-xs text-gray-500 ml-auto">Full Answer Generation</span>
      </div>

      <div className="space-y-4">
        {/* Title */}
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-1">
            Assignment Title
          </label>
          <Input
            placeholder="e.g., Understanding Photosynthesis"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={isLoading}
            className="bg-slate-800 border-slate-600 text-white placeholder-gray-500"
          />
        </div>

        {/* Description */}
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-1">
            Assignment Description/Instructions
          </label>
          <Textarea
            placeholder="Paste your assignment details here. The AI will generate comprehensive answers with full details and paragraphs..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={isLoading}
            rows={4}
            className="bg-slate-800 border-slate-600 text-white placeholder-gray-500"
          />
          <p className="text-xs text-gray-500 mt-1">
            💡 Tip: The more detailed your assignment description, the more comprehensive the AI response
          </p>
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-start gap-3 p-3 bg-red-900/20 border border-red-800 rounded text-red-300">
            <AlertCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
            <span className="text-sm">{error}</span>
          </div>
        )}

        {/* Success */}
        {success && (
          <div className="flex items-start gap-3 p-3 bg-green-900/20 border border-green-800 rounded text-green-300">
            <CheckCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
            <span className="text-sm">{success}</span>
          </div>
        )}

        {/* Generate Button */}
        <Button
          onClick={handleGenerateAI}
          disabled={isLoading || !title.trim() || !description.trim()}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 flex items-center justify-center gap-2"
        >
          {isLoading ? (
            <>
              <Loader className="w-4 h-4 animate-spin" />
              Generating Full Answer...
            </>
          ) : (
            <>
              <Brain className="w-4 h-4" />
              Generate Complete Answer
            </>
          )}
        </Button>

        {/* AI Response */}
        {aiResponse && (
          <div className="space-y-3">
            <div className="relative">
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Complete Assignment Answer:
              </label>
              <Textarea
                value={aiResponse}
                readOnly
                rows={8}
                className="bg-slate-800 border-slate-600 text-gray-200 placeholder-gray-500"
              />
              <Button
                onClick={handleCopyResponse}
                size="sm"
                className="absolute top-8 right-2 bg-slate-700 hover:bg-slate-600 text-gray-300"
              >
                {copied ? (
                  <>
                    <CheckCircle className="w-4 h-4 mr-1" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 mr-1" />
                    Copy
                  </>
                )}
              </Button>
            </div>

            <div className="p-3 bg-blue-900/20 border border-blue-800 rounded text-blue-300 text-sm">
              <p className="font-medium mb-1">� About this generated answer:</p>
              <ul className="list-disc list-inside space-y-1 text-xs">
                <li>This is a complete answer covering all aspects of the assignment</li>
                <li>Use this as a reference to understand the topic thoroughly</li>
                <li>Customize and adapt the content to your own understanding</li>
                <li>Review and enhance with your personal insights and analysis</li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
