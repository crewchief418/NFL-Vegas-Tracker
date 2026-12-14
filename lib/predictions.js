import { buildSimulationValidation } from "./simulation-validation.js";
// Independent version namespace for the team spread/total model.
export const MODEL_VERSION = "team-ats-ou-v3-team-units";

const LEAGUE_AVERAGE_POINTS = 22.5;
const ELO_K = 20;
const HOME_ADVANTAGE = 55;
const ELO_TO_POINTS = 28;
const LOGIT_WIN_SCALE = 7.5;
const LOGIT_MARGIN_SCALE = 6.8;
const LOGIT_TOTAL_SCALE = 6.5;
const RECENT_GAMES = 10;

function logistic(value) {
  return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, value))));
}
function round(value, digits = 3) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
function gameOrder(a, b) {
  const date = String(a.game_date).localeCompare(String(b.game_date));
  if (date) return date;
  const time = String(a.game_time || "").localeCompare(String(b.game_time || ""));
  if (time) return time;
  return Number(a.source_game_id) - Number(b.source_game_id);
}
function ensureTeam(state, name) {
  if (!state.ratings.has(name)) state.ratings.set(name, 1500);
  if (!state.recent.has(name)) state.recent.set(name, []);
}
function recentAverage(state, team, field) {
  const rows = state.recent.get(team) || [];
  if (!rows.length) return { value: LEAGUE_AVERAGE_POINTS, count: 0 };
  const mean = rows.reduce((sum, row) => sum + row[field], 0) / rows.length;
  const weight = rows.length / (rows.length + 4);
  return { value: LEAGUE_AVERAGE_POINTS + (mean - LEAGUE_AVERAGE_POINTS) * weight, count: rows.length };
}
function metricAverage(rows, keys) {
  const values = (rows || []).map(row => {
    for (const key of keys) {
      const raw = row?.payload?.[key] ?? row?.[key];
      const value = Number(raw);
      if (raw !== undefined && raw !== null && raw !== "" && Number.isFinite(value)) return value;
    }
    return null;
  }).filter(value => value !== null);
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}
function teamYardsPerPlay(rows) {
  const direct = metricAverage(rows, ["yards_per_play", "off_yards_per_play"]);
  if (direct !== null) return direct;
  const derived = (rows || []).map(row => {
    const p = row?.payload || row || {};
    const yards = Number(p.passing_yards) + Number(p.rushing_yards);
    const plays = Number(p.attempts) + Number(p.carries ?? p.rushing_attempts ?? p.rush_attempts) + Number(p.sacks_suffered || 0);
    return Number.isFinite(yards) && Number.isFinite(plays) && plays > 0 ? yards / plays : null;
  }).filter(value => value !== null);
  return derived.length ? derived.reduce((sum,value)=>sum+value,0)/derived.length : null;
}
function teamTurnovers(rows) {
  const direct = metricAverage(rows, ["turnovers", "total_turnovers", "turnovers_lost"]);
  if (direct !== null) return direct;
  const interceptions = metricAverage(rows, ["passing_interceptions"]);
  const fumbles = metricAverage(rows, ["fumbles_lost", "sack_fumbles_lost", "rushing_fumbles_lost"]);
  return interceptions === null && fumbles === null ? null : (interceptions || 0) + (fumbles || 0);
}
function rateFromTotals(rows, numeratorKeys, denominatorKeys) {
  const values = (rows || []).map(row => {
    const p = row?.payload || row || {};
    const numerator = Number(numeratorKeys.map(key => p[key]).find(value => value !== undefined && value !== null && value !== ""));
    const denominator = Number(denominatorKeys.map(key => p[key]).find(value => value !== undefined && value !== null && value !== ""));
    return Number.isFinite(numerator) && Number.isFinite(denominator) && denominator > 0 ? numerator / denominator : null;
  }).filter(value => value !== null);
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}
function teamOffenseEpa(rows) {
  const direct = metricAverage(rows, ["off_epa_per_play", "offensive_epa_per_play", "epa_per_play"]);
  if (direct !== null) return direct;
  const aggregate = rateFromTotals(rows, ["off_epa", "offensive_epa"], ["off_plays", "offensive_plays"]);
  if (aggregate !== null) return aggregate;
  const values = (rows || []).map(row => {
    const p = row?.payload || row || {};
    const passing = Number(p.passing_epa);
    const rushing = Number(p.rushing_epa);
    const plays = Number(p.attempts || 0) + Number(p.sacks_suffered || 0) + Number(p.carries ?? p.rushing_attempts ?? 0);
    return Number.isFinite(passing) && Number.isFinite(rushing) && plays > 0 ? (passing + rushing) / plays : null;
  }).filter(value => value !== null);
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}
function teamUnitMetrics(rows, defensiveRows = []) {
  const offenseEpa = teamOffenseEpa(rows);
  // Defensive rows are the recent offensive performances of opponents against this team.
  const defenseEpaAllowed = teamOffenseEpa(defensiveRows);
  const specialTeamsEpa = metricAverage(rows, ["st_epa_per_play", "special_teams_epa_per_play", "special_teams_epa"]);
  const sackRate = rateFromTotals(rows, ["sacks_suffered"], ["attempts"]);
  const turnovers = teamTurnovers(rows);
  return { offenseEpa, defenseEpaAllowed, specialTeamsEpa, sackRate, turnovers, yardsPerPlay: teamYardsPerPlay(rows) };
}
function teamUnitAdjustments(homeRows, awayRows, homeDefenseRows = [], awayDefenseRows = []) {
  const home = teamUnitMetrics(homeRows, homeDefenseRows);
  const away = teamUnitMetrics(awayRows, awayDefenseRows);
  const parts = {
    offense: home.offenseEpa !== null && away.offenseEpa !== null ? (home.offenseEpa - away.offenseEpa) * 8 : 0,
    defense: home.defenseEpaAllowed !== null && away.defenseEpaAllowed !== null ? (away.defenseEpaAllowed - home.defenseEpaAllowed) * 8 : 0,
    specialTeams: home.specialTeamsEpa !== null && away.specialTeamsEpa !== null ? (home.specialTeamsEpa - away.specialTeamsEpa) * 4 : 0,
    passProtection: home.sackRate !== null && away.sackRate !== null ? (away.sackRate - home.sackRate) * 8 : 0
  };
  const available = [
    home.offenseEpa !== null && away.offenseEpa !== null,
    home.defenseEpaAllowed !== null && away.defenseEpaAllowed !== null,
    home.specialTeamsEpa !== null && away.specialTeamsEpa !== null,
    home.sackRate !== null && away.sackRate !== null
  ].filter(Boolean).length;
  const margin = available ? Math.max(-2.5, Math.min(2.5, Object.values(parts).reduce((sum, value) => sum + value, 0))) : 0;
  const total = home.offenseEpa !== null && away.offenseEpa !== null
    && home.defenseEpaAllowed !== null && away.defenseEpaAllowed !== null
    ? Math.max(-2, Math.min(2, ((home.offenseEpa - away.defenseEpaAllowed) + (away.offenseEpa - home.defenseEpaAllowed)) * 4))
    : 0;
  return { home, away, parts, margin: round(margin, 2), total: round(total, 2), available };
}
function quarterbackImpact(injuries, qbStats) {
  const totals = new Map();
  for (const row of qbStats || []) {
    const name = row.player_name || "";
    if (!name) continue;
    const attempts = Number(row.payload?.attempts ?? row.payload?.passing_attempts ?? 0) || 0;
    totals.set(name, (totals.get(name) || 0) + attempts);
  }
  const likelyStarter = [...totals.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0];
  if (!likelyStarter) return { points: 0, player: null, status: null, stats: [] };
  const stats = (qbStats || []).filter(row => row.player_name === likelyStarter);
  const player = (injuries || []).find(row => String(row.position || "").toUpperCase() === "QB"
    && String(row.player_name || "").toLowerCase() === likelyStarter.toLowerCase()
    && /out|doubtful|questionable/i.test(String(row.report_status || "")));
  if (!player) return { points: 0, player: likelyStarter, status: null, stats };
  const status = String(player.report_status).toLowerCase();
  const points = status.includes("out") ? 3.5 : status.includes("doubtful") ? 2 : 0.75;
  return { points, player: player.player_name || likelyStarter, status: player.report_status, stats };
}
function supportingPlayerInjuryImpact(injuries, playerStats) {
  const weights={RB:0.55,WR:0.42,TE:0.30,FB:0.25,OT:0.32,LT:0.32,RT:0.32,OG:0.28,LG:0.28,RG:0.28,C:0.28,G:0.28,T:0.28,
    DE:0.34,DT:0.32,NT:0.28,DL:0.32,EDGE:0.34,LB:0.30,ILB:0.30,OLB:0.30,MLB:0.30,CB:0.34,DB:0.30,S:0.30,FS:0.30,SS:0.30,K:0.18,P:0.12,LS:0.08};
  let points=0;
  const affected=[];
  const seen=new Set();
  for(const injury of injuries||[]){
    const position=String(injury.position||"").toUpperCase();
    if(position==="QB"||!weights[position])continue;
    const status=String(injury.report_status||"").toLowerCase();
    const practice=String(injury.practice_status||"").toLowerCase();
    const severity=status.includes("out")||status.includes("injured reserve")?1:
      status.includes("doubtful") ? 0.7 : status.includes("questionable") ? 0.3 :
      practice.includes("did not participate")||practice==="dnp" ? 0.2 : practice.includes("limited") ? 0.1 : 0;
    if(!severity)continue;
    const key=String(injury.player_id||injury.player_name).toLowerCase();
    if(seen.has(key))continue;
    seen.add(key);
    const rows=(playerStats||[]).filter(row=>
      String(row.player_id||"").toLowerCase()===String(injury.player_id||"").toLowerCase()||
      String(row.player_name||"").toLowerCase()===String(injury.player_name||"").toLowerCase());
    const ppg=metricAverage(rows,["fantasy_points_ppr","fantasy_points"]);
    const defensiveProduction=metricAverage(rows,["def_sacks","def_interceptions","def_tackles_solo"]);
    const kickingProduction=metricAverage(rows,["fg_made","pat_made"]);
    const defensivePositions=["DE","DT","NT","DL","EDGE","LB","ILB","OLB","MLB","CB","DB","S","FS","SS"];
    const specialTeamsPositions=["K","P","LS"];
    const production=defensivePositions.includes(position)
      ? defensiveProduction===null?null:defensiveProduction/4
      : specialTeamsPositions.includes(position)
        ? kickingProduction===null?null:kickingProduction/2
        : ppg;
    const roleFactor=production==null?1:Math.max(.55,Math.min(1.5,.65+production/18));
    const impact=weights[position]*severity*roleFactor;
    points+=impact;
    affected.push({player:injury.player_name,position,status:injury.report_status||injury.practice_status,impact:round(impact,2)});
  }
  return {points:Math.min(2,points),players:affected};
}
function predictGame(game, state, external = {}, modelParams = {}) {
  ensureTeam(state, game.away_team);
  ensureTeam(state, game.home_team);
  const awayRating = state.ratings.get(game.away_team);
  const homeRating = state.ratings.get(game.home_team);
  const eloDiff = homeRating - awayRating + HOME_ADVANTAGE;
  const eloMargin = eloDiff / ELO_TO_POINTS;
  const homeOffense = recentAverage(state, game.home_team, "scored");
  const homeDefense = recentAverage(state, game.home_team, "allowed");
  const awayOffense = recentAverage(state, game.away_team, "scored");
  const awayDefense = recentAverage(state, game.away_team, "allowed");
  const projectedHomeFromForm = (homeOffense.value + awayDefense.value) / 2;
  const projectedAwayFromForm = (awayOffense.value + homeDefense.value) / 2;
  const formMargin = projectedHomeFromForm - projectedAwayFromForm;
  const formTotal = projectedHomeFromForm + projectedAwayFromForm;
  const homeYpp = teamYardsPerPlay(external.homeTeamStats);
  const awayYpp = teamYardsPerPlay(external.awayTeamStats);
  const homeTurnovers = teamTurnovers(external.homeTeamStats);
  const awayTurnovers = teamTurnovers(external.awayTeamStats);
  const unitAdjustments = teamUnitAdjustments(external.homeTeamStats, external.awayTeamStats, external.homeDefenseStats, external.awayDefenseStats);
  const fallbackEfficiency = homeYpp !== null && awayYpp !== null ? (homeYpp - awayYpp) * 0.6 : 0;
  const turnoverAdjustment = homeTurnovers !== null && awayTurnovers !== null
    ? (awayTurnovers - homeTurnovers) * 0.2 : 0;
  const teamEfficiencyAdjustment = Math.max(-2.5, Math.min(2.5,
    (unitAdjustments.available ? unitAdjustments.margin : fallbackEfficiency) + turnoverAdjustment));
  const homeQB = quarterbackImpact(external.homeInjuries, external.homeQBStats);
  const awayQB = quarterbackImpact(external.awayInjuries, external.awayQBStats);
  const homeQbEpa = metricAverage(homeQB.stats, ["passing_epa"]);
  const awayQbEpa = metricAverage(awayQB.stats, ["passing_epa"]);
  // QB performance is represented inside team offensive efficiency, not added a second time.
  const injuryAdjustment = awayQB.points - homeQB.points;
  const homeSkillInjuries = supportingPlayerInjuryImpact(external.homeInjuries, external.homePlayerStats);
  const awaySkillInjuries = supportingPlayerInjuryImpact(external.awayInjuries, external.awayPlayerStats);
  const skillPositionInjuryAdjustment = awaySkillInjuries.points - homeSkillInjuries.points;
  const weather = external.weather || null;
  const wind = weather?.wind_max_mph == null ? NaN : Number(weather.wind_max_mph);
  const precipitation = weather?.precipitation_in == null ? NaN : Number(weather.precipitation_in);
  const temperature = weather?.temperature_min_f == null ? NaN : Number(weather.temperature_min_f);
  const windPenalty = Number.isFinite(wind) ? Math.max(0, Math.min(2.5, (wind - 18) * 0.12)) : 0;
  const rainPenalty = Number.isFinite(precipitation) && precipitation >= 0.2 ? 0.4 : 0;
  const coldPenalty = Number.isFinite(temperature) && temperature <= 25 ? 0.4 : 0;
  const weatherTotalAdjustment = windPenalty + rainPenalty + coldPenalty;
  const eloWeight = Number.isFinite(Number(modelParams.eloWeight)) ? Number(modelParams.eloWeight) : 0.62;
  const formWeight = 1 - eloWeight;
  const predictedHomeMargin = eloWeight * eloMargin + formWeight * formMargin + teamEfficiencyAdjustment + injuryAdjustment + skillPositionInjuryAdjustment;
  const totalWeight = Number.isFinite(Number(modelParams.totalWeight)) ? Number(modelParams.totalWeight) : 1;
  const predictedTotalPoints = Math.max(20, Math.min(65, 45 + totalWeight * (formTotal - 45) + unitAdjustments.total - weatherTotalAdjustment));
  const homeWinProbability = logistic(predictedHomeMargin / LOGIT_WIN_SCALE);
  const spread = game.spread_points == null ? null : Number(game.spread_points);
  const totalLine = game.over_under_line == null ? null : Number(game.over_under_line);
  const homeCoverProbability = spread == null ? null : logistic((predictedHomeMargin - spread) / LOGIT_MARGIN_SCALE);
  const overProbability = totalLine == null ? null : logistic((predictedTotalPoints - totalLine) / LOGIT_TOTAL_SCALE);
  const sampleSize = Math.min(homeOffense.count, awayOffense.count);
  const confidence = Math.abs(homeWinProbability - 0.5) >= 0.22 ? "High" : Math.abs(homeWinProbability - 0.5) >= 0.12 ? "Moderate" : "Low";
  return {
    competition_type: game.competition_type,
    source_game_id: Number(game.source_game_id),
    season: Number(game.season),
    game_date: String(game.game_date).slice(0, 10),
    game_time: game.game_time || null,
    away_team: game.away_team,
    home_team: game.home_team,
    spread_points: spread,
    over_under_line: totalLine,
    predicted_home_win_probability: round(homeWinProbability),
    predicted_home_cover_probability: homeCoverProbability == null ? null : round(homeCoverProbability),
    predicted_over_probability: overProbability == null ? null : round(overProbability),
    predicted_home_margin: round(predictedHomeMargin, 2),
    predicted_total_points: round(predictedTotalPoints, 2),
    confidence,
    sample_size: sampleSize,
    feature_snapshot: {
      home_elo: round(homeRating, 1),
      away_elo: round(awayRating, 1),
      elo_difference_with_home_field: round(eloDiff, 1),
      home_recent_games: homeOffense.count,
      away_recent_games: awayOffense.count,
      home_recent_scoring: round(homeOffense.value, 2),
      away_recent_scoring: round(awayOffense.value, 2),
      home_recent_points_allowed: round(homeDefense.value, 2),
      away_recent_points_allowed: round(awayDefense.value, 2),
      method: "Walk-forward Elo + last-10 scoring/defense blend with current NFL context",
      model_parameters: { elo_weight: round(eloWeight, 2), recent_form_weight: round(formWeight, 2), total_weight: round(totalWeight, 2) },
      nflverse_team_weeks: { home: external.homeTeamStats?.length || 0, away: external.awayTeamStats?.length || 0 },
      team_efficiency_adjustment: round(teamEfficiencyAdjustment, 2),
      team_unit_adjustment: unitAdjustments.margin,
      team_unit_total_adjustment: unitAdjustments.total,
      team_unit_metrics: { home: unitAdjustments.home, away: unitAdjustments.away, components: unitAdjustments.parts, available_components: unitAdjustments.available },
      quarterback_performance_adjustment: 0,
      qb_passing_epa_context_only: { home: homeQbEpa == null ? null : round(homeQbEpa, 2), away: awayQbEpa == null ? null : round(awayQbEpa, 2) },
      home_qb_passing_epa: homeQbEpa == null ? null : round(homeQbEpa, 2),
      away_qb_passing_epa: awayQbEpa == null ? null : round(awayQbEpa, 2),
      quarterback_injury_adjustment: round(injuryAdjustment, 2),
      position_group_injury_adjustment: round(skillPositionInjuryAdjustment, 2),
      skill_position_injury_adjustment: round(skillPositionInjuryAdjustment, 2),
      home_position_group_injuries: homeSkillInjuries.players,
      away_position_group_injuries: awaySkillInjuries.players,
      home_skill_position_injuries: homeSkillInjuries.players,
      away_skill_position_injuries: awaySkillInjuries.players,
      home_quarterback_report: { player: homeQB.player, status: homeQB.status },
      away_quarterback_report: { player: awayQB.player, status: awayQB.status },
      home_injury_count: external.homeInjuries?.length || 0,
      away_injury_count: external.awayInjuries?.length || 0,
      quarterback_recent_stats: { home: external.homeQBStats?.slice(0, 3) || [], away: external.awayQBStats?.slice(0, 3) || [] },
      weather: weather ? {
        stadium: weather.stadium,
        temperature_max_f: weather.temperature_max_f == null ? null : Number(weather.temperature_max_f),
        temperature_min_f: weather.temperature_min_f == null ? null : Number(weather.temperature_min_f),
        wind_max_mph: weather.wind_max_mph == null ? null : Number(weather.wind_max_mph),
        wind_gust_max_mph: weather.wind_gust_max_mph == null ? null : Number(weather.wind_gust_max_mph),
        precipitation_in: weather.precipitation_in == null ? null : Number(weather.precipitation_in),
        weather_code: weather.weather_code == null ? null : Number(weather.weather_code),
        total_adjustment: round(-weatherTotalAdjustment, 2)
      } : null
    }
  };
}
function updateState(game, prediction, state) {
  const awayScore = Number(game.away_score);
  const homeScore = Number(game.home_score);
  if (!Number.isFinite(awayScore) || !Number.isFinite(homeScore)) return;
  const margin = homeScore - awayScore;
  const eloDiff = state.ratings.get(game.home_team) - state.ratings.get(game.away_team) + HOME_ADVANTAGE;
  const expectedHome = logistic((eloDiff * Math.LN10) / 400);
  const actualHome = margin > 0 ? 1 : margin < 0 ? 0 : 0.5;
  const movMultiplier = Math.log(Math.abs(margin) + 1) * (2.2 / (2.2 + 0.001 * Math.abs(eloDiff)));
  const change = ELO_K * movMultiplier * (actualHome - expectedHome);
  state.ratings.set(game.home_team, state.ratings.get(game.home_team) + change);
  state.ratings.set(game.away_team, state.ratings.get(game.away_team) - change);
  const homeRows = state.recent.get(game.home_team) || [];
  const awayRows = state.recent.get(game.away_team) || [];
  homeRows.push({ scored: homeScore, allowed: awayScore });
  awayRows.push({ scored: awayScore, allowed: homeScore });
  if (homeRows.length > RECENT_GAMES) homeRows.shift();
  if (awayRows.length > RECENT_GAMES) awayRows.shift();
  state.recent.set(game.home_team, homeRows);
  state.recent.set(game.away_team, awayRows);
}
function createState() {
  return { ratings: new Map(), recent: new Map(), season: null };
}
function regressForSeason(state, season) {
  if (state.season === null) {
    state.season = season;
    return;
  }
  if (Number(season) !== Number(state.season)) {
    for (const [team, rating] of state.ratings.entries()) state.ratings.set(team, 1500 + (rating - 1500) * 0.72);
    state.season = season;
  }
}
function outcomeMetrics(rows) {
  const winRows = rows.filter(row => row.actualWinner === "home" || row.actualWinner === "away");
  const winHits = winRows.filter(row => row.predictedWinner === row.actualWinner).length;
  const brier = winRows.length ? winRows.reduce((sum, row) => {
    const actual = row.actualWinner === "home" ? 1 : 0;
    return sum + (row.homeWinProbability - actual) ** 2;
  }, 0) / winRows.length : null;
  const atsRows = rows.filter(row => row.atsResult === "home" || row.atsResult === "away");
  const atsHits = atsRows.filter(row => row.predictedHomeCover === (row.atsResult === "home")).length;
  const ouRows = rows.filter(row => row.ouResult === "over" || row.ouResult === "under");
  const ouHits = ouRows.filter(row => row.predictedOver === (row.ouResult === "over")).length;
  const marginRows = rows.filter(row => Number.isFinite(row.actualMargin));
  const totalRows = rows.filter(row => Number.isFinite(row.actualTotal));
  return {
    games: rows.length,
    winner: { games: winRows.length, correct: winHits, accuracy: winRows.length ? round(winHits / winRows.length * 100, 1) : null, brier: brier == null ? null : round(brier, 4) },
    ats: { games: atsRows.length, correct: atsHits, accuracy: atsRows.length ? round(atsHits / atsRows.length * 100, 1) : null },
    overUnder: { games: ouRows.length, correct: ouHits, accuracy: ouRows.length ? round(ouHits / ouRows.length * 100, 1) : null },
    marginMae: marginRows.length ? round(marginRows.reduce((sum, row) => sum + Math.abs(row.predictedMargin - row.actualMargin), 0) / marginRows.length, 2) : null,
    totalMae: totalRows.length ? round(totalRows.reduce((sum, row) => sum + Math.abs(row.predictedTotal - row.actualTotal), 0) / totalRows.length, 2) : null
  };
}

