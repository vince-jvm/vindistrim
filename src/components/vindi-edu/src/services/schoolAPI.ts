import { supabase } from '@vindi-edu/lib/supabase';
import { VINDI_EDU_STORAGE_BUCKETS } from '../lib/storageBuckets';

// ============================================================================
// TEACHERS API
// ============================================================================

export const teachersAPI = {
  /**
   * Get all teachers for a school
   */
  async getSchoolTeachers(schoolId: string) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, email, phone, avatar_url')
        .eq('role', 'teacher')
        .eq('school_id', schoolId);

      if (error) throw error;
      return { data: data || [], error: null };
    } catch (err) {
      console.error('Error fetching school teachers:', err);
      return { data: [], error: err instanceof Error ? err.message : 'Failed to fetch teachers' };
    }
  },

  /**
   * Get a specific teacher by ID
   */
  async getTeacher(teacherId: string) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, email, phone, avatar_url, occupation')
        .eq('id', teacherId)
        .eq('role', 'teacher')
        .single();

      if (error) throw error;
      return { data, error: null };
    } catch (err) {
      console.error('Error fetching teacher:', err);
      return { data: null, error: err instanceof Error ? err.message : 'Failed to fetch teacher' };
    }
  },
};

// ============================================================================
// SOCIAL / VINDI-SOCIAL API
// ============================================================================

export const socialAPI = {
  async getSchoolPosts(schoolId?: string | null, limit = 50) {
    try {
      let query = supabase
        .from('social_posts')
        .select('id, content, author_id, media_url, post_type, event_title, event_date, location, created_at')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (schoolId) {
        query = query.eq('school_id', schoolId);
      }

      const { data, error } = await query;

      if (error) throw error;
      return { data: data || [], error: null };
    } catch (err) {
      console.error('Error fetching social posts:', err);
      return { data: [], error: err instanceof Error ? err.message : 'Failed to fetch posts' };
    }
  },

  async createPost(params: {
    school_id: string;
    author_id: string;
    content?: string;
    file?: File | null;
    postType?: 'update' | 'event' | 'photo';
    eventTitle?: string;
    eventDate?: string;
    location?: string;
  }) {
    try {
      const basePayload = {
        school_id: params.school_id,
        author_id: params.author_id,
        content: params.content || null,
        media_url: null,
        visibility: 'public',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      } as Record<string, unknown>;

      const insertResult = await supabase.from('social_posts').insert([basePayload]).select('id, content, author_id, media_url, post_type, event_title, event_date, location, created_at');
      if (insertResult.error) {
        throw insertResult.error;
      }

      const createdPost = insertResult.data?.[0] || null;
      if (!createdPost?.id) {
        throw new Error('Could not create the social post record');
      }

      const optionalColumns = {
        post_type: params.postType || 'update',
        event_title: params.eventTitle || null,
        event_date: params.eventDate || null,
        location: params.location || null,
      };

      const { error: metadataError } = await supabase
        .from('social_posts')
        .update(optionalColumns)
        .eq('id', createdPost.id);

      if (metadataError) {
        console.warn('Optional metadata update skipped:', metadataError.message);
      }

      let warning: string | null = null;

      if (params.file) {
        const file = params.file;
        const ext = file.name.split('.').pop() || 'bin';
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 80);
        const path = `vindi-social/${params.school_id}/${createdPost.id}/${Date.now()}-${safeName}.${ext}`;

        try {
          const { error: uploadError } = await supabase.storage.from(VINDI_EDU_STORAGE_BUCKETS.socialPosts).upload(path, file as any, { upsert: false });
          if (uploadError) {
            throw uploadError;
          }

          const { data } = supabase.storage.from(VINDI_EDU_STORAGE_BUCKETS.socialPosts).getPublicUrl(path);
          const mediaUrl = data?.publicUrl || null;

          const { error: updateError } = await supabase
            .from('social_posts')
            .update({ media_url: mediaUrl })
            .eq('id', createdPost.id);

          if (updateError) {
            throw updateError;
          }

          createdPost.media_url = mediaUrl;
        } catch (uploadErr) {
          warning = uploadErr instanceof Error ? uploadErr.message : 'Media could not be uploaded.';
          console.warn('Social post created without media:', uploadErr);
        }
      }

      return { data: createdPost, error: null, warning };
    } catch (err) {
      console.error('Error creating social post:', err);
      return { data: null, error: err instanceof Error ? err.message : 'Failed to create post' };
    }
  },

  async getPostLikes(postId: string) {
    try {
      const { data, error } = await supabase
        .from('social_post_likes')
        .select('user_id')
        .eq('post_id', postId);
      if (error) throw error;
      return { data: data || [], error: null };
    } catch (err) {
      console.error('Error fetching post likes:', err);
      return { data: [], error: err instanceof Error ? err.message : 'Failed to fetch likes' };
    }
  },

  async toggleLike(postId: string, userId: string) {
    try {
      const { data: existing } = await supabase
        .from('social_post_likes')
        .select('id')
        .eq('post_id', postId)
        .eq('user_id', userId)
        .maybeSingle();

      if (existing) {
        const { error } = await supabase.from('social_post_likes').delete().eq('id', existing.id);
        if (error) throw error;
        return { liked: false, error: null };
      }

      const { error } = await supabase.from('social_post_likes').insert([{ post_id: postId, user_id: userId }]);
      if (error) throw error;
      return { liked: true, error: null };
    } catch (err) {
      console.error('Error toggling like:', err);
      return { liked: false, error: err instanceof Error ? err.message : 'Failed to toggle like' };
    }
  },

  async getPostComments(postId: string) {
    try {
      const { data, error } = await supabase
        .from('social_post_comments')
        .select('id, content, author_id, created_at')
        .eq('post_id', postId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return { data: data || [], error: null };
    } catch (err) {
      console.error('Error fetching post comments:', err);
      return { data: [], error: err instanceof Error ? err.message : 'Failed to fetch comments' };
    }
  },

  async addComment(postId: string, authorId: string, content: string) {
    try {
      const { data, error } = await supabase
        .from('social_post_comments')
        .insert([{ post_id: postId, author_id: authorId, content }])
        .select('id, content, author_id, created_at');
      if (error) throw error;
      return { data: data?.[0] || null, error: null };
    } catch (err) {
      console.error('Error adding comment:', err);
      return { data: null, error: err instanceof Error ? err.message : 'Failed to add comment' };
    }
  },

  async updatePost(postId: string, updates: { content?: string; post_type?: 'update' | 'event' | 'photo'; event_title?: string | null; event_date?: string | null; location?: string | null }) {
    try {
      const { data, error } = await supabase
        .from('social_posts')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', postId)
        .select('id, content, author_id, media_url, post_type, event_title, event_date, location, created_at');

      if (error) throw error;
      return { data: data?.[0] || null, error: null };
    } catch (err) {
      console.error('Error updating social post:', err);
      return { data: null, error: err instanceof Error ? err.message : 'Failed to update post' };
    }
  },

  async deletePost(postId: string) {
    try {
      const { error } = await supabase.from('social_posts').delete().eq('id', postId);
      if (error) throw error;
      return { error: null };
    } catch (err) {
      console.error('Error deleting social post:', err);
      return { error: err instanceof Error ? err.message : 'Failed to delete post' };
    }
  }
};

