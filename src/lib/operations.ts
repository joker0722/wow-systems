export function qualify(
  l: {
    phone: string;
    hasWebsite: boolean;
    notes: string | null;
    difficulties: string;
    niche: string;
    websiteUrl: string | null;
  },
  priority: string[],
) {
  const reviews = Number(l.notes?.match(/\((\d+) avaliações\)/)?.[1] || 0);
  const points: [string, number][] = [];
  if (!l.hasWebsite) points.push(["Sem site registrado", 30]);
  if (/^(55)?[1-9]\d9\d{8}$/.test(l.phone.replace(/\D/g, ""))) points.push(["Celular", 20]);
  if (reviews > 50) points.push(["Mais de 50 avaliações", 15]);
  if (reviews > 0 || l.websiteUrl) points.push(["Presença digital", 15]);
  if (l.hasWebsite && /problema técnico|site fora do ar|erro ssl/i.test(l.difficulties))
    points.push(["Problema técnico registrado", 10]);
  if (priority.some((n) => n.trim().toLowerCase() === l.niche.toLowerCase()))
    points.push(["Nicho prioritário", 10]);
  const score = points.reduce((sum, [, n]) => sum + n, 0);
  return {
    score,
    reasons: points.map(([r, n]) => r + " +" + n),
    heat: score >= 65 ? "Quente" : score >= 40 ? "Morno" : "Frio",
  };
}

export function nextMonth(date: Date) {
  const d = new Date(date);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 2);
  d.setUTCDate(0);
  d.setUTCDate(Math.min(date.getUTCDate(), d.getUTCDate()));
  return d;
}

export function pix(key: string, name: string, city: string, cents: number, reference: string) {
  const field = (id: string, value: string) => id + String(value.length).padStart(2, "0") + value;
  const clean = (v: string) =>
    v
      .normalize("NFD")
      .toUpperCase()
      .replace(/[^A-Z0-9 ]/g, "")
      .trim();
  if (
    !/^[a-zA-Z0-9+@._-]{1,77}$/.test(key) ||
    !clean(name) ||
    !clean(city) ||
    !Number.isSafeInteger(cents) ||
    cents <= 0
  )
    return "";
  const data =
    "000201" +
    field("26", field("00", "br.gov.bcb.pix") + field("01", key)) +
    "520400005303986" +
    field("54", (cents / 100).toFixed(2)) +
    "5802" +
    field("59", clean(name).slice(0, 25)) +
    field("60", clean(city).slice(0, 15)) +
    field("62", field("05", reference.replace(/[^a-zA-Z0-9]/g, "").slice(-25) || "***")) +
    "6304";
  let crc = 65535;
  for (const c of data) {
    crc ^= c.charCodeAt(0) << 8;
    for (let i = 0; i < 8; i++) crc = ((crc << 1) ^ (crc & 32768 ? 4129 : 0)) & 65535;
  }
  return data + crc.toString(16).toUpperCase().padStart(4, "0");
}

export const stages = [
  "Briefing",
  "Design",
  "Desenvolvimento",
  "Revisão",
  "Publicado",
  "Manutenção",
] as const;
export const pipeline = {
  DISPONIVEL: "Livres",
  EM_ATENDIMENTO: "Em atendimento",
  CONTATADO: "Contatados",
  NEGOCIACAO: "Negociação",
  FECHADO: "Fechados",
  PERDIDO: "Perdidos",
};
export const settingsKey = (brand: string) => "operations_" + brand;
