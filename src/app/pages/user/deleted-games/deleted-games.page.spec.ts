import { ComponentFixture, TestBed } from "@angular/core/testing";
import { FormsModule } from "@angular/forms";
import { RouterTestingModule } from "@angular/router/testing";
import { AlertController, IonicModule } from "@ionic/angular";
import { TranslateModule } from "@ngx-translate/core";
import { DELETED_GAMES_ROLES, DeletedGame, filterDeletedGames } from "../../../models/deleted-game";
import { GamesService } from "../../../services/games.service";
import { UtilService } from "../../../services/util.service";
import { DELETED_GAMES_STEP, DeletedGamesPage } from "./deleted-games.page";

const game = (id: string, extra: Partial<DeletedGame> = {}): DeletedGame => ({
  _id: id,
  name: `Game ${id}`,
  isVRWorld: false,
  isMultiplayerGame: false,
  isPublished: true,
  updatedAt: "2026-12-01T10:00:00.000Z",
  deletedAt: "2026-12-02T10:00:00.000Z",
  owner: { _id: "u1", username: "anna" },
  deletedBy: { _id: "u2", username: "boss" },
  ...extra,
});

describe("DeletedGamesPage", () => {
  let fixture: ComponentFixture<DeletedGamesPage>;
  let page: DeletedGamesPage;
  let games: { getDeletedGames: jasmine.Spy; restoreGame: jasmine.Spy };
  let util: { showToast: jasmine.Spy; showValidationError: jasmine.Spy };
  let alerts: { create: jasmine.Spy };
  let answer: string;

  const text = () => (fixture.nativeElement.textContent || "").replace(/\s+/g, " ");
  const rows = () => fixture.nativeElement.querySelectorAll("ion-item.game") as NodeListOf<HTMLElement>;

  async function open(list: DeletedGame[]) {
    games.getDeletedGames.and.returnValue(Promise.resolve({ content: list }));
    fixture = TestBed.createComponent(DeletedGamesPage);
    page = fixture.componentInstance;
    fixture.detectChanges();
    await page.load();
    fixture.detectChanges();
  }

  beforeEach(() => {
    answer = "confirm";
    games = {
      getDeletedGames: jasmine.createSpy("getDeletedGames"),
      restoreGame: jasmine.createSpy("restoreGame").and.returnValue(Promise.resolve({})),
    };
    util = {
      showToast: jasmine.createSpy("showToast"),
      showValidationError: jasmine.createSpy("showValidationError"),
    };
    alerts = {
      create: jasmine.createSpy("create").and.callFake(() =>
        Promise.resolve({ present: () => Promise.resolve(), onDidDismiss: () => Promise.resolve({ role: answer }) })
      ),
    };
    TestBed.configureTestingModule({
      declarations: [DeletedGamesPage],
      imports: [IonicModule.forRoot(), FormsModule, TranslateModule.forRoot(), RouterTestingModule],
      providers: [
        { provide: GamesService, useValue: games },
        { provide: UtilService, useValue: util },
        { provide: AlertController, useValue: alerts },
      ],
    });
  });

  it("is for administrators only", () => {
    expect(DELETED_GAMES_ROLES).toEqual(["admin"]);
  });

  it("shows each deleted game with its owner and who deleted it", async () => {
    await open([game("1", { place: "Münster" })]);
    expect(rows().length).toBe(1);
    expect(text()).toContain("Game 1");
    expect(text()).toContain("Münster");
    expect(text()).toContain("anna");
    expect(text()).toContain("DeletedGames.deletedBy: boss");
    expect(text()).not.toContain("DeletedGames.notRecorded");
  });

  it("does not pass the last change off as the deletion date when none was recorded", async () => {
    await open([game("1", { deletedAt: null, deletedBy: null, owner: null })]);
    expect(text()).toContain("DeletedGames.notRecorded");
    expect(text()).toContain("DeletedGames.lastChange");
    expect(text()).not.toContain("DeletedGames.deletedAt");
    expect(text()).toContain("DeletedGames.owner: DeletedGames.unknown");
  });

  it("marks real-world and virtual games with their own colour", async () => {
    await open([game("1"), game("2", { isVRWorld: true })]);
    expect(rows()[0].querySelector(".world-real")!.textContent).toBe("DeletedGames.real");
    expect(rows()[0].querySelector(".world-virtual")).toBeNull();
    expect(rows()[1].querySelector(".world-virtual")!.textContent).toBe("DeletedGames.virtual");
    expect(rows()[1].querySelector(".world-real")).toBeNull();
  });

  it("tells an empty list from a search without results", async () => {
    await open([]);
    expect(text()).toContain("DeletedGames.none");
    await open([game("1")]);
    page.search = "zzz";
    page.onSearch();
    fixture.detectChanges();
    expect(text()).toContain("DeletedGames.noResults");
  });

  it("shows long lists in steps", async () => {
    await open(Array.from({ length: DELETED_GAMES_STEP + 1 }, (_, i) => game(String(i))));
    expect(rows().length).toBe(DELETED_GAMES_STEP);
    page.showMore();
    fixture.detectChanges();
    expect(rows().length).toBe(DELETED_GAMES_STEP + 1);
  });

  it("says so when the list cannot be loaded, instead of showing it as empty", async () => {
    await open([]);
    page.loaded = false;
    games.getDeletedGames.and.returnValue(Promise.reject(new Error("offline")));
    await page.load();
    fixture.detectChanges();
    expect(text()).toContain("DeletedGames.loadFailed");
    expect(text()).not.toContain("DeletedGames.none");
  });

  describe("restore", () => {
    it("restores after a confirmation and takes the game off the list", async () => {
      await open([game("1"), game("2")]);
      (rows()[0].querySelector("ion-button") as HTMLElement).click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(games.restoreGame.calls.allArgs()).toEqual([["1", true]]);
      expect(page.games.map((g) => g._id)).toEqual(["2"]);
      expect(rows().length).toBe(1);
      expect(util.showToast).toHaveBeenCalled();
      expect(page.restoringId).toBeNull();
    });

    it("warns that a published game becomes public again, but not for a draft", async () => {
      await open([game("1"), game("2", { isPublished: false })]);
      answer = "cancel";
      await page.restore(page.games[0]);
      expect(alerts.create.calls.mostRecent().args[0].message).toBe("DeletedGames.confirmPublished");
      await page.restore(page.games[1]);
      expect(alerts.create.calls.mostRecent().args[0].message).toBe("DeletedGames.confirmDraft");
    });

    it("asks again when the game was published in the meantime, and restores what was confirmed last", async () => {
      await open([game("1", { isPublished: false })]);
      games.restoreGame.and.returnValues(
        Promise.reject({ status: 409, error: { content: { _id: "1", isPublished: true } } }),
        Promise.resolve({})
      );
      await page.restore(page.games[0]);
      expect(alerts.create.calls.allArgs().map(([options]) => options.message)).toEqual([
        "DeletedGames.confirmDraft",
        "DeletedGames.stateChanged DeletedGames.confirmPublished",
      ]);
      expect(games.restoreGame.calls.allArgs()).toEqual([["1", false], ["1", true]]);
      expect(page.games.length).toBe(0);
    });

    it("keeps the game, with its new state, when the second question is cancelled", async () => {
      await open([game("1", { isPublished: false })]);
      games.restoreGame.and.callFake(() => {
        answer = "cancel";
        return Promise.reject({ status: 409, error: { content: { _id: "1", isPublished: true } } });
      });
      await page.restore(page.games[0]);
      expect(games.restoreGame).toHaveBeenCalledTimes(1);
      expect(page.matches.map((g) => g.isPublished)).toEqual([true]);
      expect(util.showToast).not.toHaveBeenCalled();
      expect(page.restoringId).toBeNull();
    });

    it("does nothing when cancelled", async () => {
      await open([game("1")]);
      answer = "cancel";
      await page.restore(page.games[0]);
      expect(games.restoreGame).not.toHaveBeenCalled();
      expect(page.games.length).toBe(1);
      expect(page.restoringId).toBeNull();
    });

    it("keeps the game on the list when restoring fails", async () => {
      await open([game("1")]);
      games.restoreGame.and.returnValue(Promise.reject({ status: 500 }));
      await page.restore(page.games[0]);
      expect(page.games.length).toBe(1);
      expect(util.showValidationError).toHaveBeenCalled();
      expect(page.restoringId).toBeNull();
    });

    it("takes a game off the list that someone else already restored", async () => {
      await open([game("1")]);
      games.restoreGame.and.returnValue(Promise.reject({ status: 404 }));
      await page.restore(page.games[0]);
      expect(page.games.length).toBe(0);
      expect(util.showValidationError).not.toHaveBeenCalled();
    });
  });
});

describe("filterDeletedGames", () => {
  const list = [
    game("aaa1", { name: "Campus walk", place: "Münster" }),
    game("bbb2", { name: "Old town", owner: { _id: "u3", username: "Bert" } }),
    game("ccc3", { name: "Harbour", owner: null }),
  ];
  const found = (text: string) => filterDeletedGames(list, text).map((g) => g._id);

  it("looks in the name, the place, the owner and the id, whatever the case", () => {
    expect(found("CAMPUS")).toEqual(["aaa1"]);
    expect(found("münster")).toEqual(["aaa1"]);
    expect(found("bert")).toEqual(["bbb2"]);
    expect(found("ccc3")).toEqual(["ccc3"]);
  });

  it("returns everything for an empty search", () => {
    expect(found("  ").length).toBe(3);
    expect(filterDeletedGames(list, null as any).length).toBe(3);
  });
});
