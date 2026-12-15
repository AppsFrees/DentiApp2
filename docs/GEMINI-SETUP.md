# Configurar Gemini para DentiApp2

La aplicación está publicada como sitio estático en GitHub Pages. Por seguridad, la clave de Gemini **no se guarda en el navegador ni en GitHub**. Este Worker funciona como pasarela privada.

## 1. Crear el Worker

1. Entra a https://dash.cloudflare.com/ y abre **Workers & Pages**.
2. Crea un Worker llamado `dentiapp-gemini`.
3. Sustituye el contenido del Worker por `cloudflare/gemini-worker.js` de este repositorio y despliega.
4. En **Settings → Variables and Secrets → Secrets**, crea el secreto `GEMINI_API_KEY` con tu clave de Google AI Studio.
5. En Google AI Studio habilita la Gemini API para esa clave. Restringe la clave a Generative Language API y no la compartas.

También puedes desplegarlo con Wrangler:
```bash
npx wrangler deploy cloudflare/gemini-worker.js --name dentiapp-gemini
npx wrangler secret put GEMINI_API_KEY
```
Si usas Wrangler, ejecuta el segundo comando en el directorio del proyecto y pega la clave cuando la solicite.

## 2. Conectar DentiApp

1. Abre DentiApp y pulsa **Hablar con Denti**.
2. Pulsa **Configurar Gemini**.
3. Pega la URL pública del Worker (por ejemplo, `https://dentiapp-gemini.<tu-subdominio>.workers.dev`).
4. Guarda. La URL queda guardada únicamente en este navegador.

## 3. Uso y costos

- DentiApp usa `gemini-3.1-flash-lite` para interpretar texto breve, con temperatura 0 y salida JSON corta.
- El reconocimiento de activación «Denti» permanece en el navegador; solo se envía a Gemini la orden después de activarla.
- No se envían fichas clínicas, odontogramas, fotografías ni historiales. El texto dictado puede incluir nombres de pacientes si los pronuncias; evita dictar información que no sea necesaria.
- Si Gemini no está configurado o falla, DentiApp intenta su motor local de órdenes.
- Cada orden enviada a Gemini consume cuota/tokens. Revisa precios y límites vigentes en https://ai.google.dev/gemini-api/docs/pricing.
- La URL del Worker no es un secreto. El secreto real es `GEMINI_API_KEY`, que permanece en Cloudflare. Configura límites de uso en Cloudflare para evitar abuso de la URL pública.

## Limitación importante

GitHub Pages no ejecuta código de servidor. El Worker debe desplegarse en Cloudflare por el propietario de la cuenta; el commit del repositorio no puede crear ese servicio ni registrar una clave de API por sí solo.
