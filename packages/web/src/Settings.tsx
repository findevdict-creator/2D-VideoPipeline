import React, { useCallback, useEffect, useState } from "react";
import { listen, settingsApi, type SettingsLevel, type SettingsView, type SettingValue } from "./api";
import { StylePicker } from "./StylePicker";
import { useConfirm, Chip, Link, useAction, useToast } from "./ui";
import { UsageTable } from "./Usage";

const LEVEL_NAME: Record<string, string> = { studio: "the global settings", channel: "the channel", project: "the project", video: "the video", scene: "this scene", file: "pipeline.config.json", default: "the built-in default" };
const HERE: Record<SettingsLevel, string> = { studio: "Set globally", channel: "Set for this channel", project: "Set for this project", video: "Set for this video", scene: "Set for this scene" };
const THIS: Record<SettingsLevel, string> = { studio: "globally", channel: "only for this channel", project: "only for this project", video: "only for this video", scene: "only for this scene" };
/** What a value goes back to when this level stops setting it, in a few words. */
const backTo = (from: string) => (from === "project" ? "the project's" : from === "channel" ? "the channel's" : from === "video" ? "the video's" : "global");

const show = (s: SettingValue, value: unknown): string => {
  if (s.kind === "boolean") return value ? "On" : "Off";
  if (s.kind === "choice") return s.choices?.find((c) => c.value === value)?.label ?? String(value);
  if (s.kind === "list") return (Array.isArray(value) ? value : []).map((v) => s.choices?.find((c) => c.value === v)?.label ?? String(v)).join(", ");
  return `${String(value ?? "")}${s.unit && value !== "" ? ` ${s.unit}` : ""}`;
};

const TAB_KEY = "studio.settings.tab";
const ADVANCED_KEY = "studio.settings.advanced";
/**
 * The tabs most people never need: how scenes are rendered, other languages, and which Claude
 * model does each stage. They stay out of sight until asked for, or until one of their values is
 * set here.
 */
const ADVANCED_TABS = ["scenes", "languages", "claude"];
const remembered = () => {
  try {
    return sessionStorage.getItem(TAB_KEY) ?? undefined;
  } catch {
    return undefined;
  }
};

/**
 * Every setting that can be changed at one level, a tab at a time. A value nobody set here
 * is inherited and says where from; changing it sets it at this level only, and "Use
 * global" takes that back. The tab stays the same from one settings page to the next.
 */
