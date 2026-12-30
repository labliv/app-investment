// Fonction Netlify : proxy sécurisé vers l'API Google Apps Script.
// La clé (API_KEY) reste côté serveur, jamais exposée au navigateur.
exports.handler = async () => {
  const { API_URL, API_KEY } = process.env;

  if (!API_URL || !API_KEY) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        erreur: true,
        message: "Configuration manquante : définissez API_URL et API_KEY dans les variables d'environnement Netlify.",
      }),
    };
  }

  const url = `${API_URL}?cle=${encodeURIComponent(API_KEY)}`;

  try {
    const response = await fetch(url, { headers: { Accept: "application/json" } });
    const body = await response.text();

    let data;
    try {
      data = JSON.parse(body);
    } catch {
      return {
        statusCode: 502,
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ erreur: true, message: "L'API a renvoyé une réponse illisible (JSON attendu)." }),
      };
    }

    if (response.status === 403 || (data && data.erreur)) {
      return {
        statusCode: 403,
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(data),
      };
    }

    return {
      statusCode: response.status,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
      body: JSON.stringify(data),
    };
  } catch (err) {
    return {
      statusCode: 502,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        erreur: true,
        message: "API injoignable : impossible de contacter l'URL de l'API (vérifiez API_URL et le déploiement Apps Script).",
      }),
    };
  }
};
