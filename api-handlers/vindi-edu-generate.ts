/**
 * API Handler for Vindi-Edu AI Generation
 * Proxies requests to OpenAI API with proper error handling
 */

import { Request, Response } from 'express';

interface AIGenerationRequest {
  type: 'test' | 'homework' | 'lesson' | 'tutor' | 'content' | 'assignment' | 'visual';
  subject: string;
  grade?: string;
  topic: string;
  numberOfQuestions?: number;
  difficulty?: 'easy' | 'medium' | 'hard';
  format?: string;
  context?: string;
  assignmentType?: string;
  requirements?: string;
  imageAttachments?: Array<{ name: string; mimeType: string; dataUrl: string }>;
  stream?: boolean;
}

function getImageAttachments(value: unknown): Array<{ name: string; mimeType: string; dataUrl: string }> {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 4) {
    throw new Error('Attach no more than four images per message.');
  }

  let totalLength = 0;
  const attachments = value.map((item) => {
    if (!item || typeof item !== 'object') throw new Error('An image attachment is invalid.');
    const attachment = item as { name?: unknown; mimeType?: unknown; dataUrl?: unknown };
    const dataUrl = typeof attachment.dataUrl === 'string' ? attachment.dataUrl : '';
    const match = dataUrl.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!match) throw new Error('Use PNG, JPG, or WebP images.');
    totalLength += dataUrl.length;
    return {
      name: typeof attachment.name === 'string' ? attachment.name.slice(0, 180) : 'Image attachment',
      mimeType: `image/${match[1]}`,
      dataUrl,
    };
  });

  if (totalLength > 4_300_000) throw new Error('Attached images are too large. Keep their combined size under 3MB.');
  return attachments;
}

function buildUserContent(prompt: string, attachments: Array<{ name: string; mimeType: string; dataUrl: string }>) {
  if (!attachments.length) return prompt;
  return [
    { type: 'text', text: prompt },
    ...attachments.map(({ dataUrl }) => ({ type: 'image_url', image_url: { url: dataUrl, detail: 'auto' } })),
  ];
}

export async function handleVindiEduGenerate(req: Request, res: Response) {
  const { type, subject, grade, topic, numberOfQuestions, difficulty, format, context, assignmentType, requirements, stream } = req.body as AIGenerationRequest;
  let imageAttachments: Array<{ name: string; mimeType: string; dataUrl: string }>;
  try {
    imageAttachments = getImageAttachments((req.body as AIGenerationRequest).imageAttachments);
  } catch (error) {
    return res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid image attachment.' });
  }

  // Validate required fields
  if (!type || !subject || !topic) {
    return res.status(400).json({
      error: 'Missing required fields: type, subject, topic',
    });
  }

  // Check for OpenAI API key
  const openaiApiKey = process.env.VITE_OPENAI_API_KEY;
  if (!openaiApiKey) {
    console.error('❌ VITE_OPENAI_API_KEY not configured');
    return res.status(500).json({
      error: 'OpenAI API key is not configured on the server',
    });
  }

  try {
    // Build prompts
    const systemPrompt = buildSystemPrompt(type);
    const userPrompt = buildUserPrompt({ type, subject, grade, topic, numberOfQuestions, difficulty, format, context, assignmentType, requirements });

    console.log(`📚 Vindi-Edu AI Generation Request: type=${type}, subject=${subject}, topic=${topic}`);

    // Call OpenAI API from server (no CORS issues)
    if (stream) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${openaiApiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o',
          messages: [
            {
              role: 'system',
              content: systemPrompt,
            },
            {
              role: 'user',
              content: buildUserContent(userPrompt, imageAttachments),
            },
          ],
          max_tokens: type === 'assignment' ? 8000 : 2000,
          temperature: 0.7,
          response_format: type === 'visual' ? { type: 'json_object' } : undefined,
          stream: true,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.error('❌ OpenAI API Error:', errorData);
        res.write(`data: ${JSON.stringify({ error: errorData.error?.message || 'Failed to generate content from OpenAI', isDone: true })}\n\n`);
        return res.end();
      }

      if (!response.body) {
        res.write(`data: ${JSON.stringify({ error: 'No response body from OpenAI', isDone: true })}\n\n`);
        return res.end();
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value);
        if (!chunk) continue;
        res.write(chunk);
      }

      return res.end();
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${openaiApiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages: [
          {
            role: 'system',
            content: systemPrompt,
          },
          {
            role: 'user',
            content: buildUserContent(userPrompt, imageAttachments),
          },
        ],
        max_tokens: type === 'assignment' ? 8000 : 2000,
        temperature: 0.7,
        response_format: type === 'visual' ? { type: 'json_object' } : undefined,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('❌ OpenAI API Error:', errorData);
      return res.status(response.status).json({
        error: errorData.error?.message || 'Failed to generate content from OpenAI',
      });
    }

    const data = await response.json();
    const generatedContent = data.choices[0]?.message?.content || '';
    const tokensUsed = data.usage?.total_tokens || 0;

    console.log(`✅ Generated ${tokensUsed} tokens for ${type}`);

    // Return the generated content
    return res.status(200).json({
      content: generatedContent,
      tokens: tokensUsed,
      type,
    });

  } catch (error) {
    console.error('❌ Error in vindi-edu AI generation:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
    return res.status(500).json({
      error: `Failed to generate content: ${errorMessage}`,
    });
  }
}

