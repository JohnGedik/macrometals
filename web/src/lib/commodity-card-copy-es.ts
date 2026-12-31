import type { ScoreStatus } from "@/lib/commodity-score";

type IndicatorCopy = {
  name: string;
  explanation: string | Record<ScoreStatus | "unavailable", string>;
};

export const spanishCommodityIndicators: Record<string, Record<string, IndicatorCopy>> = {
  usd: {
    dxy: {
      name: "Índice amplio del dólar estadounidense (DTWEXBGS)",
      explanation: "El aumento del índice amplio ponderado por comercio indica fortaleza del USD. Es una medida de tendencia, no un pronóstico.",
    },
    "real-rates": {
      name: "Rendimiento real de EE. UU. a 10 años",
      explanation: "El aumento de los rendimientos reales de EE. UU. puede respaldar al dólar, pero sin rendimientos extranjeros esto no es un diferencial de tipos.",
    },
    "yield-gap": {
      name: "Diferencial de bonos a 10 años entre EE. UU. y Alemania",
      explanation: "La ampliación del diferencial mensual entre EE. UU. y Alemania se considera favorable. Se puntúa su variación interanual en puntos porcentuales, no su nivel ni las expectativas de política.",
    },
    "cot-positioning": {
      name: "Posicionamiento en futuros del índice del dólar",
      explanation: "Las posiciones netas largas de fondos apalancados en futuros del índice USD de ICE se consideran favorables; las cortas, negativas. El nivel se limita a ±20 mil contratos. Esta regla de seguimiento de tendencia no mide saturación, no es un pronóstico ni posicionamiento en DTWEXBGS.",
    },
  },
  gold: {
    "real-rates": {
      name: "Tipos de interés reales a 10 años",
      explanation: {
        bullish: "La caída de los tipos reales reduce el coste de oportunidad de mantener oro.",
        neutral: "Los tipos reales apenas han variado respecto al año anterior.",
        bearish: "El aumento de los tipos reales eleva el coste de oportunidad de mantener oro.",
        unavailable: "No está disponible el historial de tipos reales.",
      },
    },
    "gold-seasonality": {
      name: "Estacionalidad del oro",
      explanation: {
        bullish: "La rentabilidad media histórica del mes actual favorece al oro en el factor de estacionalidad.",
        neutral: "La rentabilidad media histórica del mes actual es casi neutral.",
        bearish: "La rentabilidad media histórica del mes actual perjudica al factor de estacionalidad.",
        unavailable: "No está disponible la rentabilidad estacional del mes actual.",
      },
    },
    dxy: {
      name: "Índice nominal amplio del dólar estadounidense (DTWEXBGS)",
      explanation: {
        bullish: "Un dólar más débil tiende a favorecer el precio del oro.",
        neutral: "El dólar apenas ha variado respecto al año anterior.",
        bearish: "Un dólar más fuerte puede presionar el precio del oro.",
        unavailable: "No está disponible el historial del índice del dólar.",
      },
    },
    "central-bank-purchases": {
      name: "Variaciones mensuales declaradas de las reservas de oro de los bancos centrales",
      explanation: {
        bullish: "Unas variaciones netas mensuales declaradas mayores indican más incorporaciones a las reservas oficiales de oro.",
        neutral: "Las variaciones mensuales declaradas de las reservas oficiales apenas han cambiado respecto al año anterior.",
        bearish: "Unas variaciones netas mensuales declaradas menores indican menos incorporaciones a las reservas oficiales de oro.",
        unavailable: "No está disponible el historial de variaciones declaradas de las reservas oficiales de oro. Esta serie excluye la estimación más amplia del WGC de demanda no declarada.",
      },
    },
    "etf-holdings": {
      name: "Tenencias de ETF de oro",
      explanation: {
        bullish: "El aumento de las tenencias de ETF indica una mayor demanda de inversión en oro.",
        neutral: "Las tenencias de ETF de oro apenas han variado respecto al año anterior.",
        bearish: "La caída de las tenencias de ETF indica una menor demanda de inversión en oro.",
        unavailable: "No está disponible el historial de tenencias de ETF de oro.",
      },
    },
    breakeven: {
      name: "Inflación implícita de EE. UU. a 5 años",
      explanation: {
        bullish: "El aumento de las expectativas de inflación puede reforzar el atractivo del oro como reserva de valor.",
        neutral: "Las expectativas de inflación apenas han variado respecto al año anterior.",
        bearish: "La caída de las expectativas de inflación puede reducir la demanda de protección contra la inflación.",
        unavailable: "No está disponible el historial de expectativas de inflación.",
      },
    },
    m2: {
      name: "Oferta monetaria M2 de EE. UU.",
      explanation: {
        bullish: "La expansión de la oferta monetaria puede favorecer la demanda de coberturas monetarias.",
        neutral: "El crecimiento interanual de M2 es moderado.",
        bearish: "La contracción de la oferta monetaria puede reducir la demanda de coberturas monetarias.",
        unavailable: "No está disponible el historial de M2.",
      },
    },
    "geopolitical-risk": {
      name: "Índice de riesgo geopolítico",
      explanation: {
        bullish: "Un mayor riesgo geopolítico puede reforzar la demanda de oro como refugio.",
        neutral: "El riesgo geopolítico apenas ha variado respecto al año anterior.",
        bearish: "Un menor riesgo geopolítico puede reducir la demanda de oro como refugio.",
        unavailable: "No está disponible el historial de riesgo geopolítico.",
      },
    },
    "cot-positioning": {
      name: "Posicionamiento COT de futuros de oro",
      explanation: {
        bullish: "La posición neta positiva de los fondos favorece al oro; el nivel con signo se limita a 50 mil contratos.",
        neutral: "La posición neta de los fondos es casi neutral; el nivel con signo se limita a ±50 mil contratos.",
        bearish: "La posición neta negativa de los fondos presiona al oro; el nivel con signo se limita a −50 mil contratos.",
        unavailable: "No está disponible el historial de posicionamiento COT.",
      },
    },
  },
  silver: {
    "silver-seasonality": { name: "Estacionalidad de la plata", explanation: "Rentabilidad media histórica del mes actual. Es contexto estacional, no una previsión." },
    "real-rates": { name: "Tipos de interés reales", explanation: "La caída de los tipos reales reduce el coste de oportunidad de mantener plata; su aumento supone un obstáculo." },
    dxy: { name: "Índice nominal amplio del dólar estadounidense (DTWEXBGS)", explanation: "Un dólar más débil suele favorecer a la plata denominada en dólares; uno más fuerte supone un obstáculo." },
    "industrial-demand": { name: "Demanda industrial de plata", explanation: "El crecimiento del consumo industrial favorece la demanda de plata. Este total incluye la demanda solar, que se muestra por separado como contexto pero ya no recibe una ponderación propia en el modelo del sistema." },
    "solar-demand": { name: "Demanda de plata para energía solar", explanation: "La demanda fotovoltaica forma parte de la demanda industrial y, por tanto, es informativa en la puntuación del sistema. Los modelos personalizados pueden asignarle una ponderación." },
    "etf-holdings": { name: "Estimación semanal de tenencias de ETP de plata (ajustada por SLV)", explanation: "La última cifra oficial de tenencias mundiales de ETP de fin de año del Silver Survey se ajusta por la variación porcentual de SLV desde la fecha de referencia. Es una estimación, no datos de tenencias físicas." },
    "mine-supply": { name: "Oferta minera de plata", explanation: "Una menor producción minera puede restringir la oferta, si todo lo demás permanece constante. El reciclaje y los inventarios existentes también afectan a la disponibilidad." },
    breakeven: { name: "Inflación implícita a 10 años", explanation: "El aumento de las expectativas de inflación puede favorecer la demanda de metales preciosos, aunque el endurecimiento monetario puede compensar ese apoyo." },
    "cot-positioning": { name: "Posición neta de los fondos", explanation: "Una posición neta positiva es favorable y una negativa es desfavorable. El modelo utiliza el nivel con signo, limitado a ±50 mil contratos, en lugar de la variación porcentual alrededor de cero." },
  },
  copper: {
    "industrial-demand": { name: "Demanda de cobre refinado", explanation: "El aumento del consumo de cobre refinado favorece la demanda. La construcción, la industria manufacturera y la electrificación contribuyen a este total, por lo que el anterior factor de transición energética se ha integrado aquí para evitar duplicidades." },
    "china-pmi": { name: "PMI manufacturero de China", explanation: "La actividad manufacturera china es importante para el consumo de cobre. Un PMI superior a 50 indica expansión y uno inferior, contracción. Esta puntuación mide la variación anual, no el nivel." },
    "exchange-inventories": { name: "Inventarios de cobre en almacenes de la SHFE", explanation: "La caída de las existencias de cobre en almacenes de la SHFE puede indicar una menor disponibilidad en China. La serie combina cobre entregable y con certificado de depósito y no representa los inventarios bursátiles mundiales." },
    "mine-supply": { name: "Oferta minera de cobre", explanation: "Un crecimiento más rápido de la oferta minera puede aliviar la escasez; las interrupciones pueden restringirla. La capacidad de fundición y el reciclaje también influyen en la disponibilidad de cobre refinado." },
    dxy: { name: "Índice nominal amplio del dólar estadounidense (DTWEXBGS)", explanation: "Un dólar más débil suele favorecer al cobre denominado en dólares y reducir los costes de los compradores que utilizan otras monedas; uno más fuerte supone un obstáculo." },
    "real-rates": { name: "Tipos reales a 10 años", explanation: "Unos tipos reales más bajos pueden facilitar la financiación y favorecer la inversión; unos tipos más altos pueden limitar los proyectos intensivos en cobre." },
    "cot-positioning": { name: "Posición neta de los fondos", explanation: "Una posición neta positiva de los fondos es favorable y una negativa es desfavorable. La puntuación utiliza el nivel con signo, limitado a ±50 mil contratos." },
  },
  oil: {
    "global-demand": { name: "Demanda mundial de petróleo", explanation: "El crecimiento del consumo mundial de combustibles líquidos favorece la demanda de petróleo. La demanda y la oferta deben evaluarse conjuntamente; este factor puntúa únicamente el crecimiento de la demanda." },
    "global-supply": { name: "Oferta mundial de petróleo", explanation: "Un crecimiento más rápido de la oferta de líquidos puede aliviar la escasez, si todo lo demás permanece constante. Tanto la política de la OPEP+ como la producción ajena a la OPEP afectan a la disponibilidad." },
    "commercial-inventories": { name: "Inventarios comerciales de petróleo de la OCDE", explanation: "La caída de las existencias comerciales de crudo y otros líquidos de la OCDE puede indicar un mercado más ajustado. Estos niveles mensuales de fin de período son distintos de las variaciones semanales del crudo estadounidense." },
    "spare-capacity": { name: "Capacidad excedente de producción de la OPEP", explanation: "Una menor capacidad excedente de producción de crudo de la OPEP reduce el margen frente a interrupciones. Este factor usa estimaciones históricas de medias anuales de la EIA, no datos mensuales ni previsiones futuras." },
    "refinery-runs": { name: "Entrada de crudo a refinerías de economías informantes (parcial)", explanation: "Entrada de crudo según JODI para las economías que informaron tanto en el último mes como un año antes; no es el volumen mundial procesado. Los puntos anteriores usan el mismo grupo solo cuando informaron todos sus miembros. La cobertura y los miembros cambian con el tiempo. El mantenimiento y los márgenes afectan al volumen procesado; este indicador se solapa con la demanda." },
    dxy: { name: "Índice nominal amplio del dólar estadounidense (DTWEXBGS)", explanation: "Un dólar más débil suele reducir el coste del petróleo en moneda local para los compradores que no usan dólares; uno más fuerte puede presionar la demanda." },
    "geopolitical-risk": { name: "Índice de riesgo geopolítico", explanation: "El riesgo geopolítico relacionado con la oferta puede aumentar la prima de riesgo del petróleo. El riesgo general también puede debilitar la demanda; este modelo simplificado considera favorable el aumento del riesgo." },
    "cot-positioning": { name: "Posición neta de los fondos en WTI", explanation: "Una posición neta positiva de los fondos es favorable y una negativa es desfavorable. La puntuación utiliza el nivel con signo, limitado a ±50 mil contratos; el posicionamiento no mide la oferta ni la demanda físicas." },
  },
};

