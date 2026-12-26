import type { Game } from "./game";

export interface VirEnvHeader {
  envName: string;
  layerName: string;
  img_url: string;
}

// These environments are temporarily unavailable for new games. Remove an ID
// from this list to offer it again. The headers below also serve existing games.
const hiddenVirEnvTypes = new Set([
  "VirEnv_5",
  "VirEnv_9",
  "VirEnv_10",
  "VirEnv_11",
  "VirEnv_12",
  "VirEnv_14",
  "VirEnv_15",
  "VirEnv_21",
  "VirEnv_30",
  "VirEnv_31",
  "VirEnv_32",
  "VirEnv_33",
  "VirEnv_34",
  "VirEnv_35",
  "VirEnv_36",
]);

export const VirEnvHeaders: ReadonlyArray<VirEnvHeader> = [
  {
    envName: "VirEnv_1",
    layerName: "VirEnv_1",
    img_url: "assets/vir_envs_layers/VirEnv_1.png",
  },
  {
    envName: "VirEnv_2",
    layerName: "VirEnv_2",
    img_url: "assets/vir_envs_layers/VirEnv_2.png",
  },
  {
    envName: "Zoom Pre - Initial",
    layerName: "VirEnv_3",
    img_url: "assets/vir_envs_layers/VirEnv_3.png",
  },
  {
    envName: "Zoom Pre Easy",
    layerName: "VirEnv_4",
    img_url: "assets/vir_envs_layers/VirEnv_4_zoom1.png",
  },
  {
    envName: "Zoom Pre Difficult",
    layerName: "VirEnv_5",
    img_url: "assets/vir_envs_layers/VirEnv_5_zoom1.png",
  },
  {
    envName: "Location Marker - Post Difficult",
    layerName: "VirEnv_6",
    img_url: "assets/vir_envs_layers/VirEnv_6.png",
  },
  {
    envName: "Location Marker - Post Easy",
    layerName: "VirEnv_7",
    img_url: "assets/vir_envs_layers/VirEnv_7.png",
  },
  {
    envName: "Location Marker - Pre Difficult",
    layerName: "VirEnv_8",
    img_url: "assets/vir_envs_layers/VirEnv_8.png",
  },
  {
    envName: "Location Marker - Pre Easy",
    layerName: "VirEnv_9",
    img_url: "assets/vir_envs_layers/VirEnv_9.png",
  },
  {
    envName: "Location Marker - Training 1",
    layerName: "VirEnv_10",
    img_url: "assets/vir_envs_layers/VirEnv_10.png",
  },
  {
    envName: "Location Marker - Training 2",
    layerName: "VirEnv_11",
    img_url: "assets/vir_envs_layers/VirEnv_11.png",
  },
  {
    envName: "Map Rotation - Post Difficult",
    layerName: "VirEnv_12",
    img_url: "assets/vir_envs_layers/VirEnv_12.png",
  },
  {
    envName: "Map Rotation - Post Easy 1",
    layerName: "VirEnv_13",
    img_url: "assets/vir_envs_layers/VirEnv_13.png",
  },
  {
    envName: "Map Rotation - Post Easy 2",
    layerName: "VirEnv_14",
    img_url: "assets/vir_envs_layers/VirEnv_14.png",
  },
  {
    envName: "Map Rotation - Pre Difficult",
    layerName: "VirEnv_15",
    img_url: "assets/vir_envs_layers/VirEnv_15.png",
  },
  {
    envName: "Map Rotation - Pre Easy 1",
    layerName: "VirEnv_16",
    img_url: "assets/vir_envs_layers/VirEnv_16.png",
  },
  {
    envName: "Map Rotation - Pre Easy 2",
    layerName: "VirEnv_17",
    img_url: "assets/vir_envs_layers/VirEnv_17.png",
  },
  {
    envName: "Map Rotation - Training 1",
    layerName: "VirEnv_18",
    img_url: "assets/vir_envs_layers/VirEnv_18.png",
  },
  {
    envName: "Map Rotation - Training 2",
    layerName: "VirEnv_19",
    img_url: "assets/vir_envs_layers/VirEnv_19.png",
  },
  {
    envName: "Map Rotation - Training 3",
    layerName: "VirEnv_20",
    img_url: "assets/vir_envs_layers/VirEnv_20.png",
  },
  {
    envName: "Map Rotation - Training 4",
    layerName: "VirEnv_21",
    img_url: "assets/vir_envs_layers/VirEnv_21.png",
  },
  {
    envName: "Landmarks - Post Difficult",
    layerName: "VirEnv_22",
    img_url: "assets/vir_envs_layers/VirEnv_22.png",
  },
  {
    envName: "Landmarks - Post Easy",
    layerName: "VirEnv_23",
    img_url: "assets/vir_envs_layers/VirEnv_23.png",
  },
  {
    envName: "Landmarks - Pre Difficult",
    layerName: "VirEnv_24",
    img_url: "assets/vir_envs_layers/VirEnv_24.png",
  },
  {
    envName: "Landmarks - Pre Easy",
    layerName: "VirEnv_25",
    img_url: "assets/vir_envs_layers/VirEnv_25.png",
  },
  {
    envName: "Landmarks - Training 1",
    layerName: "VirEnv_26",
    img_url: "assets/vir_envs_layers/VirEnv_26.png",
  },
  {
    envName: "Landmarks - Training 2",
    layerName: "VirEnv_27",
    img_url: "assets/vir_envs_layers/VirEnv_27.png",
  },
  {
    envName: "Landmarks - Training 3",
    layerName: "VirEnv_28",
    img_url: "assets/vir_envs_layers/VirEnv_28.png",
  },
  {
    envName: "Map Material - Pre Difficult",
    layerName: "VirEnv_29",
    img_url: "assets/vir_envs_layers/VirEnv_29.png",
  },
  {
    envName: "Map Material - Pre Easy",
    layerName: "VirEnv_30",
    img_url: "assets/vir_envs_layers/VirEnv_30.png",
  },
  {
    envName: "Map Material - Training",
    layerName: "VirEnv_31",
    img_url: "assets/vir_envs_layers/VirEnv_31.png",
  },
  {
    envName: "Map Material - Post Easy",
    layerName: "VirEnv_32",
    img_url: "assets/vir_envs_layers/VirEnv_32.png",
  },
  {
    envName: "Map Material - Post Difficult",
    layerName: "VirEnv_33",
    img_url: "assets/vir_envs_layers/VirEnv_33.png",
  },
  {
    envName: "Zoom - Post Easy",
    layerName: "VirEnv_34",
    img_url: "assets/vir_envs_layers/VirEnv_34.png",
  },
  {
    envName: "Zoom - Post Difficult",
    layerName: "VirEnv_35",
    img_url: "assets/vir_envs_layers/VirEnv_35.png",
  },
  {
    envName: "Zoom - Training",
    layerName: "VirEnv_36",
    img_url: "assets/vir_envs_layers/VirEnv_36.png",
  },
  {
    envName: "School",
    layerName: "VirEnv_37",
    img_url: "assets/vir_envs_layers/VirEnv_37.png",
  },
  {
    envName: "Curvy roads",
    layerName: "VirEnv_38",
    img_url: "assets/vir_envs_layers/VirEnv_38.png",
  },
  {
    envName: "Grid-like roads",
    layerName: "VirEnv_39",
    img_url: "assets/vir_envs_layers/VirEnv_39.png",
  },
  {
    envName: "IFGI Building",
    layerName: "VirEnv_40",
    img_url: "assets/vir_envs_layers/VirEnv_40_f0.png",
  },
  {
    envName: "VirEnv_41",
    layerName: "VirEnv_41",
    img_url: "assets/vir_envs_layers/VirEnv_41.png",
  },
  {
    envName: "VirEnv_42",
    layerName: "VirEnv_42",
    img_url: "assets/vir_envs_layers/VirEnv_42.png",
  },
  {
    envName: "Bibeks - Study",
    layerName: "VirEnv_43",
    img_url: "assets/vir_envs_layers/VirEnv_43.png",
  },
  {
    envName: "VirEnv_44",
    layerName: "VirEnv_44",
    img_url: "assets/vir_envs_layers/VirEnv_44.png",
  },
  {
    envName: "VirEnv_45",
    layerName: "VirEnv_45",
    img_url: "assets/vir_envs_layers/VirEnv_45.png",
  },
  {
    envName: "VirEnv_46",
    layerName: "VirEnv_46",
    img_url: "assets/vir_envs_layers/VirEnv_46.png",
  },
  {
    envName: "VirEnv_47",
    layerName: "VirEnv_47",
    img_url: "assets/vir_envs_layers/VirEnv_47.png",
  },
  {
    envName: "VirEnv_44_b",
    layerName: "VirEnv_48",
    img_url: "assets/vir_envs_layers/VirEnv_48.png",
  },
  {
    envName: "VirEnv_45_b",
    layerName: "VirEnv_49",
    img_url: "assets/vir_envs_layers/VirEnv_49.png",
  },
  {
    envName: "Amirthas - Study_1",
    layerName: "VirEnv_50",
    img_url: "assets/vir_envs_layers/VirEnv_50.png",
  },
  {
    envName: "Amirthas - Study_2",
    layerName: "VirEnv_51",
    img_url: "assets/vir_envs_layers/VirEnv_51.png",
  },
  {
    envName: "Grid map",
    layerName: "VirEnv_52",
    img_url: "assets/vir_envs_layers/VirEnv_52.png",
  },
  {
    envName: "Grid map no LOB",
    layerName: "VirEnv_53",
    img_url: "assets/vir_envs_layers/VirEnv_52.png",
  },
  {
    envName: "Curvy map",
    layerName: "VirEnv_54",
    img_url: "assets/vir_envs_layers/VirEnv_54.png",
  },
  {
    envName: "Curvy map no LOB",
    layerName: "VirEnv_55",
    img_url: "assets/vir_envs_layers/VirEnv_54.png",
  },
  {
    envName: "Grid map - rotated",
    layerName: "VirEnv_56",
    img_url: "assets/vir_envs_layers/VirEnv_56.png",
  },
  {
    envName: "Grid map no LOB - rotated",
    layerName: "VirEnv_57",
    img_url: "assets/vir_envs_layers/VirEnv_56.png",
  },
  {
    envName: "Curvy map - rotated",
    layerName: "VirEnv_58",
    img_url: "assets/vir_envs_layers/VirEnv_58.png",
  },
  {
    envName: "Curvy map no LOB - rotated",
    layerName: "VirEnv_59",
    img_url: "assets/vir_envs_layers/VirEnv_58.png",
  },
  {
    envName: "Radebeul",
    layerName: "VirEnv_60",
    img_url: "assets/vir_envs_layers/VirEnv_60.png",
  },
  {
    envName: "VirEnv_61",
    layerName: "VirEnv_61",
    img_url: "assets/vir_envs_layers/VirEnv_61.png",
  },
  {
    envName: "VirEnv_62",
    layerName: "VirEnv_62",
    img_url: "assets/vir_envs_layers/VirEnv_62.png",
  },
  {
    envName: "VirEnv_63",
    layerName: "VirEnv_63",
    img_url: "assets/vir_envs_layers/VirEnv_63.png",
  },
  {
    envName: "VirEnv_64",
    layerName: "VirEnv_64",
    img_url: "assets/vir_envs_layers/VirEnv_64.png",
  },
];

// Task editors pass the current environment so their saved selection remains visible.
export function getSelectableVirEnvHeaders(currentVirEnvType?: string): VirEnvHeader[] {
  return VirEnvHeaders.filter(({ layerName }) =>
    layerName === currentVirEnvType || !hiddenVirEnvTypes.has(layerName)
  );
}

// The game default is still a reference even when every task overrides it.
export function usesHiddenVirEnv(game: Pick<Game, "isVRWorld" | "virEnvType" | "tasks">): boolean {
  return !!game.isVRWorld && (
    hiddenVirEnvTypes.has(game.virEnvType) ||
    !!game.tasks?.some(task => hiddenVirEnvTypes.has(task.virEnvType))
  );
}
