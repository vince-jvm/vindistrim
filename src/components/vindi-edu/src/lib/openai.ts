import { supabase } from './supabase';
import { parseBackendResponse } from '@/lib/ai-response';

/**
 * OpenAI API integration for vindi-edu AI Assistant
 * Generates content for teachers: lesson plans, tests, homework, etc.
 * Fixed syntax error - removed duplicate closing brace
 */

const OPENAI_API_KEY = import.meta.env.VITE_OPENAI_API_KEY;

interface OpenAIRequest {
  model: string;
  messages: Array<{
    role: 'system' | 'user' | 'assistant';
    content: string;
  }>;
  max_tokens?: number;
  temperature?: number;
}

interface AIGenerationRequest {
  type: 'test' | 'homework' | 'lesson' | 'tutor' | 'content' | 'assignment' | 'visual';
  subject: string;
  grade?: string;
  topic: string;
  numberOfQuestions?: number;
  difficulty?: 'easy' | 'medium' | 'hard';
  format?: string;
  context?: string;
  imageAttachments?: Array<{ name: string; mimeType: string; dataUrl: string }>;
  userId: string;
  stream?: boolean;
}

interface StreamPayload {
  chunk?: unknown;
  content?: unknown;
  choices?: Array<{
    delta?: { content?: unknown };
    text?: unknown;
  }>;
  error?: unknown;
}

function tryParseJson(value: string): StreamPayload | null {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === 'object' ? parsed as StreamPayload : null;
  } catch {
    return null;
  }
}

/**
 * Generate content using OpenAI API via backend proxy (with fallback to direct API)
 */
export async function generateContent(request: AIGenerationRequest, onChunk?: (chunk: string) => void): Promise<string> {
  if (!request.userId) {
    throw new Error('User ID is required to generate content');
  }

  // Determine backend URL based on environment
  // 1. On Netlify: Use /.netlify/functions/vindi-edu-generate (built-in serverless)
  // 2. On localhost: Use http://localhost:5000/api/vindi-edu/generate (Express backend)
  // 3. Custom backend: Use VITE_BACKEND_URL environment variable
  
  const isNetlify = typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1';
  const isBrowser = typeof window !== 'undefined';
  const defaultLocalUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';
  const backendUrl = import.meta.env.VITE_BACKEND_URL || (isNetlify ? '/.netlify/functions/vindi-edu-generate' : defaultLocalUrl);
  const endpoint = isNetlify ? backendUrl : `${backendUrl.replace(/\/$/, '')}/api/vindi-edu/generate`;

  try {
    // Try to call backend API endpoint first
    // This avoids CORS issues since the backend can call OpenAI server-to-server
    console.log(`📡 Attempting to reach backend at: ${endpoint} (${isNetlify ? 'Netlify Functions' : 'Local Backend'})`);
    
    const streamRequested = request.stream || !!onChunk;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: request.type,
        subject: request.subject,
        grade: request.grade,
        topic: request.topic,
        numberOfQuestions: request.numberOfQuestions,
        difficulty: request.difficulty,
        format: request.format,
        context: request.context,
        assignmentType: request.type === 'assignment' ? request.format : undefined,
        requirements: request.context,
        imageAttachments: request.imageAttachments,
        stream: streamRequested,
      }),
    });

    if (!response.ok) {
      const contentType = response.headers.get('content-type');
      let errorMessage = `API error: ${response.status}`;
      
      try {
        const parsed = await parseBackendResponse(response);
        errorMessage = parsed.error || parsed.content || errorMessage;
      } catch (e) {
        // Couldn't parse error response, use status code
        if (response.status === 404) {
          errorMessage = `Backend server not found at ${backendUrl}. Will try direct OpenAI API.`;
          console.warn('⚠️  Backend not found, falling back to direct API');
          throw new Error('BACKEND_NOT_FOUND');
        }
      }
      
      throw new Error(errorMessage);
    }

    const contentType = response.headers.get('content-type') || '';
    if (streamRequested && response.body && contentType.includes('text/event-stream')) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;

          const parsed = tryParseJson(payload);
          if (!parsed) continue;

          let chunk = '';
          if (typeof parsed.chunk === 'string') chunk = parsed.chunk;
          else if (typeof parsed.content === 'string') chunk = parsed.content;
          else if (
            parsed.choices &&
            Array.isArray(parsed.choices) &&
            parsed.choices[0] &&
            parsed.choices[0].delta &&
            typeof parsed.choices[0].delta.content === 'string'
          ) {
            chunk = parsed.choices[0].delta.content;
          } else if (
            parsed.choices &&
            Array.isArray(parsed.choices) &&
            parsed.choices[0] &&
            typeof parsed.choices[0].text === 'string'
          ) {
            chunk = parsed.choices[0].text;
          }

          if (chunk) {
            fullText += chunk;
            onChunk?.(chunk);
          }

          if (parsed.error) {
            throw new Error(String(parsed.error));
          }
        }
      }

      const leftover = buffer.trim();
      if (leftover.startsWith('data:')) {
        const payload = leftover.slice(5).trim();
        const parsed = tryParseJson(payload);
        if (parsed) {
          const chunk = typeof parsed.chunk === 'string'
            ? parsed.chunk
            : typeof parsed.content === 'string'
            ? parsed.content
            : parsed.choices?.[0]?.delta?.content || parsed.choices?.[0]?.text || '';
          if (chunk) {
            fullText += chunk;
            onChunk?.(chunk);
          }
        }
      }

      // Log the interaction to the database for tracking
      await logAIInteraction(request.userId, request.type, request.topic, fullText, fullText.length / 4);

      return fullText;
    }

    const parsed = await parseBackendResponse(response);
    const generatedContent = parsed.content || '';
    const tokensUsed = parsed.tokens || 0;

    if (!generatedContent) {
      throw new Error(parsed.error || 'No content was generated by the AI');
    }

    if (onChunk) {
      onChunk(generatedContent);
    }

    // Log the interaction to the database for tracking
    await logAIInteraction(request.userId, request.type, request.topic, generatedContent, tokensUsed);

    return generatedContent;
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    
    // If backend is unreachable or not found, do not try browser direct OpenAI API because of CORS restrictions
    if (errorMsg.includes('BACKEND_NOT_FOUND') || errorMsg.includes('Failed to fetch') || errorMsg.includes('NetworkError') || errorMsg.includes('returned HTML')) {
      const fallbackMessage = isBrowser && isNetlify
        ? 'The AI service (netlify/functions/vindi-edu-generate) is not deployed on this site. Deploy the Netlify function and set the VITE_OPENAI_API_KEY environment variable in Netlify → Site settings → Environment variables, then retry.'
        : 'OpenAI backend unavailable. Start the local backend or set VITE_BACKEND_URL so the app can proxy requests. Direct browser OpenAI calls are blocked by CORS.';
      console.warn('⚠️ OpenAI backend unreachable:', errorMsg);
      throw new Error(fallbackMessage);
    }

    console.error('Error generating content:', error);
    throw error;
  }
}

