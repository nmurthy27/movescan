import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export interface AIAnalysisResult {
  name: string;
  category: string;
  size: 'Small' | 'Medium' | 'Large';
  volume: number;
  isFragile: boolean;
  confidence: number;
  dimensions: {
    length_cm: number;
    width_cm: number;
    height_cm: number;
    unit: string;
  };
  weight_logic: {
    estimated_actual_weight_kg: number;
    volumetric_weight_kg: number;
    chargeable_weight_kg: number;
  };
}

export async function analyzeItemImage(base64Image: string): Promise<AIAnalysisResult> {
  const model = "gemini-3-flash-preview";
  
  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        parts: [
          {
            text: `Role: You are a Logistics Visual Auditor.
            Task: Analyze the uploaded image. Identify all furniture and boxes.
            Estimation Logic:
            - Estimate dimensions (L x W x H) in cm based on standard object sizes.
            - Calculate Volumetric Weight (Wv) using the formula: (L x W x H) / 5000.
            - Compare with standard weights for that object to find the Chargeable Weight (the higher of actual vs volumetric).
            - Estimate volume in cubic meters (m3).
            - Categorize the item and determine if it is fragile.
            - Assign a confidence score (0-1).
            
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
          confidence: { type: Type.NUMBER, description: "Confidence score (0-1)" },
          dimensions: {
            type: Type.OBJECT,
            properties: {
              length_cm: { type: Type.NUMBER },
              width_cm: { type: Type.NUMBER },
              height_cm: { type: Type.NUMBER },
              unit: { type: Type.STRING }
            },
            required: ["length_cm", "width_cm", "height_cm", "unit"]
          },
          weight_logic: {
            type: Type.OBJECT,
            properties: {
              estimated_actual_weight_kg: { type: Type.NUMBER },
              volumetric_weight_kg: { type: Type.NUMBER },
              chargeable_weight_kg: { type: Type.NUMBER }
            },
            required: ["estimated_actual_weight_kg", "volumetric_weight_kg", "chargeable_weight_kg"]
          }
        },
        required: ["name", "category", "size", "volume", "isFragile", "confidence", "dimensions", "weight_logic"]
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
