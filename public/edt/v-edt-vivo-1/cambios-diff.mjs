export function computeLineDiff(beforeVal, afterVal) {
  const norm = v => (Array.isArray(v) ? v.join('\n') : String(v ?? '')).replace(/\r\n/g, '\n');
  const a = norm(beforeVal).split('\n');
  const b = norm(afterVal).split('\n');
  if (a.length * b.length > 40000) {
    return {
      reliable: false,
      beforeLines: a.map(text => ({ kind: 'same', text })),
      afterLines: b.map(text => ({ kind: 'same', text }))
    };
  }
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const beforeLines = [];
  const afterLines = [];
  let i = 0, j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      beforeLines.push({ kind: 'same', text: a[i] });
      afterLines.push({ kind: 'same', text: b[j] });
      i++; j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      beforeLines.push({ kind: 'rem', text: a[i] });
      i++;
    } else {
      afterLines.push({ kind: 'add', text: b[j] });
      j++;
    }
  }
  while (i < m) { beforeLines.push({ kind: 'rem', text: a[i++] }); }
  while (j < n) { afterLines.push({ kind: 'add', text: b[j++] }); }
  return { reliable: true, beforeLines, afterLines };
}

export function formatStateTransition(prevState, nextState, normalizeState, stateLabel) {
  if (prevState == null || nextState == null) return null;
  const p = normalizeState(prevState);
  const n = normalizeState(nextState);
  if (!p || !n || p === n) return null;
  return {
    fromKey: p,
    toKey: n,
    fromLabel: String(stateLabel(p) || prevState),
    toLabel: String(stateLabel(n) || nextState)
  };
}
