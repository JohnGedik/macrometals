export const usdMacroSeed = {
  years: [],
  chartStartYear: 0,
  metrics: [
    {
      id: "dxy",
      name: {
        en: "Broad U.S. Dollar Index (DTWEXBGS)",
        tr: "Geniş ABD Dolar Endeksi (DTWEXBGS)",
        es: "Índice amplio del dólar estadounidense (DTWEXBGS)",
      },
      explanation: {
        en: "A rising broad trade-weighted dollar index indicates USD strength. This is a trend measure, not a forecast.",
        tr: "Geniş ticaret ağırlıklı ABD dolar endeksinin yükselmesi doların güçlendiğini gösterir. Bu bir trend ölçüsüdür, tahmin değildir.",
        es: "El aumento del índice amplio ponderado por comercio indica fortaleza del USD. Es una medida de tendencia, no un pronóstico.",
      },
      unit: "index-points",
      tier: 1,
      digits: 2,
      changeKind: "percentage",
      favorableDirection: 1,
      changeScale: 5,
      weight: 60,
      observations: [],
    },
    {
      id: "real-rates",
      name: {
        en: "U.S. 10-Year Real Yield",
        tr: "ABD 10 Yıllık Reel Faizi",
        es: "Rendimiento real de EE. UU. a 10 años",
      },
      explanation: {
        en: "Rising U.S. real yields can support the dollar, but without foreign yields this is not a rate differential.",
        tr: "Yükselen ABD reel faizleri doları destekleyebilir; ancak yabancı faizler olmadan bu bir faiz farkı değildir.",
        es: "El aumento de los rendimientos reales de EE. UU. puede respaldar al dólar, pero sin rendimientos extranjeros esto no es un diferencial de tipos.",
      },
      unit: "percent",
      tier: 1,
      digits: 2,
      changeKind: "points",
      favorableDirection: 1,
      changeScale: 0.75,
      weight: 40,
      observations: [],
    },
  ],
} as const;
