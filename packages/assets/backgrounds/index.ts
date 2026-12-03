import cloudyRidge from "@assets/backgrounds/cloudy-ridge.webp";
import coastalShore from "@assets/backgrounds/coastal-shore.webp";
import goldenClouds from "@assets/backgrounds/golden-clouds.webp";
import mistyMountains from "@assets/backgrounds/misty-mountains.webp";
import mountainRiver from "@assets/backgrounds/mountain-river.webp";
import overcastCrane from "@assets/backgrounds/overcast-crane.webp";
import ripplingWater from "@assets/backgrounds/rippling-water.gif";
import riverBridge from "@assets/backgrounds/river-bridge.webp";
import summerBay from "@assets/backgrounds/summer-bay.webp";
import sunnyCampus from "@assets/backgrounds/sunny-campus.webp";
import sunsetCloudSea from "@assets/backgrounds/sunset-cloud-sea.webp";
import templeSky from "@assets/backgrounds/temple-sky.webp";

export const dashboardHeaderBackgroundImages = [
  cloudyRidge,
  coastalShore,
  goldenClouds,
  mistyMountains,
  mountainRiver,
  overcastCrane,
  ripplingWater,
  riverBridge,
  summerBay,
  sunnyCampus,
  sunsetCloudSea,
  templeSky,
];

export const dashboardHeaderBackgroundImageNoneId = "none";

export const dashboardHeaderBackgroundImageOptions =
  dashboardHeaderBackgroundImages.map((src, index) => ({
    id: `default-${index}`,
    src,
  }));
