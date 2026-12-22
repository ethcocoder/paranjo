import { dayNumber, slotsForHour } from "./time";

describe("diary time path", () => {
  it("orders slots upward from :00 at bottom to :50 at top", () => {
    expect(slotsForHour(new Date(2024, 0, 1), 2, new Date(2024, 0, 1, 3)).map(s => s.minute)).toEqual([50, 40, 30, 20, 10, 0]);
  });
  it("locks future slots and highlights only the current slot", () => {
    const slots = slotsForHour(new Date(2024, 0, 1), 10, new Date(2024, 0, 1, 10, 22));
    expect(slots.filter(s => s.locked).map(s => s.minute)).toEqual([50, 40, 30]);
    expect(slots.find(s => s.current)?.minute).toBe(20);
  });
  it("numbers the first day of use as day one", () => {
    expect(dayNumber("2024-01-01", new Date(2024, 0, 2))).toBe(2);
  });
});
