import React, { useEffect, useState } from "react";
import { usageApi, type UsageReport } from "./api";

const usd = (n: number) => `$${n.toFixed(2)}`;
const runs = (n: number) => `${n} run${n === 1 ? "" : "s"}`;

/** What a video's Claude runs cost, by stage and by scene, so a change to a model or an effort can be judged by what it saved. */
export function UsageTable({ videoId }: { videoId: string }) {
  const [report, setReport] = useState<UsageReport>();
  useEffect(() => {
    let live = true;
    usageApi.get(videoId).then(
      (r) => live && setReport(r),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [videoId]);
  if (!report || !report.runs) return null;
  return (
    <details className="usage">
      <summary>
        What this video has used so far: {usd(report.totalUsd)} over {runs(report.runs)}
      </summary>
      <p className="small muted">Costs are what Claude Code reports at API prices. On a subscription nothing is charged per run, and the figure measures how much of your plan a run used. The script checks and other one-off questions are not counted.</p>
      <table className="table">
        <thead>
          <tr>
            <th>Stage</th>
            <th>Cost</th>
            <th>Share</th>
            <th>Runs</th>
            <th>Minutes</th>
          </tr>
        </thead>
        <tbody>
          {report.stages.map((s) => (
            <tr key={s.stage}>
              <td>{s.stage}</td>
              <td>{usd(s.costUsd)}</td>
              <td>{Math.round(s.share * 100)}%</td>
              <td>
                {s.runs}
                {s.revisions ? ` (${s.revisions} revision${s.revisions === 1 ? "" : "s"})` : ""}
              </td>
              <td>{s.minutes}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {report.scenes.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Scene</th>
              <th>Cost</th>
              <th>Runs</th>
            </tr>
          </thead>
          <tbody>
            {report.scenes.slice(0, 15).map((s) => (
              <tr key={s.sceneId}>
                <td>
                  {s.label ? `${s.label} ` : ""}
                  {s.title}
                </td>
                <td>{usd(s.costUsd)}</td>
                <td>{s.runs}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {report.runsWithoutCost > 0 && <p className="small muted">{runs(report.runsWithoutCost)} reported no cost: cancelled, failed, or made by the stand-in runner.</p>}
    </details>
  );
}
