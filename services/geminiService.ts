
import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });

export interface ReliabilityAnalysis {
  is_trustworthy: boolean;
  confidence_score: number;
  summary: string;
  detected_emotions: string[];
}

export const analyzeReliability = async (
  prompt: string,
  imageData?: string
): Promise<ReliabilityAnalysis> => {
  const model = 'gemini-3-flash-preview';
  
  const contents: any[] = [{ text: prompt }];
  if (imageData) {
    contents.push({
      inlineData: {
        mimeType: 'image/jpeg',
        data: imageData.split(',')[1],
      },
    });
  }

  const response = await ai.models.generateContent({
    model,
    contents: { parts: contents },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          is_trustworthy: { type: Type.BOOLEAN },
          confidence_score: { type: Type.NUMBER, description: "Score from 0 to 100" },
          summary: { type: Type.STRING },
          detected_emotions: { 
            type: Type.ARRAY, 
            items: { type: Type.STRING } 
          }
        },
        required: ["is_trustworthy", "confidence_score", "summary", "detected_emotions"]
      }
    }
  });

  return JSON.parse(response.text || '{}');
};
