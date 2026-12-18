export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // 1. Live Audit Endpoint
    if (url.pathname === "/api/audit" && request.method === "POST") {
      try {
        const { discipline = "Security & Pentest", prompt = "", output = "" } = await request.json();

        if (!output.trim()) {
          return Response.json({ error: "Missing AI output to verify." }, { status: 400 });
        }

        const systemPrompt = [
          "You are Veritas Lens, a forensic AI verification engine.",
          "Extract up to 6 atomic, verifiable claims from the user's AI output.",
          "Return ONLY valid JSON matching this exact schema:",
          "{",
          '  "title": "Short audit brief title",',
          '  "claims": [',
          "    {",
          '      "id": "C-01",',
          '      "badge": "CONSENSUS | DIVERGENT | CHALLENGED",',
          '      "models": "4 / 4 MODELS | 2 / 4 MODELS | 1 / 4 MODELS",',
          '      "text": "The exact atomic claim",',
          '      "sev": "SEVERITY: LOW | SEVERITY: MEDIUM | SEVERITY: HIGH",',
          '      "cTitle": "Short counter-example or confirmation heading",',
          '      "cBody": "Concise forensic reasoning or counter-example",',
          '      "vector": "Primary source or attack vector reference",',
          '      "m1": "Model 1 verdict summary",',
          '      "m2": "Model 2 verdict summary",',
          '      "m3": "Model 3 verdict summary"',
          "    }",
          "  ]",
          "}"
        ].join("\n");

        const userMessage = [
          `Discipline: ${discipline}`,
          prompt ? `Original Prompt: ${prompt}` : "",
          `AI Output to Verify:\n${output}`
        ].filter(Boolean).join("\n\n");

        const aiResponse = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userMessage }
          ],
          max_tokens: 1800
        });

        const raw = aiResponse?.response || "";
        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : null;

        if (!parsed || !Array.isArray(parsed.claims) || parsed.claims.length === 0) {
          return Response.json({ error: "Model did not return structured claims." }, { status: 502 });
        }

        const auditId = "VL-" + new Date().getFullYear() + "-" + Math.floor(100 + Math.random() * 900);

        return Response.json({
          auditId,
          title: parsed.title || `${discipline} — Live Verification`,
          claims: parsed.claims
        });
      } catch (err) {
        return Response.json({ error: err.message || "Audit failed" }, { status: 500 });
      }
    }

    // 2. Serve index.html and static assets for all other routes
    return env.ASSETS.fetch(request);
  }
};
