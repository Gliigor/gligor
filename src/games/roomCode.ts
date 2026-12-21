// Avoid letters that are easy to mistake for digits when reading a code aloud.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ";

export const randomCode = () =>
  Array.from({ length: 4 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join("");

export const isRoomCode = (value: string) =>
  value.length === 4 && [...value].every((letter) => ALPHABET.includes(letter));

/** Keep partial input editable and extract the code from a pasted invite without opening it. */
export function roomInput(value: string): string {
  // The hash router puts ?room= after #/play, outside the URL's regular search params.
  const query = value.lastIndexOf("?");
  if (query >= 0) {
    value = new URLSearchParams(value.slice(query + 1).split("#")[0]).get("room") ?? "";
  }
  return value.replace(/[\s-]/g, "").toUpperCase();
}
