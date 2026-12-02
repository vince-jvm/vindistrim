export interface ClassMetadata {
  grade?: string;
  subjects?: string[];
  maxStudents?: number;
  classType?: string;
  academicYear?: string;
  room?: string;
  teacherName?: string;
  shortName?: string;
}

export function parseClassMetadata(description?: string | null): ClassMetadata {
  if (!description) return {};

  try {
    const parsed = JSON.parse(description);
    if (parsed && typeof parsed === 'object') {
      return {
        grade: typeof parsed.grade === 'string' ? parsed.grade : undefined,
        subjects: Array.isArray(parsed.subjects)
          ? parsed.subjects.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          : [],
        maxStudents: typeof parsed.maxStudents === 'number' ? parsed.maxStudents : undefined,
        classType: typeof parsed.classType === 'string' ? parsed.classType : undefined,
        academicYear: typeof parsed.academicYear === 'string' ? parsed.academicYear : undefined,
        room: typeof parsed.room === 'string' ? parsed.room : undefined,
        teacherName: typeof parsed.teacherName === 'string' ? parsed.teacherName : undefined,
        shortName: typeof parsed.shortName === 'string' ? parsed.shortName : undefined,
      };
    }
  } catch {
    // Fall back to simple text parsing below.
  }

  const gradeMatch = description.match(/grade\s*[:=]\s*([^;]+)(?:;|$)/i);
  const subjectsMatch = description.match(/subjects\s*[:=]\s*([^;]+)(?:;|$)/i);

  return {
    grade: gradeMatch?.[1]?.trim(),
    subjects: subjectsMatch?.[1]
      ? subjectsMatch[1]
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      : [],
  };
}

export function encodeClassMetadata(metadata: ClassMetadata): string | null {
  const normalized = {
    grade: metadata.grade?.trim() || null,
    subjects: (metadata.subjects || []).filter((item) => item && item.trim().length > 0),
    maxStudents: typeof metadata.maxStudents === 'number' ? metadata.maxStudents : null,
    classType: metadata.classType?.trim() || null,
    academicYear: metadata.academicYear?.trim() || null,
    room: metadata.room?.trim() || null,
    teacherName: metadata.teacherName?.trim() || null,
    shortName: metadata.shortName?.trim() || null,
  };

  const hasValues = Boolean(normalized.grade || normalized.subjects.length || normalized.maxStudents !== null || normalized.classType || normalized.academicYear || normalized.room || normalized.teacherName || normalized.shortName);
  return hasValues ? JSON.stringify(normalized) : null;
}

export function getClassGrade(description?: string | null): string {
  return parseClassMetadata(description).grade || 'N/A';
}

export function getClassSubjects(description?: string | null): string[] {
  return parseClassMetadata(description).subjects || [];
}

export function getClassMaxStudents(description?: string | null): number | null {
  return parseClassMetadata(description).maxStudents ?? null;
}