// Bulk operations
export const bulkAPI = {
  async bulkCreateTeachers(schoolId: string, rows: Array<{ full_name: string; email: string; password?: string; phone?: string; is_admin?: boolean; subjects?: string[] }>) {
    try {
      const results: Array<{ email: string; success: boolean; message?: string }> = [];
      for (const r of rows) {
        if (!r.email || !r.full_name) {
          results.push({ email: r.email || '(missing)', success: false, message: 'Missing name or email' });
          continue;
        }

        const { data: existing } = await supabase.from('profiles').select('id').eq('email', r.email).maybeSingle();
        if (existing && existing.id) {
          await supabase.from('profiles').update({ full_name: r.full_name, phone: r.phone || null, role: 'teacher', school_id: schoolId, subjects: r.subjects || null }).eq('id', existing.id);
          results.push({ email: r.email, success: true, message: 'Updated profile' });
          continue;
        }

        const { data: authData, error: signUpErr } = await supabase.auth.signUp({ email: r.email, password: r.password || 'TempPass123!' , options: { data: { full_name: r.full_name, role: 'teacher', school_id: schoolId } } });
        if (signUpErr) {
          await supabase.from('profiles').upsert({ email: r.email, full_name: r.full_name, phone: r.phone || null, role: 'teacher', school_id: schoolId, subjects: r.subjects || null }, { onConflict: 'email' });
          results.push({ email: r.email, success: true, message: `Profile upserted (signup failed: ${signUpErr.message})` });
          continue;
        }

        const newUserId = authData.user?.id;
        if (newUserId) {
          await supabase.from('profiles').upsert({ id: newUserId, email: r.email, full_name: r.full_name, phone: r.phone || null, role: 'teacher', school_id: schoolId, subjects: r.subjects || null }, { onConflict: 'id' });
          results.push({ email: r.email, success: true, message: 'Created user' });
        } else {
          results.push({ email: r.email, success: true, message: 'Created profile' });
        }
      }

      return { data: results, error: null };
    } catch (err) {
      console.error('bulkCreateTeachers error', err);
      return { data: null, error: err instanceof Error ? err.message : 'Failed to bulk create' };
    }
  }
};

