
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

const app = express();

app.set("trust proxy", 1);

app.use(helmet());
app.use(express.json({ limit: "4kb" }));

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.GEMINI_API_KEY;
const DEVICE_TOKEN = process.env.DEVICE_TOKEN;

const MODEL = "gemini-3.8-flash";

app.get("/", (req, res) => {
  res.json({
    system: "NEXORA AGRO IA",
    status: "online"
  });
});

app.post(
  "/api/analyze",
  rateLimit({
    windowMs: 60000,
    limit: 5
  }),
  async (req, res) => {
    try {
      if (!API_KEY || !DEVICE_TOKEN) {
        return res.status(500).json({
          error: "Servidor não configurado"
        });
      }

      const auth = req.headers.authorization;

      if (auth !== `Bearer ${DEVICE_TOKEN}`) {
        return res.status(401).json({
          error: "Dispositivo não autorizado"
        });
      }

      const { moisture, raw, crop } = req.body;

      if (
        !Number.isInteger(moisture) ||
        moisture < 0 || moisture > 100 ||
        !Number.isInteger(raw) ||
        raw < 0 || raw > 4095
      ) {
        return res.status(400).json({
          error: "Dados inválidos"
        });
      }

      const prompt = `
Você é a inteligência artificial
agrícola da NEXORA AGRO.

Analise estes dados simulados:

Umidade estimada: ${moisture}%
Leitura do sensor: ${raw}
Cultivo: ${String(crop || "Não informado").slice(0, 60)}

Responda em português brasileiro:
1. Diagnóstico.
2. Possíveis riscos.
3. Recomendação prática.
4. O que observar antes de irrigar.

Não invente medições.
Explique as limitações dos dados.
Responda em até 120 palavras.
`;

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": API_KEY
          },
          body: JSON.stringify({
            contents: [{
              parts: [{ text: prompt }]
            }]
          }),
          signal: AbortSignal.timeout(30000)
        }
      );

      const result = await response.json();

     if (!response.ok) {
  console.error(
    "ERRO GEMINI:",
    response.status,
    JSON.stringify(result.error || result)
  );

  return res.status(502).json({
    error: "Falha na comunicação com a IA",
    google_status: response.status
  });
}


      const diagnosis =
        result.candidates?.[0]?.content?.parts
          ?.map(p => p.text || "")
          .join("")
          .trim();

      if (!diagnosis) {
        return res.status(502).json({
          error: "Resposta vazia da IA"
        });
      }

      res.json({
        system: "NEXORA AGRO IA",
        moisture,
        diagnosis
      });

    } catch (error) {
      console.error(error.message);

      res.status(500).json({
        error: "Erro interno"
      });
    }
  }
);

app.listen(PORT, () => {
  console.log(`NEXORA AGRO IA online na porta ${PORT}`);
});
