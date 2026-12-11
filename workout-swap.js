const similarExercises = [
  ['shoulder','db-shoulder','barbell-overhead-press'],
  ['lateral','cable-lateral','machine-lateral-raise'],
  ['reverse','facepull'],
  ['incline-db','incline-machine','incline-barbell-bench'],
  ['chest-press','flat-db','bench','pushup'],
  ['fly','cable-fly'],
  ['lat','neutral-lat','pullup','assisted-pull','chinup'],
  ['row','tbar','cable-row','one-arm-db-row','barbell-row','inverted-row'],
  ['legpress','hack-squat','goblet','squat','split-squat','lunge'],
  ['seated-curl','lying-curl'],
  ['rdl','db-rdl','deadlift'],
  ['hip','barbell-hip-thrust','glute-bridge'],
  ['calf','standing-calf'],
  ['preacher','incline-curl','db-curl','cable-curl','hammer','ez-curl'],
  ['pushdown','straight-pushdown']
];

function currentExercise(d, original) {
  return d.replacements?.[original] ?? original;
}

function validDraftExercises(d, planned) {
  if (!d.rows || !planned.every(id => Array.isArray(d.rows[id]) && d.rows[id].length)) return false;
  if (d.replacements === undefined) return true;
  if (!d.replacements || typeof d.replacements !== 'object' || Array.isArray(d.replacements)) return false;
  const entries = Object.entries(d.replacements);
  return entries.every(([original, id]) => planned.includes(original) &&
    typeof id === 'string' && Object.hasOwn(byId, id) && !planned.includes(id) &&
    Array.isArray(d.rows[id]) && d.rows[id].length) &&
    new Set(entries.map(([, id]) => id)).size === entries.length;
}

function activeExercises(d) {
  return PLAN[day][3].map(original => currentExercise(d, original));
}

function completedSet(row) {
  return row.done && valid(row);
}

function workoutSets(d) {
  const active = activeExercises(d);
  const current = active.map(id => [id, d.rows[id]]);
  const earlier = Object.entries(d.rows)
    .filter(([id]) => Object.hasOwn(byId, id) && !active.includes(id))
    .map(([id, sets]) => [id, sets.filter(completedSet)])
    .filter(([, sets]) => sets.length);
  const entries = [...current, ...earlier];
  const rows = entries.flatMap(([, sets]) => sets);
  const done = rows.filter(completedSet).length;
  return {entries, earlier, done, total:rows.length, percent:Math.round(100 * done / Math.max(1, rows.length))};
}

function searchText(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ı', 'i').replace(/[^a-z0-9]+/g, ' ').trim();
}

function matchesExercise(e, term, group = '') {
  if (!term) return true;
  const haystack = searchText(`${e.name} ${e.muscle} ${group} ${(e.aliases || []).join(' ')} ${e.cue}`);
  return term.split(' ').every(word => haystack.includes(word));
}

function replacementChoices(d, original) {
  const reserved = new Set([...PLAN[day][3], ...activeExercises(d)]);
  return DB.filter(e => !reserved.has(e.id) || (e.id === original && currentExercise(d, original) !== original));
}

function replacementOptions(original, query) {
  const d = draft();
  const source = byId[currentExercise(d, original)];
  const pattern = similarExercises.find(ids => ids.includes(source.id));
  const term = searchText(query);
  const choices = replacementChoices(d, original).filter(e => matchesExercise(e, term));
  const related = choices.filter(e => e.id === original || pattern?.includes(e.id) || e.muscle === source.muscle);
  const other = choices.filter(e => !related.includes(e));
  // Keep the original movement and close substitutes above matches from the same muscle group.
  const priority = [...new Set([original, ...(pattern || [])])];
  const ordered = priority.map(id => related.find(e => e.id === id)).filter(Boolean);
  ordered.push(...related.filter(e => !priority.includes(e.id)));
  const buttons = items => items.map(e => `<button type="button" class="swap-choice" onclick="replaceExercise('${original}','${e.id}')"><strong>${esc(e.name)}</strong><span class="small">${e.id === original ? 'Planlanan hareket' : esc(e.muscle)}</span></button>`).join('');
  if (!choices.length) return '<p class="muted">Hareket bulunamadı.</p>';
  if (term || !ordered.length) return buttons([...ordered, ...other]);
  return `<div class="swap-list"><h3>Yakın alternatifler</h3>${buttons(ordered)}</div>${other.length ? `<details class="swap-list"><summary>Diğer hareketler</summary>${buttons(other)}</details>` : ''}`;
}

function filterReplacements(original, query) {
  $('swap-options').innerHTML = replacementOptions(original, query);
}

function showExerciseChange(original) {
  const d = draft();
  const dialog = $('swapDialog');
  dialog.innerHTML = `<form method="dialog" class="row swap-header"><h2 id="swap-title">Hareketi değiştir</h2><button>Kapat</button></form>
    <p><strong>${esc(byId[currentExercise(d, original)].name)}</strong></p>
    <p class="small">Seçimin bu antrenmana uygulanır. Girdiğin setler taslakta kalır.</p>
    <label for="swap-search">Alternatif ara</label>
    <input id="swap-search" type="search" placeholder="Örn. dambıl, shoulder press" oninput="filterReplacements('${original}',this.value)">
    <div id="swap-options">${replacementOptions(original, '')}</div>`;
  dialog.showModal();
}

function replaceExercise(original, id) {
  if (page !== 'workout' || !PLAN[day][3].includes(original)) return;
  const d = draft();
  if (!replacementChoices(d, original).some(e => e.id === id)) return;
  if (id === original) {
    delete d.replacements[original];
  } else {
    d.replacements ??= {};
    d.replacements[original] = id;
    d.rows[id] ??= Array.from({length:setTarget(byId[id], d)}, (_, i) => blank(byId[id], i));
  }
  const dialog = $('swapDialog');
  if (dialog.open) dialog.close();
  if (!save()) return;
  render();
  const card = $('ex-' + id);
  card?.querySelector('.swap-action')?.focus({preventScroll:true});
  card?.scrollIntoView({block:'start'});
}
