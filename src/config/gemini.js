// Google Gemini provider — Google Gen AI SDK (@google/genai).
//
// This module implements the AIProvider interface from Phase 1:
//   generateEmbedding(text)          -> number[]  (one vector for the text)
//   generateResponse(prompt)         -> string    (full answer)
//   generateStreamingResponse(prompt) -> AsyncGenerator<string> (SSE chunks)
//
// Models (the single source of truth lives in .env, read via env.js):
//   Embedding: gemini-embedding-2 — Google's current recommended embedding
//              model for new projects. Full vectors are 3072-dimensional.
//   Chat:      gemini-3.8-flash   — current GA Flash model.
//
// DIMENSION RULE — read this before touching anything here:
// We deliberately do NOT set outputDimensionality. The model default is
// 3072 dimensions, and every consumer uses GEMINI_EMBED_DIMENSIONS from
// env.js: Qdrant collection sizes, the connection test, and (Phase 8) all
// document indexing and search. If you ever change the model or the
// dimension, you must re-embed every stored vector — vectors from
// different models or dimensions are incompatible and cannot be searched
// together. generateEmbedding() enforces this: it throws if the model
// returns a dimension different from GEMINI_EMBED_DIMENSIONS.
//
// NOTE on gemini-embedding-2: unlike the older gemini-embedding-001, it
// does NOT accept a task_type parameter. Task context is written into the
// text instead (Phase 8 uses "title: ... | text: ..." for documents and
// "task: search result | query: ..." for questions).
const { GoogleGenAI } = require('@google/genai');
const env = require('./env');

// Lazy initialization on purpose: importing this file must NOT crash when
// GEMINI_API_KEY is missing. The error appears only when AI is actually
// used, so the API server and worker can boot and be tested first.
let client = null;

function getGeminiClient() {
  if (!env.geminiApiKey) {
    throw new Error(
      'GEMINI_API_KEY is not set. Add it to your .env file (see .env.example).'
    );
  }
  if (!client) {
    client = new GoogleGenAI({ apiKey: env.geminiApiKey });
  }
  return client;
}

async function generateEmbedding(text) {
  const ai = getGeminiClient();
  const response = await ai.models.embedContent({
    model: env.geminiEmbedModel,
    contents: text,
  });
  const values =
    response.embeddings && response.embeddings[0] && response.embeddings[0].values;
  if (!values) {
    throw new Error('Gemini returned no embedding values');
  }
  if (values.length !== env.geminiEmbedDimensions) {
    throw new Error(
      `Embedding dimension mismatch: model returned ${values.length} dimensions ` +
        `but GEMINI_EMBED_DIMENSIONS is ${env.geminiEmbedDimensions}. ` +
        'Update the constant or the model — and re-embed any stored vectors.'
    );
  }
  return values;
}

async function generateResponse(prompt) {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: env.geminiChatModel,
    contents: prompt,
  });
  return response.text || '';
}

async function* generateStreamingResponse(prompt) {
  const ai = getGeminiClient();
  const stream = await ai.models.generateContentStream({
    model: env.geminiChatModel,
    contents: prompt,
  });
  for await (const chunk of stream) {
    if (chunk.text) {
      yield chunk.text;
    }
  }
}

module.exports = {
  getGeminiClient,
  generateEmbedding,
  generateResponse,
  generateStreamingResponse,
};
