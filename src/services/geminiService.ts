import {GoogleGenAI, Type} from "@google/genai";
import { Question, ExerciseType } from "../types";

const ai = new GoogleGenAI({apiKey: process.env.GEMINI_API_KEY || ""});

export async function generateQuestion(topic: string, level: string, type: ExerciseType = 'Multiple Choice'): Promise<Partial<Question>> {
  let typeInstruction = "";
  if (type === 'Multiple Choice') {
    typeInstruction = "JSON: id, question, options[4], correctAnswer.";
  } else if (type === 'Unscramble') {
    typeInstruction = "JSON: id, question (scrambled sentence), correctAnswer (unscrambled sentence).";
  } else if (type === 'Fill in the blanks') {
    typeInstruction = "JSON: id, question (sentence with ___), correctAnswer (the missing word).";
  } else if (type === 'Complete Sentences') {
    typeInstruction = "JSON: id, question (start of sentence), correctAnswer (completion).";
  } else {
    typeInstruction = "JSON: id, question, correctAnswer.";
  }

  const prompt = `Generate 1 English quiz question of type '${type}' for a student in ${level} (School grade). Topic: ${topic}. ${typeInstruction}`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-lite-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            question: { type: Type.STRING },
            options: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING } 
            },
            correctAnswer: { type: Type.STRING }
          },
          required: ["id", "question", "options", "correctAnswer"]
        }
      }
    });

    return JSON.parse(response.text || "{}");
  } catch (error) {
    console.error("Error generating question:", error);
    return { id: 'err', question: 'Error loading question', options: [], correctAnswer: '' };
  }
}

export async function generateChatResponse(message: string, history: { role: 'user' | 'model', text: string }[]): Promise<string> {
  const chat = ai.chats.create({
    model: "gemini-3.1-flash-lite-preview",
    config: {
      systemInstruction: "You are an expert educational assistant for Professor Randy Monsanto. You help students and teachers with English learning, game rules, and motivation. Keep responses short, fun, and encouraging.",
    },
  });

  const response = await chat.sendMessage({
    message: message,
  });

  return response.text || "I'm here to help!";
}
