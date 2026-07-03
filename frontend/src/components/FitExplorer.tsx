import { ChevronDown, ChevronRight, FileJson, Search } from "lucide-react";
import { useMemo, useState } from "react";
import {
  fileTypeName,
  manufacturerName,
  poolLengthUnitSuffix,
  sportName,
  swimStrokeName,
} from "../lib/fit-enums";
import { useT } from "../lib/i18n";
import type {
  DeviceInfo,
  FileId,
  FitDocument,
  FitEvent,
  FitRecord,
  Lap,
  Length,
  Session,
} from "../types/fit";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";

interface Props {
  doc: FitDocument;
}

function fmtTs(ms: number | null | undefined): string {
  if (ms == null) return "—";
  try {
    const d = new Date(ms);
    return d.toLocaleString(undefined, {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return String(ms);
  }
}

function fmtNum(v: number | null | undefined, decimals = 2): string {
  if (v == null) return "—";
  if (Number.isInteger(v)) return String(v);
  return v.toFixed(decimals);
}

export function FitExplorer({ doc }: Props) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [sectionsOpen, setSectionsOpen] = useState<Set<string>>(new Set(["file_id"]));

  const records = doc.records ?? [];
  const laps = doc.laps ?? [];
  const lengths = doc.lengths ?? [];
  const sessions = doc.sessions ?? [];
  const events = doc.events ?? [];
  const devices = doc.device_infos ?? [];

  function toggleSection(key: string) {
    setSectionsOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const q = filter.trim().toLowerCase();
  const matches = (s: string) => !q || s.toLowerCase().includes(q);

  return (
    <Card>
      <CardHeader
        className="cursor-pointer select-none py-3"
        onClick={() => setOpen((o) => !o)}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {open ? (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            )}
            <FileJson className="h-4 w-4 text-muted-foreground" />
            <CardTitle className="text-base">Explore FIT structure</CardTitle>
          </div>
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Badge variant="outline" className="font-mono text-[10px]">
              {records.length} record
            </Badge>
            {laps.length > 0 && (
              <Badge variant="outline" className="font-mono text-[10px]">
                {laps.length} lap
              </Badge>
            )}
            {lengths.length > 0 && (
              <Badge variant="outline" className="font-mono text-[10px]">
                {lengths.length} lengths
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      {open && (
        <CardContent className="space-y-3">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Filter field names or values…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="h-8 pl-7 text-sm"
              onClick={(e) => e.stopPropagation()}
            />
          </div>

          <Section
            id="file_id"
            title="File ID"
            count={1}
            open={sectionsOpen.has("file_id")}
            onToggle={() => toggleSection("file_id")}
          >
            <FileIdView fileId={doc.file_id ?? {}} matches={matches} />
          </Section>

          {sessions.length > 0 && (
            <Section
              id="sessions"
              title="Sessions"
              count={sessions.length}
              open={sectionsOpen.has("sessions")}
              onToggle={() => toggleSection("sessions")}
            >
              <SessionsView sessions={sessions} matches={matches} />
            </Section>
          )}

          {laps.length > 0 && (
            <Section
              id="laps"
              title="Laps"
              count={laps.length}
              open={sectionsOpen.has("laps")}
              onToggle={() => toggleSection("laps")}
            >
              <LapsView laps={laps} matches={matches} />
            </Section>
          )}

          {lengths.length > 0 && (
            <Section
              id="lengths"
              title="Lengths (swim)"
              count={lengths.length}
              open={sectionsOpen.has("lengths")}
              onToggle={() => toggleSection("lengths")}
            >
              <LengthsView lengths={lengths} matches={matches} />
            </Section>
          )}

          {events.length > 0 && (
            <Section
              id="events"
              title="Events"
              count={events.length}
              open={sectionsOpen.has("events")}
              onToggle={() => toggleSection("events")}
            >
              <EventsView events={events} matches={matches} />
            </Section>
          )}

          {devices.length > 0 && (
            <Section
              id="devices"
              title="Device Infos"
              count={devices.length}
              open={sectionsOpen.has("devices")}
              onToggle={() => toggleSection("devices")}
            >
              <DevicesView devices={devices} matches={matches} />
            </Section>
          )}

          {records.length > 0 && (
            <Section
              id="records"
              title="Records"
              count={records.length}
              open={sectionsOpen.has("records")}
              onToggle={() => toggleSection("records")}
            >
              <RecordsView records={records} matches={matches} />
            </Section>
          )}
        </CardContent>
      )}
    </Card>
  );
}

function Section({
  title,
  count,
  open,
  onToggle,
  children,
}: {
  id?: string;
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-md border">
      <button
        onClick={onToggle}
        className="flex w-full items-center gap-2 rounded-t-md px-3 py-2 text-left text-sm font-medium hover:bg-muted/40"
      >
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
        )}
        <span>{title}</span>
        <Badge variant="outline" className="ml-auto font-mono text-[10px]">
          {count}
        </Badge>
      </button>
      {open && <div className="border-t p-2">{children}</div>}
    </div>
  );
}

function KVRow({ k, v, keep }: { k: string; v: React.ReactNode; keep?: boolean }) {
  if (keep === false) return null;
  return (
    <tr className="border-t">
      <td className="px-2 py-1 text-xs text-muted-foreground font-mono">{k}</td>
      <td className="px-2 py-1 text-sm tabular-nums">{v}</td>
    </tr>
  );
}

function FileIdView({ fileId, matches }: { fileId: FileId; matches: (s: string) => boolean }) {
  const rows: { k: string; v: React.ReactNode; raw: string }[] = [
    {
      k: "type",
      v: (
        <>
          {fileTypeName(fileId.type)}{" "}
          <span className="text-xs text-muted-foreground">({fileId.type ?? "—"})</span>
        </>
      ),
      raw: `type ${fileTypeName(fileId.type)} ${fileId.type ?? ""}`,
    },
    {
      k: "manufacturer",
      v: (
        <>
          {manufacturerName(fileId.manufacturer)}{" "}
          <span className="text-xs text-muted-foreground">({fileId.manufacturer ?? "—"})</span>
        </>
      ),
      raw: `manufacturer ${manufacturerName(fileId.manufacturer)} ${fileId.manufacturer ?? ""}`,
    },
    { k: "product", v: fileId.product ?? "—", raw: `product ${fileId.product ?? ""}` },
    { k: "product_name", v: fileId.product_name ?? "—", raw: `product_name ${fileId.product_name ?? ""}` },
    {
      k: "serial_number",
      v: fileId.serial_number ?? "—",
      raw: `serial_number ${fileId.serial_number ?? ""}`,
    },
    {
      k: "time_created",
      v: (
        <>
          {fmtTs(fileId.time_created)}{" "}
          <span className="text-xs text-muted-foreground">
            ({fileId.time_created ?? "—"})
          </span>
        </>
      ),
      raw: `time_created ${fileId.time_created ?? ""}`,
    },
  ];
  const visible = rows.filter((r) => matches(r.raw));
  return (
    <table className="w-full">
      <tbody>
        {visible.map((r) => (
          <KVRow key={r.k} k={r.k} v={r.v} />
        ))}
        {visible.length === 0 && (
          <tr>
            <td colSpan={2} className="px-2 py-3 text-center text-xs text-muted-foreground">
              No field matches the filter.
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

function SessionsView({ sessions, matches }: { sessions: Session[]; matches: (s: string) => boolean }) {
  const t = useT();
  return (
    <div className="space-y-2">
      {sessions.map((s, i) => {
        const sportLabel = sportName(t, s.sport);
        const rows: [string, React.ReactNode, string][] = [
          [
            "sport",
            <>
              {sportLabel}{" "}
              <span className="text-xs text-muted-foreground">({s.sport ?? "—"})</span>
            </>,
            `sport ${sportLabel} ${s.sport ?? ""}`,
          ],
          ["sub_sport", s.sub_sport ?? "—", `sub_sport ${s.sub_sport ?? ""}`],
          ["start_time", fmtTs(s.start_time), `start_time ${s.start_time ?? ""}`],
          ["timestamp", fmtTs(s.timestamp), `timestamp ${s.timestamp ?? ""}`],
          [
            "total_elapsed_time",
            s.total_elapsed_time != null ? `${s.total_elapsed_time.toFixed(2)} s` : "—",
            `total_elapsed_time ${s.total_elapsed_time ?? ""}`,
          ],
          [
            "total_timer_time",
            s.total_timer_time != null ? `${s.total_timer_time.toFixed(2)} s` : "—",
            `total_timer_time ${s.total_timer_time ?? ""}`,
          ],
          [
            "total_distance",
            s.total_distance != null ? `${s.total_distance.toFixed(1)} m` : "—",
            `total_distance ${s.total_distance ?? ""}`,
          ],
          ["total_calories", s.total_calories ?? "—", `total_calories ${s.total_calories ?? ""}`],
          [
            "avg_heart_rate",
            s.avg_heart_rate != null ? `${s.avg_heart_rate} bpm` : "—",
            `avg_heart_rate ${s.avg_heart_rate ?? ""}`,
          ],
          [
            "max_heart_rate",
            s.max_heart_rate != null ? `${s.max_heart_rate} bpm` : "—",
            `max_heart_rate ${s.max_heart_rate ?? ""}`,
          ],
          [
            "avg_speed",
            s.avg_speed != null ? `${s.avg_speed.toFixed(2)} m/s` : "—",
            `avg_speed ${s.avg_speed ?? ""}`,
          ],
          [
            "max_speed",
            s.max_speed != null ? `${s.max_speed.toFixed(2)} m/s` : "—",
            `max_speed ${s.max_speed ?? ""}`,
          ],
          [
            "pool_length",
            s.pool_length != null
              ? `${s.pool_length} ${poolLengthUnitSuffix(s.pool_length_unit)}`
              : "—",
            `pool_length ${s.pool_length ?? ""}`,
          ],
          ["num_lengths", s.num_lengths ?? "—", `num_lengths ${s.num_lengths ?? ""}`],
          [
            "num_active_lengths",
            s.num_active_lengths ?? "—",
            `num_active_lengths ${s.num_active_lengths ?? ""}`,
          ],
          ["total_strokes", s.total_strokes ?? "—", `total_strokes ${s.total_strokes ?? ""}`],
          [
            "avg_stroke_distance",
            s.avg_stroke_distance != null ? `${s.avg_stroke_distance.toFixed(2)} m` : "—",
            `avg_stroke_distance ${s.avg_stroke_distance ?? ""}`,
          ],
          [
            "swim_stroke",
            <>
              {swimStrokeName(t, s.swim_stroke)}{" "}
              <span className="text-xs text-muted-foreground">({s.swim_stroke ?? "—"})</span>
            </>,
            `swim_stroke ${swimStrokeName(t, s.swim_stroke)} ${s.swim_stroke ?? ""}`,
          ],
        ];
        const visible = rows.filter(([, , raw]) => matches(raw));
        if (!visible.length) return null;
        return (
          <div key={i} className="rounded border">
            <div className="border-b bg-muted/30 px-2 py-1 text-xs font-medium">
              Session #{i + 1}
            </div>
            <table className="w-full">
              <tbody>
                {visible.map(([k, v]) => (
                  <KVRow key={k} k={k} v={v} />
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}

function LapsView({ laps, matches }: { laps: Lap[]; matches: (s: string) => boolean }) {
  const t = useT();
  const filtered = useMemo(() => {
    return laps.filter((l, i) => {
      const row = `${i} ${swimStrokeName(t, l.swim_stroke)} ${l.swim_stroke ?? ""} ${l.num_lengths ?? ""} ${l.total_distance ?? ""} ${l.start_time ?? ""} ${l.sport ?? ""}`;
      return matches(row);
    });
  }, [laps, matches, t]);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="bg-muted/30 text-[10px] uppercase text-muted-foreground">
          <tr>
            <th className="px-2 py-1 text-left">#</th>
            <th className="px-2 py-1 text-left">start</th>
            <th className="px-2 py-1 text-right">dur (s)</th>
            <th className="px-2 py-1 text-right">dist (m)</th>
            <th className="px-2 py-1 text-right">avg HR</th>
            <th className="px-2 py-1 text-right">max HR</th>
            <th className="px-2 py-1 text-right">avg spd</th>
            <th className="px-2 py-1 text-left">sport</th>
            <th className="px-2 py-1 text-left">stroke</th>
            <th className="px-2 py-1 text-right">n_len</th>
            <th className="px-2 py-1 text-right">strokes</th>
            <th className="px-2 py-1 text-right">first_idx</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((l, i) => (
            <tr key={i} className="border-t">
              <td className="px-2 py-0.5 text-muted-foreground tabular-nums">{i}</td>
              <td className="px-2 py-0.5 font-mono text-[10px]">{fmtTs(l.start_time)}</td>
              <td className="px-2 py-0.5 text-right tabular-nums">
                {fmtNum(l.total_elapsed_time, 1)}
              </td>
              <td className="px-2 py-0.5 text-right tabular-nums">{fmtNum(l.total_distance, 1)}</td>
              <td className="px-2 py-0.5 text-right tabular-nums">{l.avg_heart_rate ?? "—"}</td>
              <td className="px-2 py-0.5 text-right tabular-nums">{l.max_heart_rate ?? "—"}</td>
              <td className="px-2 py-0.5 text-right tabular-nums">
                {fmtNum(l.avg_speed, 2)}
              </td>
              <td className="px-2 py-0.5">{l.sport != null ? sportName(t, l.sport) : "—"}</td>
              <td className="px-2 py-0.5">{swimStrokeName(t, l.swim_stroke)}</td>
              <td className="px-2 py-0.5 text-right tabular-nums">{l.num_lengths ?? "—"}</td>
              <td className="px-2 py-0.5 text-right tabular-nums">{l.total_strokes ?? "—"}</td>
              <td className="px-2 py-0.5 text-right tabular-nums">{l.first_length_index ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LengthsView({
  lengths,
  matches,
}: {
  lengths: Length[];
  matches: (s: string) => boolean;
}) {
  const t = useT();
  const filtered = useMemo(() => {
    return lengths.filter((l) => {
      const row = `${l.message_index ?? ""} ${swimStrokeName(t, l.swim_stroke)} ${l.length_type ?? ""} ${l.total_strokes ?? ""} ${l.total_timer_time ?? ""}`;
      return matches(row);
    });
  }, [lengths, matches, t]);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="bg-muted/30 text-[10px] uppercase text-muted-foreground">
          <tr>
            <th className="px-2 py-1 text-left">msg_idx</th>
            <th className="px-2 py-1 text-left">type</th>
            <th className="px-2 py-1 text-left">stroke</th>
            <th className="px-2 py-1 text-right">time (s)</th>
            <th className="px-2 py-1 text-right">strokes</th>
            <th className="px-2 py-1 text-right">avg cad</th>
            <th className="px-2 py-1 text-right">avg spd</th>
            <th className="px-2 py-1 text-left">start</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((l, i) => (
            <tr key={i} className="border-t">
              <td className="px-2 py-0.5 text-muted-foreground tabular-nums">
                {l.message_index ?? i}
              </td>
              <td className="px-2 py-0.5">
                {l.length_type === 0 ? t("lengthType.idle") : t("lengthType.active")}
              </td>
              <td className="px-2 py-0.5">{swimStrokeName(t, l.swim_stroke)}</td>
              <td className="px-2 py-0.5 text-right tabular-nums">
                {fmtNum(l.total_timer_time, 2)}
              </td>
              <td className="px-2 py-0.5 text-right tabular-nums">{l.total_strokes ?? "—"}</td>
              <td className="px-2 py-0.5 text-right tabular-nums">
                {l.avg_swimming_cadence ?? "—"}
              </td>
              <td className="px-2 py-0.5 text-right tabular-nums">{fmtNum(l.avg_speed, 2)}</td>
              <td className="px-2 py-0.5 font-mono text-[10px]">{fmtTs(l.start_time)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EventsView({ events, matches }: { events: FitEvent[]; matches: (s: string) => boolean }) {
  const filtered = useMemo(() => {
    return events.filter((e) => {
      const row = `${e.event ?? ""} ${e.event_type ?? ""} ${e.event_group ?? ""}`;
      return matches(row);
    });
  }, [events, matches]);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="bg-muted/30 text-[10px] uppercase text-muted-foreground">
          <tr>
            <th className="px-2 py-1 text-left">timestamp</th>
            <th className="px-2 py-1 text-right">event</th>
            <th className="px-2 py-1 text-right">event_type</th>
            <th className="px-2 py-1 text-right">group</th>
            <th className="px-2 py-1 text-right">data</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((e, i) => (
            <tr key={i} className="border-t">
              <td className="px-2 py-0.5 font-mono text-[10px]">{fmtTs(e.timestamp)}</td>
              <td className="px-2 py-0.5 text-right tabular-nums">{e.event ?? "—"}</td>
              <td className="px-2 py-0.5 text-right tabular-nums">{e.event_type ?? "—"}</td>
              <td className="px-2 py-0.5 text-right tabular-nums">{e.event_group ?? "—"}</td>
              <td className="px-2 py-0.5 text-right tabular-nums">{e.data ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DevicesView({
  devices,
  matches,
}: {
  devices: DeviceInfo[];
  matches: (s: string) => boolean;
}) {
  const filtered = useMemo(
    () =>
      devices.filter((d) => {
        const row = `${d.device_index ?? ""} ${manufacturerName(d.manufacturer)} ${d.product ?? ""} ${d.serial_number ?? ""}`;
        return matches(row);
      }),
    [devices, matches],
  );
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="bg-muted/30 text-[10px] uppercase text-muted-foreground">
          <tr>
            <th className="px-2 py-1 text-left">idx</th>
            <th className="px-2 py-1 text-left">manufacturer</th>
            <th className="px-2 py-1 text-left">product</th>
            <th className="px-2 py-1 text-right">serial</th>
            <th className="px-2 py-1 text-right">sw_ver</th>
            <th className="px-2 py-1 text-right">device_type</th>
            <th className="px-2 py-1 text-left">timestamp</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((d, i) => (
            <tr key={i} className="border-t">
              <td className="px-2 py-0.5 tabular-nums">{d.device_index ?? "—"}</td>
              <td className="px-2 py-0.5">{manufacturerName(d.manufacturer)}</td>
              <td className="px-2 py-0.5">{d.product ?? "—"}</td>
              <td className="px-2 py-0.5 text-right tabular-nums">{d.serial_number ?? "—"}</td>
              <td className="px-2 py-0.5 text-right tabular-nums">{d.software_version ?? "—"}</td>
              <td className="px-2 py-0.5 text-right tabular-nums">{d.device_type ?? "—"}</td>
              <td className="px-2 py-0.5 font-mono text-[10px]">{fmtTs(d.timestamp)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RecordsView({
  records,
  matches,
}: {
  records: FitRecord[];
  matches: (s: string) => boolean;
}) {
  const [page, setPage] = useState(0);
  const pageSize = 100;
  const filtered = useMemo(() => {
    return records.filter((r) => {
      const row = `${r.timestamp ?? ""} ${r.heart_rate ?? ""} ${r.power ?? ""} ${r.cadence ?? ""} ${r.speed ?? ""} ${r.altitude ?? ""} ${r.distance ?? ""} ${r.temperature ?? ""}`;
      return matches(row);
    });
  }, [records, matches]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const cur = Math.min(page, totalPages - 1);
  const slice = filtered.slice(cur * pageSize, (cur + 1) * pageSize);
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted/30 text-[10px] uppercase text-muted-foreground">
            <tr>
              <th className="px-2 py-1 text-left">#</th>
              <th className="px-2 py-1 text-left">timestamp</th>
              <th className="px-2 py-1 text-right">lat</th>
              <th className="px-2 py-1 text-right">lon</th>
              <th className="px-2 py-1 text-right">alt</th>
              <th className="px-2 py-1 text-right">HR</th>
              <th className="px-2 py-1 text-right">cad</th>
              <th className="px-2 py-1 text-right">spd</th>
              <th className="px-2 py-1 text-right">pwr</th>
              <th className="px-2 py-1 text-right">dist</th>
              <th className="px-2 py-1 text-right">temp</th>
              <th className="px-2 py-1 text-right">grade</th>
            </tr>
          </thead>
          <tbody>
            {slice.map((r, i) => {
              const origIndex = cur * pageSize + i;
              return (
                <tr key={origIndex} className="border-t">
                  <td className="px-2 py-0.5 text-muted-foreground tabular-nums">{origIndex}</td>
                  <td className="px-2 py-0.5 font-mono text-[10px]">{fmtTs(r.timestamp)}</td>
                  <td className="px-2 py-0.5 text-right tabular-nums">
                    {fmtNum(r.position_lat, 5)}
                  </td>
                  <td className="px-2 py-0.5 text-right tabular-nums">
                    {fmtNum(r.position_long, 5)}
                  </td>
                  <td className="px-2 py-0.5 text-right tabular-nums">
                    {fmtNum(r.altitude ?? r.enhanced_altitude, 1)}
                  </td>
                  <td className="px-2 py-0.5 text-right tabular-nums">{r.heart_rate ?? "—"}</td>
                  <td className="px-2 py-0.5 text-right tabular-nums">{r.cadence ?? "—"}</td>
                  <td className="px-2 py-0.5 text-right tabular-nums">
                    {fmtNum(r.speed ?? r.enhanced_speed, 2)}
                  </td>
                  <td className="px-2 py-0.5 text-right tabular-nums">{r.power ?? "—"}</td>
                  <td className="px-2 py-0.5 text-right tabular-nums">{fmtNum(r.distance, 1)}</td>
                  <td className="px-2 py-0.5 text-right tabular-nums">{r.temperature ?? "—"}</td>
                  <td className="px-2 py-0.5 text-right tabular-nums">{fmtNum(r.grade, 1)}</td>
                </tr>
              );
            })}
            {slice.length === 0 && (
              <tr>
                <td colSpan={12} className="px-2 py-3 text-center text-muted-foreground">
                  No record matches the filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">
            Page {cur + 1} / {totalPages} · {filtered.length.toLocaleString()} records
          </span>
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="sm"
              className="h-7"
              disabled={cur === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              ← prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7"
              disabled={cur >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            >
              next →
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

