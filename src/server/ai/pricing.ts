import { formatMoney } from "@/lib/utils";
export { AI_MODELS } from "@/lib/options";
export const formatMoneyUsd = (n: number) => formatMoney(n, "USD");
