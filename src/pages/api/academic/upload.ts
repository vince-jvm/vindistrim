/**
 * API Route: POST /api/academic/upload
 * Process and extract assignment documents
 */

import { NextApiRequest, NextApiResponse } from 'next';
import { createServerSupabaseClient } from '@supabase/auth-helpers-nextjs';
import formidable from 'formidable';
import fs from 'fs';
import { DocumentProcessor, createDocumentProcessor } from '@/lib/academic-document-processor';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Get authenticated user
    const supabase = createServerSupabaseClient({ req, res });
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const userId = session.user.id;

    // Parse form data
    const form = formidable({ multiples: false });
    const [fields, files] = await form.parse(req);

    const assignmentId = (fields.assignmentId as string[])?.[0];
    const uploadedFile = (files.file as formidable.File[])?.[0];

    if (!assignmentId || !uploadedFile) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Read file buffer
    const fileBuffer = fs.readFileSync(uploadedFile.filepath);
    const fileName = uploadedFile.originalFilename || 'document';

    // Determine file type
    const fileType = getFileType(uploadedFile.mimetype || fileName);

    // Create assignment record
    const { data: assignment, error: assignError } = await supabase
      .from('academic_assignments')
      .insert([
        {
          id: assignmentId,
          user_id: userId,
          original_filename: fileName,
          file_type: fileType,
          file_size: fileBuffer.length,
          processing_status: 'processing',
        },
      ])
      .select()
      .single();

    if (assignError) {
      return res.status(400).json({ error: assignError.message });
    }

    // Process document
    const processor = createDocumentProcessor();
    let extractedData: any;

    try {
      extractedData = await processor.processDocument(
        assignmentId,
        fileBuffer,
        fileName,
        fileType
      );
    } catch (error: any) {
      // Update status to failed
      await supabase
        .from('academic_assignments')
        .update({ processing_status: 'failed' })
        .eq('id', assignmentId);

      return res.status(500).json({ error: `Processing failed: ${error.message}` });
    }

    // Store extracted data
    const { error: updateError } = await supabase
      .from('academic_assignments')
      .update({
        processing_status: 'extracted',
        questions: extractedData.metadata.questions,
        word_count: extractedData.metadata.wordCount,
        referencing_style: extractedData.metadata.referencingStyle,
        required_sections: extractedData.metadata.requiredSections,
        extraction_result: extractedData,
      })
      .eq('id', assignmentId);

    if (updateError) {
      return res.status(500).json({ error: updateError.message });
    }

    // Store assignment context
    await supabase.from('assignment_context').insert([
      {
        assignment_id: assignmentId,
        extracted_text: extractedData.text,
        extracted_questions: extractedData.metadata.questions,
        analysis_result: extractedData.analysis,
      },
    ]);

    res.status(200).json({
      success: true,
      assignmentId,
      extraction: extractedData,
      message: `Successfully processed ${fileName}`,
    });
  } catch (error: any) {
    console.error('Upload error:', error);
    res.status(500).json({ error: error.message });
  }
}

function getFileType(mimeOrName: string): 'pdf' | 'docx' | 'image' | 'txt' {
  const lower = mimeOrName.toLowerCase();
  if (lower.includes('pdf')) return 'pdf';
  if (lower.includes('word') || lower.includes('document')) return 'docx';
  if (lower.includes('image') || lower.includes('jpeg') || lower.includes('png')) return 'image';
  return 'txt';
}
