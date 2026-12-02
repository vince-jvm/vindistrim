/**
 * OpenAI Vision Service
 * Unified frame analysis for both Academic AI and Sports Analysis
 * Analyzes video frames from multiple sources:
 * - Google Drive
 * - YouTube
 * - Facebook
 * - Direct URLs
 * - Uploaded videos
 * - Live streams (RTMP/HLS)
 */

import OpenAI from 'openai';

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export interface VisionAnalysisResult {
  frameIndex: number;
  timestamp: number;
  analysis: {
    academic?: AcademicFrameAnalysis;
    sports?: SportsFrameAnalysis;
    general?: string;
  };
  confidence: number;
  processingTimeMs: number;
}

export interface AcademicFrameAnalysis {
  contentType: string; // 'document', 'diagram', 'chart', 'text', 'image', 'code', 'slide'
  extractedText?: string;
  concepts?: string[];
  keyPoints?: string[];
  questions?: string[];
  suggestions?: string[];
}

export interface SportsFrameAnalysis {
  sportType: string; // 'soccer', 'basketball', 'tennis', 'cricket', etc.
  detectedObjects: DetectedObject[];
  playerMetrics?: PlayerMetrics[];
  ballPosition?: { x: number; y: number; confidence: number };
  events: DetectedEvent[];
  formation?: string;
  intensity: 'low' | 'medium' | 'high' | 'very high';
}

export interface DetectedObject {
  type: string; // 'player', 'ball', 'referee', 'goal', 'net', etc.
  team?: string; // 'home' | 'away'
  position: { x: number; y: number; width: number; height: number };
  confidence: number;
}

export interface PlayerMetrics {
  playerId?: number;
  positionData: { x: number; y: number };
  speed?: number;
  movement?: string; // 'static', 'walking', 'running', 'sprinting'
  activity?: string; // 'possession', 'marking', 'passing', 'shooting'
}

export interface DetectedEvent {
  type: string; // 'goal', 'pass', 'shot', 'tackle', 'foul', 'corner', 'throw-in'
  confidence: number;
  timestamp: number;
  description: string;
}

export class OpenAIVisionService {
  private model: string = process.env.VISION_MODEL || 'gpt-4-vision-preview';
  private maxFramesPerSecond: number = parseInt(process.env.VISION_MAX_FRAMES_PER_SECOND || '2');
  private analysisMode: 'smart' | 'uniform' = (process.env.VISION_ANALYSIS_MODE || 'smart') as any;