export function SettingsForm({ level, id, tab, onChanged }: { level: SettingsLevel; id?: string; tab?: string; onChanged?: () => void }) {
  const confirm = useConfirm();
  const [view, setView] = useState<SettingsView>();
  const [failed, setFailed] = useState<string>();
  const [chosen, setChosen] = useState<string | undefined>(() => tab ?? remembered());
  const [busy, act] = useAction();
  const [advanced, setAdvanced] = useState(() => {
    try {
      return sessionStorage.getItem(ADVANCED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const toast = useToast();
  const load = useCallback(() => settingsApi.get(level, id).then(setView, (err) => setFailed(err instanceof Error ? err.message : String(err))), [level, id]);
  useEffect(() => {
    void load();
    // A change made at a level above shows up here as a new inherited value.
    return listen((event) => event.kind === "settings.changed" && void load());
  }, [load]);

  const saved = (result: Awaited<ReturnType<typeof settingsApi.change>>, done = "Saved") => {
    setView(result.view);
    const notes = [
      result.rebuild.length ? `${result.rebuild.length === 1 ? "1 3D scene has" : `${result.rebuild.length} 3D scenes have`} to be built again for the new engine` : "",
      result.stale.length ? `${result.stale.length === 1 ? "1 scene is" : `${result.stale.length} scenes are`} now out of date` : "",
    ].filter(Boolean);
    toast(notes.length ? `${done}. ${notes.join(", and ")}. Bring them up to date on the video's Scenes tab.` : done, "good");
    onChanged?.();
  };
  const change = (body: { set?: Record<string, unknown>; clear?: string[] }, done?: string) => act(async () => saved(await settingsApi.change(level, id, body), done));

  if (failed) return <p className="notice notice-bad">{failed}</p>;
  if (!view) return <p className="muted">Loading…</p>;
  const shown = view.settings.filter((s) => s.shown);
  const inTab = (t: SettingsView["tabs"][number]) => shown.filter((s) => t.sections.includes(s.section));
  // An advanced tab with a value set here, or the one asked for by name, is never hidden.
  const visibleTabs = view.tabs.filter((t) => advanced || !ADVANCED_TABS.includes(t.id) || t.id === tab || inTab(t).some((s) => s.own));
  const hiddenTabs = view.tabs.filter((t) => !visibleTabs.includes(t));
  const current = visibleTabs.find((t) => t.id === chosen) ?? visibleTabs[0];
  const toggleAdvanced = (on: boolean) => {
    setAdvanced(on);
    try {
      sessionStorage.setItem(ADVANCED_KEY, on ? "1" : "0");
    } catch {
      // Simply not remembered.
    }
  };
  if (!current) return <p className="muted">Nothing can be set here.</p>;
  const pick = (tabId: string) => {
    setChosen(tabId);
    try {
      sessionStorage.setItem(TAB_KEY, tabId);
    } catch {
      // The tab is simply not remembered.
    }
  };
  // A setting that does not apply here (Cycles samples while the engine is Eevee) is left off the page.
  const ownHere = inTab(current).filter((s) => s.own);
  const count = ownHere.length === 1 ? "1 setting on this tab is" : `${ownHere.length} settings on this tab are`;
  const blenderChosen = String(view.settings.find((s) => s.key === "three.engine")?.value ?? "").startsWith("blender");
  const fromProject = view.settings.some((s) => !s.own && s.origin === "project");
  const fromChannel = view.settings.some((s) => !s.own && s.origin === "channel");
  return (
    <div className="settings">
      <p className="muted small settings-lead">
        {level === "studio" ? (
          "Set these once. Every video in every project uses them, unless you change something in that video's own settings."
        ) : level === "scene" ? (
          "Anything not set here follows the video."
        ) : (
          <>
            {level === "video"
              ? "This video uses the global settings. What you change here applies to this video only."
              : level === "channel"
                ? "Every project and video in this channel uses these, then the global settings. Change something here when the whole channel should differ from your other channels."
                : "Videos in this project use the global settings. Change something here only when every video of this project should differ from the rest."}
            {fromProject && " Some values come from this video's project."}
            {fromChannel && ` Some values come from ${level === "project" ? "this project's" : "this video's"} channel.`} To change a setting for every video, open <Link to="/settings">Global settings</Link>.
          </>
        )}
      </p>
      <nav className="settings-tabs" role="tablist">
        {visibleTabs.map((t) => {
          const own = inTab(t).filter((s) => s.own).length;
          return (
            <button key={t.id} role="tab" aria-selected={t.id === current.id} className={`settings-tab ${t.id === current.id ? "settings-tab-on" : ""}`} onClick={() => pick(t.id)} title={own ? `${own} set ${THIS[level]}` : undefined}>
              {t.name}
              {own > 0 && <span className="count">{own}</span>}
            </button>
          );
        })}
        <span className="grow" />
        {hiddenTabs.length > 0 ? (
          <button className="link small" onClick={() => toggleAdvanced(true)} title={hiddenTabs.map((t) => t.name).join(", ")}>
            Advanced: {hiddenTabs.map((t) => t.name).join(", ")}
          </button>
        ) : (
          advanced && (
            <button className="link small" onClick={() => toggleAdvanced(false)}>
              Hide advanced
            </button>
          )
        )}
      </nav>
      <div className="card settings-panel" role="tabpanel">
        {ownHere.length > 0 && (
          <div className="settings-own small">
            <span className="grow">
              {count} set {THIS[level]}.
            </span>
            <button
              className="btn btn-small"
              disabled={busy}
              onClick={async () => (await confirm(level === "studio" ? `Put ${ownHere.length === 1 ? "this setting" : `these ${ownHere.length} settings`} back to the defaults?` : `Stop setting ${ownHere.length === 1 ? "it" : `these ${ownHere.length}`} here and follow what is inherited?`)) && change({ clear: ownHere.map((s) => s.key) }, level === "studio" ? "Reset" : "Now inherited")}
            >
              {level === "studio" ? "Reset this tab" : level === "scene" ? "Use the video's for these" : "Use global for these"}
            </button>
            {(level === "channel" || level === "project" || level === "video") && (
              <button
                className="btn btn-small"
                disabled={busy}
                title="Set these values in the global settings, so every video in every project uses them"
                onClick={async () =>
                  (await confirm(`Make ${ownHere.length === 1 ? "this value" : `these ${ownHere.length} values`} the global ${ownHere.length === 1 ? "setting" : "settings"}? Every video in every project then uses ${ownHere.length === 1 ? "it" : "them"}, except a video that has set its own.`)) &&
                  act(async () => saved(await settingsApi.promote(level, id, ownHere.map((s) => s.key)), "Now global"))
                }
              >
                Make these global
              </button>
            )}
          </div>
        )}
        {current.sections.filter((section) => shown.some((s) => s.section === section)).map((section) => (
          <section key={section} className="settings-section">
            {(current.sections.length > 1 || section !== current.name) && <h3>{section}</h3>}
            {section === "Claude" && (
              <p className="notice small">
                {view.modelOverride ? (
                  <>
                    The studio was started with <code>--model {view.modelOverride}</code>, so every stage runs on that model until it is started without it. The efforts below still apply.
                  </>
                ) : (
                  "Each stage of the work runs on its own model and at its own effort. A model is a Claude Code name such as opus or sonnet, or a model's full name. A change applies to runs that start after it, and starting the studio with --model puts every stage on that one model."
                )}
              </p>
            )}
            {section === "Claude" && level === "video" && id && <UsageTable videoId={id} />}
            {section === "3D scenes" && <BlenderStatus view={view} chosen={blenderChosen} onChecked={load} />}
            {shown
              .filter((s) => s.section === section)
              .map((s, i, all) => (
                <React.Fragment key={s.key}>
                  {s.group && s.group !== all[i - 1]?.group && <h4 className="settings-group">{s.group}</h4>}
                  <Row s={s} level={level} busy={busy} onSet={(value) => change({ set: { [s.key]: value } })} onClear={() => change({ clear: [s.key] })} />
                </React.Fragment>
              ))}
            <Hidden settings={view.settings.filter((s) => s.section === section && !s.shown)} visible={shown.filter((s) => s.section === section)} />
          </section>
        ))}
      </div>
    </div>
  );
}

function BlenderStatus({ view, chosen, onChecked }: { view: SettingsView; chosen: boolean; onChecked: () => void }) {
  const [busy, act] = useAction();
  const b = view.blender;
  if (b.available) {
    return (
      <p className="notice notice-good small">
        Blender {b.version} is installed. {b.cards.length ? `Cycles can render on: ${b.cards.join(", ")}.` : "It found no graphics card it can use, so Cycles renders on the processor, which is slow, and Eevee scenes are rendered with Cycles."}
      </p>
    );
  }
  return (
    <div className={`notice small ${chosen ? "notice-bad" : ""}`}>
      Blender is not installed on this computer{chosen ? ", so 3D scenes are drawn with three.js until it is" : ""}. To install it, run <code>{b.setup}</code> in the studio's folder. It downloads Blender as a Python module (a few hundred megabytes) and needs Python 3.13.{" "}
      <button className="btn btn-small" disabled={busy} onClick={() => act(async () => (await settingsApi.recheckBlender(), onChecked()))}>
        Check again
      </button>
    </div>
  );
}

/** One quiet line for the settings a section leaves out, saying what brings them back. */
function Hidden({ settings, visible }: { settings: SettingValue[]; visible: SettingValue[] }) {
  if (!settings.length) return null;
  const byReason = new Map<string, SettingValue[]>();
  for (const s of settings) byReason.set(s.showsWhen ?? "", [...(byReason.get(s.showsWhen ?? "") ?? []), s]);
  return (
    <p className="muted small settings-hidden">
      {[...byReason].map(([why, list]) => {
        const groups = [...new Set(list.map((s) => s.group).filter(Boolean))];
        // A whole heading's worth is named by its heading; a few from a heading still on the page are counted.
        const whole = groups.length && list.every((s) => s.group) && !visible.some((s) => groups.includes(s.group));
        const what = whole ? `The ${groups.join(" and ")} settings show` : list.length === 1 ? `"${list[0]!.label}" shows` : `"${list[0]!.label}" and ${list.length - 1} more show`;
        return (
          <span key={why} className="settings-hidden-line" title={list.map((s) => s.label).join(", ")}>
            {what} when {why}.{" "}
          </span>
        );
      })}
    </p>
  );
}

function Row({ s, level, busy, onSet, onClear }: { s: SettingValue; level: SettingsLevel; busy: boolean; onSet: (value: unknown) => void; onClear: () => void }) {
  return (
    <div className="setting">
      <div className="setting-name">
        <label htmlFor={`set-${s.key}`}>{s.label}</label>
        <p className="muted small">{s.help}</p>
      </div>
      <div className="setting-value">
        <Control s={s} busy={busy} onSet={onSet} />
        <div className="setting-from small">
          {s.own ? (
            <>
              <Chip tone="busy">{HERE[level]}</Chip>
              {level !== "studio" || s.inheritedFrom !== "default" || JSON.stringify(s.inherited) !== JSON.stringify(s.value) ? (
                <button className="btn btn-small btn-quiet" disabled={busy} onClick={onClear} title={`Go back to ${show(s, s.inherited)}, from ${LEVEL_NAME[s.inheritedFrom]}`}>
                  {level === "studio" ? "Reset" : `Use ${backTo(s.inheritedFrom)}`} ({show(s, s.inherited)})
                </button>
              ) : null}
            </>
          ) : s.origin === "default" || (level === "studio" && s.origin === "studio") ? null : (
            // Only a value that comes from somewhere other than the built-in default says where.
            <span className="muted">From {LEVEL_NAME[s.origin]}</span>
          )}
        </div>
      </div>
    </div>
  );
}

/** One control per kind of setting. Text and numbers are saved when the field is left or Enter is pressed. */
function Control({ s, busy, onSet }: { s: SettingValue; busy: boolean; onSet: (value: unknown) => void }) {
  const id = `set-${s.key}`;
  const [draft, setDraft] = useState<string>();
  useEffect(() => setDraft(undefined), [s.value]);
  if (s.kind === "boolean") {
    return (
      <label className="switch">
        <input id={id} type="checkbox" checked={Boolean(s.value)} disabled={busy} onChange={(e) => onSet(e.target.checked)} /> {s.value ? "On" : "Off"}
      </label>
    );
  }
  if (s.kind === "choice") {
    return (
      <select id={id} value={String(s.value)} disabled={busy} onChange={(e) => onSet(e.target.value)}>
        {s.choices!.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
    );
  }
  if (s.kind === "style") return <StylePicker id={id} value={String(s.value ?? "studio-default")} disabled={busy} onChange={(style) => onSet(style)} />;
  if (s.kind === "list") {
    const on = new Set(Array.isArray(s.value) ? (s.value as string[]) : []);
    // 3D is one box, whichever of its two types the list holds.
    const has = (v: string) => on.has(v) || (v === "r3f" && on.has("blender"));
    const toggle = (v: string) => {
      const next = s.choices!.map((c) => c.value).filter((c) => (c === v ? !has(c) : has(c)));
      // A video needs a scene type; it needs no second language.
      if (next.length || s.key !== "sceneTypes") onSet(next);
    };
    return (
      <div className="setting-list">
        {s.choices!.map((c) => (
          <label key={c.value} className="switch">
            <input type="checkbox" checked={has(c.value)} disabled={busy} onChange={() => toggle(c.value)} /> {c.label}
          </label>
        ))}
      </div>
    );
  }
  if (s.kind === "colour") {
    return (
      <span className="row">
        <input id={id} type="color" value={String(s.value)} disabled={busy} onChange={(e) => setDraft(e.target.value)} onBlur={() => draft !== undefined && draft.toUpperCase() !== String(s.value).toUpperCase() && onSet(draft)} />
        <code>{String(draft ?? s.value).toUpperCase()}</code>
      </span>
    );
  }
  const text = draft ?? String(s.value ?? "");
  const commit = () => {
    if (draft === undefined || draft === String(s.value ?? "")) return;
    if (s.kind === "number") {
      const n = Number(draft);
      if (draft.trim() === "" || !Number.isFinite(n)) return setDraft(undefined);
      onSet(n);
    } else if (draft.trim()) onSet(draft.trim());
    else setDraft(undefined);
  };
  return (
    <span className="row">
      <input
        id={id}
        className={s.kind === "number" ? "input-number" : "input-text"}
        type={s.kind === "number" ? "number" : "text"}
        min={s.min}
        max={s.max}
        step={s.step}
        list={s.suggestions ? `${id}-list` : undefined}
        value={text}
        disabled={busy}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      />
      {s.unit && <span className="muted small">{s.unit}</span>}
      {s.suggestions && (
        <datalist id={`${id}-list`}>
          {s.suggestions.map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      )}
    </span>
  );
}
