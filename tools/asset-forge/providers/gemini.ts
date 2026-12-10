import { GoogleGenAI, Modality, type GenerateContentParameters, type GenerateContentResponse } from '@google/genai';
import type { ForgeRequest } from '../request';
import type { preparePrompt } from '../prompt';
import { imageFormat } from '../processing/sheet';

type Generate = (input: GenerateContentParameters) => Promise<Pick<GenerateContentResponse, 'candidates' | 'promptFeedback'>>;

export function geminiGeneration(apiKey = process.env.GEMINI_API_KEY): Generate {
  if (!apiKey) throw new Error('Set GEMINI_API_KEY in the development environment before generating.');
  const client = new GoogleGenAI({ apiKey });
  return (input) => client.models.generateContent(input);
}

export async function requestGeminiImage(
  request: ForgeRequest,
  { prompt, references }: Awaited<ReturnType<typeof preparePrompt>>,
  generate: Generate,
): Promise<Buffer[]> {
  const { model, aspectRatio, imageSize } = request.provider;
  const response = await generate({
    model,
    contents: [
      { text: prompt },
      ...references.map(({ bytes }) => ({
        inlineData: { mimeType: imageFormat(bytes) === 'png' ? 'image/png' : 'image/jpeg', data: bytes.toString('base64') },
      })),
    ],
    config: { responseModalities: [Modality.IMAGE], imageConfig: aspectRatio || imageSize ? { aspectRatio, imageSize } : undefined },
  });
  const images = response.candidates?.flatMap((candidate) => candidate.content?.parts?.flatMap((part) => (
    !part.thought && part.inlineData?.data && part.inlineData.mimeType?.startsWith('image/')
      ? [Buffer.from(part.inlineData.data, 'base64')] : []
  )) ?? []) ?? [];
  if (!images.length) {
    const reasons = [response.promptFeedback?.blockReason, ...(response.candidates ?? []).map((item) => item.finishReason)].filter(Boolean);
    throw new Error(`Gemini returned no image${reasons.length ? ` (${reasons.join(', ')})` : ''}. Check model access, input references and provider limits.`);
  }
  return images;
}
