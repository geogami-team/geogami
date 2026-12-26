/** Who may open the "Deleted games" page (the server enforces the same rule). */
export const DELETED_GAMES_ROLES: ReadonlyArray<string> = ["admin"];

export interface DeletedGame {
  _id: string;
  name: string;
  place?: string;
  isVRWorld: boolean;
  isMultiplayerGame: boolean;
  /** What the game was before it was deleted, and is again once it is restored. */
  isPublished: boolean;
  tasksCount?: number;
  createdAt?: string;
  updatedAt?: string;
  /** null for games deleted before deletions were recorded. */
  deletedAt: string | null;
  /** null when the account no longer exists. */
  owner: { _id: string; username: string } | null;
  /** null when the account no longer exists or the deletion was not recorded. */
  deletedBy: { _id: string; username: string } | null;
}

/** The games whose name, place, owner or id contains the text; all of them for an empty text. */
export function filterDeletedGames(games: ReadonlyArray<DeletedGame>, text: string): DeletedGame[] {
  const wanted = (text || "").trim().toLowerCase();
  return games.filter((game) =>
    [game.name, game.place, game.owner && game.owner.username, game._id].some((value) =>
      (value || "").toLowerCase().includes(wanted)
    )
  );
}
