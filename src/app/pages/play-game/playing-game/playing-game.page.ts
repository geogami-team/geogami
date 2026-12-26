import {
  Component,
  OnInit,
  ViewChild,
  ChangeDetectorRef,
  OnDestroy,
} from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { GamesService } from "../../../services/games.service";
import { OsmService } from "../../../services/osm.service";
import { TrackerService } from "../../../services/tracker.service";
import mapboxgl from "mapbox-gl";

import {
  Plugins,
  GeolocationPosition,
  Capacitor,
  CameraResultType,
  CameraSource,
  AppState,
} from "@capacitor/core";
// const {App} = Plugins;

import {
  ModalController,
  NavController,
  ToastController,
} from "@ionic/angular";
import { environment } from "src/environments/environment";
import { Game } from "src/app/models/game";
import { interval, Observable, Subscription } from "rxjs";
import {
  RotationControl,
  RotationType,
} from "./../../../mapControllers/rotation-control";
import {
  ViewDirectionControl,
  ViewDirectionType,
} from "./../../../mapControllers/view-direction-control";
import { LandmarkControl } from "src/app/mapControllers/landmark-control";
import {
  StreetSectionControl,
  StreetSectionType,
} from "./../../../mapControllers/street-section-control";
import { LayerControl, LayerType } from "src/app/mapControllers/layer-control";
import { AlertController } from "@ionic/angular";
import { Platform } from "@ionic/angular";
import { HelperService } from "src/app/services/helper.service";
import { TrackControl, TrackType } from "src/app/mapControllers/track-control";
import {
  GeolocateControl,
  GeolocateType,
} from "src/app/mapControllers/geolocate-control";
import { MaskControl, MaskType } from "src/app/mapControllers/mask-control";
import { PanControl, PanType } from "src/app/mapControllers/pan-control";
import { DomSanitizer, SafeResourceUrl } from "@angular/platform-browser";
import { mappings } from "./../../../pipes/keywords.js";
import { OrigamiGeolocationService } from "./../../../services/origami-geolocation.service";
import { AnswerType, TaskMode, QuestionType } from "src/app/models/types";
import { cloneDeep } from "lodash";
import { standardMapFeatures } from "../../../models/standardMapFeatures";
import { AnimationOptions } from "ngx-lottie";
import bbox from "@turf/bbox";
import buffer from "@turf/buffer";
import { Task } from "src/app/models/task";
import { ExplorationTimer } from "src/app/models/exploration-timer";
import { parseCameraFarClipPlane } from "src/app/models/virtual-world-settings";
import { parseVirtualWorldNumber } from "src/app/helpers/virtual-world-numbers";
import { point } from "@turf/helpers";
import booleanWithin from "@turf/boolean-within";
import { OrigamiOrientationService } from "src/app/services/origami-orientation.service";
import { throttle } from "rxjs/operators";

import MapboxDraw from "@mapbox/mapbox-gl-draw";
import { SocketService, VE_CLOSE_FRAME_MESSAGE } from "src/app/services/socket.service";
import { AvatarPosition } from "src/app/models/avatarPosition";
import { Coords } from "src/app/models/coords";
import { TranslateService } from "@ngx-translate/core";
import { TaskTextService } from "src/app/services/task-text.service";
import { LanguageService } from "src/app/services/language.service";
import { UtilService } from "src/app/services/util.service";

import { GameSessionService } from "src/app/services/game-session.service";
import { virEnvLayers } from "src/app/models/virEnvsLayers";
import { VEBuildingUtilService } from "src/app/services/ve-building-util.service";
import { AuthService } from "src/app/services/auth-service.service";
import { PlaySessionService } from "src/app/services/play-session.service";

@Component({
  selector: "app-playing-game",
  templateUrl: "./playing-game.page.html",
  styleUrls: ["./playing-game.page.scss"],
})
export class PlayingGamePage implements OnInit, OnDestroy {
  // treshold to trigger location arrive
  public static triggerTreshold: number = 20;

  public static showSuccess = false;
  geofenceAlert: boolean;
  @ViewChild("mapWrapper") mapWrapper;
  @ViewChild("map") mapContainer;
  @ViewChild("swipeMap") swipeMapContainer;
  @ViewChild("panel") panel;
  @ViewChild("feedback") feedbackControl;

  game: Game;
  playersNames: string[] = [""];
  // showPlayersNames = true;

  map: mapboxgl.Map;
  waypointMarker: mapboxgl.Marker;
  waypointMarkerDuplicate: mapboxgl.Marker;

  // map features
  directionArrow = false;
  swipe = false;

  clickDirection: number = null;

  rotationControl: RotationControl;
  viewDirectionControl: ViewDirectionControl;
  landmarkControl: LandmarkControl;
  streetSectionControl: StreetSectionControl;
  layerControl: LayerControl;
  trackControl: TrackControl;
  geolocateControl: GeolocateControl;
  panControl: PanControl;
  maskControl: MaskControl;

  // tasks
  task: Task;
  taskIndex = 0;
  readonly explorationTimer = new ExplorationTimer();
  showExplorationTimeOver = false;
  private explorationTransition: ReturnType<typeof setTimeout>;
  private taskInitialization = 0;

  positionSubscription: Subscription;
  lastKnownPosition: GeolocationPosition;

  // VR world
  // Avatar keys bound in the VE's InputMaster (walk, rotate, speed up/down)
  private static readonly AVATAR_KEYS = new Set([
    "KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE",
    "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
  ]);
  isVirtualWorld: boolean = false;
  isVRMirrored: boolean = false; // for multi VR designs
  virEnvType: string = null;
  avatarPositionSubscription: Subscription;
  avatarLastKnownPosition: AvatarPosition;
  avatarOrientationSubscription: Subscription;
  initialAvatarLoc: any;
  initialAvatarDir: number;
  currentSecond: number = 0;
  gameCode: string = "";
  //* created for solving: https://github.com/origami-team/geogami-virtual-environment-dev/issues/59
  // To send avatar previous position and heading when moving to next env. with same type and  has no initial position
  previousTaskAvatarLastKnownPosition: AvatarPosition;
  avatarLastKnownHeight: number;    // To keep height of avatar in VR world to use it in next tasks of same type. To resolve the issue of changing avatar height in VR world - 3d building envs
  previousTaskAvatarHeading: number;

  //* While moving to the next task the avatar is teleported to the new task's
  //* initial position. Until the VR app reports that new position the incoming
  //* position still belongs to the previous task, so waypoint recording is
  //* paused. This flag marks that we are waiting for the first post-teleport
  //* position to resume recording (fixes trajectory shift between tasks).
  private isAwaitingTeleportPosition = false;

  // degree for nav-arrow
  heading = 0;
  compassHeading = 0;
  targetHeading = 0;
  targetDistance = 0;
  directionBearing = 0;
  indicatedDirection = 0;
  public lottieConfig: AnimationOptions;

  lastPointInBboxDirection: number = undefined;

  Math: Math = Math;

  uploadDone = false;

  positionWatch: any;
  deviceOrientationSubscription: Subscription;

  photo: SafeResourceUrl;
  photoURL: string;

  // multiple choice
  selectedPhoto: string;
  isCorrectPhotoSelected: boolean;

  // multiple choice text
  selectedChoice: string;
  isCorrectChoiceSelected: boolean;

  isZoomedToTaskMapPoint = false;
  showCorrectPositionModal = false;

  // (V.E.): refit the env. map when the map panel is resized, until the player moves the map
  autoFitVirEnvMap = false;
  mapResizeObserver: ResizeObserver;

  numberInput: number;
  textInput: string;

  primaryColor: string;
  secondaryColor: string;

  panelMinimized = false;

  viewDirectionTaskGeolocateSubscription: Subscription;

  // private audioPlayer: HTMLAudioElement = new Audio();

  uploading = false;
  loaded = false;

  // PIN dialog state
  showPinDialog = false;
  pendingNavAction: 'next' | 'previous' | null = null;
  pinInputValue = '';
  skipCount = 1;
  isLoggedIn = false;

  // to disable on-demand marker for some seconds after pressing
  geolocateButton = true;

  // to hold either all draw controls enabled or only point
  DrawControl: any;

  // share data approval
  shareDataBox = true;
  useExternalVE_app = false;

  // Phase 3: instructor id for single-player class plays (from game-detail
  // bundle). undefined for normal plays and multiplayer.
  instructor: string = undefined;
  // Phase 3: event id for single-player event plays (from game-detail bundle).
  event: string = undefined;