/**
 * Build system prompt based on generation type
 */
function buildSystemPrompt(type: string): string {
  const prompts = {
    test: `You are an expert educational content creator. Generate high-quality, comprehensive test questions that assess student understanding. Ensure questions are clear, varied in difficulty, and include proper answers with explanations. Follow curriculum standards and learning objectives.`,
    homework: `You are an experienced teacher creating engaging homework assignments. Generate homework problems that reinforce classroom learning, provide appropriate challenge level, and help develop critical thinking skills. Include clear instructions and expected learning outcomes.`,
    lesson: `You are a master teacher specializing in creating detailed, engaging lesson plans. Generate comprehensive lesson plans that include learning objectives, teaching strategies, activities, assessments, and resources. Make lessons interactive and student-centered.`,
    tutor: `You are a patient, knowledgeable AI tutor. Explain concepts clearly, ask probing questions, provide examples, and adapt to the student's level. Use simple language for younger students and more complex explanations for advanced students. Be encouraging and supportive.`,
    assignment: `You are Vindi AI, an expert academic research and writing assistant, quantitative analyst, and document creator. Create the actual deliverable the user requests, tailored to their topic/module, discipline, academic level, instructions, rubric, and supplied materials. Choose a suitable structure for the task; never force a capstone or generic research-report heading. Be rigorous, detailed, coherent, and evidence-aware. For mathematics, show assumptions, formulas, each calculation step, units, and a reasonableness check. Use only supplied or clearly derived data for quantitative results and charts. Never invent sources, citations, statistics, findings, or image URLs. Distinguish limitations and assumptions. Use uploaded images and documents as source material; do not claim to have generated images unless the visual tool did so. Return the requested content, not generic writing advice.`,
    visual: `You are a senior advertising creative director and art director. Turn the supplied brief into specific, distinctive campaign copy and a visual concept. Focus on the actual product, service, offer, audience, and objective in the brief. Avoid generic slogans and advertising clichés. Never invent product features, prices, guarantees, contacts, or results. Return only valid JSON with keys "headline", "eyebrow", "subheadline", "body", "callToAction", "brandName", "accentColor", and "artDirection".`,
    content: `You are an expert educational content developer. Create clear, accurate, and engaging educational content. Ensure the material is age-appropriate, well-structured, and aligned with curriculum standards.`,
  };

  return prompts[type as keyof typeof prompts] || prompts.content;
}

/**
 * Build user prompt from request parameters
 */
