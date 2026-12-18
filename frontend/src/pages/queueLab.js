export function advance(jobs, running) {
  if (!running) return jobs;
  const active = jobs.find(j => j.state === "active");
  if (active) {
    const fail = active.fail && active.attempt === 1;
    const rest = jobs.filter(j => j !== active);
    return [...rest, {...active, state: fail ? "retry" : "done"}];
  }
  const next = jobs.find(j => ["queued", "retry"].includes(j.state));
  return jobs.map(j => j === next ? {...j, state:"active", attempt:j.attempt+1} : j);
}