function tuneModelParameters(games) {
  const candidates = [0.4, 0.5, 0.62, 0.7, 0.8];
  const uniqueDates = [...new Set(games.map(game => String(game.game_date).slice(0, 10)))].sort();
  const validationStartIndex = Math.max(1, Math.floor(uniqueDates.length * 0.7));
  const validationStart = uniqueDates[validationStartIndex] || null;
  const baselineWeight = 0.62;
  const evaluations = candidates.map(eloWeight => {
    const state = createState();
    let previousSeason = null;
    const errors = [];
    let atsCorrect = 0;
    let atsGames = 0;
    let validationGames = 0;
    let cursor = 0;
    while (cursor < games.length) {
      const date = String(games[cursor].game_date).slice(0, 10);
      const sameDay = [];
      while (cursor < games.length && String(games[cursor].game_date).slice(0, 10) === date) {
        sameDay.push(games[cursor]);
        cursor += 1;
      }
      const season = sameDay[0].season;
      if (previousSeason === null || Number(season) !== Number(previousSeason)) regressForSeason(state, season);
      const dayPredictions = sameDay.map(game => ({ game, prediction: predictGame(game, state, {}, { eloWeight }) }));
      for (const { game, prediction } of dayPredictions) {
        const sample = Math.min(prediction.feature_snapshot.home_recent_games, prediction.feature_snapshot.away_recent_games);
        if (date >= validationStart && sample >= 2) {
          const actualMargin = Number(game.home_score) - Number(game.away_score);
          errors.push(Math.abs(prediction.predicted_home_margin - actualMargin));
          validationGames += 1;
          if (game.spread_points != null && prediction.predicted_home_cover_probability != null) {
            const line = Number(game.spread_points);
            const actual = actualMargin - line;
            if (actual !== 0) {
              atsGames += 1;
              if ((prediction.predicted_home_cover_probability >= 0.5) === (actual > 0)) atsCorrect += 1;
            }
          }
        }
      }
      for (const { game, prediction } of dayPredictions) updateState(game, prediction, state);
      previousSeason = season;
    }
    const marginMae = errors.length ? errors.reduce((sum, value) => sum + value, 0) / errors.length : null;
    return {
      eloWeight,
      recentFormWeight: Number((1 - eloWeight).toFixed(2)),
      validationGames,
      marginMae: marginMae == null ? null : round(marginMae, 3),
      atsGames,
      atsAccuracy: atsGames ? round(atsCorrect / atsGames * 100, 1) : null
    };
  });
  const totalCandidates = [0.5, 0.75, 1, 1.25, 1.5];
  const totalEvaluations = totalCandidates.map(totalWeight => {
    const state = createState();
    let previousSeason = null;
    const errors = [];
    let ouCorrect = 0;
    let ouGames = 0;
    let validationGames = 0;
    let cursor = 0;
    while (cursor < games.length) {
      const date = String(games[cursor].game_date).slice(0, 10);
      const sameDay = [];
      while (cursor < games.length && String(games[cursor].game_date).slice(0, 10) === date) {
        sameDay.push(games[cursor]);
        cursor += 1;
      }
      const season = sameDay[0].season;
      if (previousSeason === null || Number(season) !== Number(previousSeason)) regressForSeason(state, season);
      const dayPredictions = sameDay.map(game => ({ game, prediction: predictGame(game, state, {}, { totalWeight }) }));
      for (const { game, prediction } of dayPredictions) {
        const sample = Math.min(prediction.feature_snapshot.home_recent_games, prediction.feature_snapshot.away_recent_games);
        if (date >= validationStart && sample >= 2) {
          const actualTotal = Number(game.home_score) + Number(game.away_score);
          errors.push(Math.abs(prediction.predicted_total_points - actualTotal));
          validationGames += 1;
          if (game.over_under_line != null && prediction.predicted_over_probability != null) {
            const actual = actualTotal - Number(game.over_under_line);
            if (actual !== 0) {
              ouGames += 1;
              if ((prediction.predicted_over_probability >= 0.5) === (actual > 0)) ouCorrect += 1;
            }
          }
        }
      }
      for (const { game, prediction } of dayPredictions) updateState(game, prediction, state);
      previousSeason = season;
    }
    const totalMae = errors.length ? errors.reduce((sum, value) => sum + value, 0) / errors.length : null;
    return {
      totalWeight,
      validationGames,
      totalMae: totalMae == null ? null : round(totalMae, 3),
      ouGames,
      ouAccuracy: ouGames ? round(ouCorrect / ouGames * 100, 1) : null
    };
  });
  const baselineTotal = totalEvaluations.find(row => row.totalWeight === 1);
  const eligibleTotals = totalEvaluations.filter(row => row.validationGames >= 120 && row.totalMae !== null);
  const bestTotal = eligibleTotals.sort((a, b) => a.totalMae - b.totalMae)[0] || baselineTotal;
  const enoughOu = baselineTotal?.ouGames >= 50 && bestTotal?.ouGames >= 50;
  const ouGuardPassed = !enoughOu || bestTotal.ouAccuracy >= baselineTotal.ouAccuracy - 2;
  const meaningfulTotalImprovement = baselineTotal?.totalMae != null && bestTotal?.totalMae <= baselineTotal.totalMae * 0.985;
  const totalAccepted = Boolean(bestTotal && bestTotal.totalWeight !== 1 && meaningfulTotalImprovement && ouGuardPassed);
  const baseline = evaluations.find(row => row.eloWeight === baselineWeight);
  const eligible = evaluations.filter(row => row.validationGames >= 120 && row.marginMae !== null);
  const best = eligible.sort((a, b) => a.marginMae - b.marginMae)[0] || baseline;
  const enoughAts = baseline?.atsGames >= 50 && best?.atsGames >= 50;
  const atsGuardPassed = !enoughAts || best.atsAccuracy >= baseline.atsAccuracy - 2;
  const meaningfulImprovement = baseline?.marginMae != null && best?.marginMae <= baseline.marginMae * 0.985;
  const accepted = Boolean(best && best.eloWeight !== baselineWeight && meaningfulImprovement && atsGuardPassed);
  const selected = accepted ? best : baseline;
  const selectedTotal = totalAccepted ? bestTotal : baselineTotal;
  return {
    status: accepted || totalAccepted ? "improved" : eligible.length || eligibleTotals.length ? "baseline-retained" : "insufficient-validation-data",
    marginStatus: accepted ? "improved" : eligible.length ? "baseline-retained" : "insufficient-validation-data",
    totalStatus: totalAccepted ? "improved" : eligibleTotals.length ? "baseline-retained" : "insufficient-validation-data",
    selectedEloWeight: selected?.eloWeight ?? baselineWeight,
    selectedTotalWeight: selectedTotal?.totalWeight ?? 1,
    selectedRecentFormWeight: selected?.recentFormWeight ?? 0.38,
    validationStart,
    validationGames: selected?.validationGames ?? 0,
    baselineMarginMae: baseline?.marginMae ?? null,
    selectedMarginMae: selected?.marginMae ?? null,
    baselineAtsAccuracy: baseline?.atsAccuracy ?? null,
    selectedAtsAccuracy: selected?.atsAccuracy ?? null,
    minimumRequiredImprovementPct: 1.5,
    atsTolerancePercentagePoints: 2,
    candidates: evaluations,
    totalTraining: {
      selectedTotalWeight: selectedTotal?.totalWeight ?? 1,
      validationGames: selectedTotal?.validationGames ?? 0,
      baselineTotalMae: baselineTotal?.totalMae ?? null,
      selectedTotalMae: selectedTotal?.totalMae ?? null,
      baselineOuAccuracy: baselineTotal?.ouAccuracy ?? null,
      selectedOuAccuracy: selectedTotal?.ouAccuracy ?? null,
      minimumRequiredImprovementPct: 1.5,
      ouTolerancePercentagePoints: 2,
      candidates: totalEvaluations
    }
  };
}

