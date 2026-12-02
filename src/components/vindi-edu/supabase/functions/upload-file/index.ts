import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

// Types
interface FileUploadRequest {
  fileName: string;
  fileType: string;
  fileSize: number;
  schoolId: string;
  description?: string;
  subject?: string;
  gradeLevel?: string;
  base64Content: string;
}

interface GeneratedContent {
  summary: string;
  content: string;
  keyTopics: string[];
}

// Initialize Supabase client
const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const openaiApiKey = Deno.env.get("VITE_OPENAI_API_KEY") || "";

const supabase = createClient(supabaseUrl, supabaseServiceKey);

/**
 * Generate content from file using OpenAI API
 */
async function generateContentFromFile(
  fileName: string,
  fileType: string,
  fileContent: string,
  subject?: string,
  gradeLevel?: string
): Promise<GeneratedContent | null> {
  if (!openaiApiKey) {
    console.error("OpenAI API key not configured");
    return null;
  }

  try {
    // Prepare the prompt based on file type
    const prompt = buildPrompt(fileType, fileName, subject, gradeLevel);

    // Call OpenAI API
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${openaiApiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4-turbo",
        messages: [
          {
            role: "system",
            content: `You are an expert educational content analyzer and teacher assistant. 
Your task is to analyze educational materials and generate helpful summaries, key topics, 
and detailed content for teachers. Format your response as JSON with the following structure:
{
  "summary": "A 2-3 sentence summary of the material",
  "content": "Detailed analysis and content for teachers (2-3 paragraphs)",
  "keyTopics": ["topic1", "topic2", "topic3", ...]
}`,
          },
          {
            role: "user",
            content: prompt,
          },
        ],
        max_tokens: 2000,
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      console.error("OpenAI API error:", error);
      return null;
    }

    const data = await response.json();
    const content = data.choices[0]?.message?.content || "";

    // Parse the JSON response
    const parsed = JSON.parse(content);

    return {
      summary: parsed.summary || "",
      content: parsed.content || "",
      keyTopics: parsed.keyTopics || [],
    };
  } catch (error) {
    console.error("Error generating content:", error);
    return null;
  }
}

/**
 * Build prompt for OpenAI based on file type
 */
function buildPrompt(
  fileType: string,
  fileName: string,
  subject?: string,
  gradeLevel?: string
): string {
  const subject_info = subject ? `Subject: ${subject}` : "";
  const grade_info = gradeLevel ? `Grade Level: ${gradeLevel}` : "";

  const prompts: Record<string, string> = {
    syllabus: `Analyze this course syllabus and provide:
1. Course summary
2. Key learning objectives
3. Major topics covered
4. Assessment methods
5. Recommendations for teachers

${subject_info}
${grade_info}

Please provide detailed analysis that will help teachers understand and work with this syllabus.`,

    curriculum: `Analyze this curriculum document and provide:
1. Curriculum structure and organization
2. Key learning standards
3. Content areas and progression
4. Teaching recommendations
5. Resources and support suggestions

${subject_info}
${grade_info}

Provide analysis that helps teachers implement this curriculum effectively.`,

    textbook: `Analyze this textbook or course material and provide:
1. Main topics and chapters
2. Learning concepts covered
3. Pedagogical approach
4. Difficulty level assessment
5. Recommendations for classroom use

${subject_info}
${grade_info}

Provide insights that help teachers maximize use of this textbook.`,

    notes: `Analyze these course notes and provide:
1. Key concepts and topics
2. Summary of content
3. Connections between topics
4. Recommended teaching approach
5. Supplementary materials suggestions

${subject_info}
${grade_info}

Provide analysis to help teachers enhance their lectures with these notes.`,

    lesson_plan: `Analyze this lesson plan and provide:
1. Learning objectives
2. Activities breakdown
3. Assessment strategy
4. Engagement level
5. Recommendations for enhancement

${subject_info}
${grade_info}

Provide detailed feedback to help teachers optimize this lesson.`,

    assignment: `Analyze this assignment and provide:
1. Learning objectives addressed
2. Task complexity level
3. Rubric suggestions
4. Difficulty assessment
5. Recommendations for student support

${subject_info}
${grade_info}

Provide analysis to help teachers implement and grade this assignment.`,

    resource: `Analyze this educational resource and provide:
1. Resource type and usage
2. Learning applications
3. Key concepts covered
4. Difficulty level
5. Classroom integration suggestions

${subject_info}
${grade_info}

Provide guidance for teachers to effectively use this resource.`,

    other: `Analyze this educational document and provide:
1. Content overview
2. Key topics and concepts
3. Relevance to teaching
4. Suggested applications
5. Additional considerations

${subject_info}
${grade_info}

Provide useful analysis for teachers to work with this document.`,
  };

  return (
    prompts[fileType] || prompts.other
  );
}

