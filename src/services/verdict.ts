export function getVerdict(myTime: number, opponentTime: number) {
  const delta = Math.round((myTime - opponentTime) * 10) / 10;
  return delta < -0.3
    ? { delta, tone: "win", label: "МОЖНА СТАВИТИ НА МІСЦЕ" }
    : delta > 0.3
      ? { delta, tone: "lose", label: "НЕ ВАРТО ПОЗОРИТИСЯ" }
      : { delta, tone: "tie", label: "СИЛИ РІВНІ" };
}
