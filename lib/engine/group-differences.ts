type Group = { id: string; keys: string[]; quote: string };

export type GroupDifference = {
  quote: string;
  key: string;
  inFirst: boolean;
};

const shared = (a: Group, b: Group) =>
  a.keys.filter((key) => b.keys.includes(key)).length;

export function groupDifferences(a: Group[], b: Group[]): GroupDifference[] {
  return a.flatMap((group) => {
    const pair = b.reduce<Group | null>(
      (best, candidate) =>
        shared(group, candidate) > (best ? shared(group, best) : 0)
          ? candidate
          : best,
      null,
    );
    if (!pair) return [];
    const quote =
      pair.quote.length < group.quote.length ? pair.quote : group.quote;
    return [
      ...group.keys
        .filter((key) => !pair.keys.includes(key))
        .map((key) => ({ quote, key, inFirst: true })),
      ...pair.keys
        .filter((key) => !group.keys.includes(key))
        .map((key) => ({ quote, key, inFirst: false })),
    ];
  });
}