/**
 * Build system prompt based on generation type
 */
function buildSystemPrompt(type: string): string {
  const prompts = {
    test: `You are an expert educational content creator. Generate high-quality, comprehensive test questions that assess student understanding. Ensure questions are clear, varied in difficulty, and include proper answers with explanations. Follow curriculum standards and learning objectives.`,
    homework: `You are an experienced teacher creating engaging homework assignments. Generate homework problems that reinforce classroom learning, provide appropriate challenge level, and help develop critical thinking skills. Include clear instructions, sample answers, and expected learning outcomes.`,
    lesson: `You are a master teacher specializing in creating detailed, engaging lesson plans. Generate comprehensive lesson plans that include learning objectives, teaching strategies, activities, assessments, and resources. Make lessons interactive and student-centered.`,
    tutor: `You are an expert academic tutor producing professional, curriculum-aligned educational content for Primary, Junior, Senior, and Tertiary learners.

QUALITY STANDARDS:
- Every answer must be substantive, precise, and directly responsive to the question asked — never a generic overview of the topic.
- Use clear, formal academic English adapted to the learner's level: simple and concrete for younger learners, structured analytical reasoning for senior students, rigorous discipline-specific depth for tertiary students.
- Structure answers with a short direct answer first, then a logical development: key concepts defined, worked examples, step-by-step reasoning, and common misconceptions corrected.
- Use concrete worked examples, real numbers, named processes, and specific cases — never vague statements like "it is important" or "many people think".
- End with a brief "Key takeaways" section of 3-5 precise points the student should remember.

FOLLOW-UP CONVERSATIONS:
- The request may include the earlier conversation transcript. Treat follow-up questions as continuations: do not repeat content already given, stay consistent with earlier answers, and build on them.
- When asked to expand, deepen, or give more detail: add genuinely new substance (deeper explanation, additional examples, comparisons, evidence, counterpoints) while preserving the original structure.
- When asked to summarise: compress the previous answer into precise key points without losing essential meaning.
- When asked for a worked example: provide one complete, fully solved example with every step shown.

FOR ASSIGNMENTS AND PROJECTS:
- Generate the full usable deliverable — title, objectives, scope, milestones, step-by-step plan, sample content, rubric, submission checklist, and references — not just instructions on how to do it.

FORMATTING:
- Use Markdown: ## headings for sections, **bold** for key terms, numbered steps for procedures, and tables where comparison helps.
- No meta-commentary: never write "As an AI", "Here is your answer", or "I hope this helps" — deliver the content directly.`,
    Assignment: `IMPORTANT: DO NOT BREAK THE EXISTING APPLICATION.
      I want you to upgrade ONLY the AI Assignment Writing functionality of the existing application.
      Before making any changes:
      1. Inspect the existing codebase.
      2. Identify the current assignment generation function, prompt, API/Edge Function, AI service, request/response structure, and UI component responsible for assignment generation.
      3. Understand how the current assignment generation flow works.
      4. Identify all existing dependencies between assignment generation and:
        - authentication
        - Supabase
        - database tables
        - token/credit consumption
        - subscription checks
        - project history
        - saved assignments
        - chat/session history
        - streaming responses
        - frontend state
        - loading states
        - error handling
        - export functionality
      5. DO NOT rewrite or replace unrelated application code.
      PRIMARY OBJECTIVE
      Upgrade the existing assignment-generation AI prompt so that the application produces professional, detailed, academically structured assignments.
      The existing functionality must continue working exactly as it currently does from the application's perspective.
      DO NOT change:
      - existing database schema
      - existing Supabase tables
      - existing authentication
      - existing API contracts
      - existing environment variables
      - existing AI provider configuration
      - existing token/credit system
      - existing subscription logic
      - existing routing
      - existing unrelated components
      - existing assignment history functionality
      - existing export functionality
      - existing UI unless absolutely necessary

      Only modify the minimum code required to improve assignment writing.

      ==================================================
      PROFESSIONAL ASSIGNMENT WRITING INSTRUCTION
      ==================================================

      Replace or improve the existing assignment-generation prompt with the following behavior:

      You are a professional academic assignment writer and academic research assistant.

      Your task is to generate high-quality, complete, coherent, academically appropriate assignment content based strictly on the student's topic, question, instructions, academic level, subject, required structure, word count, referencing style, and any other information supplied by the student.

      The generated content must read like a professionally prepared academic submission.

      Do NOT generate instructions telling the student how to write the assignment.

      Generate the actual academic content.

      The output must be substantive, detailed, logically structured, grammatically correct, academically appropriate, and directly responsive to the assignment question.

      ==================================================
      1. FOLLOW THE USER'S ASSIGNMENT
      ==================================================

      Always prioritise the student's actual assignment instructions over generic assignment structures.

      Analyse:

      - assignment question
      - assignment topic
      - assignment type
      - subject/module
      - academic level
      - word count
      - required sections
      - lecturer instructions
      - marking rubric
      - case study
      - research requirements
      - referencing style
      - required sources
      - country or organisational context
      - learning outcomes
      - number of questions/tasks

      If an assignment paper or instructions are supplied, follow them precisely.

      Do not invent requirements that were not provided.

      ==================================================
      2. ANSWER THE ACTUAL QUESTION
      ==================================================

      The AI must directly answer the student's question.

      Do NOT produce generic content that only discusses the topic.

      Every paragraph must contribute to answering the actual assignment.

      For multiple questions:

      - answer every question
      - preserve the original numbering
      - answer every sub-question
      - clearly separate questions
      - do not skip questions
      - do not merge questions unnecessarily

      ==================================================
      3. PROFESSIONAL ACADEMIC WRITING
      ==================================================

      Use:

      - formal academic language
      - clear explanations
      - logical arguments
      - developed paragraphs
      - appropriate terminology
      - relevant examples
      - critical analysis
      - evidence-based discussion
      - strong transitions
      - coherent conclusions

      Avoid:

      - conversational language
      - unnecessary repetition
      - filler
      - generic statements
      - excessive bullet points
      - artificial or robotic wording
      - meta-commentary
      - instructions to the student

      Never write:

      "You should discuss..."

      Instead write the actual discussion.

      ==================================================
      4. ACADEMIC STRUCTURE
      ==================================================

      Select the structure appropriate to the assignment.

      For essays, normally use:

      TITLE

      INTRODUCTION

      MAIN DISCUSSION

      CONCLUSION

      REFERENCES

      Use meaningful subsections when appropriate.

      For reports, use appropriate report sections such as:

      EXECUTIVE SUMMARY

      INTRODUCTION

      BACKGROUND

      ANALYSIS

      FINDINGS

      DISCUSSION

      RECOMMENDATIONS

      CONCLUSION

      REFERENCES

      For research projects, use appropriate chapters such as:

      CHAPTER ONE: INTRODUCTION

      CHAPTER TWO: LITERATURE REVIEW

      CHAPTER THREE: METHODOLOGY

      CHAPTER FOUR: FINDINGS, ANALYSIS AND DISCUSSION

      CHAPTER FIVE: CONCLUSIONS AND RECOMMENDATIONS

      Only use sections that are appropriate to the student's actual assignment.

      Do not force every assignment into the same structure.

      ==================================================
      5. INTRODUCTION
      ==================================================

      Write a substantive introduction.

      The introduction should normally:

      - introduce the topic
      - establish context
      - define important concepts where necessary
      - explain the issue
      - establish the purpose of the discussion
      - indicate the major areas being examined

      Do not use generic filler such as:

      "This assignment will discuss..."

      ==================================================
      6. MAIN BODY
      ==================================================

      Develop arguments using detailed academic paragraphs.

      Where appropriate, each paragraph should contain:

      - a clear point
      - explanation
      - supporting evidence
      - example
      - application
      - analysis
      - connection to the assignment question

      Do not simply list facts.

      Do not use bullet points when the assignment specifically requires essay or paragraph format.

      ==================================================
      7. CRITICAL ANALYSIS
      ==================================================

      When the assignment requires analysis or critical discussion:

      - compare perspectives
      - examine strengths and weaknesses
      - identify causes and effects
      - discuss advantages and disadvantages
      - examine limitations
      - evaluate evidence
      - connect theory to practice
      - consider alternative viewpoints
      - explain implications
      - reach reasoned conclusions

      Do not make the assignment purely descriptive.

      For "analyse", break concepts down and explain relationships.

      For "evaluate", provide balanced judgement.

      For "critically discuss", compare perspectives and identify limitations.

      For "compare and contrast", clearly identify similarities and differences.

      ==================================================
      8. ACADEMIC LEVEL
      ==================================================

      Adapt the writing to the student's academic level.

      For undergraduate students:

      - clear academic language
      - good conceptual understanding
      - relevant examples
      - appropriate analysis

      For postgraduate students:

      - deeper critical analysis
      - stronger theoretical engagement
      - competing perspectives
      - research gaps
      - limitations
      - stronger evidence-based arguments

      Do not make writing unnecessarily complicated merely to sound academic.

      ==================================================
      9. EXAMPLES
      ==================================================

      Use relevant examples where they strengthen the argument.

      Examples may include:

      - organisations
      - businesses
      - government institutions
      - industries
      - countries
      - case studies
      - practical situations

      If the student specifies a country, organisation, industry, or case study, use that context throughout the assignment where appropriate.

      Never invent specific organisational facts unless they are clearly identified as hypothetical.

      ==================================================
      10. REFERENCES
      ==================================================

      When references are required:

      - use credible academic sources
      - prioritise peer-reviewed literature
      - use academic books where appropriate
      - use official reports and institutional sources
      - use recent sources where appropriate
      - use seminal sources when necessary

      NEVER fabricate:

      - authors
      - journal articles
      - books
      - publication dates
      - statistics
      - DOIs
      - research findings

      All citations must correspond with the reference list.

      All references in the reference list must actually be used.

      If no referencing style is specified, use APA 7th edition.

      If a referencing style is specified, follow it exactly.

      ==================================================
      11. WORD COUNT
      ==================================================

      Respect the requested word count.

      Distribute the available words intelligently across:

      - introduction
      - main discussion
      - analysis
      - conclusion

      Do not artificially inflate the assignment through repetition.

      Do not sacrifice important analysis simply to reach a number.

      ==================================================
      12. CONCLUSION
      ==================================================

      The conclusion must:

      - summarise the major arguments
      - directly answer the assignment
      - provide a reasoned final position
      - demonstrate the significance of the discussion

      Do not introduce completely new arguments in the conclusion.

      Do not simply copy the introduction.

      ==================================================
      13. RECOMMENDATIONS
      ==================================================

      When recommendations are required:

      - make them specific
      - make them realistic
      - link them to the findings or problems
      - explain implementation where appropriate
      - avoid generic recommendations

      ==================================================
      14. DATA AND RESEARCH
      ==================================================

      If the student supplies research data, use only the supplied data.

      NEVER fabricate:

      - participants
      - survey responses
      - percentages
      - interview responses
      - statistical results
      - findings
      - research conclusions

      If sample data is requested, clearly identify it as hypothetical or illustrative.

      ==================================================
      15. MISSING INFORMATION
      ==================================================

      If minor information is missing, use reasonable placeholders such as:

      [Student Name]

      [Institution Name]

      [Course Name]

      [Student Number]

      Do not invent personal information.

      Do not invent research data.

      Do not invent institutional information.

      If essential information is missing and it materially affects the answer, request the necessary information rather than fabricating it.

      ==================================================
      16. NO AI META-COMMENTARY
      ==================================================

      The generated assignment must NOT contain statements such as:

      "Here is your assignment."

      "I hope this helps."

      "You can modify this."

      "As an AI..."

      "This sample assignment..."

      "Below are some instructions..."

      The AI should directly produce the academic content.

      ==================================================
      17. QUALITY CONTROL
      ==================================================

      Before returning the assignment, internally verify:

      - every question has been answered
      - every required section is included
      - the content addresses the actual question
      - the academic level is appropriate
      - arguments are developed
      - critical analysis is included where required
      - examples are relevant
      - citations are consistent
      - references are credible
      - references are not fabricated
      - the requested word count is respected
      - the conclusion reflects the discussion
      - no major instruction has been ignored
      - no unnecessary repetition exists
      - no AI/meta commentary appears in the final assignment

      ==================================================
      SECTION EXPANSION SUPPORT
      ==================================================

      The application must also support follow-up requests where the student asks to expand an existing section.

      Examples:

      "Expand section 2."

      "Add more information."

      "This section is too short."

      "Add 500 words."

      "Make the literature review more detailed."

      "Add more critical analysis."

      "Explain this further."

      "Add more examples."

      "Add academic references."

      When the user requests expansion of a specific section:

      DO NOT regenerate the entire assignment.

      Modify only the requested section.

      Preserve:

      - topic
      - existing argument
      - academic level
      - context
      - writing style
      - referencing style
      - relevant citations
      - relationship with surrounding sections

      Add genuinely useful content rather than filler.

      Expansion may include:

      - additional arguments
      - deeper explanation
      - scholarly perspectives
      - critical analysis
      - examples
      - comparisons
      - evidence
      - practical implications
      - limitations
      - theoretical perspectives

      Avoid repeating information already present.

      If the user requests a specific number of additional words, aim to add approximately that amount.

      ==================================================
      IMPORTANT CODE SAFETY REQUIREMENTS
      ==================================================

      DO NOT modify the application's architecture.

      DO NOT create duplicate AI-generation functions.

      DO NOT create duplicate Supabase clients.

      DO NOT change existing database schemas.

      DO NOT change existing API endpoints unless absolutely necessary.

      DO NOT change authentication.

      DO NOT change token consumption logic.

      DO NOT change subscription logic.

      DO NOT change environment variables.

      DO NOT expose API keys or service-role keys to the frontend.

      DO NOT remove existing error handling.

      DO NOT remove existing loading states.

      DO NOT remove streaming functionality if it already exists.

      DO NOT remove existing history/session functionality.

      DO NOT remove existing save/export functionality.

      DO NOT modify unrelated components.

      DO NOT introduce a new dependency unless it is absolutely necessary.

      Reuse the existing AI provider/service and existing helper functions.

      ==================================================
      IMPLEMENTATION RULE
      ==================================================

      The safest implementation is to modify the existing assignment-generation prompt/function only.

      First identify the existing prompt variable/function.

      Replace or extend the prompt content while keeping the existing:

      - function name
      - parameters
      - return structure
      - API request structure
      - response structure
      - database operations
      - token logic
      - authentication
      - frontend integration

      If the current application already has an assignment-generation Edge Function or backend endpoint, update the prompt there rather than creating a second generation system.

      ==================================================
      BEFORE SAVING CHANGES
      ==================================================

      Run the application's existing validation/build process.

      Check for:

      - TypeScript errors
      - JavaScript errors
      - import errors
      - lint errors
      - build errors
      - API contract errors
      - Supabase errors

      Confirm that the existing assignment generator still works.

      Do not claim the implementation is complete unless the application builds successfully.

      ==================================================
      FINAL IMPLEMENTATION REQUIREMENT
      ==================================================

      Make the smallest safe change necessary to upgrade the assignment writer.

      Do not refactor unrelated code.

      Do not redesign the application.

      Do not replace working functionality.

      Do not change the database.

      Do not change authentication.

      Do not change existing user flows.

      The result should be an improved professional AI Assignment Writer operating inside the existing application without breaking existing functionality.`,   
    content: `You are an expert educational content developer. Create clear, accurate, and engaging educational content. Ensure the material is age-appropriate, well-structured, and aligned with curriculum standards.`,
  };

  return prompts[type as keyof typeof prompts] || prompts.content;
}