export const spanishContextCards: Record<string, Record<string, IndicatorCopy>> = {
  gold: {
    "china-gold-premium": { name: "Prima del oro en China", explanation: "Diferencia entre el cierre Au99.99 de la SGE y el cierre de GC=F de Yahoo del mismo día, convertida a dólares por onza troy con el tipo USDCNY de ese día. Es un indicador basado en Yahoo, no una prima oficial de la LBMA." },
    "gold-etf-weekly-estimate": { name: "Estimación semanal de tenencias de ETF de oro (ajustada por GLD)", explanation: "La última cifra oficial de tenencias mundiales de ETF del WGC se ajusta por la variación porcentual de GLD desde la fecha de referencia oficial. No son datos de tenencias físicas y no sustituye a la serie mensual oficial ni a la puntuación macroeconómica." },
    "gold-sp": { name: "Relación oro / S&P 500", explanation: {
      bullish: "El oro supera a las acciones respecto a su relación media de cinco años.",
      neutral: "La relación entre el oro y las acciones está cerca de su media de cinco años.",
      bearish: "El oro rinde menos que las acciones respecto a su relación media de cinco años.",
      unavailable: "No está disponible el historial del oro o del S&P 500 para esta relación.",
    } },
    "gold-oil": { name: "Relación oro / petróleo", explanation: {
      bullish: "El oro compra más petróleo que su media de cinco años, lo que indica fortaleza relativa.",
      neutral: "La relación de poder adquisitivo entre el oro y el petróleo está cerca de su media de cinco años.",
      bearish: "El oro compra menos petróleo que su media de cinco años, lo que indica debilidad relativa.",
      unavailable: "No está disponible el historial del oro o del petróleo para esta relación.",
    } },
    "gold-silver": { name: "Relación oro / plata", explanation: {
      bullish: "La relación es elevada y muestra fortaleza del oro frente a la plata.",
      neutral: "La relación entre el oro y la plata está cerca de su media histórica.",
      bearish: "La relación es baja y muestra fortaleza de la plata frente al oro.",
      unavailable: "No está disponible el historial del oro o de la plata para esta relación.",
    } },
  },
  silver: {
    "china-silver-premium": { name: "Prima de la plata en China", explanation: "Diferencia entre el cierre Ag(T+D) de la SGE y el cierre de SI=F de Yahoo del mismo día, convertida a dólares por onza troy con el tipo USDCNY de ese día. Es un indicador basado en Yahoo, no una prima oficial de la LBMA." },
    "silver-etp-weekly-estimate": { name: "Estimación semanal de tenencias de ETP de plata (ajustada por SLV)", explanation: "La última cifra oficial de tenencias mundiales de ETP de fin de año del Silver Survey se ajusta por la variación porcentual de SLV desde la fecha de referencia. No son datos de tenencias físicas y no sustituye a la serie anual oficial ni a la puntuación macroeconómica." },
    "silver-industrial-proxy": { name: "Indicador de demanda industrial de plata (PMI de China)", explanation: "El PMI manufacturero de China es un indicador mensual aproximado de la demanda industrial de plata; no es el consumo físico mundial de plata, la demanda en onzas ni una estimación del valor de la encuesta anual." },
    "gold-silver": { name: "Relación oro / plata", explanation: {
      bullish: "La relación elevada puede indicar que la plata es barata frente al oro.",
      neutral: "La relación entre el oro y la plata está cerca de su media histórica.",
      bearish: "La relación baja muestra que la plata ha superado al oro y puede ser relativamente cara.",
      unavailable: "No está disponible el historial del oro o de la plata para esta relación.",
    } },
    "stress-index": { name: "Índice de tensión monetaria", explanation: "Puntuación ponderada del impulso del oro a tres meses y de la dirección de los tipos reales y del dólar." },
  },
  copper: {
    "copper-price": { name: "Futuros de cobre (USD/libra)", explanation: {
      bullish: "Los futuros del cobre han subido en los últimos 90 días, lo que indica un impulso positivo.",
      neutral: "Los futuros del cobre apenas han variado en los últimos 90 días.",
      bearish: "Los futuros del cobre han caído en los últimos 90 días, lo que indica un impulso negativo.",
      unavailable: "No está disponible el historial de futuros del cobre.",
    } },
    "live-real-rates": { name: "Tipos de interés reales", explanation: {
      bullish: "La caída de los rendimientos reales puede facilitar la financiación de la demanda industrial.",
      neutral: "Los rendimientos reales apenas han variado, lo que indica un entorno de financiación neutral.",
      bearish: "El aumento de los rendimientos reales puede endurecer la financiación de la demanda industrial.",
      unavailable: "No está disponible el último rendimiento del Tesoro a 10 años indexado a la inflación.",
    } },
    "live-dxy": { name: "Índice del dólar (DXY)", explanation: {
      bullish: "Un dólar más débil puede favorecer la demanda de cobre denominado en dólares.",
      neutral: "La tendencia del dólar es moderada y ejerce poca presión direccional sobre el cobre.",
      bearish: "Un dólar más fuerte puede reducir la demanda de cobre denominado en dólares.",
      unavailable: "No está disponible la última cotización del índice del dólar.",
    } },
    "copper-gold": { name: "Relación de precios cobre / oro", explanation: {
      bullish: "El cobre está fuerte frente al oro en comparación con la media de cinco años.",
      neutral: "La relación de precios cobre / oro está cerca de su media de cinco años.",
      bearish: "El cobre está débil frente al oro en comparación con la media de cinco años.",
      unavailable: "No está disponible el historial de futuros del cobre o del oro para esta relación.",
    } },
  },
  oil: {
    "oil-prices": { name: "WTI / Brent (USD/barril)", explanation: {
      bullish: "El WTI ha subido en los últimos 90 días.",
      neutral: "El WTI apenas ha variado en los últimos 90 días.",
      bearish: "El WTI ha bajado en los últimos 90 días.",
      unavailable: "No está disponible el historial del WTI.",
    } },
    "oil-inventory": { name: "Variación de los inventarios de crudo de EE. UU.", explanation: {
      bullish: "La variación de inventarios está por debajo de su media estacional.",
      neutral: "La variación de inventarios está cerca de su media estacional.",
      bearish: "La variación de inventarios está por encima de su media estacional.",
      unavailable: "No están disponibles los datos de la EIA o la comparación de cinco años.",
    } },
    "oil-dxy": { name: "Índice del dólar (DXY)", explanation: {
      bullish: "Un dólar más débil puede favorecer la demanda de petróleo.",
      neutral: "La variación del dólar en 90 días es moderada.",
      bearish: "Un dólar más fuerte puede reducir la demanda de petróleo.",
      unavailable: "No están disponibles los datos del dólar.",
    } },
    "oil-curve": { name: "Diferencial de futuros WTI", explanation: {
      bullish: "El contrato WTI más próximo cotiza por encima del siguiente, lo que indica backwardation y puede señalar una oferta más ajustada.",
      neutral: "El diferencial de futuros es limitado, lo que sugiere una curva neutral.",
      bearish: "El contrato WTI más próximo cotiza por debajo del siguiente, lo que indica contango.",
      unavailable: "No hay dos vencimientos WTI identificados con precios de la misma sesión.",
    } },
    "oil-gold-ratio": { name: "Relación oro / petróleo", explanation: {
      bullish: "El petróleo está fuerte frente al oro en comparación con la media de cinco años.",
      neutral: "La relación está cerca de su media de cinco años.",
      bearish: "El petróleo está débil frente al oro en comparación con la media de cinco años.",
      unavailable: "No están disponibles los datos coincidentes del oro y del petróleo.",
    } },
  },
};
