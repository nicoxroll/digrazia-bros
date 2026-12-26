// El asistente de Digrazia Brothers.
import { fail, gemini, refuse, text } from "./_gemini.js";
import { nvidia } from "./_nvidia.js";

const WHO =
  "You are a helpful and quick assistant for Digrazia Brothers, a luxury furniture store. Keep answers concise and elegant. Use Markdown for formatting. If the user asks for design advice, be sophisticated. Always reply in the language the customer writes in.";

/** Contesta NVIDIA, si está su clave; si no está o no anda, Gemini. */
async function answer(turns) {
  if (nvidia) {
    try {
      let said = "";
      for await (const part of nvidia(WHO, turns)) said += part;
      return said.trim();
    } catch (e) {
      if (!gemini) throw e;
      console.error("Chat, sigue Gemini:", String(e?.message).slice(0, 300));
    }
  }
  const made = await gemini.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
    config: { systemInstruction: WHO },
  });
  return made.text;
}

export async function POST(request) {
  const no = refuse(request, "chat", 30);
  if (no) return no;
  if (!nvidia && !gemini) return fail(503, "El asistente no está configurado.");

  const body = await request.json().catch(() => null);
  const prompt = text(body?.prompt, 4000);
  const history = Array.isArray(body?.history) ? body.history.slice(-20) : [];
  if (!prompt || !history.every((t) => (t?.role === "user" || t?.role === "model") && text(t.text, 4000))) {
    return fail(400, "La consulta no es válida.");
  }
  // Gemini exige que empiece la persona, y el chat arranca con un saludo del asistente.
  while (history[0]?.role === "model") history.shift();

  try {
    return Response.json({ text: await answer([...history, { role: "user", text: prompt }]) });
  } catch (e) {
    console.error("Chat:", e?.status, String(e?.message).slice(0, 300));
    return fail(502, "El asistente no pudo contestar.");
  }
}
