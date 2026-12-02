/**
 * Utility functions for extracting text from PDF and Word documents
 */

import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

export async function extractTextFromPDF(file: File): Promise<string> {
  try {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;

    try {
      const pages: string[] = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        const text = content.items
          .map((item) => ('str' in item && typeof item.str === 'string' ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();

        if (text) pages.push(text);
      }

      const finalText = pages.join('\n\n').trim();
      if (!finalText) {
        throw new Error('No readable text was found. Scanned PDFs need OCR or an image upload.');
      }

      return finalText;
    } finally {
      await pdf.destroy();
    }
  } catch (error) {
    console.error('Error extracting PDF text:', error);
    const detail = error instanceof Error ? error.message : 'Unknown PDF parsing error';
    throw new Error(`Could not read PDF "${file.name}": ${detail}`);
  }
}

export async function extractTextFromWord(file: File): Promise<string> {
  try {
    const mammoth = await import('mammoth');
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    const text = result.value.trim();

    if (!text) {
      throw new Error('No readable text was found in the document');
    }

    return text;
  } catch (error) {
    console.error('Error extracting Word text:', error);
    const detail = error instanceof Error ? error.message : 'Unknown Word parsing error';
    throw new Error(`Could not read Word document "${file.name}": ${detail}`);
  }
}

export async function extractTextFromDocOld(file: File): Promise<string> {
  try {
    throw new Error('Old .doc format is not supported. Please upload a .docx, PDF, or text file instead.');
  } catch (error) {
    console.error('Error extracting old DOC text:', error);
    throw error;
  }
}

export async function extractTextFromTextFile(file: File): Promise<string> {
  const text = await file.text();
  if (!text.trim()) {
    throw new Error('The uploaded text file is empty');
  }
  return text.trim();
}

export async function extractTextFromFile(file: File): Promise<string> {
  const fileType = file.type;
  const fileName = file.name.toLowerCase();

  if (fileType === 'application/pdf' || fileName.endsWith('.pdf')) {
    return extractTextFromPDF(file);
  }

  if (
    fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    fileName.endsWith('.docx')
  ) {
    return extractTextFromWord(file);
  }

  if (fileType === 'application/msword' || fileName.endsWith('.doc')) {
    return extractTextFromDocOld(file);
  }

  if (
    fileType.startsWith('text/') ||
    fileName.endsWith('.txt') ||
    fileName.endsWith('.md')
  ) {
    return extractTextFromTextFile(file);
  }

  throw new Error('Unsupported file type. Please upload a PDF, Word document, or text file.');
}
