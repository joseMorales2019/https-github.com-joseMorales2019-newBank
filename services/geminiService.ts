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
  // Se obtiene la API Key exclusivamente de la variable de entorno configurada.
  // La instancia se crea dentro de la función para asegurar que el error de inicialización
  // no bloquee la carga de toda la aplicación si la clave es indefinida al inicio.
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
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

  // La propiedad .text devuelve el string generado directamente
  return JSON.parse(response.text || '{}');
};