// ============================================================================
// CLASSES API
// ============================================================================

export const classesAPI = {
  /**
   * Get all classes for a school
   */
  async getSchoolClasses(schoolId: string) {
    try {
      const { data, error } = await supabase
        .from('classes')
        .select(`
          id,
          name,
          description,
          teacher_id,
          status,
          created_at,
          updated_at
        `)
        .eq('school_id', schoolId)
        .eq('status', 'active')
        .order('name');

      if (error) throw error;
      return { data: data || [], error: null };
    } catch (err) {
      console.error('Error fetching school classes:', err);
      return { data: [], error: err instanceof Error ? err.message : 'Failed to fetch classes' };
    }
  },

  /**
   * Get classes for a teacher
   */
  async getTeacherClasses(teacherId: string) {
    try {
      const { data: teacherProfile, error: profileError } = await supabase
        .from('profiles')
        .select('id, school_id')
        .eq('id', teacherId)
        .maybeSingle();
      if (profileError) throw profileError;
      if (!teacherProfile?.school_id) return { data: [], error: null };

      const { data, error } = await supabase
        .from('classes')
        .select('id, name, description, school_id, teacher_id, status, created_at')
        .eq('school_id', teacherProfile.school_id)
        .eq('teacher_id', teacherId)
        .eq('status', 'active')
        .order('name');

      if (error) throw error;
      return { data: data || [], error: null };
    } catch (err) {
      console.error('Error fetching teacher classes:', err);
      return { data: [], error: err instanceof Error ? err.message : 'Failed to fetch classes' };
    }
  },

  /**
   * Get a specific class with details
   */
  async getClassDetail(classId: string) {
    try {
      const { data, error } = await supabase
        .from('classes')
        .select('id, name, description, teacher_id, school_id, status, created_at')
        .eq('id', classId)
        .single();

      if (error) throw error;
      return { data, error: null };
    } catch (err) {
      console.error('Error fetching class detail:', err);
      return { data: null, error: err instanceof Error ? err.message : 'Failed to fetch class' };
    }
  },

  /**
   * Create a new class
   */
  async createClass(classData: {
    school_id: string;
    name: string;
    description?: string;
    teacher_id?: string;
  }) {
    try {
      const { data, error } = await supabase
        .from('classes')
        .insert([classData])
        .select();

      if (error) throw error;
      return { data: data?.[0] || null, error: null };
    } catch (err) {
      console.error('Error creating class:', err);
      return { data: null, error: err instanceof Error ? err.message : 'Failed to create class' };
    }
  },

  /**
   * Update a class
   */
  async updateClass(classId: string, updates: any) {
    try {
      const { data, error } = await supabase
        .from('classes')
        .update(updates)
        .eq('id', classId)
        .select();

      if (error) throw error;
      return { data: data?.[0] || null, error: null };
    } catch (err) {
      console.error('Error updating class:', err);
      return { data: null, error: err instanceof Error ? err.message : 'Failed to update class' };
    }
  },
};

// ============================================================================
// CLASS ENROLLMENTS API
// ============================================================================

export const enrollmentsAPI = {
  /**
   * Get students enrolled in a class
   */
  async getClassStudents(classId: string) {
    try {
      const { data: enrollments, error: enrollmentError } = await supabase
        .from('class_enrollments')
        .select('student_id')
        .eq('class_id', classId)
        .eq('status', 'active');

      if (enrollmentError) throw enrollmentError;

      if (!enrollments || enrollments.length === 0) {
        return { data: [], error: null };
      }

      const studentIds = enrollments.map(e => e.student_id);

      const { data: students, error: studentError } = await supabase
        .from('profiles')
        .select('id, full_name, email, phone, avatar_url')
        .in('id', studentIds);

      if (studentError) throw studentError;
      return { data: students || [], error: null };
    } catch (err) {
      console.error('Error fetching class students:', err);
      return { data: [], error: err instanceof Error ? err.message : 'Failed to fetch students' };
    }
  },

  /**
   * Enroll a student in a class
   */
  async enrollStudent(classId: string, studentId: string) {
    try {
      const { data, error } = await supabase
        .from('class_enrollments')
        .insert([{ class_id: classId, student_id: studentId }])
        .select();

      if (error) throw error;
      return { data: data?.[0] || null, error: null };
    } catch (err) {
      console.error('Error enrolling student:', err);
      return { data: null, error: err instanceof Error ? err.message : 'Failed to enroll student' };
    }
  },

  /**
   * Remove a student from a class
   */
  async unenrollStudent(classId: string, studentId: string) {
    try {
      const { error } = await supabase
        .from('class_enrollments')
        .update({ status: 'inactive' })
        .eq('class_id', classId)
        .eq('student_id', studentId);

      if (error) throw error;
      return { error: null };
    } catch (err) {
      console.error('Error unenrolling student:', err);
      return { error: err instanceof Error ? err.message : 'Failed to unenroll student' };
    }
  },
};

