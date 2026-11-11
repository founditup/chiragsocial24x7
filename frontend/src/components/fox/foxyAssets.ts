import type { ImageSourcePropType } from "react-native";

import type { FoxyLevel } from "@/src/features/progression/model";

export const FOXY_LEVEL_IMAGES: Record<FoxyLevel, ImageSourcePropType> = {
  1: require("../../../assets/images/mascot/foxy-level-1.jpg"),
  2: require("../../../assets/images/mascot/foxy-level-2-cap.jpg"),
  3: require("../../../assets/images/mascot/foxy-level-3-hoodie.jpg"),
  4: require("../../../assets/images/mascot/foxy-level-4-champ.jpg"),
  5: require("../../../assets/images/mascot/foxy-level-5-legendary.jpg"),
};
