import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../schoolSupabase', () => ({
  schoolSupabase: { from: vi.fn() },
}));

import { schoolSupabase } from '../schoolSupabase';
import assignmentService from '../assignmentService';

describe('AssignmentService', () => {
  beforeEach(() => {
    vi.mocked(schoolSupabase.from).mockReset();
    vi.clearAllMocks();
  });

  it('creates an assignment', async () => {
    const assignmentData = {
      id: 'a-1',
      class_id: 'c-1',
      teacher_id: 't-1',
      title: 'Test Assignment',
      description: 'desc',
      is_published: false,
    } as any;

    vi.mocked(schoolSupabase.from).mockImplementation(((table: string) => {
      if (table === 'assignments') {
        return {
          insert: () => ({ select: () => ({ single: () => Promise.resolve({ data: assignmentData, error: null }) }) }),
        } as any;
      }
      return {};
    }) as any);

    const result = await assignmentService.createAssignment(
      'c-1',
      't-1',
      'Test Assignment',
      'desc',
      'instr',
      'path.pdf',
      'pdf'
    );

    expect(result).toEqual(assignmentData);
    expect(schoolSupabase.from).toHaveBeenCalledWith('assignments');
  });

  it('submits an assignment (upsert)', async () => {
    const submissionData = { id: 's-1', assignment_id: 'a-1', student_id: 'stu-1' } as any;

    vi.mocked(schoolSupabase.from).mockImplementation(((table: string) => {
      if (table === 'assignment_submissions') {
        return {
          upsert: () => ({ select: () => ({ single: () => Promise.resolve({ data: submissionData, error: null }) }) }),
        } as any;
      }
      return {};
    }) as any);

    const result = await assignmentService.submitAssignment(
      'a-1',
      'stu-1',
      'submissions/stu-1.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );

    expect(result).toEqual(submissionData);
    expect(schoolSupabase.from).toHaveBeenCalledWith('assignment_submissions');
  });
});
