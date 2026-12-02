/**
 * Academic AI - Document Processing Service
 * Extracts questions, instructions, and metadata from assignment documents
 */

import { supabase } from './supabase';
import * as fs from 'fs';
import * as path from 'path';

export interface AssignmentMetadata {
  title: string;
  description: string;
  questions: ExtractedQuestion[];
  wordCount?: number;
  referencingStyle?: string;
  requiredSections?: string[];
  deadline?: Date;
  marksAllocation?: Record<string, number>;
  rubric?: string;
  subjectArea?: string;
  difficultyLevel?: 'beginner' | 'intermediate' | 'advanced';
  keyTopics?: string[];
}

export interface ExtractedQuestion {
  questionNumber?: number;
  questionText: string;
  marks?: number;
  subQuestions?: ExtractedQuestion[];
  requiredFormat?: string;
}

export interface DocumentExtractionResult {
  extractedText: string;
  metadata: AssignmentMetadata;
  status: 'success' | 'partial' | 'failed';
  error?: string;
  processingTimeMs: number;
}

export class DocumentProcessor {
  /**
   * Process uploaded document and extract assignment metadata
   */
  async processDocument(
    assignmentId: string,
    fileBuffer: Buffer,
    fileName: string,
    fileType: 'pdf' | 'docx' | 'image' | 'txt'
  ): Promise<DocumentExtractionResult> {
    const startTime = Date.now();

    try {
      let extractedText = '';

      // Extract text based on file type
      switch (fileType) {
        case 'pdf':
          extractedText = await this.extractFromPDF(fileBuffer);
          break;
        case 'docx':
          extractedText = await this.extractFromDOCX(fileBuffer);
          break;
        case 'image':
          extractedText = await this.extractFromImage(fileBuffer);
          break;
        case 'txt':
          extractedText = fileBuffer.toString('utf-8');
          break;
      }

      // Clean text
      extractedText = this.cleanText(extractedText);

      // Extract metadata using LLM
      const metadata = await this.extractMetadataWithAI(extractedText);

      // Store context in database
      await supabase.from('assignment_context').insert([
        {
          assignment_id: assignmentId,
          extracted_text: extractedText,
          structured_questions: metadata.questions,
          subject_area: metadata.subjectArea,
          difficulty_level: metadata.difficultyLevel,
          content_tags: metadata.keyTopics,
          key_concepts: this.extractKeyConcepts(extractedText),
          tokens_used: Math.ceil(extractedText.length / 4),
          processing_time_ms: Date.now() - startTime,
        },
      ]);

      // Update assignment with metadata
      await supabase
        .from('academic_assignments')
        .update({
          questions: metadata.questions,
          word_count: metadata.wordCount,
          referencing_style: metadata.referencingStyle,
          required_sections: metadata.requiredSections,
          marks_allocation: metadata.marksAllocation,
          rubric: metadata.rubric,
          processing_status: 'extracted',
          extraction_result: metadata,
        })
        .eq('id', assignmentId);

      return {
        extractedText,
        metadata,
        status: 'success',
        processingTimeMs: Date.now() - startTime,
      };
    } catch (error: any) {
      console.error('Document processing error:', error);
      return {
        extractedText: '',
        metadata: {} as AssignmentMetadata,
        status: 'failed',
        error: error.message,
        processingTimeMs: Date.now() - startTime,
      };
    }
  }

  /**
   * Extract text from PDF
   */
  private async extractFromPDF(fileBuffer: Buffer): Promise<string> {
    try {
      // Using pdfplumber or PyPDF2
      // This would typically call a Python microservice or use node library
      const PdfParser = require('pdf-parse');
      const pdf = await PdfParser(fileBuffer);
      return pdf.text;
    } catch (error) {
      throw new Error('PDF extraction failed: ' + error);
    }
  }