/**
 * Main handler
 */
serve(async (req) => {
  // Enable CORS
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
      },
    });
  }

  try {
    // Get authorization
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "No authorization header" }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }

    // Get current user
    const token = authHeader.replace("Bearer ", "");
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser(token);

    if (userError || !user) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }

    // Parse request body
    const body: FileUploadRequest = await req.json();

    // Validate required fields
    if (!body.fileName || !body.fileType || !body.schoolId) {
      return new Response(
        JSON.stringify({ error: "Missing required fields" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    // Get user profile to check role
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, school_name")
      .eq("id", user.id)
      .single();

    if (!profile || !["teacher", "admin", "super"].includes(profile.role)) {
      return new Response(
        JSON.stringify({ error: "Only teachers and admins can upload files" }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }

    // Generate unique storage path
    const timestamp = Date.now();
    const randomStr = Math.random().toString(36).substring(7);
    const storagePath = `${body.schoolId}/${user.id}/${timestamp}-${randomStr}-${body.fileName}`;

    // Upload file to storage
    const buffer = Uint8Array.from(atob(body.base64Content), (c) =>
      c.charCodeAt(0)
    );

    const { data: uploadData, error: uploadError } = await supabase.storage
      .from("files")
      .upload(storagePath, buffer, {
        contentType: getMimeType(body.fileName),
        upsert: false,
      });

    if (uploadError) {
      return new Response(
        JSON.stringify({ error: `Upload failed: ${uploadError.message}` }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    // Create file record in database
    const { data: fileRecord, error: insertError } = await supabase
      .from("files")
      .insert({
        school_id: body.schoolId,
        uploaded_by: user.id,
        file_name: body.fileName,
        file_type: body.fileType,
        file_size: body.fileSize,
        storage_path: storagePath,
        description: body.description || "",
        subject: body.subject || null,
        grade_level: body.gradeLevel || null,
        status: "processing",
      })
      .select()
      .single();

    if (insertError) {
      // Delete uploaded file if database insert fails
      await supabase.storage.from("files").remove([storagePath]);

      return new Response(
        JSON.stringify({ error: `Database error: ${insertError.message}` }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    // Generate content asynchronously
    generateContentAsync(
      fileRecord.id,
      body.fileName,
      body.fileType,
      body.base64Content,
      body.subject,
      body.gradeLevel
    ).catch((err) => console.error("Async generation error:", err));

    // Return immediate response
    return new Response(
      JSON.stringify({
        success: true,
        fileId: fileRecord.id,
        message: "File uploaded successfully. Content is being generated...",
        file: fileRecord,
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        },
      }
    );
  } catch (error) {
    console.error("Error:", error);
    return new Response(
      JSON.stringify({ error: error.message || "Internal server error" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});

/**
 * Generate content asynchronously and update file record
 */
async function generateContentAsync(
  fileId: string,
  fileName: string,
  fileType: string,
  base64Content: string,
  subject?: string,
  gradeLevel?: string
): Promise<void> {
  try {
    // Generate content
    const generatedData = await generateContentFromFile(
      fileName,
      fileType,
      base64Content,
      subject,
      gradeLevel
    );

    if (!generatedData) {
      throw new Error("Failed to generate content");
    }

    // Update file record with generated content
    const { error: updateError } = await supabase
      .from("files")
      .update({
        status: "completed",
        generated_content: generatedData.content,
        generated_summary: generatedData.summary,
        key_topics: generatedData.keyTopics,
        updated_at: new Date().toISOString(),
      })
      .eq("id", fileId);

    if (updateError) {
      console.error("Error updating file record:", updateError);
      await supabase
        .from("files")
        .update({
          status: "error",
          processing_error: updateError.message,
          updated_at: new Date().toISOString(),
        })
        .eq("id", fileId);
    }
  } catch (error) {
    console.error("Error in generateContentAsync:", error);
    await supabase
      .from("files")
      .update({
        status: "error",
        processing_error: error.message,
        updated_at: new Date().toISOString(),
      })
      .eq("id", fileId);
  }
}

/**
 * Get MIME type from file extension
 */
function getMimeType(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  const mimeTypes: Record<string, string> = {
    pdf: "application/pdf",
    doc: "application/msword",
    docx:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    txt: "text/plain",
    rtf: "application/rtf",
    xlsx:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    xls: "application/vnd.ms-excel",
    ppt: "application/vnd.ms-powerpoint",
    pptx:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    gif: "image/gif",
    zip: "application/zip",
  };

  return mimeTypes[ext] || "application/octet-stream";
}