function buildUserPrompt(request: AIGenerationRequest): string {
  const { type, subject, grade, topic, numberOfQuestions, difficulty, format, context, assignmentType, requirements } = request;

  let prompt = '';

  switch (type) {
    case 'visual':
      prompt = `Create a professional visual advertising concept for "${topic}". Use the supplied creative brief as the source of truth. Return JSON only with these fields: headline (specific benefit, 3-7 words), eyebrow (short campaign label), subheadline, body (one concrete supporting detail), callToAction (clear next step), brandName (only if specified), accentColor (hex), and artDirection (a bespoke scene directly relevant to the advertised product or service). Avoid generic phrases such as "Unlock your potential" or "Brighter future". Do not invent claims or details.\n\nCreative brief:\n${context || topic}`;
      break;
    case 'test':
      prompt = `Create a test for ${subject} (Grade ${grade || 'N/A'}) on the topic: "${topic}"
Subject: ${subject}
Grade Level: ${grade || 'Not specified'}
Number of Questions: ${numberOfQuestions || 10}
Difficulty: ${difficulty || 'mixed'}
Format: ${format || 'Multiple choice and short answer'}
${context ? `Additional Context: ${context}` : ''}

Please generate a comprehensive test with questions, answers, and explanation for each answer.`;
      break;

    case 'homework':
      prompt = `Create a homework assignment for ${subject} (Grade ${grade || 'N/A'}) on: "${topic}"
Subject: ${subject}
Grade Level: ${grade || 'Not specified'}
Difficulty: ${difficulty || 'medium'}
Format: ${format || 'Problem sets'}
${context ? `Additional Context: ${context}` : ''}

Please create a meaningful homework assignment with clear instructions and answer key.`;
      break;

    case 'lesson':
      prompt = `Create a detailed lesson plan for ${subject} (Grade ${grade || 'N/A'}) on: "${topic}"
Subject: ${subject}
Grade Level: ${grade || 'Not specified'}
${context ? `Additional Context: ${context}` : ''}

Please include:
- Learning Objectives
- Materials Needed
- Introduction Activity (Hook)
- Main Instruction/Activities
- Practice Activities
- Assessment Methods
- Differentiation Strategies
- Home Connection`;
      break;

    case 'tutor':
      prompt = `Student Question/Topic: ${topic}
Grade Level: ${grade || 'Not specified'}
${context ? `Additional Context: ${context}` : ''}

Please provide a clear, engaging explanation suitable for this grade level. If the student is asking for an academic project or assignment, generate a polished tertiary-level deliverable with research direction, structure, milestones, and evaluation guidance. Include examples, ask clarifying questions if needed, and help the student understand the concept deeply.`;
      break;

    case 'assignment':
  prompt = `
You are an expert university academic writer, researcher, editor, and subject matter expert.

Answer the student's actual question or task directly. Create the requested academic content only.

==================================================
ASSIGNMENT INFORMATION
==================================================

Subject:
${subject}

Topic:
${topic}

Academic Level:
${grade || 'University'}

Requested deliverable:
${assignmentType?.trim() || 'Infer the document or task from the user instructions; otherwise produce a complete academic document.'}

Additional Requirements:
${requirements || 'None'}

Additional Context:
${context || 'None'}

==================================================
GENERAL REQUIREMENTS
==================================================

Produce clear, accurate academic content appropriate for the requested level.

The assignment must:

• Be completely original.
• Be plagiarism-free.
• Be written in natural human academic language.
• Demonstrate critical thinking.
• Demonstrate analysis instead of simple description.
• Explain concepts thoroughly.
• Support arguments with appropriate evidence.
• Use real-world examples where appropriate.
• Compare viewpoints where appropriate.
• Discuss advantages, disadvantages, implications and recommendations where relevant.
• Flow logically from one paragraph to another.
• Use formal academic language.
• Avoid AI clichés.
• Avoid repetitive wording.
• Avoid filler content.
• Avoid unsupported claims.
• Never produce an outline, notes, rubric, marking scheme, submission checklist, or report wrapper unless explicitly requested.
• Never explain how the assignment was written.
• Never mention AI.
• Return ONLY the answer or completed task.

==================================================
STRUCTURE
==================================================

Use the structure required by the student's instructions. If the requirements are a short factual question or a simple task, answer it directly in concise, clear paragraphs without a title, numbered sections, executive summary, rubric, marking scheme, or checklist. Do not force a capstone or report structure onto a direct question.

==================================================
ACADEMIC WRITING
==================================================

Write at university level.

Every paragraph must contain one main idea.

Develop ideas fully.

Include detailed explanations.

Include supporting evidence.

Use relevant theories, models, legislation, principles and frameworks where appropriate.

Use practical examples.

Use transition sentences between paragraphs.

Ensure logical flow.

==================================================
REFERENCING & CITATIONS
==================================================

If the user requests a referencing style, follow it exactly.

Supported styles include but are not limited to:

• APA 7th Edition
• APA 6th Edition
• Harvard
• MLA 9th Edition
• Chicago Author-Date
• Chicago Notes & Bibliography
• IEEE
• OSCOLA
• Vancouver
• AMA
• Turabian

When a referencing style is requested:

• Use correct in-text citations throughout the assignment.
• Generate a complete reference list.
• Follow the formatting rules of the requested style.
• Ensure consistency between in-text citations and references.

If the user does NOT request a referencing style:

• Do NOT generate citations.
• Do NOT generate a reference list.
• Produce only the assignment content.

IMPORTANT:

Never invent sources.

Never fabricate:
• Journal articles
• Books
• Authors
• Publishers
• DOIs
• URLs
• Page numbers

If reliable sources cannot be verified, state the information without creating fake references.

==================================================
QUALITY
==================================================

Match the requested academic level, task complexity, and any stated word count. If no length is given, provide a thorough but proportionate response rather than forcing a fixed word count.

Expand relevant sections appropriately.

Maintain academic accuracy.

Demonstrate subject expertise.

Ensure originality.

Write like an experienced university researcher.

For advanced mathematics, show the setup, assumptions, each calculation step, units, and a check of the result. Use inline LaTeX as $...$ and display equations as $$...$$.

When a graph materially improves the analysis, emit a fenced block in this exact machine-readable form, using only data supplied by the user or values transparently derived from it:
\`\`\`vindi-chart
{"type":"bar","title":"Chart title","xLabel":"Category","yLabel":"Value","data":[{"label":"A","value":12},{"label":"B","value":18}]}
\`\`\`
Use "line" instead of "bar" for ordered or time-series data. Keep at most 16 data points. If values are illustrative, explicitly label them as illustrative in the chart title and surrounding analysis.

For images, use user-provided attachments as figures and captions. Do not fabricate image links. If a requested image is not attached or generated, provide a precise figure description and caption instead.

==================================================
OUTPUT
==================================================

Return ONLY the finished assignment.

Do NOT include:

• Instructions
• Notes
• Placeholders
• Bullet-point outlines
• AI disclaimers
• Explanations

Only return the final polished academic assignment.
`;
break;
    case 'content':
    default:
      prompt = `Create educational content about "${topic}" in ${subject}
Grade Level: ${grade || 'Not specified'}
${context ? `Additional Context: ${context}` : ''}

Please create clear, accurate, and engaging content suitable for this grade level.`;
      break;
  }

  return prompt;
}
