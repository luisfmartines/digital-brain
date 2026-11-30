import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import type { NeuralExpense, NeuralFinanceResult } from "../_shared/neuralFinanceTypes.ts";

const periods = ["hoje", "ontem", "esta_semana", "semana_passada", "este_mes", "mes_passado"] as const;
type Period = typeof periods[number];

export const financeTools = [
  {
    name: "consultar_gastos",
    description: "Consulta despesas que a pessoa já registrou no app. Use o período indicado ou peça-o se faltar.",
    parameters: {
      type: "object",
      properties: { periodo: { type: "string", enum: [...periods] } },
      required: ["periodo"],
    },
  },
  {
    name: "selecionar_gastos_para_excluir",
    description: "Localiza despesas existentes por descrição e exibe uma confirmação no app. Nunca afirma que já excluiu.",
    parameters: {
      type: "object",
      properties: {
        descricoes: { type: "array", items: { type: "string" }, description: "Apenas os nomes solicitados, sem valor ou data no texto." },
        quantidade: { type: "integer", description: "Número total explícito no pedido, quando houver." },
        periodo: { type: "string", enum: [...periods] },
      },
      required: ["descricoes"],
    },
  },
];

export const normalizeExpense = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function quickFinanceRequest(text: string) {
  const request = normalizeExpense(text);
  if (/^(?:por favor )?(?:exclua|excluir|apague|remova|remove|delet[ae])\b/.test(request)) {
    const removal = request.match(/^(?:por favor )?(?:exclua|excluir|apague|remova|remove|delet[ae]) (?:(?:o|a|os|as) )?(?:(um|uma|dois|duas|tres|quatro|cinco|[1-9]\d*) )?(?:gastos?|despesas?|lancamentos?) (?:em|d[aoe]s?|com) (.+)$/);
    if (!removal || /\b(?:hoje|ontem|semana|mes|reais|valor|entre|antes|depois|menor|maior)\b/.test(removal[2])) return null;
    const quantities: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5 };
    const count = removal[1] ? quantities[removal[1]] ?? Number(removal[1]) : undefined;
    return { name: "selecionar_gastos_para_excluir", args: { descricoes: removal[2].split(/ e /), quantidade: count } };
  }

  if (!/^(?:no que (?:eu )?gastei|quanto (?:eu )?gastei|(?:meus )?gastos|(?:me )?(?:mostre|liste) (?:meus |os )?gastos)\b/.test(request)) return null;
  const match = request.match(/ (hoje|ontem|(?:n?esta|n?essa) semana|semana passada|(?:n?este|n?esse) mes|mes passado)$/)?.[1];
  if (!match) return null;
  const period = match === "hoje" || match === "ontem" ? match
    : match === "semana passada" ? "semana_passada"
    : match === "mes passado" ? "mes_passado" : match.endsWith("semana") ? "esta_semana" : "este_mes";
  return { name: "consultar_gastos", args: { periodo: period } };
}

export function expenseRange(period: Period, today: string) {
  const date = new Date(today + "T00:00:00Z");
  const start = new Date(date);
  const end = new Date(date);
  if (period === "ontem") {
    start.setUTCDate(start.getUTCDate() - 1);
    end.setUTCDate(end.getUTCDate() - 1);
  } else if (period === "esta_semana" || period === "semana_passada") {
    start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
    if (period === "semana_passada") {
      start.setUTCDate(start.getUTCDate() - 7);
      end.setTime(start.getTime());
      end.setUTCDate(end.getUTCDate() + 6);
    }
  } else if (period === "este_mes" || period === "mes_passado") {
    start.setUTCDate(1);
    if (period === "mes_passado") {
      start.setUTCMonth(start.getUTCMonth() - 1);
      end.setUTCDate(0);
    }
  }
  return [start.toISOString().slice(0, 10), end.toISOString().slice(0, 10)] as const;
}

const money = (amount: number) => amount.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dayLabel = (date: string) => date.split("-").slice(1).reverse().join("/");

export async function runFinanceTool(
  db: SupabaseClient,
  userId: string,
  today: string,
  call: { name: string; args: Record<string, unknown> },
): Promise<NeuralFinanceResult> {
  const removing = call.name === "selecionar_gastos_para_excluir";
  const { periodo, quantidade, descricoes } = call.args;
  const period = periods.find((value) => value === periodo);
  if (!period && (!removing || periodo !== undefined)) return { reply: "Qual período você quer consultar?" };
  const terms = removing && Array.isArray(descricoes)
    ? [...new Set(descricoes.filter((term): term is string => typeof term === "string")
      .map(normalizeExpense).filter((term) => term.length >= 2))] : [];
  if (removing && (!terms.length || terms.length > 12)) return { reply: "Quais são os nomes das despesas que você quer excluir?" };
  const range = period ? expenseRange(period, today) : null;
  const selected: NeuralExpense[] = [];
  let count = 0;
  let cents = 0;
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const query = db.from("transactions").select("id, description, amount, occurred_on")
      .eq("user_id", userId).eq("type", "expense").is("deleted_at", null)
      .order("occurred_on", { ascending: false }).order("id").range(offset, offset + pageSize - 1);
    if (range) query.gte("occurred_on", range[0]).lte("occurred_on", range[1]);
    const { data, error } = await query;
    if (error) throw error;
    for (const raw of data ?? []) {
      const row = { ...raw, description: raw.description || "Despesa", amount: Number(raw.amount) };
      if (removing && !terms.includes(normalizeExpense(row.description))) continue;
      count++;
      cents += Math.round(row.amount * 100);
      if (selected.length < (removing ? 12 : 8)) selected.push(row);
    }
    if ((data?.length ?? 0) < pageSize) break;
  }

  if (removing) {
    if (!count) return { reply: "Não encontrei despesas com essas descrições. Qual é o nome que aparece em Finanças?" };
    if (count > 12 || (typeof quantidade === "number" && count !== quantidade)) return {
      reply: `Encontrei ${count} ${count === 1 ? "despesa" : "despesas"} com essas descrições. Informe o período para eu localizar as certas.`,
    };
    return { reply: "Confira os lançamentos antes de confirmar a exclusão.", removal: selected };
  }

  const label = range && range[0] === range[1] ? dayLabel(range[0])
    : range ? dayLabel(range[0]) + " a " + dayLabel(range[1]) : "";
  if (!count) return { reply: `Nenhuma despesa registrada no período de ${label}.` };
  const lines = selected.map((row) => `• ${dayLabel(row.occurred_on)} · ${row.description} · ${money(row.amount)}`);
  if (count > selected.length) lines.push(`Mais ${count - selected.length} em Finanças.`);
  return { reply: [`De ${label}, você gastou ${money(cents / 100)} em ${count} ${count === 1 ? "lançamento" : "lançamentos"}.`, ...lines].join("\n") };
}
