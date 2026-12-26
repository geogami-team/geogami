import { Component } from "@angular/core";
import { AlertController } from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import { DeletedGame, filterDeletedGames } from "src/app/models/deleted-game";
import { GamesService } from "src/app/services/games.service";
import { UtilService } from "src/app/services/util.service";

/** How many games are shown at first, and added by each "Show more". */
export const DELETED_GAMES_STEP = 50;

/**
 * "Deleted games": every game that was deleted, for administrators, with a button to
 * bring one back. Deleting only hides a game, so nothing of it is lost.
 */
@Component({
  selector: "app-deleted-games",
  templateUrl: "./deleted-games.page.html",
  styleUrls: ["./deleted-games.page.scss"],
})
export class DeletedGamesPage {
  games: DeletedGame[] = [];
  /** The games that match the search; the page shows the first `limit` of them. */
  matches: DeletedGame[] = [];
  search = "";
  limit = DELETED_GAMES_STEP;

  loading = false;
  loaded = false;
  failed = false;
  /** The game being restored; one at a time. */
  restoringId: string | null = null;

  constructor(
    private gamesService: GamesService,
    private alertController: AlertController,
    private translate: TranslateService,
    private utilService: UtilService
  ) {}

  ionViewWillEnter() {
    this.load();
  }

  async load() {
    if (this.loading) return;
    this.loading = true;
    this.failed = false;
    try {
      const res = await this.gamesService.getDeletedGames();
      this.games = res.content;
      this.loaded = true;
      this.applySearch();
    } catch (error) {
      this.failed = true;
    } finally {
      this.loading = false;
    }
  }

  onSearch() {
    this.limit = DELETED_GAMES_STEP;
    this.applySearch();
  }

  showMore() {
    this.limit += DELETED_GAMES_STEP;
  }

  async restore(game: DeletedGame) {
    if (this.restoringId) return;
    this.restoringId = game._id;
    try {
      if (!(await this.confirmAndRestore(game))) return;
      this.remove(game);
      this.utilService.showToast(this.translate.instant("DeletedGames.restored", { name: game.name }), "dark");
    } catch (error) {
      if (error && error.status === 404) {
        // Another administrator was faster: it is not a deleted game any more.
        this.remove(game);
        this.utilService.showToast(this.translate.instant("DeletedGames.alreadyRestored"), "dark");
      } else {
        this.utilService.showValidationError(this.translate.instant("DeletedGames.restoreFailed"));
      }
    } finally {
      this.restoringId = null;
    }
  }

  trackById(_index: number, game: DeletedGame) {
    return game._id;
  }

  private applySearch() {
    this.matches = filterDeletedGames(this.games, this.search);
  }

  private remove(game: DeletedGame) {
    this.games = this.games.filter((other) => other._id !== game._id);
    this.applySearch();
  }

  /**
   * Restores the game as what the administrator confirmed, published or draft. If an
   * author changed that in the meantime, the list is corrected and the question asked
   * again. False when the administrator cancels.
   */
  private async confirmAndRestore(game: DeletedGame): Promise<boolean> {
    let reviewed = game;
    let changed = false;
    while (await this.confirmRestore(reviewed, changed)) {
      try {
        await this.gamesService.restoreGame(reviewed._id, reviewed.isPublished);
        return true;
      } catch (error) {
        const current = error && error.status === 409 && error.error && error.error.content;
        if (!current) throw error;
        reviewed = { ...reviewed, isPublished: current.isPublished };
        changed = true;
        this.games = this.games.map((other) => (other._id === reviewed._id ? reviewed : other));
        this.applySearch();
      }
    }
    return false;
  }

  private async confirmRestore(game: DeletedGame, changed: boolean): Promise<boolean> {
    const effect = this.translate.instant(
      game.isPublished ? "DeletedGames.confirmPublished" : "DeletedGames.confirmDraft"
    );
    const alert = await this.alertController.create({
      header: this.translate.instant("DeletedGames.confirmHeader"),
      subHeader: game.name,
      message: changed ? `${this.translate.instant("DeletedGames.stateChanged")} ${effect}` : effect,
      buttons: [
        { text: this.translate.instant("DeletedGames.cancel"), role: "cancel" },
        { text: this.translate.instant("DeletedGames.restore"), role: "confirm" },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    return role === "confirm";
  }
}
