/**
 * DentiApp2 Gemini command gateway — Cloudflare Worker
 * Configure GEMINI_API_KEY as a Worker secret. Never put it in GitHub Pages.
 */
const MODEL = "gemini-3.1-flash-lite";
const recentRequests = new Map();
const ALLOWED_ORIGINS = new Set([
  "https://appsfrees.github.io",
  "https://apps-frees.github.io"
]);
const cors = origin => ({
  "Access-Control-Allow-Origin": ALLOWED_ORIGINS.has(origin) ? origin : "https://appsfrees.github.io",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Denti-Token",
  "Vary": "Origin"
});
const json = (data, status, origin) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", ...cors(origin) }
});
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
    if (request.method !== "POST") return json({ error: "Método no permitido." }, 405, origin);
    if (!ALLOWED_ORIGINS.has(origin)) return json({ error: "Origen no autorizado." }, 403, origin);
    if (!env.GEMINI_API_KEY) return json({ error: "Falta configurar el secreto GEMINI_API_KEY en el Worker." }, 503, origin);
    if (!env.DENTI_CLIENT_TOKEN || request.headers.get("X-Denti-Token") !== env.DENTI_CLIENT_TOKEN) return json({ error: "Token de acceso no válido. Configura el token del Worker en DentiApp." }, 401, origin);
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const now = Date.now();
    const bucket = recentRequests.get(ip) || { start: now, count: 0 };
    if (now - bucket.start > 60000) { bucket.start = now; bucket.count = 0; }
    bucket.count += 1; recentRequests.set(ip, bucket);
    if (bucket.count > 20) return json({ error: "Límite temporal alcanzado. Espera un minuto antes de volver a dictar." }, 429, origin);
    if (recentRequests.size > 5000) for (const [key, value] of recentRequests) if (now - value.start > 120000) recentRequests.delete(key);
    const length = Number(request.headers.get("Content-Length") || 0);
    if (length > 12000) return json({ error: "La orden es demasiado larga." }, 413, origin);
    let body;
    try { body = await request.json(); } catch { return json({ error: "Solicitud JSON no válida." }, 400, origin); }
    const transcript = String(body.transcript || "").trim().slice(0, 1200);
    const alternatives = Array.isArray(body.alternatives) ? body.alternatives.map(x => String(x).slice(0, 300)).slice(0, 5) : [];
    const moduleName = String(body.module || "módulo actual").slice(0, 80);
    const actions = Array.isArray(body.availableActions) ? body.availableActions.map(x => String(x).slice(0, 90)).slice(0, 60) : [];
    if (!transcript) return json({ error: "No se recibió ninguna orden." }, 400, origin);
    const prompt = `Eres el intérprete de órdenes por voz de DentiApp, una aplicación odontológica en español de Perú.
Convierte la orden hablada en UNA instrucción corta y clara que el motor local de DentiApp pueda ejecutar.
No inventes datos ni afirmes que una acción ya se realizó. No escribas explicaciones fuera del JSON.
MÓDULO ACTUAL: ${moduleName}
ACCIONES VISIBLES EN ESTE MÓDULO: ${JSON.stringify(actions)}
TRANSCRIPCIÓN PRINCIPAL: ${transcript}
ALTERNATIVAS DEL RECONOCEDOR: ${JSON.stringify(alternatives)}
REGLAS:
- Devuelve command con una orden natural canónica en español, sin la palabra de activación «Denti».
- Navegación: «abre agenda», «abre ficha clínica», «abre ortodoncia», «abre cefalometría», «abre historia clínica», «abre presupuestos», «abre odontograma», «abre inicio».
- Pacientes: conserva exactamente el nombre dictado: «busca al paciente NOMBRE» o «abre la ficha del paciente NOMBRE».
- Odontograma: conserva número FDI y superficies. Ejemplos: «caries por distal pieza 41», «obturación con resina en buen estado pieza 45 por mesial», «endodoncia pieza 16 en mal estado», «diente ausente pieza 24».
- Los números FDI tienen dos dígitos; interpreta palabras numéricas («cuatro uno» = 41, «cuatro cinco» = 45). No conviertas números de pieza en cantidades.
- Superficies: mesial, distal, oclusal/incisal, vestibular/bucal/labial, palatina/lingual. Conserva todas las superficies mencionadas.
- Tratamientos: caries, endodoncia, obturación/restauración con resina, diente extraído, diente ausente, corona, pulpotomía, pulpectomía, sellante, remanente radicular.
- Estado «en buen estado» o «en mal estado» debe conservarse; no lo inventes si no se dijo.
- Si la orden corresponde a un botón/acción visible, usa su etiqueta exacta como «abre la sección NOMBRE»; nunca inventes una acción oculta.
- Si la transcripción no permite identificar con seguridad la pieza, el nombre del paciente o la acción, deja command vacío y explica qué dato falta en clarification.
- No interpretes consejos clínicos ni cambies diagnósticos; solo traduce la orden del profesional a una instrucción.
Responde con JSON válido según el esquema.`;
    const payload = {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 220,
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            command: { type: "STRING" },
            clarification: { type: "STRING" },
            confidence: { type: "NUMBER" }
          },
          required: ["command", "clarification", "confidence"]
        }
      }
    };
    try {
      const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify(payload)
      });
      const data = await upstream.json();
      if (!upstream.ok) return json({ error: data.error?.message || "Gemini no pudo interpretar la orden." }, 502, origin);
      const raw = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
      const parsed = JSON.parse(raw);
      const command = String(parsed.command || "").trim().slice(0, 240);
      const clarification = String(parsed.clarification || "").trim().slice(0, 240);
      const confidence = Math.max(0, Math.min(1, Number(parsed.confidence) || 0));
      if (confidence < 0.65) return json({ command: "", clarification: clarification || "No pude distinguir con seguridad la orden. Repítela más despacio.", confidence }, 200, origin);
      return json({ command, clarification, confidence, model: MODEL }, 200, origin);
    } catch (error) {
      return json({ error: "Error al comunicarse con Gemini: " + String(error.message || error).slice(0, 180) }, 502, origin);
    }
  }
};