// ============================================================================
// ATTENDANCE API
// ============================================================================

export const attendanceAPI = {
  /**
   * Get attendance records for a class on a specific date
   */
  async getClassAttendance(classId: string, date: string) {
    try {
      const { data, error } = await supabase
        .from('attendance')
        .select('id, student_id, status, remarks, marked_by')
        .eq('class_id', classId)
        .eq('attendance_date', date);

      if (error) throw error;
      return { data: data || [], error: null };
    } catch (err) {
      console.error('Error fetching attendance:', err);
      return { data: [], error: err instanceof Error ? err.message : 'Failed to fetch attendance' };
    }
  },

  /**
   * Get attendance records for a student in a class
   */
  async getStudentAttendance(classId: string, studentId: string) {
    try {
      const { data, error } = await supabase
        .from('attendance')
        .select('id, attendance_date, status, remarks')
        .eq('class_id', classId)
        .eq('student_id', studentId)
        .order('attendance_date', { ascending: false });

      if (error) throw error;
      return { data: data || [], error: null };
    } catch (err) {
      console.error('Error fetching student attendance:', err);
      return { data: [], error: err instanceof Error ? err.message : 'Failed to fetch attendance' };
    }
  },

  /**
   * Get attendance summary for a class
   */
  async getAttendanceSummary(classId: string) {
    try {
      const { data, error } = await supabase
        .from('attendance')
        .select('student_id, status')
        .eq('class_id', classId);

      if (error) throw error;

      // Calculate summary
      const summary: Record<string, { present: number; absent: number; late: number }> = {};
      (data || []).forEach(record => {
        if (!summary[record.student_id]) {
          summary[record.student_id] = { present: 0, absent: 0, late: 0 };
        }
        summary[record.student_id][record.status as keyof typeof summary[''][0]]++;
      });

      return { data: summary, error: null };
    } catch (err) {
      console.error('Error fetching attendance summary:', err);
      return { data: {}, error: err instanceof Error ? err.message : 'Failed to fetch summary' };
    }
  },

  /**
   * Mark or update attendance for students
   */
  async markAttendance(records: Array<{
    class_id: string;
    student_id: string;
    attendance_date: string;
    status: 'present' | 'absent' | 'late';
    remarks?: string;
  }>) {
    try {
      const { data, error } = await supabase
        .from('attendance')
        .upsert(records, { onConflict: 'class_id,student_id,attendance_date' })
        .select();

      if (error) throw error;
      return { data: data || [], error: null };
    } catch (err) {
      console.error('Error marking attendance:', err);
      return { data: [], error: err instanceof Error ? err.message : 'Failed to mark attendance' };
    }
  },
};

// ============================================================================
// CLASS MATERIALS API
// ============================================================================

export const materialsAPI = {
  /**
   * Get materials for a class
   */
  async getClassMaterials(classId: string) {
    try {
      const { data, error } = await supabase
        .from('class_materials')
        .select('id, title, description, material_type, file_url, uploaded_by, uploaded_at')
        .eq('class_id', classId)
        .order('uploaded_at', { ascending: false });

      if (error) throw error;
      return { data: data || [], error: null };
    } catch (err) {
      console.error('Error fetching class materials:', err);
      return { data: [], error: err instanceof Error ? err.message : 'Failed to fetch materials' };
    }
  },

  /**
   * Upload a material for a class
   */
  async uploadMaterial(classId: string, material: {
    title: string;
    description?: string;
    material_type: string;
    file_url?: string;
  }) {
    try {
      const { data, error } = await supabase
        .from('class_materials')
        .insert([{
          class_id: classId,
          ...material,
          uploaded_by: (await supabase.auth.getUser()).data.user?.id,
        }])
        .select();

      if (error) throw error;
      return { data: data?.[0] || null, error: null };
    } catch (err) {
      console.error('Error uploading material:', err);
      return { data: null, error: err instanceof Error ? err.message : 'Failed to upload material' };
    }
  },

  /**
   * Delete a material
   */
  async deleteMaterial(materialId: string) {
    try {
      const { error } = await supabase
        .from('class_materials')
        .delete()
        .eq('id', materialId);

      if (error) throw error;
      return { error: null };
    } catch (err) {
      console.error('Error deleting material:', err);
      return { error: err instanceof Error ? err.message : 'Failed to delete material' };
    }
  },
};