  // Draw control all enabled
  DrawControl_all = new MapboxDraw({
    displayControlsDefault: false,
    controls: {
      polygon: true,
      line_string: true,
      point: true,
      trash: true,
    },
    styles: [
      // ACTIVE (being drawn)
      // line stroke
      {
        id: "gl-draw-line",
        type: "line",
        filter: [
          "all",
          ["==", "$type", "LineString"],
          ["!=", "mode", "static"],
        ],
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": getComputedStyle(
            document.documentElement
          ).getPropertyValue("--ion-color-secondary"),
          "line-width": 5,
        },
      },
      // polygon fill
      {
        id: "gl-draw-polygon-fill",
        type: "fill",
        filter: ["all", ["==", "$type", "Polygon"], ["!=", "mode", "static"]],
        paint: {
          "fill-color": getComputedStyle(
            document.documentElement
          ).getPropertyValue("--ion-color-secondary"),
          "fill-outline-color": getComputedStyle(
            document.documentElement
          ).getPropertyValue("--ion-color-secondary"),
          "fill-opacity": 0.2,
        },
      },
      // polygon outline stroke
      // This doesn't style the first edge of the polygon, which uses the line stroke styling instead
      {
        id: "gl-draw-polygon-stroke-active",
        type: "line",
        filter: ["all", ["==", "$type", "Polygon"], ["!=", "mode", "static"]],
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": getComputedStyle(
            document.documentElement
          ).getPropertyValue("--ion-color-secondary"),
          "line-width": 5,
        },
      },
      // vertex point halos
      {
        id: "gl-draw-polygon-and-line-vertex-halo-active",
        type: "circle",
        filter: [
          "all",
          ["==", "meta", "vertex"],
          ["==", "$type", "Point"],
          ["!=", "mode", "static"],
        ],
        paint: {
          "circle-radius": 5,
          "circle-color": "#FFF",
        },
      },
      // vertex points
      {
        id: "gl-draw-polygon-and-line-vertex-active",
        type: "circle",
        filter: [
          "all",
          ["==", "meta", "vertex"],
          ["==", "$type", "Point"],
          ["!=", "mode", "static"],
        ],
        paint: {
          "circle-radius": 3,
          "circle-color": getComputedStyle(
            document.documentElement
          ).getPropertyValue("--ion-color-secondary"),
        },
      },

      {
        id: "gl-draw-point-inactive",
        type: "circle",
        filter: [
          "all",
          ["==", "active", "false"],
          ["==", "$type", "Point"],
          ["==", "meta", "feature"],
          ["!=", "mode", "static"],
        ],
        paint: {
          "circle-radius": 8,
          "circle-color": getComputedStyle(
            document.documentElement
          ).getPropertyValue("--ion-color-secondary"),
          "circle-stroke-width": 4,
          "circle-stroke-color": "#fff",
        },
      },
      {
        id: "gl-draw-point-active",
        type: "circle",
        filter: [
          "all",
          ["==", "$type", "Point"],
          ["!=", "meta", "midpoint"],
          ["==", "active", "true"],
        ],
        paint: {
          "circle-radius": 8,
          "circle-color": getComputedStyle(
            document.documentElement
          ).getPropertyValue("--ion-color-secondary"),
          "circle-stroke-width": 6,
          "circle-stroke-color": "#fff",
        },
      },

      // INACTIVE (static, already drawn)
      // line stroke
      {
        id: "gl-draw-line-static",
        type: "line",
        filter: [
          "all",
          ["==", "$type", "LineString"],
          ["==", "mode", "static"],
        ],
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#000",
          "line-width": 3,
        },
      },
      // polygon fill
      {
        id: "gl-draw-polygon-fill-static",
        type: "fill",
        filter: ["all", ["==", "$type", "Polygon"], ["==", "mode", "static"]],
        paint: {
          "fill-color": "#000",
          "fill-outline-color": "#000",
          "fill-opacity": 0.5,
        },
      },
      // polygon outline
      {
        id: "gl-draw-polygon-stroke-static",
        type: "line",
        filter: ["all", ["==", "$type", "Polygon"], ["==", "mode", "static"]],
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#000",
          "line-width": 3,
        },
      },
    ],
  });

  // ToDo : update style source
  // Draw control only point enabled
  DrawControl_point = new MapboxDraw({
    displayControlsDefault: false,
    controls: {
      point: true,
      trash: true,
    },
    // styles:['../../../../assets/mapStyles/drawControlPoint.json'
    // styles: environment.mapStyle + 'drawControlPoint.json'
    styles: [
      {
        id: "gl-draw-point-inactive",
        type: "circle",
        filter: [
          "all",
          ["==", "active", "false"],
          ["==", "$type", "Point"],
          ["==", "meta", "feature"],
          ["!=", "mode", "static"],
        ],
        paint: {
          "circle-radius": 8,
          "circle-color": "#3dc2ff",
          "circle-stroke-width": 4,
          "circle-stroke-color": "#fff",
        },
      },
      {
        id: "gl-draw-point-active",
        type: "circle",
        filter: [
          "all",
          ["==", "$type", "Point"],
          ["!=", "meta", "midpoint"],
          ["==", "active", "true"],
        ],
        paint: {
          "circle-radius": 8,
          "circle-color": "#3dc2ff",
          "circle-stroke-width": 6,
          "circle-stroke-color": "#fff",
        },
      },
    ],
  });

  /* multi-player */
  isSingleMode: boolean = true;
  numPlayers = 0;
  playerNo: number = 1;
  // Multiplayer: the server's key for this player's part of the play
  playerKey: string = null;
  // Multiplayer: this player got their number from the server
  playerAssigned = false;
  // Multiplayer: the server didn't place this player (code in use, group complete)
  joinRefused = false;
  // The game starts once the map has loaded (and the group is complete)
  mapLoaded = false;
  gameStarted = false;
  private startTimer: ReturnType<typeof setTimeout> = null;
  // The player left this page; nothing may start the game any more
  private viewLeft = false;
  joinedPlayersCount = 0;
  trackDataStatus: any;
  storedGameTrack_id: string;
  waitPlayersPanel = false;
  isRejoin = false;
  sPlayerNo = 0;
  cJoindPlayersCount = 0;
  sTaskNo = 0;

  // VE building
  floorHeight: number;

  destCoords:any; // This is use in nav-arrow task to store destination coordinates, it comes from VE in virenv games
  arrowNextPoint: any;

  constructor(
    private route: ActivatedRoute,
    public modalController: ModalController,
    public toastController: ToastController,
    private gamesService: GamesService,
    public navCtrl: NavController,
    private changeDetectorRef: ChangeDetectorRef,
    private OSMService: OsmService,
    private trackerService: TrackerService,
    public alertController: AlertController,
    public platform: Platform,
    public helperService: HelperService,
    private sanitizer: DomSanitizer,
    private geolocationService: OrigamiGeolocationService,
    private orientationService: OrigamiOrientationService,
    private socketService: SocketService,
    private translate: TranslateService,
    private utilService: UtilService,
    private veBuildingUtilService: VEBuildingUtilService,
    private storage: GameSessionService,
    private router: Router,
    private authService: AuthService,
    private playSession: PlaySessionService,
    private taskTextService: TaskTextService,
    private languageService: LanguageService
  ) {
    this.lottieConfig = {
      path: "assets/lottie/star-success.json",
      renderer: "svg",
      autoplay: true,
      loop: true,
    };
    // this.audioPlayer.src = 'assets/sounds/zapsplat_multimedia_alert_musical_warm_arp_005_46194.mp3'
    this.primaryColor = getComputedStyle(
      document.documentElement
    ).getPropertyValue("--ion-color-primary");
    this.secondaryColor = getComputedStyle(
      document.documentElement
    ).getPropertyValue("--ion-color-secondary");
  }

  get staticShowSuccess() {
    return PlayingGamePage.showSuccess;
  }

  ngOnInit() {
    this.authService.getUser().subscribe(user => {
      this.isLoggedIn = !!user;
    });

    // // console.log('ngOnInit');
    if (Capacitor.platform !== "web") {
      Plugins.Keyboard.addListener("keyboardDidHide", async () => {
        this.map.resize();
        await this.zoomBounds();
      });

      /* Important to rejoin connection to socket server if app went to background */
      // To do for single mode and multi mode
      Plugins.App.removeAllListeners(); /* To avoid multiple listeners */
      Plugins.App.addListener("appStateChange", (state: AppState) => {
        /* info: (this.router.url.split('/')[2] == "playing-game") is to make sure this impl. only applied to play-game-page */
        /* info: (!this.isSingleMode) is to apply it only with multiplayer */
        if (
          !state.isActive &&
          this.router.url.split("/")[2] == "playing-game" &&
          !this.isSingleMode
        ) {
          // // console.log('App state changed. Is not active?');
          this.ionViewWillLeave();
          /* navigate home */
          this.navCtrl.navigateRoot("/");
        }
      });
    }

    PlayingGamePage.showSuccess = false;
  }

  /******************/
  ionViewWillEnter() {
    // to seperate realworld games from VR ones in view
    this.route.params.subscribe((params) => {
    // console.log("(play-game) params.bundle", params.bundle);
      this.isVirtualWorld = JSON.parse(params.bundle).isVRWorld;
      this.isVRMirrored = JSON.parse(params.bundle).isVRMirrored;
      this.gameCode = JSON.parse(params.bundle).gameCode;
      this.isSingleMode = JSON.parse(params.bundle).isSingleMode;
      this.playersNames[0] = JSON.parse(params.bundle).playerName;
      this.shareDataBox = JSON.parse(params.bundle).shareData_cbox;
      this.instructor = JSON.parse(params.bundle).instructor;
      this.event = JSON.parse(params.bundle).event;
      this.isRejoin = JSON.parse(params.bundle).isRejoin;
      this.sPlayerNo = JSON.parse(params.bundle).sPlayerNo;
      this.cJoindPlayersCount = JSON.parse(params.bundle).cJoindPlayersCount;
      this.sTaskNo = JSON.parse(params.bundle).sTaskNo;
    });

    // Capture phase, so the keys reach here before mapbox's arrow-key panning
    if (this.isVirtualWorld && window.parent !== window) {
      window.addEventListener("keydown", this.handOverAvatarKey, true);
      window.addEventListener("keyup", this.handOverAvatarKey, true);
      window.addEventListener("message", this.skipTaskAfterVELoadFailure);
    }

    this.game = null;
    this.game = new Game(
      0,
      "Loading...",
      "",
      false,
      [],
      false,
      false,
      1,
      0,
      false,
      false,
      false,
      false,
      "",
      false,
      false,
      false,
      undefined
    );
    this.route.params.subscribe((params) => {
      this.gamesService
        .getGame(JSON.parse(params.bundle).id)
        .then((res) => res.content)
        .then((game) => this.localizeGame(game))
        .then(
          (game) => {
            this.game = game;
            this.loaded = true;

            // VR world
            // Check game type either real or VR world
            // Set the intial avatar location (in either normal or mirrored version)
            if (this.isVirtualWorld) {
              //* set vir env type for old (where task type is not included in all tasks) and new games
              if (game.tasks[0] && game.tasks[0].virEnvType) {
                this.virEnvType = game.tasks[0].virEnvType;
              } else {
                this.virEnvType = game.virEnvType;
              }

              /* check first task initial location */
              if (
                this.game.tasks[0] &&
                this.game.tasks[0].question.initialAvatarPosition != undefined
              ) {
                this.initialAvatarLoc = {
                  lng: this.game.tasks[0].question.initialAvatarPosition
                    .position.geometry.coordinates[0],
                  lat: this.game.tasks[0].question.initialAvatarPosition
                    .position.geometry.coordinates[1],
                };
                this.initialAvatarDir =
                  this.game.tasks[0].question.initialAvatarPosition.bearing;
              } else {
                //* in case task doesn't have intitial positoin, use default one
                this.initialAvatarLoc =
                  virEnvLayers[this.virEnvType].initialPosition;
                this.initialAvatarDir = 0;
              }

              // To handle close webgl frame when game is finished
              // this can't be added here as it has effect only on geogami-app wihin webgl frame 
              // this.socketService.closeFrame_listener();
            }

            // ToDo: what if game has 0 tasks
            // Check game type either real or VR world
            if (game?.isVRWorld != false) {
              this.connectSocketIO(this.game.tasks[0]);
            }

            /* only for multi-player game */
            if (!this.isSingleMode) {
              this.numPlayers = game.numPlayers;
              this.waitPlayersPanel = true;

              if (!this.isRejoin) {
                /* when join for first time */
                // connect to socket server
                this.joinGame_MultiPlayer();
              } else {
                /* when rejoin */
                this.playerNo = this.sPlayerNo;
                this.joinedPlayersCount = this.cJoindPlayersCount;
                this.taskIndex = this.sTaskNo;

                /* in case rejoin happens while waiting for players to join */
                if (this.joinedPlayersCount == this.numPlayers) {
                  this.waitPlayersPanel = false;
                }

                /* (socket listener) on instructor request players real time location */
                this.onRequestPlayerLocationByInstructor();
                /* (socket listener) on joining game by other players */
                this.onPlayerJoinGame();
              }
            }

            /* Initialize map and subscribe location */
            this.initializeMap().then(() => {
              if (this.game?.tasks[0]?.isVEBuilding ?? false) {
                const task = this.game?.tasks[0];
                // Update: check if task has initial floor and if it is different from the current floor
                let initFloor = task?.initialFloor?task.initialFloor:task.floor;
                this.veBuildingUtilService.setCurrentFloor(initFloor);
                this.veBuildingUtilService.updateMapLayer(this.map, task.virEnvType, initFloor);
              }
            });;
          },
          (err) => {
            // if game is not found due to wrong game id or game was deleted,
            // show a msg that game was not found and redirect user to games menu
            this.utilService.showToast(
              this.translate.instant("PlayGame.gameNotFound"),
              "warning",
              3000,
              "toast-black-text"
            );
            this.navCtrl.navigateForward("/");
          }
        );
    });

    /* Initialize map and subscribe location */
    // this.initializeMap();
  }

  private async localizeGame(game) {
    this.languageService.setLanguage(await this.playSession.askHostLanguage());
    return this.taskTextService.localizeGame(game);
  }

  /******************/
  ionViewWillLeave() {
    this.markViewLeft();
    // "Live plays": the player left the game (does nothing after the finish)
    this.playSession.end("left");
    this.stopExplorationTimer();
    window.removeEventListener("keydown", this.handOverAvatarKey, true);
    window.removeEventListener("keyup", this.handOverAvatarKey, true);
    window.removeEventListener("message", this.skipTaskAfterVELoadFailure);
    // Disconnect server when leaving playing-page
    if (!this.isSingleMode) {
      this.disconnectSocketIO();
    }

    /* Keep unfinished progress only in this running app, for same-session rejoin
       (not when the server never placed this player). */
    if (!PlayingGamePage.showSuccess && !this.joinRefused) {
      let c_waypoints = this.trackerService.getWaypoints();
      let c_events = this.trackerService.getEvents();
      /* to store player no, name and room name */
      let c_playerInfo = {
        playerName: this.playersNames[0],
        playerNo: this.playerNo,
        roomName: this.gameCode,
        playerKey: this.playerKey,
      };
      this.storage.set("savedTracksData", {
        s_playerInfo: c_playerInfo,
        s_Waypoints: c_waypoints,
        s_events: c_events,
        s_taskNo: this.taskIndex,
      });
    }
  }

  ionViewDidLeave() {
    // // console.log("ionViewDidLeave")
  }

  ngOnDestroy() {
    this.markViewLeft();
    this.stopExplorationTimer();
    this.mapResizeObserver?.disconnect();
    window.removeEventListener("keydown", this.handOverAvatarKey, true);
    window.removeEventListener("keyup", this.handOverAvatarKey, true);
    window.removeEventListener("message", this.skipTaskAfterVELoadFailure);
    // console.log(" ngOnDestroy")
    // To disconnect socket connection
    // this.socketService.disconnectSocket();
  }

  /* In the VE this page runs in the Vuplex iframe over the Unity canvas, so after a click
     here the keyboard stays in this frame and the avatar stops responding. Hand avatar keys
     to the Unity page (its WebGL template listens for "geogami:ve-key"), which takes focus
     back and replays the key. Keys typed into an answer field stay here. */
  private handOverAvatarKey = (e: KeyboardEvent) => {
    if (!PlayingGamePage.AVATAR_KEYS.has(e.code)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.composedPath()[0] as HTMLElement;
    if (target?.isContentEditable || target?.closest?.("input, textarea, select")) return;

    e.preventDefault();
    e.stopPropagation();
    window.parent.postMessage(
      { type: "geogami:ve-key", event: e.type, key: e.key, code: e.code, keyCode: e.keyCode },
      "*"
    );
  };

  /* When a task's environment fails to load, the VE's error banner offers "Skip this task"
     (its WebGL template posts "geogami:ve-skip-task" here). This page still holds the game's
     progress, so move on from here instead of the player leaving and losing it. Unlike the
     next button, it doesn't ask for the skip PIN: the task can't be played anyway, and the
     skip is logged so it can be told apart in the track. */
  private skipTaskAfterVELoadFailure = (e: MessageEvent) => {
    if (e.source !== window.parent || e.data?.type !== "geogami:ve-skip-task") return;
    if (!this.task || PlayingGamePage.showSuccess) return;

    this.cancelPinDialog();
    this.trackerService.addEvent({ type: "TASK_SKIPPED_VE_LOAD_FAILED" });
    this.nextTask();
    this.changeDetectorRef.detectChanges();
  };

  // With VR env only
  connectSocketIO(task) {
    /* Sinlge user V.E. impl. */
    // ToDo: with many envs you can use env. id instead

    /*** with Vir. Env. single mode the received game code is actually the player name,
     *   but with mutliplayer  game code it is the (teacherid+gameid).
     *   (with single (no webgl) & multiplayer -> here where user connect join a room )
     ***/

    // To Do: update it after testing integrated webGL frame
    if (this.isSingleMode) {
      this.socketService.socket.connect();
    }

    this.socketService.creatAndJoinNewRoom(
      this.playersNames[0], // always send user_name as room name
      task.virEnvType ? task.virEnvType : this.virEnvType,
      this.isSingleMode
    );

    /* To update avatar initial position */
    this.socketService.socket.on("requestAvatarInitialPosition", () => {
      if (this.avatarLastKnownPosition != undefined) {
        //* when reopen vir env app
        //* if task doesn't have initial positoin send default value and if no virenvtype is found send deafult one
        this.socketService.socket.emit("deliverInitialAvatarPositionByGeoApp", {
          initialPosition: [
            this.avatarLastKnownPosition.coords.longitude * 111000,
            this.avatarLastKnownPosition.coords.latitude * 112000,
          ],
          initialRotation: this.indicatedDirection, //* send lastknown dir
          virEnvType: this.task.virEnvType
            ? this.task.virEnvType
            : this.virEnvType,
          avatarSpeed: this.task.settings.avatarSpeed ?? 5,
          cameraFarClipPlane: parseCameraFarClipPlane(this.task.settings.cameraFarClipPlane) ?? 0,
          disableAvatarRotation: this.task.settings.disableAvatarRotation ?? false, 
          showEnvSettings: this.task.settings.showEnvSettings ?? false,      // if `showEnvSettings` is undefined use default value `true`
          arrowDestination:
                this.task.type == "nav-arrow" && this.task?.isVEBuilding &&
                this.hasBuildingFloors(this.task.virEnvType ?? this.virEnvType)
                  ? [
                      this.task.answer.position.geometry.coordinates[0] *
                        111000,
                      this.task.answer.position.geometry.coordinates[1] *
                        112000,
                      this.getBuildingFloor(this.task.virEnvType ?? this.virEnvType, this.task.floor).height,
                    ]
                  : undefined,
          excludedObjectsNames: this.task?.excludedObjectsNames.length>0 ? this.task?.excludedObjectsNames : undefined,
        });
      } else if(this.isSingleMode) {
        //* if task doesn't have initial positoin send default value and if no virenvtype is found send deafult one
        // Only for single player as with multiplayers users needs to wait till all join
        this.socketService.socket.emit("deliverInitialAvatarPositionByGeoApp", {
          initialPosition: this.task.question.initialAvatarPosition
            ? [
                this.task.question.initialAvatarPosition.position.geometry
                  .coordinates[0] * 111000,
                this.task.question.initialAvatarPosition.position.geometry
                  .coordinates[1] * 112000,
              ]
            : [
                virEnvLayers[this.virEnvType].initialPosition.lng * 111000,
                virEnvLayers[this.virEnvType].initialPosition.lat * 112000,
              ],
          initialRotation: this.task.question.initialAvatarPosition
            ? this.task.question.initialAvatarPosition.bearing
            : 0, //* send 0 as we only check if initial position equal null, in virEnv App
          virEnvType: this.task.virEnvType
            ? this.task.virEnvType
            : this.virEnvType,
          avatarSpeed: this.task.settings.avatarSpeed ?? 5,
          cameraFarClipPlane: parseCameraFarClipPlane(this.task.settings.cameraFarClipPlane) ?? 0,
          disableAvatarRotation: this.task.settings.disableAvatarRotation ?? false, 
          showEnvSettings: this.task.settings.showEnvSettings ?? false,
          arrowDestination:
                this.task.type == "nav-arrow" && this.task?.isVEBuilding &&
                this.hasBuildingFloors(this.task.virEnvType ?? this.virEnvType)
                  ? [
                      this.task.answer.position.geometry.coordinates[0] *
                        111000,
                      this.task.answer.position.geometry.coordinates[1] *
                        112000,
                      this.getBuildingFloor(this.task.virEnvType ?? this.virEnvType, this.task.floor).height,
                    ]
                  : undefined,
          excludedObjectsNames: this.task?.excludedObjectsNames.length>0 ? this.task?.excludedObjectsNames : undefined,
        });
      }
    });
  }

  /********/
  /* initialize SocketIO (multiplayer) */
  joinGame_MultiPlayer() {
    if (!this.isRejoin) {
      /* (socket listener) on assign number to myself  */
      this.onAssignPlayerNumber();
      /* (socket listener) when the server doesn't place this player */
      this.onJoinRefused();
    }

    /* on joining game by other players */
    this.onPlayerJoinGame();

    /* (socket listener) on instructor request players real time location */
    this.onRequestPlayerLocationByInstructor();

    /* if player is not rejoining */
    if (!this.isRejoin) {
      /* Join player in teacher's dedicated room */
      // ToDo: teacher Code
      this.socketService.socket.emit("joinGame", {
        roomName: this.gameCode,
        playerName: this.playersNames[0],
        // the player key the server sends back only works for this game
        game: this.game?._id,
      });
    }
  }

  // For both single and multiplayer games
  disconnectSocketIO() {
    this.socketService.disconnectSocket();
  }

  /* Initialize map and subscribe location */
  initializeMap() {
    mapboxgl.accessToken = environment.mapboxAccessToken;

    // note: The use of promise is to make sure checking building floor is only executed 
    // when map is fully initialized, ohterwise it raises an error.
    return new Promise((resolve) => {
    this.map = new mapboxgl.Map({
      container: this.mapContainer.nativeElement,
      style: this.isVirtualWorld
        ? environment.mapStyle + this.virEnvType + ".json"
        : environment.mapStyle + "realWorld.json",
      center: this.isVirtualWorld
        ? virEnvLayers[this.virEnvType].center
        : [8, 51.8],
      zoom: this.isVirtualWorld ? virEnvLayers[this.virEnvType].zoom : 2,
      maxZoom: this.isVirtualWorld ? 20 : 18,
      maxBounds: this.isVirtualWorld
        ? virEnvLayers[this.virEnvType].bounds
        : null, // Sets bounds
    });

    this.geolocationService.init(this.isVirtualWorld);
    this.orientationService.init(this.isVirtualWorld);

    // Note: Geolocation subscription (except with realworld game using web browser)
    // ToDo: test it
    if (!this.isVirtualWorld) {
      this.positionSubscription =
        this.geolocationService.geolocationSubscription.subscribe(
          (position) => {
            this.trackerService.addWaypoint({});

            this.lastKnownPosition = position;

            // TODO: use updateheading() function
            if (this.task && !PlayingGamePage.showSuccess) {
              if (this.task.answer.type == AnswerType.POSITION) {
                if (this.task.answer.mode == TaskMode.NAV_ARROW) {
                  const destCoords =
                    this.task.answer.position.geometry.coordinates;
                  const bearing = this.helperService.bearing(
                    position.coords.latitude,
                    position.coords.longitude,
                    destCoords[1],
                    destCoords[0]
                  );
                  this.heading = bearing;
                }
              }
            }
          }
        );
    } else {
      // VR world
      this.avatarPositionSubscription =
        this.geolocationService.avatarGeolocationSubscription.subscribe(
          (avatarPosition) => {
            // console.log("🚀 ~ initializeMap ~ avatarPosition:", avatarPosition)

            //* Convert THIS emission to avatar coords up front and record it
            //* directly. The tracker service subscribes to this stream after
            //* this handler, so its own stored position lags one emission behind
            //* and, right after a teleport, would still hold the previous task's
            //* location. Passing currentAvatarPosition avoids that shift.
            const currentAvatarPosition = new AvatarPosition(
              0,
              new Coords(
                parseFloat(avatarPosition["z"]) / 112000,
                parseFloat(avatarPosition["x"]) / 111000
              )
            );

            //* First position received after the avatar was teleported to the
            //* new task's initial position: it now belongs to the new task, so
            //* resume recording (paused in nextTask to drop stale transition
            //* points recorded while the next task was loading).
            if (this.isAwaitingTeleportPosition) {
              this.isAwaitingTeleportPosition = false;
              this.trackerService.resumeWaypointRecording();
            }

            // Store waypoint every second
            if (this.currentSecond != new Date().getSeconds()) {
              this.currentSecond = new Date().getSeconds();
              this.trackerService.addWaypoint({}, currentAvatarPosition);
            }

            // Stotr avatar height
            this.avatarLastKnownHeight = avatarPosition["y"];

            // after && to avoid error due to undefined avatarLastKnownPosition
            if (this.avatarLastKnownPosition === undefined && this.avatarLastKnownPosition) {
              // Initial avatar's positoin to measure distance to target in nav-arrow tasks
              this.avatarLastKnownPosition = new AvatarPosition(
                0,
                new Coords(this.initialAvatarLoc.lat, this.initialAvatarLoc.lng)
              );
            } else {
              this.avatarLastKnownPosition = currentAvatarPosition;
            }

            // update arrow heading
            this.updateHeading();
            

            // building envs only: Update floor/env. map based on height
            // Note: make sure to update the impl. when other buildings than ifgi is added
            if (this.task?.isVEBuilding && this.hasBuildingFloors(this.virEnvType)) {
              let cFloor_old = this.veBuildingUtilService.getCurrentFloor();
              this.veBuildingUtilService.updateMapViewBasedOnFloorHeight(this.virEnvType, avatarPosition["y"], this.map);
              // Check if floor changed, to hide/show flag based on avatar position
              if (this.veBuildingUtilService.checkFloorChange(cFloor_old)) {
                this.showHideFlagMarker();
              }
            }
          }
        );
    }

    this.map.on("load", () => {
      this.rotationControl = new RotationControl(
        this.map,
        this.orientationService,
        this.isVirtualWorld
      );
      this.landmarkControl = new LandmarkControl(this.map);

      // Execute only with real world games
      if (!this.isVirtualWorld) {
        this.streetSectionControl = new StreetSectionControl(
          this.map,
          this.OSMService,
          this.geolocationService
        );
      }
      this.layerControl = new LayerControl(
        this.map,
        this.mapWrapper,
        this.alertController,
        this.platform
      );
      this.trackControl = new TrackControl(
        this.map,
        this.geolocationService,
        this.isVirtualWorld
      );
      this.geolocateControl = new GeolocateControl(
        this.map,
        this.geolocationService,
        this.isVirtualWorld,
        this.initialAvatarLoc
      );
      this.viewDirectionControl = new ViewDirectionControl(
        this.map,
        this.geolocationService,
        this.orientationService,
        this.isVirtualWorld,
        this.initialAvatarLoc,
        this.initialAvatarDir
      );
      this.panControl = new PanControl(
        this.map,
        this.geolocationService,
        this.isVirtualWorld
      );
      this.maskControl = new MaskControl(
        this.map,
        this.geolocationService,
        this.isVirtualWorld
      );

      this.feedbackControl.init(
        this.map,
        this.geolocationService,
        this.helperService,
        this.toastController,
        this.trackerService,
        this
      );

      this.map.loadImage(
        "/assets/icons/directionv2-richtung.png",
        (error, image) => {
          if (error) throw error;

          this.map.addImage("view-direction-task", image);
        }
      );

      this.map.loadImage("/assets/icons/marker-editor.png", (error, image) => {
        if (error) throw error;

        this.map.addImage("marker-editor", image);
      });

      this.map.loadImage("/assets/icons/position.png", (error, image) => {
        if (error) throw error;

        this.map.addImage("view-direction-click-geolocate", image);
      });
      this.map.loadImage(
        "/assets/icons/landmark-marker.png",
        (error, image) => {
          if (error) throw error;

          this.map.addImage("landmark-marker", image);
        }
      );

      /* start now if everything else is ready (see startGameWhenReady) */
      this.mapLoaded = true;
      this.startGameWhenReady();
      resolve(true);
    });

    /* temp */
    this.map.on("zoom", () => {
      if (this.isVirtualWorld) {
        const currentZoom = this.map.getZoom();
        // console.log("🚀 ~ PlayingGamePage22222 ~ 3 levels: currentZoom:", currentZoom);

        //* (V.E.): each vir env. has a zoom 0 layer, this is for those which has another layer that is visible to show more details
        //* with 3 zoom levels
        if (
          virEnvLayers[this.virEnvType].zoomInLayer1 &&
          virEnvLayers[this.virEnvType].zoomInLayer2
        ) {
          if (
            // currentZoom <= zoomInLayer2
            currentZoom <= virEnvLayers[this.virEnvType].zoomThreashold2 &&
            this.map.getStyle().sources.overlay.url !=
              "assets/vir_envs_layers/" + this.virEnvType + "_zoom2.png"
          ) {
            this.updateMapStyleOverlayLayer(
              "assets/vir_envs_layers/" + this.virEnvType + "_zoom2.png",
              false
            );
            // this.map.setZoom(virEnvLayers[this.virEnvType].zoom);
          } else if (
            // currentZoom > zoomInLayer2 && currentZoom < zoomInLayer1
            currentZoom > virEnvLayers[this.virEnvType].zoomThreashold2 &&
            currentZoom < virEnvLayers[this.virEnvType].zoomThreashold &&
            this.map.getStyle().sources.overlay.url !=
              "assets/vir_envs_layers/" + this.virEnvType + ".png"
          ) {
            this.updateMapStyleOverlayLayer(
              "assets/vir_envs_layers/" + this.virEnvType + ".png",
              false
            );
            // this.map.setZoom(virEnvLayers[this.virEnvType].zoom);
          } else if (
            // currentZoom >= zoomInLayer1
            currentZoom >= virEnvLayers[this.virEnvType].zoomThreashold &&
            this.map.getStyle().sources.overlay.url !=
              "assets/vir_envs_layers/" + this.virEnvType + "_zoom1.png"
          ) {
            this.updateMapStyleOverlayLayer(
              "assets/vir_envs_layers/" + this.virEnvType + "_zoom1.png",
              false
            );
          }
        }
        //* with 2 zoom levels
        else if (virEnvLayers[this.virEnvType].zoomInLayer1) {
          if (
            // currentZoom < 17.2 &&
            currentZoom < virEnvLayers[this.virEnvType].zoomThreashold &&
            this.map.getStyle().sources.overlay.url !=
              "assets/vir_envs_layers/" + this.virEnvType + ".png"
          ) {
            this.updateMapStyleOverlayLayer(
              "assets/vir_envs_layers/" + this.virEnvType + ".png",
              false
            );
            // this.map.setZoom(virEnvLayers[this.virEnvType].zoom);
          } else if (
            // currentZoom > 17.5 &&
            currentZoom > virEnvLayers[this.virEnvType].zoomThreashold &&
            this.map.getStyle().sources.overlay.url !=
              "assets/vir_envs_layers/" + this.virEnvType + "_zoom1.png"
          ) {
            this.updateMapStyleOverlayLayer(
              "assets/vir_envs_layers/" + this.virEnvType + "_zoom1.png",
              false
            );
          }
        }
      }
    });

    /* (V.E.): to be able to reload marker when style is changed in realtime */
    this.map.on("style.load", () => {
    // console.log("🚀 ~ PlayingGamePage ~ this.map.on ~ style.load:");
    });
    /*  */

    this.map.on("click", (e) => {
      // console.log("🚀 ~ this.map.on map click~ e:", e.lngLat)
      this.onMapClick(e, "standard");
    });

    // Handle touchend event for tap detection for getting click events on mobile devices iPad, ..
    this.map.on("touchend", (e) => {
      // DrawControl_all may not be fully initialized yet (events property missing)
      // An uncaught exception here corrupts Mapbox's TouchZoomRotateHandler internal state,
      // causing the map to freeze on subsequent pinch gestures (iPad bug).
      try {
        const mode = this.DrawControl_all.getMode(); // returns current mode string
        // Only handle taps when one of the drawing tools is active
        if (
          mode === "draw_polygon" ||
          mode === "draw_line_string" ||
          mode === "draw_point"
        ) {
          this.onMapClick(e, "standard");
        }
      } catch (_) {}
    });

    this.map.on("rotate", () => {
      if (this.map.getLayer("viewDirectionTask")) {
        this.map.setLayoutProperty(
          "viewDirectionTask",
          "icon-rotate",
          this.directionBearing - this.map.getBearing()
        );
      }

      if (this.map.getLayer("viewDirectionClick")) {
        this.map.setLayoutProperty(
          "viewDirectionClick",
          "icon-rotate",
          this.clickDirection - this.map.getBearing()
        );
      }
    });

    // reset zoomtotaskmapmpoint if zoomend is a user event (and no animation event)
    this.map.on("zoomend", ({ originalEvent }) => {
      if (originalEvent) {
        this.isZoomedToTaskMapPoint = false;
      }
    });

    // (V.E.): the VE app resizes the map panel after a task has started (task's map size, map size slider),
    // so keep the whole env. map in view until the player moves the map
    if (this.isVirtualWorld) {
      // note: mapbox also passes the window resize event as originalEvent when the map panel (iframe) is resized
      this.map.on("movestart", ({ originalEvent }) => {
        if (originalEvent && originalEvent.type !== "resize") {
          this.autoFitVirEnvMap = false;
        }
      });
      this.mapResizeObserver = new ResizeObserver(() => {
        if (this.autoFitVirEnvMap) {
          this.fitVirEnvMap();
        }
      });
      this.mapResizeObserver.observe(this.mapContainer.nativeElement);
    }

    // ToDO: Device-orientation subscription (except with realworld game using web browser)
    // ToDo: test it
    if (!this.isVirtualWorld) {
      this.deviceOrientationSubscription =
        this.orientationService.orientationSubscription.subscribe(
          (heading: number) => {
            this.compassHeading = heading;
            this.targetHeading = 360 - (this.compassHeading - this.heading);
            this.indicatedDirection =
              this.compassHeading - this.directionBearing;
          }
        );
    } else {
      this.avatarOrientationSubscription =
        this.orientationService.avatarOrientationSubscription.subscribe(
          (avatarHeading: number) => {
            this.compassHeading = avatarHeading;
            this.targetHeading = 360 - (this.compassHeading - this.heading);
            this.indicatedDirection =
              this.compassHeading - this.directionBearing;
          }
        );
    }

    if (Capacitor.isNative) {
      /* To keep screen on */
      Plugins.CapacitorKeepScreenOn.enable();
    }

    // To disable map interations
    this.enableDisableMapInteraction(false);
    });
  }

  updateHeading(lastKnownPosition = this.avatarLastKnownPosition) {
    if (this.task && !PlayingGamePage.showSuccess) {
      if (this.task.answer.type == AnswerType.POSITION) {
        if (this.task.answer.mode == TaskMode.NAV_ARROW) {
          const destCoords = this.task.answer.position.geometry.coordinates;
          //To avoid error due to undefined arrowNextPoint.
          const bearing = this.helperService.bearing(
            lastKnownPosition.coords.latitude,
            lastKnownPosition.coords.longitude,
            this.arrowNextPoint ? this.arrowNextPoint[1] : destCoords[1],
            this.arrowNextPoint ? this.arrowNextPoint[0] : destCoords[0]
          );
          this.heading = bearing;
        }
      }
    }
  }

  /* (V.E.): to load view dir. marker after changing style */
  // ToDo: update it to include all markers and layers- maybe find a way to copy all layers form one ma style to another
  async updateMapStyleOverlayLayer(styleOverlayUrlPath, changeVirEnv) {
    let newStyle = this.map.getStyle();

    /* newStyle.sources.overlay.url =
      "assets/vir_envs_layers/" + this.virEnvType + ".png"; */

    if (changeVirEnv) {
      //* update layer dimensions
      newStyle.sources.overlay.coordinates =
        virEnvLayers[this.virEnvType].overlayCoords;
      //* update maxBounds
      this.map.setMaxBounds(virEnvLayers[this.virEnvType].bounds);
      //* update zoom level of the env.
      this.map.setZoom(virEnvLayers[this.virEnvType].zoom);
      //* update map center
      this.map.setCenter(virEnvLayers[this.virEnvType].center);
    }

    //* update layer image
    newStyle.sources.overlay.url = styleOverlayUrlPath;
    this.map.setStyle(newStyle);
  }

  /* To disable map interations until player press done */
  enableDisableMapInteraction(enable: boolean) {
    if (!enable) {
      this.map.scrollZoom.disable();
      this.map.boxZoom.disable();
      this.map.doubleClickZoom.disable();
      // disable map rotation using right click + drag
      this.map.dragRotate.disable();
      // disable map rotation using touch rotation gesture
      this.map.touchZoomRotate.disable();
      this.map.dragPan.disable();
      this.map.keyboard.disable();
      this.map.touchZoomRotate.disable();
    } else {
      this.map.scrollZoom.enable();
      this.map.boxZoom.enable();
      this.map.doubleClickZoom.enable();
      // disable map rotation using right click + drag
      this.map.dragRotate.enable();
      // disable map rotation using touch rotation gesture
      this.map.touchZoomRotate.enable();
      this.map.dragPan.enable();
      this.map.keyboard.enable();
      this.map.touchZoomRotate.enable();
    }
  }

  onMapClick(e, mapType) {
    // // console.log(e);

    /* Disable map click until player check 'share data box' and press done */
    if (!this.waitPlayersPanel) {
      let clickDirection;

      if (this.task.answer.type == AnswerType.MAP_POINT) {
        if (
          this.isZoomedToTaskMapPoint ||
          this.task.mapFeatures.zoombar != "task"
        ) {
          const pointFeature = this.helperService._toGeoJSONPoint(
            e.lngLat.lng,
            e.lngLat.lat
          );

          if (this.map.getSource("marker-point")) {
            this.map.getSource("marker-point").setData(pointFeature);
          } else {
            this.map.addSource("marker-point", {
              type: "geojson",
              data: pointFeature,
            });
          }

          if (!this.map.getLayer("marker-point")) {
            this.map.addLayer({
              id: "marker-point",
              type: "symbol",
              source: "marker-point",
              layout: {
                "icon-image": "marker-editor",
                "icon-size": 0.65,
                "icon-anchor": "bottom",
              },
            });
          }
        } else {
          this.isZoomedToTaskMapPoint = true;
          this.map.flyTo({
            center: [e.lngLat.lng, e.lngLat.lat],
            zoom: 18,
            // padding: {
            //   top: 80,
            //   bottom: 620,
            //   left: 40,
            //   right: 40
            // },
            // duration: 1000
          });
        }
      }

      if (this.task.answer.type == AnswerType.MAP_DIRECTION) {
        if (
          this.isZoomedToTaskMapPoint ||
          this.task.mapFeatures.zoombar != "task"
        ) {
          if (this.task.question.direction?.position) {
            this.clickDirection = this.helperService.bearing(
              this.task.question.direction.position.geometry.coordinates[1],
              this.task.question.direction.position.geometry.coordinates[0],
              e.lngLat.lat,
              e.lngLat.lng
            );
          } else {
            this.clickDirection = this.helperService.bearing(
              this.isVirtualWorld
                ? this.avatarLastKnownPosition.coords.latitude
                : this.lastKnownPosition.coords.latitude,
              this.isVirtualWorld
                ? this.avatarLastKnownPosition.coords.longitude
                : this.lastKnownPosition.coords.longitude,
              e.lngLat.lat,
              e.lngLat.lng
            );
          }
          clickDirection = this.clickDirection;
          if (!this.map.getLayer("viewDirectionClick")) {
            if (this.task.question.direction?.position) {
              this.map.addSource("viewDirectionClick", {
                type: "geojson",
                data: {
                  type: "Point",
                  coordinates:
                    this.task.question.direction.position.geometry.coordinates,
                },
              });
            } else {
              //* To view location marker and direction on map click
              this.map.addSource("viewDirectionClick", {
                type: "geojson",
                data: {
                  type: "Point",
                  coordinates: [
                    this.isVirtualWorld
                      ? this.avatarLastKnownPosition.coords.longitude
                      : this.lastKnownPosition.coords.longitude,
                    this.isVirtualWorld
                      ? this.avatarLastKnownPosition.coords.latitude
                      : this.lastKnownPosition.coords.latitude,
                  ],
                },
              });
            }
            this.map.addLayer({
              id: "viewDirectionClick",
              source: "viewDirectionClick",
              type: "symbol",
              layout: {
                "icon-image": "view-direction-task",
                "icon-size": 0.65,
                "icon-offset": [0, -8],
              },
            });
            if (this.map.getLayer("viewDirectionClickGeolocate")) {
              this.map.removeLayer("viewDirectionClickGeolocate");
              this.map.removeSource("viewDirectionClickGeolocate");
            } else {
              this.geolocateControl.setType(GeolocateType.None);
            }
          }
          this.map.setLayoutProperty(
            "viewDirectionClick",
            "icon-rotate",
            this.clickDirection - this.map.getBearing()
          );
        } else {
          this.isZoomedToTaskMapPoint = true;
          const center = this.task.question.direction?.position
            ? this.task.question.direction.position.geometry.coordinates
            : [
                this.isVirtualWorld
                  ? this.avatarLastKnownPosition.coords.longitude
                  : this.lastKnownPosition.coords.longitude,
                this.isVirtualWorld
                  ? this.avatarLastKnownPosition.coords.latitude
                  : this.lastKnownPosition.coords.latitude,
              ];
          this.map.flyTo({
            center,
            zoom: 18,
            // padding: {
            //   top: 80,
            //   bottom: 620,
            //   left: 40,
            //   right: 40
            // },
            // duration: 1000
          });
        }
      }

      // Free DRAW tasks persist the final drawing geometry on ON_OK_CLICKED
      // (answer.drawing, from DrawControl.getAll()). Logging every tap here
      // would also record vertices the player later edited or deleted, which
      // produced an inaccurate drawing in the dashboard, so skip it for DRAW.
      if (this.task.answer.type !== AnswerType.DRAW) {
        this.trackerService.addEvent({
          type: "ON_MAP_CLICKED",
          clickPosition: {
            latitude: e.lngLat.lat,
            longitude: e.lngLat.lng,
          },
          clickDirection,
          map: mapType,
          answer: this.feedbackControl.getMapClickAnswer(
            {
              selectedPhoto: this.selectedPhoto,
              isCorrectPhotoSelected: this.isCorrectPhotoSelected,
              selectedChoice: this.selectedChoice,
              isCorrectChoiceSelected: this.isCorrectChoiceSelected,
              photo: this.photo,
              photoURL: this.photoURL,
              directionBearing: this.directionBearing,
              compassHeading: this.compassHeading,
              clickDirection: this.clickDirection,
              numberInput: this.numberInput,
              textInput: this.textInput,
            },
            [e.lngLat.lng, e.lngLat.lat]
          ),
        });
      }
    }
  }

  calcBounds(task: any): mapboxgl.LngLatBounds {
    const bounds = new mapboxgl.LngLatBounds();

    if (task.answer.position) {
      try {
        bounds.extend(task.answer.position.geometry.coordinates);
      } catch (e) {}
    }

    if (task.question.geometry) {
      try {
        bounds.extend(bbox(task.question.geometry));
      } catch (e) {}
    }

    if (task.question.area) {
      try {
        bounds.extend(bbox(task.question.area));
      } catch (e) {}
    }

    if (task.question.direction) {
      try {
        bounds.extend(task.question.direction.position.geometry.coordinates);
      } catch (e) {}
    }

    if (
      task.mapFeatures?.landmarkFeatures &&
      task.mapFeatures?.landmarkFeatures.features.length > 0
    ) {
      try {
        bounds.extend(bbox(task.mapFeatures.landmarkFeatures));
      } catch (e) {}
    }

    if (
      this.task.answer.type == AnswerType.MAP_DIRECTION ||
      this.task.type == "theme-loc"
    ) {
      const position = point([
        this.isVirtualWorld
          ? this.avatarLastKnownPosition.coords.longitude
          : this.lastKnownPosition.coords.longitude,
        this.isVirtualWorld
          ? this.avatarLastKnownPosition.coords.latitude
          : this.lastKnownPosition.coords.latitude,
      ]);
      if (this.game.bbox?.features?.length > 0) {
        const bbox = this.game.bbox?.features[0];
        if (booleanWithin(position, bbox)) {
          try {
            bounds.extend(position);
          } catch (e) {}
        }
      }
    }

    return bounds;
  }

  zoomBounds() {
    let bounds = new mapboxgl.LngLatBounds();

    if (this.taskIndex != 0 && this.task.mapFeatures.zoombar == "true") {
      return;
    }

    if (
      this.task.mapFeatures.zoombar == "task" &&
      this.task.answer.mode != TaskMode.NAV_ARROW &&
      this.task.answer.mode != TaskMode.DIRECTION_ARROW
    ) {
      // zoom to task
      bounds = this.calcBounds(this.task);

      // include position into bounds (only if position is in bbox bounds)
      if (
        this.task.mapFeatures.position == "true" ||
        this.task.mapFeatures.direction == "true"
      ) {
        const position = point([
          this.isVirtualWorld
            ? this.avatarLastKnownPosition.coords.longitude
            : this.lastKnownPosition.coords.longitude,
          this.isVirtualWorld
            ? this.avatarLastKnownPosition.coords.latitude
            : this.lastKnownPosition.coords.latitude,
        ]);
        const bbox = this.game.bbox.features[0];

        if (this.game.bbox?.features?.length > 0) {
          if (booleanWithin(position, bbox)) {
            bounds.extend(position.geometry.coordinates);
          }
        } else {
          bounds.extend(position.geometry.coordinates);
        }
      }

      // use default bounds when there are no bounds to identify in task
      if (bounds.isEmpty()) {
        this.game.tasks.forEach((task) => {
          bounds = bounds.extend(this.calcBounds(task));
        });
      }
    } else if (this.game.bbox?.features?.length > 0) {
      const bboxBuffer = bbox(this.game.bbox);
      bounds = bounds.extend(bboxBuffer);
    } else if (this.task.question.area?.features?.length > 0) {
      const searchAreaBuffer = bbox(this.task.question.area);
      bounds = bounds.extend(searchAreaBuffer);
    } else {
      this.game.tasks.forEach((task) => {
        bounds = bounds.extend(this.calcBounds(task));
      });
    }

    const prom = new Promise((resolve, reject) => {
      this.map.once("moveend", () => resolve("ok"));

      if (!bounds.isEmpty()) {
        this.map.fitBounds(bounds, {
          padding: {
            top: 40,
            bottom: 400,
            left: 40,
            right: 40,
          },
          duration: 1000,
          maxZoom: 16,
        });
      } else {
        reject("bounds are empty");
      }
    });

    return prom;
  }

  zoomBbox() {
    if (this.game.bbox != undefined && this.game.bbox?.features?.length > 0) {
      const bboxBuffer = bbox(this.game.bbox);
      this.map.fitBounds(bboxBuffer, {
        padding: {
          top: 40,
          bottom: 400,
          left: 40,
          right: 40,
        },
      });
      this.isZoomedToTaskMapPoint = false;
    }
  }

  /* (V.E.): show the whole env. map when a task starts, whatever the size of the map panel */
  fitVirEnvMap() {
    const layer = virEnvLayers[this.virEnvType];
    if (!layer || layer.keepInitialView) {
      return;
    }

    // the map panel may have been resized (e.g. by the VE app) since the map was created
    this.map.resize();

    const imageBounds = new mapboxgl.LngLatBounds();
    layer.overlayCoords.forEach((coord) => imageBounds.extend(coord));

    // keep the image clear of the task card, which floats over the bottom of the map
    const mapRect = this.mapContainer.nativeElement.getBoundingClientRect();
    const card = this.panel?.nativeElement.querySelector(".task-control");
    const cardOverlap = card ? mapRect.bottom - card.getBoundingClientRect().top : 0;
    const bottom = Math.min(Math.max(cardOverlap, 0) + 20, mapRect.height / 2);

    // the env. maxBounds is too tight for narrow panels and would clamp the fit,
    // so fit without it and then widen it just enough to allow the fitted view
    this.map.setMaxBounds(null);
    this.map.fitBounds(imageBounds, {
      padding: { top: 20, right: 20, bottom, left: 20 },
      bearing: this.map.getBearing(),
      duration: 0,
    });
    const envBounds = new mapboxgl.LngLatBounds(layer.bounds[0], layer.bounds[1]);
    this.map.setMaxBounds(envBounds.extend(this.map.getBounds()));
  }

  async initGame() {
    /* multiplayer */
    if (this.isSingleMode) {
      this.task = this.game.tasks[this.taskIndex];
    } else {
      // add to a function
      this.game.tasks.forEach((task) => {
        switch (task.collaborationType) {
          case "1-1":
            task.answer = task.answer[this.playerNo - 1];
            task.question = task.question[this.playerNo - 1];
            break;
          case "sequential":
            task.answer = task.answer[0];
            task.question = task.question[0];
            break;
          case "freeChoice":
            // with free choice start with assigning each player answer/questoin
            // as in (1-1) to avoid adding else condition in the following code
            let tempAnswer = task.answer[this.playerNo - 1];
            let tempQuestion = task.question[this.playerNo - 1];

            /* Question types */
            if (task.question[0].allHaveSameInstruction) {
              tempQuestion.text = task.question[0].text;
            }
            if (task.question[0].allHaveSameAudio) {
              tempQuestion.audio = task.question[0].audio;
            }
            if (task.question[0].allHasSameMarkObj) {
              tempQuestion.geometry = task.question[0].geometry;
            }
            if (task.question[0].allHasSameInstPhoto) {
              tempQuestion.text = task.question[0].text;
              tempQuestion.photo = task.question[0].photo;
            }
            if (task.question[0].allHasSameMapMark) {
              tempQuestion.geometry = task.question[0].geometry;
            }
            if (task.question[0].allHasSameMarkObjMode) {
              tempQuestion.geometry = task.question[0].geometry;
            }
            if (task.question[0].allHasSamePhotoMarkObj) {
              tempQuestion.geometry = task.question[0].geometry;
              tempQuestion.photo = task.question[0].photo;
            }
            if (task.question[0].allHasSameViewDirec) {
              tempQuestion.direction = task.question[0].direction;
            }

            if (task.question[0].allHasSameDirMap) {
              tempQuestion.direction = task.question[0].direction;
            }

            if (task.question[0].allHasSamePhotoDirMap) {
              tempQuestion.direction = task.question[0].direction;
              tempQuestion.photo = task.question[0].photo;
            }
            if (task.question[0].allHasSamePhotoTask) {
              tempQuestion.photo = task.question[0].photo;
            }

            /* Answer types */
            if (task.answer[0].allHasSameDes) {
              tempAnswer.position = task.answer[0].position;
            }
            if (task.answer[0].allHaveSameMultiChoicePhoto) {
              tempAnswer.hints = task.answer[0].hints;
              tempAnswer.photos = task.answer[0].photos;
            }
            if (task.answer[0].allHaveSameMultiChoiceText) {
              tempAnswer.hints = task.answer[0].hints;
              tempAnswer.choices = task.answer[0].choices;
            }
            if (task.answer[0].allHaveSameCorrAnswer) {
              tempAnswer.number = task.answer[0].number;
            }
            if (task.answer[0].allHaveSameDirfeedback) {
              tempAnswer.hints[0] = task.answer[0].hints[0];
              tempAnswer.hints[1] = task.answer[0].hints[1];
              tempAnswer.hints[2] = task.answer[0].hints[2];
            }

            // assign temp answer/question to task
            task.answer = tempAnswer;
            task.question = tempQuestion;
            break;
        }
      });

      this.task = this.game.tasks[this.taskIndex];
    }

    this.trackerService.updateTaskNo(this.taskIndex + 1, this.task.category); // to update taskNo stored in waypoints
    this.feedbackControl.setTask(this.task);
    /* a resumed multiplayer game keeps the key it was given when joining */
    if (this.isRejoin && !this.isSingleMode && !this.playerKey) {
      const saved = await this.storage.get("savedTracksData");
      this.playerKey = saved?.s_playerInfo?.playerKey ?? null;
    }
    await this.trackerService.init(
      this.game._id,
      this.game.name,
      this.map,
      this.playersNames,
      this.isVirtualWorld,
      this.initialAvatarLoc,
      this.isSingleMode, // multiplayer - track
      this.numPlayers,
      this.playerNo,
      this.instructor, // Phase 3: single-player class plays only
      this.event, // Phase 3: single-player event plays only
      this.playerKey // multiplayer only
    );
  // console.log(this.game);

    /* if rejoin game using previous game session data, use sotred events and waypoints */
    if (!this.isRejoin) {
      /* add init game event */
      this.trackerService.addEvent({
        type: "INIT_GAME",
      });
    } else {
      /* retreive tasks events and waypoints */
      this.storage.get("savedTracksData").then((data) => {
        if (data) {
        // console.log("(play-game) s_events: ", data.s_events);

          if (data && data.s_events) {
            this.trackerService.setEvents(data.s_events);
          // console.log("(play-game) s_events[0]: ", data.s_events[0]);
            this.trackerService.setWaypoints(data.s_Waypoints);
          }
        }
      });
    }

    // For the admins' "Live plays" page; never waits and never fails the game.
    this.playSession.start({
      game: String(this.game._id),
      event: this.event,
      world: this.isVirtualWorld ? "virtual" : "real",
      mode: this.isSingleMode ? "single" : "multi",
      rejoin: !!this.isRejoin,
    });

    await this.initTask();

    if (this.game.bbox != undefined && this.game.bbox?.features?.length > 0) {
      const bboxBuffer = bbox(buffer(this.game.bbox, 0.5));
      // this.map.setMaxBounds(bboxBuffer)

      // you are leaving the game area warning
      if (this.game.geofence) {
      // console.log("creating the subscription");
        this.geolocationService
          .initGeofence(this.game.bbox.features[0])
          .subscribe((inGameBbox) => {
            this.geofenceAlert = !inGameBbox;
          });
        // subscribe to the direction the user has to go
        this.geolocationService.lastPointInBboxDirection.subscribe(
          (lastPointInBboxDirection) => {
            this.lastPointInBboxDirection = lastPointInBboxDirection;
          }
        );
      }

      if (
        this.game.mapSectionVisible === true ||
        this.game.mapSectionVisible == undefined
      ) {
        this.map.addSource("bbox", {
          type: "geojson",
          data: this.game.bbox,
        });

        this.map.addLayer({
          id: "bbox",
          type: "line",
          source: "bbox",
          filter: ["all", ["==", ["geometry-type"], "Polygon"]],
          paint: {
            "line-color": getComputedStyle(
              document.documentElement
            ).getPropertyValue("--ion-color-warning"),
            "line-opacity": 0.5,
            "line-width": 10,
            "line-dasharray": [2, 1],
          },
        });
      }
    }
  }

  async initTask() {
    this.stopExplorationTimer();
    const initialization = this.taskInitialization;
    this.panelMinimized = false;
    const taskAtStart = this.task;
    const taskEnvType = this.task.virEnvType ?? this.game.virEnvType ?? this.virEnvType;
    const environmentHasFloors = this.hasBuildingFloors(taskEnvType);
    const isBuildingTask = !!this.task.isVEBuilding && environmentHasFloors;
    const requestedFloor = this.task.initialFloor && this.task.initialFloor !== "Select floor"
      ? this.task.initialFloor : this.task.floor;
    const buildingFloor = environmentHasFloors
      ? this.getBuildingFloor(taskEnvType, requestedFloor) : undefined;

    if (this.isVirtualWorld && taskEnvType !== this.virEnvType) {
      this.virEnvType = taskEnvType;
      this.updateMapStyleOverlayLayer(
        "assets/vir_envs_layers/" + taskEnvType +
          (buildingFloor ? "_" + buildingFloor.tag : "") + ".png",
        true
      );
    }
    if (this.task.isVEBuilding && !isBuildingTask) {
      console.warn(`Task ${this.task.id} is marked as a building task, but ${taskEnvType} has no floors.`);
    }

    // // console.log("Current task: ", this.task);

    this.trackerService.setTask(this.task);
    // this.feedbackControl.setTask(this.task);

    this.trackerService.addEvent({
      type: "INIT_TASK",
    });

    // Get flag next point and disance from VE app (only for nav-arrow tasks in VE games)
    // TODO: check if it will work on all envs as well
    if(this.task.type == "nav-arrow" && isBuildingTask){
      this.socketService.socket.on("set next arrow point and distance", (data) => {
        const distance = parseVirtualWorldNumber(data?.distance);
        const x = parseVirtualWorldNumber(data?.x);
        const z = parseVirtualWorldNumber(data?.z);
        if (distance === null || x === null || z === null) {
          return;
        }
        this.targetDistance = distance;
        this.arrowNextPoint = [x / 111000, z / 112000];

        // Update arrow heading of first and other tasks
        if (this.previousTaskAvatarLastKnownPosition && !this.avatarLastKnownPosition) {
          this.updateHeading(this.previousTaskAvatarLastKnownPosition); // To update arrow heading for tasks except the first one
        } else if(this.avatarLastKnownPosition){
          this.updateHeading(); // To update arrow heading for first task
        }
        });
    }

    /* set avatar initial position */
    // ToAnswer: can floor task be set without initialposition???
    if (this.isVirtualWorld) {
      // Note: (avatarLastKnownHeight) is to make solve the issue when user press next button bfore making any movement in the VE app
      if(isBuildingTask){
        if((this.taskIndex==0 || this.task?.initialFloor || !this.avatarLastKnownHeight) ){
          // update floor height
          this.floorHeight = buildingFloor.height;
          // update map layer for buidong envs
          this.veBuildingUtilService.updateMapLayer(this.map, taskEnvType, buildingFloor.tag);
        }
      } else {
        // for non-building virtual environments
        this.floorHeight = 100;
      }
      
      // console.log("🚀 ~ initTask ~ socketService:");
      // if (this.task.question.initialAvatarPosition != undefined || this.task.virEnvType != undefined) {

      //* To overcome the issue where app waits for initial avatar point from VE app. https://github.com/origami-team/geogami-virtual-environment-dev/issues/59
      //* 1. whether task has initial pos. (no need for it)
      //* 2. whether there is a position stored from previous task, if not use default from virEnvLayer.ts
      if (this.task.answer.type == AnswerType.MAP_DIRECTION) {
        if (this.task.question.initialAvatarPosition) {
          this.avatarLastKnownPosition = new AvatarPosition(
            0,
            new Coords(
              this.task.question.initialAvatarPosition.position.geometry.coordinates[1],
              this.task.question.initialAvatarPosition.position.geometry.coordinates[0]
            )
          );
        } else {
          this.avatarLastKnownPosition = new AvatarPosition(
            0,
            this.previousTaskAvatarLastKnownPosition
              ? new Coords(
                  this.previousTaskAvatarLastKnownPosition.coords.latitude,
                  this.previousTaskAvatarLastKnownPosition.coords.longitude
                )
              : new Coords(
                  virEnvLayers[this.virEnvType].initialPosition.lat,
                  virEnvLayers[this.virEnvType].initialPosition.lng
                )
          );
        }
      }

      //* Note: setTimeout is important to resolve the issue of not showing vir. env. of last joined player in multi-player game
      // send needed attributes to the VE app without condition
      // Still need some test to check if it works for all tasks
        setTimeout(() => {
          if (this.task !== taskAtStart) return;
          this.socketService.socket.emit("deliverInitialAvatarPositionByGeoApp", {
            initialPosition: this.setAvatarInitialPosition(),
            initialRotation: this.setAvatarInitialRotation(),        
            virEnvType: this.task.virEnvType ?? this.game.virEnvType,         // in old games, vir. env. type is not included within each task.
            avatarSpeed: this.task.settings.avatarSpeed ?? 5,
            cameraFarClipPlane: parseCameraFarClipPlane(this.task.settings.cameraFarClipPlane) ?? 0,
            disableAvatarRotation: this.task.settings.disableAvatarRotation ?? false, 
            showEnvSettings: this.task.settings.showEnvSettings ?? false,      // if `showEnvSettings` is undefined use default value `true`
            showPathVisualization: this.task.settings.showPathVisualization ?? undefined,      // if `ShowPathVisualization` is undefined never send it
            mapSize: this.task.settings.mapSize ? parseInt(this.task.settings.mapSize) : 3 ,      // if `mapSize` is undefined send default value `3`
            initialAvatarHeight: this.setAvatarInitialHeight(),

            arrowDestination:
                this.task.type == "nav-arrow" && isBuildingTask
                  ? [
                      this.task.answer.position.geometry.coordinates[0] *
                        111000,
                      this.task.answer.position.geometry.coordinates[1] *
                        112000,
                        this.getBuildingFloor(taskEnvType, this.task.floor).height,
                    ]
                  : undefined,
            excludedObjectsNames: this.task?.excludedObjectsNames.length>0 ? this.task?.excludedObjectsNames : undefined,
          });
        }, 1000);

    }

    if (this.task.settings?.accuracy) {
      PlayingGamePage.triggerTreshold = this.task.settings.accuracy;
    } else {
      PlayingGamePage.triggerTreshold = 10;
    }

    if (this.map.getLayer("marker-point")) {
      this.map.removeLayer("marker-point");
    }

    if (this.map.getSource("marker-point")) {
      this.map.removeSource("marker-point");
    }

    if (this.map.getLayer("viewDirectionTask")) {
      this.map.removeLayer("viewDirectionTask");
      this.map.removeSource("viewDirectionTask");
    }

    if (this.map.getLayer("viewDirectionClick")) {
      this.map.removeLayer("viewDirectionClick");
      this.map.removeSource("viewDirectionClick");
    }

    if (this.map.getLayer("viewDirectionClickGeolocate")) {
      this.map.removeLayer("viewDirectionClickGeolocate");
      this.map.removeSource("viewDirectionClickGeolocate");
    }

    // check if the task before the last task was a drawing task
    // and if the drawing should be kept for the previous task
    // remove it then now
    const prevTask =
      this.taskIndex - 2 >= 0 ? this.game.tasks[this.taskIndex - 2] : undefined;
    if (prevTask) {
      if (
        prevTask.answer.type === AnswerType.DRAW &&
        prevTask.settings.keepDrawing === "next"
      ) {
        this.landmarkControl.removeDrawing();
      }
    }

    if (this.map.hasControl(this.DrawControl)) {
      this.map.removeControl(this.DrawControl);
    }

    this.map.setPitch(0);
    this.map.rotateTo(0);

    this.photo = "";
    this.photoURL = "";
    this.clickDirection = null;
    this.directionBearing = this.task.question.direction?.bearing ?? 0;

    this.numberInput = undefined;
    this.textInput = undefined;

    this.isZoomedToTaskMapPoint = false;

    if (this.waypointMarker) {
      if (this.game.tasks[this.taskIndex - 1]?.settings?.keepMarker) {
        const el = document.createElement("div");
        el.className = "waypoint-marker-disabled";

        new mapboxgl.Marker(el, {
          anchor: "bottom",
          offset: [15, 0],
        })
          .setLngLat(
            this.game.tasks[this.taskIndex - 1].answer.position.geometry
              .coordinates
          )
          .addTo(this.map);

        // create a duplicate marker for the swipe map
        if(["sat-swipe","blank-swipe"].some(v => v === this.task.mapFeatures.material)){
          const elDuplicate = document.createElement("div");
          elDuplicate.className = "waypoint-marker-disabled";
  
          this.waypointMarkerDuplicate = new mapboxgl.Marker(elDuplicate, {
            anchor: "bottom",
            offset: [15, 0],
          }).setLngLat(
            this.game.tasks[this.taskIndex - 1].answer.position.geometry
              .coordinates
          );
  
          this.layerControl.passMarkers({
            waypointMarkerDuplicate: this.waypointMarkerDuplicate,
          });
        }
      }
      this.removeTargetMarker();
      this.waypointMarkerDuplicate?.remove();
      this.waypointMarkerDuplicate = null;
    }

    await this._initMapFeatures();
    this.landmarkControl.removeQT();
    this.landmarkControl.removeSearchArea();

    if (!this.isVirtualWorld) {
      try {
        await this.zoomBounds();
      } catch (e) {
      // console.log(e);
      }
    } else {
      this.autoFitVirEnvMap = true;
      this.fitVirEnvMap();
    }

    if (
      this.task.answer.type == AnswerType.POSITION &&
      this.task.answer.mode != TaskMode.NAV_ARROW
    ) {
      if (this.task.answer.position != null && this.task.settings.showMarker) {
        this.createTargetMarker();
        // create a duplicate marker for the swipe map
        if(["sat-swipe","blank-swipe"].some(v => v === this.task.mapFeatures.material)){
          const elDuplicate = document.createElement("div");
          elDuplicate.className = "waypoint-marker";
  
          this.waypointMarkerDuplicate = new mapboxgl.Marker(elDuplicate, {
            anchor: "bottom",
            offset: [15, 0],
          }).setLngLat(this.task.answer.position.geometry.coordinates);
  
          this.layerControl.passMarkers({
            waypointMarker: this.waypointMarkerDuplicate,
          });
        }
      }
    }

    // TODO: remove excluded games after finishing the study
    if (this.task.question.type == QuestionType.MAP_DIRECTION_MARKER && (this.game.name != "Test-WebGL-Yousef" && this.game.name != "Bibek's study")) {
      this.map.addSource("viewDirectionTask", {
        type: "geojson",
        data: this.task.question.direction.position.geometry,
      });
      this.map.addLayer({
        id: "viewDirectionTask",
        source: "viewDirectionTask",
        type: "symbol",
        layout: {
          "icon-image": "view-direction-task",
          "icon-size": 0.65,
          "icon-offset": [0, -8],
          "icon-rotate": this.directionBearing - this.map.getBearing(),
        },
      });
    }

    if (this.task.answer.type == AnswerType.MAP_DIRECTION) {
      if (this.task.question.direction?.position) {
        this.map.addSource("viewDirectionClickGeolocate", {
          type: "geojson",
          data: this.task.question.direction.position.geometry,
        });
        this.map.addLayer({
          id: "viewDirectionClickGeolocate",
          source: "viewDirectionClickGeolocate",
          type: "symbol",
          layout: {
            "icon-image": "view-direction-click-geolocate",
            "icon-size": 0.4,
            "icon-offset": [0, 0],
          },
        });
      } else {
        this.geolocateControl.setType(GeolocateType.Continuous);
      }
    }

    if (
      (this.task.question.type == QuestionType.MAP_FEATURE ||
        this.task.question.type == QuestionType.MAP_FEATURE_FREE) &&
      this.task.answer.mode != TaskMode.NO_FEATURE
    ) {
      this.landmarkControl.setQTLandmark(this.task.question.geometry);
    }

    if (this.task.question.area?.features?.length > 0) {
      this.task.question.text +=
        " " + this.translate.instant("PlayGame.searchOutlinedArea");
      this.landmarkControl.setSearchArea(this.task.question.area);
    }

    if (this.task.answer.type == AnswerType.DRAW) {
    // console.log(" tasks info: ", this.task);
      if (
        this.task.settings.drawPointOnly !== undefined &&
        this.task.settings.drawPointOnly
      ) {
        this.DrawControl = this.DrawControl_point;
      } else {
        this.DrawControl = this.DrawControl_all;
      }
      this.map.addControl(this.DrawControl, "top-left");
    }

    // VR world (calcualte initial distance to target in nav-arrow tasks)
    if (this.isVirtualWorld && this.task.answer.mode == TaskMode.NAV_ARROW) {
      // TODO: only for nav-arrow tasks in VE use nearest point to target and check if nearset point is final destination 
      const waypoint = this.task.answer.position.geometry.coordinates;
      // This should prevent updating disance twice as in VE we are getting distance from VE app see `updateAvatarPosition` event
      if(!this.task?.isVEBuilding || !this.hasBuildingFloors(this.task.virEnvType ?? this.virEnvType)){
        this.targetDistance = this.calculateDistanceToTarget(waypoint);
      }

      // To avoid undefined avatarLastKnownPosition error
      if (this.avatarLastKnownPosition){
        this.UpdateInitialArrowDirection(); // To update iniatl arrow direction
      }
    }

    if (this.task === taskAtStart && this.taskInitialization === initialization) {
      this.startExplorationTimer();
    }
    this.changeDetectorRef.detectChanges();
  }

  private startExplorationTimer(): void {
    if (this.task.type !== "nav-exploration") return;
    const taskAtStart = this.task;
    const initialization = this.taskInitialization;
    this.explorationTimer.start(
      Number(this.task.settings.durationSeconds),
      () => this.changeDetectorRef.detectChanges(),
      () => {
        if (this.task !== taskAtStart || PlayingGamePage.showSuccess) return;
        this.cancelPinDialog();
        this.trackerService.addEvent({ type: "EXPLORATION_COMPLETED" });
        this.showExplorationTimeOver = true;
        this.changeDetectorRef.detectChanges();
        this.explorationTransition = setTimeout(() => {
          this.explorationTransition = undefined;
          if (this.task !== taskAtStart || this.taskInitialization !== initialization ||
              PlayingGamePage.showSuccess) return;
          this.nextTask();
          this.changeDetectorRef.detectChanges();
        }, 3000);
      }
    );
  }

  private stopExplorationTimer(): void {
    this.taskInitialization++;
    this.explorationTimer.stop();
    clearTimeout(this.explorationTransition);
    this.explorationTransition = undefined;
    this.showExplorationTimeOver = false;
  }

  confirmNavWithPin(action: 'next' | 'previous') {
    if (!this.game.skipTaskPin) {
      action === 'next' ? this.nextTask() : this.previousTask();
      return;
    }
    this.pendingNavAction = action;
    this.pinInputValue = '';
    this.skipCount = 1;
    this.showPinDialog = true;
  }

  get maxSkipCount(): number {
    if (!this.game?.tasks) return 1;
    if (this.pendingNavAction === 'next') {
      return Math.max(1, this.game.tasks.length - 1 - this.taskIndex);
    }
    return Math.max(1, this.taskIndex);
  }

  cancelPinDialog() {
    this.showPinDialog = false;
    this.pendingNavAction = null;
  }

  executePinConfirm() {
    if (this.pinInputValue !== this.game.skipTaskPin) {
      this.toastController.create({
        message: this.translate.instant('PlayGame.pinDialogWrong'),
        duration: 2000,
        color: 'danger',
      }).then(toast => toast.present());
      return;
    }
    this.showPinDialog = false;
    const action = this.pendingNavAction;
    this.pendingNavAction = null;
    this.executeNavigation(action, this.skipCount);
  }

  executeNavigation(action: 'next' | 'previous', count: number) {
    this.stopExplorationTimer();
    if (count === 1) {
      action === 'next' ? this.nextTask() : this.previousTask();
      return;
    }
    if (action === 'next') {
      const newIndex = this.taskIndex + count;
      if (newIndex >= this.game.tasks.length) {
        this.taskIndex = this.game.tasks.length - 1;
        this.nextTask();
      } else {
        this.taskIndex = newIndex;
        this.task = this.game.tasks[this.taskIndex];
        this.feedbackControl.setTask(this.task);
        this.initTask();
      }
    } else {
      this.taskIndex = Math.max(0, this.taskIndex - count);
      this.task = this.game.tasks[this.taskIndex];
      this.feedbackControl.setTask(this.task);
      if (this.isVirtualWorld) this.avatarLastKnownPosition = undefined;
      this.initTask();
    }
  }

  nextTask() {
    //* The game is over: the task panel and nav buttons stay on screen behind
    //* the success card, and feedback timers may still fire. Running the
    //* end-of-game step again would upload the same play a second time.
    if (PlayingGamePage.showSuccess) return;
    this.stopExplorationTimer();
    // Keep track on map impl.
    // Check if the previous task has track feature and check
    // if it has keep feature `next`, to delete the track before viweing next game
    const prevNavTask =
      this.taskIndex - 1 >= 0 ? this.game.tasks[this.taskIndex - 1] : undefined;
    if (prevNavTask) {
      if (
        [AnswerType.POSITION, AnswerType.EXPLORATION].includes(prevNavTask.answer.type) &&
        prevNavTask.mapFeatures.keepTrack === "next"
      ) {
        this.trackControl.removeTemporaryTrack(this.taskIndex - 1);
      }
    }
    // check if current task has `track feature` and whether its keep feature `next` or `all` to keep the route
    if ([AnswerType.POSITION, AnswerType.EXPLORATION].includes(this.task.answer.type)) {
      if (this.task.mapFeatures.keepTrack === "all") {
        this.trackControl.addPermanentTrack(this.taskIndex);
      } else if (this.task.mapFeatures.keepTrack === "next") {
        this.trackControl.addTemporaryTrack(this.taskIndex);
      }
    }

    // this.feedbackControl.dismissFeedback();
    // increase task index to show next task
    this.taskIndex++;
    //* check if this is last task that player skipped
    if (this.taskIndex > this.game.tasks.length - 1) {
      if (!this.isSingleMode) {
        /* multiplayer */
        /* change player status in socket server to finished tasks */
        this.socketService.socket.emit(
          "changePlayerConnectionStauts",
          "finished tasks"
        );
        /* remove stored player info used to rejoin */
        this.storage.remove("savedTracksData");
      }

      PlayingGamePage.showSuccess = true;

      // To disable map interations
      this.enableDisableMapInteraction(false);

      this.trackerService.addEvent({
        type: "FINISHED_GAME",
      });

      // "Live plays": the play is finished; its track is saved only with consent
      this.playSession.end("finished");
      this.playSession.uploadExpected(!!this.shareDataBox);

      // store collected data in database only when user agree in the begining of the game
      if (this.shareDataBox) {
        if (this.isSingleMode) {
          const upload = this.trackerService.uploadTrack();
          this.playSession.watchUpload(upload);
          upload.then((res) => {
            if (res.status == 201) {
              this.uploadDone = true;
            // console.log("res (single)", res);
            }
          });
        } else {
          /* Multiplayer */
          /* Request game track status from socket server
           * check wether game track is already stored by one of the players */
          this.socketService.socket.emit(
            "checkGameStatus",
            this.gameCode,  // here gameCode is teacher-code
            (response) => {
              this.trackDataStatus = response.trackDataStatus;

              // if game track not stored yet
              if (!this.trackDataStatus.status) {
                /* store multiplayer tracks on server */
                const upload = this.trackerService.uploadTrack();
                this.playSession.watchUpload(upload);
                upload.then((res) => {
                  if (res.status == 201) {
                    this.uploadDone = true;
                    // // console.log("game id (multi)", res.body["content"]._id);
                    this.storedGameTrack_id = res.body["content"]._id;
                    /* Update game track staus in socket server */
                    this.socketService.socket.emit("updateGameTrackStauts", {
                      roomName: this.gameCode,
                      storedTrack_id: this.storedGameTrack_id,
                      playerKey: this.playerKey, // the server only listens to the group's players
                    });
                  }
                });
              } else {
                // if game is aready stored
                // console.log("game track already stored: ", this.trackDataStatus)

                /* update stored multiplayer tracks on server*/
                const upload = this.trackerService
                  .uploadTrack(true, this.trackDataStatus.track_id);
                this.playSession.watchUpload(upload);
                upload
                  .then((res) => {
                    if (res.status == 201) {
                      this.uploadDone = true;
                    // console.log("game id (multi)", res.body["content"]._id);
                      this.storedGameTrack_id = res.body["content"]._id;
                    }
                  });
              }
              // VE-multi (disconnect socket connection when tasks are done and result data is stored)
              this.socketService.closeVEGame();
            }
          );
        }
      } else {
        // Before closing the webGL frame, remove avatar object from other connected players
        if ( this.isVirtualWorld && !this.isSingleMode) {
          this.socketService.socket.emit("removeOwnAvatar", {
            playerName: this.playersNames[0],
          });
        }
      }

      if (Capacitor.isNative) {
        Plugins.Haptics.vibrate();
        Plugins.CapacitorKeepScreenOn.disable();
      }

      return;
    }

    this.task = this.game.tasks[this.taskIndex];

    //* Pause waypoint recording until the avatar has been teleported to the new
    //* task's initial position. Otherwise positions still reporting the previous
    //* task's last location would be stored under the new task number, which
    //* shifts the start of the next task's trajectory.
    if (this.isVirtualWorld) {
      this.isAwaitingTeleportPosition = true;
      this.trackerService.pauseWaypointRecording();
    }

    this.trackerService.updateTaskNo(this.taskIndex + 1, this.task.category); // to update taskNo stored in waypoints
    this.feedbackControl.setTask(this.task);

    //* To avoid using avataLastKnownPosition when changing game task while Vir App not working temporarily
    // change it only when avatarLastKnownPosition is not undefined
    if (this.isVirtualWorld && this.avatarLastKnownPosition) {
      this.previousTaskAvatarLastKnownPosition = this.avatarLastKnownPosition;
      this.previousTaskAvatarHeading = this.compassHeading;
      this.avatarLastKnownPosition = undefined;
    }

    this.initTask();
  }

  previousTask() {
    //* Going back from the finished state would let the next "next" finish
    //* (and upload) the game again.
    if (PlayingGamePage.showSuccess) return;
    if (this.taskIndex > 0) {
      this.stopExplorationTimer();
      this.taskIndex--;
      /**
    if (this.taskIndex > 1) {
      PlayingGamePage.showSuccess = true;
      this.trackerService.addEvent({
        type: 'FINISHED_GAME',
      });
      this.trackerService.uploadTrack().then((res) => {
        if (res.status == 201) {
          this.uploadDone = true;
        }
      });
      if (Capacitor.isNative) {
        Plugins.Haptics.vibrate();
        Plugins.CapacitorKeepScreenOn.disable();
      }

      return;
    }
    */

      this.task = this.game.tasks[this.taskIndex];
      this.feedbackControl.setTask(this.task);

      //* To avoid using avataLastKnownPosition when changing game task while Vir App not working temporarily
      if (this.isVirtualWorld) {
        this.avatarLastKnownPosition = undefined;
      }

      this.initTask();
    }
  }

  async onMultipleChoicePhotoSelected(item, event) {
    this.selectedPhoto = item;
    this.isCorrectPhotoSelected = item.key === "0";

    Array.from(document.getElementsByClassName("multiple-choize-img")).forEach(
      (elem) => {
        elem.classList.remove("selected");
      }
    );
    event.target.classList.add("selected");

    this.trackerService.addEvent({
      type: "PHOTO_SELECTED",
      answer: {
        photo: item.value,
        correct: this.isCorrectPhotoSelected,
      },
    });
  }

  onMultipleChoiceSelected(item, event) {
    this.selectedChoice = item;
    this.isCorrectChoiceSelected = item.key === "0";

    Array.from(document.getElementsByClassName("choice")).forEach((elem) => {
      elem.classList.remove("selected");
    });
    event.target.classList.add("selected");

    this.trackerService.addEvent({
      type: "MULTIPLE_CHOICE_SELECTED",
      answer: {
        item: item.value,
        correct: this.isCorrectChoiceSelected,
      },
    });
  }

  async onOkClicked() {
    const isCorrect = true;
    const answer: any = {};

    if (
      this.task.type == "nav-flag" &&
      this.task.settings.confirmation &&
      this.task.mapFeatures.zoombar == "task" &&
      !this.isZoomedToTaskMapPoint
    ) {
      this.isZoomedToTaskMapPoint = true;
      this.map.flyTo({
        center: this.task.answer.position.geometry.coordinates,
        zoom: 18,
        // padding: {
        //   top: 80,
        //   bottom: 620,
        //   left: 40,
        //   right: 40
        // },
        // duration: 1000
      });
      this.showCorrectPositionModal = true;
      setTimeout(() => {
        this.showCorrectPositionModal = false;
      }, 2000);
      return;
    }

    if (
      this.task.type == "theme-direction" &&
      this.task.answer.type == AnswerType.DIRECTION &&
      this.task.settings.confirmation &&
      this.task.mapFeatures.zoombar == "task" &&
      !this.isZoomedToTaskMapPoint
    ) {
      this.isZoomedToTaskMapPoint = true;
      this.map.flyTo({
        center: this.task.question.direction.position.geometry.coordinates,
        zoom: 18,
        // padding: {
        //   top: 80,
        //   bottom: 620,
        //   left: 40,
        //   right: 40
        // },
        // duration: 1000
      });
      this.showCorrectPositionModal = true;
      setTimeout(() => {
        this.showCorrectPositionModal = false;
      }, 2000);
      return;
    }

    let draw = undefined;
    if (this.task.answer.type == AnswerType.DRAW) {
      draw = this.DrawControl.getAll();

      if (draw.features?.length === 0) {
        const toast = await this.toastController.create({
          message: this.translate.instant("Feedback.enterAnswer"),
          color: "dark",
          duration: 2000,
        });
        toast.present();
      } else {
        if (this.task.settings.keepDrawing === "all") {
          this.landmarkControl.addPermanentDrawing(
            this.DrawControl.getAll(),
            this.taskIndex
          );
        } else if (this.task.settings.keepDrawing === "next") {
          this.landmarkControl.addTemporaryDrawing(this.DrawControl.getAll());
        }
      }
    }

    await this.feedbackControl.setAnswer({
      selectedPhoto: this.selectedPhoto,
      isCorrectPhotoSelected: this.isCorrectPhotoSelected,
      selectedChoice: this.selectedChoice,
      isCorrectChoiceSelected: this.isCorrectChoiceSelected,
      photo: this.photo,
      photoURL: this.photoURL,
      directionBearing: this.directionBearing,
      compassHeading: this.compassHeading,
      clickDirection: this.clickDirection,
      numberInput: this.numberInput,
      textInput: this.textInput,
      draw,
    });

    if (
      this.task.category == "info" ||
      (this.task.answer.type == AnswerType.DRAW &&
        this.DrawControl.getAll().features?.length > 0)
    ) {
      this.nextTask();
    }

    this.changeDetectorRef.detectChanges();
  }

  calculateDistanceToTarget(waypoint): number {
    // In case nav with arrow is first task or nerver moved in VE app
    // consider default env avatar position as last known position
    if (this.isVirtualWorld && !this.avatarLastKnownPosition) {
      this.avatarLastKnownPosition = new AvatarPosition(
        0,
        new Coords(
          virEnvLayers[this.virEnvType].initialPosition.lat,
          virEnvLayers[this.virEnvType].initialPosition.lng
        )
      );
    }

    return this.helperService.getDistanceFromLatLonInM(
      waypoint[1],
      waypoint[0],
      this.isVirtualWorld
        ? this.avatarLastKnownPosition.coords.latitude
        : this.lastKnownPosition.coords.latitude,
      this.isVirtualWorld
        ? this.avatarLastKnownPosition.coords.longitude
        : this.lastKnownPosition.coords.longitude
    );
  }

  UpdateInitialArrowDirection() {
    const destCoords = this.task.answer.position.geometry.coordinates;
    const bearing = this.helperService.bearing(
      this.avatarLastKnownPosition.coords.latitude,
      this.avatarLastKnownPosition.coords.longitude,
      destCoords[1],
      destCoords[0]
    );

    this.targetHeading = 360 - (this.compassHeading - bearing);
  }

  // Hidden for now: set to true to show "Copy diagnostic details" on the end-of-game card again.
  showDiagnosticsButton = false;

  // For problem reports: the play id, game and build, without the player's name.
  async copyDiagnostics() {
    try {
      const tasksCount = this.game?.tasks?.length;
      const text = this.playSession.diagnostics({
        gameId: this.game?._id != null ? String(this.game._id) : undefined,
        gameName: this.game?.name,
        world: this.isVirtualWorld ? "virtual" : "real",
        mode: this.isSingleMode ? "single" : "multi",
        taskNo: tasksCount ? Math.min(this.taskIndex + 1, tasksCount) : undefined,
        tasksCount,
      });
      await Plugins.Clipboard.write({ string: text });
      this.utilService.showToast(this.translate.instant("PlayGame.diagnosticsCopied"), "success", 2000);
    } catch {
      this.utilService.showToast(this.translate.instant("PlayGame.diagnosticsCopyFailed"), "warning", 3000);
    }
  }

  navigateHome() {
    this.stopExplorationTimer();
    if (!this.isVirtualWorld) {
      this.positionSubscription.unsubscribe();
      this.deviceOrientationSubscription.unsubscribe();
    } else {
      // Ask the page hosting the WebGL frame (playing-virenv) to close it directly;
      // the socket round-trip below is lost if a socket reconnected during the game.
      if (window.top !== window.self) {
        window.top.postMessage({ type: VE_CLOSE_FRAME_MESSAGE }, "*");
      }

      // Ve-multi and single player (disconnect socket connection when done btn is pressed) - to make sure vr app is closed before disconnecting socket connection
      this.socketService.closeVEGame();
      // disconnect when user navigate home
      this.disconnectSocketIO();

      this.avatarPositionSubscription.unsubscribe();
      this.avatarOrientationSubscription.unsubscribe();
    }

    this.geolocationService.clear();

    /* condition to refrain clear track service in multiplayer mode while waiting for other players */
    if (this.isSingleMode || (!this.isSingleMode && !this.waitPlayersPanel)) {
      this.trackerService.clear();
    }

    this.rotationControl.remove();
    this.viewDirectionControl.remove();
    this.landmarkControl.remove();

    // Execute only with real world games
    if (!this.isVirtualWorld) {
      this.streetSectionControl.remove();
    }

    this.layerControl.remove();
    this.trackControl.remove();
    this.geolocateControl.remove();
    this.panControl.remove();
    this.maskControl.remove();

    this.feedbackControl.remove();

    // clear() is platform-safe, so the web sensor listeners get removed too
    this.orientationService.clear();

    this.map.remove();
    this.navCtrl.navigateRoot("/");
  }

  togglePanel() {
    this.panelMinimized = !this.panelMinimized;
  }

  async capturePhoto() {
    this.photo = "";
    this.photoURL = "";

    const image = await Plugins.Camera.getPhoto({
      quality: 50,
      allowEditing: false,
      resultType: CameraResultType.Uri,
      source: CameraSource.Camera,
      width: 500,
    });

    this.photo = this.sanitizer.bypassSecurityTrustResourceUrl(image.webPath);

    this.uploading = true;

    const blob = await fetch(image.webPath).then((r) => r.blob());
    const formData = new FormData();
    formData.append("file", blob);

    const options = {
      method: "POST",
      body: formData,
    };

    // Upload photo to server
    const postResponse = await fetch(
      `${environment.apiURL}/file/upload`,
      options
    );

    if (!postResponse.ok) {
      throw Error("File upload failed");
    }
    this.uploading = false;

    const postResponseText = await postResponse.json();
    const filename = postResponseText.filename;
    this.photo = `${environment.apiURL}/file/image/${filename}`;
    this.changeDetectorRef.detectChanges();
  }

  toggleRotate() {
    this.rotationControl.toggle();
  }

  toggleSat() {
    this.layerControl.toggleSat();
  }

  toggle3D() {
    this.layerControl.toggle3D();
  }

  toggleDirection() {
    this.viewDirectionControl.toggle();
  }

  toggleGeolocate() {
    if (this.geolocateButton) {
      this.geolocateControl.toggle();
      this.geolocateButton = false;

      setTimeout(() => {
        this.geolocateControl.toggle();
      }, 2000);

      setTimeout(() => {
        this.geolocateButton = true;
      }, 20000);
    }
  }

  toggleSatellite() {
    let currentMapStyle = this.map.getStyle();
    let normalLayerPath = "assets/vir_envs_layers/" + this.virEnvType + ".png";
    let satelliteLayerPath =
      "assets/vir_envs_layers/" + this.virEnvType + "_satellite.png";

    if (currentMapStyle.sources.overlay.url == normalLayerPath) {
      //* update layer image
      this.updateMapStyleOverlayLayer(satelliteLayerPath, false);
    } else {
      //* update layer image
      this.updateMapStyleOverlayLayer(normalLayerPath, false);
    }
  }

  async _initMapFeatures() {
    return new Promise((resolve, reject) => {
      let mapFeatures = this.task.mapFeatures;
      if (mapFeatures == undefined) {
        mapFeatures = cloneDeep(standardMapFeatures);
      }
      for (const key in mapFeatures) {
        if (mapFeatures.hasOwnProperty(key)) {
          switch (key) {
            case "zoombar":
              if (mapFeatures[key] == "true") {
                this.map.scrollZoom.enable();
                this.map.boxZoom.enable();
                this.map.doubleClickZoom.enable();
                this.map.touchZoomRotate.enable();
              } else if (mapFeatures[key] == "false") {
                this.map.scrollZoom.disable();
                this.map.boxZoom.disable();
                this.map.doubleClickZoom.disable();
                this.map.touchZoomRotate.disable();
              } else {
                // zoom zur Aufgabe
                this.map.scrollZoom.enable();
                this.map.boxZoom.enable();
                this.map.doubleClickZoom.enable();
                this.map.touchZoomRotate.enable();
              }
              break;
            case "pan":
              if (mapFeatures[key] == "true") {
                this.panControl.setType(PanType.True);
              } else if (mapFeatures[key] == "center") {
                this.panControl.setType(PanType.Center);
              } else if (mapFeatures[key] == "static") {
                this.panControl.setType(PanType.Static);
              }
              break;
            case "rotation":
              if (mapFeatures[key] == "manual") {
                this.rotationControl.setType(RotationType.Manual);
              } else if (mapFeatures[key] == "auto") {
                this.rotationControl.setType(RotationType.Auto);
              } else if (mapFeatures[key] == "button") {
                this.rotationControl.setType(RotationType.Button);
              } else if (mapFeatures[key] == "north") {
                this.rotationControl.setType(RotationType.North);
              }
              break;
            case "material":
              this.swipe = false;
              if (this.map.getLayer("satellite")) {
                this.map.removeLayer("satellite");
              }

              const elem = document.getElementsByClassName("mapboxgl-compare");
              while (elem.length > 0) elem[0].remove();

              if (mapFeatures[key] == "standard") {
                this.layerControl.setType(LayerType.Standard);
              } else if (mapFeatures[key] == "selection") {
                this.layerControl.setType(LayerType.Selection);
              } else if (mapFeatures[key] == "sat") {
                this.layerControl.setType(LayerType.Satellite);
              } else if (mapFeatures[key] == "sat-button") {
                // TODO: implememt
                this.layerControl.setType(LayerType.SatelliteButton);
              } else if (mapFeatures[key] == "sat-swipe") {
                this.swipe = true;
                this.changeDetectorRef.detectChanges();
                this.layerControl.setType(
                  LayerType.Swipe,
                  this.swipeMapContainer
                );
                this.layerControl.swipeClickSubscription.subscribe((e) =>
                  this.onMapClick(e, "swipe")
                );
              } else if (mapFeatures[key] == "3D") {
                this.layerControl.setType(LayerType.ThreeDimension);
              } else if (mapFeatures[key] == "3D-button") {
                this.layerControl.setType(LayerType.ThreeDimensionButton);
              } else if (mapFeatures[key] == "blank") {
                this.layerControl.setType(LayerType.Blank);
              } else if (mapFeatures[key] == "blank-swipe") {
                this.swipe = true;
                this.changeDetectorRef.detectChanges();
                this.layerControl.setType(
                  LayerType.BlankSwipe,
                  this.swipeMapContainer
                );
                this.layerControl.swipeClickSubscription.subscribe((e) =>
                  this.onMapClick(e, "swipe")
                );
              }
              break;
            case "position":
              if (mapFeatures[key] == "none") {
                this.geolocateControl.setType(GeolocateType.None);
              } else if (mapFeatures[key] == "true") {
                if (this.task.mapFeatures.direction != "true") {
                  // only show position marker when there is no direction marker
                  this.geolocateControl.setType(GeolocateType.Continuous);
                }
              } else if (mapFeatures[key] == "button") {
                // TODO: implement
              } else if (mapFeatures[key] == "start") {
                this.geolocateControl.setType(GeolocateType.TaskStart);
              }
              break;
            case "direction":
              this.directionArrow = false;
              if (mapFeatures[key] == "none") {
                this.viewDirectionControl.setType(ViewDirectionType.None);
              } else if (mapFeatures[key] == "true") {
                this.viewDirectionControl.setType(ViewDirectionType.Continuous);
              } else if (mapFeatures[key] == "button") {
                // TODO: implement
              } else if (mapFeatures[key] == "start") {
                this.viewDirectionControl.setType(ViewDirectionType.TaskStart);
              }
              break;
            case "track":
              if (mapFeatures[key]) {
                this.trackControl.setType(TrackType.Enabled);
              } else {
                this.trackControl.setType(TrackType.Disabled);
              }
              break;
            case "streetSection":
              if (!this.isVirtualWorld) {
                if (mapFeatures[key]) {
                  this.streetSectionControl.setType(StreetSectionType.Enabled);
                } else {
                  this.streetSectionControl.setType(StreetSectionType.Disabled);
                }
              }
              break;
            case "landmarks":
              if (mapFeatures[key]) {
                this.landmarkControl.setLandmark(mapFeatures.landmarkFeatures);
              } else {
                this.landmarkControl.remove();
              }
              break;
            case "reducedInformation":
              if (!mapFeatures[key]) {
                this.maskControl.setType(MaskType.Disabled);
              } else {
                this.maskControl.addLayer(
                  this.task.mapFeatures.reducedMapSectionDiameter
                );
                this.maskControl.setType(MaskType.Enabled);
              }
              break;
          }
        }
      }
      setTimeout(() => {
        resolve("ok");
      }, 250);
    });
  }

  addPlayer() {
    this.playersNames.push("");
  }

  removePlayer(index: number) {
    this.playersNames.splice(index, 1);
  }

  indexTracker(index: number, value: any) {
    return index;
  }

  /**
   * Starts the game once, as soon as the map has loaded and (multiplayer) this
   * player has their number and the group is complete. Called whenever one of
   * those becomes true, as they can happen in any order: the last player to
   * join hears of the full group through their own number, which may arrive
   * after the map has loaded.
   */
  startGameWhenReady() {
    /* a late map load or socket message after the player left starts nothing */
    if (this.viewLeft || this.gameStarted || !this.mapLoaded) return;
    const ready =
      this.isSingleMode ||
      /* a resumed player has their number already (from the saved session) */
      ((this.playerAssigned || this.isRejoin) && this.joinedPlayersCount == this.numPlayers);
    if (!ready) return;
    this.gameStarted = true;
    this.waitPlayersPanel = false;
    this.startTimer = setTimeout(() => {
      this.startTimer = null;
      if (!this.viewLeft) this.startGame();
    }, 200);
  }

  /* The player left the page (or it is destroyed): a start still pending must
     not run, and nothing arriving later (e.g. the map finishing loading) may
     schedule one. */
  markViewLeft() {
    this.viewLeft = true;
    if (this.startTimer) {
      clearTimeout(this.startTimer);
      this.startTimer = null;
    }
  }

  startGame() {
  // console.log(this.playersNames);
    // this.subscripePosition(); // For Realworld / VE
    this.initGame();
    // this.showPlayersNames = false;
    this.enableDisableMapInteraction(true);
  }

  /**
   * Shuffles array in place. ES6 version
   * @param {Array} a items An array containing the items.
   */
  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  isKey(key: string) {
    return (
      mappings.filter((m) => {
        if (key == null) {
          return;
        }
        return key.includes(m.tag);
      }).length > 0
    );
  }

  /*-------------------------------------*/
  /*  Socket server listeners - Multiplayer*/
  /*-------------------------------------*/

  /* Request player location by instructor */
  onRequestPlayerLocationByInstructor() {
    /* when instructor request players real time location */
    this.socketService.socket.on("requestPlayerLocation", () => {
    // console.log("(game-paly) requestPlayersLocation1");
    /* console.log(
        "(game-paly) requestPlayersLocation1, this.lastKnownPosition",
        this.lastKnownPosition
      );*/
      // result data will be sent to instructor from server
      this.socketService.socket.emit("updatePlayersLocation", {
        roomName: this.gameCode,
        playerLoc: !this.isVirtualWorld
          ? [
              this.lastKnownPosition.coords.longitude,
              this.lastKnownPosition.coords.latitude,
            ]
          : [
              this.avatarLastKnownPosition.coords.longitude,
              this.avatarLastKnownPosition.coords.latitude,
            ],
        playerNo: this.playerNo,
        //playerName: this.playersNames[0]
      });

    // console.log("(game-paly) requestPlayersLocation2");
    });
  }

  /* on assign number to myself  */
  onAssignPlayerNumber() {
    this.socketService.socket.on("assignPlayerNumber", (data) => {
    // console.log("playerNo from socket: ", data);

      /* player number equal number of players already joined the room */
      this.playerNo = this.joinedPlayersCount = data.playerNo;
      /* key for uploading this player's part of the play (none from older servers) */
      this.playerKey = data.playerKey ?? null;
      this.playerAssigned = true;

      /* if all players joined the game (this player is the last), start */
      this.startGameWhenReady();
    });
  }

  /* when the server doesn't place this player: the code is in use for another
     game, or the group is already complete (only servers with player keys) */
  onJoinRefused() {
    this.socketService.socket.removeListener("joinRefused");
    this.socketService.socket.on("joinRefused", (data) => {
      this.joinRefused = true;
      const message =
        data?.reason == "otherGame"
          ? this.translate.instant("PlayGame.codeInUseByOtherGame")
          : data?.reason == "unavailable" // the server couldn't check the game: play again
            ? this.translate.instant("PlayGame.joinFailed")
            : `Sorry this game accepts only ${this.numPlayers} players.`;
      this.utilService.showToast(message, "dark", 3500);
      this.navCtrl.back();
    });
  }

  /* on joining game by other players */
  onPlayerJoinGame() {
    console.log("🚀 ~ 111111 onPlayerJoinGame ~ onPlayerJoinGame:")
    this.socketService.socket.on("playerJoined", (data) => {
    // console.log("PlayerJoined: (number of players so far) ", data);
      this.joinedPlayersCount = data.joinedPlayersCount;

      this.startGameWhenReady();
    });
  }

  /**
   * create target marker (flag)
   */
  createTargetMarker() {
    // Never draw marker if env. is a building and avatar is not in destination floor
    let IsAvatarOnDestinationFloor = this.task?.initialFloor && this.task?.floor!=this.veBuildingUtilService.getCurrentFloor();
    if((this.task?.floor || this.task?.initialFloor)  && (this.task?.floor!=this.veBuildingUtilService.getCurrentFloor()))
      return;

    if(!this.waypointMarker){
      const el = document.createElement("div");
      el.className = "waypoint-marker";

      this.waypointMarker = new mapboxgl.Marker(el, {
        anchor: "bottom",
        offset: [15, 0],
      })
        .setLngLat(this.task.answer.position.geometry.coordinates)
        .addTo(this.map);
    }
  }

  /**
   * create target marker (flag)
   */
  removeTargetMarker() {
    console.log("🚀 ~ removeTargetMarker ~ removeTargetMarker:")
    if(this.waypointMarker){
      this.waypointMarker.remove();
      this.waypointMarker = null;
    }
  }

  /**
   * show/hide flag marker based on destination floor and avatar position
   */
  showHideFlagMarker() {
    if (
      this.task.answer.type == AnswerType.POSITION &&
      this.task.answer.mode != TaskMode.NAV_ARROW
    ) {
      if (
        this.task.answer.position != null &&
        this.task.settings.showMarker
      ) {
        if(this.veBuildingUtilService.isAvatartInDestinationFloor(this.task.floor)){
            this.createTargetMarker();                    
        } else {
          this.removeTargetMarker();
        }
      }
    }
  }

  setAvatarInitialPosition(){
    let initialPosition: number[];
    if (this.task.question?.initialAvatarPosition) {      
      // 1. if task has an initial position
      initialPosition = [
        this.task.question.initialAvatarPosition.position.geometry.coordinates[0] * 111000,
        this.task.question.initialAvatarPosition.position.geometry.coordinates[1] * 112000,
      ];
    } else if (     
      // 2. if task 
      // (a.) is the first one, or  
      // (b.) second and has different type than previous task, or 
      // (c.) previous task has no last known position (maybe due to press next before recording any movement)
      this.taskIndex == 0 ||
      (this.taskIndex != 0 && this.task.virEnvType != this.game.tasks[this.taskIndex - 1].virEnvType) || !this.previousTaskAvatarLastKnownPosition
    ) {
      initialPosition = [
        virEnvLayers[this.virEnvType].initialPosition.lng * 111000,
        virEnvLayers[this.virEnvType].initialPosition.lat * 112000,
      ];
    } else {     
      // 3. if task has same type as previous task
      initialPosition = [
        this.previousTaskAvatarLastKnownPosition.coords.longitude * 111000,
        this.previousTaskAvatarLastKnownPosition.coords.latitude * 112000,
      ];
    }

    return initialPosition
  }

  setAvatarInitialRotation(){
    if (this.task.question?.initialAvatarPosition) {
      return this.task.question.initialAvatarPosition.bearing;
    } else if (
      this.taskIndex != 0 &&
      this.task.virEnvType === this.game.tasks[this.taskIndex - 1].virEnvType &&
      (!this.task?.isVEBuilding || !this.hasBuildingFloors(this.task.virEnvType ?? this.virEnvType))
    ) {
      return this.previousTaskAvatarHeading;
    } else {
      return virEnvLayers[this.virEnvType].initialRotation ?? undefined;      // to add default rotation for building envs
    }
  }

  setAvatarInitialHeight(){ 
    
    // 1. if task 
    // (a.) is the first one, or building with initial floor, or
    // (b.) second and has different type than previous task, or 
    // (c.) previous task has no last known position (maybe due to press next before recording any movement)
    if(this.taskIndex == 0 || this.task?.initialFloor || (this.taskIndex != 0 && this.task.virEnvType != this.game.tasks[this.taskIndex - 1].virEnvType) || !this.avatarLastKnownHeight){
      return this.floorHeight;
    }
    else {       // for old games and non-building envs
      return this.avatarLastKnownHeight;
    }
  }

  private hasBuildingFloors(virEnvType: string): boolean {
    const floors = virEnvLayers[virEnvType]?.floors;
    return Array.isArray(floors) && floors.length > 0;
  }

  private getBuildingFloor(virEnvType: string, floorTag: string) {
    const environmentLayer = virEnvLayers[virEnvType];
    const selectedFloor = environmentLayer.floors.find((floor) => floor.tag === floorTag);
    if (selectedFloor) return selectedFloor;

    const fallbackFloor = environmentLayer.floors[environmentLayer.defaultFloor] ?? environmentLayer.floors[0];
    console.warn(`Floor ${floorTag} is not defined for ${virEnvType}; using ${fallbackFloor.tag}.`);
    return fallbackFloor;
  }
}
