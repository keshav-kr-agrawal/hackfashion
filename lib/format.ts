/** "2027-02-14" to "14 February 2027". */
export function longDate(d: string | Date): string {
  const date = typeof d === "string" ? new Date(`${d}T00:00:00Z`) : d;
  return date.toLocaleDateString("en-IN", {
    day: "numeric", month: "long", year: "numeric", timeZone: typeof d === "string" ? "UTC" : "Asia/Kolkata",
  });
}
export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
