import Page from "@valenced/components/Page";
import { Design } from "@valenced/discord/design";
import { useEffect, useRef, useState } from "react";
import { ScrollView } from "react-native";
import type { PluginSettingsComponent } from "@valenced/plugins/types";
import type { ComponentProps } from "react";

import type { PluginConfig } from "./config";

const { TableRowGroup, TableSwitchRow, TextInput } = Design;

type Props = ComponentProps<
  PluginSettingsComponent<{ jsonStorage: PluginConfig }>
>;

function parseMB(raw: string): number | null {
  const n = parseFloat(String(raw).replace(/[^0-9.]/g, ""));
  if (isNaN(n) || n <= 0) return null;
  return n;
}

export default function SettingsPanel({ api: { jsonStorage: storage } }: Props) {
  const s = storage.use() ?? ({} as Partial<PluginConfig>);
  const maxMB = s.maxMB ?? 20;

  const [draft, setDraft] = useState(() => String(maxMB));
  const focused = useRef(false);

  useEffect(() => {
    if (focused.current) return;
    setDraft(String(maxMB));
  }, [maxMB]);

  const commitDraft = () => {
    const n = parseMB(draft);
    if (n == null) {
      setDraft(String(maxMB));
      return;
    }
    if (maxMB !== n) storage.set({ maxMB: n });
    setDraft(String(n));
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled">
      <Page>
        <TableRowGroup title="Target size (MB)">
          <TextInput
            value={draft}
            placeholder="20"
            {...({ keyboardType: "numeric" } as object)}
            onChange={(v: string) => setDraft(String(v ?? ""))}
            onFocus={() => {
              focused.current = true;
            }}
            onBlur={() => {
              focused.current = false;
              commitDraft();
            }}
            isClearable
          />
        </TableRowGroup>

        <TableRowGroup title="Oversized files">
          <TableSwitchRow
            label="Gofile upload"
            subLabel="Upload oversized files to gofile.io and send the link (shows upload progress)"
            value={s.fallbackExternal !== false}
            onValueChange={(v: boolean) => storage.set({ fallbackExternal: v })}
          />
        </TableRowGroup>

        <TableRowGroup title="Also handle">
          <TableSwitchRow
            label="Videos"
            value={s.compressVideos !== false}
            onValueChange={(v: boolean) => storage.set({ compressVideos: v })}
          />
          <TableSwitchRow
            label="Images"
            value={s.compressImages !== false}
            onValueChange={(v: boolean) => storage.set({ compressImages: v })}
          />
        </TableRowGroup>
      </Page>
    </ScrollView>
  );
}
