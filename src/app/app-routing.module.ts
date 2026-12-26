import { NgModule } from "@angular/core";
import { PreloadAllModules, RouterModule, Routes } from "@angular/router";
import { AuthGuard, ConfirmedOrGuestGuard, RoleGuard } from "./services/auth-gard.service";
import { EDITOR_VISIBILITY_MANAGER_ROLES } from "./models/editor-features";
import { APP_MANAGEMENT_ROLES } from "./models/app-management";
import { DELETED_GAMES_ROLES } from "./models/deleted-game";
import { APP_VERSION_MANAGER_ROLES } from "./models/app-version";
import { LIVE_PLAYS_ROLES } from "./models/play-session";

const routes: Routes = [
  {
    path: "",
    loadChildren: () =>
      import("./start/start.module").then((m) => m.StartPageModule),
    canActivate: [ConfirmedOrGuestGuard],
  },
  {
    path: "play-game/games-overview",
    loadChildren: () =>
      import("./pages/play-game/games-overview/games-overview.module").then(
        (m) => m.GamesOverviewPageModule
      ),
  },
  {
    path: "play-game/play-game-list",
    loadChildren: () =>
      import("./pages/play-game/play-game-list/play-game-list.module").then(
        (m) => m.PlayGameListPageModule
      ),
  },
  {
    path: "play-game/game-detail",
    loadChildren: () =>
      import("./pages/play-game/game-detail/game-detail.module").then(
        (m) => m.GameDetailPageModule
      ),
  },
  {
    path: "play-game/playing-game/:bundle",
    loadChildren: () =>
      import("./pages/play-game/playing-game/playing-game.module").then(
        (m) => m.PlayingGamePageModule
      ),
  },
  {
    path: "create-game/create-game-overview/:bundle",
    loadChildren: () =>
      import(
        "./pages/create-game/create-game-overview/create-game-overview.module"
      ).then((m) => m.CreateGameOverviewPageModule),
    canActivate: [AuthGuard],
  },
  {
    path: "create-game-list",
    loadChildren: () =>
      import(
        "./pages/create-game/create-game-list/create-game-list.module"
      ).then((m) => m.CreateGameListPageModule),
    canActivate: [AuthGuard],
  },
  {
    path: "create-game/create-game-map",
    loadChildren: () =>
      import("./pages/create-game/create-game-map/create-game-map.module").then(
        (m) => m.CreateGameMapPageModule
      ),
    canActivate: [AuthGuard],
  },
  {
    path: "edit-game-list",
    loadChildren: () =>
      import("./pages/edit-game/edit-game-list/edit-game-list.module").then(
        (m) => m.EditGameListPageModule
      ),
    canActivate: [AuthGuard],
  },
  {
    path: "edit-game-tasks/:bundle",
    loadChildren: () =>
      import("./pages/edit-game/edit-game-tasks/edit-game-tasks.module").then(
        (m) => m.EditGameTasksPageModule
      ),
    canActivate: [AuthGuard],
  },
  {
    path: "edit-game/edit-game-overview/:bundle",
    loadChildren: () =>
      import(
        "./pages/edit-game/edit-game-overview/edit-game-overview.module"
      ).then((m) => m.EditGameOverviewPageModule),
    canActivate: [AuthGuard],
  },
  {
    path: "analyze",
    loadChildren: () =>
      import(
        "./pages/analyze-game/analyze-game-list/analyze-game-list.module"
      ).then((m) => m.AnalyzeGameListPageModule),
    canActivate: [AuthGuard],
  },
  {
    path: "user/login",
    loadChildren: () =>
      import("./pages/user/login/login.module").then((m) => m.LoginPageModule),
  },
  {
    path: "user/register",
    loadChildren: () =>
      import("./pages/user/register/register.module").then(
        (m) => m.RegisterPageModule
      ),
  },
  {
    path: "user/profile",
    loadChildren: () =>
      import("./pages/user/profile/profile.module").then(
        (m) => m.ProfilePageModule
      ),
    canActivate: [AuthGuard],
  },
  {
    path: "user/forgot-password",
    loadChildren: () =>
      import("./pages/user/forgot-password/forgot-password.module").then(
        (m) => m.ForgotPasswordPageModule
      ),
  },
  {
    path: "user/reset-password",
    loadChildren: () =>
      import("./pages/user/reset-password/reset-password.module").then(
        (m) => m.ResetPasswordPageModule
      ),
  },
  {
    path: "user/verify-email",
    loadChildren: () =>
      import("./pages/user/verify-email/verify-email.module").then(
        (m) => m.VerifyEmailPageModule
      ),
    canActivate: [AuthGuard],
  },
  // older stuff
  // { path: 'map-swipe', loadChildren: './map-swipe/map-swipe.module#MapSwipePageModule' },
  {
    path: "start",
    loadChildren: () =>
      import("./start/start.module").then((m) => m.StartPageModule),
    canActivate: [ConfirmedOrGuestGuard],
  },
  {
    path: "map-showroom",
    loadChildren: () =>
      import("./pages/showroom/map-showroom/map-showroom.module").then(
        (m) => m.MapShowroomPageModule
      ),
  },
  {
    path: "info",
    loadChildren: () =>
      import("./pages/info/info.module").then((m) => m.InfoPageModule),
  },
  {
    path: "imprint",
    loadChildren: () =>
      import("./pages/imprint/imprint.module").then((m) => m.ImprintPageModule),
  },
  {
    path: "privacy",
    loadChildren: () =>
      import("./pages/privacy/privacy.module").then((m) => m.PrivacyPageModule),
  },
  {
    path: "showroom",
    loadChildren: () =>
      import("./pages/showroom/showroom/showroom.module").then(
        (m) => m.ShowroomPageModule
      ),
  },
  {
    path: "task-showroom",
    loadChildren: () =>
      import("./pages/showroom/task-showroom/task-showroom.module").then(
        (m) => m.TaskShowroomPageModule
      ),
  },
  {
    path: "create-game-virtual",
    loadChildren: () =>
      import(
        "./pages/create-game/create-game-virtual/create-game-virtual.module"
      ).then((m) => m.CreateGameVirtualPageModule),
  },
  {
    path: "create-game-virtual-list/:VR_version",
    loadChildren: () =>
      import(
        "./pages/create-game/create-game-virtual-list/create-game-virtual-list.module"
      ).then((m) => m.CreateGameVirtualListPageModule),
  },
  {
    path: "create-game-virtual-menu",
    loadChildren: () =>
      import(
        "./pages/create-game/create-game-virtual-menu/create-game-virtual-menu.module"
      ).then((m) => m.CreateGameVirtualMenuPageModule),
  },
  {
    // The administrators' hub: users, deleted games, Simple/Advanced visibility, app updates, audit log.
    path: "user/app-management",
    loadChildren: () =>
      import("./pages/user/app-management/app-management.module").then(
        (m) => m.AppManagementPageModule
      ),
    canActivate: [AuthGuard, RoleGuard],
    data: { roles: APP_MANAGEMENT_ROLES },
  },
  {
    path: "user/user-management",
    loadChildren: () =>
      import("./pages/user/user-management/user-management.module").then(
        (m) => m.UserManagementPageModule
      ),
    canActivate: [AuthGuard],
  },
  {
    path: "user/audit-log",
    loadChildren: () =>
      import("./pages/user/audit-log/audit-log.module").then(
        (m) => m.AuditLogPageModule
      ),
    canActivate: [AuthGuard],
  },
  {
    // Every deleted game, and a way to bring one back — admin only.
    path: "user/deleted-games",
    loadChildren: () =>
      import("./pages/user/deleted-games/deleted-games.module").then(
        (m) => m.DeletedGamesPageModule
      ),
    canActivate: [AuthGuard, RoleGuard],
    data: { roles: DELETED_GAMES_ROLES },
  },
  {
    // Simple/Advanced editor policy — admin only.
    path: "user/editor-visibility",
    loadChildren: () =>
      import("./pages/user/editor-visibility/editor-visibility.module").then(
        (m) => m.EditorVisibilityPageModule
      ),
    canActivate: [AuthGuard, RoleGuard],
    data: { roles: EDITOR_VISIBILITY_MANAGER_ROLES },
  },
  {
    // The native apps' "please update" prompt — admin only.
    path: "user/app-version",
    loadChildren: () =>
      import("./pages/user/app-version/app-version.module").then(
        (m) => m.AppVersionPageModule
      ),
    canActivate: [AuthGuard, RoleGuard],
    data: { roles: APP_VERSION_MANAGER_ROLES },
  },
  {
    // Which games are being played right now, and the history of plays — admin only.
    path: "user/live-plays",
    loadChildren: () =>
      import("./pages/user/live-plays/live-plays.module").then(
        (m) => m.LivePlaysPageModule
      ),
    canActivate: [AuthGuard, RoleGuard],
    data: { roles: LIVE_PLAYS_ROLES },
  },
  {
    path: "game-type-menu/:worldType",
    loadChildren: () =>
      import("./pages/multiplayer/game-type-menu/game-type-menu.module").then(
        (m) => m.GameTypeMenuPageModule
      ),
    canActivate: [AuthGuard],
  },
  {
    path: "barcode-scanner",
    loadChildren: () =>
      import("./pages/barcode-scanner/barcode-scanner.module").then(
        (m) => m.BarcodeScannerPageModule
      ),
  },
  {
    path: "analyze/game-tracks/:bundle",
    loadChildren: () =>
      import("./pages/analyze-game/game-tracks/game-tracks.module").then(
        (m) => m.GameTracksPageModule
      ),
  },
  {
    path: "game-tracks-visualization",
    loadChildren: () =>
      import(
        "./pages/analyze-game/game-tracks-visualization/game-tracks-visualization.module"
      ).then((m) => m.GameTracksVisualizationPageModule),
    canActivate: [AuthGuard],
  },
  {
    path: "playing-virenv/:queryParams",
    loadChildren: () =>
      import("./pages/play-game/playing-virenv/playing-virenv.module").then(
        (m) => m.PlayingVirenvPageModule
      ),
  },{
    path: "handbook",
    loadChildren: () =>
      import("./pages/handbook/handbook.module").then(
        (m) => m.HandbookModule
      ),
  },
  {
    path: 'analyze/dashboard',
    loadChildren: () => import('./pages/analyze-game/dashboard/dashboard.module').then( m => m.DashboardPageModule)
  },
  {
    path: "events",
    loadChildren: () =>
      import("./pages/events/events.module").then((m) => m.EventsPageModule),
    canActivate: [AuthGuard],
  },
];
@NgModule({
  imports: [
    RouterModule.forRoot(routes, { preloadingStrategy: PreloadAllModules }),
  ],
  exports: [RouterModule],
})
export class AppRoutingModule {}
