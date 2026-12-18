import { bindStorage, logger } from "./kettu";
import { ensureSettings, type PluginConfig } from "./config";
import { patchUploader } from "./patch";
import { mountProgressHost } from "./progress";
import SettingsPanel from "./SettingsPanel";

export default plugin<{ jsonStorage: PluginConfig }>({
  jsonStorage: {
    load: true,
    default: {
      maxMB: 20,
      compressVideos: true,
      compressImages: true,
      blockOnFail: true,
      fallbackExternal: true,
    },
  },
  async start({ cleanup, jsonStorage }) {
    bindStorage(jsonStorage);
    if (!jsonStorage.loaded) await jsonStorage.get();
    ensureSettings();
    cleanup(patchUploader(), mountProgressHost());
    logger.log(
      "[AutoCompress] loaded (Gofile, target",
      ensureSettings().maxMB,
      "MB)"
    );
  },
  stop() {
    logger.log("[AutoCompress] unloaded");
  },
  SettingsComponent: SettingsPanel,
});
