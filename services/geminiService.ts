
import { GoogleGenAI, Type } from "@google/genai";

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
  try {
    // Se utiliza la clave de API proporcionada explícitamente para resolver el error "An API Key must be set"
    const ai = new GoogleGenAI({ apiKey: "AIzaSyBgeuGJOmZ5ZndXedQvj6IFBrOHMTgnnw0" });
    
    // Usamos Gemini 3 Pro para tareas de razonamiento complejo sobre confiabilidad
    const model = 'gemini-3-pro-preview';
    
    const parts: any[] = [{ text: prompt }];
    if (imageData) {
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: imageData.split(',')[1],
        },
      });
    }

    const response = await ai.models.generateContent({
      model,
      contents: { parts },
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
  } catch (error: any) {
    console.error("Error en análisis de Gemini:", error);
    // Si la entidad no es encontrada, es probable que la clave de API sea inválida o haya expirado
    if (error.message?.includes("Requested entity was not found") && typeof window !== 'undefined' && (window as any).aistudio) {
      await (window as any).aistudio.openSelectKey();
    }
    throw error;
  }
};
