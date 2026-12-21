import { describe, expect, it } from "vitest";
import { cleanName, handle, memoryStore, memoryStore as memStore, openDays } from "./handler";
import { HZ, encodeInputs, newCar, rulesFor, step } from "../sim/car";
import { makeTrack } from "../sim/track";
import { botKeys } from "../sim/bot";

const NOW = new Date("2026-12-16T12:00:00Z");
const DAY = "2026-12-16";

const botRun = (skill: number) => {
  const t = makeTrack(DAY);
  const c = newCar(t);
  const keys: number[] = [];
  while (c.finished === null && c.tick < HZ * 200) {
    const k = botKeys(t, c, skill);
    keys.push(k);
    step(t, c, k);
  }
  return { ticks: c.finished!, packed: encodeInputs(keys) };
};

const post = (store: ReturnType<typeof memoryStore>, body: object, v: number = rulesFor(DAY)) =>
  handle("POST", new URL("http://x/api/rally"), JSON.stringify({ v, ...body }), store, NOW);
const get = (store: ReturnType<typeof memoryStore>, q: string) => handle("GET", new URL("http://x/api/rally?" + q), null, store, NOW);

describe("leaderboard server", () => {
  it("replays a run, stores the replayed time and ranks it", async () => {
    const store = memoryStore();
    const fast = botRun(1);
    const slow = botRun(0.8);
    expect(slow.ticks).toBeGreaterThan(fast.ticks);
    const a = await post(store, { day: DAY, name: "Gligor", color: "#ff0000", player: "aaaaaaaaaaaa", inputs: slow.packed });
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ ok: true, ticks: slow.ticks, rank: 1, improved: true });
    const b = await post(store, { day: DAY, name: "Kek", color: "#00ff00", player: "bbbbbbbbbbbb", inputs: fast.packed });
    expect(b.body).toMatchObject({ rank: 1 });
    // A slower run doesn't replace your best.
    const c = await post(store, { day: DAY, name: "Kek", color: "#00ff00", player: "bbbbbbbbbbbb", inputs: slow.packed });
    expect(c.body).toMatchObject({ improved: false, best: fast.ticks, rank: 1 });
    const board = await get(store, `day=${DAY}&player=aaaaaaaaaaaa`);
    const body = board.body as { total: number; entries: { name: string; ticks: number }[]; me: { rank: number } };
    expect(body.total).toBe(2);
    expect(body.entries.map((e) => e.name)).toEqual(["Kek", "Gligor"]);
    expect(body.me.rank).toBe(2);
    const ghost = await get(store, `day=${DAY}&ghost=1`);
    expect((ghost.body as { ticks: number }).ticks).toBe(fast.ticks);
  });

  it("rejects runs that don't finish, other days and junk", async () => {
    const store = memoryStore();
    const base = { day: DAY, name: "X", color: "#ffffff", player: "cccccccccccc" };
    expect((await post(store, { ...base, inputs: "1:600" })).status).toBe(422);
    expect((await post(store, { ...base, day: "2026-12-10", inputs: botRun(1).packed })).status).toBe(400);
    expect((await post(store, { ...base, inputs: "nope" })).status).toBe(400);
    expect((await post(store, { ...base, name: "  ", inputs: botRun(1).packed })).status).toBe(400);
    // A page from before a game update gets a "refresh" message instead of a wrong check.
    expect((await post(store, { ...base, inputs: botRun(1).packed }, rulesFor(DAY) - 1)).status).toBe(409);
    expect(store.rows.size).toBe(0);
  });

  it("cleans names and knows which days are open", () => {
    expect(cleanName("  Pepe   the\u0000Frog!!  ")).toBe("Pepe theFrog!!");
    expect(cleanName("<script>")).toBe("script");
    expect(openDays(new Date("2026-12-16T23:30:00Z"))).toEqual(["2026-12-17", "2026-12-16"]);
  });

  it("shows a driver's profile, their run by player, and podium days", async () => {
    const store = memoryStore();
    const fast = botRun(1);
    const slow = botRun(0.8);
    // Yesterday: A beat B. Today: only B.
    const yesterday = "2026-12-15";
    const NOW2 = new Date("2026-12-16T00:30:00Z"); // 01:30 in Amsterdam: yesterday still open
    const t15 = makeTrack(yesterday);
    const run15 = (skill: number) => {
      const c = newCar(t15);
      const keys: number[] = [];
      while (c.finished === null && c.tick < HZ * 200) {
        const k = botKeys(t15, c, skill);
        keys.push(k);
        step(t15, c, k);
      }
      return encodeInputs(keys);
    };
    const postAt = (body: object, now: Date) =>
      handle("POST", new URL("http://x/api/rally"), JSON.stringify({ v: rulesFor((body as { day: string }).day), ...body }), store, now);
    await postAt({ day: yesterday, name: "A", color: "#ff0000", player: "aaaaaaaaaaaa", inputs: run15(1) }, NOW2);
    await postAt({ day: yesterday, name: "B", color: "#00ff00", player: "bbbbbbbbbbbb", inputs: run15(0.8) }, NOW2);
    await post(store, { day: DAY, name: "B", color: "#00ff00", player: "bbbbbbbbbbbb", inputs: slow.packed });
    await post(store, { day: DAY, name: "A", color: "#ff0000", player: "aaaaaaaaaaaa", inputs: fast.packed });

    const prof = (await get(store, "profile=bbbbbbbbbbbb")).body as {
      name: string;
      podium: { firsts: number; seconds: number };
      days: { day: string; rank: number; par: number | null }[];
    };
    expect(prof.name).toBe("B");
    expect(prof.days.map((d) => [d.day, d.rank])).toEqual([
      [DAY, 2],
      [yesterday, 2],
    ]);
    expect(prof.days[0].par).toBeGreaterThan(0);
    // Only finished days count towards the podium.
    expect(prof.podium).toMatchObject({ firsts: 0, seconds: 1 });

    const ghost = (await get(store, `day=${DAY}&ghost_player=bbbbbbbbbbbb`)).body as { ticks: number };
    expect(ghost.ticks).toBe(slow.ticks);

    const hall = (await get(store, "hall=1")).body as { rows: { name: string; firsts: number; seconds: number }[] };
    expect(hall.rows.map((r) => [r.name, r.firsts, r.seconds])).toEqual([
      ["A", 1, 0],
      ["B", 0, 1],
    ]);
  });
});

