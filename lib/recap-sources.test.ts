import { describe, expect, it } from "vitest";
import { findSourceForFile } from "./recap-sources";

const source = (title: string) => ({ title });

describe("findSourceForFile", () => {
  it("matches a cut file name with its punctuation removed", () => {
    const chica = source("¡Chica paga los estudios de un chico pobre! 35 años después, ¡él regresa como multimillonario!");
    const other = source("Pengemis bodoh cari keluarga di vila, 3 CEO cantik lucuti celananya di depan umum!");
    expect(findSourceForFile([other, chica], "Chica paga los estudios de un chico pobre 35 años después él reg.mp4")).toBe(chica);
    expect(findSourceForFile([other, chica], "Pengemis bodoh cari keluarga di vila 3 CEO cantik lucuti celanan (1).mp4")).toBe(other);
  });

  it("matches decomposed accents", () => {
    const item = source("35 años después regresa");
    expect(findSourceForFile([item], "35 años después.mp4".normalize("NFD"))).toBe(item);
  });

  it("rejects a title that only shares words", () => {
    expect(findSourceForFile([source("The lost princess returns home")], "Princess returns home.mp4")).toBeNull();
  });

  it("does not guess between parts", () => {
    const [one, ten] = [source("Lost Princess Part 1"), source("Lost Princess Part 10")];
    expect(findSourceForFile([one, ten], "Lost Princess.mp4")).toBeNull();
    expect(findSourceForFile([one, ten], "Lost Princess Part 1.mp4")).toBe(one);
    expect(findSourceForFile([ten], "Lost Princess Part 1.mp4")).toBeNull();
  });

  it("ignores short names and untitled sources", () => {
    expect(findSourceForFile([source("Video of a tiger")], "video.mp4")).toBeNull();
    expect(findSourceForFile([source("")], "Lost Princess Part 1.mp4")).toBeNull();
  });
});
