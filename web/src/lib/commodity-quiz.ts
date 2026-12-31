export type QuizLocale = "en" | "tr" | "es";

export type CommodityQuizQuestion = {
  id: string;
  category: "trivia" | "markets" | "macro";
  prompt: Record<QuizLocale, string>;
  answers: Record<QuizLocale, readonly string[]>;
  correct: number;
  explanation: Record<QuizLocale, string>;
};

export const commodityQuizQuestions: readonly CommodityQuizQuestion[] = [
  {
    id: "argentina-silver",
    category: "trivia",
    prompt: {
      en: "Which country's name comes from the Latin word for silver?",
      tr: "Hangi ülkenin adı gümüş anlamına gelen Latince kelimeden gelir?",
      es: "¿El nombre de qué país procede de la palabra latina para la plata?",
    },
    answers: {
      en: ["Argentina", "Bolivia", "Chile", "Peru"],
      tr: ["Arjantin", "Bolivya", "Şili", "Peru"],
      es: ["Argentina", "Bolivia", "Chile", "Perú"],
    },
    correct: 0,
    explanation: {
      en: "Argentina is named from argentum, the Latin word for silver, reflecting the region's early association with silver.",
      tr: "Arjantin, gümüş anlamına gelen Latince argentum kelimesinden adını alır; bu isim bölgenin gümüşle erken ilişkisini yansıtır.",
      es: "Argentina toma su nombre de argentum, la palabra latina para la plata, por la temprana asociación de la región con este metal.",
    },
  },
  {
    id: "copper-demand",
    category: "markets",
    prompt: {
      en: "Which commodity is most directly associated with electricity-grid expansion and electrification?",
      tr: "Elektrik şebekesi genişlemesi ve elektrifikasyonla en doğrudan hangi emtia ilişkilidir?",
      es: "¿Qué materia prima se asocia más directamente con la expansión de la red eléctrica y la electrificación?",
    },
    answers: {
      en: ["Gold", "Copper", "Silver", "Crude oil"],
      tr: ["Altın", "Bakır", "Gümüş", "Ham petrol"],
      es: ["Oro", "Cobre", "Plata", "Petróleo crudo"],
    },
    correct: 1,
    explanation: {
      en: "Copper is a highly conductive industrial metal used extensively in grids, motors, wiring, and renewable-energy systems.",
      tr: "Bakır; şebekelerde, motorlarda, kablolamada ve yenilenebilir enerji sistemlerinde yaygın kullanılan iletken bir sanayi metalidir.",
      es: "El cobre es un metal industrial muy conductor que se utiliza ampliamente en redes eléctricas, motores, cableado y sistemas de energía renovable.",
    },
  },
  {
    id: "gold-real-rates",
    category: "macro",
    prompt: {
      en: "What tends to support gold when other conditions are unchanged?",
      tr: "Diğer koşullar aynıyken altını genellikle ne destekler?",
      es: "¿Qué suele favorecer al oro si las demás condiciones no cambian?",
    },
    answers: {
      en: ["Higher real yields", "A stronger dollar", "Falling real yields", "Rising supply"],
      tr: ["Yükselen reel faiz", "Güçlenen dolar", "Düşen reel faiz", "Artan arz"],
      es: ["Rendimientos reales más altos", "Un dólar más fuerte", "Rendimientos reales a la baja", "Una oferta creciente"],
    },
    correct: 2,
    explanation: {
      en: "Falling real yields reduce the opportunity cost of holding a non-yielding asset such as gold.",
      tr: "Düşen reel faiz, altın gibi gelir getirmeyen bir varlığı tutmanın fırsat maliyetini azaltır.",
      es: "La caída de los rendimientos reales reduce el coste de oportunidad de mantener un activo que no genera intereses, como el oro.",
    },
  },
  {
    id: "gold-silver-ratio",
    category: "markets",
    prompt: {
      en: "A gold/silver ratio of 80 means approximately how many ounces of silver equal one ounce of gold by price?",
      tr: "Altın/gümüş oranının 80 olması, fiyat bakımından bir ons altına yaklaşık kaç ons gümüşün eşit olduğunu gösterir?",
      es: "Si la relación oro/plata es de 80, ¿cuántas onzas de plata equivalen aproximadamente al precio de una onza de oro?",
    },
    answers: {
      en: ["0.8", "8", "80", "800"],
      tr: ["0,8", "8", "80", "800"],
      es: ["0,8", "8", "80", "800"],
    },
    correct: 2,
    explanation: {
      en: "The ratio divides the gold price per ounce by the silver price per ounce, producing an ounce-for-ounce price comparison.",
      tr: "Oran, altının ons fiyatını gümüşün ons fiyatına böler ve ons bazında bir fiyat karşılaştırması üretir.",
      es: "La relación divide el precio por onza del oro entre el de la plata y permite comparar sus precios por onza.",
    },
  },
  {
    id: "wti-backwardation",
    category: "markets",
    prompt: {
      en: "In oil futures, a near contract priced above a later contract indicates what curve condition?",
      tr: "Petrol vadeli işlemlerinde yakın kontratın sonraki kontrattan daha yüksek fiyatlanması hangi eğri koşulunu gösterir?",
      es: "En los futuros del petróleo, ¿cómo se llama la situación en la que un contrato cercano cotiza por encima de uno posterior?",
    },
    answers: {
      en: ["Backwardation", "Contango", "Deflation", "Stagflation"],
      tr: ["Backwardation", "Contango", "Deflasyon", "Stagflasyon"],
      es: ["Backwardation", "Contango", "Deflación", "Estanflación"],
    },
    correct: 0,
    explanation: {
      en: "Backwardation means the near contract trades above later maturities; contango is the opposite structure.",
      tr: "Backwardation, yakın kontratın sonraki vadelerden yüksek fiyatlandığını; contango ise ters yapıyı gösterir.",
      es: "Backwardation significa que el contrato cercano cotiza por encima de los vencimientos posteriores; el contango es la estructura opuesta.",
    },
  },
  {
    id: "troy-ounce",
    category: "trivia",
    prompt: {
      en: "How many grams are in one troy ounce?",
      tr: "Bir troy ons kaç gramdır?",
      es: "¿Cuántos gramos tiene una onza troy?",
    },
    answers: {
      en: ["28.35 g", "31.10 g", "32.15 g", "35.27 g"],
      tr: ["28,35 g", "31,10 g", "32,15 g", "35,27 g"],
      es: ["28,35 g", "31,10 g", "32,15 g", "35,27 g"],
    },
    correct: 1,
    explanation: {
      en: "One troy ounce equals 31.1034768 grams. A standard avoirdupois ounce is only 28.35 grams.",
      tr: "Bir troy ons 31,1034768 gramdır. Standart avoirdupois ons ise 28,35 gramdır.",
      es: "Una onza troy equivale a 31,1034768 gramos. Una onza estándar avoirdupois equivale a solo 28,35 gramos.",
    },
  },
  {
    id: "silver-demand",
    category: "markets",
    prompt: {
      en: "Which sector is a major source of silver's industrial demand?",
      tr: "Gümüşün endüstriyel talebinin önemli bir kaynağı hangi sektördür?",
      es: "¿Qué sector es una fuente importante de demanda industrial de plata?",
    },
    answers: {
      en: ["Photovoltaics", "Passenger aviation", "Agriculture", "Residential property"],
      tr: ["Fotovoltaik", "Yolcu havacılığı", "Tarım", "Konut"],
      es: ["Energía fotovoltaica", "Aviación de pasajeros", "Agricultura", "Vivienda"],
    },
    correct: 0,
    explanation: {
      en: "Silver's electrical conductivity makes it important in solar cells, electronics, and other industrial applications.",
      tr: "Gümüşün elektriksel iletkenliği, onu güneş hücreleri, elektronik ve diğer sanayi uygulamalarında önemli kılar.",
      es: "La conductividad eléctrica de la plata la hace importante para las células solares, la electrónica y otras aplicaciones industriales.",
    },
  },
  {
    id: "cftc-cot",
    category: "macro",
    prompt: {
      en: "What does CFTC managed-money net positioning subtract?",
      tr: "CFTC yönetilen para net pozisyonlaması neyi ne çıkartır?",
      es: "¿Cómo se calcula la posición neta del dinero gestionado en los datos de la CFTC?",
    },
    answers: {
      en: ["Long positions minus short positions", "Imports minus exports", "Demand minus supply", "Spot minus futures"],
      tr: ["Uzun pozisyon eksi kısa pozisyon", "İthalat eksi ihracat", "Talep eksi arz", "Spot eksi vadeli"],
      es: ["Posiciones largas menos posiciones cortas", "Importaciones menos exportaciones", "Demanda menos oferta", "Precio al contado menos futuros"],
    },
    correct: 0,
    explanation: {
      en: "Managed-money net positioning is the long position count minus the short position count in the selected futures contract.",
      tr: "Yönetilen para net pozisyonu, seçilen vadeli işlem kontratındaki uzun pozisyon sayısından kısa pozisyon sayısının çıkarılmasıdır.",
      es: "La posición neta del dinero gestionado es el número de posiciones largas menos el de posiciones cortas en el contrato de futuros seleccionado.",
    },
  },
  {
    id: "oil-barrel",
    category: "trivia",
    prompt: {
      en: "How many U.S. gallons are in one crude-oil barrel?",
      tr: "Bir ham petrol varili kaç ABD galonudur?",
      es: "¿Cuántos galones estadounidenses contiene un barril de petróleo crudo?",
    },
    answers: {
      en: ["35", "40", "42", "50"],
      tr: ["35", "40", "42", "50"],
      es: ["35", "40", "42", "50"],
    },
    correct: 2,
    explanation: {
      en: "A standard petroleum barrel contains 42 U.S. gallons, equivalent to about 159 liters.",
      tr: "Standart bir petrol varili 42 ABD galonudur; yaklaşık 159 litreye eşittir.",
      es: "Un barril de petróleo estándar contiene 42 galones estadounidenses, equivalentes a unos 159 litros.",
    },
  },
  {
    id: "pmi-threshold",
    category: "macro",
    prompt: {
      en: "A manufacturing PMI above 50 generally indicates what?",
      tr: "İmalat PMI'ının 50'nin üzerinde olması genellikle neyi gösterir?",
      es: "¿Qué indica generalmente un PMI manufacturero superior a 50?",
    },
    answers: {
      en: ["Expansion", "Contraction", "Recession by definition", "Rising inventories only"],
      tr: ["Genişleme", "Daralma", "Tanım gereği resesyon", "Yalnızca artan stok"],
      es: ["Expansión", "Contracción", "Recesión por definición", "Solo un aumento de inventarios"],
    },
    correct: 0,
    explanation: {
      en: "PMI is a diffusion index: readings above 50 generally signal expansion and readings below 50 signal contraction.",
      tr: "PMI bir yayılım endeksidir: 50 üzeri değerler genellikle genişlemeyi, 50 altı değerler daralmayı gösterir.",
      es: "El PMI es un índice de difusión: los valores superiores a 50 suelen indicar expansión y los inferiores a 50, contracción.",
    },
  },
];

export function commodityQuizDate(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function dailyCommodityQuiz(dateKey: string) {
  const day = Date.parse(`${dateKey}T00:00:00Z`) / 86400000;
  const start = Math.abs(Math.trunc(day) * 7 + 3) % commodityQuizQuestions.length;
  return [0, 4, 8].map((offset) =>
    commodityQuizQuestions[(start + offset) % commodityQuizQuestions.length]);
}

export function scoreCommodityQuiz(dateKey: string, answers: readonly number[]) {
  const questions = dailyCommodityQuiz(dateKey);
  if (answers.length !== questions.length || answers.some((answer) =>
      !Number.isInteger(answer) || answer < 0 || answer > 3)) return null;
  return questions.reduce((total, question, index) =>
    total + Number(answers[index] === question.correct), 0);
}

export function calculateQuizStreak(completed: readonly string[], today: string) {
  const dates = new Set(completed);
  let streak = 0;
  const cursor = new Date(`${today}T00:00:00Z`);
  while (dates.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}