  /**
   * Extract text from DOCX
   */
  private async extractFromDOCX(fileBuffer: Buffer): Promise<string> {
    try {
      // Using mammoth or docx library
      const mammoth = require('mammoth');
      const result = await mammoth.extractRawText({ buffer: fileBuffer });
      return result.value;
    } catch (error) {
      throw new Error('DOCX extraction failed: ' + error);
    }
  }

  /**
   * Extract text from image (OCR)
   */
  private async extractFromImage(fileBuffer: Buffer): Promise<string> {
    try {
      // Using Tesseract.js or call to external OCR service
      const Tesseract = require('tesseract.js');
      const worker = await Tesseract.createWorker();
      const result = await worker.recognize(fileBuffer);
      await worker.terminate();
      return result.data.text;
    } catch (error) {
      throw new Error('Image OCR failed: ' + error);
    }
  }

  /**
   * Clean and normalize extracted text
   */
  private cleanText(text: string): string {
    return text
      .replace(/\s+/g, ' ') // Remove extra whitespace
      .replace(/[\n\r]+/g, '\n') // Normalize line breaks
      .trim();
  }

  /**
   * Extract metadata using AI (LLM)
   */
  private async extractMetadataWithAI(text: string): Promise<AssignmentMetadata> {
    // This would call your LLM (DeepSeek, Qwen, or Llama)
    // Using Claude/GPT as example
    const prompt = `
Analyze this assignment document and extract the following information in JSON format:
{
  "title": "assignment title",
  "description": "brief description",
  "questions": [
    {
      "questionNumber": 1,
      "questionText": "the question",
      "marks": number,
      "subQuestions": [],
      "requiredFormat": "essay/bullet/short"
    }
  ],
  "wordCount": number or null,
  "referencingStyle": "APA/Harvard/MLA/Chicago or null",
  "requiredSections": ["section names"],
  "deadline": "date if found",
  "marksAllocation": {},
  "subjectArea": "detected subject",
  "difficultyLevel": "beginner/intermediate/advanced",
  "keyTopics": ["topics"]
}

Document:
${text.substring(0, 5000)}
`;

    try {
      // Call to LLM service (would be configured separately)
      const response = await this.callLLMService(prompt);
      return JSON.parse(response);
    } catch (error) {
      console.error('AI extraction error:', error);
      // Return default structure if AI fails
      return {
        title: 'Assignment',
        description: text.substring(0, 200),
        questions: this.extractQuestionsRegex(text),
        keyTopics: [],
      };
    }
  }

  /**
   * Extract key concepts from text
   */
  private extractKeyConcepts(text: string): string[] {
    // Simple keyword extraction (can be enhanced with NLP)
    const keywords = text.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b/g) || [];
    return [...new Set(keywords)].slice(0, 20);
  }

  /**
   * Fallback: extract questions using regex
   */
  private extractQuestionsRegex(text: string): ExtractedQuestion[] {
    const questionPatterns = [
      /^(\d+)\.\s*(.+?)(?=\n\d+\.|$)/gm,
      /^Q(\d+)\:\s*(.+?)(?=\nQ\d+\:|$)/gm,
      /^Question\s*(\d+)\:\s*(.+?)(?=\nQuestion\s*\d+\:|$)/gm,
    ];

    const questions: ExtractedQuestion[] = [];

    for (const pattern of questionPatterns) {
      let match;
      while ((match = pattern.exec(text)) !== null) {
        questions.push({
          questionNumber: parseInt(match[1]),
          questionText: match[2].trim(),
        });
      }
    }

    return questions.length > 0 ? questions : [
      {
        questionNumber: 1,
        questionText: text.substring(0, 500),
      },
    ];
  }

  /**
   * Call LLM service
   */
  private async callLLMService(prompt: string): Promise<string> {
    // This would be implemented with your choice of LLM
    // Options: DeepSeek, Qwen, Llama3, etc.
    // For now, return placeholder
    console.log('Calling LLM service...');
    // In production, this would call your LLM API
    return '{}';
  }
}

export function createDocumentProcessor(): DocumentProcessor {
  return new DocumentProcessor();
}
