import { useEffect, useState } from "react";
import { api } from "../api/client";
import RevisionComparison, { SolutionPhoto } from "./RevisionComparison";

function compareCriteria(before, after) {
  if (!before) return before;
  const earlier = new Map((before.criterion_feedbacks || []).map((item) => [item.criterion, item]));
  const current = new Map((after.criterion_feedbacks || []).map((item) => [item.criterion, item]));
  const changes = [];

  for (const item of earlier.values()) {
    if (item.passed) continue;
    const latest = current.get(item.criterion);
    const status = !latest || after.verdict === "unclear" ? "unclear"
      : latest.passed ? (before.verdict === "unclear" ? "verified" : "fixed") : "open";
    changes.push({
      id: item.criterion,
      status,
      title: item.criterion_title,
      earlier: item.comment,
      explanation: latest?.comment,
    });
  }

  if (after.verdict !== "unclear") {
    for (const item of current.values()) {
      if (item.passed || earlier.get(item.criterion)?.passed === false) continue;
      changes.push({ id: item.criterion, status: "new", title: item.criterion_title, explanation: item.comment });
    }
  }

  return changes;
}

export default function WrittenComparison({ source, version, review }) {
  const [earlier, setEarlier] = useState();

  useEffect(() => {
    let active = true;
    api("/versions/" + source.id + "/review/")
      .then((feedback) => { if (active) setEarlier(feedback); })
      .catch(() => { if (active) setEarlier(null); });
    return () => { active = false; };
  }, [source.id]);

  function display(item, feedback) {
    return {
      text: item.code_or_answer,
      number: item.version_number,
      summary: feedback?.summary,
      photo: item.has_solution_photo ? <SolutionPhoto versionId={item.id} /> : null,
    };
  }

  return <RevisionComparison before={display(source, earlier)} after={display(version, review)} changes={compareCriteria(earlier, review)} />;
}
