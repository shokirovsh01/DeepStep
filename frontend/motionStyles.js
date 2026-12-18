// Keep native defaults. Only an explicit override opts into the full rules.
export const motionStyles = {
  postcssPlugin: "deepstep-motion",
  Once(root) {
    const entries = [];
    root.walkAtRules("media", rule => {
      if (/prefers-reduced-motion/.test(rule.params)) entries.push(rule);
    });
    for (const media of entries) {
      const full = media.params.includes("no-preference");
      const branch = full ? media.cloneAfter({params:media.params.replace("no-preference","reduce")}) : media;
      const guard = full ? ":where([data-force-motion])" : ":where(:not([data-force-motion]))";
      branch.walkRules(rule => {
        if (rule.parent.name?.endsWith("keyframes")) return;
        rule.selectors = rule.selectors.map(selector =>
          /^(html\b|:root)/.test(selector)
            ? selector.replace(/^(html|:root)/, "$1"+guard)
            : ":where(html)"+guard+" "+selector
        );
      });
    }
  }
};
