// El asistente contesta desde el servidor (carpeta api/): la clave de Gemini no
// llega al navegador.
import { DISABLE_GEMINI } from "../constants";
import { Product } from "../types";

interface Message {
  role: "user" | "assistant";
  content: string;
}

const MAX_TEXT = 4000;

async function post(path: string, body: unknown): Promise<Response> {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`${path} failed (${res.status})`);
  return res;
}

/** Achica una foto a 1600 px y la pasa a JPEG: así las dos entran en un pedido. */
async function shrink(src: string): Promise<string> {
  const img = new Image();
  img.src = src.startsWith("data:") ? src : `data:image/jpeg;base64,${src}`;
  await img.decode();
  const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.naturalWidth * k);
  canvas.height = Math.round(img.naturalHeight * k);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not get canvas context");
  // Sin este fondo, lo transparente de un PNG sale negro.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export class GeminiService {
  /**
   * Chat with history context
   */
  static async chat(history: Message[]) {
    if (DISABLE_GEMINI) return { role: "assistant", content: "AI is disabled." };

    const turns = history
      .filter((msg) => msg.content.trim())
      .map((msg) => ({
        role: msg.role === "assistant" ? "model" : "user",
        text: msg.content.slice(0, MAX_TEXT),
      }));
    const prompt = turns.pop()?.text;
    const { text } = await (await post("/api/chat", { prompt, history: turns.slice(-20) })).json();
    return { role: "assistant", content: text as string };
  }

  /**
   * Studio image from a description
   */
  static async generateVisual(prompt: string) {
    if (DISABLE_GEMINI) return null;
    const res = await post("/api/visualize", { prompt: prompt.slice(0, 1000) });
    return toDataUrl(await res.blob());
  }

  /**
   * Places the furniture in the photo of the room
   */
  static async visualizeInSpace(
    roomImage: string,
    product: Product,
    userPrompt: string,
  ) {
    if (DISABLE_GEMINI) return null;
    const furniture = await toDataUrl(await (await fetch(product.image)).blob());
    const [room, item] = await Promise.all([shrink(roomImage), shrink(furniture)]);
    const res = await post("/api/visualize", {
      room,
      product: item,
      name: product.name.slice(0, 200),
      prompt: userPrompt.slice(0, 1000),
    });
    return toDataUrl(await res.blob());
  }
}
