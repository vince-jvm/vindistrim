import { schoolSupabase as supabase } from './schoolSupabase';
import { ensureFreshSession } from './supabase';

export const educationService = {
  async uploadMaterial(file: File, bucket = 'materials') {
    // Use signed-upload Edge Function to securely upload files via the service role
    await ensureFreshSession();
    const form = new FormData();
    form.append('file', file as any);
    form.append('filename', file.name);
    form.append('bucket', bucket);

    const { data, error } = await supabase.functions.invoke('signed-upload', {
      body: form,
    });
    if (error) throw new Error(error.message || 'Signed upload failed');
    return { path: data.path, signedUrl: data.signedUrl, url: data.signedUrl };
  },

  async shareMaterialWithClass(materialPath: string, classId: string) {
    const { error } = await supabase.from('class_materials').insert({ class_id: classId, storage_path: materialPath });
    if (error) throw error;
    return true;
  },

  async inviteStudentsByEmail(emails: string[], classId: string) {
    // Placeholder: create invite rows; actual email sending via server function
    const rows = emails.map(email => ({ email, class_id: classId }));
    const { error } = await supabase.from('class_invites').insert(rows);
    if (error) throw error;
    return true;
  },

  async setTestPaper(classId: string, payload: { title: string; body: string }) {
    const { error } = await supabase.from('class_tests').insert({ class_id: classId, title: payload.title, body: payload.body });
    if (error) throw error;
    return true;
  },

  async submitTest(classId: string, userId: string, answers: string) {
    const { error } = await supabase.from('class_submissions').insert({ class_id: classId, user_id: userId, answers });
    if (error) throw error;
    return true;
  },

  async saveGeneratedProject(userId: string, title: string, content: string, type: 'project'|'assignment'|'other' = 'project', metadata: any = {}) {
    const { error } = await supabase.from('generated_projects').insert({ user_id: userId, title, content, type, metadata });
    if (error) throw error;
    return true;
  },

  async fetchGeneratedProjects(userId: string, limit = 50) {
    const { data, error } = await supabase.from('generated_projects').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(limit);
    if (error) throw error;
    return data || [];
  },

  // Basic similarity placeholder — returns percentage by simple substring overlap
  similarityScore(a: string, b: string) {
    if (!a || !b) return 0;
    const as = a.split(/\s+/);
    const bs = new Set(b.split(/\s+/));
    const same = as.filter(w => bs.has(w)).length;
    return Math.round((same / Math.max(as.length, 1)) * 100);
  },

  // AI humanizer placeholder
  async humanize(text: string) {
    // In production hook this to an LLM that rewrites to natural tone
    return text.replace(/\s+/g, ' ').trim();
  }
};

export default educationService;
