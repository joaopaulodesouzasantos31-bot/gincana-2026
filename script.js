(function () {
  'use strict';

  const TEAMS = ['Itália', 'França', 'Polônia', 'Espanha'];
  const PATRONS = {
    'Itália': 'São Francisco de Assis',
    'França': 'Santos Padroeiro da França',
    'Polônia': 'São João Paulo II',
    'Espanha': 'Santa Teresa de Jesus'
  };
  const FIXED_POLAND = ['Luiz Miguel Santos', 'Neguin', 'Antony', 'Mariana Carvalho'];
  const DRAW_TOTAL = 68;
  const PLAYERS_PER_TEAM = 20;
  const STORAGE_KEY = 'gincana_data_v1';

  let state = {
    teams: {},
    players: [],
    matches: [],
    cards: [],
    draw: [],
    history: [],
    initialized: false
  };

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) state = JSON.parse(raw);
    } catch (e) {
      console.error('Erro ao carregar estado:', e);
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function initTeams() {
    TEAMS.forEach(name => {
      if (!state.teams[name]) {
        state.teams[name] = {
          name,
          patron: PATRONS[name],
          points: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          balance: 0
        };
      }
      if (!state.teams[name].patron) state.teams[name].patron = PATRONS[name];
      ['points', 'wins', 'draws', 'losses', 'goalsFor', 'goalsAgainst', 'balance'].forEach(k => {
        if (typeof state.teams[name][k] !== 'number') state.teams[name][k] = 0;
      });
    });
  }

  function initPlayers() {
    if (!Array.isArray(state.players)) state.players = [];
    let poland = state.players.filter(p => p.team === 'Polônia' && !p.fixed);
    FIXED_POLAND.forEach((nome, i) => {
      const idx = state.players.findIndex(p => p.name === nome && p.team === 'Polônia');
      if (idx < 0) {
        state.players.push({ id: generateId(), name: nome, team: 'Polônia', goals: 0, yellowCards: 0, redCards: 0, fixed: true });
      } else {
        state.players[idx].fixed = true;
      }
    });
    while (poland.length > PLAYERS_PER_TEAM - FIXED_POLAND.length) {
      const extra = poland.find(p => !p.fixed);
      if (!extra) break;
      state.players = state.players.filter(p => p.id !== extra.id);
      poland = state.players.filter(p => p.team === 'Polônia' && !p.fixed);
    }
    TEAMS.forEach(team => {
      const count = state.players.filter(p => p.team === team).length;
      for (let i = count; i < PLAYERS_PER_TEAM; i++) {
        state.players.push({ id: generateId(), name: `${team} Jogador ${i + 1}`, team, goals: 0, yellowCards: 0, redCards: 0, fixed: false });
      }
    });
  }

  function generateId() {
    return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 9);
  }

  function init() {
    loadState();
    initTeams();
    initPlayers();
    if (!Array.isArray(state.matches)) state.matches = [];
    if (!Array.isArray(state.cards)) state.cards = [];
    if (!Array.isArray(state.draw)) state.draw = [];
    if (!Array.isArray(state.history)) state.history = [];
    state.initialized = true;
    saveState();
  }

  function resetStorage() {
    if (confirm('Tem certeza que deseja resetar todos os dados?')) {
      localStorage.removeItem(STORAGE_KEY);
      state = { teams: {}, players: [], matches: [], cards: [], draw: [], history: [], initialized: false };
      init();
      renderAll();
    }
  }

  function updateTeamsStats() {
    TEAMS.forEach(t => {
      const team = state.teams[t];
      team.goalsFor = state.matches.reduce((s, m) => s + (m.teamA === t ? m.goalsA : (m.teamB === t ? m.goalsB : 0)), 0);
      team.goalsAgainst = state.matches.reduce((s, m) => s + (m.teamA === t ? m.goalsB : (m.teamB === t ? m.goalsA : 0)), 0);
      team.balance = team.goalsFor - team.goalsAgainst;
    });
  }

  function recalculateStandings() {
    TEAMS.forEach(t => {
      const team = state.teams[t];
      team.points = 0; team.wins = 0; team.draws = 0; team.losses = 0;
    });
    state.matches.forEach(m => {
      if (!m.finished) return;
      const a = state.teams[m.teamA], b = state.teams[m.teamB];
      if (m.goalsA > m.goalsB) { a.points += 3; a.wins += 1; b.losses += 1; }
      else if (m.goalsB > m.goalsA) { b.points += 3; b.wins += 1; a.losses += 1; }
      else { a.points += 1; a.draws += 1; b.points += 1; b.draws += 1; }
    });
    updateTeamsStats();
  }

  function recalculatePlayerStats() {
    state.players.forEach(p => {
      p.goals = state.matches.reduce((s, m) => s + (m.scorers || []).filter(g => g.playerId === p.id).reduce((x, g) => x + (g.count || 1), 0), 0);
      p.yellowCards = state.cards.filter(c => c.playerId === p.id && c.type === 'yellow').length;
      p.redCards = state.cards.filter(c => c.playerId === p.id && c.type === 'red').length;
    });
  }

  function teamOptions(selected = '') {
    return TEAMS.map(t => `<option value="${t}" ${t === selected ? 'selected' : ''}>${t}</option>`).join('');
  }

  function playerOptions(team, selected = '', exclude = '') {
    const list = state.players.filter(p => p.team === team && p.id !== exclude);
    return list.map(p => `<option value="${p.id}" ${p.id === selected ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('');
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function addLog(message) {
    state.history.unshift({ id: generateId(), message, date: new Date().toISOString() });
    if (state.history.length > 100) state.history.pop();
    saveState();
  }

  // Tabs
  function switchTab(id) {
    $$('.tab-panel').forEach(p => p.classList.remove('active'));
    $$('.tab-btn').forEach(b => b.classList.remove('active'));
    const panel = $(`#panel-${id}`);
    const btn = $(`[data-tab="${id}"]`);
    if (panel) panel.classList.add('active');
    if (btn) btn.classList.add('active');
    renderTab(id);
  }

  function renderTab(id) {
    if (id === 'teams') renderTeams();
    if (id === 'players') renderPlayers();
    if (id === 'matches') renderMatches();
    if (id === 'rankings') renderRankings();
    if (id === 'draw') renderDraw();
    if (id === 'history') renderHistory();
  }

  // Modals
  function openModal(id) {
    const modal = $(`#modal-${id}`);
    if (modal) modal.classList.add('active');
  }

  function closeModal(id) {
    const modal = $(`#modal-${id}`);
    if (modal) modal.classList.remove('active');
  }

  function closeAllModals() {
    $$('.modal').forEach(m => m.classList.remove('active'));
  }

  // Render teams
  function renderTeams() {
    const tbody = $('#teams-table tbody');
    if (!tbody) return;
    recalculateStandings();
    const sorted = [...TEAMS].sort((a, b) => {
      const ta = state.teams[a], tb = state.teams[b];
      if (tb.points !== ta.points) return tb.points - ta.points;
      return tb.balance - ta.balance;
    });
    tbody.innerHTML = sorted.map((t, i) => {
      const team = state.teams[t];
      return `<tr>
        <td>${i + 1}</td>
        <td><strong>${escapeHtml(t)}</strong><br><small>${escapeHtml(team.patron)}</small></td>
        <td>${team.points}</td>
        <td>${team.wins}</td>
        <td>${team.draws}</td>
        <td>${team.losses}</td>
        <td>${team.goalsFor}</td>
        <td>${team.goalsAgainst}</td>
        <td>${team.balance}</td>
        <td>
          <button class="btn-small btn-edit" data-team="${t}">Editar</button>
        </td>
      </tr>`;
    }).join('');
  }

  // Render players
  function renderPlayers() {
    const filter = $('#player-filter') ? $('#player-filter').value.trim() : '';
    const teamFilter = $('#player-team-filter') ? $('#player-team-filter').value : '';
    const tbody = $('#players-table tbody');
    if (!tbody) return;
    let list = state.players.filter(p => {
      const matchName = !filter || p.name.toLowerCase().includes(filter.toLowerCase());
      const matchTeam = !teamFilter || p.team === teamFilter;
      return matchName && matchTeam;
    });
    list.sort((a, b) => b.goals - a.goals || b.yellowCards - a.yellowCards);
    tbody.innerHTML = list.map(p => `<tr>
      <td>${escapeHtml(p.name)} ${p.fixed ? '<span class="badge">Fixo</span>' : ''}</td>
      <td>${escapeHtml(p.team)}</td>
      <td>${p.goals}</td>
      <td>${p.yellowCards}</td>
      <td>${p.redCards}</td>
      <td>
        <button class="btn-small btn-edit-player" data-id="${p.id}">Editar</button>
        <button class="btn-small btn-danger btn-delete-player" data-id="${p.id}" ${p.fixed ? 'disabled' : ''}>Deletar</button>
      </td>
    </tr>`).join('');
  }

  // Render matches
  function renderMatches() {
    const tbody = $('#matches-table tbody');
    if (!tbody) return;
    tbody.innerHTML = state.matches.map(m => `<tr>
      <td>${escapeHtml(m.teamA)} ${m.goalsA} x ${m.goalsB} ${escapeHtml(m.teamB)}</td>
      <td>${m.finished ? 'Finalizado' : 'Andamento'}</td>
      <td>${(m.scorers || []).length}</td>
      <td>
        <button class="btn-small btn-view-match" data-id="${m.id}">Ver</button>
        <button class="btn-small btn-edit-match" data-id="${m.id}">Editar</button>
        <button class="btn-small btn-danger btn-delete-match" data-id="${m.id}">Deletar</button>
      </td>
    </tr>`).join('');
  }

  // Render rankings
  function renderRankings() {
    recalculateStandings();
    recalculatePlayerStats();

    const teamList = [...TEAMS].sort((a, b) => {
      const ta = state.teams[a], tb = state.teams[b];
      if (tb.points !== ta.points) return tb.points - ta.points;
      return tb.balance - ta.balance;
    });
    const teamHtml = teamList.map((t, i) => {
      const team = state.teams[t];
      return `<li class="rank-item"><span class="rank-pos">${i + 1}</span> <span class="rank-name">${escapeHtml(t)}</span> <span class="rank-stat">${team.points} pts | SG ${team.balance}</span></li>`;
    }).join('');
    if ($('#rank-teams')) $('#rank-teams').innerHTML = teamHtml;

    const scorers = [...state.players].sort((a, b) => b.goals - a.goals).slice(0, 10);
    if ($('#rank-scorers')) $('#rank-scorers').innerHTML = scorers.map((p, i) => `<li class="rank-item"><span class="rank-pos">${i + 1}</span> <span class="rank-name">${escapeHtml(p.name)} (${escapeHtml(p.team)})</span> <span class="rank-stat">${p.goals} gols</span></li>`).join('');

    const cards = [...state.players].sort((a, b) => (b.yellowCards + b.redCards * 2) - (a.yellowCards + a.redCards * 2)).slice(0, 10);
    if ($('#rank-cards')) $('#rank-cards').innerHTML = cards.map((p, i) => `<li class="rank-item"><span class="rank-pos">${i + 1}</span> <span class="rank-name">${escapeHtml(p.name)} (${escapeHtml(p.team)})</span> <span class="rank-stat">🟨 ${p.yellowCards} | 🟥 ${p.redCards}</span></li>`).join('');
  }

  // Draw
  function renderDraw() {
    const list = $('#draw-list');
    if (!list) return;
    if (!state.draw.length) {
      list.innerHTML = '<p>Nenhum sorteio realizado.</p>';
      return;
    }
    list.innerHTML = state.draw.map((g, i) => {
      return `<div class="draw-group"><h4>Grupo ${i + 1} — ${escapeHtml(g.team)}</h4><ul>${g.members.map(m => `<li>${escapeHtml(m)}</li>`).join('')}</ul></div>`;
    }).join('');
  }

  function performDraw() {
    const participants = [];
    for (let i = 1; i <= DRAW_TOTAL; i++) participants.push(`Participante ${i}`);
    const shuffled = shuffle([...participants]);
    const groups = TEAMS.map(t => ({ team: t, members: [] }));
    FIXED_POLAND.forEach(name => {
      const idx = shuffled.indexOf(name);
      if (idx > -1) {
        shuffled.splice(idx, 1);
      }
      groups.find(g => g.team === 'Polônia').members.push(name);
    });
    shuffled.forEach((p, i) => groups[i % TEAMS.length].members.push(p));
    groups.forEach(g => g.members = shuffle(g.members));
    state.draw = groups;
    addLog('Sorteio realizado com 68 participantes.');
    saveState();
    animateDraw(groups);
  }

  function animateDraw(finalGroups) {
    const container = $('#draw-animation');
    if (!container) return;
    container.innerHTML = '<div class="spinner">Sorteando...</div>';
    container.classList.add('active');
    let step = 0;
    const interval = setInterval(() => {
      container.innerHTML = finalGroups.map(g => `<div class="draw-group-flash">${escapeHtml(g.team)}: ${escapeHtml(g.members[step % g.members.length] || '')}</div>`).join('');
      step++;
      if (step > 20) {
        clearInterval(interval);
        container.innerHTML = '';
        container.classList.remove('active');
        renderDraw();
      }
    }, 100);
  }

  function shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }

  // History
  function renderHistory() {
    const list = $('#history-list');
    if (!list) return;
    list.innerHTML = state.history.map(h => `<li>${new Date(h.date).toLocaleString()} — ${escapeHtml(h.message)}</li>`).join('');
  }

  // Forms
  function setupForms() {
    $('#form-add-player')?.addEventListener('submit', e => {
      e.preventDefault();
      const name = $('#player-name').value.trim();
      const team = $('#player-team').value;
      if (!name) return alert('Nome obrigatório.');
      if (team === 'Polônia' && FIXED_POLAND.includes(name)) return alert('Participante fixo na Polônia já existe.');
      const count = state.players.filter(p => p.team === team).length;
      if (count >= PLAYERS_PER_TEAM) return alert(`Limite de ${PLAYERS_PER_TEAM} jogadores por equipe.`);
      state.players.push({ id: generateId(), name, team, goals: 0, yellowCards: 0, redCards: 0, fixed: false });
      addLog(`Jogador ${name} adicionado ao ${team}.`);
      saveState();
      closeModal('player');
      e.target.reset();
      renderAll();
    });

    $('#form-edit-player')?.addEventListener('submit', e => {
      e.preventDefault();
      const id = $('#edit-player-id').value;
      const name = $('#edit-player-name').value.trim();
      const team = $('#edit-player-team').value;
      const p = state.players.find(x => x.id === id);
      if (!p) return;
      if (p.fixed && team !== 'Polônia') return alert('Participante fixo deve permanecer na Polônia.');
      if (!name) return alert('Nome obrigatório.');
      const oldTeam = p.team;
      if (team !== oldTeam) {
        const count = state.players.filter(x => x.team === team).length;
        if (count >= PLAYERS_PER_TEAM) return alert(`Limite de ${PLAYERS_PER_TEAM} jogadores por equipe.`);
      }
      p.name = name;
      p.team = team;
      addLog(`Jogador ${name} atualizado.`);
      saveState();
      closeModal('edit-player');
      renderAll();
    });

    $('#form-add-match')?.addEventListener('submit', e => {
      e.preventDefault();
      const teamA = $('#match-team-a').value;
      const teamB = $('#match-team-b').value;
      if (teamA === teamB) return alert('Equipes devem ser diferentes.');
      const match = { id: generateId(), teamA, teamB, goalsA: 0, goalsB: 0, finished: false, scorers: [], cards: [] };
      state.matches.push(match);
      addLog(`Partida ${teamA} x ${teamB} criada.`);
      saveState();
      closeModal('match');
      e.target.reset();
      renderAll();
      openMatchModal(match.id);
    });

    $('#form-match-score')?.addEventListener('submit', e => {
      e.preventDefault();
      const id = $('#score-match-id').value;
      const m = state.matches.find(x => x.id === id);
      if (!m) return;
      m.goalsA = parseInt($('#score-goals-a').value, 10) || 0;
      m.goalsB = parseInt($('#score-goals-b').value, 10) || 0;
      m.finished = $('#score-finished').checked;
      recalculateStandings();
      recalculatePlayerStats();
      addLog(`Placar atualizado: ${m.teamA} ${m.goalsA} x ${m.goalsB} ${m.teamB}.`);
      saveState();
      closeModal('score');
      renderAll();
    });

    $('#form-add-goal')?.addEventListener('submit', e => {
      e.preventDefault();
      const matchId = $('#goal-match-id').value;
      const m = state.matches.find(x => x.id === matchId);
      if (!m) return;
      const playerId = $('#goal-player').value;
      const count = parseInt($('#goal-count').value, 10) || 1;
      const player = state.players.find(p => p.id === playerId);
      if (!player) return;
      if (player.team !== m.teamA && player.team !== m.teamB) return alert('Jogador não pertence a nenhuma equipe da partida.');
      for (let i = 0; i < count; i++) m.scorers.push({ playerId, time: new Date().toISOString() });
      recalculatePlayerStats();
      recalculateStandings();
      addLog(`${player.name} marcou ${count} gol(s) em ${m.teamA} x ${m.teamB}.`);
      saveState();
      closeModal('goal');
      renderAll();
    });

    $('#form-add-card')?.addEventListener('submit', e => {
      e.preventDefault();
      const matchId = $('#card-match-id').value;
      const m = state.matches.find(x => x.id === matchId);
      if (!m) return;
      const playerId = $('#card-player').value;
      const type = $('#card-type').value;
      const player = state.players.find(p => p.id === playerId);
      if (!player) return;
      state.cards.push({ id: generateId(), matchId, playerId, type, time: new Date().toISOString() });
      recalculatePlayerStats();
      addLog(`${player.name} recebeu cartão ${type === 'yellow' ? 'amarelo' : 'vermelho'}.`);
      saveState();
      closeModal('card');
      renderAll();
    });

    $('#form-edit-team')?.addEventListener('submit', e => {
      e.preventDefault();
      const name = $('#edit-team-name').value;
      const patron = $('#edit-team-patron').value.trim();
      if (state.teams[name]) {
        state.teams[name].patron = patron || PATRONS[name];
        addLog(`Dados de ${name} atualizados.`);
        saveState();
        closeModal('edit-team');
        renderAll();
      }
    });
  }

  function openMatchModal(id) {
    const m = state.matches.find(x => x.id === id);
    if (!m) return;
    $('#score-match-id').value = m.id;
    $('#score-team-a').textContent = m.teamA;
    $('#score-team-b').textContent = m.teamB;
    $('#score-goals-a').value = m.goalsA;
    $('#score-goals-b').value = m.goalsB;
    $('#score-finished').checked = m.finished;
    openModal('score');
  }

  function openGoalModal(id) {
    const m = state.matches.find(x => x.id === id);
    if (!m) return;
    $('#goal-match-id').value = m.id;
    const sel = $('#goal-player');
    sel.innerHTML = `<optgroup label="${escapeHtml(m.teamA)}">${playerOptions(m.teamA)}</optgroup><optgroup label="${escapeHtml(m.teamB)}">${playerOptions(m.teamB)}</optgroup>`;
    openModal('goal');
  }

  function openCardModal(id) {
    const m = state.matches.find(x => x.id === id);
    if (!m) return;
    $('#card-match-id').value = m.id;
    const sel = $('#card-player');
    sel.innerHTML = `<optgroup label="${escapeHtml(m.teamA)}">${playerOptions(m.teamA)}</optgroup><optgroup label="${escapeHtml(m.teamB)}">${playerOptions(m.teamB)}</optgroup>`;
    openModal('card');
  }

  function openEditPlayerModal(id) {
    const p = state.players.find(x => x.id === id);
    if (!p) return;
    $('#edit-player-id').value = p.id;
    $('#edit-player-name').value = p.name;
    $('#edit-player-team').innerHTML = teamOptions(p.team);
    if (p.fixed) {
      $('#edit-player-team').disabled = true;
    } else {
      $('#edit-player-team').disabled = false;
    }
    openModal('edit-player');
  }

  function openEditTeamModal(name) {
    const t = state.teams[name];
    if (!t) return;
    $('#edit-team-name').value = t.name;
    $('#edit-team-patron').value = t.patron;
    openModal('edit-team');
  }

  function deletePlayer(id) {
    const p = state.players.find(x => x.id === id);
    if (!p) return;
    if (p.fixed) return alert('Não é possível remover participante fixo.');
    if (!confirm(`Remover ${p.name}?`)) return;
    state.players = state.players.filter(x => x.id !== id);
    state.matches.forEach(m => { m.scorers = (m.scorers || []).filter(s => s.playerId !== id); });
    state.cards = state.cards.filter(c => c.playerId !== id);
    addLog(`Jogador ${p.name} removido.`);
    saveState();
    renderAll();
  }

  function deleteMatch(id) {
    if (!confirm('Remover partida?')) return;
    state.matches = state.matches.filter(x => x.id !== id);
    state.cards = state.cards.filter(c => c.matchId !== id);
    recalculateStandings();
    recalculatePlayerStats();
    addLog('Partida removida.');
    saveState();
    renderAll();
  }

  function viewMatch(id) {
    const m = state.matches.find(x => x.id === id);
    if (!m) return;
    const scorerNames = (m.scorers || []).map(s => {
      const p = state.players.find(x => x.id === s.playerId);
      return p ? p.name : 'Desconhecido';
    });
    const cardList = state.cards.filter(c => c.matchId === id).map(c => {
      const p = state.players.find(x => x.id === c.playerId);
      return `${p ? p.name : '?'} — ${c.type === 'yellow' ? 'Amarelo' : 'Vermelho'}`;
    });
    alert(`${m.teamA} ${m.goalsA} x ${m.goalsB} ${m.teamB}\nStatus: ${m.finished ? 'Finalizado' : 'Andamento'}\nGols: ${scorerNames.join(', ') || 'nenhum'}\nCartões: ${cardList.join(', ') || 'nenhum'}`);
  }

  function renderAll() {
    renderTeams();
    renderPlayers();
    renderMatches();
    renderRankings();
    renderDraw();
    renderHistory();
  }

  function bindEvents() {
    $$('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    $$('.btn-open-modal').forEach(btn => {
      btn.addEventListener('click', () => openModal(btn.dataset.modal));
    });

    $$('.modal-close, .modal-backdrop').forEach(el => {
      el.addEventListener('click', () => closeAllModals());
    });

    $('#btn-reset')?.addEventListener('click', resetStorage);
    $('#btn-draw')?.addEventListener('click', performDraw);

    $('#player-filter')?.addEventListener('input', renderPlayers);
    $('#player-team-filter')?.addEventListener('change', renderPlayers);

    $('#match-team-a')?.addEventListener('change', () => { });

    document.addEventListener('click', e => {
      const target = e.target;
      if (target.matches('.btn-edit')) openEditTeamModal(target.dataset.team);
      if (target.matches('.btn-edit-player')) openEditPlayerModal(target.dataset.id);
      if (target.matches('.btn-delete-player')) deletePlayer(target.dataset.id);
      if (target.matches('.btn-edit-match')) openMatchModal(target.dataset.id);
      if (target.matches('.btn-delete-match')) deleteMatch(target.dataset.id);
      if (target.matches('.btn-view-match')) viewMatch(target.dataset.id);
      if (target.matches('.btn-add-goal')) openGoalModal(target.dataset.id);
      if (target.matches('.btn-add-card')) openCardModal(target.dataset.id);
    });
  }

  function injectCSS() {
    if ($('#gincana-style')) return;
    const style = document.createElement('style');
    style.id = 'gincana-style';
    style.textContent = `
      :root { --primary:#1a237e; --accent:#ff6f00; --bg:#f4f6f8; --card:#fff; }
      body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: var(--bg); margin:0; color:#222; }
      header { background: var(--primary); color:#fff; padding:1rem; text-align:center; }
      .tabs { display:flex; gap:.5rem; padding:1rem; background:#fff; flex-wrap:wrap; justify-content:center; }
      .tab-btn { padding:.6rem 1rem; border:0; background:#e0e0e0; cursor:pointer; border-radius:4px; }
      .tab-btn.active { background:var(--accent); color:#fff; }
      .container { max-width:1100px; margin:0 auto; padding:1rem; }
      .tab-panel { display:none; }
      .tab-panel.active { display:block; }
      .card { background:var(--card); border-radius:8px; padding:1rem; box-shadow:0 2px 6px rgba(0,0,0,.08); margin-bottom:1rem; }
      table { width:100%; border-collapse:collapse; margin-top:.5rem; }
      th, td { padding:.6rem; text-align:left; border-bottom:1px solid #e0e0e0; }
      .btn { padding:.6rem 1rem; border:0; border-radius:4px; cursor:pointer; background:var(--primary); color:#fff; }
      .btn-small { padding:.3rem .6rem; font-size:.85rem; border:0; border-radius:4px; cursor:pointer; background:#3949ab; color:#fff; margin-right:.2rem; }
      .btn-danger { background:#c62828; }
      .btn-edit { background:#1565c0; }
      .badge { background:#ff6f00; color:#fff; font-size:.7rem; padding:.15rem .4rem; border-radius:3px; }
      .modal { display:none; position:fixed; inset:0; z-index:100; align-items:center; justify-content:center; }
      .modal.active { display:flex; }
      .modal-backdrop { position:absolute; inset:0; background:rgba(0,0,0,.5); }
      .modal-content { position:relative; background:#fff; padding:1.5rem; border-radius:8px; width:90%; max-width:520px; max-height:90vh; overflow:auto; z-index:101; }
      .modal-close { position:absolute; top:.8rem; right:.8rem; cursor:pointer; font-size:1.2rem; background:none; border:none; }
      .form-row { margin-bottom:.8rem; }
      label { display:block; font-size:.9rem; margin-bottom:.3rem; }
      input, select { width:100%; padding:.5rem; border:1px solid #ccc; border-radius:4px; box-sizing:border-box; }
      .rank-list { list-style:none; padding:0; }
      .rank-item { display:flex; align-items:center; justify-content:space-between; padding:.5rem; border-bottom:1px solid #e0e0e0; }
      .rank-pos { font-weight:bold; width:2rem; }
      .rank-name { flex:1; padding:0 .5rem; }
      .rank-stat { color:#555; font-size:.9rem; }
      .draw-group { margin-bottom:1rem; }
      .draw-group h4 { margin:.3rem 0; }
      .draw-group ul { margin:0; padding-left:1.2rem; }
      .spinner { font-size:1.5rem; color:var(--accent); text-align:center; padding:2rem; }
      .draw-group-flash { padding:.5rem; background:#fff3e0; border-radius:4px; margin:.3rem; text-align:center; }
      #draw-animation.active { display:flex; flex-wrap:wrap; justify-content:center; }
      .actions { display:flex; gap:.5rem; flex-wrap:wrap; margin-bottom:1rem; }
      .filters { display:flex; gap:.5rem; margin-bottom:.5rem; flex-wrap:wrap; }
      .filters input, .filters select { width:auto; }
    `;
    document.head.appendChild(style);
  }

  function injectHTML() {
    if ($('#gincana-app')) return;
    const app = document.createElement('div');
    app.id = 'gincana-app';
    app.innerHTML = `
      <header><h1>Gincana Internacional</h1><p>Itália • França • Polônia • Espanha</p></header>
      <nav class="tabs">
        <button class="tab-btn active" data-tab="teams">Equipes</button>
        <button class="tab-btn" data-tab="players">Jogadores</button>
        <button class="tab-btn" data-tab="matches">Futsal</button>
        <button class="tab-btn" data-tab="rankings">Rankings</button>
        <button class="tab-btn" data-tab="draw">Sorteio</button>
        <button class="tab-btn" data-tab="history">Histórico</button>
      </nav>
      <main class="container">
        <div class="actions">
          <button class="btn btn-open-modal" data-modal="player">+ Jogador</button>
          <button class="btn btn-open-modal" data-modal="match">+ Partida</button>
          <button class="btn" id="btn-draw">Realizar Sorteio</button>
          <button class="btn btn-danger" id="btn-reset">Resetar Dados</button>
        </div>

        <section id="panel-teams" class="tab-panel active">
          <div class="card">
            <h2>Classificação</h2>
            <table id="teams-table"><thead><tr><th>#</th><th>Equipe / Padroeiro</th><th>Pts</th><th>V</th><th>E</th><th>D</th><th>GP</th><th>GC</th><th>SG</th><th></th></tr></thead><tbody></tbody></table>
          </div>
        </section>

        <section id="panel-players" class="tab-panel">
          <div class="card">
            <h2>Jogadores</h2>
            <div class="filters">
              <input type="text" id="player-filter" placeholder="Buscar nome">
              <select id="player-team-filter"><option value="">Todos</option>${teamOptions()}</select>
            </div>
            <table id="players-table"><thead><tr><th>Nome</th><th>Equipe</th><th>Gols</th><th>🟨</th><th>🟥</th><th></th></tr></thead><tbody></tbody></table>
          </div>
        </section>

        <section id="panel-matches" class="tab-panel">
          <div class="card">
            <h2>Partidas</h2>
            <table id="matches-table"><thead><tr><th>Confronto</th><th>Status</th><th>Gols</th><th></th></tr></thead><tbody></tbody></table>
          </div>
        </section>

        <section id="panel-rankings" class="tab-panel">
          <div class="card"><h2>Classificação por Equipes</h2><ul id="rank-teams" class="rank-list"></ul></div>
          <div class="card"><h2>Artilharia</h2><ul id="rank-scorers" class="rank-list"></ul></div>
          <div class="card"><h2>Cartões</h2><ul id="rank-cards" class="rank-list"></ul></div>
        </section>

        <section id="panel-draw" class="tab-panel">
          <div class="card">
            <h2>Sorteio</h2>
            <div id="draw-animation"></div>
            <div id="draw-list"></div>
          </div>
        </section>

        <section id="panel-history" class="tab-panel">
          <div class="card"><h2>Histórico</h2><ul id="history-list"></ul></div>
        </section>
      </main>

      <div id="modal-player" class="modal"><div class="modal-backdrop"></div><div class="modal-content">
        <button class="modal-close">&times;</button><h3>Adicionar Jogador</h3>
        <form id="form-add-player">
          <div class="form-row"><label>Nome</label><input type="text" id="player-name" required></div>
          <div class="form-row"><label>Equipe</label><select id="player-team">${teamOptions('Polônia')}</select></div>
          <button class="btn" type="submit">Salvar</button>
        </form>
      </div></div>

      <div id="modal-edit-player" class="modal"><div class="modal-backdrop"></div><div class="modal-content">
        <button class="modal-close">&times;</button><h3>Editar Jogador</h3>
        <form id="form-edit-player">
          <input type="hidden" id="edit-player-id">
          <div class="form-row"><label>Nome</label><input type="text" id="edit-player-name" required></div>
          <div class="form-row"><label>Equipe</label><select id="edit-player-team">${teamOptions()}</select></div>
          <button class="btn" type="submit">Salvar</button>
        </form>
      </div></div>

      <div id="modal-edit-team" class="modal"><div class="modal-backdrop"></div><div class="modal-content">
        <button class="modal-close">&times;</button><h3>Editar Equipe</h3>
        <form id="form-edit-team">
          <input type="hidden" id="edit-team-name">
          <div class="form-row"><label>Santo Padroeiro</label><input type="text" id="edit-team-patron" required></div>
          <button class="btn" type="submit">Salvar</button>
        </form>
      </div></div>

      <div id="modal-match" class="modal"><div class="modal-backdrop"></div><div class="modal-content">
        <button class="modal-close">&times;</button><h3>Nova Partida</h3>
        <form id="form-add-match">
          <div class="form-row"><label>Equipe A</label><select id="match-team-a">${teamOptions('Itália')}</select></div>
          <div class="form-row"><label>Equipe B</label><select id="match-team-b">${teamOptions('França')}</select></div>
          <button class="btn" type="submit">Criar</button>
        </form>
      </div></div>

      <div id="modal-score" class="modal"><div class="modal-backdrop"></div><div class="modal-content">
        <button class="modal-close">&times;</button><h3>Placar</h3>
        <form id="form-match-score">
          <input type="hidden" id="score-match-id">
          <div class="form-row"><label><span id="score-team-a"></span></label><input type="number" id="score-goals-a" min="0" value="0" required></div>
          <div class="form-row"><label><span id="score-team-b"></span></label><input type="number" id="score-goals-b" min="0" value="0" required></div>
          <div class="form-row"><label><input type="checkbox" id="score-finished"> Finalizado</label></div>
          <button class="btn" type="submit">Salvar Placar</button>
          <button class="btn btn-small btn-add-goal" type="button">+ Gol</button>
          <button class="btn btn-small btn-add-card" type="button">+ Cartão</button>
        </form>
      </div></div>

      <div id="modal-goal" class="modal"><div class="modal-backdrop"></div><div class="modal-content">
        <button class="modal-close">&times;</button><h3>Registrar Gol</h3>
        <form id="form-add-goal">
          <input type="hidden" id="goal-match-id">
          <div class="form-row"><label>Jogador</label><select id="goal-player" required></select></div>
          <div class="form-row"><label>Quantidade</label><input type="number" id="goal-count" min="1" value="1" required></div>
          <button class="btn" type="submit">Salvar</button>
        </form>
      </div></div>

      <div id="modal-card" class="modal"><div class="modal-backdrop"></div><div class="modal-content">
        <button class="modal-close">&times;</button><h3>Registrar Cartão</h3>
        <form id="form-add-card">
          <input type="hidden" id="card-match-id">
          <div class="form-row"><label>Jogador</label><select id="card-player" required></select></div>
          <div class="form-row"><label>Tipo</label><select id="card-type"><option value="yellow">Amarelo</option><option value="red">Vermelho</option></select></div>
          <button class="btn" type="submit">Salvar</button>
        </form>
      </div></div>
    `;
    document.body.appendChild(app);
  }

  document.addEventListener('DOMContentLoaded', () => {
    injectCSS();
    injectHTML();
    init();
    setupForms();
    bindEvents();
    renderAll();
  });
})();