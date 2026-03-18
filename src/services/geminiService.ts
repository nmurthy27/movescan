import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export interface AIAnalysisResult {
  name: string;
  category: string;
  size: 'Small' | 'Medium' | 'Large';
  volume: number;
  isFragile: boolean;
  confidence: number;
}

export async function analyzeItemImage(base64Image: string): Promise<AIAnalysisResult> {
  const model = "gemini-3-flash-preview";
  
  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        parts: [
          {
            text: `Analyze this image of a household item for a moving inventory. 
            Identify the item, categorize it, estimate its size tier (Small, Medium, Large), 
            and estimate its volume in cubic meters. 
            Also, determine if it is fragile.
            
            Size Tiers:
            - Small: Microwave, bedside lamps, loose items (approx 0.1 m3)
            - Medium: Chairs, small tables, large boxes (approx 0.5 m3)
            - Large: Furniture, appliances (approx 2.0 m3)`
          },
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: base64Image.split(',')[1] || base64Image
            }
          }
        ]
      }
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: "Name of the item" },
          category: { type: Type.STRING, description: "Category (e.g., Furniture, Appliance, Box)" },
          size: { type: Type.STRING, enum: ["Small", "Medium", "Large"] },
          volume: { type: Type.NUMBER, description: "Estimated volume in cubic meters" },
          isFragile: { type: Type.BOOLEAN, description: "Whether the item is fragile" },
          confidence: { type: Type.NUMBER, description: "Confidence score (0-1)" }
        },
        required: ["name", "category", "size", "volume", "isFragile", "confidence"]
      }
    }
  });

  try {
    const result = JSON.parse(response.text || "{}");
    return result as AIAnalysisResult;
  } catch (error) {
    console.error("Failed to parse AI response:", error);
    throw new Error("Failed to analyze image");
  }
}

export async function generateMoveSummary(items: any[]): Promise<string> {
  const model = "gemini-3-flash-preview";
  
  const response = await ai.models.generateContent({
    model,
    contents: `Based on this inventory of ${items.length} items, provide a professional summary for a moving quote. 
    Include total estimated volume and any special handling notes for fragile items.
    
    Items: ${JSON.stringify(items.map(i => ({ name: i.name, size: i.size, room: i.room, isFragile: i.isFragile })))}`
  });

  return response.text || "No summary available.";
}