  /**
   * Analyze a single frame for academic content
   */
  async analyzeAcademicFrame(
    frameBase64: string,
    context?: { previousText?: string; documentType?: string }
  ): Promise<AcademicFrameAnalysis> {
    const startTime = Date.now();
    
    try {
      const prompt = `Analyze this academic/educational content frame:

      ${context?.documentType ? `Document Type: ${context.documentType}` : ''}
      ${context?.previousText ? `Previous Content: ${context.previousText.substring(0, 200)}...` : ''}

      Please provide:
      1. Content Type (document, diagram, chart, text, image, code, slide)
      2. Any extracted text (OCR if needed)
      3. Key concepts identified
      4. Main points or arguments
      5. Questions raised or answers provided
      6. Suggestions for further learning

      Format as JSON with keys: contentType, extractedText, concepts, keyPoints, questions, suggestions`;

      const response = await client.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 1024,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: 'image/jpeg',
                  data: frameBase64,
                },
              },
              {
                type: 'text',
                text: prompt,
              },
            ],
          },
        ],
      });

      const textContent = response.content.find(c => c.type === 'text');
      if (!textContent || textContent.type !== 'text') {
        throw new Error('No text response from vision API');
      }

      // Parse JSON response
      const jsonMatch = textContent.text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        return {
          contentType: 'unknown',
          extractedText: textContent.text.substring(0, 500),
        };
      }

      const parsed = JSON.parse(jsonMatch[0]);
      return {
        contentType: parsed.contentType || 'unknown',
        extractedText: parsed.extractedText,
        concepts: Array.isArray(parsed.concepts) ? parsed.concepts : [],
        keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints : [],
        questions: Array.isArray(parsed.questions) ? parsed.questions : [],
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
      };
    } catch (error) {
      console.error('Academic frame analysis error:', error);
      throw error;
    }
  }

  /**
   * Analyze a single frame for sports/player analysis
   */
  async analyzeSportsFrame(
    frameBase64: string,
    context?: { sportType?: string; previousDetections?: DetectedObject[] }
  ): Promise<SportsFrameAnalysis> {
    const startTime = Date.now();
    
    try {
      const prompt = `Analyze this sports video frame for player and game analysis:

      ${context?.sportType ? `Sport: ${context.sportType}` : 'Sport: Soccer (auto-detect if different)'}

      Please provide detailed analysis in JSON format:
      {
        "sportType": "detected sport",
        "detectedObjects": [
          {
            "type": "player|ball|referee|goal|net|etc",
            "team": "home|away|neutral",
            "position": {"x": 0-100, "y": 0-100, "width": 1-50, "height": 1-50},
            "confidence": 0-1
          }
        ],
        "playerMetrics": [
          {
            "playerId": number,
            "positionData": {"x": 0-100, "y": 0-100},
            "speed": "estimated km/h if moving",
            "movement": "static|walking|running|sprinting",
            "activity": "possession|marking|passing|shooting|defending"
          }
        ],
        "ballPosition": {"x": 0-100, "y": 0-100, "confidence": 0-1},
        "events": [
          {
            "type": "goal|pass|shot|tackle|foul|corner|throw-in",
            "confidence": 0-1,
            "description": "brief description"
          }
        ],
        "formation": "detected formation if soccer (e.g., 4-3-3)",
        "intensity": "low|medium|high|very high"
      }

      Be precise with coordinates (0-100 scale, 0,0 = top-left).`;

      const response = await client.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 2048,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: 'image/jpeg',
                  data: frameBase64,
                },
              },
              {
                type: 'text',
                text: prompt,
              },
            ],
          },
        ],
      });

      const textContent = response.content.find(c => c.type === 'text');
      if (!textContent || textContent.type !== 'text') {
        throw new Error('No text response from vision API');
      }

      // Parse JSON response
      const jsonMatch = textContent.text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        return {
          sportType: context?.sportType || 'unknown',
          detectedObjects: [],
          events: [],
          intensity: 'medium',
        };
      }

      const parsed = JSON.parse(jsonMatch[0]);
      return {
        sportType: parsed.sportType || context?.sportType || 'unknown',
        detectedObjects: Array.isArray(parsed.detectedObjects) ? parsed.detectedObjects : [],
        playerMetrics: Array.isArray(parsed.playerMetrics) ? parsed.playerMetrics : [],
        ballPosition: parsed.ballPosition,
        events: Array.isArray(parsed.events) ? parsed.events : [],
        formation: parsed.formation,
        intensity: parsed.intensity || 'medium',
      };
    } catch (error) {
      console.error('Sports frame analysis error:', error);
      throw error;
    }
  }

  /**
   * Analyze frame for both academic and sports content (auto-detect)
   */
  async analyzeFrameAuto(frameBase64: string): Promise<VisionAnalysisResult> {
    const startTime = Date.now();
    
    try {
      // First, classify frame content
      const classificationResponse = await client.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 256,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: 'image/jpeg',
                  data: frameBase64,
                },
              },
              {
                type: 'text',
                text: `Classify this frame quickly. Is it:
                1. Academic content (document, slide, board, diagram)
                2. Sports/game content (soccer, basketball, etc)
                3. Other (livestream, normal video, etc)

                Respond with ONLY: "academic", "sports", or "other"`,
              },
            ],
          },
        ],
      });

      const classText = classificationResponse.content
        .find(c => c.type === 'text')
        ?.type === 'text'
        ? (classificationResponse.content.find(c => c.type === 'text') as any).text.toLowerCase()
        : 'other';

      // Then analyze based on classification
      let analysis: any = {};

      if (classText.includes('academic')) {
        analysis.academic = await this.analyzeAcademicFrame(frameBase64);
      } else if (classText.includes('sports')) {
        analysis.sports = await this.analyzeSportsFrame(frameBase64);
      } else {
        // General analysis
        const generalResponse = await client.messages.create({
          model: 'claude-3-5-sonnet-20241022',
          max_tokens: 512,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'image',
                  source: {
                    type: 'base64',
                    media_type: 'image/jpeg',
                    data: frameBase64,
                  },
                },
                {
                  type: 'text',
                  text: 'Briefly describe what you see in this video frame in 2-3 sentences.',
                },
              ],
            },
          ],
        });

        const generalText = generalResponse.content.find(c => c.type === 'text');
        analysis.general = generalText?.type === 'text' ? (generalText as any).text : '';
      }

      return {
        frameIndex: 0,
        timestamp: Date.now(),
        analysis,
        confidence: 0.85,
        processingTimeMs: Date.now() - startTime,
      };
    } catch (error) {
      console.error('Auto frame analysis error:', error);
      throw error;
    }
  }

  /**
   * Batch analyze multiple frames with rate limiting
   */
  async analyzeFrames(
    frames: Array<{ base64: string; index: number; timestamp: number }>,
    analysisType: 'academic' | 'sports' | 'auto' = 'auto'
  ): Promise<VisionAnalysisResult[]> {
    const results: VisionAnalysisResult[] = [];

    for (const frame of frames) {
      try {
        let result: VisionAnalysisResult;

        switch (analysisType) {
          case 'academic':
            const academic = await this.analyzeAcademicFrame(frame.base64);
            result = {
              frameIndex: frame.index,
              timestamp: frame.timestamp,
              analysis: { academic },
              confidence: 0.85,
              processingTimeMs: 0,
            };
            break;

          case 'sports':
            const sports = await this.analyzeSportsFrame(frame.base64);
            result = {
              frameIndex: frame.index,
              timestamp: frame.timestamp,
              analysis: { sports },
              confidence: 0.85,
              processingTimeMs: 0,
            };
            break;

          case 'auto':
          default:
            result = await this.analyzeFrameAuto(frame.base64);
            result.frameIndex = frame.index;
            result.timestamp = frame.timestamp;
            break;
        }

        results.push(result);

        // Rate limiting: respect API limits
        await this.delay(100); // Small delay between requests
      } catch (error) {
        console.error(`Frame ${frame.index} analysis failed:`, error);
        results.push({
          frameIndex: frame.index,
          timestamp: frame.timestamp,
          analysis: {},
          confidence: 0,
          processingTimeMs: 0,
        });
      }
    }

    return results;
  }

  /**
   * Get optimal frame sampling strategy
   */
  getFrameSamplingStrategy(totalFrames: number, videoDurationSeconds: number): number[] {
    const fps = totalFrames / videoDurationSeconds;
    const framesPerSecondToProcess = Math.min(this.maxFramesPerSecond, Math.ceil(fps / 2));

    if (this.analysisMode === 'uniform') {
      // Process every Nth frame uniformly
      const interval = Math.max(1, Math.floor(fps / framesPerSecondToProcess));
      return Array.from({ length: Math.ceil(totalFrames / interval) }, (_, i) => i * interval);
    } else {
      // Smart mode: sample more during high-activity periods
      // For now, use uniform but could be enhanced with motion detection
      const interval = Math.max(1, Math.floor(fps / framesPerSecondToProcess));
      return Array.from({ length: Math.ceil(totalFrames / interval) }, (_, i) => i * interval);
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export const visionService = new OpenAIVisionService();