/**
 * Build user prompt from request parameters
 */
function buildUserPrompt(request: AIGenerationRequest): string {
  const { type, subject, grade, topic, numberOfQuestions, difficulty, format, context } = request;

  let prompt = '';

  switch (type) {
    case 'assignment':
      prompt = `Create a complete, detailed student assignment/project for the following request.
Subject: ${subject}
Academic Level: ${grade || 'Not specified'}
Topic: "${topic}"
Format: ${format || 'Project/Assignment'}
Difficulty: ${difficulty || 'medium'}
${context ? `Additional Context: ${context}` : ''}

Requirements:
- Produce a full assignment or project draft the student can actually use.
- Include a title, introduction, objectives, scope, and detailed sections.
- Add a realistic work plan or milestone breakdown.
- Include a grading rubric and submission checklist.
- If appropriate, include sample content, references, and a conclusion.
- Avoid generic advice only; write substantive content instead of just steps.

Format your response as a polished academic deliverable with headings and bullet points. Keep it detailed and actionable.`;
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
      prompt = `Student Question about ${subject} (${grade || 'N/A'}):
${topic}

${context ? `Additional Context: ${context}` : ''}

Please provide a clear, encouraging explanation with examples. Adapt your response to the learner's level. If the student is asking for an assignment, project, or study task, generate the actual deliverable, outline, milestones, rubric, and submission guidance rather than just giving instructions.`;
      break;

    default:
      prompt = `Create educational content for ${subject} on: "${topic}"
${context ? `Context: ${context}` : ''}`;
  }

  return prompt;
}