export function buildPredictionReport(allGames, upcomingGames = [], options = {}) {
  const games = [...allGames].filter(game => game.away_score != null && game.home_score != null).sort(gameOrder);
  const state = createState();
  const backtestRows = [];
  const adaptiveTraining = tuneModelParameters(games);
  const selectedModelParams = { eloWeight: adaptiveTraining.selectedEloWeight, totalWeight: adaptiveTraining.selectedTotalWeight };
  let previousSeason = null;
  let cursor = 0;
  while (cursor < games.length) {
    const gameDate = String(games[cursor].game_date).slice(0,10);
    const sameDay = [];
    while (cursor < games.length && String(games[cursor].game_date).slice(0,10) === gameDate) {
      sameDay.push(games[cursor]);
      cursor += 1;
    }
    const currentSeason = sameDay[0].season;
    if (previousSeason !== null && Number(currentSeason) !== Number(previousSeason)) regressForSeason(state, currentSeason);
    else if (previousSeason === null) regressForSeason(state, currentSeason);
    // Every game on the same calendar date is forecast before any result from
    // that date is added, preventing same-day result leakage when kickoff
    // times are missing or recorded inconsistently.
    const dayPredictions = sameDay.map(game => ({ game, prediction: predictGame(game, state) }));
    for (const { game, prediction } of dayPredictions) {
      const teamSample = Math.min(prediction.feature_snapshot.home_recent_games, prediction.feature_snapshot.away_recent_games);
      if (teamSample >= 2) {
        const actualWinner = Number(game.home_score) > Number(game.away_score) ? "home" : Number(game.home_score) < Number(game.away_score) ? "away" : "tie";
        const actualMargin = Number(game.home_score) - Number(game.away_score);
        const actualTotal = Number(game.home_score) + Number(game.away_score);
        backtestRows.push({
          gameDate: String(game.game_date).slice(0,10),
          competitionType: game.competition_type,
          sourceGameId: game.source_game_id,
          spreadPoints: game.spread_points == null ? null : Number(game.spread_points),
          overUnderLine: game.over_under_line == null ? null : Number(game.over_under_line),
          actualWinner,
          predictedWinner: prediction.predicted_home_win_probability >= 0.5 ? "home" : "away",
          homeWinProbability: prediction.predicted_home_win_probability,
          predictedHomeCover: prediction.predicted_home_cover_probability == null ? null : prediction.predicted_home_cover_probability >= 0.5,
          predictedOver: prediction.predicted_over_probability == null ? null : prediction.predicted_over_probability >= 0.5,
          atsResult: game.ats_result,
          ouResult: game.over_under_line == null ? null : actualTotal > Number(game.over_under_line) ? "over" : actualTotal < Number(game.over_under_line) ? "under" : "push",
          predictedMargin: prediction.predicted_home_margin,
          actualMargin,
          predictedTotal: prediction.predicted_total_points,
          actualTotal
        });
      }
    }
    for (const { game, prediction } of dayPredictions) updateState(game, prediction, state);
    previousSeason = currentSeason;
  }
  const predictions = [...upcomingGames].filter(game => game.away_score == null || game.home_score == null).sort(gameOrder)
    .map(game => predictGame(game, state, game.external_context || {}, selectedModelParams));
  const backtest = outcomeMetrics(backtestRows);
  const calibration = [
    { label: "50–59%", min: 0.5, max: 0.6 },
    { label: "60–69%", min: 0.6, max: 0.7 },
    { label: "70–79%", min: 0.7, max: 0.8 },
    { label: "80%+", min: 0.8, max: 1.01 }
  ].map(bucket => {
    const rows = backtestRows.filter(row => (row.actualWinner === "home" || row.actualWinner === "away") && Math.max(row.homeWinProbability, 1 - row.homeWinProbability) >= bucket.min && Math.max(row.homeWinProbability, 1 - row.homeWinProbability) < bucket.max);
    const hits = rows.filter(row => row.predictedWinner === row.actualWinner).length;
    return { label: bucket.label, games: rows.length, accuracy: rows.length ? round(hits / rows.length * 100, 1) : null };
  });
  return {
    modelVersion: MODEL_VERSION,
    adaptiveTraining,
    activeModelParameters: { eloWeight: adaptiveTraining.selectedEloWeight, recentFormWeight: adaptiveTraining.selectedRecentFormWeight, totalWeight: adaptiveTraining.selectedTotalWeight },
    methodology: "Historical backtest is chronological and uses only completed game history. Both the Elo/recent-form margin blend and the total-points shrinkage weight are selected independently from small fixed candidate grids using a chronological 70/30 holdout. A candidate is promoted only when it improves its validation MAE by at least 1.5% without reducing the corresponding ATS or over/under accuracy by more than 2 percentage points. If validation evidence is insufficient, the 62/38 margin blend and 1.0 total weight remain active. Upcoming forecasts additionally use the latest available nflverse team/player stats and injury reports plus Open-Meteo stadium forecasts. Those contextual adjustments remain experimental and are not included in the historical parameter-tuning validation.",
    backtest: { ...backtest, calibration },
    // Paired, chronological out-of-sample errors preserve the relationship between
    // scoring margin and total points for empirical Monte Carlo resampling.
    simulationValidation: options.includeSimulationValidation ? buildSimulationValidation(backtestRows) : null,
    simulationCalibration: backtestRows.filter(row => Number.isFinite(row.actualMargin) && Number.isFinite(row.predictedMargin) && Number.isFinite(row.actualTotal) && Number.isFinite(row.predictedTotal)).map(row => ({
      marginError: round(row.actualMargin - row.predictedMargin, 2),
      totalError: round(row.actualTotal - row.predictedTotal, 2)
    })),
    upcoming: predictions,
    trainedGames: games.length,
    trainedThrough: games.length ? String(games[games.length - 1].game_date).slice(0, 10) : null
  };
}
