export interface AssignmentPromptContext {
  title: string;
  subject: string;
  assignmentType: string;
  academicLevel: string;
  requirements: string;
  currentSection?: string;
  previousSection?: string;
  nextSection?: string;
  references?: string;
  wordLimit?: string;
  currentWordCount?: number;
  action?: string;
  internalKnowledge?: string;
  userRequest?: string;
  selectionText?: string;
  researchTask?: string;
}

export type PromptKind =
  | 'assignmentGeneration'
  | 'deepResearchReport'
  | 'complexQuestionAnswer'
  | 'sectionExpansion'
  | 'sectionRewrite'
  | 'humanize'
  | 'addReferences'
  | 'improveCriticalAnalysis'
  | 'summarize'
  | 'explain'
  | 'reduceAiDetection'
  | 'simplify'
  | 'professionalTone'
  | 'paraphrase'
  | 'research'
  | 'missingContent'
  | 'qualityReview'
  | 'smartSuggestions'
  | 'assignmentMemory'
  | 'naturalLanguageCommand';

const baseContext = (context: AssignmentPromptContext) => `
Assignment title: ${context.title}
Assignment type: ${context.assignmentType}
Subject: ${context.subject}
Academic level: ${context.academicLevel}
Assignment instructions: ${context.requirements || 'No extra requirements provided.'}
Current references: ${context.references || 'None provided.'}
Word limit: ${context.wordLimit || 'No explicit limit.'}
${context.internalKnowledge ? `\nFirst-party internal product reference:\n${context.internalKnowledge}` : ''}
`;

export function buildPrompt(kind: PromptKind, context: AssignmentPromptContext): string {
  const shared = baseContext(context);

  switch (kind) {
    case 'complexQuestionAnswer':
      return `${shared}
Answer the user's actual question or produce the requested deliverable. Adapt the structure and depth to the topic, discipline, academic level, and explicit instructions; do not force a report, capstone, or executive-summary structure when it does not fit.
Use attached source material as evidence, distinguish facts from assumptions, and never invent sources, statistics, or findings.
For research papers, synthesize relevant perspectives, assess the strength and limitations of evidence, and provide citations only when the user requests them. For technical or mathematical work, show assumptions, reasoning, equations, units, and checked calculations.
Return substantive final content, not generic advice or a writing plan.`;

    case 'deepResearchReport':
      return `${shared}
Research task: ${context.researchTask || 'Provide a detailed research and analysis response.'}
Create the requested research deliverable, adapting its structure to the question, discipline, level, and supplied instructions rather than imposing a fixed report template.
Develop a clear argument, synthesize supplied sources, compare relevant perspectives, evaluate evidence and limitations, and explain implications. Use attached source material as the primary evidence when available.
Never fabricate citations, source details, statistics, or research findings. If citations or a reference list are requested but source details cannot be verified from supplied material, clearly flag the need to verify rather than invent references.
For quantitative topics, explain the method, assumptions, calculations, units, and interpretation. Return substantive, coherent final content.`;

    case 'assignmentGeneration':
      return `${shared}
Produce the complete content or deliverable requested by the user for this topic or module. Let the user's instructions determine whether this is an assignment, research paper, essay, report, presentation content, problem set, technical document, or another format.
Do not impose a capstone template or include a rubric, milestones, cover page, or checklist unless requested. Follow specified word count, structure, citation style, and academic level. Show stepwise calculations for mathematics and quantitative analysis. Never invent sources, facts, data, or citations.`;

    case 'sectionExpansion':
      return `${shared}
Expand ONLY the selected section.
Do not rewrite previous sections.
Do not repeat existing ideas.
Add meaningful academic content.
Improve logical flow and supporting evidence.
Maintain academic tone and citation style.
Return ONLY the updated section.`;

    case 'sectionRewrite':
      return `${shared}
Rewrite the selected section to improve clarity, originality, and academic tone.
Preserve the main argument and meaning.
Return ONLY the updated section.`;

    case 'humanize':
      return `${shared}
Humanize the selected section so it sounds natural, authentic, and less robotic while preserving academic quality.
Return ONLY the updated section.`;

    case 'addReferences':
      return `${shared}
Add credible, relevant academic references and citation-ready support to the selected section.
Preserve the section focus.
Return ONLY the updated section.`;

    case 'improveCriticalAnalysis':
      return `${shared}
Strengthen the critical analysis in the selected section.
Add evaluation, comparison, limitations, and insight.
Do not add unrelated content.
Return ONLY the updated section.`;

    case 'summarize':
      return `${shared}
Summarize the selected section into a concise academic summary.
Keep the core meaning and key evidence.
Return ONLY the updated section.`;

    case 'explain':
      return `${shared}
Explain the selected section in clearer academic language.
Keep the content accurate and concise.
Return ONLY the updated section.`;

    case 'reduceAiDetection':
      return `${shared}
Rewrite the selected section to sound more natural and less formulaic while preserving academic integrity.
Return ONLY the updated section.`;

    case 'simplify':
      return `${shared}
Simplify the selected section for readability while preserving meaning and academic tone.
Return ONLY the updated section.`;

    case 'professionalTone':
      return `${shared}
Rewrite the selected section in a polished professional academic tone.
Return ONLY the updated section.`;

    case 'paraphrase':
      return `${shared}
Paraphrase the selected section while preserving meaning and academic intent.
Return ONLY the updated section.`;

    case 'research':
      return `${shared}
Research task: ${context.researchTask || 'Provide academic support for this assignment.'}
Return a structured response with Summary, Key findings, APA citation, Relevance, and an Insert into assignment section.`;

    case 'missingContent':
      return `${shared}
Analyse the current assignment sections and identify missing or weak content that should be addressed.
Return concise bullet points such as: 'Objective 2 not addressed. Expand?' or 'Discussion lacks real-world examples. Add examples?'.
Do not return markdown headings.`;

    case 'qualityReview':
      return `${shared}
Review the following section for academic quality.
Return ONLY valid JSON with keys: overall, grammar, academicTone, criticalThinking, flow, coherence, argumentStrength, evidenceQuality, citationQuality, originality, readability, recommendations.
Each score must be a number from 0 to 100. recommendations must be an array of strings.`;

    case 'smartSuggestions':
      return `${shared}
Analyse the current assignment content and return concise actionable suggestions as bullet points.
Each bullet should be a short issue or improvement.
Do not return markdown headings.`;

    case 'assignmentMemory':
      return `${shared}
Assignment Summary: ${context.currentSection || 'No summary available'}
Assignment Objectives: ${context.requirements || 'No objectives available'}
Current Section: ${context.currentSection || 'No current section provided'}
Previous Section: ${context.previousSection || 'No previous section'}
Next Section: ${context.nextSection || 'No next section'}
Referencing Style: ${context.references || 'No style specified'}
Word Limit: ${context.wordLimit || 'No limit provided'}
Current user request and attached source material:
${context.userRequest || 'No additional request or attached source material provided.'}
Use this context to keep the writing consistent and avoid contradictions.`;

    case 'naturalLanguageCommand':
      return `${shared}
Interpret the user's request and improve the selected section in a single, coherent academic edit.
User request: ${context.userRequest || 'Improve the section'}
Return ONLY the updated section content.`;

    default:
      return shared;
  }
}
