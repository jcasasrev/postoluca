/** Ventas diarias de los 13 días previos (centavos), tomadas del mockup; "hoy" se calcula con los tickets reales. */
const BDC = [1243000, 1389000, 1102000, 1654000, 1788000, 1512000, 1747000, 1480000, 1398000, 1832000, 1604000, 1728000, 1747000];
const RLR = [712000, 684000, 795000, 741000, 902000, 814000, 760000, 868000, 735000, 918000, 842000, 795000, 864000];
const scaled = (h: number[]) => h.map((v) => Math.round(v * 0.34));

export const DAILY_HISTORY: Record<string, number[]> = {
  'bdc:principal': BDC, 'bdc:alterno': scaled(BDC), 'rlr:principal': RLR, 'rlr:alterno': scaled(RLR)
};