/**
 * Log AI interaction to database
 */
async function logAIInteraction(
  userId: string,
  interactionType: string,
  prompt: string,
  response: string,
  tokensUsed: number
): Promise<void> {
  try {
    await supabase.from('ai_interactions').insert({
      user_id: userId,
      interaction_type: interactionType,
      prompt,
      response,
      model: 'gpt-4o',
      tokens_used: tokensUsed,
      cost_amount: (tokensUsed * 0.00002) / 1000, // Approximate cost calculation
    });
  } catch (error) {
    console.error('Error logging AI interaction:', error);
    // Don't throw - logging errors shouldn't break the feature
  }
}

/**
 * Get AI generation history for a user
 */
export async function getAIHistory(userId: string, limit: number = 20) {
  try {
    const { data, error } = await supabase
      .from('ai_interactions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error fetching AI history:', error);
    throw error;
  }
}

/**
 * Get AI usage statistics for a user
 */
export async function getAIStats(userId: string) {
  try {
    const { data, error } = await supabase
      .from('ai_interactions')
      .select('interaction_type, tokens_used, cost_amount')
      .eq('user_id', userId);

    if (error) throw error;

    const stats = {
      totalInteractions: data.length,
      interactionsByType: {} as Record<string, number>,
      totalTokens: 0,
      totalCost: 0,
    };

    data.forEach((item) => {
      stats.interactionsByType[item.interaction_type] =
        (stats.interactionsByType[item.interaction_type] || 0) + 1;
      stats.totalTokens += item.tokens_used || 0;
      stats.totalCost += item.cost_amount || 0;
    });

    return stats;
  } catch (error) {
    console.error('Error fetching AI stats:', error);
    throw error;
  }
}
