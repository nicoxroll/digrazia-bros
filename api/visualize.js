// Las imágenes: ubica un mueble en la foto del ambiente o, sin fotos, dibuja lo que se pide.
import { fail, gemini, refuse, text } from "./_gemini.js";

/** Separa una imagen (data:…) en su tipo y sus datos, como la pide Gemini. */
function image(v) {
  const [, mimeType, data] = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(text(v, 3_000_000) ?? "") ?? [];
  return data ? { inlineData: { mimeType, data } } : null;
}

/** Arma el pedido, o null si falta algo. */
function order(body) {
  const prompt = text(body?.prompt, 1000);
  if (!body?.room) {
    return prompt && {
      contents: { parts: [{ text: `Create a professional high-end furniture studio photo for Digrazia Brothers: ${prompt}` }] },
      config: { imageConfig: { aspectRatio: "1:1", imageSize: "1K" } },
    };
  }
  const room = image(body.room);
  const product = image(body.product);
  const name = text(body.name, 200);
  if (!room || !product || !name) return null;
  return {
    contents: {
      parts: [
        room,
        product,
        {
          text: `Image 1 is a photo of my room. Image 2 is the "${name}" furniture. Please realistically place the furniture from Image 2 into the room shown in Image 1. Maintain perspective, lighting, and shadow consistency. Additional instructions: ${prompt ?? ""}`,
        },
      ],
    },
  };
}

export async function POST(request) {
  const no = refuse(request, "visualize", 6);
  if (no) return no;
  if (!gemini) return fail(503, "El simulador no está configurado.");

  const ask = order(await request.json().catch(() => null));
  if (!ask) return fail(400, "Faltan datos para la imagen.");

  try {
    const { candidates } = await gemini.models.generateContent({ model: "gemini-3-pro-image-preview", ...ask });
    const made = candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
    if (!made) return fail(502, "No se pudo generar la imagen.");
    return new Response(Buffer.from(made.data, "base64"), { headers: { "Content-Type": made.mimeType || "image/png" } });
  } catch (e) {
    console.error("Gemini, imágenes:", e?.status, String(e?.message).slice(0, 300));
    return fail(502, "No se pudo generar la imagen.");
  }
}
