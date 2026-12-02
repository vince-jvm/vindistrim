import { describe, expect, it } from 'vitest';
import { buildPrompt } from './assignmentPromptLibrary';

describe('assignmentMemory prompt', () => {
  it('includes the current request and extracted attachment content', () => {
    const prompt = buildPrompt('assignmentMemory', {
      title: 'Document review',
      subject: 'As specified in the prompt',
      assignmentType: 'As requested in the prompt',
      academicLevel: 'As specified in the prompt',
      requirements: 'Follow the instructions and context in the conversation.',
      userRequest: 'Review the attached document.\n\nAttached source context:\nDocument: notes.txt\nKey finding: enrollment increased.',
    });

    expect(prompt).toContain('Review the attached document.');
    expect(prompt).toContain('Document: notes.txt');
    expect(prompt).toContain('Key finding: enrollment increased.');
  });
});