describe("accounts (email login link)", () => {
  const memoryStore = () => memStore(() => NOW);
  const mailer = () => {
    const sent: { to: string; link: string; code: string }[] = [];
    return {
      sent,
      deps: { sendLoginEmail: async (to: string, link: string, code: string) => (sent.push({ to, link, code }), true), linkBase: "https://gligor.xyz" },
    };
  };
  const call = (store: ReturnType<typeof memoryStore>, body: object, deps = {}) =>
    handle("POST", new URL("http://x/api/rally"), JSON.stringify(body), store, NOW, deps);
  const tokenOf = (link: string) => new URL(link.replace("#/rally?", "?")).searchParams.get("login")!;

  it("logs in with a one-time link, keeps the driver and protects it", async () => {
    const store = memoryStore();
    const m = mailer();
    const run = botRun(1);
    // Race anonymously first.
    await post(store, { day: DAY, name: "Gligor", color: "#ff0000", player: "aaaaaaaaaaaa", inputs: run.packed });

    expect((await call(store, { action: "login", email: "nope" }, m.deps)).status).toBe(400);
    expect((await call(store, { action: "login", email: "Me@Example.com" })).status).toBe(503);
    expect((await call(store, { action: "login", email: "Me@Example.com" }, m.deps)).status).toBe(200);
    expect(m.sent[0].to).toBe("me@example.com");
    expect(m.sent[0].link).toMatch(/^https:\/\/gligor\.xyz\/#\/rally\?login=[0-9a-f]{48}$/);

    const token = tokenOf(m.sent[0].link);
    const v = await call(store, { action: "verify", token, player: "aaaaaaaaaaaa" });
    expect(v.status).toBe(200);
    const { session, account } = v.body as { session: string; account: { player: string; firstDay: string; email: string } };
    expect(account).toMatchObject({ player: "aaaaaaaaaaaa", firstDay: DAY, email: "me@example.com" });
    // The link only works once.
    expect((await call(store, { action: "verify", token, player: "aaaaaaaaaaaa" })).status).toBe(400);

    // Nobody else can save times as this driver now...
    expect((await post(store, { day: DAY, name: "Imposter", color: "#000000", player: "aaaaaaaaaaaa", inputs: run.packed })).status).toBe(403);
    // ...but the owner can.
    expect((await post(store, { day: DAY, name: "Gligor", color: "#ff0000", player: "aaaaaaaaaaaa", inputs: run.packed, session })).status).toBe(200);

    expect((await call(store, { action: "me", session })).body).toMatchObject({ account: { player: "aaaaaaaaaaaa" } });
    const prof = (await get(store, "profile=aaaaaaaaaaaa")).body as { member: boolean; firstDay: string };
    expect(prof).toMatchObject({ member: true, firstDay: DAY });

    await call(store, { action: "logout", session });
    expect((await call(store, { action: "me", session })).status).toBe(401);
  });

  it("logging in on a second device brings that device's times along", async () => {
    const store = memoryStore();
    const m = mailer();
    const fast = botRun(1);
    const slow = botRun(0.8);
    await post(store, { day: DAY, name: "Gligor", color: "#ff0000", player: "aaaaaaaaaaaa", inputs: slow.packed });
    await call(store, { action: "login", email: "me@example.com" }, m.deps);
    await call(store, { action: "verify", token: tokenOf(m.sent[0].link), player: "aaaaaaaaaaaa" });
    // Phone: raced anonymously, faster.
    await post(store, { day: DAY, name: "Gligor", color: "#ff0000", player: "dddddddddddd", inputs: fast.packed });
    await call(store, { action: "login", email: "me@example.com" }, m.deps);
    const v = await call(store, { action: "verify", token: tokenOf(m.sent[1].link), player: "dddddddddddd" });
    expect((v.body as { account: { player: string } }).account.player).toBe("aaaaaaaaaaaa");
    const board = (await get(store, `day=${DAY}`)).body as { total: number; entries: { ticks: number }[] };
    expect(board.total).toBe(1);
    expect(board.entries[0].ticks).toBe(fast.ticks);
  });

  it("keeps a driver name on the account: from the guest name, or set once", async () => {
    const store = memoryStore();
    const m = mailer();
    await call(store, { action: "login", email: "a@example.com" }, m.deps);
    const a = await call(store, { action: "verify", token: tokenOf(m.sent[0].link), player: "aaaaaaaaaaaa", name: "Kek" });
    expect((a.body as { account: { name: string } }).account.name).toBe("Kek");
    // A fresh account without a guest name has none until it picks one.
    await call(store, { action: "login", email: "b@example.com" }, m.deps);
    const b = await call(store, { action: "verify", token: tokenOf(m.sent[1].link), player: "bbbbbbbbbbbb" });
    const { session, account } = b.body as { session: string; account: { name: string | null } };
    expect(account.name).toBeNull();
    expect((await call(store, { action: "set_name", session, name: "  " })).status).toBe(400);
    const r = await call(store, { action: "set_name", session, name: "Pepe Fan" });
    expect((r.body as { account: { name: string } }).account.name).toBe("Pepe Fan");
    expect((await call(store, { action: "me", session })).body).toMatchObject({ account: { name: "Pepe Fan" } });
    expect((await call(store, { action: "set_name", session: "0".repeat(64), name: "X" })).status).toBe(401);
  });

  it("limits how many links one address can ask for", async () => {
    const store = memoryStore();
    const m = mailer();
    for (let i = 0; i < 3; i++) expect((await call(store, { action: "login", email: "me@example.com" }, m.deps)).status).toBe(200);
    expect((await call(store, { action: "login", email: "me@example.com" }, m.deps)).status).toBe(429);
    expect(m.sent.length).toBe(3);
  });

  it("logs in with the 4-digit code from the email, and the code can't be guessed", async () => {
    const store = memoryStore();
    const m = mailer();
    await call(store, { action: "login", email: "Me@Example.com" }, m.deps);
    const code = m.sent[0].code;
    expect(code).toMatch(/^\d{4}$/);
    const wrong = code === "0000" ? "0001" : "0000";
    expect((await call(store, { action: "verify_code", email: "me@example.com", code: "12" })).status).toBe(400);
    expect((await call(store, { action: "verify_code", email: "me@example.com", code: wrong })).status).toBe(400);
    const ok = await call(store, { action: "verify_code", email: " ME@example.com ", code, player: "eeeeeeeeeeee", name: "Thomas" });
    expect(ok.status).toBe(200);
    expect((ok.body as { account: { email: string; name: string } }).account).toMatchObject({ email: "me@example.com", name: "Thomas" });
    // Used once: the code and the link in the same email are both spent.
    expect((await call(store, { action: "verify_code", email: "me@example.com", code })).status).toBe(400);
    expect((await call(store, { action: "verify", token: tokenOf(m.sent[0].link) })).status).toBe(400);

    // Five wrong tries burn a code, even if the right one comes next.
    await call(store, { action: "login", email: "me@example.com" }, m.deps);
    const c2 = m.sent[1].code;
    const bad = c2 === "9999" ? "9998" : "9999";
    for (let i = 0; i < 5; i++) await call(store, { action: "verify_code", email: "me@example.com", code: bad });
    expect((await call(store, { action: "verify_code", email: "me@example.com", code: c2 })).status).toBe(400);
  });

  it("logs in on a device where you already raced as a guest, even if moving those times fails", async () => {
    const store = memoryStore();
    const m = mailer();
    // An account made on another device.
    await call(store, { action: "login", email: "t@example.com" }, m.deps);
    await call(store, { action: "verify_code", email: "t@example.com", code: m.sent[0].code, player: "aaaaaaaaaaaa" });
    // This device has its own guest driver; moving its times blows up.
    store.mergePlayer = async () => {
      throw new Error("db 500");
    };
    await call(store, { action: "login", email: "t@example.com" }, m.deps);
    const r = await call(store, { action: "verify_code", email: "t@example.com", code: m.sent[1].code, player: "bbbbbbbbbbbb" });
    expect(r.status).toBe(200);
    expect((r.body as { account: { player: string } }).account.player).toBe("aaaaaaaaaaaa");
  });

  it("a second device still holding an old guest id must log in, and never shows up twice", async () => {
    const store = memoryStore();
    const m = mailer();
    const day = DAY;
    // Thomas raced as a guest on his laptop, then logged in on his phone; the laptop's times moved over.
    await call(store, { action: "login", email: "t@example.com" }, m.deps);
    await call(store, { action: "verify_code", email: "t@example.com", code: m.sent[0].code, player: "phonephone01" });
    await store.mergePlayer("laptopguest1", "phonephone01");
    const acc = await store.accountByPlayer("laptopguest1");
    expect(acc?.player).toBe("phonephone01");
    // The laptop, still not logged in, can't save as that old guest id.
    const run = botRun(1).packed;
    const guest = await call(store, { day, v: rulesFor(day), name: "Thomas", color: "#3fae5a", player: "laptopguest1", inputs: run });
    expect(guest.status).toBe(403);
    // After logging in on the laptop, it races as the account and nothing is merged again.
    await call(store, { action: "login", email: "t@example.com" }, m.deps);
    const v = await call(store, { action: "verify_code", email: "t@example.com", code: m.sent[1].code, player: "laptopguest1" });
    expect((v.body as { account: { player: string } }).account.player).toBe("phonephone01");
    const session = (v.body as { session: string }).session;
    // Even if an old page posts with the guest id plus a valid session, the time lands on the account.
    const ok = await call(store, { day, v: rulesFor(day), name: "Thomas", color: "#3fae5a", player: "laptopguest1", session, inputs: run });
    expect(ok.status).toBe(200);
    expect(await store.get(day, "laptopguest1")).toBeNull();
    expect((await store.get(day, "phonephone01"))?.ticks).toBeGreaterThan(0);
  });

  it("only the newest code works", async () => {
    const store = memoryStore();
    const m = mailer();
    await call(store, { action: "login", email: "a@example.com" }, m.deps);
    await call(store, { action: "login", email: "a@example.com" }, m.deps);
    if (m.sent[0].code !== m.sent[1].code)
      expect((await call(store, { action: "verify_code", email: "a@example.com", code: m.sent[0].code })).status).toBe(400);
    expect((await call(store, { action: "verify_code", email: "a@example.com", code: m.sent[1].code })).status).toBe(200);
  });
});
