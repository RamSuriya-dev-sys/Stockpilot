import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createRemoteJWKSet, jwtVerify } from 'jose';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Load public Firebase project ID for verifying client ID tokens (no IAM / Admin SDK needed)
let firebaseProjectId = process.env.FIREBASE_PROJECT_ID || '';
try {
  const cfgPath = path.resolve(__dirname, isProd ? '../firebase-applet-config.json' : 'firebase-applet-config.json');
  const altCfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const targetPath = fs.existsSync(cfgPath) ? cfgPath : altCfgPath;
  if (fs.existsSync(targetPath)) {
    const raw = JSON.parse(fs.readFileSync(targetPath, 'utf-8')) as { projectId?: string };
    if (raw.projectId) firebaseProjectId = raw.projectId;
  }
} catch {
  // Ignore config read error; verified below
}

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

interface AuthedRequest extends Request {
  user?: {
    uid: string;
    email?: string;
    emailVerified?: boolean;
  };
}

async function requireFirebaseAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || !firebaseProjectId) {
    res.status(401).json({ error: 'Invalid authentication context.' });
    return;
  }
  try {
    const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${firebaseProjectId}`,
      audience: firebaseProjectId,
    });
    const uid = typeof payload.sub === 'string' ? payload.sub : '';
    if (!uid) {
      res.status(401).json({ error: 'Invalid authentication token.' });
      return;
    }
    req.user = {
      uid,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      emailVerified: Boolean(payload.email_verified),
    };
    next();
  } catch {
    res.status(401).json({ error: 'Your session token expired or is invalid. Please sign in again.' });
  }
}

// Shared Gemini client (server-side only, never exposed to browser)
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const ProductInputSchema = z.object({
  id: z.string().min(1).max(128),
  productCode: z.string().min(1).max(60),
  name: z.string().min(1).max(160),
  category: z.string().max(80).optional().default('General Products'),
  unit: z.string().max(40).optional().default('Unit'),
  description: z.string().max(800).optional().default(''),
});

const AnalyzeRequestSchema = z.object({
  products: z.array(ProductInputSchema).min(1).max(100),
  candidateName: z.string().max(160).optional(),
  candidateDescription: z.string().max(800).optional(),
  candidateUnit: z.string().max(40).optional(),
  candidateCategory: z.string().max(80).optional(),
});

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: 'stockpilot',
    aiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

// AI Material Standardization endpoint
app.post('/api/ai/standardize', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = AnalyzeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid product payload for analysis.',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  let ai: GoogleGenAI;
  try {
    ai = getGeminiClient();
  } catch {
    res.status(503).json({
      error: 'Gemini AI is not configured on the server yet. Normal inventory management continues to work normally.',
    });
    return;
  }

  const { products, candidateName, candidateDescription, candidateUnit, candidateCategory } = parsed.data;
  const catalogJson = JSON.stringify(products);

  const taskPrompt = candidateName
    ? `Analyze this new candidate material entry against the existing inventory catalog.
Candidate Material:
- Name: "${candidateName}"
- Category: "${candidateCategory || 'Unspecified'}"
- Unit: "${candidateUnit || 'Unspecified'}"
- Description: "${candidateDescription || 'None'}"

Existing Catalog:
${catalogJson}

Identify if the candidate matches or duplicates any existing material, suggest a clean standardized naming convention (Title Case, consistent unit format like "50 kg"), match category/unit, explain why, assign confidenceLevel ("high" | "medium" | "low"), and if confidence is low or ambiguous, recommend manual review. Do NOT invent technical specs or details that aren't in the input.`
    : `Analyze this inventory catalog of products and raw materials to identify:
1. Potential duplicate or near-duplicate material names (e.g., "Cement 50 KG", "50kg Cement Bag", "Cement Bag 50 Kilograms").
2. Inconsistent naming, unit formatting, or category labels that would benefit from a standardized master name.

Inventory Catalog:
${catalogJson}

Rules:
- Only return real, grounded suggestions based on the provided catalog. Never invent products or specs not present in the input.
- Each suggestion must reference an existing product's exact "id" as originalProductId and exact "name" as originalName.
- If a duplicate match exists, include the matched product's exact "id" as matchedProductId and exact "name" as matchedProductName, and set possibleDuplicate to true.
- If a material name simply needs cleanup/standardization without a duplicate, set possibleDuplicate to false and leave matchedProductId/matchedProductName as empty strings.
- If you are uncertain about a match, set confidenceLevel to "low" and provide a clear manual reviewRecommendation.
- Return an empty array [] if all product names are already clean, distinct, and well-standardized.`;

  const responseSchema = {
    type: 'object',
    properties: {
      summary: {
        type: 'string',
        description: 'Brief 1-2 sentence overview of standardization findings.',
      },
      suggestions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            originalProductId: { type: 'string' },
            originalName: { type: 'string' },
            matchedProductId: { type: 'string' },
            matchedProductName: { type: 'string' },
            suggestedStandardName: { type: 'string' },
            suggestedCategory: { type: 'string' },
            suggestedUnit: { type: 'string' },
            matchingReason: { type: 'string' },
            confidenceLevel: { type: 'string', enum: ['high', 'medium', 'low'] },
            possibleDuplicate: { type: 'boolean' },
            reviewRecommendation: { type: 'string' },
          },
          required: [
            'originalProductId',
            'originalName',
            'suggestedStandardName',
            'matchingReason',
            'confidenceLevel',
            'possibleDuplicate',
            'reviewRecommendation',
          ],
        },
      },
    },
    required: ['summary', 'suggestions'],
  };

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: taskPrompt,
      system_instruction:
        'You are a careful industrial inventory master-data standardization analyst for StockPilot. You strictly analyze the provided material names, categories, units, and descriptions. Never invent specifications, brands, grades, or quantities that are absent from the input. Always advise human admin review.',
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: responseSchema,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({
        error: 'The AI service returned an empty response. Please try again or review materials manually.',
      });
      return;
    }

    const result = JSON.parse(rawText) as {
      summary?: string;
      suggestions?: Array<Record<string, unknown>>;
    };

    const validIds = new Set(products.map((p) => p.id));
    const safeSuggestions = Array.isArray(result.suggestions)
      ? result.suggestions
          .filter((s) => candidateName || (typeof s.originalProductId === 'string' && validIds.has(s.originalProductId)))
          .map((s) => {
            const matchedId = typeof s.matchedProductId === 'string' && validIds.has(s.matchedProductId) ? s.matchedProductId : '';
            const confidence = s.confidenceLevel === 'high' || s.confidenceLevel === 'medium' || s.confidenceLevel === 'low'
              ? s.confidenceLevel
              : 'low';
            return {
              originalProductId: typeof s.originalProductId === 'string' && s.originalProductId.trim()
                ? s.originalProductId.trim().slice(0, 128)
                : 'candidate',
              originalName: typeof s.originalName === 'string' && s.originalName.trim()
                ? s.originalName.trim().slice(0, 160)
                : (candidateName || 'Unknown'),
              matchedProductId: matchedId,
              matchedProductName: matchedId && typeof s.matchedProductName === 'string'
                ? s.matchedProductName.trim().slice(0, 160)
                : '',
              suggestedStandardName: typeof s.suggestedStandardName === 'string' && s.suggestedStandardName.trim()
                ? s.suggestedStandardName.trim().slice(0, 160)
                : (candidateName || 'Manual review needed'),
              suggestedCategory: typeof s.suggestedCategory === 'string' ? s.suggestedCategory.trim().slice(0, 80) : '',
              suggestedUnit: typeof s.suggestedUnit === 'string' ? s.suggestedUnit.trim().slice(0, 40) : '',
              matchingReason: typeof s.matchingReason === 'string' && s.matchingReason.trim()
                ? s.matchingReason.trim().slice(0, 800)
                : 'Similarity detected based on material naming patterns.',
              confidenceLevel: confidence,
              possibleDuplicate: Boolean(s.possibleDuplicate),
              reviewRecommendation: typeof s.reviewRecommendation === 'string' && s.reviewRecommendation.trim()
                ? s.reviewRecommendation.trim().slice(0, 400)
                : 'Admin review required before updating product record.',
            };
          })
      : [];

    res.json({
      summary: typeof result.summary === 'string' && result.summary.trim()
        ? result.summary.trim()
        : `Analyzed ${products.length} material record(s) and found ${safeSuggestions.length} suggestion(s) for review.`,
      suggestions: safeSuggestions,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('Gemini standardization error:', message);
    if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || message.includes('403')) {
      res.status(503).json({
        error: 'The server AI key is unavailable or invalid. Please check Settings > Secrets. Normal inventory operations continue to work.',
      });
      return;
    }
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      res.status(429).json({
        error: 'AI quota limit reached temporarily. Please try again later or review materials manually.',
      });
      return;
    }
    res.status(502).json({
      error: 'Unable to complete AI standardization right now. Normal product management remains unaffected.',
    });
  }
});

// Unknown API route handler
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, '.');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StockPilot server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start StockPilot server:', err);
  process.exit(1);
});
